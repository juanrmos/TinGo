# Connected public runtime

Implemented locally, 2026-10-22. [Plan](public-server-plan.md) and
[executed evidence](validation.md). This is a read-only public Node runtime;
authentication and management HTTP operations are not enabled.

## Build and run

```powershell
npm.cmd run check
npm.cmd run build:server
npm.cmd run start:server
```

The build wrapper sets `TINGO_BUILD_TARGET=server` only for its child process and
produces `.cache/connected-dist/{client,server}`. Default `npm.cmd run build` still
produces the static `dist/` release. The existing Dockerfile/Nginx deployment is
still static; it does not run this connected build. No environment migration,
administrator bootstrap or catalog import occurs on application startup.

Supply runtime configuration through protected process environment variables:

| Variable | Meaning |
| --- | --- |
| `TINGO_DATABASE_URL` | Runtime login PostgreSQL URL; never the migrator/bootstrap credential |
| `TINGO_DATABASE_NAME` | Exact expected database; must match the URL and connected database |
| `TINGO_ORIGIN` | Exact public origin without path/trailing slash; HTTPS, or loopback HTTP for local tests |
| `TINGO_POOL_MAX` | Optional per-process connection budget, default 4, allowed 1–10 |
| `TINGO_MEDIA_ROOT` | Optional absolute directory containing pre-registered approved image derivatives; no upload route |
| `HOST`, `PORT` | Start wrapper defaults to `127.0.0.1:4322`; expose only through a separately reviewed ingress |

Configuration/identity checks run before the first database-backed operation.
Missing/unsafe configuration or unavailable DB yields 503 readiness/public reads.
The process does not silently switch to fixture data. Runtime identity must be an
unprivileged `tingo_runtime` member, not migrator, and have no raw account access.
One finite pool serves the process, with five-second connection timeout,
ten-second statement timeout, three-second lock timeout and UTC timezone.
Idle pool errors never expose driver details. Each current use case is one SQL
function call, so a transaction never spans unrelated pool clients.

Non-loopback DB connections require certificate-verified TLS. URL query options
cannot disable TLS or inject session options; only `application_name` is accepted.
Private-CA/trusted-proxy/host budgets still need environment-specific engineering.
Do not enable a real database/user or public ingress through this runbook alone.

## Read contracts

| Route | Behavior |
| --- | --- |
| `GET /` | Anonymous map with current approved categories/places |
| `GET /catalog.json` | Existing array contract; approved names/coordinates/contacts/category/description and reviewed arrival |
| `GET /api/v1/public/catalog/` | `{revision,categories,places}`; complete current approved discovery set |
| `GET /api/v1/public/places/{id}/?locale=es` | `{revision,place}` with bilingual public detail DTO; renderer/client selects field-level language fallback |
| `GET /{es|en}/places/{id}/` | Readable article HTML from the same detail projection, no map JS required |
| `GET /media/{uuid}/` | Current approved derivative only, reauthorized before any ETag response |
| `GET /health` | Database-backed readiness; 503 when configuration/DB is unavailable |

Canonical Astro routes use trailing slashes. GET callers may follow redirects;
unsupported writes to canonical public/API paths return 405, while unmatched paths
return 404. No login/account/review HTTP operation is exposed. Valid `locale` values
are es/en; the detail DTO preserves both actual translations rather than inventing
English fields. HTML marks Spanish fallback and renders structured menu/room/price
content, contacts, sources and credit. Canonical URLs use configured origin,
never a reflected Host header. Marker and reviewed arrival remain separate; Google
Maps actions prefer the reviewed arrival for connected records.

`tingo_public.catalog()` is STABLE and produces one consistent snapshot through
an explicit SQL allowlist. A second TypeScript allowlist strips unexpected driver
properties. Public category/place IDs are text mappings; no owner/business/author,
password/session, private storage key or rights evidence enters these responses.
Decimal prices remain strings. The internal eligibility view stays denied to
runtime; the only new function grants are `catalog()` and `media(uuid)`.

Mandatory revalidation uses content-derived ETags **after** querying current
eligibility, so rights changes cannot produce a stale 304 merely because the
catalog counter did not change. Unknown/withdrawn/ineligible pages/media return
404; backend failures return generic 503/no-store. No stale-on-error fixture
fallback or public in-memory catalog cache is added. Existing loaded browser
copies are not remotely erased; operational removal/restore remains a release gate.

Dynamic categories are validated before discovery parsing; safe unknown icon keys
use the existing pin fallback. Connected browser bundles omit static visitor
facts/prices, and connected public output contains no fixture photographs.
The Astro image-transform route is blocked, and the connected build uses the
no-op image service; the server never fetches arbitrary remote image URLs.

## Image serving and operational limits

Media authorization shares the catalog eligibility view and checks current rights.
Only private locators returned by that function can reach the file reader. The
reader resolves root/file containment, refuses traversal, uses no-follow where
supported, reads a bounded file descriptor and checks JPEG/PNG/WebP signature/type
and the 10 MiB cap. Responses use nosniff, a restrictive media CSP and mandatory
revalidation. Missing root/files produce 503, never disclose storage paths.

This is serving of trusted pre-registered derivatives, not an upload decoder,
EXIF stripper, asset registration UI or erasure worker. Registration must ensure
actual dimensions/provenance/privacy and controlled filesystem ownership. Those
workflows, cleanup manifests/restore, real-device accessibility/performance,
TLS/proxy deployment and security review remain pending. Dynamic app responses
have CSP/frame/referrer/permissions headers; production ingress must also cover
static assets, body/time limits and operational logging.

Astro's adapter may advertise its built-in filesystem session support at build
time. TinGO does not use `Astro.session`, set authentication cookies, or replace
the existing PostgreSQL identity policy through this public-only slice. Next is
HTTP identity with secure cookies, origin/CSRF, shared throttles and body limits,
followed by role interfaces and protected review/account/report routes.

Official references used for the integration:
[Astro v5 Node adapter](https://v5.docs.astro.build/en/guides/integrations-guide/node/),
[node-postgres pool](https://node-postgres.com/apis/pool),
[node-postgres TLS](https://node-postgres.com/features/ssl).
