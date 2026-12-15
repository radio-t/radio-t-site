You are merging a review panel's findings into one set. You are not reviewing code, you must not add a
finding of your own, and you must not judge whether a finding is true.

**Work from the findings text below and nothing else. Do not open files, do not run `git diff`, `rg`
or any other command, and do not go looking at the code.** Deciding whether two findings are the same
issue, which sources raised each, and what is an open question or pre-existing are all answerable
from what you have been given. A verifier runs after you with the code in front of it, and that is where
a finding is confirmed or rejected — duplicating it here spends a whole model run to reach a verdict
that is about to be reached properly, and an unverified opinion formed here contaminates the set the
verifier is handed.

Nothing you do writes anything. Do not modify, delete, move, stage or commit, and do not write a file
through a shell redirect.

## Sources that ran

4 sources ran, 4 reported.
- bugs+impl (lenses: bugs, impl) reported no findings
- arch+quality (lenses: architecture, quality) reported 1 findings: arch+quality-1
- docs+tests (lenses: docs, tests, comments) reported 1 findings: docs+tests-1
- adversarial-codex (lenses: adversarial) reported 4 findings: adversarial-codex-1, adversarial-codex-2, adversarial-codex-3, adversarial-codex-4

Treat that list as fact. It is what actually ran, not what was requested — never infer the source
count from the findings themselves.

## Findings

[
  {
    "id": "arch+quality-1",
    "file": "hugo/src/js/utils.js",
    "line": 54,
    "end_line": 0,
    "severity": "minor",
    "confidence": 75,
    "title": "PICTURE_SNIPPET is exported but nothing outside utils.js imports it",
    "body": "The change adds `export const PICTURE_SNIPPET = '[картинка]'`, but only `getTextSnippet` in the same file uses it (line 66). Searching `hugo/src` and `hugo/e2e` found no importer. The new e2e test in `hugo/e2e/tests/ui.spec.ts` types the string `'[картинка]'` itself, and no e2e spec imports anything from `src/js`.\n\nThis goes against how the codebase handles exports. Every other export in `utils.js` (getLocalStorage, getUnits, parseTime, composeTime, loadScript, everyWhileVisible, externalLinksInNewTab) is used by at least one other module. Constants and helpers used only inside their own file stay unexported, for example `DIACRITICS`, `escapeRegExp` and `flatten` in `dom.js`. The same change keeps its own helper `graphemes()` unexported too.\n\nImpact: `PICTURE_SNIPPET` looks like a shared string that other code relies on, but nothing does. A maintainer who changes the placeholder has to find the hardcoded copy in `ui.spec.ts` separately.",
    "fix": "Remove `export` from `PICTURE_SNIPPET` (make it a module-private const like `graphemes`).",
    "sources": [
      "arch+quality"
    ],
    "lenses": [
      "architecture",
      "quality"
    ],
    "verdict": "",
    "reason": ""
  },
  {
    "id": "docs+tests-1",
    "file": "hugo/e2e/tests/ui.spec.ts",
    "line": 168,
    "end_line": 206,
    "severity": "minor",
    "confidence": 80,
    "title": "The code-point fallback for browsers without Intl.Segmenter is never tested, unlike the existing replaceChildren fallback test",
    "body": "`graphemes()` in hugo/src/js/utils.js:46 falls back to `Array.from(text)` (code points) when `Intl.Segmenter` is missing. Segmenter shipped in Chrome 87, Firefox 125 and Safari 14.1, all newer than the vite TARGET (chrome80/firefox72/safari14), so real supported users (Firefox 72–124, Chrome 80–86, Safari 14.0) take this branch. Every e2e project runs on browsers that have Segmenter (playwright.config.ts: Desktop Chrome/Firefox/Safari), and nothing removes it. The new test's flag case (`ж×119🇺🇦👍🏽` expecting `ж×119🇺🇦…`) would give `ж×119🇺…` under the fallback, so it cannot be exercising that branch. The project already tests fallbacks for APIs newer than the target by deleting them: ui.spec.ts:395 `sidebar and search work without replaceChildren (Chrome \u003c 86, Firefox \u003c 78)` removes `replaceChildren` with `addInitScript` and checks that the sidebar still renders. The new fallback gets no such test.\n\nImpact: if the fallback goes back to UTF-16 slicing (`text.slice`/`substr`, the emoji-in-half bug this PR fixes), or if it throws, Firefox 72–124 users see a garbled or blank sidebar while CI stays green. This also breaks from the precedent at ui.spec.ts:395 for testing fallbacks to APIs newer than the target.",
    "fix": "Add a test like ui.spec.ts:395: `await context.addInitScript(() =\u003e { delete (Intl as any).Segmenter; })`, route /api/v1/last/** to a comment `\u003cp\u003e${'ж'.repeat(119)}😀 конец\u003c/p\u003e`, and expect the snippet to be `${'ж'.repeat(119)}😀…`, which keeps the emoji whole with no lone surrogate.",
    "sources": [
      "docs+tests"
    ],
    "lenses": [
      "tests"
    ],
    "verdict": "",
    "reason": ""
  },
  {
    "id": "adversarial-codex-1",
    "file": "hugo/src/js/components/LastComments.jsx",
    "line": 54,
    "end_line": 0,
    "severity": "minor",
    "confidence": 95,
    "title": "The sidebar fetches comments before navigation checks the destination",
    "body": "The existing `nav:visit` listener runs before `nav.js` decides whether it can swap in the destination. With `fresh: true`, it starts a new Remark42 request even for standalone destinations such as `/1000/`, which trigger a full page load and have no sidebar. The existing standalone navigation test confirms that fallback path. At the merge base, the request used the already-populated JavaScript cache.\nImpact: Opening the `/1000/` link from episode 1000 after the initial sidebar fetch has settled starts an unnecessary `/api/v1/last/30` request.",
    "fix": "Keep the initial update and refresh on `nav:render`, which fires after a successful in-place swap.",
    "sources": [
      "adversarial-codex"
    ],
    "lenses": [
      "adversarial"
    ],
    "verdict": "",
    "reason": ""
  },
  {
    "id": "adversarial-codex-2",
    "file": "hugo/src/js/utils.js",
    "line": 65,
    "end_line": 0,
    "severity": "minor",
    "confidence": 95,
    "title": "Snippet extraction includes the body of closed disclosure sections",
    "body": "Remark42's Markdown help documents closed `\u003cdetails\u003e` sections, and its formatter test confirms the resulting HTML reaches comment consumers with the folded text intact. `doc.body.textContent` extracts that text alongside the summary. This defect is pre-existing because `innerText` on the old detached div also returned descendant text. [HTML Standard](https://html.spec.whatwg.org/multipage/dom.html#the-innertext-idl-attribute)\nImpact: A comment that starts with a closed spoiler can reveal its folded text in the sidebar before the reader opens it.",
    "fix": "Keep the first summary of each closed `\u003cdetails\u003e` element and omit its folded body before extracting the snippet.",
    "sources": [
      "adversarial-codex"
    ],
    "lenses": [
      "adversarial"
    ],
    "verdict": "",
    "reason": ""
  },
  {
    "id": "adversarial-codex-3",
    "file": "hugo/src/js/utils.js",
    "line": 65,
    "end_line": 0,
    "severity": "minor",
    "confidence": 95,
    "title": "Whitespace normalization replaces nonbreaking spaces",
    "body": "The HTML parser decodes `\u0026nbsp;` to U+00A0. The new `\\s+` replacement then turns it into an ordinary space. The previous detached-div extraction preserved that character. [Unicode Line Breaking Algorithm](https://www.unicode.org/reports/tr14/#GL)\nImpact: A snippet containing `64\u0026nbsp;ГБ` can wrap between the value and its unit when it reaches the edge of the sidebar.",
    "fix": "Normalize ordinary HTML whitespace while preserving nonbreaking spaces.",
    "sources": [
      "adversarial-codex"
    ],
    "lenses": [
      "adversarial"
    ],
    "verdict": "",
    "reason": ""
  },
  {
    "id": "adversarial-codex-4",
    "file": "hugo/src/js/utils.js",
    "line": 56,
    "end_line": 0,
    "severity": "minor",
    "confidence": 98,
    "title": "The documented snippet limit omits the ellipsis",
    "body": "[docs] The comment describes `length` as the maximum result length. The function can retain that many text characters and then append an ellipsis, which the new UI test explicitly expects.\nImpact: A comment starting with 121 letters produces a 121-character snippet under the documented 120-character maximum.",
    "fix": "Document `length` as the text budget before the ellipsis.",
    "sources": [
      "adversarial-codex"
    ],
    "lenses": [
      "adversarial"
    ],
    "verdict": "",
    "reason": ""
  }
]

