#!/usr/bin/env python3
"""Host-side deploy agent: lets the admin UI start `deploy/deploy-manual.sh` without giving any container the Docker
socket. It can also ship new commits on master by itself, when the owner switches that on. It runs on the VM as the deploy user (ops/deploy-agent.service), listens on a unix socket that only the API
container mounts, and does one thing at a time.

Protocol (JSON over HTTP on the socket; every request carries `Authorization: Bearer <DEPLOY_AGENT_TOKEN>`):

  GET  /v1/state                      what is running, whether a deploy is in flight, the last 10 deploys, auto on/off
  GET  /v1/upstream                   fetches origin/master (throttled) and lists commits not deployed yet
  POST /v1/deploys                    {"action": "deploy", "ref": "latest" | "<sha>"} or {"action": "rollback"}
  GET  /v1/deploys/<id>/log?offset=N  log bytes from offset N, and whether the deploy has finished
  POST /v1/auto                       {"on": true | false}: deploy new commits on master without being asked

The agent only deploys commits that are reachable from origin/master of the checkout it runs in, so the API can
never make it build an arbitrary ref. Output is scrubbed of the agent token before it is stored.
"""
import hmac
import json
import os
import re
import secrets
import socketserver
import subprocess
import sys
import threading
import time
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler
from urllib.parse import parse_qs, urlparse

try:
    import fcntl
except ImportError:  # not available off Linux; the in-process lock still holds
    fcntl = None

VERSION = 1
HISTORY_SHOWN = 10
COMMITS_SHOWN = 30
LOG_CHUNK_BYTES = 64 * 1024
LOG_MAX_BYTES = 2 * 1024 * 1024
FETCH_THROTTLE_SECONDS = 10
FETCH_TIMEOUT_SECONDS = 60
MIN_TOKEN_LENGTH = 32
AUTO_INTERVAL_SECONDS = 60
FULL_SHA = re.compile(r"^[0-9a-f]{40}$")
SHORT_SHA = re.compile(r"^[0-9a-f]{7,40}$")
DEPLOY_ID = re.compile(r"^[0-9]{8}T[0-9]{6}Z-[0-9a-f]{6}$")
BOOK_ENDS = "\x1f"


class AgentError(Exception):
    """An error the API should show: a stable `code` and a message fit for the admin to read."""

    def __init__(self, status, code, message):
        super().__init__(message)
        self.status, self.code, self.message = status, code, message


def now_iso():
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


class Git:
    """The few git questions the agent asks, always in the checkout it deploys from."""

    def __init__(self, repo_dir):
        self.repo_dir = repo_dir

    def run(self, *args, timeout=30):
        done = subprocess.run(
            ["git", *args], cwd=self.repo_dir, capture_output=True, text=True, timeout=timeout, stdin=subprocess.DEVNULL
        )
        return done.returncode, done.stdout.strip(), done.stderr.strip()

    def head(self):
        code, out, _ = self.run("rev-parse", "HEAD")
        return out if code == 0 else None

    def resolve(self, name):
        code, out, _ = self.run("rev-parse", "--verify", "--quiet", name + "^{commit}")
        return out if code == 0 and FULL_SHA.match(out) else None

    def is_on_master(self, sha):
        return self.run("merge-base", "--is-ancestor", sha, "origin/master")[0] == 0

    def fetch_master(self):
        code, _, err = self.run("fetch", "-q", "origin", "master", timeout=FETCH_TIMEOUT_SECONDS)
        return None if code == 0 else (err.splitlines() or ["git fetch failed"])[-1]

    def commits_behind(self, head):
        fmt = BOOK_ENDS.join(["%H", "%an", "%cI", "%s"])
        code, out, _ = self.run("log", "--format=" + fmt, "-n", str(COMMITS_SHOWN), head + "..origin/master")
        commits = []
        for line in out.splitlines() if code == 0 else []:
            sha, author, committed_at, subject = (line.split(BOOK_ENDS) + ["", "", "", ""])[:4]
            commits.append({"sha": sha, "author": author, "committed_at": committed_at, "subject": subject})
        code, count, _ = self.run("rev-list", "--count", head + "..origin/master")
        return commits, int(count) if code == 0 and count.isdigit() else len(commits)


