# Playgrounds

Add one file per finished feature: `web/src/playgrounds/<task-id>.tsx` (the roadmap task id).
Each file exports `export const meta = { title, blurb }` and a default `Playground()` component.
Start by copying `_template.tsx`; files starting with `_` or named `index.*` are ignored.
Rules: fake data only. No network (fetches to `/api` are blocked), no disk, no server, no real map writes.
Open one at `http://localhost:5173/#/playgrounds/<task-id>` on the Vite dev server (`npm --prefix web run dev`),
or on the team link once the server serves the build. The index lives at `#/playgrounds`.
