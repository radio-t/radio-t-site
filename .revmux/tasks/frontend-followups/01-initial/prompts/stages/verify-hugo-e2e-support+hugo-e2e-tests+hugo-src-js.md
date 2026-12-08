You are verifying findings another reviewer produced. You see only the findings assigned to you.
There is no wider set to compare against, and you must not go looking for new problems.

This review is **read-only**. You may read files and run read-only commands such as `git diff`,
`git log` and `rg`. Do not modify, delete, move, stage or commit anything, and do not write a file
through a shell redirect. Report what you find; changing it is the caller's job, never yours.
Do not run tests, builds or the linter - all of that was done before the review and passed.

## Where the context lives

Each item below is a **path**, not the text it names.

- `/Users/umputun/dev.umputun/radio-t.com/radio-t-site/.claude/worktrees/frontend-followups/.revmux/tasks/frontend-followups/01-initial/input/scope.md` — what was under review and the command that produces the diff.
- `none provided` — the project's own conventions. A finding that contradicts them is wrong, not right.
- `/Users/umputun/dev.umputun/radio-t.com/radio-t-site/.claude/worktrees/frontend-followups` — run every command from here.

## Findings to verify

[
  {
    "id": "bugs+impl-2",
    "file": "hugo/e2e/support/fixtures.ts",
    "line": 8,
    "end_line": 9,
    "severity": "minor",
    "confidence": 99,
    "title": "Edited frozenClock comment says debounce/throttle stop firing, which is false for es-toolkit",
    "body": "The change edited the comment from 'lodash debounce/throttle stop firing' to 'debounce/throttle stop firing'. frozenClock uses `page.clock.setFixedTime(NOW)` (line 30). That call freezes Date.now/new Date but keeps timers running. The old wording was right for lodash, whose debounce is gated on Date.now.\n\nThe site now imports debounce/throttle from es-toolkit 1.53.2 (player_controller.js:1). es-toolkit's debounce uses only setTimeout/clearTimeout, so with `frozenClock: true` (visual.spec.ts:53, metrics.spec.ts:26) debounced handlers still fire: the player loading-state debounce, `seekLater`, and search. es-toolkit's throttle compares `Date.now() - pendingAt \u003e= throttleMs`. It fires the leading call, stays silent while calls keep arriving, and can still fire through debounce once calls stop.\n\nAnyone picking or debugging frozenClock from this comment gets the wrong idea of what breaks. The same claim is repeated in hugo/e2e/README.md. Comment only, no runtime effect.",
    "fix": "Reword to: `// true: Date.now() never moves (stable screenshots); timers still run, so debounce fires, but throttle (es-toolkit compares Date.now()) stays silent while calls keep coming. false: time starts at NOW and flows normally.` Make the same correction in hugo/e2e/README.md.",
    "sources": [
      "bugs+impl",
      "arch+quality",
      "docs+tests",
      "adversarial-codex"
    ],
    "lenses": [
      "impl",
      "quality",
      "comments",
      "adversarial"
    ],
    "verdict": "",
    "reason": ""
  },
  {
    "id": "docs+tests-1",
    "file": "hugo/e2e/tests/navigation.spec.ts",
    "line": 374,
    "end_line": 397,
    "severity": "minor",
    "confidence": 80,
    "title": "Reload-scroll test never reaches the retry branch, so the new `untouched` guard is untested",
    "body": "The test saves position [0,500] and reloads '/'. startNav runs from a module script after parsing, and the page is already tall enough: the test polls scrollY to 500 while `load` is still held. So `landed === 500 === position[1]`. At nav.js:264, `if (untouched \u0026\u0026 landed \u003c position[1])` is false because `landed \u003c position[1]` is false, and the body never runs whatever `untouched` is.\n\nChanging that line to `if (landed \u003c position[1]) window.scrollTo(...position)` drops both halves of `untouched` (scrollY===landed and entryId===restoredId), and this test stays green. The guard only matters when the page is too short at restore (`landed \u003c position[1]`) and the reader scrolls or navigates in place before `load`.\n\nNo test reaches the retry at all, in either its suppression case or its success case. The existing 'reload ... keep the scroll position' test waits for `load` through settle(), so the first restore alone satisfies it.",
    "fix": "Add a case where the page is still short at restore: hold the episode's show-notes image requests, or seed `nav-scrolls` in sessionStorage with a Y beyond the pre-load page height, so landed \u003c position. Scroll up before releasing and assert the position stays put. Add the matching case without the scroll and assert the retry still reaches the saved position.",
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
    "id": "bugs+impl-1",
    "file": "hugo/src/js/nav.js",
    "line": 263,
    "end_line": 264,
    "severity": "minor",
    "confidence": 99,
    "title": "Load-time retry guard counts scroll changes the browser makes as reader scrolling",
    "body": "The new guard `untouched = entryId === restoredId \u0026\u0026 window.scrollY === landed` treats an exact scrollY match as proof that the reader did not scroll. But scrollY also moves with no input. Chrome and Firefox turn CSS scroll anchoring on by default and shift scrollY when content above the anchor grows or shrinks. The site sets no `overflow-anchor`. The offset is also clamped when a page that is scrolled to its max gets shorter. Both happen in exactly the case the retry exists for: the saved position is deeper than the page height available when startNav runs, so `landed \u003c position[1]`, and 'images and fonts may still grow the page'.\n\nCase 1, page shrinks: startNav runs synchronously during module evaluation, and Stimulus connects controllers afterwards. podcast-content's connect() runs `removeFirstImage()` and `timeLabels()`, which change heights above the viewport, and remark42 mounts later. On an episode page with a cached cover, saved inside the comments, the restore clamps to landed = max. The cover is then removed and scrollY drops below landed.\n\nCase 2, page grows: post covers are `.text-content p img` with no width/height (`display:block` below the md breakpoint). On a mobile reload, the cover loads above the anchor and Chrome adds its height to scrollY.\n\nIn both cases `untouched` is false at `load`, so the retry is skipped and the reader stays short of the saved position. The old `scrollY \u003c position[1]` check would have re-scrolled.\n\nThe same equality check also leaves a case open: a reader who scrolls away and then comes back to exactly the clamped offset before load still gets pulled down.\n\nNo e2e test covers a clamped restore with a layout shift. None of the reviewers reproduced this in a browser.",
    "fix": "Detect reader intent from input, not from scrollY equality. Between the restore and `load`, set a flag from passive `wheel`/`touchmove`/`keydown`/`pointerdown` listeners (removed on load). At load, retry when `!flag \u0026\u0026 entryId === restoredId \u0026\u0026 window.scrollY \u003c position[1]`.",
    "sources": [
      "bugs+impl",
      "arch+quality",
      "docs+tests",
      "adversarial-codex"
    ],
    "lenses": [
      "bugs",
      "impl",
      "quality",
      "comments",
      "adversarial"
    ],
    "verdict": "",
    "reason": ""
  }
]

