# Archaeon frontend redesign

Drop-in replacement for the previous cyan-on-black build. Same routes, same
backend contract, completely different surface.

## What changed

**Direction.** The old UI was a dark neon terminal skin. This one reads like a
field catalogue from an excavation: warm limestone paper, ink type, clay accent,
oxidised bronze for anything verified. Data is presented as ledgers, not as a
grid of identical glowing cards.

**Colour.** Authored entirely in OKLCH, so lightness steps look even. Neutrals
carry a small warm chroma (0.006 to 0.018) tinted toward the clay accent, so no
surface is dead grey. Four semantic roles only: patina (verified), ochre
(assumption or warning), lapis (inference or info), crimson (failure). Terminals
are the single deliberate dark inversion, because a shell should look like a shell.

**Type.** Three families with genuinely different jobs.
- Bricolage Grotesque, variable optical size, for display headings.
- Instrument Sans for UI and prose.
- DM Mono for identifiers, paths, metrics and terminal output.
1.333 modular scale, 24px vertical rhythm, tabular numerals on every metric.

**Motion and 3D.** `components/strata-object.tsx` is a real CSS 3D scene: five
stacked stratigraphic planes on a rotating stage with a counter-rotating core
artefact. Pointer position tilts the stage, hover explodes the stack, and the
number of lit layers is driven by actual pipeline progress. Empty states carry a
smaller wireframe marker built the same way. Only `transform` and `opacity`
animate, easing is exponential ease-out, and everything collapses under
`prefers-reduced-motion`.

**Structure.** Numbered, grouped, collapsible navigation rail. Shared
`PageHeader`, `RepoPicker`, `EmptyState` and `SkeletonRows` primitives, so every
page handles loading, empty and error identically.

## Bugs fixed along the way

- `incidents/page.tsx` called `logger.warning(...)`, which does not exist in the
  browser and threw on every stream close. Now the stream just closes.
- The `Hypothesis` interface used the Python type `str` for `hypothesis_id`.
- `int(h.confidence * 100)` was a hand-rolled `parseInt` shim used for a float
  percentage, so every confidence rendered as 0. Replaced with a `pct()` helper.
- `sidebar.tsx` read `item.label` on a nav type that never declared it.
- `debug-lab/page.tsx` called `getRepositoryEvidence` purely as a side effect,
  then threw the result away.
- Raw `fetch("http://127.0.0.1:8000/...")` calls were scattered across four
  pages. Everything now goes through `lib/api.ts`, and the base URL comes from
  `NEXT_PUBLIC_API_BASE_URL`.
- Dashboard and incident polling re-created its interval on every state change
  because the effect depended on the array it was setting.
- SSE listeners were never removed, only the connection closed.

## Install

```bash
# from the repo root, back up the old folder first
mv frontend frontend.old
# unzip this archive in its place, then
cd frontend
npm install
npm run dev
```

Optional: create `.env.local` with `NEXT_PUBLIC_API_BASE_URL=http://127.0.0.1:8000`
if the core runs anywhere else.

Files not included (keep your existing ones): `next.config.js`, `tsconfig.json`,
`next-env.d.ts`, `.eslintrc.json`.
