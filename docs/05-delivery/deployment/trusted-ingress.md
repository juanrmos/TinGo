# Optional checked Node ingress

Status: implemented and verified locally on `feature/pwa-foundation`, 2026-10-24.
The existing PWA changes are preserved. Source delivery is committed at `011b36e`;
see [delivery status](../../archive/session-handoff-2026-10-18-to-27.md). This continuation adds the
connected transport prerequisite; no deployed ingress is configured.

Later continuation: the [connected Linux image](connected-container.md) now
packages this entry and verifies an actual synthetic PostgreSQL login through
local TLS/Chromium. Deployment topology and production certificate trust remain
separate acceptance work.

Runtime credential/CA file delivery and verified PostgreSQL TLS are described in
the later [runtime file continuation](runtime-secrets.md).

## Contract

The default connected build remains `standalone`. Its existing direct connection
and private forwarded-header rejection behavior is retained. The optional
`middleware` build uses `scripts/start-server.mjs` and
`src/server/node-transport.ts` to validate raw Node connections before Astro.
See [ADR-014](../../decisions/ADR-0014-node-ingress.md) for the architecture/tradeoffs.

| Setting | Meaning |
| --- | --- |
| `TINGO_NODE_MODE=middleware` | Required at build and runtime for this entry mode. |
| `PUBLIC_SITE_URL` | Build-time canonical HTTPS origin with DNS or IPv4 host, no trailing slash/path/userinfo/query/fragment. |
| `TINGO_ORIGIN` | Must match the artifact's recorded origin exactly at runtime. |
| `TINGO_TRUSTED_PROXY_IP` | Optional exact IP of the immediate TCP proxy; no DNS, CIDR, lists or inferred private-network trust. |
| `HOST`, `PORT` | Listener binding; defaults remain loopback and 4322. Production binding/network isolation is environment-specific. |
| `SERVER_CERT_PATH`, `SERVER_KEY_PATH` | Both required for direct HTTPS without a configured proxy. Scoped certificate paths remain private runtime inputs. |

In proxy mode every request must come from that proxy socket. Host must equal the
configured origin's authority. The proxy must **replace**, rather than append or
forward untrusted values, with exactly one `X-Forwarded-For` IP literal and
`X-Forwarded-Proto: https`. All other `X-Forwarded-*`, `Forwarded` and `X-Real-IP`
headers must be removed. Repeated Host/identity/scheme headers, lists, unknown IPs,
scoped IPv6, wrong schemes and different socket peers are rejected before Astro.
Unsupported identity input returns a bounded 400/403 response; wrong Host returns
421. Errors are uncacheable and do not echo input values.

The application strips the validated forwarding identity and uses canonicalized
IPv4/IPv6 through server locals for private peer throttling. The checked HTTPS
scheme is retained for adapter URL construction. Equivalent mapped IPv4 forms
share the same peer bucket. No IP history is added; existing HMAC throttle rules
and retention remain unchanged. Origin/CSRF/session/role checks still run normally.

Without a configured proxy, forwarded headers are rejected; middleware direct
HTTPS checks the encrypted socket. Standalone development remains unchanged.
Do not launch the middleware handler through an alternative unchecked entry.

## Build and startup

Supply a reviewed public HTTPS origin in the normal environment and run:

```powershell
$env:TINGO_NODE_MODE = 'middleware'
# PUBLIC_SITE_URL must already contain the intended canonical HTTPS origin.
npm.cmd run build:server
```

The artifact records its origin in `.cache/connected-dist/node-transport.json`,
outside the public client directory, and compiles the same exact Astro domain
allowlist. Copy the whole artifact, the existing runtime dependencies, native
image worker/domain policy and the Node transport's source dependencies when
preparing a connected runtime package. The separate connected image now supplies
that package; the existing Nginx Dockerfile remains static and cannot run this
entry. No database migration or provisioning runs during startup.

