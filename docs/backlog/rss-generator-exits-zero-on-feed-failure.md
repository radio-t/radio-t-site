---
worth: later
where: rss_generator/main.go:main
added: 2026-12-13
---
# rss_generator exits 0 when a feed fails

`main` logs a warning and moves on when `MakeFeed` or `Save` fails, and always exits 0. One archive HEAD
request that times out (10s client timeout, up to 20 per build for the `podcast` feed) aborts that feed, so
the previous `podcast.rss` stays in place without the new episode, and the build still passes. A failed `Save`
is worse: it writes through `os.Create`, so it can leave a truncated feed behind.

Fix: try every feed, then exit 1 when any failed; save through a temp file and rename, so a failure keeps the
old feed. Deferred because a bare exit 1 turns an archive-host blip into a red PR: CI's site comparison
(`.github/workflows/ci-build-site.yml`) runs the full container, generator included, once for the base and
once for the head on every PR that triggers the workflow, against the live `archive.rucast.net`. That needs a
retry for the HEAD requests or a CI run that skips the live lookups first. A non-zero exit also does nothing
for production until [updater-never-retries-failed-deploy](updater-never-retries-failed-deploy.md) is fixed.
Surfaced by the revmux review of the `build-failure-fixes` branch.
