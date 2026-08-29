# ops

Host-level maintenance units for the VPS. Installed from this checkout so the
box stays reproducible from a commit rather than from ad-hoc `ssh` edits.

## Install

```sh
cd ~/genuine.dev && git pull
sudo install -m644 ops/docker-prune.service ops/docker-prune.timer /etc/systemd/system/
sudo install -m644 -D ops/journald-size.conf /etc/systemd/journald.conf.d/00-size.conf
sudo systemctl daemon-reload
sudo systemctl enable --now docker-prune.timer
sudo systemctl restart systemd-journald
```

## What they do

| Unit | Purpose |
|---|---|
| `docker-prune.timer` | Sundays 04:00 (+ up to 30m jitter), catches up after downtime |
| `docker-prune.service` | Caps build cache at 6 GB, drops dangling images |
| `journald-size.conf` | Caps the journal at 200 MB |

Build cache is *capped*, not emptied — recently used layers survive so deploys
stay incremental. Rebuilding all six Go services plus the Vite bundle from
scratch is the heaviest thing this 2 vCPU box does.

## Mail

Sending and receiving are both off-box — see [MAIL.md](./MAIL.md). Nothing
mail-related runs on the VPS and no firewall change is needed for it.

## Check on it

```sh
systemctl list-timers docker-prune.timer   # when it next runs
systemctl status docker-prune.service      # last result
journalctl -u docker-prune.service         # what it reclaimed
docker system df                           # current usage
```

Run it early with `sudo systemctl start docker-prune.service`.
