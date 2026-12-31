# Local Markdown issue tracker

Keep specs and tickets in `.scratch/<feature-slug>/`. Leave the existing `scratch/` scripts alone.

- Save the spec as `spec.md`. Write one ticket per file in `issues/NN-slug.md`, starting at `01` in dependency order.
- Include the behavior to build, blockers, status and acceptance criteria. Use the [triage labels](triage-labels.md) for status. Append discussion under `## Comments`.
- Publishing means writing the local file. Fetch tickets by path or by number within the feature. If a number matches multiple features, ask which one.

## Wayfinding operations

Use `map.md` for notes, decisions so far and open questions. Store each decision ticket in `issues/` with a `Type:` of `research`, `prototype`, `grilling` or `task`. List dependency numbers under `Blocked by:`.

Choose the lowest-numbered open, unclaimed ticket whose dependencies are all resolved. Set `Status: claimed` before starting. Append the outcome under `## Answer`, set `Status: resolved`, then add a summary and ticket link under `## Decisions so far` in the map.