class DeployStore:
    """One JSON record and one log file per deploy, so history survives restarts of the agent and of the API."""

    def __init__(self, state_dir):
        self.dir = os.path.join(state_dir, "deploys")
        os.makedirs(self.dir, mode=0o750, exist_ok=True)

    def record_path(self, deploy_id):
        return os.path.join(self.dir, deploy_id + ".json")

    def log_path(self, deploy_id):
        return os.path.join(self.dir, deploy_id + ".log")

    def save(self, record):
        temporary = self.record_path(record["id"]) + ".tmp"
        with open(temporary, "w") as handle:
            json.dump(record, handle)
        os.replace(temporary, self.record_path(record["id"]))

    def load(self, deploy_id):
        if not DEPLOY_ID.match(deploy_id):
            return None
        try:
            with open(self.record_path(deploy_id)) as handle:
                return json.load(handle)
        except (OSError, ValueError):
            return None

    def recent(self, limit=HISTORY_SHOWN):
        ids = sorted((name[:-5] for name in os.listdir(self.dir) if name.endswith(".json")), reverse=True)
        records = (self.load(deploy_id) for deploy_id in ids[:limit])
        return [record for record in records if record]


def process_is_alive(pid):
    try:
        os.kill(pid, 0)
    except ProcessLookupError:
        return False
    except PermissionError:
        return True
    return True


