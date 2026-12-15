PR title: Show sidebar comments as written and refresh them on navigation

PR body (author's claims, verify against the code):
Previously, the sidebar built each snippet by cutting the comment's HTML with a regex: a comment that holds only a picture showed an empty link; `/src=".*"/` is greedy, so text after a picture on the same line was dropped up to the line's last double quote; `substr(0, 120)` could cut an emoji in half. `LastComments` also requested the list on every in-place navigation, but `fetchJSON` returned the first response until the page reloaded, so new comments never appeared.

After this change, `getTextSnippet` parses the HTML into a separate document with `DOMParser`, so the pictures in it are not requested. It joins paragraphs and lines with spaces and cuts the text at 120 characters, ending it with "…". Characters are counted as `Intl.Segmenter` splits them, so a flag or an emoji with a skin tone stays whole; browsers without it count code points. A comment with pictures and no text shows "[картинка]". `fetchJSON` takes a `fresh` option that skips the cached response but still shares a request in flight; the sidebar uses it, and search and the avatar strips keep the cache. The sidebar avatar's `alt` is empty, as the author's name is shown next to it.

No linked issue.
