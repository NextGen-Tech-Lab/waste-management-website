# EcoManage | Zero-budget multi-cloud project plan

**Proposed title** — Resilient municipal waste dispatch under free-cloud limits

**Research question** — Can a distributed application coordinate a shared collection point, recover from a failed scoring service and reduce database writes while keeping citizen reports durable?

**Scope** — A semester prototype for Chennai using the four existing road loops, ten simulated bins, four trucks and the citizen and admin portals. The design needs no AWS service after migration. The target is ₹0 in provider payments. Availability can drop when free limits are reached. No provider promises permanent terms or uninterrupted hosting.

## 1. What the project already has

| Evidence in the working tree | What it means for this project |
|---|---|
| [Concept document](../EcoManage_Concept_Document_Seva_First.md) and [route controller](../backend/src/controllers/routeController.js) | The document describes IoT. The running simulation generates fill levels and movement in software. Label simulated readings and reserve a future interface for real sensors. No hardware purchase. |
| [Road data](../backend/src/data/chennaiDrivingRoutes.json) and [route client](../frontend/src/services/routeService.js) | Four closed road paths, 2,915 points, speeds and stop indices. The client already caches geometry by version. Reuse this for route ETA and replay. |
| [Complaint creation](../backend/src/controllers/complaintController.js) and [analyzer](../backend/aws-lambda/index.js) | The existing analyzer scores keywords. The ordinary complaint save path does not invoke it. Make triage part of the saved report lifecycle. |
| [Media handler](../backend/src/services/educationMedia.js) and [player](../frontend/src/components/LocalVideo.jsx) | Admin video uploads use local disk and the player fetches the whole file. A sleeping host loses local files. Move video delivery to durable storage. |
| [Citizen dashboard](../frontend/src/pages/UserDashboard.jsx) | User identity determines the assigned route and bin. The 142 kg and 120 m metrics are constants. Use a chosen service point, measured distances and recorded pickup events. |
| [AWS integration](../backend/src/services/lambdaService.js) | A failure mentioning the function name can report success. Replace this with truthful dependency status and a timestamp for the last successful operation. |

The previous AWS audit found a stopped EC2 server, an attached 15 GiB disk, two buckets and an active analyzer web function. The console showed free-plan expiry on **27 January 2027**, subject to earlier credit depletion. IAM denied Bills and Payments. Recheck the account before migration. Atlas tier, deployed files, domain ownership and the AWS balance still need independent verification.

## 2. Hosting decisions

