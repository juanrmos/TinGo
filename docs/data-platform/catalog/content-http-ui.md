# Catalog content HTTP and workspace — 2026-10-23

## Application closure continuation — 2026-10-25

Administrator review now includes a safe-text before/after comparison for every
category/place member, satisfying the explicit old/new-value part of
PLATFORM-FR-011. Normalized rows match stable IDs and locale/foreign-key identities,
not incidental array position; decimals remain exact strings. Existing public
values are accepted only when the protected live-read identity/public ID and head
version match the submitted member's base. New entries compare against absence;
withdrawals clearly compare against removal from publication, not permanent erasure.

Unavailable or stale bases block the approval action while preserving rejection.
Retry is read-only. Closing/changing the request invalidates pending comparison
callbacks and clears private rendered values. PostgreSQL still repeats current
authority/version/publication checks on decision; this UI comparison never grants
permission or bypasses a race. No migration or new HTTP endpoint is introduced.

Evidence: [comparison unit/client cases](../../../tests/unit/catalog/content-comparison.test.mjs)
and the extended [real PostgreSQL/browser content workflow](../../../tests/browser/content-management-browser.py).
The workflow verifies exact old/new values, safe markup, stale/unavailable-base
approval denial, rejection availability, mobile reflow and late-response cleanup.
Current full-suite outcome and remaining functional gates are in the
[application readiness matrix](../../quality/application-readiness.md).

## Initial implementation checkpoint

Status: owner-authorized continuation after separate public/account pages.
Implements the next catalog editing/review increment over the existing content
service, typed revision storage and atomic administrator approval. No production
deployment or account reset is included.

## Scope and acceptance

- Unrestricted administrators/operators open Catalog content from `/workspace/`.
  Owners receive no content forms and cannot call the private endpoints.
- Search/select existing live categories and places without entering logical IDs.
  Create categories/places, group changes in a proposal, explicitly save drafts,
  submit, inspect every saved member and approve/reject as an administrator.
  Propose withdrawal without changing the public head until approval.
- Edit Spanish/English text, reference/entrance coordinates and actual verification
  dates, contacts, approved media and alt text, sources, hotel rooms/stay facts,
  restaurant menu sections/dishes, admission prices, currencies and service facts.
  The editor clones the whole snapshot and preserves fields/children not changed.
  Removing an item explicitly removes its related translations/quotes.
- Unsaved state survives switching members/search within the open workspace.
  Saving validates the active form; the service/SQL validates the complete set.
  Incomplete publication facts can remain drafts. Leaving the page clears private
  state and warns about unsaved work; no credentials or drafts use Web Storage.
- Submissions are read-only. Administrator review requires recent password
  confirmation and a separate explicit decision over the saved/submitted versions.
  Reauthentication never replays a decision. Operators cannot approve themselves.
- Concurrent saves/stale public bases require explicit reload/review. Uncertain
  writes are not replayed automatically. A failed creation can be found by
  refreshing the proposal list. Mixed ownership/content proposals are not edited
  or reviewed in this UI, preventing hidden assignment changes from being approved.

The subsequent [private image workflow](media-upload-http-ui.md) provides uploads,
processing and explicit administrator rights review. Processed pending images can
be attached to drafts; submission requires approved rights. Existing reference records retain their missing arrival verification
and unknown prices; editing one never fabricates those facts. The local bootstrap
exception does not bypass normal submission/approval checks for later edits.

## Private HTTP contract

All paths below are under `/api/v1/`, have a canonical trailing slash, use the
existing Secure/HttpOnly session and `Cache-Control: no-store`. Mutations require
the existing exact Origin and session-bound CSRF token. Role/capability is checked
before processing a write and again by the database transaction.

