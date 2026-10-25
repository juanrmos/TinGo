# Connected Node container

Status: implemented and verified locally on `feature/pwa-foundation`, 2026-10-24.
This is source packaging, not a deployed release. The static Nginx image remains
available through `Dockerfile`; the connected image uses `Dockerfile.connected`
and its own exact build-context allowlist.

Source delivery is committed at `011b36e`; see the [delivery record](../project/session-handoff.md).

Storage continuation: the optional [dataset-bound storage preflight](persistent-storage.md)
checks private mounted stores before listening. The current Linux fixture uses
two disposable named volumes and tests application replacement instead of media
tmpfs; historical test counts and tmpfs descriptions below record earlier runs.

Latest continuation: [runtime files and PostgreSQL TLS](runtime-secrets.md) now
support read-only secret/CA mounts and verified database TLS in the actual Linux
fixture. Its seven-result container suite and 181 default tests supersede the
earlier verification counts/image identity recorded below.

## Runtime contract

The multi-stage build uses the existing pinned Node 24.22.0 Debian image.
Build and production dependencies are installed separately with the lockfile and
`--ignore-scripts`. The runtime receives production dependencies, the compiled
middleware artifact/origin metadata, and only the source files needed by the
Node entry and isolated image decoder. Existing dependency classifications are
preserved; some build-related packages remain production dependencies. Pinning
and packaging are not a vulnerability assessment.

The runtime excludes project Git history, environment files, database tools,
migrations, development catalog source, original photos and host evidence.
Sharp's native dependencies, the decoder worker and pure media policy are
packaged and tested in Linux. Database credentials and the authentication secret
are runtime inputs, not build arguments or baked runtime environment values.

The image starts the [checked middleware entry](trusted-ingress.md), with matching
build/runtime origins. Invalid connected configuration stops before listening
with a generic message that does not echo a malformed database URL. No migration,
account bootstrap, catalog import or independent-ledger initialization runs at
startup; those remain separate reviewed operational steps.

The image also packages `scripts/runtime-files.mjs`. Prefer supported `_FILE`
references and secret mounts for DB/auth values; the runtime example below must
be supplemented with the referenced read-only secret mounts when using them.
No secret file is built into the image.

| Default | Contract |
| --- | --- |
| `USER 1000:1000` | App and image subprocess run without root; application files remain root-owned. |
| `/app` | Fixed working directory for built imports and the isolated decoder. |
| `HOST=0.0.0.0`, `PORT=8080` | Backend listener; no host port is automatically published. |
| `TINGO_NODE_MODE=middleware` | Matches the artifact; the exact proxy boundary still needs runtime configuration. |
| `TINGO_MEDIA_ROOT=/var/lib/tingo/media` | Private mount owned/readable/writable by UID 1000; never public static content. |
| `SIGTERM` | Stop listening and let active work/pool handles drain. |
| TCP healthcheck | Process liveness only; does not impersonate a trusted proxy or bypass its checks. |

Known slashless health/login/workspace/place links receive relative 308 redirects.
Readiness uses canonical `/health/` through the checked ingress, verifying the
restricted runtime identity and current database/catalog/removal availability.
A live process with an unavailable database returns 503 on readiness while the
TCP healthcheck may remain healthy. Configure load balancer readiness accordingly.

## Build and reviewed runtime example

Build from the repository root with a reviewed canonical origin and source SHA:

```text
docker --context desktop-linux build --platform linux/amd64 --file Dockerfile.connected --build-arg PUBLIC_SITE_URL=https://YOUR_APPROVED_HOST --build-arg SOURCE_REVISION=YOUR_APPROVED_SHA -t tingo-connected:YOUR_APPROVED_SHA .
```

This example selects no real network, proxy IP, domain, database or volume and
does not authorize deployment. Supply protected runtime settings: `TINGO_ORIGIN`,
exact `TINGO_TRUSTED_PROXY_IP`, explicit `TINGO_DATABASE_URL`/`TINGO_DATABASE_NAME`
and intended auth settings. Use a dedicated restricted runtime database login
with the existing grants. Direct HTTPS instead requires both private TLS files
as described in the ingress contract.

