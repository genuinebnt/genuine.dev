"""Tests for the deploy agent's protocol. Run: python3 -m unittest discover deploy/agent"""
import http.client
import json
import os
import socket
import subprocess
import tempfile
import threading
import time
import unittest

import deploy_agent

TOKEN = "t" * 40


class UnixConnection(http.client.HTTPConnection):
    def __init__(self, path):
        super().__init__("agent")
        self.path = path

    def connect(self):
        self.sock = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
        self.sock.connect(self.path)


def git(cwd, *args):
    return subprocess.run(["git", *args], cwd=cwd, check=True, capture_output=True, text=True).stdout.strip()


def commit(cwd, name):
    with open(os.path.join(cwd, name), "w") as handle:
        handle.write(name)
    git(cwd, "add", name)
    git(cwd, "-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "-m", "add " + name)
    return git(cwd, "rev-parse", "HEAD")


class AgentProtocolTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        root = self.tmp.name
        self.origin = os.path.join(root, "origin")
        self.checkout = os.path.join(root, "checkout")
        os.makedirs(self.origin)
        git(self.origin, "init", "-q", "-b", "master")
        self.first = commit(self.origin, "a")
        git(root, "clone", "-q", self.origin, self.checkout)
        self.second = commit(self.origin, "b")
        git(self.origin, "checkout", "-q", "-b", "side")
        self.off_master = commit(self.origin, "c")
        git(self.origin, "checkout", "-q", "master")
        self.ran = os.path.join(root, "ran.txt")
        self.script_body = "echo building $1; echo token=%s; exit 0" % TOKEN
        self.agent = deploy_agent.Agent(self.checkout, os.path.join(root, "state"), TOKEN, self.fake_command)
        self.socket_path = os.path.join(root, "a.sock")
        self.server = deploy_agent.serve(self.agent, self.socket_path)
        threading.Thread(target=lambda: self.server.serve_forever(0.02), daemon=True).start()

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()
        self.tmp.cleanup()

    def fake_command(self, action, sha):
        return ["sh", "-c", "echo $0 $1 >> %s; %s" % (self.ran, self.script_body), action, sha]

    def call(self, method, path, body=None, token=TOKEN):
        connection = UnixConnection(self.socket_path)
        headers = {"Authorization": "Bearer " + token} if token is not None else {}
        connection.request(method, path, json.dumps(body) if body is not None else None, headers)
        response = connection.getresponse()
        body = json.loads(response.read())
        connection.close()
        return response.status, body

    def wait_until_idle(self):
        for _ in range(100):
            if not self.call("GET", "/v1/state")[1]["busy"]:
                return
            time.sleep(0.05)
        self.fail("deploy never finished")

    def test_refuses_requests_without_the_token(self):
        self.assertEqual(self.call("GET", "/v1/state", token=None)[0], 401)
        self.assertEqual(self.call("GET", "/v1/state", token="x" * 40)[0], 401)

    def test_lists_commits_the_checkout_has_not_deployed(self):
        status, body = self.call("GET", "/v1/upstream")
        self.assertEqual(status, 200)
        self.assertEqual(body["head"], self.first)
        self.assertEqual(body["latest"], self.second)
        self.assertEqual(body["behind"], 1)
        self.assertEqual(body["commits"][0]["subject"], "add b")

    def test_deploy_latest_runs_the_script_for_the_resolved_sha(self):
        status, record = self.call("POST", "/v1/deploys", {"action": "deploy", "ref": "latest", "requested_by": "owner"})
        self.assertEqual(status, 202)
        self.assertEqual(record["sha"], self.second)
        self.wait_until_idle()
        with open(self.ran) as handle:
            self.assertEqual(handle.read().strip(), "deploy " + self.second)
        _, state = self.call("GET", "/v1/state")
        self.assertEqual(state["history"][0]["status"], "succeeded")

    def test_rejects_commits_that_are_not_on_master(self):
        git(self.checkout, "fetch", "-q", self.origin, "side")
        status, body = self.call("POST", "/v1/deploys", {"action": "deploy", "ref": self.off_master})
        self.assertEqual((status, body["error"]), (422, "unknown_ref"))
        status, body = self.call("POST", "/v1/deploys", {"action": "deploy", "ref": "--upload-pack=x"})
        self.assertEqual((status, body["error"]), (422, "bad_ref"))
        self.assertFalse(os.path.exists(self.ran))

    def test_second_deploy_while_one_runs_is_refused(self):
        self.script_body = "sleep 1"
        self.assertEqual(self.call("POST", "/v1/deploys", {"action": "deploy", "ref": "latest"})[0], 202)
        status, body = self.call("POST", "/v1/deploys", {"action": "deploy", "ref": "latest"})
        self.assertEqual((status, body["error"]), (409, "busy"))
        self.wait_until_idle()

    def test_failed_script_is_recorded_with_its_exit_code(self):
        self.script_body = "echo boom; exit 3"
        _, record = self.call("POST", "/v1/deploys", {"action": "deploy", "ref": "latest"})
        self.wait_until_idle()
        _, state = self.call("GET", "/v1/state")
        self.assertEqual((state["history"][0]["status"], state["history"][0]["exit_code"]), ("failed", 3))
        _, log = self.call("GET", "/v1/deploys/%s/log?offset=0" % record["id"])
        self.assertIn("boom", log["text"])
        self.assertTrue(log["finished"])

    def test_token_never_reaches_the_stored_log(self):
        _, record = self.call("POST", "/v1/deploys", {"action": "deploy", "ref": "latest"})
        self.wait_until_idle()
        _, log = self.call("GET", "/v1/deploys/%s/log?offset=0" % record["id"])
        self.assertNotIn(TOKEN, log["text"])
        self.assertIn("token=***", log["text"])

    def test_log_resumes_from_an_offset(self):
        _, record = self.call("POST", "/v1/deploys", {"action": "deploy", "ref": "latest"})
        self.wait_until_idle()
        _, first = self.call("GET", "/v1/deploys/%s/log?offset=0" % record["id"])
        _, rest = self.call("GET", "/v1/deploys/%s/log?offset=%d" % (record["id"], first["offset"]))
        self.assertEqual(rest["text"], "")

    def test_rollback_needs_a_recorded_previous_release(self):
        status, body = self.call("POST", "/v1/deploys", {"action": "rollback"})
        self.assertEqual((status, body["error"]), (409, "no_previous_release"))
        os.makedirs(os.path.join(self.checkout, "backups"))
        with open(os.path.join(self.checkout, "backups", "previous-release"), "w") as handle:
            handle.write(self.first + "\n")
        status, record = self.call("POST", "/v1/deploys", {"action": "rollback"})
        self.assertEqual((status, record["sha"]), (202, self.first))
        self.wait_until_idle()

    def test_new_commits_are_left_alone_until_auto_deploy_is_switched_on(self):
        self.assertIsNone(self.agent.deploy_new_commits())
        self.assertFalse(self.call("GET", "/v1/state")[1]["auto"])

    def test_auto_deploy_ships_a_new_commit_once(self):
        self.assertEqual(self.call("POST", "/v1/auto", {"on": True}), (200, {"auto": True}))
        record = self.agent.deploy_new_commits()
        self.assertEqual((record["sha"], record["requested_by"]), (self.second, "auto"))
        self.wait_until_idle()
        self.assertIsNone(self.agent.deploy_new_commits())

    def test_auto_deploy_does_not_retry_a_commit_that_failed(self):
        self.script_body = "exit 1"
        self.call("POST", "/v1/auto", {"on": True})
        self.agent.deploy_new_commits()
        self.wait_until_idle()
        self.assertIsNone(self.agent.deploy_new_commits())

    def test_rolling_back_switches_auto_deploy_off(self):
        os.makedirs(os.path.join(self.checkout, "backups"))
        with open(os.path.join(self.checkout, "backups", "previous-release"), "w") as handle:
            handle.write(self.first + "\n")
        self.call("POST", "/v1/auto", {"on": True})
        self.call("POST", "/v1/deploys", {"action": "rollback"})
        self.wait_until_idle()
        self.assertFalse(self.call("GET", "/v1/state")[1]["auto"])
        self.assertIsNone(self.agent.deploy_new_commits())

    def test_auto_deploy_needs_a_plain_yes_or_no(self):
        status, body = self.call("POST", "/v1/auto", {"on": "false"})
        self.assertEqual((status, body["error"]), (422, "bad_switch"))

    def test_deploy_left_running_by_a_dead_process_becomes_interrupted(self):
        stale = {"id": "20260101T000000Z-aaaaaa", "action": "deploy", "sha": self.first, "requested_by": "owner",
                 "started_at": "2026-01-01T00:00:00Z", "finished_at": None, "exit_code": None,
                 "status": "running", "pid": 2**22 + 5}
        self.agent.store.save(stale)
        deploy_agent.Agent(self.checkout, os.path.dirname(self.agent.store.dir), TOKEN)
        self.assertEqual(self.agent.store.load(stale["id"])["status"], "interrupted")


if __name__ == "__main__":
    unittest.main()