class Agent:
    """The agent's behaviour, apart from the HTTP skin, so tests can drive it directly."""

    def __init__(self, repo_dir, state_dir, token, command_for=None):
        self.repo_dir = repo_dir
        self.git = Git(repo_dir)
        self.store = DeployStore(state_dir)
        self.token = token
        self.command_for = command_for or self.default_command
        self.lock_file_path = os.path.join(state_dir, "deploy.lock")
        self.auto_path = os.path.join(state_dir, "auto-deploy")
        self.guard = threading.Lock()
        self.current_id = None
        self.last_fetch_at = 0.0
        self.last_fetch_error = None
        self.mark_interrupted_deploys()

    @staticmethod
    def default_command(action, sha):
        script = "deploy/deploy-manual.sh"
        return [script, "rollback"] if action == "rollback" else [script, sha]

    def mark_interrupted_deploys(self):
        """A deploy still marked running whose process is gone was cut off (reboot, agent killed)."""
        for record in self.store.recent(limit=50):
            if record["status"] == "running" and not process_is_alive(record.get("pid", 0)):
                record.update(status="interrupted", finished_at=now_iso())
                self.store.save(record)

    def previous_release(self):
        try:
            with open(os.path.join(self.repo_dir, "backups", "previous-release")) as handle:
                sha = handle.read().strip()
        except OSError:
            return None
        return sha if SHORT_SHA.match(sha) else None

    def state(self):
        records = self.store.recent()
        running = next((record for record in records if record["status"] == "running"), None)
        return {
            "version": VERSION,
            "head": self.git.head(),
            "previous_release": self.previous_release(),
            "busy": running is not None,
            "current": running,
            "history": records,
            "auto": self.auto(),
        }

    def auto(self):
        return os.path.exists(self.auto_path)

    def set_auto(self, on):
        if on:
            open(self.auto_path, "w").close()
        elif os.path.exists(self.auto_path):
            os.unlink(self.auto_path)

    def deploy_new_commits(self):
        """One pass of auto-deploy. Ships master's newest commit unless it is live or was ever started here, so a
        commit that fails is not retried every minute; the Deploy button still can."""
        if not self.auto():
            return None
        upstream = self.upstream()
        latest = upstream["latest"]
        if not latest or latest == upstream["head"]:
            return None
        if any(record["sha"] == latest for record in self.store.recent(limit=50)):
            return None
        return self.start("deploy", latest, "auto")

    def upstream(self):
        if time.monotonic() - self.last_fetch_at > FETCH_THROTTLE_SECONDS:
            self.last_fetch_error = self.git.fetch_master()
            self.last_fetch_at = time.monotonic()
        head = self.git.head()
        latest = self.git.resolve("origin/master")
        commits, behind = self.git.commits_behind(head) if head and latest else ([], 0)
        return {"head": head, "latest": latest, "behind": behind, "commits": commits, "fetch_error": self.last_fetch_error}

    def start(self, action, ref, requested_by):
        sha = self.target_sha(action, ref)
        if not self.guard.acquire(blocking=False):
            raise AgentError(409, "busy", "A deploy is already running.")
        lock_handle = None
        try:
            lock_handle = self.take_file_lock()
            deploy_id = time.strftime("%Y%m%dT%H%M%SZ", time.gmtime()) + "-" + secrets.token_hex(3)
            record = {
                "id": deploy_id,
                "action": action,
                "sha": sha,
                "requested_by": re.sub(r"[^\w .@-]", "", requested_by or "")[:64] or "unknown",
                "started_at": now_iso(),
                "finished_at": None,
                "exit_code": None,
                "status": "running",
                "pid": 0,
            }
            self.start_process(record, self.command_for(action, sha), lock_handle)
            # Otherwise the next pass would put straight back what was just rolled back.
            if action == "rollback":
                self.set_auto(False)
        except BaseException:
            if lock_handle:
                lock_handle.close()
            self.guard.release()
            raise
        return record

    def target_sha(self, action, ref):
        if action == "rollback":
            if not self.previous_release():
                raise AgentError(409, "no_previous_release", "No earlier release is recorded on this machine.")
            return self.previous_release()
        if action != "deploy":
            raise AgentError(422, "bad_action", "Unknown action.")
        if ref == "latest":
            self.last_fetch_at = 0.0
            self.upstream()
            sha = self.git.resolve("origin/master")
            if not sha:
                raise AgentError(502, "no_upstream", self.last_fetch_error or "origin/master is unknown here.")
            return sha
        if not isinstance(ref, str) or not SHORT_SHA.match(ref):
            raise AgentError(422, "bad_ref", "A ref is 'latest' or a commit sha.")
        sha = self.git.resolve(ref)
        if not sha:
            self.git.fetch_master()
            sha = self.git.resolve(ref)
        if not sha or not self.git.is_on_master(sha):
            raise AgentError(422, "unknown_ref", "That commit is not on origin/master of this repository.")
        return sha

    def take_file_lock(self):
        """Also keeps `just deploy-manual` run by hand from racing the agent when it goes through the same file."""
        handle = open(self.lock_file_path, "w")
        if fcntl:
            try:
                fcntl.flock(handle, fcntl.LOCK_EX | fcntl.LOCK_NB)
            except OSError:
                handle.close()
                raise AgentError(409, "busy", "A deploy is already running.")
        return handle

    def start_process(self, record, command, lock_handle):
        log = open(self.store.log_path(record["id"]), "wb")
        process = subprocess.Popen(
            command,
            cwd=self.repo_dir,
            stdin=subprocess.DEVNULL,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            start_new_session=True,
        )
        record["pid"] = process.pid
        self.store.save(record)
        self.current_id = record["id"]
        threading.Thread(target=self.follow, args=(process, record, log, lock_handle), daemon=True).start()

    def scrub(self, chunk):
        return chunk.replace(self.token.encode(), b"***") if self.token else chunk

    def follow(self, process, record, log, lock_handle):
        written = 0
        try:
            for line in process.stdout:
                line = self.scrub(line)
                if written < LOG_MAX_BYTES:
                    log.write(line)
                    log.flush()
                    written += len(line)
            exit_code = process.wait()
        finally:
            log.close()
        record.update(
            exit_code=exit_code, status="succeeded" if exit_code == 0 else "failed", finished_at=now_iso()
        )
        self.store.save(record)
        self.current_id = None
        lock_handle.close()
        self.guard.release()

    def read_log(self, deploy_id, offset):
        record = self.store.load(deploy_id)
        if not record:
            raise AgentError(404, "not_found", "No such deploy.")
        try:
            with open(self.store.log_path(deploy_id), "rb") as handle:
                handle.seek(offset)
                chunk = handle.read(LOG_CHUNK_BYTES)
        except OSError:
            chunk = b""
        finished = record["status"] != "running"
        at_end = len(chunk) < LOG_CHUNK_BYTES
        return {
            "offset": offset + len(chunk),
            "text": chunk.decode("utf-8", "replace"),
            "finished": finished and at_end,
            "status": record["status"],
        }


