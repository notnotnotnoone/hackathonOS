# Sharing the map on the table network

HackathonOS stays on this computer unless you start it with `--share`.

## One team link for everyone
There is no owner and no approval queue. Everyone who opens the team link can add, edit,
rename, delete and link boxes, trace and build, change the idea, open or close the map,
import a map, and resolve any needs item. If someone makes a mistake, anyone can restore
an earlier version from the map's history.

1. Open a terminal in the project folder.
2. Run `node server.js --share`.
3. The server prints **one team link** like `http://192.168.1.5:4000/#a1b2c3d4` and one
   scannable QR code for it. Send that same link to every teammate, or let them scan the
   code. Each person opens it on their own phone or laptop.
4. The first time someone opens the map, they type their name. Use the same name on every
   device so the team sees one person, not several. Names are remembered in
   `.canvas/data/people.json` (never committed). The page can show who is online, how many
   devices they have open, and how many boxes they have claimed.
5. The team key lives in `.canvas/data/keys.json` (never committed). Restarting the server
   keeps the same link. Delete that file to make a new link.
6. If port 4000 is already used, the server tries the next ports (up to 20 more) and prints
   the link with the port it actually used. It says so in the output, including when you
   set the `PORT` setting yourself.
7. Without `--share` it only listens on this computer: open `http://localhost:4000`.
   The key is `1`, and the person is your name if one is sent, or `You`.

## First time on Windows
- The first time Node listens on the network, Windows shows a firewall prompt ("Windows Security Alert").
- Tick "Private networks" and click "Allow access".
- If you cancelled by mistake, allow Node.js under Windows Security > Firewall & network protection > Allow an app through firewall.
- UNVERIFIED on three real laptops: the exact prompt wording and button labels on other Windows versions.

## Phone hotspot
1. Turn on the phone's personal hotspot and keep the phone on a charger.
2. Join all three laptops to that hotspot (Windows: click the Wi-Fi icon, pick it, tick "Connect automatically").
3. On the laptop running the server, run `node server.js --share` while connected to the hotspot and share the printed team link and QR code.
4. If the phone reconnects and the address changes, use the newly printed link.
- UNVERIFIED on three real laptops: hotspot device limits, data use, and address changes.

## If a laptop picks venue Wi-Fi instead
- Symptoms: the team link spins or says server unreachable, and the server shows no request.
- Fix: disconnect from the venue network (or forget it), connect to the phone hotspot, then toggle Wi-Fi off and on.
- On Windows: Settings > Network & internet > Wi-Fi > Manage known networks, then Forget the venue network.
- Venue Wi-Fi often blocks laptops from seeing each other; plan on the hotspot from the start.
- UNVERIFIED on three real laptops: these recovery steps on a venue network.

## Test with three laptops (the 5-step script)
1. Open the same team link on each laptop and type a name on each: all show the same map. (UNVERIFIED on three laptops)
2. On one laptop, add a box inside a section; it appears on the other two within a second. (UNVERIFIED)
3. Drag the same box on two laptops at once; both settle on the last drop and nothing else is lost. (UNVERIFIED)
4. Open the team link with the same name on two devices: the people list shows that name once with two devices, and closing one lowers it to one. (UNVERIFIED on LAN; covered by `node scripts/test_team.js`)
5. Corrupt `.canvas/data/map.json` by hand on the server laptop; the page stays up and shows the broken-file notice. (UNVERIFIED on LAN; covered by `node scripts/test_store.js`)
- Restoring an earlier version from the history list works from any laptop and shows up as the newest revision everywhere. (UNVERIFIED on LAN; covered by `node scripts/test_store.js` and `node scripts/test_team.js`)

Everything here was built and tested on one Windows machine; cross-laptop steps stay UNVERIFIED until three laptops try them.
