# Entry, authentication and roles — scope addition

Status: owner-requested scope addition, 2026-10-21. Requirements capture only;
no authentication service, permissions, account storage or UI implementation is
delivered by this document. Engineering artifacts remain in English; discussion
with the owner is in Spanish by explicit request.

## Latest landing, role destinations and reporting

2026-10-23 owner adjustment: `/` opens public discovery directly; `/login/` and
`/workspace/` provide full-page account access with server session guards.
[Current requirements, flow and evidence](../data-platform/identity/access-pages.md)
supersede ACCESS-FR-001 and the earlier common modal landing below. Administrator
approval of operator changes and existing role permissions are preserved.

The [requirements extension](../data-platform/requirements/landing-dashboard-alerts.md) defines
PLATFORM-FR-017–021: common initial landing, administrator catalog/usage dashboard,
mobile operator editing, owner price-status alerts and metadata-only audit of
removed information. This supersedes older role-destination/read-only-owner gaps.
Direct public-link behavior and report channel/details await the pending answer.

## Confirmed scope and precedence

Preserve the existing public tourism experience and add an entry over the map:
a blurred map background, a login modal on the right and a `Descubre` action on
the left. Selecting `Descubre` reveals the current discovery experience without
requiring an account. Authentication uses email and password. The authenticated
roles initially requested are administrator, operator and business owner.

Latest owner correction, 2026-10-21: the administrator has absolute control.
The operator manages catalog content: adding, deleting and modifying places,
restaurants, categories and prices. This supersedes the earlier attribution of
absolute control to the operator. The business owner can sign in and send scoped price-status reports, and see which
public business page TinGO is displaying. Latest clarification: this is the
existing public page, not an unspecified set of services or statistics.
No direct business-owner catalog editing/publication permission has been requested. Account and role
administration are not granted to the operator by catalog management rights.

This addition supersedes the deferral of operator and business-owner accounts
in requirements.md (actor table, F-08 and Deferred scope), and qualifies FR-001:
ordinary entry first offers discovery or login; public exploration remains
anonymous. It does not introduce customer accounts or define administration
dashboard layouts. Current provisioning, publication and relationship rules are
defined in the owner decision record below; public card-price presentation is
not decided by adding required prices to public details.

## Requirements and planned acceptance checks

Latest owner decision: operator changes require administrator approval before
public activation; the last approved version remains visible until then. See
[approval workflow and schema implications](../data-platform/design/approval-workflow.md).
Bulk migration is deferred. No migration execution is authorized by this decision.
Further owner decisions, 2026-10-21: the administrator may approve their own
changes with authorship and approval recorded; preserve drafts without automatic
deletion and define cleanup separately later. Database-only constraint validation
does not implement these access flows.

Identifiers use the ACCESS namespace to avoid renumbering the existing baseline.
All verification below is planned, not executed.

| ID | Requirement | Acceptance criterion / planned verification |
| --- | --- | --- |
| ACCESS-FR-001 | Present a blurred map with a right-side login modal and a left-side discovery action on ordinary entry. | Fresh desktop entry shows both paths; the discovery action is labeled `Descubre` in Spanish. Inspect layout and keyboard access. Exact composition on narrow screens remains open. |
| ACCESS-FR-002 | Let visitors enter the existing discovery experience without authentication. | Selecting discovery removes the entry overlay and blur and exposes existing map, categories, cards, articles, language controls, directions and contacts. Regression-check the current public journeys. |
| ACCESS-FR-003 | Authenticate accounts using email and password. | Valid credentials establish a session; missing/invalid credentials and connection failures keep a usable form with recoverable feedback. Verify with the selected authentication implementation after its design. |
| ACCESS-FR-004 | Recognize administrator, operator and business-owner roles, with administrator having full control. | Authenticated identity resolves its assigned role through a trusted authority. The administrator can perform catalog operations and administer accounts and roles; operator catalog rights alone grant no account or role administration. Provisioning/session policies and role destinations are selected; responsive/focus specifications remain design work. |
| ACCESS-FR-005 | Add access flows without removing existing public functionality. | Existing place links, bilingual content, discovery and location behavior remain covered by regression checks. Whether direct links encounter the entry overlay is an open UX decision. |
| ACCESS-FR-006 | Allow the operator to add, delete and modify catalog content, including places, restaurants, categories and prices. | An authenticated operator can perform each confirmed catalog operation on valid records. Check invalid inputs, referenced-category deletion and failed-save recovery after their rules are defined. Activation requires administrator approval; removal proposes withdrawal and there is no hard-delete route. |
| ACCESS-FR-007 | Allow business owners to sign in and identify/open the public page TinGO displays for their business. | The owner view resolves the signed-in account's assigned business and its published place page(s), using the same localized public URLs and content as anonymous visitors. No editing, draft preview or unrelated private business data is granted. Operator-proposed/admin-approved assignments follow confirmed one-owner-per-business cardinality. |
| ACCESS-FR-008 | Require administrator approval of operator changes; permit an administrator to submit and approve their own changes with attribution. | Pending/rejected changes never replace approved public content. Approval records author, submitter, reviewer and decision time separately, even for self-approval; stale bases and invalid content still fail. Backend acceptance is planned. |
| ACCESS-FR-009 | Retain drafts without automatic deletion; define any cleanup policy separately. | No TTL or automatic cleanup removes draft requests or reserved identities; no hard-delete route is exposed initially. Removing a draft member does not delete the request or release its identity. Backend acceptance is planned. |

