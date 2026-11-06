# Pre-delivery review — 2026-10-20

Historical baseline. The subsequent authorized
[security remediation](../../05-delivery/deployment/security-remediation.md) supersedes this review's versions,
scan counts and release recommendation; retain this file as before-state evidence.

Decision at the baseline: functional verification passed; security/remediation gate remains open.
No staging in Git's index, commit, push, merge or infrastructure changes performed.
Do not approve the current candidate for deployment on functional checks alone.

## Scope and evidence

Branch `chore/dokploy-preparation`; HEAD `d94a0c9`, with uncommitted preparation.
Reviewed all six tracked-file diffs and eleven originally untracked preparation
files, then updated this review and runbook documentation only. Production code,
dependency versions, lockfile and image pins were not changed by this review.

Re-executed TypeScript, 57 unit tests, two release tests, isolated public-content
and dev/build-cache tests. All passed. The Linux container test again passed its
five Node results and browser checks: ten no-JS routes, CSP discovery/modal and
catalog 503/retry, with zero external browser requests/page errors. The test
container was removed. All Docker work used the local named-pipe context.

Reviewed runtime identity:

```text
Local tag: tingo-local-test:1792476583532
Docker image index: sha256:7dccc950f494af8bb3014414645e530f2a161c9444b9dafa227416e071a52c8c
Exported amd64 config: sha256:3d6bf5c7704f1d1b09762186b5ea24a817fa02dce3d440d44ce2d8a52039dd27
```

Trivy identifies the platform config; Docker's containerd image store reports the
index. The export manifest ties both identities to the same tag. This test image
uses `https://tingo.example` and `local-working-tree`, not a real release origin/SHA.

## Secret and media checks

- Selected credential-pattern scan of 173 tracked/untracked source files: no
  matches. Secret values were never printed. This is not exhaustive assurance.
- Export inspected without extracting files to the host: 11 layer archives,
  1,037 regular-file entries. No exact SHA-256 matches to any of the four restricted
  originals, and no selected credential-pattern matches in blobs/layer files.
- Trivy runtime filesystem and image-config secret scans: zero findings.
- HTTP and directory checks confirm the final media directory contains only the
  approved cave image; four restricted URLs return 404.
- Original restricted photos remain tracked and in reachable history. They are
  not proposed as new commit content, but pushing a branch is still source/history
  distribution. Repository visibility/recipient rights must be confirmed before
  push. No Git history rewrite or media deletion was performed.

## Vulnerability scan

Tool: `aquasec/trivy:0.76.0`, pulled image digest
`sha256:2416d1f74045b57274df1a340eee6b510cacd73c66a6ccb8da092b117eb7d222`.
DB updated `2026-10-20T01:16:59Z`, downloaded `2026-10-20T06:14:55Z`.
Only the DB cache was mounted during the public DB download. Scans then used
`--network none --disable-telemetry --skip-version-check --skip-db-update
--offline-scan`. No code, image, credentials, SBOM or scan result was uploaded.

| Scope | Package/advisory matches | Unique IDs | Critical / high / medium / low / unknown |
| --- | --- | --- | --- |
| Runtime, Alpine 3.23.3 / nginx 1.28.2 | 228 | 151 | 3 / 66 / 106 / 51 / 2 |
| npm lockfile | 15 | 15 | 1 / 6 / 5 / 3 / 0 |
| Builder: Debian, installed Node/npm packages and esbuild Go binary | 367 | 237 | 9 / 109 / 153 / 91 / 5 |

Counts are raw tool findings, not confirmed exploitable defects. Builder and lock
reports overlap and must not be summed. Multiple packages can share an advisory.
The builder scan includes 265 OS-package matches, 43 Node-package matches and 59
esbuild/Go-runtime matches. Secret scanning was enabled for runtime only; source
patterns were checked separately. No claim that builder secrets were Trivy-scanned.

Raw reports and archives remain ignored under `.cache/security-review/`; none enter
the proposed commit or Docker context. Report SHA-256:

| Report | SHA-256 |
| --- | --- |
| Runtime | `524b268914458b2940a4c4a5583849a2b7269a94e558142a01ae84137726ce0d` |
| Dependencies | `5b1520bd8d79ed1574b74a8ba714663c7b376b436243d612ea1ba861337d069b` |
| Builder | `46dcb6aad088e1dc421270a18155fe3047d777cf82df10db8d8d9e5ac7631675` |

## Applicability and prioritized findings

**High — aging pinned bases and unresolved security triage.** Runtime contains
nginx 1.28.2-r1 and OpenSSL 3.5.5-r0; many scanner entries provide fixes. Pinning
preserves this vulnerable-package snapshot. Recommend replacing both base digests
with maintained, reviewed images, rebuilding and repeating scans/tests. Do not run
an unpinned package upgrade or auto-fix as part of an audit. Acceptance: applicable
critical/high findings closed, or individually justified exceptions accepted by
the owner with scope, expiry and compensating controls. Until then deployment is
not approved. This does not assert that 69 runtime critical/high matches are
reachable through TinGO.