| Platform | Component and integration | Free boundary and failure behavior |
|---|---|---|
| GitHub | Source, version tags, issue list and results. Deploy only reviewed commits. Keep secrets, uploads and database exports out of Git. | Use local builds/tests and provider Git integrations. No paid runners, marketplace add-ons or custom domain. |
| Cloudflare Pages Free | React/Vite citizen and admin site. Root `frontend`, build `npm ci && npm run build`, output `dist`. Use the provided HTTPS hostname and SPA fallback. | 500 builds/month and 25 MiB per asset. Keep media outside the bundle. [Pages limits](https://developers.cloudflare.com/pages/platform/limits/) |
| Render Free web service | One Node/Express service for authentication, permissions, complaints, fleet, bins, education and dispatch. Root `backend`, install `npm ci`, start `node server.js`. Bind the assigned PORT. | 750 instance hours/workspace/month. Sleeps after 15 minutes idle, wake can take about a minute. No persistent disk. Use a separate free workspace with no payment method. Exhausted bandwidth can suspend service and exhausted build minutes can block builds. [Render Free](https://render.com/docs/free) |
| MongoDB Atlas Free | One M0 database for existing Mongoose models plus dispatch state and event history. Reuse the current cluster only if its tier and permissions are verified. | 0.5 GB, 100 operations/s, 10 GB in and 10 GB out per rolling 7 days. Can pause after 30 idle days. Export locally before milestones. [Atlas limits](https://www.mongodb.com/docs/atlas/reference/free-shared-limitations/) |
| Supabase Storage Free | One free project. Private buckets for complaint photos and education uploads. Store keys, sizes, ownership and content type in Atlas. Keep existing YouTube embeds for the 25 catalog entries. | 1 GB storage, 5 GB ordinary and 5 GB cached egress, 50 MB maximum per object. Projects can pause after a week of inactivity. [Pricing](https://supabase.com/pricing) · [File limits](https://supabase.com/docs/guides/storage/uploads/file-limits) |
| Cloudflare Workers Free | Stateless, authenticated scoring endpoint for compact events. Reuse the analyzer rules and add overflow prediction and candidate ranking. | 100,000 requests/day and 10 ms CPU per HTTP request. Precompute road distances in Express. Fall back to local rules on timeout or quota failure. [Worker limits](https://developers.cloudflare.com/workers/platform/limits/) |
| Browser and phone | IndexedDB for unsent reports, service worker for public app shell, Leaflet for maps, local interpolation for motion. | Storage may be cleared by the browser. Show queued and acknowledged reports separately. Use connected map tiles only. [OSM tile policy](https://operations.osmfoundation.org/policies/tiles/) |

**Budget rule** — Use only explicitly free accounts with no payment method or metered upgrades. Check each account before connecting it. If a provider requires payment or card enrollment, stop that deployment. The fallback is the same app on the existing laptop with local MongoDB, file storage and scoring, with the remaining free cloud components available where practical. This fallback has no guaranteed public URL. A provider that changes its terms must be replaced or disabled.

## 3. How the services communicate

```mermaid
flowchart LR
  P[Cloudflare Pages] -->|React app| U[Citizen or admin browser]
  U <-->|Drafts and retry IDs| Q[IndexedDB]
  U <-->|HTTPS and JWT| A[Render Express API]
  A <-->|TLS and conditional updates| M[(Atlas Free)]
  A <-->|Small signed scoring request| W[Cloudflare Worker]
  A -->|Authorize file access| S[Supabase private storage]
  U <-->|Short-lived signed upload or playback| S
  U -->|Online maps and videos| X[OSM and YouTube]
```

1. **Identity.** Keep one login and the existing roles. Set `VITE_API_BASE_URL` to the Render HTTPS origin plus `/api`. Restrict Express and Socket.IO origins to the approved Pages site and development origins. Keep `MONGODB_URI`, `JWT_SECRET`, storage credentials and Worker authentication secrets in server settings. Allow Atlas connections from the service's [outbound ranges](https://render.com/docs/outbound-ip-addresses/) using a database-scoped account. Disable demo password overrides, published demo credentials and automatic demo-user creation in the hosted build.
2. **Reports.** Generate a stable submission ID on the phone. On submit, save the text, optional location, evidence state and pending scoring event together in one complaint document. Use a unique partial index on user ID and submission ID so legacy records remain valid. Repeat submissions return the same receipt. Reusing the ID with different content returns a conflict. Display a receipt only after Atlas acknowledges the save.
3. **Media.** Express checks ownership or admin rights, reserves space and assigns a random object key. Use scoped upload URLs, verify size and actual media type before marking files ready, and issue short-lived reads only to permitted viewers. Keep incomplete evidence visibly pending and retry separately. Stream education videos by signed URL with seek support. Never silently store failed uploads as base64 in Atlas. Preserve legacy reads until copied objects pass verification.
4. **Triage.** Send the Worker only an event ID, rule version, severity, category, keyword flags, sensor summary and eligible ETA values. Exclude names, photos, raw descriptions and precise citizen locations. Authenticate requests with a timestamp and shared signing secret. A two-second timeout activates the versioned local scorer. Return reasons, score, source and event version. Discard stale responses. Save the recommendation separately from complaint acceptance or closure.
5. **Updates.** Use one authenticated snapshot on page entry and deltas for visible maps. Prefer server push when available, with a 15-second polling fallback, capped backoff and pause when hidden. Reconnect from the last acknowledged version. Show the timestamp and stale state during outages. Give the API a readiness check that confirms the database connection. A failed optional dependency should show degraded service.
6. **Sleep and recovery.** No permanent background job or artificial keep-alive. Process pending events in bounded batches on wake, new activity or an admin retry. Persist the latest simulation checkpoint and stable event IDs. Resume from the checkpoint with an explicit simulation clock. Never invent pickups during downtime. Offline drafts retry when the signed-in user returns or taps Sync. Isolate drafts by account, offer deletion, and warn before clearing unsent evidence.

## 4. Main novelty — one pickup decision across overlapping routes

The live blueprints contain **12 stop assignments for 10 distinct bins**. Guindy Junction belongs to West Ring and South Marina. Anna Nagar West belongs to Central Grid and West Ring. The existing simulation empties a bin when a passing truck comes within 80 metres and the fill level is at least 50%. It resets the bin in memory. The proposed experiment adds advance coordination and durable recovery across separate requests and restarts.

### A worked example from the project's road files

| Shared stop | Candidate A | Candidate B | Proposed outcome |
|---|---|---|---|
| Guindy Junction, BIN-009, plastic | West Ring, 26.76 km, 45.4 min | South Marina, 17.69 km, 31.9 min | If both are eligible and depart together, recommend South Marina. Its modeled arrival is 13.5 minutes earlier. |
| Anna Nagar West, BIN-007, hazardous | Central Grid, 14.92 km, 27.7 min | West Ring, 13.82 km, 23.7 min | Require explicitly verified handling capability. With no eligible truck, display specialist review and keep the incident open. |

These are calculations from the common start to the indexed stop. Sum consecutive road segment distances and divide each by its recorded approach speed. Assume no traffic, dwell or acceleration delay. The estimates illustrate the decision. They are not measured savings. Live estimates must use remaining forward distance, including a loop wrap when necessary.

### Decision and recovery rules

- Consolidate the seed stop lists and live blueprints into one canonical mapping. They currently differ, including whether West Ring serves Guindy. Validate each stop against the road file before routing.
- Keep a short window of timestamped fill readings per bin. Estimate time to the existing 85% full threshold using the median positive trend from recent valid intervals since the last pickup. For a flat trend, too little history or stale readings, report unknown and use current fill and complaint rules. Reset the window after collection.
- A confirmed hazard goes to manual review. Prioritize full bins and those forecast to reach the threshold before the next pass. Use independent recent complaints as corroboration. Merge duplicate reports into one incident while keeping each citizen receipt. Ask the citizen to confirm a suggested nearby bin. Unmatched cases stay available for manual assignment.
- Filter paused, incompatible and overloaded vehicles first. For the initial demo allow one outstanding assignment per truck, preventing competing capacity reservations. Rank the remaining candidates by forward ETA and use vehicle ID as a deterministic tie-breaker. Show the reason and allow recorded admin overrides.
- Use one durable job per bin and collection cycle. A unique job key prevents duplicate creation. An atomic conditional claim sets the owner, lease expiry and increasing version. A unique partial index on active owner prevents simultaneous jobs for a truck. A losing claimant reloads and retries the next eligible option. Expired leases can be reclaimed. Only the current owner and version can record completion.
- Record completion once using a stable event ID. Reconcile bin and truck totals from the completion ledger after interruption. Keep complaint resolution under admin review. The audit trail records source, timestamps, rules, override reason, retries and outcome.

## 5. Second contribution — reduce cloud traffic without losing collection events

Today the simulation attempts periodic updates for ten bins and four vehicles about every 2.5 seconds. At uninterrupted nominal cadence that is **20,160 document update attempts per hour** before extra event writes. Ten-minute baseline = 3,360. The frontend also polls every second on tracking and admin views.

Keep smooth animation on the phone. Immediately persist assignments, pickups, pauses and threshold crossings. Save changed telemetry at most every 30 seconds during active sessions and pause simulation when nobody is using it. A full 14-document checkpoint every 30 seconds gives 280 periodic attempts in ten minutes, plus event writes. Count actual writes and bytes separately from network calls. Batching alone does not eliminate document updates.

**Quota controls** — Cap new video uploads at 20 MB and compressed photos at 500 KB each, two per complaint. Reserve 400 MB for videos and 300 MB for photos, leaving headroom. Stop new uploads at the application budget. Twenty 20 MB videos plus 300 two-photo complaints fit these targets. A hundred complete 20 MB plays consume about 2 GB before retries. Monitor the provider dashboard and switch to links or text-only reports before the free allowance runs out. Never auto-upgrade. For existing larger files, retain originals offline and verify smaller copies before cutover.

## 6. Website improvements that demonstrate the work

| Screen | Change | Proof during evaluation |
|---|---|---|
| Citizen dashboard | Select a regular collection point or use location with consent. Show its route, last update, next pickup estimate and real completed collections. Remove unsupported weight claims. | Change the selected point and see the assigned service update. |
| Complaint form | Offline draft, pending upload, receipt ID and retry state. | Disable connectivity, submit, reconnect twice and show one receipt. |
| Admin dispatch | Queue with fill trend, time to threshold, candidate ETAs, exclusion reasons and claim owner. | Pause the selected truck and demonstrate a versioned reassignment. |
| Admin cloud status | Provider, last successful operation, degraded state, scoring source, pending items, estimated usage and release ID. | Simulate a scorer timeout and show the resulting decision and recovery. |
| Education and maps | Signed playback, clear storage-limit messages, saved road paths and list fallback for unavailable map tiles. | Restart the API, play a saved clip, and locate a bin without requiring live geocoding. |

## 7. Delivery schedule and acceptance gates

| Period | Work | Gate before moving on |
|---|---|---|
| Days 1–2, before AWS access ends | Export project-owned S3 objects with checksums, analyzer source/configuration, database backup, domain settings and any EC2-only data accessible without a paid operation. Record Git state including untracked route and media code. | Restore a sample locally. Account for both existing photo objects and compare database references. If disk-only data needs a paid recovery operation, pause and flag it. |
| Days 3–4 | Disable production demo login shortcuts. Add release ID and health responses. Deploy approved build to Pages and Render, connect Atlas Free. | Citizen/admin sign-in, mobile deep links, role checks, CORS and four routes pass. |
| Days 5–6 | Migrate private files and test upload limits, authorized reads, seek and retries. | Evidence survives restart. Another citizen cannot view it. |
| Days 7–9 | Implement the Worker, local scoring fallback, shared-stop job and admin reasoning panel. | Two concurrent claims produce one owner. Old owners cannot complete a reassigned job. |
| Days 10–11 | Add offline drafts, checkpointing, reconnect and resource counters. | A network interruption produces one receipt. Recovered state shows no duplicate pickup. |
| Days 12–14 | Run controlled comparisons, capture charts and a demo recording, rehearse from cold start and complete the AWS exit review. | Demonstrate the complete workflow with AWS endpoints disabled. Verify free-plan dashboards and record unresolved costs. |

**AWS exit gate** — The earlier date is an access deadline, not an assurance of zero balance. Aim to finish exports within the first two days. Check Bills, Payments and plan status using an authorized billing view. Compare object checksums and restore the database before retiring anything. After explicit approval, retire unused AWS resources and verify retained disks, snapshots, IPs, function endpoints, logs, backups and versioned objects. Recheck final billing after usage posts. Keep a tested local rollback package independent of AWS.

## 8. Experiment and faculty demonstration

Use a fixed input trace of four trucks and ten bins. Replay identical starting positions, fill changes, complaints and outages against the current and proposed versions. Repeat each ten-minute run three times. Label all values as simulated, measured or projected. Use a test database and a controlled timeout flag restricted to demo mode.

| Test | Record | Proposed acceptance criterion |
|---|---|---|
| Normal operation | Writes, bytes, route freshness, pickups and time above threshold | At least 80% fewer total telemetry writes, no missed pickup event, visible map updates within 15 seconds while connected |
| Duplicate delivery | Submit one request five times and race two claimants | One receipt, one active owner and one completion record |
| Scorer outage | Delay the Worker beyond two seconds | Report saved, fallback labeled, late response cannot overwrite a newer decision |
| Network and restart | Queue offline, reconnect, restart after a claim | No lost acknowledged report, no duplicate assignment, stale data clearly marked |
| Safety and capacity | Use a full truck and an unverified hazardous pickup | Both excluded with a visible reason |
| Cost boundary | Artificially set the app storage budget near its cap | Upload deferred, text still accepted, no paid upgrade |

**Five-minute presentation** — Show both candidate routes at Guindy. Submit an offline report, reconnect and demonstrate a single receipt. Explain the ETA comparison. Pause the selected truck and show reassignment. Disable remote scoring in demo mode and show recovery. End with measured write counts, the free-plan dashboards and limitations.

**Claim to defend** — The contribution is the combination of failure recovery, shared-stop coordination and measured resource savings in this municipal prototype. Avoid claims of a globally new algorithm, physical IoT deployment, guaranteed uptime or observed fuel savings without evidence.
