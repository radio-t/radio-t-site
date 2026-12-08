# Goal

- Last round before merge: should anything in this diff not ship? None is a valid answer
- Counts: defect in hugo/src/js, e2e tests, run.sh, Dockerfiles; breaks a later build/test; misleading doc/comment
- Purpose (follow-ups to PR #559, Vite migration):
  - player: label click on loaded episode defers seek until duration known (WebKit clamped to 0)
  - nav.js: in-page anchor click saves scroll, so Back to an unscrolled entry goes to top
  - nav.js: load-time scroll retry only if reader did not scroll/navigate since first restore
  - nav.js: failed back/forward fetch or standalone page via back/forward: reload(), not assign()
  - e2e test per fix; back-then-forward test waits on held request, not a sleep
  - run.sh prints build output on failure; npm 12 pin dropped (Node 26 has npm 11.21.3)
- Correct only if:
  - unlabelled clicks still toggle play/pause
  - click-driven fallbacks still use assign()
  - superseded visits never navigate
  - new tests fail without the fix
