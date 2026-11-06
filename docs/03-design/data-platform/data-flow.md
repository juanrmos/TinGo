# Data-flow model and trust boundaries

Status: proposed, 2026-10-21. Labels below identify **data**, not navigation steps.
Mermaid flowcharts approximate DFD notation; P nodes are processes, D nodes stores,
E nodes external entities. The data inventory supplies details not encoded by
the notation. See [UX entry flow](../../02-requirements/access-entry-requirements.md) separately.

## Latest flow extension

[Landing, dashboards, owner reports and metadata-only removal](../../02-requirements/landing-dashboard-alerts.md)
adds the new DFD/inventory. The diagrams below describe the prior catalog slice;
their external inputs/outputs must be extended with page-view signals, dashboard
aggregates and owner price-status reports before claiming a complete current DFD.
No visitor geolocation upload is added. Price report bodies stay private and
removed payloads must not remain in audit/history under the latest rule.

## Context DFD

```mermaid
flowchart LR
  E1[Visitor browser] -->|Public IDs, locale and catalog validators| P0((TinGO))
  P0 -->|Published catalog, HTML, approved media and errors| E1
  E2[Account browser: admin, operator, owner] -->|Credentials, session, catalog data or account assignments| P0
  P0 -->|Session cookie, authorized data, own page links and errors| E2
  P0 -->|Configured navigation and contact URLs| E1
  P0 -->|Configured navigation and contact URLs| E2
  E1 -->|Tile coordinates, destination or chosen contact| E3[Map tiles, Google Maps, phone and WhatsApp]
  E2 -->|Tile coordinates, destination or chosen contact| E3
  E3 -->|Tiles, navigation and contact interface| E1
  E3 -->|Tiles, navigation and contact interface| E2
```

Visitor geolocation originates at the device and remains browser memory. It is
not a new API input or database field. External maps independently resolve the
device origin as today; TinGO does not upload visitor location. Media source URLs
are references, not authorization for arbitrary server-side URL fetching.

## Level-1 DFD

```mermaid
flowchart TB
  E1[Visitor browser]
  E2[Account browser]
  E3[Map tiles, navigation and contact systems]
  subgraph T1[Trust boundary: public HTTPS origin]
    P1((P1 Identity and policy))
    P2((P2 Catalog validation and mutations))
    P3((P3 Published projections and HTML))
    P4((P4 Assigned-business page lookup))
    P5((P5 Account and ownership administration))
    P6((P6 Public media eligibility))
  end
  subgraph T2[Trust boundary: private persistence]
    D1[(D1 Accounts, roles, sessions)]
    D2[(D2 Businesses and owner associations)]
    D3[(D3 Catalog, translations, prices, sources, revision)]
    D4[(D4 Restricted audit events)]
    D5[(D5 Media metadata and stored files)]
  end
  E1 -->|Public IDs, locale, validators| P3
  E2 -->|Public IDs, locale, validators| P3
  P3 -->|Published JSON, HTML, configured external URLs or errors| E1
  E2 -->|Email, password, session cookie| P1
  P1 -->|Password hash comparison inputs and session digest| D1
  D1 -->|Account state, role, hash and session record| P1
  P1 -->|Session cookie, auth result or error| E2
  E2 -->|Catalog data, expected version, session and CSRF evidence| P2
  P1 -->|Validated principal and capabilities| P2
  P2 -->|Draft content/ownership snapshots, frozen submissions, decisions and approved heads/assignments| D3
  D3 -->|Current record versions and constraints| P2
  D5 -->|Media rights and eligibility metadata| P2
  P2 -->|Validated media metadata and associations| D5
  P2 -->|Mutation metadata| D4
  P2 -->|Write result, validation or conflict errors| E2
  E2 -->|Page lookup, session and locale| P4
  P1 -->|Validated principal| P4
  D2 -->|Account-scoped business associations| P4
  P4 -->|Assigned place IDs and locale| P3
  P3 -->|Published page summaries| P4
  P4 -->|Own published page links or empty state| E2
  E2 -->|Account state, role or business assignment data| P5
  P1 -->|Administrator capability| P5
  P5 -->|Account and session state| D1
  P5 -->|Verified business associations| D2
  P5 -->|Account provisioning/reset or role change audit, without temporary secret| D4
  P5 -->|Authorized result or errors| E2
  D3 -->|Published records, translations and revision| P3
  D5 -->|Rights status and asset metadata| P6
  P6 -->|Approved media descriptors| P3
  P3 -->|Published HTML, approved media, configured URLs or errors| E2
  E1 -->|Tile coordinates or selected destination/contact| E3
  E2 -->|Tile coordinates or selected destination/contact| E3
  E3 -->|Tiles and external interface| E1
  E3 -->|Tiles and external interface| E2
```

