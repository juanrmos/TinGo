# TinGO: private Dokploy deployment preparation

Status: local preparation only, 2026-10-20. No commit, push, homelab deployment,
DNS change, or Cloudflare publication is authorized or performed by this change.

Local security remediation and functional checks are complete. See the current
[security decision and remaining exceptions](security-remediation.md) and the
historical [baseline review](../../archive/deployment/pre-delivery-review.md). Commit review is recommended;
deployment remains blocked pending owner acceptance of scoped build risks and
private-ingress verification. The procedure is not deployment authorization.

## Architecture and scope

The historical procedure below targets the static image. The separate
[connected Node image](connected-container.md) is now locally validated with
PostgreSQL, native image decoding and authenticated TLS/Chromium. Its environment,
storage and checked proxy contract require their own deployed review; selecting
that Dockerfile does not make this older static deployment procedure sufficient.

Pinned Node build -> static Astro output -> pinned unprivileged Nginx -> existing
Dokploy Application / Traefik. Nginx listens on 8080; it does not terminate TLS or
redirect HTTP to HTTPS. Reuse the existing private ingress and certificate setup.
Do not install another proxy, tunnel, database, or runner.

Owner-reported host: Ubuntu 24.04 LTS, Docker 29.8.0, Swarm active, Dokploy 0.30.8,
Traefik 3.6.7, x86_64 / 4 cores, approximately 6 GiB available RAM and 808 GB free.
Tailscale, Cloudflare Tunnel, UFW and AppArmor exist. The exact TinGO ingress,
trusted proxy boundaries and certificate route are still unverified. Host capacity
suggests a serialized small build is feasible, but concurrent workload headroom
must be checked immediately before any future deployment.

## Release controls

- Preparation branch: `chore/dokploy-preparation`, based on `d94a0c9`.
- Changes are uncommitted until separately authorized. A local test image contains
  the working tree, not a new approved Git release. Do not deploy the baseline SHA
  as though it contained this Dockerfile.
- Before publishing source or images, review the exact diff, commit and artifact.
  No automated deployment workflow is introduced.
- Node and Nginx multi-platform index digests are pinned in Dockerfile; dependency
  installation uses `npm ci --ignore-scripts` with the reviewed lockfile. Pinning is not evidence
  that an image or package is vulnerability-free; update digests through review.
- Four originals remain in the repository for local evaluation, and therefore in
  Git history. They must not be publicly distributed through source releases,
  repository visibility changes or archives without rights review. The container
  context and generated build output exclude them.
- `src/config/public-media.json` approves only the cave photograph with recorded
  CC BY-SA provenance. Four other articles render localized photo-unavailable
  text. Their originals are never replaced with invented location imagery.
- Every normal Astro production build uses a fresh allowlisted public directory.
  New public assets require explicit policy review; approved image additions also
  require the matching Docker context allowlist entry. Development `public/`
  still contains evaluation assets and is not an authorized public server.
- The [PWA foundation](../../../features/FEAT-008-discovery/records/pwa-foundation.md) explicitly includes
  its manifest and four icon files in both the release asset list and Docker
  context. Nginx serves the manifest with a JSON MIME type and revalidates stable
  installation assets. Native installation/HTTPS acceptance remains separate.
- OSMF raster tiles are now allowed on the explicit staging hostname and loopback
  development; other deployed hosts remain disabled. CSP adds only the raster
  image endpoint. See [staging basemap policy and verification](staging-basemap.md),
  which supersedes earlier tile-disabled statements for this hostname only.
  This is private staging readiness, not a complete public-release approval.

## Build and local verification

The builder pins Node 24.22.0 / Trixie and npm 11.19.1. The Windows host checks
used Node 24.15.0; final Linux build/browser checks used the pinned builder.
Astro 5.18.2, security overrides and exact image/package pins are explained in the
[remediation report](security-remediation.md). Run build-writing suites serially:

```text
npm ci --ignore-scripts
npm run check
npm test
npm run test:image-service
npm run test:public-content
npm run test:dev-build
npm run test:release
npm run test:container
```

The last test builds an image with a reserved test origin, creates an ephemeral
loopback-only container and removes that container on completion. It retains the
local image and Docker build cache; no global prune or context change occurs.
It refuses remote Docker endpoints. Default context is `desktop-linux`; on a
Linux workstation set `TINGO_DOCKER_CONTEXT=default` only after checking that it
is the intended local engine. Never point this test at the homelab remotely.

Set `TINGO_BROWSER_TESTS=1` to additionally run the existing Python/Playwright
installation against the production Nginx server. This verifies ten no-JavaScript
pages, CSP-compatible discovery/modal behavior and catalog failure/retry without
external requests. It fails if the browser tooling is unavailable; it installs
nothing. No real GPS, public TLS, production tile or load test is included.

PowerShell:

