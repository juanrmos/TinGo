# Local security remediation — 2026-10-20

Decision: **GO for commit review; NO-GO for private deployment until the owner
accepts the scoped residual build risks below and the private ingress is verified.**
This is a technical recommendation, not authorization to commit, push or deploy.
No Git index changes, commits, pushes, branch changes, published images or external
infrastructure changes were performed. Branch: `chore/dokploy-preparation`, HEAD
`d94a0c9`; the candidate remains an uncommitted working tree.

This report supersedes the security conclusion of the
[pre-delivery baseline](../../archive/deployment/pre-delivery-review.md), which is retained as historical
evidence. The [116-row advisory matrix](security-findings.csv) contains every
distinct critical/high identifier observed before or after remediation, including
scope, package/version, available fixes, upstream version boundaries, scanner/CNA/
vendor severity, trigger, applicability, evidence, residual action and official
sources. A scanner package match is not proof of an exploitable TinGO path.

## Changes and rationale

| Component | Before | Final candidate | Reason |
| --- | --- | --- | --- |
| Node builder | 24.15.0, Debian Bookworm | 24.22.0, Debian Trixie slim | Retain Node 24; updated official image and newer maintained OS security packages |
| Nginx runtime | 1.28.2, Alpine 3.23 | 1.30.6, Alpine 3.24 slim | Maintainer-published unprivileged image; patched server; remove unused curl/image/XML module dependencies |
| Runtime zlib | 1.3.1-r2 | 1.3.2-r1 | Exact signed Alpine patch, including the medium advisory remaining in the new base |
| Astro | 5.16.6 | 5.18.2 | Compatible update within major 5; avoids an unrelated framework migration |
| Vite | 6.4.3 | 6.4.4 | Compatible locked patch |
| Application HTTP cache semantics | 4.2.0 | 4.3.0 | Replaces the affected application dependency; npm's separate bundled copy remains |
| Sharp | 0.34.5 | 0.35.5 | Scoped Astro override replaces vulnerable native decoders |
| Vite's esbuild | 0.25.12 | 0.27.7 | Scoped override deduplicates onto Astro's existing newer version; replaces Go 1.23.12 with 1.25.7, but does not fix all Go advisories |
| Dependency installation | npm ci | npm ci --ignore-scripts | Native packages work without package lifecycle execution; reduces build supply-chain exposure |

Leaflet 1.9.4 and TypeScript 5.9.3 are unchanged. Exact root versions, override
versions and registry integrity hashes are in `package.json` / `package-lock.json`.
Removed `.npmrc`'s October 4 cutoff because it prevented security patches; `npm ci`
continues to use the reviewed lockfile. This does not promise byte-identical OCI
metadata, and future lockfile updates still require review. No forced audit fix.

The Sharp and esbuild overrides exceed their parents' declared minor ranges.
They are deliberate compatibility exceptions, not an assertion of upstream Astro
5 support. The native image service, clean static builds and browser/container
regression checks passed. Revisit or remove overrides when a supported parent
release provides the same fixes. A major Astro migration remains separate work.

Final multi-platform index pins, verified to contain Linux amd64:

```text
node:24.22.0-trixie-slim@sha256:7f486cabe892bff8fef04c0f7da8dba84a560be3e4e2740b7a86afc57ebec315
nginxinc/nginx-unprivileged:1.30.6-alpine3.24-slim@sha256:5d8bb9437d74a600ec5dbf90c035451c724dc33eac8d3a71078f6f8612c345f6
```

