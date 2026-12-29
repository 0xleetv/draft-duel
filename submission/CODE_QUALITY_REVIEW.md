# Code quality review

Two passes over this repository. Each pass's findings ride in with their fixes.

## Pass 1, Dec 27 2026

Reviewer: Fo, the AI executive assistant in this workflow (see AI_WORKFLOW_STORY.md).
Scope: every file in this repository, read end to end, the same files a judge reads.

### Fixed in pass 1

1. game.js, showBanner: the phase banner kept `aria-hidden="true"` while it was on screen, so the DRAFT COMPLETE and map banners were invisible to screen readers. It now flips `aria-hidden` while it shows and restores it after.
2. game.js, saveLeaderboard: the board stored the top 7 entries while the leaderboard renders 6. Both sides now use 6, so nothing sits on the bench invisibly.
3. game.js + styles.css: the page runs heavy motion (auto-scrolling deck lane, card flights, animated orbs, crowd meter) with no reduced-motion fallback. Added a `prefers-reduced-motion` block that stills the decorative motion, and the deck auto-scroll and card-flight animations now step aside for users who turn reduced motion on.

### Noted in pass 1, left as is

- The deck lane's requestAnimationFrame loop runs for the life of the page. It gates on game phase, so it costs almost nothing while idle; cancelling it on every screen change would add state churn for no visible win.
- The win screen carries the page's only `<h1>`; the draft and series screens lead with styled spans. Fine for a single-purpose booth screen, worth a heading pass if the game grows more screens.
- Leaderboard entries load from localStorage without shape validation. A corrupted write falls back to the default board through the existing try/catch path, so the failure mode is a reset, not a crash.
- The pick timing, round math and scoring quirks are deliberate design values, not defects: the house tilt favors the player slightly, ties go to the player, and draft time left feeds the booth score.

## Pass 2, Dec 29 2026

Reviewer: Junie (Lite), run inside IntelliJ IDEA Community 2026.3 in the Air tool window on the build machine (see AI_WORKFLOW_STORY.md).
Scope: the same repository, read end to end.

### Fixed in pass 2

1. game.js, draft timeout versus an in flight pick: the timeout auto fill could run while a card pick was still mid animation, so the auto fill and the pending pick could assign the same card to both rival rosters and start the series twice. The card and its slot are now reserved before the animation wait, a pending pick steps aside if the phase has moved on, and the series transition is guarded to run once.
2. game.js, deck auto scroll for keyboard users: the lane paused for pointer hover only, so a keyboard user's focused card could scroll out of view. It now pauses on focus and resumes when focus leaves the deck viewport.
3. game.js, rival turn cards: the disabled state was a CSS class only, so those cards stayed tabbable and clickable with no effect. The native disabled attribute now applies under the same condition.
4. game.js, screen changes and focus: moving between screens never moved keyboard or screen reader focus. Each screen now carries a tabindex and the activated screen takes focus.
5. styles.css, background motion cost: two heavy blur orbs, a grid and a backdrop filter ran continuously, a real GPU cost on low end phones. A narrow screen and reduced motion media query now stills the ambient animation and the heavy blur.

### Verification after pass 2

node --check game.js and git diff --check passed. The browser console came back clean, and the browser accepted restart and card click actions. main sat synchronized with origin/main. A follow up interaction pass then ran the intermediate lineup and rival turn checks that the first timed run had blown past.
