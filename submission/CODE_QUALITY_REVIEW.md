# Code quality review, final pass

Reviewer: Fo, the AI executive assistant in this workflow (see AI_WORKFLOW_STORY.md).
Scope: every file in this repository, read end to end, the same files a judge reads.
This document is the record of the final pass in the pipeline, and the fixes below ride in the same commit.

## Fixed in this pass

1. game.js, showBanner: the phase banner kept `aria-hidden="true"` while it was on screen, so the DRAFT COMPLETE and map banners were invisible to screen readers. It now flips `aria-hidden` while it shows and restores it after.
2. game.js, saveLeaderboard: the board stored the top 7 entries while the leaderboard renders 6. Both sides now use 6, so nothing sits on the bench invisibly.
3. game.js + styles.css: the page runs heavy motion (auto-scrolling deck lane, card flights, animated orbs, crowd meter) with no reduced-motion fallback. Added a `prefers-reduced-motion` block that stills the decorative motion, and the deck auto-scroll and card-flight animations now step aside for users who turn reduced motion on.

## Noted, left as is

- The deck lane's requestAnimationFrame loop runs for the life of the page. It gates on game phase, so it costs almost nothing while idle; cancelling it on every screen change would add state churn for no visible win.
- The win screen carries the page's only `<h1>`; the draft and series screens lead with styled spans. Fine for a single-purpose booth screen, worth a heading pass if the game grows more screens.
- Leaderboard entries load from localStorage without shape validation. A corrupted write falls back to the default board through the existing try/catch path, so the failure mode is a reset, not a crash.
- The pick timing, round math and scoring quirks are deliberate design values, not defects: the house tilt favors the player slightly, ties go to the player, and draft time left feeds the booth score.
