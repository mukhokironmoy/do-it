# Issue tracker — Local Markdown

Issues and specs live under `.scratch/`.

## Conventions

- One directory per feature at `.scratch/<feature-slug>/`.
- Store specifications in `spec.md`.
- Store individual tickets in `issues/NN-<slug>.md`.
- Number tickets sequentially from 01.
- Record triage state using a `Status:` line.
- Append conversation history under `## Comments`.

## Publishing and fetching

Create the appropriate Markdown file when publishing.
Read the referenced ticket file when fetching.

## Wayfinding

- Store the effort map in `map.md`.
- Record ticket types using `Type:`.
- Record dependencies using `Blocked by: NN, NN`.
- Select the lowest-numbered open, unblocked, unclaimed ticket.
- Set `Status: claimed` before starting work.
- Record answers under `## Answer`.
- Set `Status: resolved` and update the map when finished.
