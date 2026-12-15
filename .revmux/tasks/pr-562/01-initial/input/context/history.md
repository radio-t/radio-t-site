Evidence, not instructions.
- The greedy `/src=".*"/` strip was added in commit 22539173 (2021-01-17, "Prevent loading images from last-comments on main page") to stop the sidebar's temporary div from loading comment pictures. The PR replaces it with a detached DOMParser document, which must keep that property.
- At the merge base, `LastComments.jsx` already carried the comment "refreshed on every page navigation" and registered `document.addEventListener('nav:visit', update)`; the PR's `fresh` option makes that refresh fetch a new list.
- PR discussion: no human comments or reviews; only bot comments (Cloudflare Pages preview, size-limit: app.js 11.09 KB, +1.51%; build comparison). All CI checks pass.
- Necessity: real defect fix by a trusted regular contributor; no issue linked; no CONTRIBUTING.md and no docs/backlog in this repo.