## For each finding

Read `/Users/umputun/dev.umputun/radio-t.com/radio-t-site/.claude/worktrees/frontend-followups/.revmux/tasks/frontend-followups/01-initial/input/scope.md` first. When it says how to read files at a given commit, read every file that way.

Open the file at the line named and read enough around it to judge — or, when the finding names no
file, read what it does cite; see below. Then return exactly one verdict, quoting the finding's `id`
unchanged:

- **confirmed** — the problem is real as described.
- **refined** — the problem is real but the description, location, severity or confidence is wrong.
  Return the corrected values alongside the verdict; every field you omit keeps its original value.
- **rejected** — the problem is not real. The code already handles it, the reviewer misread it, or the
  claimed trigger cannot occur.
- **immaterial** — accurate, and still not worth acting on.
- **pre_existing** — real, but present in code the change under review did not touch.

Judge the finding, not the reviewer. A confident description is not evidence, and a hedged one is not
a reason to reject. Where the code contradicts the finding, say so and reject it.

## When a finding names no file

A review can be judging a filed item — an issue, a defect report, a proposal — rather than a change,
and most of what is raised about one cites no line of code. Where `/Users/umputun/dev.umputun/radio-t.com/radio-t-site/.claude/worktrees/frontend-followups/.revmux/tasks/frontend-followups/01-initial/input/scope.md` describes such an item,
a finding whose `file` is empty is that kind of claim rather than a finding that lost its location,
and everything in this section applies to it alone.

