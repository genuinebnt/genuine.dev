"""Which commits deploy.sh ships. Run: python3 -m unittest discover -s deploy -p 'test_*.py'"""
import os
import shutil
import subprocess
import tempfile
import unittest

DEPLOY_SH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "deploy.sh")

# Answers the few questions deploy.sh asks and records every call. Page servers are the lines of a file, so starting one beside
# another and removing it can be seen; `$NEW_PAGES` says whether the new one shows the home page.
FAKE_DOCKER = """#!/usr/bin/env bash
echo "$*" >> "$DOCKER_LOG"
case "$*" in
  *" ps -q backend") echo container ;;
  *" ps -q caddy") echo gateway ;;
  *" ps -aq frontend") cat "$PAGE_SERVERS" ;;
  *" --scale "*" frontend") echo "new-pages" >> "$PAGE_SERVERS" ;;
  "inspect "*Health*) echo "$NEW_PAGES" ;;
  inspect*) echo "$RUNNING" ;;
  "images ghcr.io/genuinebnt/genuine.dev-backend "*) cat "$IMAGES" ;;
  "builder prune "*) exit "${CACHE_TRIM_EXIT:-0}" ;;
  "rm "*) for gone in "$@"; do sed -i "/^$gone\\$/d" "$PAGE_SERVERS"; done ;;
esac
"""

STUBS = {
    "scripts/backup.sh": "#!/usr/bin/env bash\n",
    "scripts/lib-ops.sh": "load_ops_env() { :; }\nops_post() { :; }\niso_now() { :; }\n",
}


def git(cwd, *args):
    identity = ["-c", "user.name=t", "-c", "user.email=t@t"]
    return subprocess.run(["git", *identity, *args], cwd=cwd, check=True, capture_output=True, text=True).stdout.strip()


def write(path, text, mode=0o755):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w") as handle:
        handle.write(text)
    os.chmod(path, mode)


class DeployTest(unittest.TestCase):
    def setUp(self):
        root = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, root)
        origin = os.path.join(root, "origin")
        os.makedirs(os.path.join(origin, "deploy"))
        git(origin, "init", "-q", "-b", "master")
        shutil.copy(DEPLOY_SH, os.path.join(origin, "deploy", "deploy.sh"))
        for path, text in STUBS.items():
            write(os.path.join(origin, path), text)
        self.older = self.commit(origin, "one")
        self.newer = self.commit(origin, "two")
        self.server = os.path.join(root, "server")
        git(root, "clone", "-q", origin, self.server)
        write(os.path.join(root, "bin", "docker"), FAKE_DOCKER)
        self.docker_log = os.path.join(root, "docker.log")
        self.page_servers = os.path.join(root, "page-servers")
        write(self.page_servers, "old-pages\n", 0o644)
        self.images = os.path.join(root, "images")
        write(self.images, "", 0o644)
        self.env = dict(os.environ, IMAGES=self.images, PAGE_SERVERS=self.page_servers, NEW_PAGES="healthy", PATH=os.path.join(root, "bin") + os.pathsep + os.environ["PATH"],
                        DOCKER_LOG=self.docker_log)

    def commit(self, cwd, name):
        write(os.path.join(cwd, name), name, 0o644)
        git(cwd, "add", "-A")
        git(cwd, "commit", "-q", "-m", name)
        return git(cwd, "rev-parse", "HEAD")

    def run_deploy(self, commit, running, **env):
        git(self.server, "reset", "-q", "--hard", running)
        return subprocess.run(["deploy/deploy.sh", commit], cwd=self.server, env=dict(self.env, RUNNING=running, **env),
                              capture_output=True, text=True, stdin=subprocess.DEVNULL, timeout=60)

    def docker_calls(self):
        with open(self.docker_log) as handle:
            return handle.read().splitlines()

    def position(self, *words):
        """Where in the order of docker calls the first one with all these words is."""
        return next(at for at, call in enumerate(self.docker_calls()) if all(word in call for word in words))

    def running_page_servers(self):
        with open(self.page_servers) as handle:
            return handle.read().split()

    def deploy(self, commit, running, forward_only):
        result = self.run_deploy(commit, running, FOLIO_FORWARD_ONLY="1" if forward_only else "")
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        started = any(" up " in call and "backend" in call for call in self.docker_calls())
        return result.stdout, git(self.server, "rev-parse", "HEAD"), started

    def test_an_older_commit_from_ci_is_left_alone(self):
        output, head, started = self.deploy(self.older, running=self.newer, forward_only=True)
        self.assertIn("deploy: superseded", output)
        self.assertEqual(head, self.newer)
        self.assertFalse(started)

    def test_a_newer_commit_from_ci_ships(self):
        _, head, started = self.deploy(self.newer, running=self.older, forward_only=True)
        self.assertEqual(head, self.newer)
        self.assertTrue(started)

    def test_the_running_commit_can_be_deployed_again(self):
        output, _, started = self.deploy(self.newer, running=self.newer, forward_only=True)
        self.assertNotIn("superseded", output)
        self.assertTrue(started)

    def test_a_person_can_still_roll_back(self):
        _, head, started = self.deploy(self.older, running=self.newer, forward_only=False)
        self.assertEqual(head, self.older)
        self.assertTrue(started)

    def test_the_old_page_server_stops_only_after_the_new_one_showed_a_page(self):
        result = self.run_deploy(self.newer, self.older)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertLess(self.position("--scale frontend=2"), self.position("exec new-pages"))
        self.assertLess(self.position("exec new-pages"), self.position("stop old-pages"))
        self.assertEqual(self.running_page_servers(), ["new-pages"])

    def test_the_old_page_server_stays_when_the_new_one_never_works(self):
        result = self.run_deploy(self.newer, self.older, NEW_PAGES="starting", FOLIO_START_PATIENCE="1")
        self.assertEqual(result.returncode, 1)
        self.assertEqual(self.running_page_servers(), ["old-pages"])
        self.assertFalse(any("stop old-pages" in call for call in self.docker_calls()))
        self.assertEqual(git(self.server, "rev-parse", "HEAD"), self.older)

    def test_the_gateway_reads_a_new_caddyfile_without_stopping(self):
        self.run_deploy(self.newer, self.older)
        self.assertLess(self.position("caddy reload"), self.position(" up ", "backend"))
        self.assertFalse(any("--force-recreate" in call for call in self.docker_calls()))

    def test_room_is_made_before_the_images_are_pulled(self):
        write(self.images, "".join(f"{tag} id-of-{tag}\n" for tag in ("latest", self.newer, self.older, "undo", "forgotten")), 0o644)
        write(os.path.join(self.server, "backups", "previous-release"), "undo\n", 0o644)
        self.run_deploy(self.newer, self.older)
        self.assertLess(self.position("rmi id-of-forgotten"), self.position(" pull "))
        self.assertLess(self.position("builder prune"), self.position(" pull "))
        before_the_pull = self.docker_calls()[:self.position(" pull ")]
        self.assertEqual([call for call in before_the_pull if call.startswith("rmi")], ["rmi id-of-forgotten"])

    def test_a_deploy_says_how_full_the_disk_is(self):
        result = self.run_deploy(self.newer, self.older)
        self.assertRegex(result.stdout, r"deploy: disk: \S+ of \S+ used \(\d+%\)")

    def test_a_cache_that_cannot_be_trimmed_does_not_stop_a_deploy(self):
        result = self.run_deploy(self.newer, self.older, CACHE_TRIM_EXIT="1")
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertIn("could not trim the build cache", result.stdout)


if __name__ == "__main__":
    unittest.main()
