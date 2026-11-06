# Owner decisions and delegated engineering policies — 2026-10-21

This is the current precedence record for access, ownership and required content.
It supersedes conflicting earlier proposed defaults. These are requirements and
design decisions; no real account, project database or backend was created.

## Latest scope extension takes precedence

The owner subsequently defined the common landing, administrator summary/usage
dashboard, mobile operator editing, owner price-status alerts and metadata-only
audit for removed data; quality targets are delegated. See the authoritative
[extension](landing-dashboard-alerts.md). Owners remain unable to edit/publicize
catalog content directly but now may submit scoped price reports. Prior full
historical-content retention is superseded for explicitly removed payloads.

## Confirmed rules and acceptance trace

| ID | Rule | Planned acceptance |
| --- | --- | --- |
| PLATFORM-FR-010 | Create the first administrator directly in the database through controlled bootstrap. Only administrators create operator/business-owner accounts. No public registration. | Empty environment bootstrap creates one attributed administrator with a generated password hash, never a shared/default/plaintext password; repeated bootstrap refuses to overwrite. Operator/owner account creation is denied. |
| PLATFORM-FR-011 | Administrator can perform all application administration and review every latest submitted change; self-approval is allowed with attribution. | Review displays exact frozen version, all members and old/new values; any edit after submission needs a new revision and review. Operator cannot approve. Administrator can manage accounts, relationships, catalog and review without bypassing integrity/audit. |
| PLATFORM-FR-012 | Operator assigns owner/business and place/business relationships, subject to administrator activation. Administrator has the same capability. | Pending assignments do not change current owner lookup. Approval atomically activates the reviewed assignments; rejected/stale requests leave prior assignments. No account/role creation grant is added to operator. |
| PLATFORM-FR-013 | A business has at most one active owner; an owner account may own multiple businesses. | A second active owner for the same business fails; the same owner on different businesses succeeds. Unassigned businesses may exist while being prepared; this does not invent an owner or grant ownership from contacts. |
| PLATFORM-FR-014 | Every published place needs name, representative image and relevant type-specific information. | Required Spanish name/summary, reviewed image/alt/rights and eligible verified location; English missing content uses explicit existing fallback. Hotel/restaurant/attraction rules below apply. |
| PLATFORM-FR-015 | Hotel publication includes room reference prices. Restaurant publication includes a menu and highlighted dishes. Attraction entry price is included when admission is charged. | Hotel has at least one named room and each public room has a sourced numeric quote; restaurant has named menu section/dish and at least one highlighted dish with a numeric price; attraction explicitly records free or paid entry, with sourced admission prices for paid entry. Unknown mandatory prices block publication, not draft storage. |
| PLATFORM-FR-016 | Support PEN and USD prices; language selection does not imply currency conversion. | Each numeric quote stores explicit PEN/USD and decimal amounts. Render both when separately sourced; language changes formatting/labels without changing currency/value. Never invent a USD equivalent from a PEN amount. |

Business owner opens the same public pages visitors see and may submit scoped
price-status reports. Direct catalog editing/publication remains unavailable.
One business may have several place pages; this remains the initial technical
default and does not grant the owner catalog editing or administrator analytics. Attractions need no
fabricated business. Draft retention without automatic deletion remains confirmed.

## Identity bootstrap and account provisioning

Engineering choice under delegated judgment: first administrator is inserted by
an explicit offline bootstrap operation against a selected database, separate from
schema migrations. It prompts for identity/secret without logging it, hashes via
the same maintained Argon2id implementation as the app, and commits account plus
`account.bootstrap` audit together. Its actor is null because no authenticated
account exists yet; the new account is the event resource, not a fictitious signed-in
operator. Restrict this exception to the controlled bootstrap path and record its
execution context in restricted operational evidence. Refuse if an administrator already exists;
serialize bootstrap and ordinary administrator creation through one documented
lock protocol. No real bootstrap is executed by this design.

Use Argon2id with an initial floor of m=19456 KiB, t=2, p=1; benchmark on the
target host before deployment without weakening that floor. Use 15–128 character
passwords, permit spaces/Unicode, do not silently trim/truncate, and reject known
compromised passwords using a local reviewed list when that control is available.
Do not add an external password-check service implicitly. Initial/reset passwords
are random temporary credentials valid for 24 hours; force password change before
any catalog, owner lookup or account capability. Administrator-managed reset is
the initial recovery path; resetting a password revokes all existing sessions.
The raw temporary secret is shown once for manual private delivery, never audited,
persisted in plaintext, checked into Git or sent automatically. Email self-service
recovery is deferred pending a delivery service, not silently implemented.
[OWASP password storage](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)
supports the hashing choice; password bounds, bootstrap and temporary credential
lifetimes are TinGO choices, not ISO requirements or measured security guarantees.

Administrator authority is full **application** authority. It does not require a
database superuser credential, a shared password or bypassing validation/history.
To support recovery from owner-account disabling, active ownership associations
may remain recorded but never authorize a disabled account. Explicit role changes
must reconcile incompatible assignments and pending ownership proposals before
commit; protect the last active administrator. Administrator may edit others'
drafts under expected-version checks; a submitted request must still be forked.
Store each edit actor through audit, distinct from the original author.

## Session policy selected under delegated judgment

