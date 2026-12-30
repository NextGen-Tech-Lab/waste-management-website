# EcoManage cloud demo

## Deployment layout

- One Render Free Node 24 service serves the React site and Express API from the same origin. Use the repository root, the settings in `render.yaml` and a reviewed deployment branch. Manual releases avoid deploying every push.
- Use a separate database such as `ecomanage_demo` on the existing Atlas Free cluster. Create a database user limited to read and write on that database. Keep the original `waste-management` database separate. The simulator writes sample routes, bins and vehicle state automatically on startup.
- The application keeps new complaint photos and education uploads in MongoDB GridFS when `MEDIA_STORAGE=mongodb`. This survives replacement of the web server. The combined app budget is 100 MB by default across those files. Check actual free space for the entire cluster, including existing databases, indexes and other data. This budget assumes one web process. It does not reserve capacity or enforce a provider spending cap.
- Cloudflare Workers can run `backend/worker/triage.js` using the adjacent Wrangler configuration. The API sends category, severity, two text flags, rule version and event ID. It keeps raw descriptions, coordinates, images and identity out of scoring requests. With no Worker configured, the API applies the same rules locally. A failed remote request falls back after at most two seconds.

## First release

1. Select the Free tier in Singapore. Check the workspace billing settings before deployment. Use a free workspace without a payment method for the budget limit. Do not attach a disk, paid database or paid plan.
2. Build from the repository root with `npm ci --prefix backend --omit=dev && npm ci --prefix frontend --include=dev && npm run build --prefix frontend`. Start with `node backend/server.js`. Configure the readiness path as `/api/health`.
3. Use the non-secret settings in `render.yaml`. Configure `MONGODB_URI` in the provider's protected environment settings, including the separate database name before the query string. Set a generated `JWT_SECRET` of at least 32 characters. Keep the connection string, signing secret and passwords out of source control and screenshots.
4. For a fresh demo database only, set `INITIAL_ADMIN_EMAIL` and `INITIAL_ADMIN_PASSWORD` with a unique password of at least 14 characters. The first boot creates the admin and inserts the education catalog if empty. Remove both bootstrap variables after verifying access. Do not run the development account seed against a hosted database.
5. For remote scoring, add the same generated `SCORER_SECRET` to the Worker and backend, then set the backend's `SCORER_URL` to its HTTPS endpoint. Leave `LOCAL_DEMO`, `LOCAL_EVIDENCE` and `ENABLE_AWS_ROUTES` unset. Existing S3 files and disk uploads are not transferred automatically.
6. Review Atlas network access. Use the web service's outbound IP ranges and approved existing client addresses. Check other consumers before retiring old entries.

## Verification

Check readiness and the release ID. Open the login page and reload a nested link. Sign in as admin and create a separate test citizen. Verify four routes, ten collection points and 25 catalog entries in a new database. Use sample data only. Check the complaint receipt and photo after a service restart. Verify video draft visibility, publication and playback. Admin Cloud status identifies the host, database, storage and latest scoring source. The comparison tool remains local because it creates temporary test collections.

Keep the previous EC2 server stopped until its usage is explicitly approved. A stopped instance can still retain billable storage. Do not remove its disk, S3 data or existing Atlas records as part of this deployment.
