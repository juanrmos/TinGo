# Runtime files and PostgreSQL trust

Status: implemented and verified locally on `feature/pwa-foundation`, 2026-10-24.
This extends the [connected image](connected-container.md); no real secret,
database trust store or deployed environment is changed.

Source delivery is committed at `011b36e`; see the [delivery record](../../archive/session-handoff-2026-10-18-to-27.md).

## Inputs

The normal `scripts/start-server.mjs` entry resolves supported file inputs before
validating connected configuration, importing the built adapter or listening.
Existing direct environment inputs remain supported. Providing both forms for
one setting, including an empty direct value, is an error rather than a precedence
rule. Do not bypass this entry by launching the generated Astro module directly.

| Setting | File alternative | Maximum file bytes |
| --- | --- | --- |
| `TINGO_DATABASE_URL` | `TINGO_DATABASE_URL_FILE` | 8192 |
| `TINGO_AUTH_SECRET` | `TINGO_AUTH_SECRET_FILE` | 512 |
| `TINGO_DATABASE_CA` | `TINGO_DATABASE_CA_FILE` | 65536 |

File paths must be absolute and refer to readable regular files. A final symlink,
directory, missing/empty/oversized file, invalid UTF-8 or NUL fails closed. File
descriptors are closed and reads are bounded. Credential values accept one final
LF or CRLF, but not leading/trailing whitespace, embedded controls or additional
lines. A CA bundle retains its multiline PEM representation. Pure server
configuration still checks URL target, authentication-secret encoding and pool
budgets; errors do not echo file paths, contents or malformed credential URLs.

Mount real values through the deployment secret mechanism or protected read-only
files readable by UID 1000. For example, the container's nonsecret environment
may contain these references:

```text
TINGO_DATABASE_URL_FILE=/run/secrets/tingo_database_url
TINGO_AUTH_SECRET_FILE=/run/secrets/tingo_auth_secret
TINGO_DATABASE_CA_FILE=/run/secrets/tingo_database_ca
```

The referenced files must actually be mounted; an environment reference does not
create them. Leave the matching direct variables unset. Do not put file contents
in Git, build arguments or image labels. The Docker image/initial container
configuration then carries paths rather than inline database/auth credentials.
Values are still required in the running application's memory/environment and
must remain protected by the normal process/container access boundary. The image
decoder continues to receive its isolated, explicitly filtered child environment.

Files are resolved once at startup, without a watcher or implicit hot rotation.
Restart instances after a reviewed update. Existing authentication requires a
shared signing secret across instances; coordinate any signing-secret/database
credential change with the existing session and deployment policies. File loading
does not rotate credentials or initialize external secret stores.

## Database TLS

`TINGO_DATABASE_CA` is a bounded PEM certificate bundle; every block is parsed as
X.509 and non-certificate payload is rejected. It configures only PostgreSQL's
TLS trust, not an OS/global Node trust store. A supplied CA always enables TLS,
including loopback targets, with `rejectUnauthorized: true` and TLS 1.2 minimum.
The driver verifies the actual database hostname/certificate chain. Connection
URL TLS options such as `sslmode` and `sslrootcert` remain disallowed so URL
parsing cannot replace the verified options.

Without an explicit CA, existing behavior remains: ordinary loopback development
uses its local non-TLS database; non-loopback targets require verified TLS using
the platform trust roots. There is no verification-disable option or silent
fallback after a failed TLS handshake. Mutual-TLS client certificates are outside
this increment. Production provider trust, hostname, network isolation and
credential permissions still need environment-specific acceptance.

## Executed verification

- `npm.cmd run check` and `npm.cmd test`: TypeScript and all 181 tests pass.
  Four new file/configuration cases cover existing inputs, bounded reads,
  conflicts, malformed values/UTF-8, empty/missing/non-file paths, CA parsing,
  private error messages and URL TLS-option rejection.
- `node --test tests/container/connected-server.test.mjs`: all seven Node results
  pass, including six integration subtests. Actual PostgreSQL rejects non-TLS
  host connections; the restricted app's sessions are confirmed encrypted in
  `pg_stat_ssl`. The app starts with read-only secret/CA files, with no inline
  database URL or signing secret in its initial container environment.
- Actual Linux driver checks require the specific certificate-chain error for a
  wrong CA, hostname error for a wrong server name and PostgreSQL rejection for
  a non-TLS connection. A linked credential file is refused in Linux.
- Native Chromium performs synthetic Argon2/PostgreSQL administrator login,
  authenticated SSR reload and logout over the TLS proxy. Sharp decoding,
  filesystem restrictions, readiness outage/recovery and liveness still pass.
- `npm.cmd run test:ingress`: all four existing host build/TLS/browser results
  pass with unchanged direct credential inputs.

The fixture generates one-day certificates and synthetic credentials, enables
TLS on an owned disposable PostgreSQL instance, and changes no OS trust. Linux
shell fixture line endings are normalized when copying from a Windows checkout.
Reports stay ignored in `.cache/connected-container-review/`; its final image is
`tingo-connected-test:1792898902185`, ID
`sha256:266aab2474dc0d224dcc42aefcb0ffcb8fee7c51f722ca62882f3fc5eeef4c01`.
Owned containers, listeners, temporary secrets/keys and certificates are removed.
Local images/cache remain. Deployed secret distribution/rotation, real database
identity and durable storage/backup acceptance are not implied by this fixture.

Reference: [node-postgres SSL options and connection-string interaction](https://node-postgres.com/features/ssl).
