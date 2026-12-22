"""Tests for what `deploy/deploy-manual.sh` refuses and how it builds, with docker and deploy.sh faked.
Run: python3 -m unittest discover -s deploy -p 'test_*.py'"""
import os
import shutil
import subprocess
import tempfile
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# `compose ps -q backend` names a container and `inspect` answers with the commit it was "built from".
FAKE_DOCKER = """#!/bin/sh
echo "$*" >> "$DOCKER_CALLS"
case "$*" in
  *"ps -q backend"*) echo container ;;
  inspect*) if [ -f "$DOCKER_CALLS.released" ]; then cat "$DOCKER_CALLS.released"; else echo "$RUNNING"; fi ;;
  build*) [ -z "$DURING_BUILD" ] || echo "$DURING_BUILD" > "$DOCKER_CALLS.released" ;;
esac
"""


def git(cwd, *args):
    return subprocess.run(["git", *args], cwd=cwd, check=True, capture_output=True, text=True).stdout.strip()


def write(path, text, mode=0o644):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w") as handle:
        handle.write(text)
    os.chmod(path, mode)


class DeployManualTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        root = self.tmp.name
        self.origin = os.path.join(root, "origin")
        self.checkout = os.path.join(root, "checkout")
        self.calls = os.path.join(root, "docker-calls")
        for script in ("deploy/deploy-manual.sh", "scripts/check-migrations.py"):
            os.makedirs(os.path.dirname(os.path.join(self.origin, script)), exist_ok=True)
            shutil.copy(os.path.join(ROOT, script), os.path.join(self.origin, script))
        write(os.path.join(self.origin, "deploy/deploy.sh"), '#!/bin/sh\necho "deployed $1 forward-only=$FOLIO_FORWARD_ONLY"\n', 0o755)
        write(os.path.join(self.origin, "backend/migrations/0001_posts.sql"), "create table posts (id int);\n")
        write(os.path.join(self.origin, ".gitignore"), ".env\n")
        write(os.path.join(root, "bin/docker"), FAKE_DOCKER, 0o755)
        git(self.origin, "init", "-q", "-b", "master")
        self.running = self.commit("first")
        git(root, "clone", "-q", self.origin, self.checkout)
        write(os.path.join(self.checkout, ".env"), "SITE_URL=https://example.test\n")
        self.path = os.path.join(root, "bin") + os.pathsep + os.environ["PATH"]
        self.meminfo = os.path.join(root, "meminfo")
        self.free_memory(available_gb=3, swap_gb=5)

    def free_memory(self, available_gb, swap_gb):
        write(self.meminfo, "MemTotal: 4000000 kB\nMemAvailable: %d kB\nSwapFree: %d kB\n" % (available_gb << 20, swap_gb << 20))

    def tearDown(self):
        self.tmp.cleanup()

    def commit(self, message):
        git(self.origin, "add", "-A")
        git(self.origin, "-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "-m", message)
        return git(self.origin, "rev-parse", "HEAD")

    def deploy(self, during_build=""):
        env = dict(os.environ, PATH=self.path, DOCKER_CALLS=self.calls, RUNNING=self.running, MEMINFO=self.meminfo,
                   DURING_BUILD=during_build)
        return subprocess.run(
            ["bash", "deploy/deploy-manual.sh"], cwd=self.checkout, env=env, capture_output=True, text=True
        )

    def docker_calls(self):
        with open(self.calls) as handle:
            return handle.read()

    def test_refuses_a_migration_that_would_lose_data_before_building_anything(self):
        write(os.path.join(self.origin, "backend/migrations/0002_drop.sql"), "drop table posts;\n")
        self.commit("drop")
        done = self.deploy()
        self.assertEqual(done.returncode, 1, done.stdout + done.stderr)
        self.assertIn("could lose data", done.stderr)
        self.assertNotIn("build", self.docker_calls())
        self.assertEqual(git(self.checkout, "rev-parse", "HEAD"), self.running)

    def test_does_not_start_a_build_the_server_has_no_memory_for(self):
        self.free_memory(available_gb=2, swap_gb=2)
        self.commit_change()
        done = self.deploy()
        self.assertEqual(done.returncode, 1, done.stdout + done.stderr)
        self.assertIn("Add swap", done.stderr)
        self.assertFalse(os.path.exists(self.calls), "docker was called")
        self.assertEqual(git(self.checkout, "rev-parse", "HEAD"), self.running)

    def commit_change(self):
        write(os.path.join(self.origin, "README.md"), "change\n")
        return self.commit("change")

    def test_will_not_replace_a_release_that_went_out_while_it_was_building(self):
        latest = self.commit_change()
        done = self.deploy(during_build="f" * 40)
        self.assertEqual(done.returncode, 0, done.stdout + done.stderr)
        self.assertIn("deployed %s forward-only=1" % latest, done.stdout)

    def test_builds_and_deploys_an_additive_release_on_one_core(self):
        write(os.path.join(self.origin, "backend/migrations/0002_tags.sql"), "create table tags (id int);\n")
        latest = self.commit("tags")
        done = self.deploy()
        self.assertEqual(done.returncode, 0, done.stdout + done.stderr)
        self.assertIn("deployed %s forward-only=\n" % latest, done.stdout)
        self.assertIn("CARGO_BUILD_JOBS=1", self.docker_calls())

    def test_the_env_file_can_give_the_build_more_cores(self):
        with open(os.path.join(self.checkout, ".env"), "a") as handle:
            handle.write("DEPLOY_BUILD_JOBS=2\n")
        self.assertEqual(self.deploy().returncode, 0)
        self.assertIn("CARGO_BUILD_JOBS=2", self.docker_calls())


if __name__ == "__main__":
    unittest.main()