Provenance checks used the official [Node build source](https://github.com/nodejs/docker-node/tree/f27125230b3c367dcf63043ea3fe286fb3d0914c/24/trixie-slim),
[Node support schedule](https://github.com/nodejs/docker-node/blob/main/versions.json),
the Nginx maintainer's [unprivileged image source](https://github.com/nginx/docker-nginx-unprivileged/tree/main/stable/alpine-slim),
registry manifests, and npm registry integrity hashes. Node 24 remains supported
through April 2028. Nginx's unprivileged image is published by its maintainer;
it is distinct from Docker Hub's `library/nginx`. Registry/source inspection is
not an independent cryptographic verification of every upstream build step.
The exact zlib revision fails closed if unavailable; do not loosen it silently.

## Comparable scans, including a detector coverage gap

Trivy 0.76.0, image digest
`sha256:2416d1f74045b57274df1a340eee6b510cacd73c66a6ccb8da092b117eb7d222`.
Both rounds used the same DB, updated `2026-10-20T01:16:59Z`. Scans ran with
network disabled, telemetry disabled and DB updates disabled. No image, source,
SBOM, secret or report was uploaded. Public metadata/package/image downloads were
separate from scanning. Raw evidence remains ignored under
`.cache/security-review/` (before) and `.cache/security-remediation/` (after).

| Scope | Matches before → after | Critical before → after | High before → after | Unique critical/high IDs before → after |
| --- | --- | --- | --- | --- |
| Final runtime | 228 → 0 | 3 → 0 | 66 → 0 | 51 → 0 |
| Builder, native image scan | 367 → 185 | 9 → 1 | 109 → 49 | 72 → 15 |
| Supplemental builder Go inventory | Included in old image scan → 42 | 0 after | 22 after | 22 after |
| Builder, native + supplemental | 367 → 227 | 9 → 1 | 109 → 71 | 72 → 37 |
| npm lockfile | 15 → 11 | 1 → 1 | 6 → 2 | 7 → 3 |

The scopes overlap: do not sum their advisory counts. Deduplicating all scopes by
identifier gives **115 before, 37 after**. Of the original 115, 79 are no longer
reported after version changes or component removal, while 36 remain; the updated
npm bundle introduces one additional high match, `CVE-2026-19534`. This is not a
claim that 79 exploitable defects were fixed. Correlated Astro/Sharp advisories
are distinct upstream advisories but share the same decoder cause.

**Coverage limitation:** the native image scan stopped detecting the newer
esbuild executable's Go metadata. Independent inspection of the actual exported
Linux binary found Go **1.25.7**; its SHA-256 matched the integrity-verified npm
artifact: `c638273fcf95573ca74af586677800b4dd874c55f8f945adb54316d6902ba14b`.
A clearly labeled, manually supplied CycloneDX component inventory for that
version was scanned against the same DB: 22 high, 18 medium and 2 low matches.
These are version-level matches, not symbol/call-path proof. They remain open in
the matrix. The latest public esbuild 0.28.2 was also inspected: it embeds Go
1.26.5, still below some fixes; a broader override would not close them all.
Building a custom compiler binary would add substantial maintenance and is not
recommended merely to obtain a clean scan for private staging.

No ignore file, scanner exclusion or artificial patched-version inventory was
used. Removal of unused runtime modules is a real reduction in installed attack
surface, recorded separately from patching a package.

## Critical/high findings still open

The following table covers all 15 native-image/lockfile identifiers. The additional
22 Go identifiers each have their own row and trigger in the CSV.

| Advisory | Remaining component / scanner severity | Applicability, correction and recommendation |
| --- | --- | --- |
| GHSA-26w7-cxv4-gfx2 | Astro 5.18.2 / critical | Astro's version range remains affected; upstream fixed release is 7.2.8. Its vulnerable AVIF decoder is replaced by Sharp 0.35.5 / libheif 1.23.5. No untrusted images or image endpoint. Recommend scoped exception, not “Astro fixed.” |
| CVE-2026-50146 | Astro 5.18.2 / high | Requires untrusted named slots on hydrated components during SSR. Static build, no such directives. Maintainer lists affected 6.3.1, whereas CNA/scanner use <6.3.3: retain this range discrepancy. Fix 6.3.3; no demonstrated TinGO path. Recommend architecture-scoped exception pending reconciliation. |
| CVE-2026-54299 | Astro 5.18.2 / high | Requires SSR error-page fetching from an incoming Host header. Nginx serves static files; no Node request handler. Upstream fix 6.4.6. Recommend architecture-scoped exception. |
| CVE-2026-102276 | npm brace-expansion 5.0.9 / high | Crafted comma patterns cause stack exhaustion. Fix 5.0.10; project override cannot patch the independent global npm bundle. Trusted build inputs only; recommend temporary build exception with resource/time limits. |
| CVE-2026-102278 | npm brace-expansion 5.0.9 / high | Deep brace patterns cause stack exhaustion. Fix 5.0.11. Same restricted-build recommendation; not marked corrected. |
| CVE-2026-19534 | npm Undici 6.28.0 / high | Requires a WebSocket handshake with a hostile server; npm ci uses registry HTTP fetches, not WebSockets. Fix 6.28.1. New match introduced with updated tooling, retained explicitly. |
| CVE-2026-93748 | npm http-cache-semantics 4.2.0 / high | Requires a shared cache carrying another user's credentials and malicious max-stale requests. Build uses anonymous public registry downloads; no such shared application cache. Application copy fixed at 4.3.0. npm copy remains open. |
| CVE-2025-69720 | ncurses 6.5+20250216 / high | infocmp exists, but is never run with untrusted terminal descriptions. Upstream boundary 6.5-20251213; no Debian fixed revision in this DB. Recommend recipe-scoped exception. |
| CVE-2026-16742 | systemd libraries 257.13 / high | The vulnerable systemd-homed service is absent. Source-package match does not create that service. No local homed-managed accounts in builder. Not applicable to current image operation. |
| CVE-2026-54369 | libacl 2.3.2 / high | Requires privileged ACL manipulation of attacker-mutable paths. No such operation or host mounts in recipe. Upstream fix 2.4.0; no Debian fix reported. Recommend scoped exception. |
| CVE-2026-76642 | util-linux 2.41.5 / high | Requires failed privileged mount helper plus owner/idmap hooks. No mount operations in build. Upstream fixes 2.41.6 / 2.42.3; no Debian revision reported. Recommend scoped exception. |
| CVE-2026-78408 | util-linux 2.41.5 / high | Requires a privileged nsenter --join-cgroup invocation against a hostile target. Not invoked. Distribution patch details are in CNA references; no interchangeable Debian fixed version established. Recommend scoped exception. |
| CVE-2026-78409 | util-linux 2.41.5 / high | Requires authorized X-mount.subdir and Linux >=6.15 plus hostile symlinks. Recipe never mounts; not dependent on assuming the Docker host kernel version. Recommend scoped exception. |
| CVE-2026-78410 | util-linux 2.41.5 / high | Requires restricted SUID bind mounts, mutable source paths and ownership hooks. Not invoked. No Debian fixed revision established; recommend scoped exception. |
| CVE-2026-9538 | perl-base 5.40.1 / high | Vulnerable component is Archive::Tar <3.10, absent at the tested Perl module paths; recipe runs no Perl. Source-package match retained, not patched. Recommend exception for present image/recipe. |

The 22 Go matches require the described HTTP/TLS, certificate, mail, XML,
template, URL or filesystem APIs. No Go server is launched. Linux makes the
Windows-specific resolver trigger inapplicable. URL/path API reachability for
`CVE-2026-25679`, `CVE-2026-39822` and `CVE-2026-56860` is conservatively **possible,
build-only**, not proven absent; trusted source is a control, not a patch. Fixed
Go versions vary per row, with the latest listed fixes at 1.26.9 / 1.27.2.
Recommend temporary acceptance only for reviewed static builds, with no untrusted
PR builds, user-supplied assets, arbitrary plugins, package scripts, host secrets,
Docker socket or privileged host mounts. Runtime CPU/RAM limits do not constrain
the builder: check host headroom, serialize builds and apply available build
time/resource controls before authorizing a homelab build. Where build controls
cannot be established, keep the build off the homelab or retain NO-GO.

The official npm 12.2.0 tarball was integrity-checked: it still bundles the same
three affected versions as Node's npm 11.19.1. An npm major upgrade therefore
does not solve these findings. No unsupported edits to npm's vendored internals
were made. Recheck upstream within **7 days (2026-10-27)** and before deployment;
exceptions expire then or immediately upon a change to inputs, SSR, image
processing, build commands or network exposure. Owner acceptance is pending.

## Evidence quality and severity differences

- [Nginx's security table](https://nginx.org/en/security_advisories.html) rates
  CVE-2026-42945 medium, while the old scanner reports critical. The trigger's
  rewrite/capture configuration was absent, and the final server is patched.
  CVE-2026-42533 is rated major by Nginx; its regex-map case was treated as
  potentially relevant until the version update, rather than dismissed.
- [OpenSSL's advisories](https://openssl-library.org/news/vulnerabilities/) describe
  CVE-2026-31789 as low: the trigger needs 32-bit printing of an enormous
  certificate. Old scanner critical does not override that applicability fact.
  Final amd64 runtime uses OpenSSL 3.5.9 and no TLS listener.
- CVE-2026-49975's [CNA record](https://www.cve.org/CVERecord?id=CVE-2026-49975)
  describes Apache HTTP Server, despite the old nginx attribution. Treat this as
  a pending scanner-data discrepancy, not a confirmed nginx exploit or a claimed
  nginx patch. TinGO's runtime contains no Apache server.
- CVE-2026-50146's [maintainer advisory](https://github.com/withastro/astro/security/advisories/GHSA-8hv8-536x-4wqp)
  lists 6.3.1 as affected, unlike the broader CNA/scanner range. This additional
  discrepancy is retained; no SSR/hydrated-slot path exists regardless of range.
- [Astro's AVIF advisory](https://github.com/withastro/astro/security/advisories/GHSA-26w7-cxv4-gfx2)
  identifies untrusted image processing as the prerequisite. Sharp's
  [security advisories](https://github.com/lovell/sharp/security/advisories) and
  [0.35.5 release](https://github.com/lovell/sharp/releases/tag/v0.35.5) support the
  native decoder replacement. Tested libraries: vips 8.18.7, heif 1.23.5,
  rsvg 2.63.2. This is a compensating dependency correction, not an Astro range fix.
- The CSV keeps the original scanner vendor map and CNA/maintainer rating
  separately. A third-party CNA rating is not called a vendor rating; where no
  independent vendor rating or Debian patch is established, it says so.

Five medium and two low Astro advisories remain in the lockfile, plus one low
esbuild Windows development-server advisory. The searched source contains no
define:vars, transition directives, server islands, hydrated framework islands or
astro:assets use. No esbuild --serve endpoint is launched. These constraints limit
current exposure but do not close package advisories or authorize a public dev server.

## Regression and sensitive-content results

| Check | Observed result |
| --- | --- |
| Clean npm ci --ignore-scripts | Passed locally and in Linux builder; no forced fix |
| npm run check | Passed |
| npm test | 57/57 passed, after each dependency group |
| npm run test:image-service | Passed on Windows and offline Linux builder: Astro 5 + Sharp JPEG/WebP/AVIF transforms |
| npm run test:release | 2/2 passed: origin validation, fresh release output, approved media, all bilingual routes/canonicals |
| npm run test:public-content | Passed isolated escaping, fallback and draft/private-content exclusion |
| npm run test:dev-build | Passed concurrent dev/build cache isolation |
| TINGO_BROWSER_TESTS=1 + container.test.mjs | 5/5 Node results passed; read-only UID 101, health, nginx -t, cache, gzip, MIME, HEAD, POST 405 and genuine 404 |
| Browser | Ten direct no-JS detail routes; CSP discovery/modal and catalog 503/retry passed; zero external requests or page errors |
| Restricted photographs | Four URLs return 404; only approved cave photo in final public media; exact original hashes absent in all 11 exported layer archives / 515 regular entries |
| Secrets | Trivy final filesystem/config: 0 findings; selected credential-format checks across 177 source files and exported blobs/layers: 0 matches; no values printed |
| git diff --check | Passed |

Tests were repeated after the base update, npm update and final builder/esbuild/
zlib hardening. Local network/permission warnings and one corrected inspection
command syntax error were not test failures; the corrected inspection completed.
Secret checks are evidence of no detected secrets, not a proof that every possible
secret format is absent. No load/stress/public-endpoint tests were performed.

Nginx configuration and runbook still agree: 8080 HTTP behind existing proxy, UID
101, /tmp scratch space, no privileged capabilities, real 404/405 responses,
same-origin CSP, immutable hashed assets, no-store errors/health, and noindex for
staging. PUBLIC_SITE_URL is a required HTTPS build origin, never a runtime repair.
Health checks remain 15s / 3s timeout / 10s start / 3 retries. No host port is to be
published for Dokploy. Staging access restrictions are still unverified externally.

## Artifact and audit trail

```text
Final tested local tag: tingo-local-test:1792478546989
Docker image index: sha256:6c0e953e7dafe91ce353d350470ec691fa44fdad86d1b9a25797bfe31ad905d1
Exported amd64 config: sha256:78db3659bc4296e28220b31bde9e4579e2936a3e0c77c98a7535b50bef6ebf3b
Builder tag: tingo-build-review:security-remediation
```

The OCI index and amd64 config are different identifiers of the same exported
artifact. Test origin is `https://tingo.example`, revision `local-working-tree`;
this is not the future release image. A real private origin and approved commit
require a new build and post-build checks before delivery.

| Final report under .cache/security-remediation | SHA-256 |
| --- | --- |
| runtime-report.json | 508bd845e27547ec84a830149a624e4e5f0f9f99d9f52960f035232cc6a55548 |
| builder-report.json | 669d169d09fbd31a93085b91d66311191d360d5f14a757b5ff9e1d59b67b6744 |
| dependencies-report.json | d97690ad557bb69257d6b4c8b665309c221dfc830def162e77a400472fe69514 |
| builder-go-report.json | fba4d9473b9a491e5e29f4abbcb73ff606a88e58d97765d7f104d08eb06a6092 |

Reproduce scans using the pinned Trivy image and saved DB: export the local
runtime and `--target build` images with `docker image save`; copy only manifest/
lockfile into the dependency scan directory. Mount evidence as `/scan` and the DB
cache as `/cache`, with `--network none` and no Docker socket. Commands inside the
scanner container:

```text
image --disable-telemetry --skip-version-check --skip-db-update --offline-scan --cache-dir /cache --scanners vuln,secret --image-config-scanners secret --list-all-pkgs --input /scan/runtime-image.tar --format json --output /scan/runtime-report.json --no-progress
image --disable-telemetry --skip-version-check --skip-db-update --offline-scan --cache-dir /cache --scanners vuln --list-all-pkgs --input /scan/builder-image.tar --format json --output /scan/builder-report.json --no-progress
fs --disable-telemetry --skip-version-check --skip-db-update --offline-scan --cache-dir /cache --scanners vuln --list-all-pkgs --format json --output /scan/dependencies-report.json /scan/dependencies
sbom --disable-telemetry --skip-version-check --skip-db-update --offline-scan --cache-dir /cache --scanners vuln --format json --output /scan/builder-go-report.json /scan/builder-go.cdx.json
```

For the supplemental inventory, independently recheck the exported binary/hash
and use CycloneDX 1.6 with library `stdlib`, version `1.25.7`, purl
`pkg:golang/stdlib@1.25.7`; do not manufacture a newer version to suppress matches.
The CSV deduplicates critical/high identifiers across the unchanged baseline and
all four final reports. Original source records for all 116 identifiers are
cached locally, with primary-source URLs in each matrix row.

## Remaining release gates and rollback

- Owner must review the diff and approve commit/push separately. Original
  restricted photos remain in Git/history; recipient access and source rights
  still require review before push, regardless of their exclusion from images.
- Recommend acceptance of the documented build-only exceptions only for private
  staging and only with the stated controls/expiry. Otherwise deployment remains
  blocked; no silent risk acceptance or automatic release exception is recorded.
- Private route, HTTPS/GPS, access from an unauthorized network, host headroom,
  restart recovery and an actual Dokploy rollback remain untested. Production
  basemap stays disabled. Public release is not approved.
- No known-good deployed artifact exists yet. Do not roll back to the old
  vulnerable bases as a remedy. If this candidate fails, stop delivery, retain
  evidence and prepare a reviewed corrected candidate. Future private releases
  must retain the previous approved digest/config and verify rollback in Dokploy.

Await owner authorization; do not commit, push or touch external infrastructure.