| Method and path | Request | Result |
| --- | --- | --- |
| `GET manage/catalog/?q=TEXT` | Optional one `q`, at most 80 characters | Bounded category/place/business/media/source/proposal choices; each collection at most 100, with a truthful truncation flag. Literal case-insensitive search, not SQL wildcards. |
| `GET manage/catalog/{category\|place}/{id}/` | UUID identity | Current immutable head snapshot and exact base version; never a never-published or redacted payload. |
| `POST manage/content-sources/` | `{url,title}` | Registered/deduplicated immutable source reference; public content is unchanged. No server URL fetch. |
| `POST manage/content-requests/` | `{}` | Server-created request envelope, `201` and Location. |
| `GET manage/content-requests/{id}/` | UUID | Explicit typed content DTO. Operators can read their own requests; administrators can review all. |
| `PUT manage/content-requests/{id}/members/` | `{version,categories,places}` | Full typed member set saved with exact optimistic version. Existing ownership members are preserved by SQL. |
| `POST manage/content-requests/{id}/submission/` | `{version}` | Frozen submitted version after full publication validation. |
| `POST manage/content-requests/{id}/decision/` | `{version,submittedVersion,outcome,reasonCode}` | Administrator-only atomic approval/rejection after exact reviewed-version comparison and revalidation. |

Members use the existing `entityId/publicId/baseHeadVersion/action/snapshot`
contract; the UI generates stable draft identities without exposing ID fields.
Category/place snapshots have an explicit field allowlist at the HTTP boundary;
unknown actor, registry, storage or nested fields are rejected. Responses allowlist
fields again. Media choices expose IDs/credit/dimensions, never storage keys or
private rights evidence. Metadata lists show live entries, while request metadata
is author-scoped for operators. Search/lookup reads do not renew session idleness.

Standard errors remain: `401` for missing/expired sessions, `403` for role/CSRF/
origin/assurance denials, `409` for optimistic/stale conflicts, `422` for invalid
input/publication/dependencies, and sanitized `503` for unavailable service.
Content-member bodies are limited to 256 KiB, other private bodies remain 8 KiB;
the existing five-second read deadline remains. No body/secret is logged.

## Persistence and permissions

Migration `1792627200009_catalog_workspace.sql` adds a passive staff reader,
bounded workspace projection, current-head lookup and immutable source
registration. The first nine migrations retain their checksums. Runtime receives
EXECUTE only on the three public management entry points; the helper and raw
private tables remain denied. Source registration uses the existing ordered
actor/advisory-lock transaction and records a metadata-only audit event.
The original content services and SQL continue to own snapshots, logical ID
lineage, freezes, base validation, publication policy and all-or-nothing activation.

Modules follow the repository guide: application workspace contract/service,
PostgreSQL adapter, server content HTTP projection, browser HTTP client, catalog
editor/controller and rendered catalog markup. Private forms are absent from
public pages; the public client chunk does not import management behavior.

## Verification and limits

Executed: TypeScript, 135 default unit/HTTP tests, ten migration checksums/snapshot,
eight database artifact tests, static release tests and connected build.
Five new HTTP tests cover projected data, typed writes, frozen review, roles,
restricted/anonymous sessions, Origin/CSRF/proxy checks, exact fields, body bounds,
queries, unsafe source URLs and no automatic mutation replay.

`node --test tests/postgres/content-workspace.test.mjs` creates only its own
disposable PostgreSQL container and built-server process. Real restricted runtime
checks cover metadata search, passive session expiry, private table/helper denial,
source deduplication and safe projections. Its real Chromium journey verifies
draft privacy → frozen submission → denied operator approval → explicit admin
approval → bilingual public pages, plus source/image selection, escaped content,
owner denial, hotel child-snapshot preservation and 320/360/1440px layouts. It
does not use the owner's accounts. Container/server/browser are removed/stopped.
Evidence/screenshots are in ignored `.cache/content-workspace-integration/`.
Screenshots were visually inspected; the mechanical UI detector returned no findings.

No production proxy/HTTPS acceptance, cross-browser certification, media upload,
owner-specific page lookup, dashboards/metrics or operational erasure is claimed.
