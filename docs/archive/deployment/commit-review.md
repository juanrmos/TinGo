# Final commit review — 2026-10-20

Status: **GO for owner review of a local commit; commit and push are not authorized.**
The owner authorized this final review only. Advancing the review does not accept
deployment exceptions or authorize a private deployment. No staging, commit, push,
branch switch, merge, homelab or external service change was performed.

Branch `chore/dokploy-preparation`; HEAD
`d94a0c9ec4bb6ce1fb3b451f7fa53ddbedcd0009`. Git index is empty. Local `develop`
remains at that SHA; local `main` remains at
`a6a749c7eefc90fa80fd2a9b19af04cee0c9e134`.

## Proposed commit manifest

Exactly **24 files**: eight modifications and sixteen additions. This list is the
allowlist for later staging; do not use `git add .` or `git add -A`.

```text
M .npmrc
M README.md
M astro.config.mjs
M docs/project-progress.md
M docs/session-handoff.md
M package-lock.json
M package.json
M src/components/PlaceDetails.astro
A .dockerignore
A Dockerfile
A docs/archive/deployment/commit-review.md
A docs/05-delivery/deployment/dokploy.md
A docs/archive/deployment/pre-delivery-review.md
A docs/05-delivery/deployment/security-findings.csv
A docs/05-delivery/deployment/security-remediation.md
A docs/05-delivery/deployment/verification.md
A infra/nginx/nginx.conf
A scripts/public-assets.mjs
A scripts/validate-build-origin.mjs
A src/config/public-media.json
A tests/container-browser.py
A tests/container.test.mjs
A tests/image-service.test.mjs
A tests/release-build.test.mjs
```

All changes implement or document the container delivery, media-release safeguard,
security remediation or their tests. No photo/image binaries, `.env`, credentials,
cache/build output, scanner executables, raw reports, exported images, SBOMs,
workflows or unrelated source files enter the manifest. `security-findings.csv`
is the curated per-advisory decision matrix; raw JSON reports remain ignored.
The first pre-delivery/verification reports remain historical evidence and link
to the superseding remediation report. One stale runbook sentence claiming that
dependencies were unchanged was corrected in this review; production code is unchanged.

Original `gloriapata.jpg`, `honolulu.jpg`, `shushupe.jpg` and `villa-rosa.webp`
remain tracked in existing Git history, with no working-tree changes. They are
not new commit content and are excluded from the image. A push can still transfer
reachable historical media: recipient access and rights must be resolved before
source delivery. This review does not grant publication rights.

## Proposed temporary exceptions — acceptance pending

Proposed expiry: **2026-10-27**, with review before deployment or immediately if
build inputs, architecture or exposure change. The full
[116-row matrix](../../05-delivery/deployment/security-findings.csv) supplies every identifier, version,
fix boundary, severity/source difference and applicability assessment. There are
**37 distinct remaining critical/high version-level matches**, not 37 demonstrated
TinGO exploit paths. No findings are hidden or silently accepted.

| Group | Remaining IDs | Risk and compensating controls |
| --- | --- | --- |
| Astro | 3 | AVIF decoder code-execution advisory remains in Astro's range; Sharp/native decoder is patched. Other high matches concern SSR/hydrated slots and Host-based error fetches. Keep static output, no SSR adapter, no image endpoint, approved JPEG only and tested Sharp override. Track the slot advisory's maintainer/CNA range discrepancy. |
| npm bundle | 4 | Two brace-expansion DoS advisories, Undici WebSocket crash and shared authenticated-cache disclosure. No WebSocket/shared user-cache path in the current build; hostile glob reachability is not fully proven absent. Use reviewed source/lockfile, anonymous public registry, disabled lifecycle scripts, no untrusted PR builds, no host secrets/socket/mounts, bounded build time/resources and serialized builds. |
| Builder OS | 8 | Privileged mount/ACL/nsenter paths, systemd-homed, infocmp and Perl Archive::Tar. Relevant tools are not invoked by the recipe; homed and tested Archive::Tar paths are absent. Keep the builder isolated, no privileged mode or host mounts, no extra commands; recheck upstream distribution patches. Source-package matches are retained. |
| Embedded Go | 22 | esbuild embeds Go 1.25.7 despite a native scanner detection gap. Supplemental version scan keeps these high findings open. No Go HTTP/TLS/mail/XML/template service is launched; URL/filesystem call reachability for three advisories remains possible. Accept only reviewed build inputs, no esbuild serve endpoint, isolated/limited builds and expiry-driven re-evaluation. |

Sharp/esbuild overrides are compatibility exceptions exceeding the parent minor
ranges; tested compatibility does not establish upstream maintenance support.
Runtime CPU/RAM limits do not cap build processes. Homelab build controls and
headroom still require verification before a build there. If these controls or
owner risk acceptance cannot be established, retain **NO-GO for deployment**.
Medium/low matches remain documented in the remediation report; these temporary
exceptions do not approve a public development server or public release.

## Re-executed checks

