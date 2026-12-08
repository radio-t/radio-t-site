# Verification already done

- The four new e2e tests failed on the old code in chromium, firefox and webkit; they pass with the fix
- The reworked back-then-forward test fails in all three browsers with onPopState's `visitId++` removed
- Full e2e suite: 306/306 passed in chromium, firefox and webkit
- oxlint, prettier, Vite build and size-limit pass under npm 11.21.3
- Root Dockerfile build stage builds without the npm 12 pin

# Constraints

- The e2e suite needs Docker: reviewers cannot run it; do not try
