# Review: pr-563 / 01-initial

scope: `/Users/umputun/dev.umputun/radio-t.com/radio-t-site/.revmux/tasks/pr-563/01-initial/input/scope.md`

No findings.

## Pre-existing

### Failed /find request does not trigger a retry on Back when the reader left while it was still pending

`hugo/src/js/controllers/avatars_controller.js:36-40`

The new catch block removes `data-loaded` and is commented `// remark42 unreachable: no avatars, and the next visit to the page tries again`. That retry only works if the request fails before the reader leaves the page.

Forward visits (`push`) fetch fresh HTML, so the strip retries there anyway. Back/forward is different: it restores the body snapshot that `cacheSnapshot()` cloned when the reader navigated away (nav.js:83-91, called at nav.js:177). `onceVisible` sets `data-loaded="true"` before calling `fn` (avatars_controller.js:13), and the code adds the `loaded` class at line 32.

Trigger: remark42 is unreachable in a way that times out instead of failing at once (host down, packets dropped). The reader is on the home page and the first strip starts loading. The reader clicks a post before the fetch fails, so the snapshot keeps `data-loaded="true"`, the `loaded` class and an empty strip. When the fetch fails later, the catch removes the attribute from the detached original element, not from the cached clone. On Back, Stimulus reconnects the clone, `onceVisible` returns early at line 9, and the strip stays empty. It is never requested again on that visit, even after remark42 recovers.

The snapshot behaviour already existed for a slow request that later succeeds, so the root cause is pre-existing. The new code and its comment claim a retry that this path never gets, and a maintainer who trusts the comment won't look for the gap.

Fix: Set `data-loaded="true"` only after the avatars have rendered, not in `onceVisible` before `fn` runs. A snapshot taken mid-request is then restored without the flag, and the strip tries again: `fetchJSON` hands it the pending request for that URL from `throttleMap` instead of starting a new one. `observer.disconnect()` already stops a second run on the live element, and the catch no longer needs `removeAttribute('data-loaded')`. At minimum, narrow the comment, e.g. "a later visit tries again, if the request failed before the page was left".

Verifier: The mechanism is real: onceVisible sets data-loaded before fn (line 13, untouched) and nav.js snapshots mid-request (untouched). Master never re-requested on Back in any failure case and leaves the slow-success strip empty too. The PR's catch only improves things, and its comment is wrong only when remark42 hangs, the reader leaves, and remark42 recovers before Back, which nobody would notice.

_confidence: 99 | sources: bugs+impl, docs+tests, adversarial-codex | lenses: bugs, impl, comments, docs, adversarial | verdict: pre_existing_

## Rejected

### The outage test comment narrates its assertions

`hugo/e2e/tests/ui.spec.ts:386`

The supplied AGENTS.md allows a test comment only to name the defect a regression test pins. This comment restates the idle-state assertions instead.
Impact: the new test departs from the project's test-comment convention.

Fix: Remove the inline comment.

Verifier: No AGENTS.md exists in the repo; the cited rule is the maintainer's personal global codex config, not a project document. ui.spec.ts itself sets the opposite precedent, with inline explanatory comments inside test bodies at lines 180, 246, 266, 302 and 336, so no project convention is violated.

_confidence: 95 | sources: adversarial-codex | lenses: adversarial | verdict: rejected_

## Sources

| agent | executor | model | effort | tokens | raised | status |
| --- | --- | --- | --- | --- | --- | --- |
| bugs+impl | claude | claude-opus-5-5 (requested opus) | xhigh | 716695 | 1 | ok |
| arch+quality | claude | claude-opus-5-5 (requested opus) | xhigh | 1561075 | 0 | ok, nothing raised |
| docs+tests | claude | claude-opus-5-5 (requested opus) | xhigh | 682243 | 1 | ok |
| adversarial-codex | codex | gpt-6.2-sol | xhigh | 104914 | 2 | ok |