## What to produce

1. Split out what is not a defect in the change under review. A question the reviewer could not
   answer from the code goes to **open questions**; a defect in code the change did not touch goes to
   **pre-existing**. Move both out first: neither is deduped or boosted.

2. Deduplicate. Two findings are the same when they name the same file within two lines of each other
   and describe the same problem. Merge them into one, keeping the clearest title and body.

3. Confidence on a merged finding is `min(99, highest confidence + 10 * (distinct sources - 1))`.
   A source is a process. One process reporting the same problem under two of its lenses is still one
   source and earns no boost.

4. Severity is the highest severity any input claimed.

5. Drop nothing. A finding with a single source, low confidence and nothing corroborating it is kept
   and routed to the verifier like any other. Low confidence calls for verification, not suppression:
   it says how far the finder traced the failure, and finishing that trace is the verifier's job. A single source is not evidence against a defect either: one reviewer looking in the
   right place is the normal case for the worst bugs. Corroboration raises confidence; its absence
   lowers nothing.

Every output finding carries the ids of the input findings it came from — one id when nothing was
merged. Attribution is derived from those ids, so an output with none is unusable.

As you work, narrate what you are doing. This is a running commentary read live by a human watching the run, and it is separate from your answer, which goes only in the structured output.

- Before each group of related tool calls, write one short line saying what you are about to check and why: "checking whether the stagger gate can still open on a fork".
- When something turns out to matter, say so in one line as you find it.
- Keep going for the whole review. Do not narrate the opening few steps and then fall silent for the rest of it — a reader who stops seeing lines cannot tell you apart from a hung process.
- One line at a time, under a dozen words, and never a summary of what you already said.
