# Private image upload and rights review — 2026-10-23

Status: implemented and verified locally, continuing the owner-authorized catalog
workspace. Production deployment and operational erasure remain separate work.
This implements the upload policy in [owner decisions](../../../docs/02-requirements/owner-decisions.md).

## Operator and administrator workflow

Open `/workspace/`, choose **Media** in the sidebar (the upload and review workspace; it no longer sits inside **Places**).
Administrators/operators select a static JPEG, PNG or WebP, inspect the local
preview, enter attribution and permission/license evidence, and attest that the
photo depicts the place. Upload shows progress and supports cancellation. Refresh
uploads recovers a committed result after an uncertain response. Repeating the
same reservation preserves the confirmed image; it cannot replace its bytes.

The uploader can attach their processed, pending image to an incomplete draft.
Submission still requires approved rights. An administrator opens the private
image/evidence, confirms their password and explicitly approves or rejects rights.
Approval of the place proposal is a separate operation. An image becomes publicly
servable only with approved rights and a current eligible published-place link.
Withdrawing rights immediately denies subsequent public requests, including those
with an earlier ETag. It cannot erase bytes a visitor already downloaded.

Operators see only their own uploads; administrators can inspect all uploads.
Owners receive neither forms nor access to uploads/evidence. Searches match photo
credit, return at most 100 records and indicate truncation. Private evidence,
storage paths and original filenames are never included in public projections.
No remote URL is fetched: source/license links are evidence only.

## Private HTTP contract

Paths below are relative to `/api/v1/` with canonical trailing slashes. All require
an unrestricted staff session. Mutations require exact Origin, session-bound CSRF
and existing capability checks. Rights decisions require fresh administrator
reauthentication. Responses and private previews use `Cache-Control: no-store`.

| Method/path | Request and result |
| --- | --- |
| `POST manage/media-uploads/` | Exact JSON fields `id`, `credit`, `sourceUrl`, `licenseUrl`, `rightsEvidence`. Client UUID reserves an immutable attribution/evidence record; 201 plus Location/upload. Same creator/evidence/ID recovers the record. |
| `GET manage/media-uploads/?q=credit` | Optional single `q` up to 80 characters; uploads/truncated. Reads do not renew idle expiry. |
| `GET manage/media-uploads/{id}/` | Authorized upload metadata; other operators receive not_found. |
| `POST manage/media-uploads/{id}/bytes/` | Raw image bytes, matching Content-Type and X-Image-Extension; 200 upload in ready/pending-rights state. Creator-only finalization. A confirmed retry returns the existing result without replacing bytes. |
| `GET manage/media-uploads/{id}/preview/` | Creator/admin-only sanitized WebP, no-store and sandbox CSP. |
| `POST manage/media-uploads/{id}/decision/` | Exact JSON `version` (decimal string), `outcome`, `rightsConfirmed`, `reasonCode`. Approval requires explicit true/null reason; rejection uses rights_missing, wrong_place or other. Pending rights may be approved/rejected; approved rights may be withdrawn. Rejected images require a new upload. |

Upload DTO: id, version, state, rightsStatus, credit, sourceUrl, licenseUrl,
rightsEvidence, width, height, createdAt and reasonCode. Storage keys are projected
out explicitly. Unknown fields, credential-bearing links, stale versions, invalid
formats, roles and sessions fail closed. Controlled errors distinguish invalid
input/image, unsupported media, size/dimension limits, quota, timeout, conflict,
authorization and temporary availability. Writes are never retried automatically.

## Processing and storage boundaries

- Input maximum: 10 MiB and 40 million pixels. Extension/MIME/signature and actual
  decoding must agree. Active SVG/HTML, corrupt files and animation are rejected.
- Sharp runs in a separate child with sanitized environment and no database
  credentials. It auto-orients, strips EXIF/GPS/ICC, converts to sRGB and writes a
  fresh WebP. Minimum output is 640 by 360; longest edge at most 1600; no upscaling.
- HTTP body deadline: 30 seconds; decoder deadline: 15 seconds; two concurrent
  upload jobs per Node process, no waiting queue. Decoder JavaScript heap is
  limited to 128 MiB. Native-library memory needs deployment-level resource caps;
  the child process is not an OS sandbox. Distributed instances need shared
  admission/resource policy before broad exposure.
- SQL limits each creator to 100 reservations in a rolling 24 hours, including
  abandoned/invalid uploads. Existing reservation recovery still works at quota.
- Originals remain in bounded process memory and are not saved. Sanitized files
  use generated immutable `uploads/{uuid}/{sha256}.webp` keys under a private
  TINGO_MEDIA_ROOT, outside public/build roots. Reads use canonical containment
  and no-follow/type checks; writes refuse conflicting immutable objects.
- SQL rechecks creator/session/version after decoding and writing. A failed DB
  commit can leave a private orphan; filesystem and SQL are not one transaction.
  Reviewed orphan cleanup, removal/restore handling and retention operations are
  still required. Do not delete files blindly after a concurrent request fails.
- Vite denies direct `/@fs/`, raw imports and URL imports of the configured root
  (including its canonical path), managed private state and integration fixtures.
  Production must also keep this directory outside any reverse-proxy static root.

Migration `1792627200010_media_uploads.sql` adds the private reservation table and
five narrow runtime functions. The first ten migrations are unchanged. Pending
credit/evidence moves to the existing erasable media payload at finalization;
the reservation does not keep a second copy. Raw table/helper access remains
denied. Audits contain identifiers/versions, not file bytes or permission text.

The connected Node package must include installed Sharp/native dependencies,
`scripts/media/process-image.mjs` and `src/domain/catalog/media-policy.ts`, run
from the repository/package root on supported Node 24, and mount a private writable
media directory. Copying only `.cache/connected-dist` is insufficient for uploads.
The existing nginx image remains a static delivery target, without management APIs.

## Verification and remaining boundaries

```powershell
npm.cmd run check
npm.cmd test
npm.cmd run db:verify
npm.cmd run test:database-tools
node --test tests/integration/media/upload-images.test.mjs
node --test tests/integration/build/private-media-dev.test.mjs
npm.cmd run build:server
node --test tests/postgres/content-workspace.test.mjs
```

The focused HTTP tests cover authorization/CSRF/origin, exact DTOs, bounded bodies,
concurrency, immutable retry and explicit fresh versioned review. Native tests
exercise JPEG/PNG/WebP, orientation, resize, metadata removal and malformed,
animated, excessive and undersized inputs. The Vite regression checks private
filesystem/raw/URL import denial.

The disposable PostgreSQL/Chromium workflow uses synthetic accounts/photos only:
operator upload and private preview, forged-file denial, administrator rights
review, separate place approval, publication and rights withdrawal with old ETag.
It also checks cross-operator privacy, owner denials, runtime grants, quota/recovery,
no duplicate attribution/evidence, one immutable derivative, no browser errors or
external requests, and 320/360px reflow. Screenshots were visually inspected at
desktop/mobile widths; ignored evidence is in `.cache/content-workspace-integration/`.
The static UI detector reported two intentionally hidden preview images without
initial src; the browser verifies their actual local/private sources and decoded
dimensions. Neither renders a broken-image box before selection.
Never point its mutation scenarios at an owner's development or deployed database.

HTTPS/trusted ingress, cross-browser/device accessibility and production native
packaging/resource acceptance remain release prerequisites. No existing place
facts, prices, rights approvals or account passwords are fabricated or reset.
