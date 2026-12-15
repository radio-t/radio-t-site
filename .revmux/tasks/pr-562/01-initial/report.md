# Review: pr-562 / 01-initial

scope: `/Users/umputun/dev.umputun/radio-t.com/radio-t-site/.revmux/tasks/pr-562/01-initial/input/scope.md`

## Minor

### The code-point fallback for browsers without Intl.Segmenter is never tested, unlike the existing replaceChildren fallback test

`hugo/e2e/tests/ui.spec.ts:168-206`

`graphemes()` in hugo/src/js/utils.js:46 falls back to `Array.from(text)` (code points) when `Intl.Segmenter` is missing. Segmenter shipped in Chrome 87, Firefox 125 and Safari 14.1, all newer than the vite TARGET (chrome80/firefox72/safari14), so real supported users (Firefox 72–124, Chrome 80–86, Safari 14.0) take this branch. Every e2e project runs on browsers that have Segmenter (playwright.config.ts: Desktop Chrome/Firefox/Safari), and nothing removes it. The new test's flag case (`ж×119🇺🇦👍🏽` expecting `ж×119🇺🇦…`) would give `ж×119🇺…` under the fallback, so it cannot be exercising that branch. The project already tests fallbacks for APIs newer than the target by deleting them: ui.spec.ts:395 `sidebar and search work without replaceChildren (Chrome < 86, Firefox < 78)` removes `replaceChildren` with `addInitScript` and checks that the sidebar still renders. The new fallback gets no such test.

Impact: if the fallback goes back to UTF-16 slicing (`text.slice`/`substr`, the emoji-in-half bug this PR fixes), or if it throws, Firefox 72–124 users see a garbled or blank sidebar while CI stays green. This also breaks from the precedent at ui.spec.ts:395 for testing fallbacks to APIs newer than the target.

