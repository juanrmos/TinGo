# Opt-in HTTP identity — 2026-10-23

Implemented and verified locally. [Plan](http-identity-plan.md),
[contract](../../../docs/03-design/data-platform/api-contract.md) and [validation history](../../../docs/05-delivery/validation.md).
[Administrator account endpoints/UI](../../FEAT-005-accounts/records/account-http-ui.md) are implemented locally;
the [ownership proposal/review workflow](../../FEAT-001-ownership/records/ownership-http-ui.md) is also
implemented. Catalog content editing and full role workspaces remain pending. The
[login/password UI](login-ui.md) is now implemented locally; its report distinguishes
native Chromium loopback-cookie evidence from pending real HTTPS/ingress acceptance.

## Enablement and deployment boundary

The connected Node runtime defaults to public-only operation. Explicitly set
`TINGO_AUTH_ENABLED=1` and `TINGO_AUTH_SECRET` to a cryptographically random,
canonical, unpadded base64url encoding of 32 bytes. All instances must share the
same protected secret; startup does not generate it. Missing/invalid enabled
configuration fails closed. Never expose the secret in client configuration.
Apply the ninth migration through the existing reviewed migration workflow and
refresh runtime function grants. The first eight migration hashes are unchanged.
No real migration or account provisioning has been performed.

The default path supports **direct connections to Node only**. Authentication
rejects `X-Forwarded-For`, `Forwarded` and `X-Real-IP` with 403 `untrusted_proxy`.
An actual built-server test found that the installed Astro adapter derives
`clientAddress` from forwarded headers. Rejecting these headers prevents a client
from selecting its own IP throttle bucket. The optional [checked Node ingress](../../../docs/05-delivery/deployment/trusted-ingress.md)
now validates an exact socket proxy before Astro, strips its forwarding identity
and passes the visitor IP through server locals. Local HTTP/TLS and native-cookie
checks pass for that contract. Deployed proxy topology, real certificate trust,
authenticated production HTTPS and native-device acceptance remain pending.
The static Nginx build cannot execute these endpoints.

## Implemented contract

Canonical paths have trailing slashes. No auth endpoint accepts query parameters.

| Method/path under `/api/v1/` | Input | Success |
| --- | --- | --- |
| `GET auth/csrf/` | Optional session cookie | 200 `{csrfToken}` and CSRF cookie |
| `POST auth/login/` | `{email,password}` | 200 `{account,csrfToken}` and rotated cookies |
| `GET auth/session/` | Session cookie | 200 `{account}`; passive, no idle renewal |
| `POST auth/password/` | `{currentPassword,newPassword}` | 200 `{account,csrfToken}` and rotated cookies; other sessions revoked |
| `POST auth/reauthenticate/` | `{password}` | 204; absolute session expiry unchanged |
| `POST auth/logout/` | JSON `{}` | 204; revoke session and expire both cookies; absent session is idempotent |

`account` contains only `id`, `role` and `passwordChangeRequired`. Raw session
tokens, password hashes and credential versions never enter JSON. Restricted
temporary-password sessions can inspect their session, change their own password
or log out; they cannot reauthenticate for elevated operations.

Session and CSRF cookies use `__Host-` names, Secure, HttpOnly, Path=/,
SameSite=Lax and no Domain. Session cookies are nonpersistent; the CSRF cookie
lasts 15 minutes. CSRF bootstrap returns a signed nonce/timestamp bound to the
current session digest, or anonymous state before login. Every mutation requires
the matching cookie and `X-CSRF-Token`, an exact configured Origin and acceptable
Fetch Metadata. Login/password rotation invalidates the preceding CSRF binding.
Requests reject duplicate sensitive cookies, unknown JSON fields, unsupported
encoding/types, bodies above 8 KiB and reads exceeding five seconds. Private
responses use no-store/Pragma and no ETag. Credential errors are generic; database
and throttle failures return 503 without exposing details or accepting credentials.

## Shared throttle

The private `tingo_http` schema stores only HMAC account/IP keys, UUID reservations
and expiry/failure state. SQL email canonicalization matches the existing account
identity semantics. Runtime has only two fixed-search-path SECURITY DEFINER
function grants, with no raw table access. A short transaction advisory lock
serializes admission across processes. At most five active reservations/failures
per account or peer IP are admitted; five failures within 15 minutes establish a
15-minute cooldown. Pending reservations expire after 30 seconds. Expired
completion fails closed; successful completion releases its reservation without
clearing earlier failures. Replaying a failed completion cannot extend cooldown.
Expired rows are removed lazily. Admission caps attempts at 10,000 and refuses
new work at 20,000 cooldown rows; already admitted completions may add cooldowns.
Each process separately allows at most four concurrent expensive password
operations, with no queue. Unknown accounts share the same failure policy.

## Executed evidence and continuation

The final disposable run completed at `2026-10-23T17:05:15.278044+00:00` on
PostgreSQL 18.6/Node 24.22.0. Passed: 96 SQL cases, two races, eight migration
lifecycle cases over nine versions, 16 role, 12 identity, 12 account, 17 ownership,
18 content, seven public DB/HTTP and **12 new HTTP identity/throttle cases**.
These cover concurrent admission through separate runtime connections, expiry,
cooldown, raw-table denial, temporary login/password rotation, passive sessions,
CSRF/origin, forwarded-header rejection, reauthentication/logout and failure
injection. Both HTTP servers stopped; fixtures rolled back and both disposable
containers were removed. All 44 recorded source hashes and 35 built files match.

TypeScript, 93 Node tests, eight artifact tests, migration/snapshot checks,
dev/build cache integration, connected/static builds, two release tests, isolated
content build, ten-page HTML verification and three verifier regressions passed.
The static-preview browser smoke passed with no external requests or browser
errors; all 19 static output files retain their preceding hashes. The fresh
77-module/160-edge graph has no cycles, unresolved relative dependencies or
server imports in the browser closure. Evidence is retained locally in
`.cache/http-identity-20261023/`, including the initial failing forwarded-peer
case and its passing replacement. HTTP cookie assertions use a manual Node
cookie jar; they do not establish browser cookie enforcement or proxy readiness.

Follow-up: login and own-password screens are implemented locally; see the
[UI report](login-ui.md). Administrator account management now has its own
[HTTP/UI evidence](../../FEAT-005-accounts/records/account-http-ui.md). Next are full role destinations and
protected catalog content operations and owner public-page lookup.
Historical backend source delivery is on
`feature/modular-refactor-http-identity`; see the [handoff](../../../docs/archive/session-handoff-2026-10-18-to-27.md).
The implementation range through `9a8d19a` has been pushed to `origin`; see
[current status and remaining work](../../../docs/05-delivery/implementation-status.md). No deployment
or real account creation is included.

Design references: [OWASP CSRF prevention](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html),
[OWASP session management](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html)
and [PostgreSQL function security](https://www.postgresql.org/docs/18/sql-createfunction.html).
