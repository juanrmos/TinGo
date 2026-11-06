# Run the connected application locally

`npm start` and `npm run dev` launch the real connected application, including
login, password changes, administrator accounts and ownership workflows. They
prepare an isolated PostgreSQL database in local Docker and reuse its data on
subsequent starts. An empty local catalog receives the five existing reference
places once, keeping their public IDs. Login and discovery run together.

## Prerequisites and first start

Use Node.js 24 and a running local Docker engine (Docker Desktop on Windows).
Install the locked application and database-tool dependencies and the pinned
PostgreSQL image once:

```powershell
npm.cmd ci
npm.cmd ci --prefix tools/database --ignore-scripts
docker --context desktop-linux pull postgres@sha256:83148c0bc09eac4d598b70a61e1404d0212b76c95c504bfd6c81a4c59ec91792
npm.cmd start
```

On Linux, use `npm` and your local Docker context. Set
`TINGO_DEV_DOCKER_CONTEXT` if it differs from the platform default. Remote Docker
endpoints are refused. Startup never downloads an image implicitly.

Open **http://127.0.0.1:4321/**. Use the email and generated temporary password
in `.cache/local-development/default/administrator.txt`. The password expires
after 24 hours and must be changed on first sign-in. Credentials are local only;
the private directory is restricted to the current OS user and ignored by Git.
Once changed, use your chosen password; restarting does not reset it.

The public root opens the map directly. Use **http://127.0.0.1:4321/login/**
for staff/business-owner access and **http://127.0.0.1:4321/workspace/** for the
full-page workspace. The server redirects unauthenticated workspace requests to
login and restricted accounts to mandatory password change. See
[access routes and security boundaries](../03-design/identity/access-pages.md).

Account and ownership forms still use existing logical IDs; their broader
account/business search remains pending. The map also initializes
when a valid catalog is empty, displaying an empty-state message with working
map controls and language switching.

Catalog content is now available to administrators/operators in `/workspace/`:
search places/categories/proposals, edit complete drafts and submit for approval.
Source registration and image selection are included. Open **Media** in the sidebar to upload JPEG/PNG/WebP with attribution and permission evidence.
Administrators review rights before a place proposal can be submitted/published.
See [content checks](../../features/FEAT-002-content-review/records/content-http-ui.md) and the
[private image workflow](../../features/FEAT-011-media-upload/records/media-upload-http-ui.md).

## Local reference catalog bootstrap

Managed startup imports only into its owned local database, in one transaction
under the same advisory lock as editorial activation. A stable import request
and `catalog.import` audit event record the bootstrap. Restart is a no-op after
import, even if a place was subsequently changed or withdrawn. An independently
populated catalog is left untouched; startup reports `existing_catalog` instead
of merging, overwriting or filling individual gaps. Failed imports roll back
completely and may be retried on the next start. Accounts/passwords are unchanged.

`scripts/development/catalog.mjs` maps versioned place and visitor facts into
the existing normalized categories, businesses, revisions, translations,
contacts, sources, room rates and media tables. Runtime continues to use the
restricted PostgreSQL public projection, with no browser fixture fallback.
`TINGO_MEDIA_ROOT` points to the instance's private local media directory;
approved files are delivered through the existing authorized `/media/` route.

This is an authorized **local legacy-reference bootstrap**, not the general
catalog import or production publishing workflow. The migration connection
writes the initial approved import envelope directly, without asserting that
the legacy facts pass the stricter editorial submission checks. Reference dates
remain unchanged; arrival coordinates/verification are left null; directions
fall back to the existing marker. Shushupe's unknown prices remain on request.
Subsequent editorial changes still require the existing submission validation.

Only images allowlisted in `src/config/public-media.json` are copied. Currently
the cave photograph is approved; the other four places use a project-authored
neutral PNG placeholder. No pending photo is marked approved. Files are prepared
before database activation and rebuilt from versioned assets on startup.
The importer is never called by `dev:public`, `dev:connected`, server builds or
production startup. It changes no migration, runtime grant or production policy.
Preserve the database volume/private state; do not reset them to undo an import.
Use subsequent reviewed catalog changes for corrections.

## Stop, restart and select modes

Ctrl+C stops the web server. PostgreSQL and its persistent Docker volume remain.
Run `npm start` again to reuse accounts, passwords and data. `npm run dev:stop`
stops the managed database without deleting its volume. Preserve both the volume
and `.cache/local-development/`; deleting private state can make existing data
inaccessible. There is no automatic reset.

```powershell
npm.cmd start -- --port 4337
npm.cmd run dev:public -- --port 4337
npm.cmd run dev:stop
```

`dev:public` serves the static discovery catalog without login or Docker. Static
`npm run build` remains unchanged. `dev:connected` uses an explicitly configured
database and never provisions or migrates it: follow the
[connected server configuration](../03-design/catalog/connected-server.md),
enable authentication and set `TINGO_ORIGIN` to the exact loopback origin/port.
Managed startup refuses inherited external database URLs.

For separate local databases, pass `--instance NAME` to start and stop commands.
Container/volume names include a checkout hash and instance name. Startup checks
ownership labels and refuses foreign resources. Database ports bind only to
loopback; the application uses a restricted runtime login distinct from migration
and bootstrap logins. Existing versioned migrations are applied without changes.

## Troubleshooting and verification

- Docker failure: start Docker Desktop and verify the selected local context.
- Missing image/tools: run the prerequisite commands above; no data reset is needed.
- Port occupied: stop the other server or pass `--port NUMBER`.
- Expired initial password or lost private state: restart does not reset accounts.
  Use the existing administrative recovery workflow; preserve the database first.

Run `npm run check`, `npm test`, and `npm run test:release`. With a newly bootstrapped
local app running, the optional browser smoke is:

```powershell
python tests/browser/local-development-browser.py --origin http://127.0.0.1:4321
```

It checks five connected markers, modal/media/directions, ten localized public
pages and an intercepted empty-catalog response that must still initialize the
map. With an unchanged bootstrap password it also checks PostgreSQL login,
mandatory password change, Secure/HttpOnly cookies and logout without changing
the password. After choosing your private password, pass `--skip-login`; login
entry and discovery checks still run, without reading credentials. Python
Playwright/Chromium is required; credential checks need the same OS user.

The explicit storage regression creates/removes only its own disposable local
PostgreSQL container, using the cached pinned image:

```powershell
node --test tests/postgres/local-catalog.test.mjs
```

It verifies atomic rollback, the restricted public projection, media lookup,
private-table/import denial to runtime, stable IDs, no account changes and no
duplicate import/audit/catalog increment or overwrite on restart.
