"""Whose request the gateway says it is. Needs Docker. Run: python3 -m unittest discover -s deploy -p 'test_*.py'"""
import os
import re
import shutil
import subprocess
import time
import unittest
import uuid

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# Stands in for every app behind the gateway and answers with what it was told about the request.
APPS = """
{
	auto_https off
}
:3000, :3001, :8080, :8787 {
	respond "{header.X-Forwarded-For} {header.X-Forwarded-Proto}://{header.X-Forwarded-Host}"
}
"""

SITES = ["blog", "anneal", "sentinel"]


def docker(*args, **kwargs):
    return subprocess.run(["docker", *args], check=True, capture_output=True, text=True, **kwargs).stdout.strip()


def gateway_image():
    with open(os.path.join(ROOT, "docker-compose.prod.yml")) as handle:
        return re.search(r"image: (caddy:\S+)", handle.read()).group(1)


def docker_answers():
    return shutil.which("docker") and subprocess.run(["docker", "info"], capture_output=True).returncode == 0


@unittest.skipUnless(docker_answers(), "Docker is not running")
class GatewayTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.image = gateway_image()
        name = f"gateway-test-{uuid.uuid4().hex[:8]}"
        cls.apps, cls.gateway = f"{name}-apps", f"{name}-gateway"
        # The gateway takes a caller for Cloudflare by its address, so one network has addresses of Cloudflare's.
        cls.cloudflare, cls.elsewhere = f"{name}-cloudflare", f"{name}-elsewhere"
        cls.addClassCleanup(cls.remove)
        docker("network", "create", "--subnet", "173.245.48.0/24", cls.cloudflare)
        docker("network", "create", "--subnet", "198.51.100.0/24", cls.elsewhere)
        aliases = [flag for app in ("backend", "frontend", "anneal-app", "sentinel-api") for flag in ("--network-alias", app)]
        docker("run", "-d", "-i", "--name", cls.apps, "--network", cls.cloudflare, *aliases, "-e", f"APPS={APPS}", cls.image,
               "sh", "-c", 'echo "$APPS" > /tmp/apps && exec caddy run --config /tmp/apps --adapter caddyfile')
        docker("create", "--name", cls.gateway, "--network", cls.cloudflare, "-e", "DOMAIN=localhost",
               "-v", f"{ROOT}/gateway:/etc/caddy:ro", cls.image)
        docker("network", "connect", cls.elsewhere, cls.gateway)
        docker("start", cls.gateway)
        cls.wait_until_it_answers()

    @classmethod
    def remove(cls):
        subprocess.run(["docker", "rm", "-fv", cls.apps, cls.gateway], capture_output=True)
        subprocess.run(["docker", "network", "rm", cls.cloudflare, cls.elsewhere], capture_output=True)

    @classmethod
    def wait_until_it_answers(cls):
        for _ in range(40):
            try:
                cls.told("blog", cls.cloudflare, "173.245.48.200")
                return
            except subprocess.CalledProcessError:
                time.sleep(0.5)
        raise AssertionError(docker("logs", cls.gateway))

    @classmethod
    def told(cls, site, network, address, **headers):
        """What `site` is told when a request comes from `address` with these headers."""
        host = f"{site}.localhost"
        inside = docker("inspect", "-f", f'{{{{(index .NetworkSettings.Networks "{network}").IPAddress}}}}', cls.gateway)
        sent = [flag for name, value in headers.items() for flag in ("--header", f"{name.replace('_', '-')}: {value}")]
        return docker("run", "--rm", "--network", network, "--ip", address, "--add-host", f"{host}:{inside}", cls.image,
                      "wget", "-qO-", "-T", "5", "--no-check-certificate", *sent, f"https://{host}/api/status")

    def test_a_visitor_through_cloudflare_is_themselves(self):
        for site in SITES:
            with self.subTest(site=site):
                told = self.told(site, self.cloudflare, "173.245.48.200", CF_Connecting_IP="203.0.113.5", X_Forwarded_For="203.0.113.5")
                self.assertEqual(told, f"203.0.113.5 https://{site}.localhost")

    def test_a_visitor_through_cloudflare_cannot_name_another_address_or_host(self):
        # Cloudflare passes on what the visitor sent and adds to X-Forwarded-For; CF-Connecting-IP is its own.
        claims = {"X_Forwarded_For": "9.9.9.9, 203.0.113.5", "X_Forwarded_Host": "evil.example", "X_Forwarded_Proto": "http"}
        for site in SITES:
            with self.subTest(site=site):
                told = self.told(site, self.cloudflare, "173.245.48.200", CF_Connecting_IP="203.0.113.5", **claims)
                self.assertEqual(told, f"203.0.113.5 https://{site}.localhost")

    def test_whoever_goes_around_cloudflare_is_the_address_they_connect_from(self):
        for site in SITES:
            with self.subTest(site=site):
                told = self.told(site, self.elsewhere, "198.51.100.200", CF_Connecting_IP="203.0.113.5", X_Forwarded_For="203.0.113.5")
                self.assertEqual(told, f"198.51.100.200 https://{site}.localhost")


if __name__ == "__main__":
    unittest.main()
