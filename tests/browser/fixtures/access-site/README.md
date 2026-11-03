# Isolated access UI fixture

This site renders public discovery at `/`, full-page account access at `/login/`
and the server-guarded workspace at `/workspace/`. It invokes
the production access-page guard, `createAuthHttp` handler and account service over synthetic in-memory
identity/account/ownership stores. Account credentials use actual Argon2id hashing.
No real accounts, database or external tiles are used. Test reset/expiry routes
exist only here, outside `src/`, and are excluded from production builds.

From the repository root:

```powershell
python skills/06-webapp-testing/scripts/with_server.py --server "node scripts/astro.mjs dev --root tests/browser/fixtures/access-site --host 127.0.0.1 --port 4358" --port 4358 -- python tests/browser/access-entry-browser.py
```

Alternatively start that loopback server and run the Python scenario directly.
Run `python tests/browser/account-management-browser.py` against the same fixture
for administrator reauthentication/create/read/access/reset and credential cleanup.
Run `python tests/browser/ownership-management-browser.py` for operator proposal,
submission and administrator review/approval/rejection with conflict recovery.
Run `python tests/browser/place-editor-browser.py` for the place editor form at
`/place-editor/`, a test-only page that mounts the real editor over synthetic data (kinds,
suggested services, compact lists and dialogs, review step, kind change). It needs no
database or session. The first run after a clean cache may take longer while Vite
optimizes dependencies.
The helper path depends on the local skill installation. Evidence/screenshots
and Vite caches go to `.cache/access-ui/`; generated `.astro/` files are ignored.

Chromium uses its loopback secure-cookie exception. Native cookie assertions
cover storage, HttpOnly, Secure, SameSite, rotation and deletion; this fixture
does not establish real HTTPS/proxy deployment, PostgreSQL session semantics or
other browsers' acceptance. The separate HTTP/database suites cover those server
rules at their documented layers. Error paths use Playwright response overrides;
successful credential flows use real browser requests and cookie handling.

Run `python tests/browser/workspace-layout-browser.py` against this fixture for
role-filtered sidebar navigation, task switching, unsaved-assignment cancellation,
password-state visibility and 320/375/768/1280/1440px reflow. Its overview metrics
are explicitly synthetic; actual database workflows use the PostgreSQL harness.
