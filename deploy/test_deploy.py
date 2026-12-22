"""Which commits deploy.sh ships. Run: python3 -m unittest discover -s deploy -p 'test_*.py'"""
import os
import shutil
import subprocess
import tempfile
import unittest

DEPLOY_SH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "deploy.sh")

# Answers the few questions deploy.sh asks and records every call.
FAKE_DOCKER = """#!/usr/bin/env bash
echo "$*" >> "$DOCKER_LOG"
case "$*" in
  *" ps -q backend") echo container ;;
  inspect*) echo "$RUNNING" ;;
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


class ForwardOnlyTest(unittest.TestCase):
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
        self.env = dict(os.environ, PATH=os.path.join(root, "bin") + os.pathsep + os.environ["PATH"],
                        DOCKER_LOG=self.docker_log)

    def commit(self, cwd, name):
        write(os.path.join(cwd, name), name, 0o644)
        git(cwd, "add", "-A")
        git(cwd, "commit", "-q", "-m", name)
        return git(cwd, "rev-parse", "HEAD")

    def deploy(self, commit, running, forward_only):
        git(self.server, "reset", "-q", "--hard", running)
        env = dict(self.env, RUNNING=running, FOLIO_FORWARD_ONLY="1" if forward_only else "")
        result = subprocess.run(["deploy/deploy.sh", commit], cwd=self.server, env=env, capture_output=True,
                                text=True, stdin=subprocess.DEVNULL, timeout=60)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        with open(self.docker_log) as handle:
            started = any(" up " in line and "backend" in line for line in handle)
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


if __name__ == "__main__":
    unittest.main()