After provisioning/review, an illustrative runtime command is:

```text
docker run --detach --name YOUR_REVIEWED_NAME --network YOUR_EXISTING_PRIVATE_NETWORK --read-only --tmpfs /tmp:rw,noexec,nosuid,size=64m --cap-drop ALL --security-opt no-new-privileges=true --memory 512m --cpus 1 --pids-limit 96 --stop-timeout 45 --log-driver local --log-opt max-size=5m --log-opt max-file=2 --env-file YOUR_PROTECTED_RUNTIME_ENV_FILE --mount type=volume,source=YOUR_EXISTING_PRIVATE_MEDIA_VOLUME,target=/var/lib/tingo/media tingo-connected:YOUR_APPROVED_SHA
```

The backend must be reachable only through the reviewed private ingress. There
is deliberately no host port publication here. The actual Traefik/Cloudflare/
Tailscale chain and header replacement remain unverified; arbitrary proxy chains
are rejected. The image does not introduce another production proxy.

Use a persistent private media volume with UID 1000 access. The test's media
tmpfs is disposable and unsuitable for real uploads. Independently durable,
dataset-bound removal coverage follows the existing [manifest](../data-platform/catalog/removal-manifest-runbook.md)
and [removal/replay](../data-platform/catalog/removal-execution-runbook.md) runbooks.
The runtime can read an explicitly bound manifest store; offline migration,
export, erasure and backup work uses separate tools/identities outside this image.
No scheduler or backup-expiry policy is supplied.

The demonstrated resource limits support the synthetic workload, not measured
production concurrency/capacity. The tested 45-second stop allowance permits
ordinary pool draining; verify it against actual workload/orchestrator policy.
Keep a previous approved image and compatible database/media state for rollback.
Image rollback does not reverse forward-only migrations, uploads or removals.

## Executed verification

`node --test tests/container/connected-server.test.mjs` passes six Node results,
including five integration subtests, on local Linux amd64 Docker:

- Non-root identity, read-only root, writable private media, excluded development/
  migration/photo inputs and no baked DB/auth secret.
- Actual Linux Sharp child decoding, bounded dimensions, WebP output and stripped
  synthetic EXIF/ICC metadata.
- HTTPS proxy fixture into the checked Node entry and restricted PostgreSQL
  runtime, readiness and private-file/source denial.
- Actual Linux Node Argon2/PostgreSQL administrator login in Chromium, native
  secure session cookie, authenticated SSR reload and logout.
- Revoking the disposable database login/terminating its connections produces
  readiness 503 while TCP liveness succeeds; restoring the login restores readiness.

The harness applies all seventeen migrations/grants separately and bootstraps only
synthetic accounts. Both published ports bind to loopback. App and database share
an owned network namespace so the mounted test TLS proxy reaches Node from its
declared socket peer. This is a test topology, not a deployment template. The
one-day certificate changes no OS trust; browser validation bypass is scoped to
its disposable context. The test proxy is not packaged in the image.

Final local image: `tingo-connected-test:1792897380513`, ID
`sha256:e921831458166514985d6705a964f68e2d2f661dd4333498ba4efb696fb9cc60`.
Its reserved loopback origin and `local-working-tree` label are not a production
release identity. Reports stay ignored in `.cache/connected-container-review/`.
Containers, listeners and temporary TLS files are removed; image/build caches remain.

Host TypeScript and 177 default tests pass, including slash-normalization and
private startup-error regressions. `npm.cmd run test:ingress` also passes all four
host middleware/TLS/browser results after the startup change.

Production secrets delivery, database TLS/network identity, deployed proxy and
certificate trust, durable storage/backup/restore, removal scheduling, image
security review, resource/load capacity, Safari and native-device PWA installation
remain environment-specific acceptance. No real account/managed database change,
push, image publication or deployment is included.

References: [Docker multi-stage builds](https://docs.docker.com/build/building/multi-stage/)
and [Dockerfile-specific context allowlists](https://docs.docker.com/build/concepts/context/#dockerignore-files).
