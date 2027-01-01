---
name: presentation
description: File material for the final slide deck while it exists. Use when a milestone closes, when a decision is made, or when something is worth showing, such as a before and after, a diagram, a failure recovered from.
---
<!-- Generated from method/ by method/sync.mjs. Edit the source, not this copy. -->

# Collect presentation material

The deck is built last (P15), from what is filed here. Early states cannot be captured later.

1. For the milestone, file what applies under `docs/presentation/`:
   - `screenshots/`: what it looks like now;
   - `diagrams/`: current structure or data flow, as Mermaid in Markdown;
   - `decisions/`: the choice, what was rejected, and why, linking to the ADR;
   - `benchmarks/`: numbers before and after, with how they were measured;
   - `demonstrations/`: steps or a recording that shows it working;
   - `capstone-evidence/`: a pointer to the matrix row and its proof;
   - `lessons-learned/`: one honest lesson, including what went wrong.
2. Add a row to `docs/presentation/index.md`: milestone, item, date, commit, and whether it shows **fake** or **live** data.
3. Before saving an image, look at it. No email addresses, account ids, tokens, browser tabs or retailer images.
4. Never describe planned work as finished.