D3 writes and D4 audit are **one PostgreSQL transaction**, not independent commits.
P2 stores draft requests and typed snapshots separately from public heads;
submission freezes them, and administrator approval atomically activates the exact
reviewed set plus one global revision. Rejection keeps public heads unchanged.
See [revision storage and transactions](revision-design.md). P2 reads relevant D5
rights metadata before publication. Public media metadata corrections create new
immutable asset records in a proposal; rights safety operations are administrator-only.
Existing approved files are imported; an upload service is not implicitly added.
P3 also serves the same public page route to account browsers; a session must not
personalize/cache a different public business page. The external flows balance
the context DFD; owner lookup is authenticated data followed by ordinary public HTML.

## Data inventory and lifecycle

| Flow | Classification | Processing, destination and retention proposal |
| --- | --- | --- |
| Email/password -> P1 | Email personal; password secret | HTTPS only; normalize email under a documented policy, validate, compare with a maintained password hasher. Raw password is never stored, echoed, traced or audited. Hash only in D1; first administrator uses controlled offline database bootstrap; administrators
create/reset other accounts with expiring temporary credentials and forced change. |
| Session cookie -> P1 | Secret | Random opaque token; only a token digest in D1. Secure, HttpOnly, SameSite cookie; explicit expiry/revocation. No localStorage token. Server enforces 30-minute idle and 8-hour absolute expiry with recent
reauthentication; privacy retention of expired session/throttle metadata still needs operations policy. |
| Business associations -> P4/P5 | Internal/personal | Operator/admin-proposed, administrator-approved mapping; join current approved
mapping by session account ID. At most one owner per business, many businesses per owner. Do not expose owner emails/IDs in public DTOs. Retain while needed for access; removal revokes lookup immediately on next request. |
| Catalog writes -> P2 | Internal until published; contacts intentionally public | Validate shape, permission, optimistic version, region, references and rights. Persist normalized values plus audit in a transaction; no private fields in public projection. |
| Sources/review dates and prices -> D3 | Public editorial metadata | Preserve exactness, currency, audience, source and review/validity dates. Unknown remains unknown. Retain existing claims as sourced reference information, not live availability. |
| Media -> D5/P6 | Public only when approved; rights evidence internal | Store asset bytes separately; publicly serve only approved copies. An unapproved file must not remain accessible in a public directory just because it is omitted from HTML. Retention and rights revocation cleanup require operational policy. |
| Published JSON/HTML -> browsers | Public | Published-only allowlist, same projection and consistent revision. Revalidate public responses; private responses no-store. Existing loaded content may be older. |
| Audit -> D4 | Restricted internal; may reference personal IDs | Actor, action, resource ID, version and time; exclude credentials and full request dumps. Retention and access policy pending; design supports attribution, not tamper-proof non-repudiation. |
| Device position -> browser map | Sensitive transient | Preserve existing no-upload/no-persistence/no-history policy; no server logs of visitor coordinates. |
| Backup -> restricted backup store | Same classification as source | Encrypted/access-controlled copy of database and media manifest; verify restoration, then purge under a selected retention policy. Backup location/schedule/RPO/RTO remain open. |

## Failure, concurrency and recovery

- Invalid login yields a generic invalid-credentials response; enforce configurable
  throttling without logging passwords. Database outage yields unavailable, never
  a fabricated authenticated session. Authorization fails closed.
- Session expiry yields 401; authenticated forbidden operation yields 403. An
  unrelated private object lookup uses 404 to limit association disclosure.
- Invalid catalog data yields field errors without partial writes. Version
  mismatch returns 409 and requires refresh/review rather than silent overwrite.
- Permission and assignment changes must be checked in the same write transaction
  as the protected operation, with locks where needed to prevent revocation races.
- Retried creates carry client-generated stable IDs; conflicting ID reuse yields
  409. A timeout after commit is resolved by an authorized read before any retry.
- Publication failure rolls back content, audit and revision. DB outage preserves
  already rendered public content with existing recovery feedback; no promise of
  cold offline access. Cache failure cannot convert a withdrawn page into live data.
- Media revocation must coordinate published references and physical delivery;
  media writes cannot be made transactionally atomic with an external file store.
  Stage files privately, commit metadata, expose approved assets, and reconcile
  orphan files. The first increment reuses existing media rather than adding uploads.
