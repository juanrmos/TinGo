# HTTP identity implementation plan — 2026-10-23

Implemented locally. See the [runbook and executed evidence](http-identity.md).

Owner request: continue the pending implementations. Deliver one complete HTTP
identity slice on the existing trusted services, with no login UI or management
operations yet. Existing public/static discovery and all prior local work remain.

## Scope and acceptance

- Opt-in `TINGO_AUTH_ENABLED=1` and a shared 32-byte base64url
  `TINGO_AUTH_SECRET`. Default public-only behavior remains available.
- CSRF bootstrap plus login, passive session, own password change,
  reauthentication and logout. Cookies are Secure/HttpOnly/Path=/SameSite=Lax
  with `__Host-` names and no Domain. No raw session token in JSON.
- Mutations require exact configured Origin, acceptable Fetch Metadata,
  application/json, bounded body/deadline and session-bound signed double-submit
  CSRF. Rotate CSRF binding alongside login/password session rotation.
- PostgreSQL-backed atomic account and socket-peer-IP throttling: five failures
  per 15 minutes produce a 15-minute cooldown, including concurrent reservations.
  HMAC identifiers only; capped/expiring storage, no permanent lockout or raw IP/
  email persistence. Four costly operations per process maximum, fail closed.
- The installed Astro adapter trusts X-Forwarded-For. Reject authentication
  requests carrying X-Forwarded-For, Forwarded or X-Real-IP, so the accepted peer
  comes from the socket. A trusted ingress/client-address policy needs separate
  implementation and production validation before proxy-based deployment.
- Preserve all eight migration hashes. Add a ninth forward-only private schema
  migration and two narrowly granted functions; runtime cannot read/write tables.

## Execution and verification

1. Implement transport controls and shared throttle migration/adapter; verify
   CSRF/cookies/input/error behavior with deterministic unit tests.
2. Compose existing identity/security services only when enabled and dispatch
   six allowlisted HTTP operations. Session reads do not renew idle activity;
   restricted sessions cannot reauthenticate or reach management.
3. Verify actual concurrent throttle reservations, cooldown/expiry, private table
   denial and the built enabled/disabled HTTP runtime in disposable PostgreSQL.
4. Run types, Node tests, migration/artifact checks, static/connected builds,
   release/content regressions and provider-free browser smoke. Record outcomes,
   source/build hashes and cleanup before describing this slice as delivered.

No real credentials, account, database import/migration, dependency download,
commit/push or deployment is included. Rollback of code can disable HTTP identity;
applied migrations remain forward-only. Missing shared state or configuration
fails closed. Future UI, account/review/report HTTP, production ingress, media
processing and operational erasure remain separate increments.

Design sources: [OWASP CSRF](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html),
[OWASP sessions](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html),
[PostgreSQL function security](https://www.postgresql.org/docs/18/sql-createfunction.html).
