# Login and own-password UI — 2026-10-23

The later [full-page access adjustment](../../../docs/03-design/identity/access-pages.md) replaces the modal
composition recorded here; the HTTP/password controls remain applicable.

Implemented locally following the [plan](login-ui-plan.md) and existing
[HTTP identity contract](http-identity.md). Not committed or deployed by this task.

## Behavior

The connected runtime includes access entry when `TINGO_AUTH_ENABLED=1` enables
its auth handler. Ordinary entry shows discovery on the left and sign-in on the
right over the blurred map; mobile stacks the options in the same order. The
native dialog isolates keyboard/pointer interaction. Escape and Discover places
both enter anonymous discovery. Map settings offer Sign in / Your account without
navigating away from map/locale context. New access copy is English, as instructed;
existing localized public content remains unchanged.

Direct place pages and `?place=...` links bypass the welcome. Public place details
keep their existing behavior. Automatic geolocation is disabled on pages with
access entry; visitors may explicitly select location after entering discovery.
Reopening access pauses an existing location watch. Static and connected public-only
builds retain their preceding entry/location behavior and do not render login.

The browser restores a passive session, handles login, required/voluntary password
change and logout. A restricted session presents password change and sign-out,
with anonymous exploration still available. The account view names the trusted
server role and explicitly states that management workspaces are not available.
This increment does not implement role navigation or protected management screens.

Each mutation obtains fresh session-bound CSRF. Credentials/tokens are never
stored in Web Storage. Password fields clear on credential submission, dialog
exit/open, page hide and session recheck. New passwords use the existing domain
rule and confirmation; authoritative validation stays on the server. Requests
have a ten-second deadline and no automatic mutation replay. After login/password
rotation, passive session confirmation must agree with the mutation's account;
rejected cookies or a different prior account fail closed in the UI.

Invalid credentials, expiry, rate limits, CSRF failure and network/service errors
have recovery messages. Account-service failure cannot prevent anonymous entry.
Password-reset assistance points to the administrator; no self-service reset or
registration endpoint is invented. Enabled ordinary-entry HTML is no-store;
personalized identity is fetched through the existing private no-store endpoints.

## Executed verification

- TypeScript and all 99 default Node tests pass, including six new transport tests
  for CSRF, session confirmation, cookie rejection, account mismatch, failure
  handling and logout.
- Two release tests and the connected build pass. The static release still
  excludes private content and retains public routes and canonical-origin rules.
- `tests/browser/access-entry-browser.py` passes against the
  [isolated fixture](../../../tests/browser/fixtures/access-site/README.md): actual
  production components and auth HTTP handler, synthetic in-memory identities,
  native Chromium Secure/HttpOnly/SameSite cookie storage, restore, rotation and
  deletion; valid/invalid login; all three roles; required and voluntary password
  changes; expired sessions; CSRF/rate/network recovery; keyboard/modal, mobile,
  anonymous/direct-link entry and pause of an active location watch. No external
  requests or page errors. Desktop/mobile screenshots are in `.cache/access-ui/`.
- Existing public-place browser coverage passes ten no-JavaScript pages plus
  desktop/mobile modal/history/locale/sharing behavior. All 18 location scenarios
  and all 23 recovery scenarios pass without external requests or page errors.
- Runtime import review: 80 source modules, 165 edges, zero cycles/unresolved
  relative imports, forbidden domain dependencies or server dependencies in the
  browser closure. Impeccable detector reports no findings for the new UI targets.

## Remaining boundaries

Chromium cookie evidence uses its loopback exception with synthetic stores; it is
not real HTTPS/ingress, PostgreSQL/browser integration or cross-browser acceptance.
The existing PostgreSQL/server tests were not rerun because their production
implementation and migrations are unchanged. Real-device, assistive-technology,
production CSP/packaging, HTTPS/proxy and deployment checks remain separate.
The fixture has reset/expiry endpoints only outside the application source tree;
none are registered by the production build. No real accounts, migrations or
dependencies were created. Next: role entry/navigation and protected management
HTTP/UI against the existing application services.
