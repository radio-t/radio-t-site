---
worth: later
where: updater/updater.sh
added: 2026-12-13
---
# updater never retries a failed deploy

`updater.sh` decides whether to deploy by comparing the checkout's HEAD with `@{u}`. Once `git pull` moves
HEAD, the run counts as deployed: a failed `docker compose build hugo` or `docker compose run --rm hugo` still
prints "update completed", and the next poll from `updater/entrypoint.sh` over ssh sees HEAD equal to
upstream and does nothing. A failed deploy stays failed until the next push to master. The script also
ignores the build and run exit status: compose and hugo errors reach the updater log through ssh, but the
run still ends in "update completed" and exits 0.

Fix: stop on a failed pull, build or run, record the deployed commit in a state file after a successful run,
and compare upstream with that file instead of HEAD. Deferred because it changes the production deploy loop:
a failing build would then retry on every poll, so it needs a deploy check of its own on the server.
Surfaced by the revmux review of the post-#562 cleanup branch (#564); `exec.sh` now exits non-zero on a
hugo failure, which this fix would build on.
