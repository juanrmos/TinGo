# Local container verification — 2026-10-20

Latest PWA delivery verification (2026-10-24): the exact manifest/icon Docker
allowlist and explicit Nginx manifest MIME pass the actual Linux build, six Node
container results and all three browser scripts under `TINGO_BROWSER_TESTS=1`.
See [PWA container evidence and remaining acceptance](../../../features/FEAT-008-discovery/records/pwa-foundation.md#container-delivery-continuation--2026-10-24).
The snapshot below is historical. No production deployment or real HTTPS/native
installation acceptance is implied by either checkpoint.

Preparation branch: `chore/dokploy-preparation`, baseline `d94a0c9` plus the
uncommitted changes described here. No approved release commit exists yet.

This is the initial verification snapshot. The later [pre-delivery review](../../archive/deployment/pre-delivery-review.md)
records re-executed checks, a new test-image identity and completed offline security
scans. Its security gate supersedes the initial unassessed status below.

## Executed checks

| Command/check | Observed result |
| --- | --- |
| `npm run check` | Passed |
| `npm test` | 57 tests passed |
| `npm run test:public-content` | One isolated escaping/draft/private-field test passed |
| `npm run test:dev-build` | One dev/build-cache coexistence test passed, including build |
| `npm run test:release` | Two tests passed: invalid origins rejected; real build excludes four photos, retains canonical/routes and removes retired output on rebuild |
| `npm run test:container` | Five Node results passed, including four HTTP subtests |
| `TINGO_BROWSER_TESTS=1` container test | Ten no-JS pages, CSP discovery/modal and catalog 503/retry passed; zero external requests/page errors |
| `git diff --check` | Passed |

Environment: Docker Desktop 4.95.0 / Engine 29.8.2, Linux amd64, explicit local
`desktop-linux` named-pipe context. Host Node 24.15.0; existing Python 3.12.10 and
Playwright. No browser or application dependency installed.

Final tested image:

```text
tingo-local-test:1792475967639
sha256:861dde2b5dd58bbeceaf7443f55b41c3491ecddb4539ca9d7cea1533ac7b9980
```

Build origin: reserved `https://tingo.example`. Revision label: `local-working-tree`.
This is not an approved image for a real hostname. Images/build cache remain local;
test containers were stopped and removed by test teardown.

## Verified behavior

- Nginx configuration test passed and Docker health became healthy.
- UID 101, read-only root, writable temporary `/tmp`, dropped capabilities,
  no-new-privileges and bounded resource/log settings supported the test workload.
- Random published port was bound only to 127.0.0.1.
- Root, JSON catalog, ten bilingual routes and linked assets returned 200.
- Canonicals used build origin; slash redirects were relative without port leakage.
- MIME, gzip, HEAD and immutable hashed-asset caching passed.
- Unknown/withdrawn routes, source/secret paths and four restricted photos returned
  404 with no-store/security headers; POST returned 405, including on `/health`.
- Request logs omitted a query-string sentinel. Error-log privacy still requires
  access control/redaction; never put credentials in URLs.
- Only the approved cave photo was present in runtime media.
- Runtime environment did not expose `PUBLIC_SITE_URL` as a variable.

## Corrections and limits

The first host build caught incorrect Windows file-URL construction in the new
asset staging helper. `pathToFileURL` corrected it; Windows and Linux builds passed.
The first browser test clicked a hidden fallback list; it now follows the visible
category dialog and the complete container/browser test passes. No application
workaround was introduced. An existing Astro/Vite unused-import warning is non-fatal.

No production readiness/load-capacity claim, image/package vulnerability scan,
external scanner upload, real TLS/GPS/Safari/native-contact, external-tile,
outage/reboot or on-host rollback verification. App versions/lockfile are unchanged;
base-image pinning is not security patching. The earlier advisory review is not a
complete dependency assessment.

Production tiles remain disabled and blocked by staging CSP. Four restricted
originals remain in Git/local development; only build output and Docker context
are sanitized. Public source distribution still needs rights review.

Exact private hostname/ingress/certificate/network and supported per-service Swarm
hardening settings remain unverified on the installed panel. No homelab setting,
DNS, firewall, tunnel or deployment was modified. No commit/push/workflow created.

See [runbook](dokploy.md) for reproducible commands and approval gates.