- `npm run check`: passed.
- `npm test`: 57/57 passed.
- `npm run test:image-service`: passed.
- `npm run test:release`: 2/2 passed, including two static builds, origin validation,
  bilingual routes, canonicals, photo exclusion and stale-output removal.
- `npm run test:public-content` and `npm run test:dev-build`: each passed.
- `TINGO_BROWSER_TESTS=1` with `node --test tests/container.test.mjs`: 5/5 Node
  results passed; ten no-JS routes, CSP/modal and catalog 503/retry passed, with
  zero external browser requests or page errors. Ephemeral container removed.
- `git diff --check`: passed; added files also checked separately for whitespace.
- Selected credential-format scan: no detected source/blob/layer matches; no
  values printed. Restricted photo hashes absent from all eleven scanned runtime
  layers (515 regular-file entries). This is bounded evidence, not a guarantee
  against every possible credential format.
- Lockfile source URLs: registry.npmjs.org only, no embedded credentials/query
  parameters. Current manifests/lockfile equal those used in the security scan.
- Four raw report SHA-256 values still match the remediation report; matrix has
  116 unique rows and 37 open identifiers. Scanner DB remains the October 20
  snapshot; no fresh vulnerability feed download or new scan is claimed here.

Today's repeated test produced local tag `tingo-local-test:1792480358534`, Docker
index `sha256:d14ff9d028e949ae4e609782a39d951b64ef01cb9378c906e3b6a18a2912366d`.
Its eleven ordered filesystem-layer digests exactly match the previously scanned
candidate `tingo-local-test:1792478546989`. OCI index identities differ; do not
confuse them with changed filesystem content. Existing runtime scan/layer evidence
therefore still covers this filesystem. Test origin/revision remain reserved
local values; the future approved origin/SHA require a new release build.

Git emits a permission warning for an unrelated user-level ignore file. No Git
configuration was changed. Repository-local ignore checks and the explicit
manifest prevent relying on that inaccessible global file for staging safety.

## Dockerfile / Dokploy runbook agreement

Confirmed: digest-pinned Node 24.22.0 / Trixie and Nginx 1.30.6 / Alpine slim;
exact zlib patch; npm ci with scripts disabled; required HTTPS `PUBLIC_SITE_URL`
build argument; public `SOURCE_REVISION` label; static dist-only runtime; UID/GID
101; HTTP 8080; SIGQUIT; health wget at `/health` with 15s interval, 3s timeout,
10s start and three retries; no Node production server; genuine 404/405; same-origin
CSP and staging noindex. Read-only/tmpfs, dropped capabilities, 256 MiB / 0.25 CPU
and bounded logs are tested local runtime settings, to be translated and verified
in Dokploy later. TLS and access control belong to the approved ingress.

The runbook targets Dokploy 0.30.8 source and explicitly records that the installed
panel/route was not accessed. No new external feature/version validation or claim
of verified private routing is made in this review.

## Conventional Commit and later push procedure

Suggested message:

```text
build(deploy): prepare hardened static container for Dokploy

Pin reviewed Node and unprivileged Nginx bases and security dependencies.
Exclude restricted media and verify static routes, CSP and recovery.
Document residual build exceptions and the gated private deployment runbook.
```

After explicit commit approval:

1. Recheck current branch, HEAD and status. Stop if they differ from this review.
2. Stage only the exact 24 manifest paths with `git add -- <explicit paths>`.
3. Run `git diff --cached --check`; compare `git diff --cached --name-status` to
   this manifest; inspect staged content and repeat the secret check if changed.
4. Commit with the approved message; record `git rev-parse HEAD` and the file list
   from `git show --stat`. Do not switch branches or merge.

Push remains a separate authorization. Confirm source/media recipient rights and
that GitHub/Dokploy/external push triggers cannot deploy automatically before
approving it. There are no local workflows or executable pre-push hook; that does
not establish the state of remote hooks or Dokploy Autodeploy. The latter remains
unverified and must be confirmed off without this review changing infrastructure.

The configured push remote is GitHub `paultarazona/TinGO`, with no embedded URL
credentials. There is no local remote-tracking ref for this preparation branch;
actual server state, repository visibility and write permission are unverified.
Do not infer that the server branch is absent.

After explicit push approval, check the remote head read-only:

```text
git ls-remote --heads origin refs/heads/chore/dokploy-preparation
```

If an unexpected remote tip exists, stop for divergence review. Otherwise use an
ordinary, non-forced push with an explicit destination:

```text
git push --set-upstream origin chore/dokploy-preparation:refs/heads/chore/dokploy-preparation
git ls-remote --heads origin refs/heads/chore/dokploy-preparation
```

Verify the remote SHA equals the approved commit; no force, main/develop push,
merge, tag or workflow dispatch. Use the existing credential manager/official
authentication flow; never paste tokens into chat or commit them. Rejection is a
stop condition, not permission to force. No remote command above was executed.

Before private deployment: owner security-exception acceptance; correct origin
and SHA rebuild; source rights; verified Autodeploy-off/private route/HTTPS/access
denial; resource/build limits; backups, recovery and rollback checks. Public map
tiles remain disabled. Commit/push approval does not authorize those actions.
