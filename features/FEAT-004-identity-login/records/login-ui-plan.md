# Login and password-change UI

The later owner-confirmed [full-page access flow](../../../docs/03-design/identity/access-pages.md) supersedes
the shared modal entry described below. Identity/password policy is unchanged.

Scope: implement the approved access entry against the existing opt-in HTTP
identity contract. The connected runtime renders the entry only when authentication
is enabled. Static/public-only builds retain their existing discovery behavior.

## Acceptance and sequence

1. Add a browser-safe auth transport: same-origin credentials, no-store reads,
   bounded requests, fresh CSRF for mutations, validated public account responses.
   Never persist credentials or automatically retry a mutation.
2. Add an accessible responsive entry over the existing map: discovery on the
   left and login on the right, stacked on mobile. Direct place links bypass entry.
   Keep the map inert behind the dialog and suppress automatic location when
   access entry is available. Opening entry pauses any existing location watch.
3. Restore a passive session, support login, required/voluntary own-password
   change and logout. Confirm a session after credential rotation so rejected
   browser cookies cannot appear to establish authenticated access. Clear password
   fields after submission. Never collect credentials in a GET/form navigation.
4. Recover from invalid credentials, expired sessions, CSRF expiry, throttling,
   network failure and disabled auth without losing anonymous discovery access.
   Present authenticated role from the server without inventing management screens.
5. Verify transport and real browser UI flows with synthetic identities, run
   TypeScript/default tests and static/connected builds. Real database auth already
   has separate integration coverage; mocked browser responses do not prove its
   secure-cookie or ingress behavior.

No dependencies, migrations, real accounts, deployments or management endpoints
are added. Role workspaces, trusted ingress and production HTTPS acceptance follow
separately. Revert the UI and transport to roll back; no persisted-data repair is
needed. Existing English/Spanish public discovery remains unchanged; new access
copy is English under the owner's project-language instruction.
