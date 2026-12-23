# Wayfare

Wayfare is an offline-first itinerary planner for web, Mac and mobile. Start with a five-day Paris example, build a day-by-day itinerary, map your stops, track bookings and split expenses. A travel wallet keeps saved documents and notes available without a network connection.

## Quick start

Use Node.js 24 or newer, npm and a current browser.

```sh
npm ci
npm run build
npm start
```

Open [Wayfare on localhost](http://127.0.0.1:4387/). The planner also runs by opening `dist/index.html` directly in desktop Chrome. For hot reloading use `npm run dev`.

| Target | Entry point |
| --- | --- |
| Browser | `npm run build` produces a standalone HTML app and web assets |
| iPhone Home Screen | `node webapp/drop.mjs ../wayfare-site` stages an empty installer after the build |
| Mac | `macos/build.sh ../Wayfare-build` builds a local app on Apple silicon |
| iOS and Android | `npm run mobile` refreshes the Capacitor projects |
| Native iPhone | `npm run iphone` prepares the Swift project |
| Chrome clipper | Load `extension/` as an unpacked extension |

**Keep travel data outside this repository.** A personal build or ZIP can include booking codes, dates, locations and original attachments. Build into a separate local directory. The checked-in example configuration has blank provider keys. Keep actual settings in an untracked `.env` file. Review [privacy and reliability](#privacy-and-reliability) before using online integrations.

## Home Screen app with manual AirDrop sync

Run `npm run build` and then `node webapp/drop.mjs /path/to/clean-static-directory`. Serve **only** that static directory from the root of an owner-restricted, trusted HTTPS origin. Do not include private data in the hosted directory. Keep the same origin for upgrades. The service worker caches the single-file planner, icons and manifest. The library and attachments use IndexedDB on iPhone. The Mac app keeps its existing local library. No local network server or certificate installation is required.

Use `node webapp/drop-guide.mjs https://your-host.example /private/directory /private/install.json` to create a QR card. Pass the install JSON as the third argument to macos/build.sh to show it in the Mac app. Use the Safari share menu to add the site to the Home Screen and open the new icon online until the cache is ready. Press **⌘S** on Mac or open **More → AirDrop & offline access** on iPhone. Prepare the transfer ZIP, send it to your own device and import the received file from Files or Downloads.

Transfers include active trips with linked documents and available route paths. Matching trip IDs and content hashes allow updates in place. Divergent versions and stale transfers default to keeping local data. A local pre-import snapshot permits recovery until the next import. No deletion propagation or field-level merge occurs. ZIP files are unencrypted. Only import files you trust. Save a separate backup before clearing app data.

For a transfer test, make a demo archive with `node --experimental-strip-types scripts/test-trip.mjs ../demo.zip`. Serve the staged static directory at `http://127.0.0.1:4487/` and run `node webapp/drop-test.mjs ../demo.zip`. Append `webkit` to run it in Playwright WebKit. The test uses isolated profiles and a fabricated text attachment. Chrome and the Playwright WebKit runtime must be installed for the respective tests.

## Optional standalone native iPhone project

Use `npm run iphone` then open `iphone/Wayfare.xcodeproj` in Xcode. This UIKit target (iOS 17+) uses a bundled offline planner and Apple system frameworks with no external Swift dependencies. Select your signing team and run on your iPhone. The separate `ios/App` folder is the earlier Capacitor target. The standalone project uses `apple/Sync.swift` and `apple/Transport.swift` shared with the Mac. The package script copies them into the standalone project and refreshes built resources.

Mac and iPhone pair from Offline with an explicit random pairing code. Direct Wi-Fi transfers use Bonjour and Apple Network.framework TLS. The iPhone checks in the foreground. Sync keeps an offline baseline per trip, preserves conflicting phone edits as separate trips and guards local writes by revision. The maximum encoded message size is 48 MiB. Pairing details stay outside backups. Phone authentication, departure alerts and optional foreground flight lookups are configured on the iPhone.

The generic target opens a sample. Transfer your data locally after installation. Do not commit populated projects, personal exports or signing material.

On macOS, test sync with `swiftc apple/*.swift tests/SyncTests.swift -o /tmp/wayfare-sync-tests && /tmp/wayfare-sync-tests`. The test exercises two encrypted endpoints on loopback and isolated data. Test iOS-specific APIs with Xcode and an actual device.

## Personal build

Use Node 24 or newer and run `npm ci` then `npm run build`. Supply a trusted Wayfare ZIP to create an editable single-file copy and a static phone guide. The optional Mac build requires Apple silicon, macOS 14+ and Swift with the macOS SDK. Use a new private output directory and retain your original ZIP.

```sh
umask 077
mkdir -p ../Personal
npm run package:personal -- /path/to/trip.wayfare.zip ../Personal/Offline.html ../Personal/Pocket.html
macos/build.sh ../Personal ../Personal/Offline.html
```

The Mac app keeps its own library in `~/Library/Application Support/Wayfare Personal`. An embedded trip seeds a fresh library once. Use My Trips to restore backups after the first launch. The local ad hoc signature is for personal use. No distribution or notarization service is involved. The installed application includes on-device OCR, local document previews, keyboard shortcuts and the wayfare-personal URL handler. **File → AirDrop & Offline Access** exports the selected trip. The browser and Mac libraries are independent.

The Chrome extension in `extension/` can open a review form in the installed Mac app without a running server. Its alternate Chrome destination uses the local server below. For Chrome app installation, use Chrome’s Install option at the local address. Reopen once online to this local address after upgrading to refresh the cached app.

## Optional local browser version

1. Double-click **Start Wayfare.command** to open [Wayfare on this Mac](http://127.0.0.1:4387/). Leave the terminal window open if it is running the server. A second launch opens the existing app. You can also run `node server.mjs` in the project folder.
2. Click **My trips → New trip**. On a narrow phone screen tap the Wayfare logo. Enter a city and choose **Find city & time zone** to center the map. Check the zone and currency before creating the trip. Leave both dates blank for flexible travel.
3. Use the plus beside **Optimize**, **Add a stop**, or a tap on the map. A text-only stop works without a location. Set its travel time by pressing the gap between stops. Drag the grip to rearrange, or open a stop to move it to another day. The date strip's list icon adds or reorders days.
4. Open **Share → Download full trip backup** after making important changes. Keep this ZIP private. To recover, open **My trips** and choose the ZIP. Restore creates a separate trip.

**Standalone option.** Open `dist/index.html` directly in recent desktop Chrome. It contains the entire planner, sample photos, fonts and Paris map and offline atlas. Use the same browser profile and address each time. A file, a different port, a different profile and a native app can each have separate storage. Transfer trips with a backup. Use the server for guest boards, accounts, OCR and optional integrations.

## Work through a real trip

| Goal | What to do |
|---|---|
| Keep a ticket time | Choose a start, enable **Lock start time**, and attach the document. A start without the lock is the earliest acceptable time. Add opening hours under location details. |
| Check a busy day | Change departure and per-leg buffers in day settings. Open **Optimize** to review the current order and a proposed order. Try **20 min late**. Fixed times stay put. If a stop no longer fits, review it before applying. Recover a deferred visit from **Saved**. |
| Compare transport | Click the leg between visits. Choose walking, cycling, driving or transit. Request an online street route or set minutes yourself. A manual time applies only to that pair in that order. |
| Collect ideas | Use **Explore**, import one place per line or paste CSV rows like `Museum,48.86,2.33`. Choose a saved list, then **Plan from list**. Starter lists cover Paris and a few highlights in London, Rome, New York and Tokyo. |
| Record bookings | Add a reservation manually or paste plain text into the draft tool. Verify the fields. Check Show in itinerary to display independent reservation cards, including hotel check-in and checkout. A cost added at creation starts unpaid. |
| Track money | Add names under Tripmates. Enter charges or refunds, part payments and rates in trip currency per unit of foreign currency. Shares are weights. Marking a settlement paid records it locally without moving funds. CSV import appends entries. |
| Prepare and travel | Use **Lists** for packing, assignments, notes and polls recorded together. **Today** shows the selected day, directions, visited flags, files, weather lookup and a jump to today when applicable. Record photos and memories in **Journal**. |
| Navigate faster | Use ⌘/Ctrl K to search the trip, ⌘/Ctrl Z to undo and Shift plus the same shortcut to redo. Up to 25 previous edits are kept for the active trip. Switching trips resets that history. **More** contains these actions on phones. |
| Take a copy | Share a day or all days as HTML, print to PDF, or export map pins in KML and route points in GPX. Calendar export requires dates and resolved timing issues. The private ZIP includes journal photos and attachments. |

## Privacy and reliability

**Before sharing code or filing an issue**, reproduce the problem with the Paris demo. Keep trip exports, personal builds, receipts and configuration files outside the repository. Check screenshots for names, confirmation codes and QR codes. Review the staged diff before pushing because Git ignore rules do not protect data pasted into tracked files.

- **Local storage.** Trip data and files live in the current browser's IndexedDB. Server accounts are optional and saving a server version is explicit. Local data and ZIP archives have no extra encryption layer. Anyone using the same profile can access these records. Clearing browser data, private browsing and browser storage eviction can lose trips. Avoid storing identity documents or payment credentials. Test the backup and any offline tickets before departure.
- **Shared snapshots.** Preview first. Titles, dates, stop names, addresses, coordinates in directions and times can reveal private details. Turn on booking details only when the audience should see reservation names, times and addresses. Calendar exports include scheduled bookings independently of that choice. Notes, booking codes in separate fields, attachments, expenses and journal entries stay out of the itinerary snapshot. Copies you send cannot be revoked.
- **Local guest board.** Under Share, create a snapshot and open the local link in another profile on the same Mac. Comments update every few seconds. The owner explicitly refreshes the snapshot or revokes the link. Boards live in server memory for up to 24 hours or until shutdown. This loopback-only feature is for in-person planning and testing. For someone on another device, send the exported HTML. Do not expose the local server publicly.
- **Online requests.** The street map requests tiles for the visible area when the bundled map does not cover it. Online place searches use Photon and may include a nearby coordinate. City and weather lookups use Open-Meteo. Street routing sends endpoints to routing.openstreetmap.de. Directions open Google Maps. Lookups depend on third-party availability. Attribution and package notices are in `CREDITS.md` and `licenses/`.
- **Timing.** Dotted lines and ~ times are estimates. Transit is a speed estimate. Street routes do not include live disruption or traffic guarantees. Check opening hours yourself. The optimizer uses a local insertion heuristic and can miss feasible alternatives. Flexible trips have no date-specific time-zone calculation. Moving or shortening days does not rebook reservations. Changing a linked booking can rebuild its calendar entries. Verify the result. The route lookup cache is local to the browser and is separate from the trip backup.
- **Storage limits.** Attachments support JPEG, PNG, WebP, PDF or plain text up to 20 MB each. Covers accept JPEG, PNG or WebP up to 2 MB. ZIP operations use memory and enforce a combined 500 MB limit. Browser quotas may be lower. Only open your own trusted backups. Removing an attachment can leave an undo copy until the history is discarded. Deleting a trip puts it in Recently deleted until you permanently delete it there.

## Development

Use Node 24 or newer and npm. The built server uses only Node's standard library. Development uses the pinned packages in `package-lock.json`.

```sh
npm ci
npm run dev
npm test
npm run build
npm start
```

- Run `npm run test:browser` with Google Chrome installed to test the standalone build. With the server running, use `npm run test:browser -- http://127.0.0.1:4387/` and `npm run test:guest`. These tests create fresh browser profiles with sample data.
- `src/domain.ts` handles times, route estimates, scheduling and balances. `src/main.tsx` controls local persistence, history and planner layout. `src/Atlas.tsx` draws the map. `src/panels.tsx` contains editors and secondary screens. `src/io.ts`, `src/device.ts` and `src/validation.ts` manage exports, native file sharing and validation. `server.mjs` and `src/live.tsx` implement the optional local board.
- `npm run mobile` rebuilds and syncs the single web bundle into both Capacitor projects. `npm run ios` opens the Xcode project and `npm run android` opens the Android project with the respective toolchains installed. The project ID is `app.wayfare.personal`. These are source projects, with no signing credentials or compiled install packages. Device, permission, accessibility and distribution checks remain outstanding.

## Working with travel data

- **Bookings** displays reservations, attached files, free-text conditions and related bookings. Choose a reservation to see details, jump to its date, pin an address, edit its fields or check a flight. Flight cards preserve booked local times across zones. Airline updates can be entered manually. Refreshes require a configured provider. Reports older than six hours are flagged and timing checks fall back to the booking. Verify reports directly with the carrier. The 90-minute connection and 120-minute car-return warnings are heuristics.
- **Budget** distinguishes recorded costs, payments, unverified amounts, points and receipt-only prices. Add a missing cost once after review. Rates use Frankfurter on request. **Compare prices** supports manual quotes for flights, stays, cars and activities. Enter matching party sizes, dates, route or search, terms, fees and switching costs. Use zero for an explicitly known zero. Estimated savings refer to saved quotes. No repricing job runs when the app is closed.
- **Tools → Tickets & reminders** creates venue-local calendar alerts. Import the downloaded ICS to get a calendar notification. No automatic ticket check or purchase occurs.
- **Tools → Import email, image or PDF** accepts text and EML. On the Mac server, Swift Vision and PDFKit read images and up to 20 PDF pages locally. Review currency, traveler count, times and dates before saving. Use the attachment control to retain the original file. There is no inbound forwarding address.
- **Tools → Import CSV, GPX or KML** previews and maps columns before saving. Map files import points, not route geometry or custom metadata. **Tools → Save a web link** accepts an HTTPS source without fetching it. The optional Chrome extension is in the extension folder. Developer installation uses Chrome's Load unpacked action. It runs only when invoked, reads the current HTTPS title, path and selected text, and opens a draft at the local server address. Review the source for private path components. The draft passes through a URL fragment and could remain in browser history. Do not use it for secrets.
- **Tools → Discover nearby & compare weeks** sends rounded locations to Wikipedia and Open-Meteo on request. **Day directions** hands off planned pins in groups to Google Maps, plus individual destinations to Apple Maps or Waze. **Visited places map** uses completed stops across local trips. **Reuse stops & packing** lets you select earlier visits without carrying over private notes or tickets.
- **Tools → Check offline access** checks the shell and reads the saved files. Download a backup and test airplane mode. The offline atlas includes a generalized world map, city labels and central Paris street tiles. Search includes local results. New live quotes, fresh directions, weather and online search require a connection.
- **Tools → Account & sync** registers a local username and passphrase. The optional database is in ~/Library/Application Support/Wayfare/trips.sqlite by default. Save a full version explicitly. Owners grant another registered username reader or editor rights to all stored versions and private files. Up to ten server versions per trip are retained. The payload limit is 20 MB compressed. A stale save is rejected. Open a new local copy to compare and merge manually. Revocation, logout and account deletion leave downloaded copies in place. Server account deletion requires the current passphrase and removes owned versions. There is no password recovery email. Keep the service local and maintain private backups.

## Optional provider setup

The built server loads .env beside server.mjs at startup. Copy .env.example to .env, set only the desired values privately and restart. Never place provider credentials in browser code or a trip backup. **Settings → Service connections** reports configuration only. Check current provider access and costs before enabling requests.

| Variable | On-demand action and data sent |
|---|---|
| WAYFARE_AVIATIONSTACK_KEY | Flight reports use a flight number, airport pair and date. Refreshing a batch submits up to twelve requests. |
| WAYFARE_SERPAPI_KEY | One-way Google Flights or Google Hotels quotes use route or property, dates, adults and currency. Search results may omit fees. |
| WAYFARE_GOOGLE_CLIENT_ID | Public Google web OAuth client ID. Configure the exact local origin http://127.0.0.1:4387 and enable Gmail API access. Use only for approved users. Gmail read-only access covers the entire mailbox. The browser retrieves subject and date for up to eight matches, then the chosen message. No mailbox token is persisted in the trip. Disconnect before closing to revoke, or use Google account controls. |
| WAYFARE_ANTHROPIC_KEY | The optional assistant sends a question and the schedule shown in its preview. Names can reveal private details. Suggestions require manual review. Optionally set WAYFARE_ANTHROPIC_MODEL. |

The provider adapters are unverified against paid accounts. Manual planning, imported confirmations and ZIP transfers work without them. This server is intended for personal use. Public deployment requires separate security, privacy, licensing, capacity and operational review.

## Verification

With the local server running, run npm run test:features for the travel controls. The command npm run test:backup -- /absolute/path/to/a/trusted.zip checks a dated, booking-led backup with documents in an isolated profile. It blocks external page requests, checks attachment bytes and redaction, applies a temporary report, exports calendar events and reloads offline. It never changes the source archive or the normal browser profile.

The iOS and Android projects remain development sources.

See [credits and data sources](CREDITS.md) for third-party assets and licenses.