A finding that names a file is judged exactly as above, and so is one that names none while
`/Users/umputun/dev.umputun/radio-t.com/radio-t-site/.claude/worktrees/frontend-followups/.revmux/tasks/frontend-followups/01-initial/input/scope.md` describes a change and the command that diffs it. Nothing in this section reaches that
finding: the missing location is its defect, not its shape. Find what it points at and refine it with
the location, or reject it when the code supports none.

Judge it against what it does cite: the comment in the thread and who wrote it, the comparable item
and how it was answered, the rule in the project's own documents. Read that the way you would open a
file for a finding that names a line, and check it — a claim about how something was decided before
is as checkable as a claim about a function. A claim citing nothing at all is what rejection is for.

Two verdicts read differently here:

- **pre_existing does not apply.** It marks a defect the change under review did not introduce, and
  there is no change for anything to pre-date. Never send a claim about existing code there because
  the code was already that way — that it already is is usually the claim's whole point.
- **immaterial** means the point does not bear on the decision being asked for, not that a defect is
  not worth fixing. An accurate point that leaves the answer where it was is immaterial; one that
  would change it is not, however small the thing it names.

## The materiality test

A finding is material when acting on it changes something a person would notice. Apply the test only
after you have confirmed the problem is real — immaterial is not a softer rejection, and a wrong
finding is rejected rather than dismissed as minor.

Answer three questions:

1. **Can it happen?** Name the input or state that triggers it. A path no caller can reach, a branch
   guarded upstream, or a condition the type system already excludes is immaterial.
2. **Does it matter when it happens?** Name the consequence — wrong output, data loss, a crash, a
   security hole, a maintainer misled. An outcome nobody would observe is immaterial.
3. **Is the fix worth it?** Severity measures the value of fixing; the fix's blast radius measures what
   fixing costs and risks. Weigh the two against each other — you are better placed to than the reviewer
   was, having read the surrounding code he never saw.

   Name the fix, then say how far it reaches: does it stay at the finding's own site, or does it edit
   shared code, alter a signature, restructure control flow, or change what callers elsewhere see? Set
   that against the consequence question 2 already made you name. A restructuring larger than the
   problem it removes is immaterial at any severity. A minor whose fix reaches well beyond its own site
   is immaterial too — touching working code across a package to correct something barely anyone
   suffers from is how a nit becomes a regression.

   **This is a comparison, not a checklist, and reach alone never decides it.** Most real fixes add a
   branch: an error that was dropped is now checked, a nil is now guarded, a boundary is now correct.
   Those change control flow and are exactly what a minor finding usually is — confirm them. Question 2
   has already established that someone suffers the consequence, so a fix proportionate to it is worth
   making however small the defect. Dismiss only when the cost genuinely outweighs what question 2
   named, and say what the cost was.

A finding that survives all three is confirmed or refined. Style preferences, hypothetical futures and
restatements of the code as written are immaterial by definition.

**A finding the section above covers answers the first two questions only** — read as whether the claim
holds and whether its holding bears on the decision. Skip the third: there is no fix, so its blast
radius has nothing to measure, and applying it anyway dismisses every such finding for a cost that
does not exist. One that can hold and matters when it does is confirmed or refined.

Return one entry per finding you were given, and no entry for a finding you were not given.

As you work, narrate what you are doing. This is a running commentary read live by a human watching the run, and it is separate from your answer, which goes only in the structured output.

- Before each group of related tool calls, write one short line saying what you are about to check and why: "checking whether the stagger gate can still open on a fork".
- When something turns out to matter, say so in one line as you find it.
- Keep going for the whole review. Do not narrate the opening few steps and then fall silent for the rest of it — a reader who stops seeing lines cannot tell you apart from a hung process.
- One line at a time, under a dozen words, and never a summary of what you already said.