def make_handler(agent):
    class Handler(BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"

        def log_message(self, *args):
            pass

        def address_string(self):
            return "unix"

        def reply(self, status, body):
            data = json.dumps(body).encode()
            self.send_response(status)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

        def authorised(self):
            presented = self.headers.get("Authorization", "")
            expected = "Bearer " + agent.token
            return hmac.compare_digest(presented.encode(), expected.encode())

        def route(self, method):
            url = urlparse(self.path)
            parts = [part for part in url.path.split("/") if part]
            query = parse_qs(url.query)
            if method == "GET" and parts == ["v1", "state"]:
                return agent.state()
            if method == "GET" and parts == ["v1", "upstream"]:
                return agent.upstream()
            if method == "POST" and parts == ["v1", "deploys"]:
                body = self.read_json()
                return agent.start(body.get("action"), body.get("ref"), body.get("requested_by")), 202
            if method == "POST" and parts == ["v1", "auto"]:
                on = self.read_json().get("on")
                if not isinstance(on, bool):
                    raise AgentError(422, "bad_switch", "Say whether auto-deploy is on or off.")
                agent.set_auto(on)
                return {"auto": agent.auto()}
            if method == "GET" and len(parts) == 4 and parts[:2] == ["v1", "deploys"] and parts[3] == "log":
                offset = query.get("offset", ["0"])[0]
                return agent.read_log(parts[2], int(offset) if offset.isdigit() else 0)
            raise AgentError(404, "not_found", "Unknown endpoint.")

        def read_json(self):
            length = int(self.headers.get("Content-Length") or 0)
            if length > 4096:
                raise AgentError(413, "too_large", "Request body is too large.")
            try:
                body = json.loads(self.rfile.read(length) or b"{}")
            except ValueError:
                raise AgentError(400, "bad_json", "Body is not JSON.")
            if not isinstance(body, dict):
                raise AgentError(400, "bad_json", "Body must be an object.")
            return body

        def handle_request(self, method):
            try:
                if not self.authorised():
                    raise AgentError(401, "unauthorised", "Missing or wrong token.")
                result = self.route(method)
                body, status = result if isinstance(result, tuple) else (result, 200)
                self.reply(status, body)
            except AgentError as error:
                self.reply(error.status, {"error": error.code, "message": error.message})
            except Exception as error:  # the agent must keep serving; the cause goes to the journal
                print("deploy-agent: unexpected error: %r" % (error,), file=sys.stderr, flush=True)
                self.reply(500, {"error": "internal", "message": "The agent hit an unexpected error."})

        def do_GET(self):
            self.handle_request("GET")

        def do_POST(self):
            self.handle_request("POST")

    return Handler


class UnixServer(socketserver.ThreadingMixIn, socketserver.UnixStreamServer):
    daemon_threads = True


def watch_master(agent, stop):
    """Runs auto-deploy passes until `stop` is set."""
    while not stop.wait(AUTO_INTERVAL_SECONDS):
        try:
            agent.deploy_new_commits()
        except AgentError as error:
            if error.code != "busy":
                print("deploy-agent: auto-deploy: %s" % error.message, file=sys.stderr, flush=True)
        except Exception as error:  # one bad pass must not end auto-deploy
            print("deploy-agent: auto-deploy: %r" % (error,), file=sys.stderr, flush=True)


def serve(agent, socket_path):
    if os.path.exists(socket_path):
        os.unlink(socket_path)
    server = UnixServer(socket_path, make_handler(agent))
    # The socket is only reachable through the one directory the API container mounts, and the token still gates it.
    os.chmod(socket_path, 0o666)
    return server


def main():
    token = os.environ.get("DEPLOY_AGENT_TOKEN", "")
    if len(token) < MIN_TOKEN_LENGTH:
        sys.exit("deploy-agent: DEPLOY_AGENT_TOKEN must be at least %d characters" % MIN_TOKEN_LENGTH)
    repo_dir = os.environ.get("DEPLOY_AGENT_REPO_DIR") or os.getcwd()
    state_dir = os.environ.get("DEPLOY_AGENT_STATE_DIR", "/var/lib/genuine-deploy-agent")
    socket_path = os.environ.get("DEPLOY_AGENT_SOCKET", "/run/genuine-deploy-agent/agent.sock")
    os.makedirs(state_dir, mode=0o750, exist_ok=True)
    agent = Agent(repo_dir, state_dir, token)
    server = serve(agent, socket_path)
    threading.Thread(target=watch_master, args=(agent, threading.Event()), daemon=True).start()
    print("deploy-agent: listening on %s for %s" % (socket_path, repo_dir), flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
