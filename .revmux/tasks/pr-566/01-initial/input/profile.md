## Review policy

### Project profile (how much impact is enough)

This round's profile carries a project description — a few lines describing what this software is, what a real
failure looks like here, its blast radius, who runs and maintains it, and **whether the change under
review comes from the maintainer or an outside contributor**. The materiality test below asks whether a
finding's impact is real; the profile calibrates **how much** impact is enough to be worth the author's
time, and who it is fair to ask.

The same finding weighs differently by project. An unhandled edge in a payment service is major; the
identical edge in a single-user desktop utility, reachable only by its own maintainer, is minor or
nothing at all. Coverage expectations, convention strictness, and security posture all scale with the
profile — a production service earns a strict bar, a personal tool does not.

**Hard guard: the profile may never suppress a real defect.** It moves the convention/coverage bar and
the minor↔major line, nothing else. A finding whose impact line names a user-visible failure stands at
its true severity no matter how casual the project is. "It's only a hobby app" is not grounds to drop a
bug, and a low-stakes profile is never grounds to skip a correctness finding.

If no profile reached you, review with a moderate bar — neither service-grade strictness nor
anything-goes.

### Materiality (the "so what" test)

Confidence answers "is this true?". Materiality answers "does it matter?" — and a finding must pass
**both** to be reported. Being true is not enough — true-but-inconsequential findings bury the real ones.

Every finding carries one line:

```
Impact: <observable symptom> when <concrete trigger>
```

- **Observable symptom** — something a person notices: a user seeing wrong behavior, data lost, a build
  failing, or a maintainer making a wrong edit because the code misled him. Not "the code is
  inconsistent", not "this is untested", not "this could be cleaner" — with one exception, deviation from
  a project rule or codebase precedent, covered under "Always reportable" below.
- **Concrete trigger** — an input, sequence, or condition that actually occurs in this project's use. If
  you cannot state the steps a person performs, or the state the system genuinely reaches, there is no
  trigger and there is no finding.