Use one server-side opaque session policy for all roles: 32 random token bytes,
only SHA-256 token digest stored; `__Host-tingo_session`, Secure, HttpOnly, Path=/,
SameSite=Lax, no Domain, no persistent remember-me initially. Server-enforced
idle expiry is **30 minutes** and absolute expiry **8 hours**; explicit authenticated
interaction updates `last_seen_at`, while background/public polling cannot keep a
session alive indefinitely. Reauthentication records its time but cannot extend
the absolute deadline. New login/password/privilege changes rotate or revoke the
old credential; logout revokes its session immediately. A failed/expired session
does not destroy saved drafts or report an unsaved change as successful.

Require password reauthentication within **15 minutes** for account/role changes,
password reset, business ownership transfer and approval (including self-approval).
Enforce active role/ownership on every protected request, origin/CSRF validation
on login/logout/mutations, generic login failures and bounded account+IP throttling.
Initial throttle configuration: after five failures in 15 minutes, require a
15-minute cooldown for that account/IP bucket; no permanent lockout. Proxy identity,
privacy-preserving throttle storage and distributed atomicity need implementation
tests before exposure. Restrict password-change-required sessions to logout and
own password change. A current-password change revokes other sessions and issues
a new one only after success; admin reset revokes all sessions.
[OWASP session management](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html)
informs server-side idle/absolute expiry and token handling. Exact durations and
throttle values above are selected TinGO settings, not mandated by ISO or OWASP.

## Publication, image and location policies

The following controls are engineering choices delegated by the owner. Drafts
can be incomplete; final approval validates the whole proposed graph. Historical
content is not automatically certified by passing the SQL tests.

- Representative image: at least one approved primary photo that depicts the
  actual place or business, with provenance, license/permission evidence, credit
  and localized alt text. Do not publish a merely representative stock image as
  if it documented the location. Existing rights exclusions remain in force.
- For the upload slice, allow decoded static JPEG/PNG/WebP only, verify
  extension/MIME/signature and actual decoding, cap input at 10 MiB/40 megapixels,
  re-encode approved public derivatives, strip EXIF including GPS, use generated
  storage keys and keep originals/pending files private. Primary public variant
  target: at least 640×360 pixels, max 1600 pixels on the long edge without
  upscaling. These defaults are now implemented in the
  [private upload/rights workflow](../../features/FEAT-011-media-upload/records/media-upload-http-ui.md).
  Reject active SVG/HTML and do not fetch arbitrary remote image URLs server-side.
  [OWASP upload guidance](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html).
- Marker and arrival must pass existing provincial eligibility rules and have
  administrator-reviewed supporting evidence from an official source, verified
  business information or recorded manual check. Store source/date and verification
  times. Show the entrance rather than inventing routing from a broad centroid;
  coordinates may coincide only when evidence supports that. Business listings
  need a useful verified address/access description. No visitor location upload,
  automated geocoder subscription or fabricated accuracy claim is introduced.
- Hotel: named room types, capacity when known and explicit per-room-night or
  per-night reference quotes. Missing Shushupe tariffs and existing image/arrival
  gaps require remediation before new database-backed publication; do not change
  or claim validation of the current static deployment through this design.
- Restaurant: structured menu sections and named dishes with descriptions/prices;
  at least one highlighted dish. Store menu text in localized relational rows;
  an image/PDF of a menu is not the only accessible representation. No ordering,
  availability, stock, bookings or payments enter scope.
- Attraction: admission mode `free`, `paid` or draft-only `unknown`; paid entry
  needs reference price, audience, unit, source and checked date. Free is explicit,
  never inferred from missing data. Publication accepts verified free/paid only.

## Money semantics

Use decimal `numeric(12,2)` and serialize money as decimal strings. Numeric
quotes require currency in PEN/USD, an explicit unit (`person`, `night`,
`room_night`, `visit`, `dish`, `other`), audience and provenance. Supported price
states: `exact`, `from`, `range`, `on_request`, `unknown`; the last two have no
amount/currency and are allowed for drafts or optional extras, not as substitutes
for required published room/menu/paid-admission tariffs. Free is exact zero with
its currency when represented as a numeric quote. Show `S/` or `US$` unambiguously.
Two currencies are separately sourced references, not a conversion guarantee;
no automatic tariff selection among overlapping quote periods is enabled.

## ISO-guided quality and implementation boundary

Map required subtype completeness to functional suitability; owner scoping,
session revocation and safe media processing to security; stale-base/atomic review
to reliability; bilingual accessible menu text and recoverable expiry to interaction
capability; normalized revisions/module contracts to maintainability. Source and
coordinate evidence also use the existing ISO/IEC 25012-informed data criteria.
[ISO/IEC 25010:2023](https://www.iso.org/standard/78176.html) supplies a quality
model; it does not prescribe these schema fields, session durations or image sizes.
No certification or performance improvement is claimed.

The owner's final clarification reaffirms administrator authority; it does not
select a Node driver/migration library or production topology. Those engineering
choices and deployment resources remain for the implementation plan. Role
destinations/mobile priorities are now defined by the later extension. On 2026-10-22,
the owner confirmed that shared links open the public place directly without the
welcome/login gate and that price reports use the internal staff inbox. The optional
note remains a proposal. No dependency installation or real bootstrap is inferred.
