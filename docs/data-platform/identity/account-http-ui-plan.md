# Administrator account HTTP and UI increment

Implement the existing account lifecycle services as a complete administrator
workflow before catalog/ownership workspaces. Preserve the local login work and
repository organization rules. No migrations, new dependencies or real provisioning.

## Contract and acceptance

- Opt-in `/api/v1/admin/accounts/`: POST `{email,role}` creates an operator or
  business owner with a server-generated ID. Return 201 `{account,temporaryPassword,
  temporaryPasswordExpiresAt}` plus Location only after successful persistence.
- `/api/v1/admin/accounts/{uuid}/`: GET returns `{account}`; PATCH requires the
  complete `{version,role,status}` access decision. Both require an unrestricted
  administrator and reauthentication younger than 15 minutes. GET is passive;
  mutations count as session interaction without changing absolute expiry.
- `/api/v1/admin/accounts/{uuid}/password-reset/`: POST `{version}` returns the
  same one-time temporary-credential envelope after commit.
- Account DTO: `{id,email,role,status,version,passwordChangeRequired,
  temporaryPasswordExpiresAt}`. No SQL rows, password hashes or session tokens.
- All operations use the existing exact-origin, forwarded-peer rejection and
  sensitive-cookie parser; all writes validate CSRF and exact JSON fields under
  the existing 8 KiB/five-second bounds. Reads/secrets/errors are no-store.
- Reject roles/restrictions/stale reauthentication before hashing or calling
  account services. SQL rechecks permission/version/last-admin invariants in the
  locked transaction. Secret-producing writes share the existing concurrency
  and shared admission controls. No automatic replay of writes.
- Known 401/403/404/409/422/429/503 failures remain stable and safe. Invalid IDs
  and extra fields fail closed. Failed writes never return temporary passwords.

This implements/refines the earlier proposed account endpoints: IDs are generated
by the existing service rather than accepted from the browser, and PATCH requires
both role/status rather than an ambiguous partial update. Existing public/auth
contracts stay compatible. Account listing/email search is not yet implemented;
the UI creates an account or opens one using its ID, without inventing a list.

## Delivery and verification

1. Add a cohesive account HTTP operation module behind the existing auth security
   boundary; compose the existing account service/PostgreSQL store in runtime.
2. Add browser account transport and a Manage accounts entry for administrators
   within the existing access dialog. Reauthenticate explicitly before managing;
   expose create/read/access-change/reset and conflict/session-expiry recovery.
3. Mask generated credentials, provide manual reveal/dismiss and clear them when
   leaving, hiding, signing out or changing principal. Warn about uncertain writes
   and require a fresh read after conflicts; never silently overwrite versions.
4. Verify negative HTTP contracts, a browser fixture using production services
   over synthetic stores, type/default suites and static/connected builds. Reuse
   SQL lifecycle coverage and extend disposable integration if runtime boundaries
   require it. Record exact executed versus unverified acceptance.

Rollback removes these routes/controls without persisted-data repair. Real account
creation, HTTPS/proxy deployment, full role destinations, catalog/ownership
management, production packaging and cross-browser acceptance remain separate.
