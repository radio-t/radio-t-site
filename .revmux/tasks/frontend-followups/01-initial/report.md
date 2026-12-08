# Review: frontend-followups / 01-initial

scope: `/Users/umputun/dev.umputun/radio-t.com/radio-t-site/.claude/worktrees/frontend-followups/.revmux/tasks/frontend-followups/01-initial/input/scope.md`

## Minor

### Edited frozenClock comment says debounce/throttle stop firing, which is false for es-toolkit

`hugo/e2e/support/fixtures.ts:8-9`

The change edited the comment from 'lodash debounce/throttle stop firing' to 'debounce/throttle stop firing'. frozenClock uses `page.clock.setFixedTime(NOW)` (line 30). That call freezes Date.now/new Date but keeps timers running. The old wording was right for lodash, whose debounce is gated on Date.now.

The site now imports debounce/throttle from es-toolkit 1.53.2 (player_controller.js:1). es-toolkit's debounce uses only setTimeout/clearTimeout, so with `frozenClock: true` (visual.spec.ts:53, metrics.spec.ts:26) debounced handlers still fire: the player loading-state debounce, `seekLater`, and search. es-toolkit's throttle compares `Date.now() - pendingAt >= throttleMs`. It fires the leading call, stays silent while calls keep arriving, and can still fire through debounce once calls stop.

Anyone picking or debugging frozenClock from this comment gets the wrong idea of what breaks. The same claim is repeated in hugo/e2e/README.md. Comment only, no runtime effect.

Fix: Reword to: `// true: Date.now() never moves (stable screenshots); timers still run, so debounce fires, but throttle (es-toolkit compares Date.now()) stays silent while calls keep coming. false: time starts at NOW and flows normally.` Make the same correction in hugo/e2e/README.md.

Verifier: es-toolkit 1.53.2 debounce only uses setTimeout, and setFixedTime keeps timers running, so debounce still fires. Throttle only falls back to debounce edges. The commit meant to fix this stale comment and kept the false claim. Rewording one comment line is cheap.

_confidence: 99 | sources: bugs+impl, arch+quality, docs+tests, adversarial-codex | lenses: impl, quality, comments, adversarial | verdict: confirmed_

### Reload-scroll test never reaches the retry branch, so the new `untouched` guard is untested

`hugo/e2e/tests/navigation.spec.ts:374-397`

The test saves position [0,500] and reloads '/'. startNav runs from a module script after parsing, and the page is already tall enough: the test polls scrollY to 500 while `load` is still held. So `landed === 500 === position[1]`. At nav.js:264, `if (untouched && landed < position[1])` is false because `landed < position[1]` is false, and the body never runs whatever `untouched` is.

Changing that line to `if (landed < position[1]) window.scrollTo(...position)` drops both halves of `untouched` (scrollY===landed and entryId===restoredId), and this test stays green. The guard only matters when the page is too short at restore (`landed < position[1]`) and the reader scrolls or navigates in place before `load`.

No test reaches the retry at all, in either its suppression case or its success case. The existing 'reload ... keep the scroll position' test waits for `load` through settle(), so the first restore alone satisfies it.

Fix: Add a case where the page is still short at restore: hold the episode's show-notes image requests, or seed `nav-scrolls` in sessionStorage with a Y beyond the pre-load page height, so landed < position. Scroll up before releasing and assert the position stays put. Add the matching case without the scroll and assert the retry still reaches the saved position.

Verifier: The test polls scrollY to 500 before release. That means either the restore landed at 500, so landed < position[1] is false, or load had already fired before the scroll to 100. In both cases removing `untouched` keeps the test green. The test only catches the old scrollY<position regression, through the landed<position half.

_confidence: 80 | sources: docs+tests | lenses: tests | verdict: confirmed_

### Load-time retry guard counts scroll changes the browser makes as reader scrolling

`hugo/src/js/nav.js:263-264`

The new guard `untouched = entryId === restoredId && window.scrollY === landed` (nav.js:263) treats an exact scrollY match as proof that the reader did not scroll. But scrollY also changes with no input:

- Scroll anchoring: Chrome and Firefox enable CSS scroll anchoring by default, and the site sets no `overflow-anchor`. When content above the anchor grows or shrinks, the browser shifts scrollY.
- Clamping: when the page gets shorter while scrolled to its max, scrollY is clamped down.

Why the layout changes after the restore: startNav runs synchronously during app.js module evaluation. Stimulus 1.1's `Application.start()` awaits domReady, so controllers connect afterwards. podcast-content's connect() then runs `removeFirstImage()` and `timeLabels()`. The removed image is the episode cover at the top of `.post-podcast-content` (`![](…rtNNNN.jpg)`). It has no width/height, and `visibility:hidden` under `.no-js` keeps its layout space.

Trigger: reload an episode page (or the home list, li.html) scrolled below the cover, when the cover already has a size at startNav. Removing it shifts scrollY by the cover height through anchoring, or through the clamp when the restore was clamped. At `load`, `untouched` is false and the retry is skipped. The old `scrollY < position[1]` check re-scrolled to the saved position. Result: in Chrome/Firefox the reader ends up about one cover height off the saved position. This also happens when the restore was not clamped (landed === position[1]), so the trigger is wider than the clamped case the finding named.

The finding's 'saved inside the comments' example is weak. remark42 sizes its iframe from comments fetched after mount, which is [Inference] usually after `load`, so the old retry could not reach that position either. A deep show-notes position with unloaded images further down is the realistic clamped case.

The e2e suite does not show the problem. It serves images through page.route, so they are [Inference] still unsized at startNav and removing the cover moves nothing. Nobody has reproduced this in a browser. Whether the cover has a size at startNav on a warm-cache production reload is unverified.

The 'reader comes back to exactly the clamped offset' case is negligible.

Fix: Detect reader intent from input, not from scrollY equality. Between the restore and `load`, set a flag from passive `wheel`/`touchmove`/`keydown`/`pointerdown` listeners (removed on load). At load, retry when `!flag && entryId === restoredId && window.scrollY < position[1]`.

Verifier: Mechanism verified: no overflow-anchor, Stimulus 1.1 connects after startNav, removeFirstImage drops an unsized image above the viewport. Whether the image has a size at startNav is unverified, and e2e passes because route-fulfilled images arrive late. The comments example is weak.

_confidence: 60 | sources: bugs+impl, arch+quality, docs+tests, adversarial-codex | lenses: bugs, impl, quality, comments, adversarial | verdict: refined_

## Sources

| agent | executor | model | effort | tokens | raised | status |
| --- | --- | --- | --- | --- | --- | --- |
| bugs+impl | claude | claude-opus-5-5 (requested opus) | xhigh | 2219579 | 2 | ok |
| arch+quality | claude | claude-opus-5-5 (requested opus) | xhigh | 2296571 | 2 | ok |
| docs+tests | claude | claude-opus-5-5 (requested opus) | xhigh | 1729459 | 3 | ok |
| adversarial-codex | codex | gpt-6.2-sol | xhigh | 144177 | 2 | ok |
