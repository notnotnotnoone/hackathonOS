# Install HackathonOS in your project

From the HackathonOS source repo (Node 18+, Windows works too):

    node install.js <path-to-your-project>

That creates `<project>/.canvas/` with the server, QR helper, UI, `hos`, `hos.cmd`, `goals.js`, `levels.js`, `rules.js`, `protocol.md` and a short README.
Re-run it to update; it never touches `.canvas/data/`. Add `--dry-run` to preview, `--build` to rebuild the UI.

## First run
1. Open a terminal in your project folder.
2. On the Owner's laptop run `node .canvas/server.js --share`.
3. Open the printed link here, or click **Share** on the map for a QR code per person. Send each teammate their own line or code.

## Teammates join
Each teammate runs `hos init "<team link>"` once (Windows: `.canvas\hos.cmd init "<team link>"`).
That saves the address, key and name in their home folder (`~/.hos.json`), never in the repo.

## Update
Run `node install.js <path-to-your-project>` again from the updated source.
It replaces `.canvas/server.js`, `.canvas/qr.js`, `.canvas/ui/`, `hos.js`, `hos`, `hos.cmd`, `.canvas/goals.js`, `.canvas/levels.js`, `rules.js` and
`protocol.md`, merges allowlist rules, and leaves `.canvas/data/` alone.

## Restore a rewritten UI
`.canvas/ui/` is yours to rewrite. Commit it once, then restore with:

    git checkout .canvas/ui/

Re-running the install also restores `.canvas/ui/` from the built source.

## Uninstall
Delete `.canvas/` (keep a copy of `.canvas/data/` if you want the map).
Remove the `.canvas/data/` and `.inspiration/` lines from `.gitignore` and the `hos` rules
from `.claude/settings.json` if you want no trace.

## Windows notes
Use `.canvas\hos.cmd` if `hos` is not on your PATH.
The first `--share` run shows a Windows firewall prompt: tick Private networks and Allow.
Details and recovery: [docs/NETWORK.md](NETWORK.md) in the HackathonOS source repo.