Important triage examples:

- `CVE-2026-42945` is reported critical against nginx. The described trigger needs
  rewrite/capture/replacement conditions absent from our config (no `rewrite`
  directive or `$1` substitutions). No exploit path established here.
- `CVE-2026-42533` involves regex map/capture evaluation. TinGO does use regex maps,
  but header values do not interpolate numbered captures before the map output.
  Do not equate a regex map alone with demonstrated exploitability. Prefer a fixed
  base rather than relying indefinitely on configuration-specific non-reachability.
- `CVE-2026-31789` appears critical twice for libssl/libcrypto. The OpenSSL vendor
  rates it low and limits it to 32-bit large-certificate conversion. Our target is
  amd64, and Nginx does not terminate TLS. This is not a confirmed critical TinGO
  vulnerability. Preserve the discrepancy in triage.
- DAV, MP4, mail, HTTP/3, SSI, slice, SCGI/uWSGI and gRPC/proxy findings generally
  need features not enabled in this static server. Inspect actual configuration,
  not only compiled module presence.
- `CVE-2026-49975` is associated with nginx by this DB result, but its description
  names Apache HTTP Server. Treat this association as unverified scanner data,
  not a confirmed nginx vulnerability; check the upstream record before accepting
  or suppressing it.

Primary references: [nginx advisories](https://nginx.org/en/security_advisories.html),
[F5-assigned map advisory record](https://nvd.nist.gov/vuln/detail/CVE-2026-42533),
[OpenSSL vendor advisories](https://openssl-library.org/news/vulnerabilities/index.html).

**High — build dependency assessment/update plan required.** Astro 5.16.6 and Sharp
0.34.5 match several advisory ranges. AVIF optimization, SVG decoding and libvips
processing concerns require untrusted inputs; current pages use ordinary `<img>`
and the build copies an approved JPEG, without an image-processing endpoint.
Node/Astro/Sharp are absent from the runtime image. No current AVIF/SVG-processing
exploit path was established, but dependency updates and build isolation still
need review. The scanner's proposed fixed versions are leads, not approved upgrade
targets or compatibility guarantees.

The source has no `define:vars`, `transition:*`, server islands, untrusted spread
attributes, or `astro/assets` usage in Astro templates. Existing escaping/private
data tests pass. The slot-name CVE is flagged by the scanner, while the maintainer
advisory lists 6.3.1; TinGO uses 5.16.6 without hydrated framework components. Record
this discrepancy instead of treating it as confirmed. `http-cache-semantics`
4.2.0 has a high finding with no fixed version in the DB; assess reachability and
dependency replacement/exception separately.

References: [Astro AVIF advisory](https://github.com/withastro/astro/security/advisories/GHSA-26w7-cxv4-gfx2),
[slot advisory](https://github.com/withastro/astro/security/advisories/GHSA-8hv8-536x-4wqp),
[Sharp libheif advisory](https://github.com/lovell/sharp/security/advisories/GHSA-rgj7-g3m4-5g8c).

**Deployment blockers outside local code:** private hostname/access chain and real
TLS/permissions must be approved and verified; `noindex` is not access restriction.
The test-origin image must not be deployed as a hostname-specific release. Tiles
are disabled, which is acceptable for scoped private server testing only. Original
photo rights still block unrestricted source/media publication.

## Configuration consistency

Dockerfile, Nginx and runbook agree on final stage `runtime`, UID 101, port 8080,
SIGQUIT, `wget` health endpoint and timeout/retry settings. `PUBLIC_SITE_URL` is
validated in the build stage and reflected in HTML, not a runtime repair knob.
No Node development server, database or application volume. Read-only/tmpfs and
resource restrictions were tested locally but are not silently assumed on Swarm.

Runbook now explicitly names project TinGO / environment staging, keeps the branch
`chore/dokploy-preparation`, disables Autodeploy, and uses v0.30.8 raw resource units:
memory `268435456`, CPU `250000000`. Source was checked without accessing the panel.

## Git delivery proposal (not staged)

Proposed message, after remediation/review approval:

```text
build(dokploy): prepare private static container deployment
```

Candidate files:

```text
.dockerignore
Dockerfile
README.md
astro.config.mjs
package.json
infra/nginx/nginx.conf
scripts/public-assets.mjs
scripts/validate-build-origin.mjs
src/config/public-media.json
src/components/PlaceDetails.astro
tests/container.test.mjs
tests/container-browser.py
tests/release-build.test.mjs
docs/05-delivery/deployment/dokploy.md
docs/05-delivery/deployment/verification.md
docs/archive/deployment/pre-delivery-review.md
docs/project-progress.md
docs/session-handoff.md
```

No photos, lockfile changes, caches, archives, scanner reports, credentials or
workflows are proposed. Since the review is not fully satisfactory, the Git index
remains untouched. Next permission: scoped remediation of base images/dependencies
or explicit review of documented risk exceptions; then revalidation and separate
approval of the exact commit and push. Infrastructure deployment remains separate.
