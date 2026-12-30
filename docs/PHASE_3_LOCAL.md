# Phase 3 local verification

Use the same browser profile and origin throughout a test. The running demo uses http://127.0.0.1:3000 and an isolated local MongoDB database named `ecomanage_phase3`. The scorer runs as a separate local process. There is no hosted Worker or cloud storage in this test.

## Demonstration

1. Sign in as a citizen and open Complaints. Open Raise Complaint, enter the details and select Save draft. Edit the draft. With the page still open, put the browser offline and submit it. The device should show Queued. Reconnect twice. Check for one receipt and one report in the complaint list.
2. Sign in as admin. In Cloud status, select Simulate scorer timeout. After two seconds the sample should show Local fallback. New complaints use that fallback until Restore scorer is selected. Review a complaint to see its recommendation. Its acceptance or resolution is still a separate admin decision.
3. Expand Fleet usage. Compare the change in document write counts with the change in the previous schedule over the same interval. Open Predictive dispatch, change a truck assignment, and confirm the change persists. Close all live views for at least 25 seconds and return to see the idle pause count increase.
4. For evidence testing, a local server with `PHOTO_BUDGET_BYTES=1` will accept text but defer a photo. Restart with the normal budget and sync from the original browser. Check that the same receipt now has the photo.

## Running locally

Use the existing frontend, backend and local MongoDB setup. Use a new, empty local database for seeding. Avoid running seed scripts against an existing database. Set a nonempty shared `SCORER_SECRET` in the environments of both processes. Start `node backend/worker/local.js` and set the following on the backend before starting `node backend/server.js`.

- `MONGODB_URI=mongodb://127.0.0.1:27931/ecomanage_phase3` when the local database listens on port 27931
- `SCORER_URL=http://127.0.0.1:5091`
- `LOCAL_EVIDENCE=1` for private files under the ignored backend uploads directory
- `LOCAL_DEMO=1` for the admin timeout simulation, only on a development server
- Set a local `JWT_SECRET` and the frontend origin in `CORS_ORIGIN`. Keep credentials out of Git.

Run `node --test` inside backend. Build the frontend using the existing Vite build script.

## Measurement and limits

The measured local sample covered 28 active animation ticks over approximately 70 seconds. Fleet persistence used 46 document writes in 10 batches with 45,476 estimated JSON payload bytes. The plan's baseline is 14 bin and vehicle writes per tick, or 392. The measured reduction was 88.3% for this interval. Activity, startup and operator actions affect the ratio. These counters cover fleet checkpoints and derived views, excluding seed operations, reads, unrelated writes, and wire overhead. They do not measure provider charges.

Routine telemetry is checkpointed every 30 seconds while active. Assignments, pickups, threshold crossings, unloads and operator changes trigger earlier saves. A crash may roll back unsaved positions. The simulator does not advance through downtime. Visible maps poll every three seconds and reuse cached geometry.

Drafts and pending photos live in the signed-in account's browser storage. Closing the tab preserves them, but clearing site data loses unsent copies. Open the app online before going offline. A cold offline launch is not supported. Local file budgets apply to the single-process demo, not a shared cloud quota. The local scorer uses deterministic rules and receives category, severity, keyword flags, event ID and rule version. No raw complaint descriptions, names, coordinates or photos are sent.
