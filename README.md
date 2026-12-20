# HackathonOS

A shared map of your hackathon app that keeps three people and their AI agents working on the same page.

You draw the app as boxes and connections. Teammates claim boxes and build inside them. Agents report progress with one short `hos` command, and anything that crosses the owner's line shows up in the "Needs you" list. HackathonOS never runs an agent itself: it hands you prompts to paste into whatever agent you already use (Claude Code, OpenCode, Antigravity) and agents talk back through the `hos` shell command.

## Quick start

Requires Node 18+.

### Try it in this repo

```bash
node server.js
```

Open the printed link (default `http://localhost:4000`). For teammates on the same network:

```bash
node server.js --share
```

### Install it into your project

```bash
node install.js <path-to-your-project>
```

This creates `<project>/.canvas/` with the server, UI, `hos` command and agent rules. It never touches `.canvas/data/`. Add `--build` to rebuild the UI, or `--dry-run` to preview.

Then, from your project folder:

```bash
node .canvas/server.js --share
```

Each teammate runs `hos init "<team link>"` once (Windows: `.canvas\hos.cmd init "<team link>"`).

## Development

The UI lives in `web/` (React, TypeScript, Vite, Tailwind). The server is a dependency-free `server.js`.

```bash
cd web
npm install
npm run dev      # UI dev server
npm run build    # build UI into web/dist
```

Run the checks from the repo root:

```bash
node scripts/test_hos.js
python scripts/check_roadmap.py
```

## Docs

- [Install guide](docs/INSTALL.md) and [network notes](docs/NETWORK.md)
- [Product brief](PRODUCT.md) and [plan](docs/PLAN.md)
- [Agent rules](AGENTS.md)
- Roadmap: open [Release Atlas](docs/roadmap/index.html) or [Task Board](docs/roadmap/tasks.html) in a browser