Fix: Add a test like ui.spec.ts:395: `await context.addInitScript(() => { delete (Intl as any).Segmenter; })`, route /api/v1/last/** to a comment `<p>${'ж'.repeat(119)}😀 конец</p>`, and expect the snippet to be `${'ж'.repeat(119)}😀…`, which keeps the emoji whole with no lone surrogate.

Verifier: graphemes() fallback is reached by supported targets (chrome80/firefox72 < Segmenter's Chrome 87/Firefox 125) and no e2e deletes Intl.Segmenter, unlike the replaceChildren precedent at ui.spec.ts:395 (whose 'Chrome < 86, Firefox < 78' simulation now also misses Segmenter); a precedent deviation, minor.

_confidence: 80 | sources: docs+tests | lenses: tests | verdict: confirmed_

## Pre-existing

### Snippet extraction includes the body of closed disclosure sections

`hugo/src/js/utils.js:65`

Remark42's Markdown help documents closed `<details>` sections, and its formatter test confirms the resulting HTML reaches comment consumers with the folded text intact. `doc.body.textContent` extracts that text alongside the summary. This defect is pre-existing because `innerText` on the old detached div also returned descendant text. [HTML Standard](https://html.spec.whatwg.org/multipage/dom.html#the-innertext-idl-attribute)
Impact: A comment that starts with a closed spoiler can reveal its folded text in the sidebar before the reader opens it.

Fix: Keep the first summary of each closed `<details>` element and omit its folded body before extracting the snippet.

_confidence: 95 | sources: adversarial-codex | lenses: adversarial_

## Immaterial

### The documented snippet limit omits the ellipsis

`hugo/src/js/utils.js:56`

[docs] The comment describes `length` as the maximum result length. The function can retain that many text characters and then append an ellipsis, which the new UI test explicitly expects.
Impact: A comment starting with 121 letters produces a 121-character snippet under the documented 120-character maximum.

Fix: Document `length` as the text budget before the ellipsis.

Verifier: True that the output can be length+1 because "…" is appended, but the append is two lines below the comment. The only caller (LastComments.jsx) uses the default and sizes nothing to an exact count, so no maintainer is misled into a wrong edit.

_confidence: 98 | sources: adversarial-codex | lenses: adversarial | verdict: immaterial_

### Whitespace normalization replaces nonbreaking spaces

`hugo/src/js/utils.js:65`

The HTML parser decodes `&nbsp;` to U+00A0. The new `\s+` replacement then turns it into an ordinary space. The previous detached-div extraction preserved that character. [Unicode Line Breaking Algorithm](https://www.unicode.org/reports/tr14/#GL)
Impact: A snippet containing `64&nbsp;ГБ` can wrap between the value and its unit when it reaches the edge of the sidebar.

Fix: Normalize ordinary HTML whitespace while preserving nonbreaking spaces.

Verifier: True that JS \s matches U+00A0, and the old innerText-on-a-detached-div path (which returns textContent) kept it. But the only effect is that a rare user-typed nbsp may allow a line break in a wrapping sidebar snippet. The text itself is unchanged and nobody would notice.

_confidence: 95 | sources: adversarial-codex | lenses: adversarial | verdict: immaterial_

### PICTURE_SNIPPET is exported but nothing outside utils.js imports it

`hugo/src/js/utils.js:54`

The change adds `export const PICTURE_SNIPPET = '[картинка]'`, but only `getTextSnippet` in the same file uses it (line 66). Searching `hugo/src` and `hugo/e2e` found no importer. The new e2e test in `hugo/e2e/tests/ui.spec.ts` types the string `'[картинка]'` itself, and no e2e spec imports anything from `src/js`.

This goes against how the codebase handles exports. Every other export in `utils.js` (getLocalStorage, getUnits, parseTime, composeTime, loadScript, everyWhileVisible, externalLinksInNewTab) is used by at least one other module. Constants and helpers used only inside their own file stay unexported, for example `DIACRITICS`, `escapeRegExp` and `flatten` in `dom.js`. The same change keeps its own helper `graphemes()` unexported too.

Impact: `PICTURE_SNIPPET` looks like a shared string that other code relies on, but nothing does. A maintainer who changes the placeholder has to find the hardcoded copy in `ui.spec.ts` separately.

Fix: Remove `export` from `PICTURE_SNIPPET` (make it a module-private const like `graphemes`).

Verifier: PICTURE_SNIPPET does have no importer, but the claimed precedent isn't consistent: nav.js exports clearCache (nav.js:93) and uses it only in nav.js:287. Removing the export also doesn't address the stated impact (the hardcoded copy in ui.spec.ts), so this is a style preference.

_confidence: 75 | sources: arch+quality | lenses: architecture, quality | verdict: immaterial_

### The sidebar fetches comments before navigation checks the destination

`hugo/src/js/components/LastComments.jsx:54`

The existing `nav:visit` listener runs before `nav.js` decides whether it can swap in the destination. With `fresh: true`, it starts a new Remark42 request even for standalone destinations such as `/1000/`, which trigger a full page load and have no sidebar. The existing standalone navigation test confirms that fallback path. At the merge base, the request used the already-populated JavaScript cache.
Impact: Opening the `/1000/` link from episode 1000 after the initial sidebar fetch has settled starts an unnecessary `/api/v1/last/30` request.

Fix: Keep the initial update and refresh on `nav:render`, which fires after a successful in-place swap.

Verifier: True that nav:visit now issues a fresh /last/30 before nav.js falls back to a full load, but the only trigger is a rare show-notes link to a standalone page (one in content) costing one likely-aborted GET nobody observes, while moving to nav:render would delay every in-place sidebar refresh.

_confidence: 95 | sources: adversarial-codex | lenses: adversarial | verdict: immaterial_

## Sources

| agent | executor | model | effort | tokens | raised | status |
| --- | --- | --- | --- | --- | --- | --- |
| bugs+impl | claude | claude-opus-5-5 (requested opus) | xhigh | 740735 | 0 | ok, nothing raised |
| arch+quality | claude | claude-opus-5-5 (requested opus) | xhigh | 755254 | 1 | ok |
| docs+tests | claude | claude-opus-5-5 (requested opus) | xhigh | 725827 | 1 | ok |
| adversarial-codex | codex | gpt-6.2-sol | xhigh | 117095 | 4 | ok |