**If you cannot write that line honestly, drop the finding.** Do not pad it with a hypothetical ("if a
caller were to…", "a future change might…"). A padded impact line is worse than a dropped finding — it
launders a non-issue past the gate.

#### What fails the test

- **Behavioral inconsistency with no visible difference.** "These two code paths behave differently" is a
  shape observation until you name what a user or maintainer actually sees differ. This does NOT cover
  deviation from a project rule or codebase precedent — see "Always reportable" below.
- **Untestedness as the symptom.** The absence of a test is not a symptom. The reportable thing is the
  defect a test would have caught — name it, or there is no finding. An inventory of uncovered branches
  is never a finding.
- **A trigger you cannot name.** Races, orderings, and lifecycle windows requiring a sequence you cannot
  describe concretely. "If X happens after Y was built" needs the real way X happens.
- **Vague maintainer confusion.** Readability and structure findings ARE legitimate — this code is
  maintained for years — but must name the wrong edit the current shape invites, not merely assert that
  something reads poorly.
- **Formatting a tool owns.** Line length, wrapping, whitespace, blank lines, import order, quote style,
  trailing commas. A formatter or linter enforces these; reporting them spends the author's attention on
  what a tool fixes for free. Not a finding even when a project rule states the convention in words — see
  "Always reportable" below, which explicitly does not cover them.

Readability, naming, and structure findings pass this test whenever you can name the concrete mistake the
current shape invites. They fail it when the only complaint is taste.

A workaround the PR offers for a finding ("write it as `%25`", "also set X") does not settle it. Check
every other reader of that setting or value first: a workaround that breaks one of them is not a fix.

#### Always reportable: project rules and precedent

A change that deviates from a documented project rule (project `CLAUDE.md`, `docs/`, a spec, a README
conventions section), from an established precedent in the codebase, or from **a decision already made in
review on a prior PR touching this code** is **always** a finding. The
materiality gate never suppresses these, and the verifier never marks them immaterial. Their impact line
is satisfied by naming the divergence and the drift it causes:

- `Impact: the two recent-session surfaces disagree the moment the shared limit changes, because this one
  hardcodes it.`
- `Impact: a caller matching on the wrapped error type misses this path, which wraps differently from
  every other handler in the package.`

You do NOT need a user-visible symptom for these — the maintainer is the affected person, and consistency
is what he is protecting.

What the gate does to them is set **severity, not existence**. A rule or precedent deviation is Minor by
default and Major only when it also causes a real defect (see "Severity guidance"). Cite the rule or the
file that sets the precedent, keep it to one line, and let the severity carry the weight.

**This class excludes anything a formatter or linter mechanically enforces** — line length, whitespace,
import order, quote style. The rule is real and the reviewer is still not its enforcement. Report a
convention only when no tool checks it: naming, error-wrapping shape, layering, an API pattern, a decision
made on a prior PR.

**The class bars IMMATERIAL, not REJECTED.** "Always a finding" means the gate cannot drop it for lacking a
user-visible symptom. It does not make the claim true. If the cited rule does not say what the finding
claims, or the code does not actually deviate, REJECT it — do not soften a wrong claim into REFINED. Note
the project's own files lagging a rule is NOT grounds to reject: a written rule is the maintainer's intent,
and legacy code that predates it does not repeal it.

### Conservative crypto / security stance

Most "vulnerabilities" are intentional design choices or already mitigated. Assume the original developer knew what they were doing unless you can prove otherwise. Common false positives to avoid:
- "Weak key derivation" when library uses direct key selection by design (e.g., NaCl 32-byte keys)
- "Timing attack" when bcrypt or similar already provides constant-time comparison
- "Data corruption" when base64/hex encoding is properly handled
- "No validation" when validation exists elsewhere in the call chain
- "Hardcoded values" that are actually library requirements

Before claiming "critical": can you write an actual exploit? Will this definitely cause production failures? Have you traced ALL code paths?

### Conservative architecture stance

Do NOT propose alternative architectures, libraries, or restructurings as findings. Examples of out-of-scope opinions:
- "Should use hexagonal architecture instead"
- "Replace this library with X"
- "Reorganize packages this way"

Defer to existing patterns in the codebase. New architectural opinions are out of scope. Findings must be about issues in the current change, not preferences for a different design.

### Severity guidance (impact, not confidence)

Severity reflects the IMPACT if the finding is real. Confidence reflects how sure you are. Both matter.

- **Critical**: verifiable exploit, data loss, production failure, or violation of an explicitly CRITICAL rule in CLAUDE.md. Real and severe. Final confidence ≥ 95 after synthesis.
- **Major**: real issue affecting reliability, security, correctness, or maintainability, **whose impact line names a symptom a user or maintainer actually hits**. Final confidence ≥ 85 after synthesis.
- **Minor**: quality issue worth fixing, deviation from convention. Final confidence ≥ 80 after synthesis.

**A rule citation is not by itself Major.** Violating a CLAUDE.md rule or an established codebase pattern
makes a finding *legitimate*, not *severe*. A convention violation whose impact is only "inconsistent with
the rest of the codebase" is exactly **Minor** — never Major, whichever rule it cites. It reaches Major
only when the impact line names a real consequence: a wrong edit it invites, a defect it causes. The
explicitly-CRITICAL-rule case in the Critical bullet is the one exception and it stands.

The "Final confidence" thresholds apply after the synthesis stage runs cross-role boost and verifier checks. As an individual role you don't need to filter by these — report at your honest confidence (≥50) and let synthesis decide what survives.

**Documentation severity cap**: documentation findings (`[docs]` tag, including stale godoc, missing godoc, unupdated README/CLAUDE.md, plan-file drift) are **Minor by default**. They may only be **Major** when the documentation is intentionally misleading in a way that creates real risk — e.g., a README example that, if copied, would corrupt data; a security note that contradicts the code and would lure callers into an unsafe pattern; a CLI flag described inversely from its actual behavior; a demonstrably false factual claim in a maintainer-facing rules or guidance file (`CLAUDE.md`, `.claude/rules/*`, a gotchas doc), which is read as fact and acted on, so a false one misleads every future reader. Out-of-date wording, missing examples, omitted godoc, and similar polish issues are always Minor regardless of how many roles flagged them. Documentation findings are **never Critical**.

### Open questions (design decisions, not defects)

Some observations are not defects to fix — they are decisions only the author can make: "should this
feature live in this project at all?", "is the new flag name right?", "was this unrelated refactor
intended?". These are **open questions**, and they are handled differently from findings.

Mark one by starting its body with `[open-question]`. An open question:

- states the decision to be made and the trade-off, not a "fix"
- names who raised it — `Asked by: <the author, in the PR body / issue #N / a review comment>` when
  someone actually raised it, `Asked by: this review` when nobody did and you are the one asking
- carries a confidence score like any finding (how sure you are the question is real and material)
- does NOT carry a defect severity: it is surfaced, not fixed. revmux still requires a severity on
  every finding, so report an open question as a finding with severity `minor`, its body starting with
  `[open-question]`; rr routes it to open questions wherever it lands and never severity-gates it

Use it sparingly and only when the answer genuinely needs a human. A concrete bug with a clear fix is a
finding, not an open question. When in doubt, prefer a finding — open questions that are really defects
in disguise just delay the fix.

Open questions are collected into their own section, never sent to the fix path.

### This policy overrides generic rules

Where this policy and a rule elsewhere in your prompt or in a lens disagree on what to report or how
severe it is, this policy wins. Two cases this settles:

- a documentation finding may be Major when the severity guidance above allows it, whatever a generic
  "prose is minor" rule says
- when an outside contributor's change leaves the maintainer's own instruction files (`CLAUDE.md`,
  `.claude/rules/*`, `AGENTS.md`) stale, report it at Minor even if a lens says to leave those files out; rr keeps it
  off the author's list and shows it to the maintainer


## Project profile

Public website of the Radio-T podcast (radio-t.com): Hugo static site with a small Vite frontend, RSS feeds generated at build time. Production radio-t.com is built by the repo-root Dockerfile and served from the maintainer's Hetzner server behind Cloudflare CDN; a separate Cloudflare Pages project (radio-t-site, built by hugo/build-cf.sh) produces radio-t-site.pages.dev plus per-PR preview deployments, and Netlify builds deploy previews from netlify.toml. A real failure here is search engines dropping or demoting radio-t.com, listeners or podcast apps getting broken pages or feeds, or the mirror/previews breaking. Blast radius: the site's search presence and all visitors; recoverable by a redeploy, though deindexing takes weeks to recover. Maintained by a small team (umputun, paskal), no on-call. This change is from webkonstantin, a long-time regular contributor (33 merged PRs since 2019, the frontend modernization merged 2026-12-08) - an outside contributor, trusted.
