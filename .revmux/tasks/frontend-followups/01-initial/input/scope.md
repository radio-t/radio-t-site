# Scope

- One commit on branch frontend-followups
- Base: c06a2b7dbd4c9eb5d804b78fd8fc3dcdf869751b
- Target: 907130d54b9c045ef1c6a86af9e70833f95d7ab6
- Scale: 13 files changed, 162 insertions(+), 63 deletions(-)

```
git diff c06a2b7dbd4c9eb5d804b78fd8fc3dcdf869751b..907130d54b9c045ef1c6a86af9e70833f95d7ab6
git diff --stat c06a2b7dbd4c9eb5d804b78fd8fc3dcdf869751b..907130d54b9c045ef1c6a86af9e70833f95d7ab6
```

- Search tracked source at the target, always: `git grep <pattern> 907130d54b9c045ef1c6a86af9e70833f95d7ab6`
- Read a file from the working tree only while `git rev-parse HEAD` prints 907130d54b9c045ef1c6a86af9e70833f95d7ab6 and `git status --short -- <path>` prints nothing; otherwise read it with `git show 907130d54b9c045ef1c6a86af9e70833f95d7ab6:<path relative to the checkout root>`

## Read in full
- hugo/src/js/nav.js
- hugo/src/js/controllers/player_controller.js

## Read the hunks
- hugo/e2e/tests/navigation.spec.ts, hugo/e2e/tests/player.spec.ts
- hugo/e2e/run.sh
- Dockerfile, hugo/e2e/Dockerfile (npm 12 pin removed)
- README.md, hugo/e2e/support/fixtures.ts, hugo/vite.config.mjs (comments/docs)

## Ignore
- docs/backlog/completed/*.md (deleted)
- hugo/e2e/metrics/baseline.json (`_meta.commit` label only)