```powershell
$env:TINGO_BROWSER_TESTS='1'
npm.cmd run test:container
```

The test runtime uses a read-only root, writable 16 MiB `/tmp`, UID/GID 101,
all capabilities dropped, no-new-privileges, 64 PIDs, 256 MiB memory, 0.25 CPU,
bounded local logs and a random port bound exclusively to 127.0.0.1.
These are tested local restrictions, not claims about existing Dokploy defaults.

For a separately approved local manual build, supply an actual HTTPS origin:

```text
docker --context desktop-linux build --platform linux/amd64 --build-arg PUBLIC_SITE_URL=https://YOUR_APPROVED_HOST --build-arg SOURCE_REVISION=YOUR_APPROVED_SHA -t tingo:YOUR_APPROVED_SHA .
```

`PUBLIC_SITE_URL` is public build-time input. Missing/insecure origins, credentials,
paths, queries and fragments fail the container build. It is not baked into the
runtime environment; canonical HTML already contains its result. Runtime variables
cannot fix it. `SOURCE_REVISION` is public image metadata; it does not prove source
integrity. Real credentials belong in secret stores, never build arguments.

## Dokploy v0.30.8 procedure — future approval required

Version-specific labels were checked against the public `v0.30.8` source:

- [Deploy settings and Autodeploy](https://github.com/Dokploy/dokploy/blob/v0.30.8/apps/dokploy/components/dashboard/application/general/show.tsx)
- [Build Type fields](https://github.com/Dokploy/dokploy/blob/v0.30.8/apps/dokploy/components/dashboard/application/build/show.tsx)
- [Environment fields](https://github.com/Dokploy/dokploy/blob/v0.30.8/apps/dokploy/components/dashboard/application/environment/show.tsx)
- [GitHub source fields](https://github.com/Dokploy/dokploy/blob/v0.30.8/apps/dokploy/components/dashboard/application/general/generic/save-github-provider.tsx)
- [Resource units](https://github.com/Dokploy/dokploy/blob/v0.30.8/apps/dokploy/components/dashboard/application/advanced/show-resources.tsx)

The installed panel was not accessed. Permissions, edition and local modifications
can affect what appears. Stop if the installed UI differs; do not guess API calls.

1. Obtain approval for commit/push and the exact staging release. The current branch
   is local and is not yet available for Dokploy's GitHub checkout.
2. Record the private staging hostname, its correct HTTPS build origin and its
   existing route. Verify unauthenticated public access will be denied. `noindex`
   is not access control. Do not add a public tunnel/DNS route for this procedure.
3. Access Dokploy by the existing Tailscale administration path. Reuse project
   **TinGO** if present, otherwise create it; create/select environment **staging**.
   Within that environment create an **Application**, named `tingo-staging`. Do not
   create a database, volume or directly published host port. These are proposed
   resource names, not claims that the resources already exist.
4. In **General / Deploy Settings**, set **Autodeploy** off and verify it remains
   off after saving the provider. Keep source changes frozen during deployment.
5. Reuse the existing GitHub integration, with access restricted to TinGO. Select
   **Github Account**, **Repository** `paultarazona/TinGO`, **Branch**
   `chore/dokploy-preparation`, and **Build Path** `/`, only after an approved push.
   Verify the GitHub branch tip equals the approved full commit SHA before Deploy
   and verify the fetched build revision afterward. A branch field is not assumed
   to pin an arbitrary SHA; if freezing it is insufficient, use a reviewed prebuilt
   image by immutable digest instead.
6. In **Build Type**, choose **Dockerfile**. Set Dockerfile path `Dockerfile`,
   Docker context path `.`, and Docker build stage `runtime` (or leave stage empty
   to use the final stage). Save. Do not select Static, Nixpacks or SPA fallback.
7. In **Environment**, fill **Build-time Arguments** with separate lines:

   ```text
   PUBLIC_SITE_URL=https://YOUR_APPROVED_PRIVATE_HOST
   SOURCE_REVISION=YOUR_APPROVED_FULL_SHA
   ```

   Leave **Environment Settings** and **Build-time Secrets** empty unless a reviewed
   need appears. Disable **Create Environment File**. Save. No npm token is needed
   for the present public dependencies.
8. Preserve the image entrypoint/command. Do not use `npm start`, `npm run dev`, a
   runtime `PORT` override, or a writable bind mount over the website directory.
9. Configure one replica. In **Advanced / Resources**, the v0.30.8 source uses raw
   bytes for **Memory Limit** and nanoCPUs for **CPU Limit**. Initial values are
   `268435456` (256 MiB) and `250000000` (0.25 CPU), respectively. Leave reservations
   unset initially unless an approved host allocation requires them. Verify the
   installed UI agrees, save and inspect the actual service limits after deployment.
   Runtime limits do not cap the build. Ensure headroom for old/new tasks.
10. Preserve the Dockerfile health check: `wget -q -O /dev/null
    http://127.0.0.1:8080/health`. No curl package is required. Avoid conflicting
    panel overrides. If configuring Swarm updates, use one-at-a-time rollout,
    health-based failure detection and rollback; verify monitor and grace periods.
    Read-only/tmpfs/capability controls must be translated to supported per-service
    settings and inspected; do not alter global Docker or existing services.
11. Only after ingress approval, associate the private route with container port
    **8080**. Keep path `/`, with no prefix stripping. Reuse the existing TLS path;
    Nginx intentionally performs no HTTPS redirect. Do not blindly enable ACME,
    create public DNS, use generated public domains or change the shared Traefik.
12. Review all settings before approving the actual deployment. **Deploy** fetches
    source and builds; **Rebuild** rebuilds previously downloaded source; **Reload**
    does not rebuild. Therefore a changed build origin needs a rebuild, not Reload.
13. On deployment, record source SHA, image ID/digest, base digests, build origin,
    timestamp, service ID and configuration. Check health and smoke tests through
    the approved private path. Inspect only relevant logs, with secrets redacted.

Before step 11, document one exact ingress chain: public/private hostname ->
existing access policy -> tunnel destination (if any) -> reachable Traefik
entrypoint -> hostname router -> TinGO service:8080. Check from the connector's
actual network namespace; container localhost is not Ubuntu or Traefik. Match Host
and, for HTTPS origin connections, SNI/certificate trust. Do not point a tunnel at
its own public hostname, disable TLS verification, or add duplicate HTTP redirects.
Tailscale administration does not itself restrict a public tunnel hostname. An
existing authenticated Cloudflare route may be reused only after policy and origin
bypass checks; otherwise keep staging on the approved tailnet-only path. Existing
Tunnel/DNS/Traefik changes still need separate explicit approval.

Useful read-only post-deployment service checks (replace the exact TinGO service
name locally; never print its complete inspect payload or environment):

```text
docker service inspect TINGO_SERVICE --format '{{.Spec.TaskTemplate.ContainerSpec.Image}}'
docker service inspect TINGO_SERVICE --format '{{json .Spec.TaskTemplate.Resources.Limits}}'
docker service ps TINGO_SERVICE --no-trunc
```

General documentation: [build types](https://docs.dokploy.com/docs/core/applications/build-type),
[domains](https://docs.dokploy.com/docs/core/domains),
[rollbacks](https://docs.dokploy.com/docs/core/applications/rollbacks).

## Smoke, monitoring and recovery

- `/health`: 200; this proves the HTTP server is live, not that every asset works.
- `/`, `/catalog.json`, ten `/es|en/places/<id>/` pages, CSS, JavaScript and the cave
  photograph: 200, correct content types and expected content. Verify canonical
  origin and trailing-slash redirects without internal port/scheme leakage.
- Unknown/withdrawn routes, `.env`, source files and four restricted images: 404.
  No SPA catch-all. Methods other than GET/HEAD: 405.
- HTML/catalog/media revalidate; successful hashed `_astro` assets are immutable;
  errors are no-store. The image is staging-only and sends `X-Robots-Tag: noindex`.
- JSON request logs omit IPs, queries, cookies and authorization. Error logs may
  contain diagnostic request information: restrict access, redact before sharing,
  and never put credentials in URLs. Apply bounded retention per service through
  approved settings; no daemon logging defaults were changed here.
- Verify GPS permission/recovery through the actual private HTTPS hostname. Local
  mocked browser checks do not establish real GPS, Safari or certificate behavior.
- Observe CPU, memory, restarts, disk/inodes and impact on other workloads. No public
  load, restart, power-loss or Internet-outage experiment is authorized yet.

For first-deployment failure, withdraw only TinGO's new route/task through Dokploy;
there is no earlier TinGO release. For subsequent failure, redeploy the retained
previous image plus compatible settings; do not rebuild an old tag and call it the
same artifact. Health-based automatic rollback only covers failures detected in
the configured update window. A passing health endpoint cannot detect bad content.
Do not prune images, delete volumes, restart shared Traefik or alter DNS globally.

Back up Dokploy configuration, necessary tunnel/certificate state and release
records using existing protected backups. Git is not a substitute for operational
secrets/configuration backups. Existing images help during registry/network outages;
they do not provide availability during a homelab power or Internet outage.

## Remaining release gates

Production tile selection/terms/quotas, corresponding CSP changes, final hostname,
integrated/native-device acceptance, owner acceptance of residual security
exceptions, private ingress verification, backup/restore and an on-host rollback
drill remain pending. Local dependency/OS-image assessment and remediation are
documented in [security remediation](security-remediation.md); no scanner upload occurred.
The four restricted files also remain a source-distribution rights restriction.
Staging resource checks on Docker Desktop are not a homelab capacity benchmark.
