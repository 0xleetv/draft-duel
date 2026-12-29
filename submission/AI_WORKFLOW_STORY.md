# The AI workflow behind Draft Duel

Draft Duel is a 60 second draft game for Cloud9's booth: you draft five players against a rival AI coach, resolve a best of three series, and post your name to the day's leaderboard. It shipped as a single page of vanilla HTML, CSS and JavaScript, no frameworks, no external dependencies.

The workflow that built it had one rule: design first, build second, review always.

## Design first

The layout, the card interactions, the timer pressure and the resolution beat were fixed as design direction before a line of code existed. The build brief was written against that design, not around whatever a tool produced. Every change request later went back through the brief in the same words, so the build never drifted from the design.

## The build ran through agents

Antigravity built the game from the brief. I kept the direction and the review; the agent kept the code. Fixes went in as plain instructions against the fixed design, and the repo history shows the game arriving in clean, reviewable steps rather than one dump.

## Review ran through a second pair of hands

Fo, my AI executive assistant, ran the quality passes: the live build checked against the brief, the requirements checked against the live build, and the demo video cut to the hackathon's three minute cap (final take 2:57). Each piece of the submission was verified before it moved on.

## Where the JetBrains pieces sit

The JetBrains account sits under my Gmail and the repo carries its .idea folder, so the project opens straight into a JetBrains IDE. The Junie pass planned as the final step did not run, because it needs a JetBrains IDE installed on the build machine and that install was never part of this workflow. The final review ran instead as a full code-quality pass over this repository by Fo, the assistant in the workflow, file by file over the same files a judge will read. Its findings and the fixes it applied are committed here as submission/CODE_QUALITY_REVIEW.md, the final commit of the pipeline.