## Confirmed continuation — provisioning, relationships and publication

The [owner decision record](../data-platform/requirements/owner-decisions.md) defines PLATFORM-FR-010
through PLATFORM-FR-016 and delegated session/image/location policies. First
administrator is created directly in the database; administrators create operators
and owners. Operators propose owner/business and place/business relationships for
administrator activation. Each business has at most one active owner; an owner
may own several businesses. Administrator has all application capabilities.

Publication requires name/image/relevant content: room prices for hotels, text
menu and highlighted dishes for restaurants, and explicit admission information
and prices when charged for attractions. Currency support is PEN/USD independently
of locale; missing tariffs are not auto-converted or invented. Selected sessions
expire after 30 minutes idle/8 hours absolute. These rules supersede earlier open
provisioning/cardinality/publication wording in this document.

## Domain concepts and rules

| Concept | Responsibility / confirmed boundary |
| --- | --- |
| Visitor | Can choose anonymous public discovery; no visitor account is required. |
| Account | Authenticated identity using email and password; administrators provision accounts; bootstrap/reset/session rules are selected. |
| Role | Administrator has full control; operator can add/delete/modify catalog content and prices; business owner can identify/open their business's public page. Multiple-role assignment remains undecided. |
| Session | Represents authenticated access; 30-minute idle/8-hour absolute expiry, revocation and reauthentication follow selected policy. |
| Business ownership | Association needed to scope owner-specific consultation. Operator proposes assignments for administrator approval; one current owner per business, many businesses per owner. Public contact details do not establish ownership. |

Business owner is the account role; place, business, provider and account are
distinct concepts. Current owner/place/business cardinalities and reviewed
assignments follow the owner decision record. Public contacts do not prove ownership.

Proposed implementation invariants: enforce permissions at the trusted server
boundary for every protected operation; visual blur is a presentation effect,
not authorization. Never accept a client-selected role as proof of permission.
Credential storage and session handling follow the selected identity design;
implementation and acceptance checks remain pending. The owner selected
PostgreSQL on 2026-10-21; the detailed
[data platform proposal](../data-platform/README.md) covers persistence, contracts,
DFDs, quality controls and the integration plan. No hosted provider is selected.

## Entry flow

```mermaid
flowchart TD
  E[Ordinary entry: blurred map] --> D[Descubre on the left]
  E --> L[Login modal on the right]
  D --> P[Current public discovery without an account]
  L --> C[Submit email and password]
  C --> V{Authentication result}
  V -->|Invalid or unavailable| R[Recoverable feedback and retry]
  R --> L
  V -->|Valid| A[Resolve trusted account role]
  A --> T[Admin dashboard / operator catalog / owner business pages and price reports]
```

Proposed UX details for review: prevent interaction with the obscured map while
entry is active; keep login and discovery reachable by keyboard; use visible
field labels and password-manager compatible inputs; provide loading and error
feedback; adapt both entry options to small screens. A single accessible entry
dialog containing both paths could accommodate the requested modal behavior;
the exact focus and dismissal contract has not been approved.

## Remaining requirements and design work

The ordinary landing and role tasks are defined in the latest extension.
Direct shared-link behavior and internal price-report receiver/optional detail
await the pending clarification. Quality targets are selected under delegation;
responsive/focus specifications and actual host/content/device evidence remain
design/verification work. Metadata-only removal is a confirmed requirement that
the current revision schema cannot yet implement. Submitted-request cancellation
stays an optional later refinement.

See the [requirements closure review](../data-platform/requirements/requirements-review.md) for
confirmed rules versus remaining entry/role UX, freshness/privacy and operating
acceptance decisions. Backend foundation can proceed from the selected policies;
responsive/focus flows need UX definition before access UI implementation.
