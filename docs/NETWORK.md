# Sharing the map on the table network

HackathonOS stays on this computer unless you start it with `--share`.

## Start sharing (on the Owner's laptop)
1. Open a terminal in the project folder.
2. Run `node server.js --share`.
3. It prints one link per person per address, like `Owner: http://192.168.1.5:4000/#a1b2c3d4`,
   then a scannable QR code for each person's network link.
   Send each person their own line or code (Jeremy gets the Jeremy line, Gretzky the Gretzky line).
   On the Owner's map, the **Share** button opens the same codes on screen with Copy buttons.
4. Keys live in `.canvas/data/keys.json` (never committed). Restarting keeps the same links.
   Delete that file to make new keys. Change names with `--people Owner,Jeremy,Gretzky`.
5. Without `--share` it only listens on this computer: open `http://localhost:4000`; key `1` is Owner.

## First time on Windows
- The first time Node listens on the network, Windows shows a firewall prompt ("Windows Security Alert").
- Tick "Private networks" and click "Allow access".
- If you cancelled by mistake, allow Node.js under Windows Security > Firewall & network protection > Allow an app through firewall.
- UNVERIFIED on three real laptops: the exact prompt wording and button labels on other Windows versions.

## Phone hotspot
1. Turn on the phone's personal hotspot and keep the phone on a charger.
2. Join all three laptops to that hotspot (Windows: click the Wi-Fi icon, pick it, tick "Connect automatically").
3. On the Owner's laptop, run `node server.js --share` while connected to the hotspot and share the printed links.
4. If the phone reconnects and the address changes, use the newly printed links.
- UNVERIFIED on three real laptops: hotspot device limits, data use, and address changes.

## If a laptop picks venue Wi-Fi instead
- Symptoms: the team link spins or says server unreachable, and the server shows no request.
- Fix: disconnect from the venue network (or forget it), connect to the phone hotspot, then toggle Wi-Fi off and on.
- On Windows: Settings > Network & internet > Wi-Fi > Manage known networks, then Forget the venue network.
- Venue Wi-Fi often blocks laptops from seeing each other; plan on the hotspot from the start.
- UNVERIFIED on three real laptops: these recovery steps on a venue network.

## Test with three laptops (the 5-step script)
1. Open each person's team link on their laptop: all three show the same map. (UNVERIFIED on three laptops)
2. On Gretzky's laptop, add a box inside a section; it appears on the other two within a second. (UNVERIFIED)
3. Drag the same box on two laptops at once; both settle on the last drop and nothing else is lost. (UNVERIFIED)
4. Corrupt `.canvas/data/map.json` by hand on the server laptop; the page stays up and shows the broken-file notice. (UNVERIFIED on LAN; covered by `node scripts/test_store.js`)
5. Send an owner-only change with Jeremy's key (rename or delete a top-level box, link, open, or import top-level boxes); the map does not change and Owner sees "Jeremy asked to ...". (UNVERIFIED on LAN; covered by `node scripts/test_team.js`)

Everything here was built and tested on one Windows machine; cross-laptop steps stay UNVERIFIED until three laptops try them.