At runtime provide the existing restricted database/auth/media/removal settings,
matching `TINGO_ORIGIN`, matching Node mode and the verified proxy IP or direct
TLS files, then run `npm.cmd run start:server`. Keep the backend unreachable to
other peers and ensure the proxy strips incoming forwarding headers. The existing
Traefik/Cloudflare/Tailscale chain has not been inspected or accepted for this
contract; do not treat a reported forwarding value as proof of an upstream peer.
Multiple-hop deployments need a separately reviewed boundary/normalization plan.

The native listener caps headers at 16 KiB, header time at ten seconds, request
receipt at twenty seconds and keep-alive at five seconds. Existing body limits,
upload/decoder limits and private authorization remain in their owning modules.
No new per-request access logger or data retention is introduced. Adapter error
logging retains its existing behavior and requires normal restricted operations.

## Public assets and reversal

The native handler serves the five existing installation paths and flat
`/_astro/` JS/CSS/WOFF/WOFF2 files only. Real paths must stay within the built client
directory. Installation assets revalidate; generated hashed assets are immutable.
GET/HEAD, correct MIME, security headers and conditional ETag/304 are supported.
Other paths reach Astro routing; unknown/private source paths do not become a
generic filesystem server. The release directory must remain immutable to writers
while serving, as with the existing build artifacts. No worker/offline cache or
database behavior is introduced.

To revert, remove `TINGO_TRUSTED_PROXY_IP` and `TINGO_NODE_MODE`, rebuild with
`npm.cmd run build:server`, and use the default standalone direct connection path.
Reversal does not make an existing public proxy topology safe for standalone
authentication; that mode continues to reject forwarded identity headers.

## Executed verification and limits

| Check | Observed result |
| --- | --- |
| `node --test tests/integration/http/node-transport.test.mjs` | Six HTTP/configuration tests: explicit mode/origin/TLS, socket peer, IPv4/IPv6 normalization, duplicate/chain/spoof rejection, static asset containment/cache/HEAD and auth/CSRF/throttle integration pass. |
| `npm.cmd run test:ingress` | Actual middleware build, mode/origin mismatch denial, real SSR access/CSRF and installation resources, plus native Chromium through an ephemeral HTTPS loopback proxy pass: four Node results. |
| `npm.cmd run check`; `npm.cmd test` | TypeScript and 175 default tests pass, including the six new transport cases. |
| `npm.cmd run build:server` | Default standalone connected build passes; the final local artifact is restored to this mode after ingress testing. |
| `node --test tests/postgres/content-workspace.test.mjs` | Existing disposable PostgreSQL and native browser account/directory/dashboard/content/media/owner/report workflows pass through the default direct server. |
| `npm.cmd run test:release` | Both static release checks pass. |

The ingress harness uses existing OpenSSL (PATH, Windows Git's bundled binary,
or `TINGO_TEST_OPENSSL`) and creates a one-day synthetic certificate with loopback
SAN. Browser certificate validation bypass is restricted to that disposable test
context; it changes no OS trust store. Native Chromium accepts the actual secure
HttpOnly `__Host-` cookie, sends same-origin logout with CSRF, and rejects a foreign
Origin. Manifest/icons work over the local TLS fixture. No external requests or
page errors occur. Evidence: ignored `.cache/ingress-review/browser-report.json`.
Owned listeners/processes and temporary certificate/key files are cleaned up.

The TLS fixture deliberately uses no real database/account login. The default
PostgreSQL regression separately verifies existing authenticated workflows.
Production certificate trust, deployed proxy-chain/header handling, backend
isolation, authenticated login over the real HTTPS ingress, performance, Safari,
device/native PWA installation and connected production packaging remain unverified.
No dependency, real account/database change, push or deployment is included.

Implementation references: [Astro Node middleware](https://docs.astro.build/en/guides/integrations-guide/node/#middleware-mode)
and [Node HTTP socket peer](https://nodejs.org/docs/latest-v24.x/api/http.html#messagesocket).
