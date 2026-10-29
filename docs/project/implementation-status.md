# Implementation status and traceability — 2026-10-28

## Workspace translations — 2026-10-29

| Requirement | Implementation | Evidence |
| --- | --- | --- |
| WORKSPACE-I18N-001 Spanish default and persistent es/en selector (`tingo.workspace.locale`) | `src/i18n/workspace-locale.ts`, `src/ui/settings/workspace-language.ts`, Settings component | [Unit](../../tests/unit/i18n/workspace-language.test.mjs), [browser](../../tests/browser/workspace-language-browser.py) |
| WORKSPACE-I18N-002 Every workspace text, error code and state keyed; identical keys/parameters | `src/i18n/workspace-*.json`, components and controllers | Parity and key-usage unit tests |
| WORKSPACE-I18N-003 Language change preserves values, drafts, focus and pending requests | Data-attribute re-render, no refetch | Browser scenario |

Verified locally on 2026-10-29: `npm run check`; `npm test` (244 pass, no failures; one
skipped); `npm run build:server`; against the isolated access fixture `access-entry`,
`account-management`, `workspace-layout`, `ownership-management` and the new
`workspace-language-browser.py` (Spanish default, persistence, three roles, preserved form values/
focus/dirty state, an in-flight request completing once, localized errors/dates/numbers,
320-1440px fit; no page errors or external requests).

Also run: the disposable PostgreSQL harness (`npm run test:integration:database`, content workspace
file) passes with the real Chromium scripts `admin-dashboard`, `management-directory`,
`content-management`, `media-management`, `owner-businesses` and `price-reports`, which exercise the
content editor, comparison and image views in Spanish-pinned-to-English mode. Its
`removal-execution` file failed with a Windows `EPERM` while renaming a backup directory
(`tools/database/backup.mjs`), unrelated to this change, and the shared-resource cases then failed
as a cascade; they passed in an earlier run of the same session.

Not run: `local-development` and `trusted-ingress` browser scripts (only pinned to English),
`test:application` and container suites. Language is changed from Settings; leaving a task for
Settings keeps its existing unsaved-change confirmation. Untranslated data and browser/server text
are listed in the [workspace translations guide](../frontend/workspace/workspace-i18n.md).

## Keyboard focus continuation - 2026-10-28

Corrected reproduced catalog focus loss after asynchronous controls were disabled
or forms replaced (UX-ISSUE-003). Search/error recovery retains its initiating
control; proposal transitions and review unlock have explicit focus destinations.
Draft-member removal keeps keyboard position in the remaining changes, with a
heading fallback. A held-response regression verifies that completion does not
steal focus from deliberate navigation elsewhere.

TypeScript, connected build, 235 unit/HTTP tests (one skip) and the complete
disposable PostgreSQL/Chromium workspace harness pass. The new search-focus
assertion failed before correction. Refreshed administrator 360px and draft mobile
screenshots were inspected. See the [scope and evidence](../data-platform/catalog/content-http-ui.md#keyboard-focus-continuation---2026-10-28).
CAT-ACCEPT-02 remains partial; managed authentication, actual screen readers,
native zoom/devices/other engines and field performance remain open. The previous
performance report describes its previous measured build; this increment did not
remeasure it. No managed account/data changes or full application acceptance
rerun. This continuation is uncommitted/unpushed on
`feature/workspace-frontend-refinement`, after committed `9b6a8b2`.

## Source delivery on Git Flow feature branch - 2026-10-27

The owner requested a feature branch based on the verified remote develop tip
and implementation-scoped commits. After `git fetch origin --prune`, local
`develop` and `origin/develop` both resolved to
`9978c7a7e3085bbeb3e5d978129594065342252c` (zero commits ahead/behind).
Created `feature/workspace-frontend-refinement` directly from that tip, preserving
the working implementation and leaving `develop` unchanged.

| Commit | Scope |
| --- | --- |
| `a19c0cf` | Frontend refinement and ISO quality skills, provenance and agent routing |
| `2a8cfbb` | Role navigation, responsive workspace/account navbar and browser fixtures |
| `0c5b9e2` | Catalog presentation, scoped tokens and accessible control corrections |
| `df727cb` | Startup layout stability and opt-in authenticated mobile performance lab |

The containing documentation commit records this delivery and its remaining
acceptance limits. Earlier uncommitted statements below describe historical
checkpoints; the implementation is now committed on this feature branch.
TypeScript and 235 unit/HTTP tests pass again (one skip). All source/build hashes
in the successful final five-run performance report still match the committed
implementation, preserving its documented build/PostgreSQL/Chromium evidence.
No new runtime source change required repeating those integration runs.
Manual/device/field-performance acceptance remains open. No push, merge,
deployment or real account/database mutation is included in this delivery.

## Authenticated catalog performance checkpoint - 2026-10-27

Added an opt-in five-run mobile lab through the disposable workspace harness
(`TINGO_CATALOG_PERFORMANCE=1`). Measured navbar/session and overview-message
shifts, then reserved their layout space. CLS fell from 0.24318 to 0.06248 in all
five samples; final workspace LCP is 1460-1476ms and maximum observed Event Timing
is 40-48ms under 360x800, 1.6Mbps/750kbps, 150ms latency and 4x CPU slowdown.
This is lab evidence, not field INP or target-host/device acceptance.

TypeScript, connected build, 235 unit/HTTP tests (one skip), five final measurements
and the complete PostgreSQL/Chromium workspace harness pass. Final measured
source/build hashes match; the 360px catalog screenshot was inspected.
See [commands, samples and limits](../data-platform/catalog/content-http-ui.md#catalog-performance-continuation---2026-10-27).
CAT-ACCEPT-05 is now partial with reproducible lab evidence; CAT-ACCEPT-01/02/03
remain open for managed authentication and manual/device acceptance. Preserve
managed accounts/data. No dependencies, commit, push, deployment or full application
acceptance rerun. Earlier checkpoints retain their original dated scope.

## Accessibility correction checkpoint - 2026-10-27

Corrected two measured defects: shared control borders now provide 3.921:1
against white, and the keyboard bypass link paints above the sticky navbar.
The bypass regression failed before correction and passes afterward; five
rendered catalog controls pass border/text contrast assertions. Targeted search
keyboard focus passes forced-colors/reduced-motion emulation. The refreshed
360px administrator screenshot was inspected.

TypeScript, 235 unit/HTTP tests (one skip), connected build and the complete
disposable PostgreSQL/Chromium workspace harness pass after correction.
See [findings and evidence](../data-platform/catalog/content-http-ui.md#accessibility-corrections---2026-10-27).
CAT-ACCEPT-02/03 remain partial for exhaustive states, screen readers, native zoom
and actual devices/engines; CAT-ACCEPT-01/05 remain open. Preserve managed accounts
and data. Work remains uncommitted/unpushed, with no deployment or full application
acceptance rerun. Earlier checkpoints retain their dated scope.

## Catalog token checkpoint - 2026-10-27

Completed CAT-ACCEPT-04 / T07 locally: catalog spacing, typography and repeated
control dimensions now use scoped tokens with existing workspace spacing reuse.
TypeScript, 235 unit/HTTP tests (one skip), connected build and the disposable
PostgreSQL/Chromium workspace harness pass. A synthetic computed-style probe
found no differences on 73 elements at eight widths from 320 to 1440px; the
refreshed 360px administrator screenshot was inspected.
See [catalog continuation evidence](../data-platform/catalog/content-http-ui.md#token-consolidation-continuation---2026-10-27).

Next: CAT-ACCEPT-01/02/03 require managed authenticated, assistive-technology and
native/device acceptance; CAT-ACCEPT-05 requires representative measured Web
Vitals. Preserve existing accounts/data and do not run fixture resets on the
managed server. This increment remains uncommitted/unpushed, with no deployment
or full application acceptance rerun. Earlier checkpoints retain dated limits.

## Current frontend checkpoint - 2026-10-27

Catalog content presentation, accessible action names, search feedback, list
scrolling, state badges and time-zone assistance are implemented in the working
tree. API contracts, domain/publication rules, date conversion and migrations
were not changed. This checkpoint is uncommitted/unpushed and is separate from
the earlier erasure delivery recorded below.

See the [T00-T08 task traceability and acceptance backlog](../data-platform/catalog/content-http-ui.md#task-traceability)
for completed work, partial tasks, source/test links and evidence limits.
T00, T07 and T08 remain partial. TypeScript/build passed; unit/HTTP results were
235 passes and one skip; the disposable PostgreSQL/Chromium workspace harness
passed. No full application acceptance rerun or deployment is claimed.


## Current local delivery: partial and literal erasure committed

Owner-requested implementation commit `5a14772` saves reviewed scalar/category,
contact, price, menu and snapshot-path literal erasure, five additive migrations,
opaque recovery coverage, tests and operating contracts on
`feature/partial-catalog-erasure`. The containing documentation commit records
delivery. Earlier uncommitted states below are historical; no push/merge/deployment
was requested or performed.

All 340 input hashes still match the passed twelve-stage application run; broad
SQL, twenty-three migration checksums/snapshot and staged whitespace/source-copy
checks pass. See the [handoff](session-handoff.md) for timestamps and prerequisites.
Nontext/standalone/unlinked-note/external-copy scopes and manual/operational
acceptance remain open. No real data or managed local database was changed.

## Current working implementation: reviewed snapshot-path literals

The same feature now includes migration twenty-three with bounded text-source
paths and explicit single-place/group literal coverage. Embedded/cross-field
copies derive opaque snapshot targets; all affected approved heads must be clean
or withdrawn. Matching place public IDs refuse preparation pending whole-place
coverage. Every affected place receives unknown-draft restore protection, without
retained literals or hashes. All twenty-two prior migration entries remain intact.

All twelve application stages pass with 154 unit/81 HTTP passes, one POSIX skip,
fourteen actual recovery cases and all 340 input hashes matching. Twenty-three
migration checksums/snapshot, eight artifact tests and broad SQL/lifecycle/role
verification pass. Final timestamps and evidence limits are tracked in the
[handoff](session-handoff.md).
See the [literal contract](../data-platform/catalog/literal-removal.md). Nontext,
standalone-resource/category, unlinked-note and external-copy coverage remains
partial. Changes remain uncommitted/unpushed, with no real erasure, managed-local
migration or deployment.

## Current working implementation: reviewed source-menu erasure

The same owner-authorized feature now includes migration twenty-two and `menu`
source-revision selection. Source section/dish/child-quote identities and exact
section/dish names/features cover structural reuse and textual copies across menu
fields/locales within one place. Clean approved replacements and unrelated menus
survive. Existing opaque restore coverage, unknown-draft fences and later whole-place
composition apply; all twenty-one prior migration entries and runtime grants remain.

All twelve application stages pass with 153 unit/81 HTTP passes, one POSIX skip,
twelve actual removal/recovery cases and all 339 input hashes matching. Twenty-two
migration checksums/snapshot, eight artifact tests and broad SQL/lifecycle/role
verification pass. Final timestamps and evidence limits are tracked in the
[handoff](session-handoff.md). See the
[menu contract](../data-platform/catalog/menu-removal.md). Arbitrary paths and
unrelated literal copies remain partial. All changes remain uncommitted/unpushed,
with no real erasure, managed-local migration or deployment.

## Current working implementation: reviewed numeric-price erasure

The same owner-authorized feature now includes migration twenty-one and PEN/USD
source-revision amount sets grouped by charging unit. Matching numeric bounds
cover quote/item aliases, audience/order and min/max movement within the same
place/currency/unit. Clean approved replacements and other currency/unit/place
copies remain. Existing opaque restore coverage and unknown-draft gates apply;
the preceding twenty migration entries and runtime grants remain unchanged.

All twelve application stages pass with 153 unit/81 HTTP passes, one POSIX skip,
eleven actual erasure/recovery cases and all 338 input hashes matching. Twenty-one
migration checksums/snapshot, eight artifact tests and broad SQL/lifecycle/role
verification pass. Final timestamps and evidence limits are recorded in the
[handoff](session-handoff.md). See the [price contract](../data-platform/catalog/price-removal.md).
Menus, arbitrary paths and unrelated literal copies remain partial. All changes
are uncommitted/unpushed, with no real erasure, managed-local migration or deployment.

## Current working implementation: reviewed phone/WhatsApp erasure

The same owner-authorized feature now includes migration twenty and reviewed
contact-number sets. Source channel/revision selection covers matching numbers
in either channel of the same place, independently of IDs/order, while preserving
the clean approved replacement and unrelated contacts. Existing opaque recovery
coverage, unknown-draft fences and later whole-place composition apply unchanged.
The previous nineteen migrations and runtime grants remain unchanged.

All twelve application stages pass with 153 unit/81 HTTP passes, one POSIX skip,
nine actual erasure/recovery cases and all 337 input hashes matching. Twenty
migration checksums/snapshot, eight artifact tests and broad SQL/lifecycle/role
verification pass. Final timestamps and evidence limits are recorded in the
[handoff](session-handoff.md).
See the [contact contract](../data-platform/catalog/contact-removal.md). Prices,
menus, arbitrary paths and unrelated literal copies remain partial. Work stays
uncommitted and unpushed, with no real data, managed-local migration or deployment.

## Current working implementation: bounded scalar/category erasure

Owner-authorized work continues on `feature/partial-catalog-erasure` from merged
`develop` at `a33f0a6`. Migration nineteen adds exact address/localized-text
snapshot selection and grouped category retirement to offline removal/replay.
Opaque scalar scope and retained-revision markers reject unknown older backup
drafts while preserving clean approved replacements. Previous migration hashes
and runtime grants remain unchanged; no HTTP mutation or dependency was added.

All twelve application stages pass with 153 unit and 81 HTTP passes, one POSIX
skip and seven actual disposable erasure/recovery cases. All 336 recorded inputs
match. Nineteen migration artifacts and the broad SQL/lifecycle/role/workflow run
pass; final timestamps and evidence limits are in the [handoff](session-handoff.md).
Work remains uncommitted and unpushed, with no real
erasure, managed-local migration, AWS change or deployment. See the
[bounded selector contract](../data-platform/catalog/scalar-category-removal.md)
for requirements and remaining contact/price/menu/arbitrary-field/literal-copy
coverage. Full PLATFORM-FR-021 and the manual/operational gates remain partial.

## Current integrated checkpoint

Verified origin after publication: PR #48 merged the shared-resource feature
through `ce38d18` into `develop` at `48560ab`. The integrated implementation and
delivery commits are `8b9ea54` and `379c6e3`. This documentation follow-up is on
`docs/shared-resource-handoff`, based on that updated develop. Earlier feature
branch and no-push/no-merge statements below are historical checkpoints.

The [current handoff](session-handoff.md) records the ordered resumption steps,
test timestamps/prerequisites, local evidence limits and preserved private state.
Shared media/source/business removal is delivered; scalar/category/literal-copy
coverage remains partial. Device/accessibility/performance, editorial evidence
and operational recovery/deployment gates stay open in the
[readiness matrix](../quality/application-readiness.md). No production deployment
or real data erasure follows from the merge.

## GitFlow publication branch

After PR #47 merged the previous storage branch, created
`feature/shared-resource-erasure` from `origin/develop` at `3565b24` for the
owner-requested publication. Replayed the two new commits as `8b9ea54` and
`379c6e3`; their combined tree matches `2183d4d` exactly. Continue on this feature
branch with `develop` as the integration target. No merge or deployment is part
of publication. The earlier branch/delivery checkpoints below are historical.

## Current local delivery: bounded shared-resource removal

Implemented reviewed shared media/source/business erasure in migration eighteen
and the existing offline workflow. Every affected current head must belong to
the approved replacement/withdrawal group. Derived historical/draft snapshots
and related notes are erased while clean publications, identifiers and retained
resources remain usable. New references to removed resources are denied. A later
whole-place operation composes with earlier partial redaction and restore replay.

Four actual PostgreSQL/recovery cases pass, including dumps both before and after
replacement, unrelated-place survival, private absence, alias/incomplete review
denial and composed removal. The 12-stage application acceptance has passed; broad
SQL/migration/role/workflow verification also passes after synchronizing migration
fixture counts and failure versions. See [handoff](session-handoff.md) and the
[operating contract](../data-platform/catalog/removal-execution-runbook.md).
The owner-requested implementation commit is `6901d04` on the existing branch;
the containing documentation commit records delivery. No push, real database,
AWS or deployment change. Generic scalar/category/literal-copy scope remains partial, with manual
and operational gates preserved in the [readiness matrix](../quality/application-readiness.md).

## Pushed checkpoint and continuation

All implementation/delivery commits through `778ae84` were pushed at the owner's
request to `origin/feature/durable-storage-operations`; local and remote-tracking
HEAD matched with a clean working tree. This documentation follow-up records the
next-session entry point. Earlier uncommitted/local-only/no-push statements below
are historical. No PR, merge, deployment or live AWS setup was performed.
Resume with the [handoff](session-handoff.md) and [requirement matrix](../quality/application-readiness.md):
shared/partial permanent erasure and its unit/integration/recovery proof remain
the next functional priority; native/manual and operational acceptance stays open.

## Latest local delivery

The owner-requested commits now save the pending S3 transport as `0a72ea1`,
functional/application acceptance as `e83b474`, and the 18 standardized skill
headers as `ac61017`. The containing documentation commit closes traceability.
All previously verified application input hashes still match; the successful
12-stage acceptance and broad PostgreSQL evidence below remain applicable.
Skills are YAML-validated with instruction bodies preserved. No push, merge,
real S3 setup or deployment. Earlier uncommitted statements are historical;
functional and manual/operational gaps remain in the
[current readiness matrix](../quality/application-readiness.md).

## Current priority: application verification and functional closure

The owner prioritizes software requirements and unit/integration checks over
further infrastructure features. The [current requirement matrix](../quality/application-readiness.md)
links implemented, partial, superseded and manual/operational acceptance scopes.
Do not infer complete implementation from the historical feature list below.

Implemented exact before/after administrator content review with protected
base-version checks, failed/stale comparison approval denial, safe text and
late-response cleanup. Also render restaurant menu/highlights and known room
capacity in the bilingual connected public page. New unit/client and actual
PostgreSQL/browser/HTML checks cover those concrete gaps without a migration.

`npm.cmd run test:application` passes all 12 stages with matching input hashes:
150 unit-directory cases and 81 HTTP cases pass, one POSIX case is skipped;
native media, 17 migration hashes/eight artifacts, release/content builds, ten
public browser suites, actual private workflows and database recovery/replay pass.
Source remains uncommitted alongside the preserved S3 increment; no push/deploy.
The separate broad SQL suite also passes 96 SQL/two races, eight lifecycle,
16 role, 12 identity, 12 account, 17 ownership, 18 content, seven public and 24
private HTTP cases against the current build; its owned containers are removed.
Shared/partial permanent erasure remains the next functional gap. Native devices,
accessibility/performance, real editorial evidence and off-host/deployment
acceptance remain open; the system is not declared fully accepted or released.

## Latest continuation: retained off-host S3 transfer contract

Owner-delegated destination choice is Amazon S3 Standard, versioning and Object
Lock. New offline upload/download commands use checksummed conditional writes,
explicit owner/profile/HTTPS, GOVERNANCE retention and full version-pinned readback
before a final receipt. Download trusts a separately retained checkpoint and
authenticates the encrypted package before local publication. A scoped IAM
template denies deletion and retention bypass. See [runbook](../deployment/off-host-backups.md).

TypeScript, connected build and 222 Windows default tests pass (one POSIX skip);
37 restricted networkless Linux cases pass. S3 contract tests use an injected
backend; no AWS CLI or live remote acceptance was available. Source is uncommitted
after local delivery commits `394b5d9` and `4d75377`. Independent current-ledger
encryption/retention, real AWS setup/acceptance, host schedules/alerts and deployed
device/recovery review remain open. No push, paid resource or deployment.

## Source delivery checkpoint

Encrypted bundle export/recovery and its tests/operating contract are committed
locally as `394b5d9`; the containing documentation commit records delivery.
The owner authorized continued implementation. No push, merge or deployment.
Earlier uncommitted statements below describe the implementation checkpoint.

## Latest continuation: encrypted backup export and isolated recovery

The storage branch adds authenticated encrypted bundle export, read-only
verification after transport and recovery into a fresh empty private root.
No database credentials are required; no database restore runs automatically.
Per-package keys derive from a separately protected random key; current removal
history remains independent. See [contract](../deployment/encrypted-backups.md).

TypeScript, 211 Windows default tests (one POSIX case skipped), 26 Linux
backup/retention/encryption cases, actual PostgreSQL encryption/recovery/restore/
removal replay, 17 migration checksums, eight artifact tests and connected build
pass. Source remains uncommitted. Real off-host transfer/retention, independent
ledger/key custody, host scheduler/alerts and deployed/device acceptance remain
pending. No real backup, remote expiry, scheduler activation, push or deployment.

## Latest delivery: storage and backup operations committed

The owner's commit request is delivered locally on the existing storage branch:
`be58f5a` contains private storage startup/persistence; `b553671` contains
coordinated snapshot/media backups and restore validation; `5e8cd3f` contains
reviewed retention/expiry and check-only scheduler templates. The containing
documentation commit records contracts and delivery evidence. Exact staged trees
pass TypeScript and 186/194/203 default tests; prior integration/build evidence
remains applicable. Earlier uncommitted entries are historical checkpoints.

No push, merge, deployment, real backup/expiry or scheduler activation occurred.
Encrypted off-host retention and destination operational/device acceptance remain
pending; see the [delivery handoff](session-handoff.md).

## Latest continuation: backup retention and periodic checking

The storage feature branch now implements bounded retention/freshness/holds,
read-only backup health checking, exact reviewed plans and journaled resumable
expiry. It preserves configured recovery points and never recursively deletes
caller-selected paths. Pending expiry blocks creation. Optional check-only Linux
service/timer templates remain uninstalled. See [retention contract](../deployment/backup-retention.md).

TypeScript/203 tests, 17 backup/retention cases in Linux, actual PostgreSQL
snapshot/restore/removal, 17 migration hashes, eight artifacts and connected build
pass. No production expiry, scheduling, dependency download, commit/push or
deployment occurred. Native scheduler/alerts, encrypted off-host copies/retention,
deployed restore drills and device/PWA acceptance remain pending.

## Latest continuation: coordinated offline recovery units

`tools/database/backup.mjs` creates/validates private PostgreSQL custom-dump/media
bundles from an exported snapshot with explicit stopped writers. Integrity,
dataset binding, retained media and unchanged current removal coverage gate
publication. The independent ledger remains outside backups; current-ledger
replay gates actual recovery. See [contract](../deployment/coordinated-backups.md).

TypeScript/194 tests, seventeen migration hashes, eight artifact checks and the
connected build pass. A real restricted-login PostgreSQL snapshot/dump restores
into fresh DB/media destinations and newer removal replay prevents resurrection.
All fixture state is removed. This remains uncommitted on the storage feature
branch. No real backup, account change, deployment or scheduling occurred.
Encrypted off-host retention/expiry, operational automation and deployed/device
acceptance remain pending. Earlier storage evidence below remains applicable.

## Latest continuation: dataset-bound storage startup

On `feature/durable-storage-operations`, based on updated `develop` at `5019e56`
(PR #45), the normal connected entry now optionally verifies separate private
dataset-bound media/ledger stores and actual media writes before listening.
It reuses existing ledger/media contracts; no provisioning, erasure, migrations
or credential changes run at startup. See [storage contract](../deployment/persistent-storage.md).

TypeScript/186 default tests and four ingress build/TLS/browser results pass.
Eight Linux container results cover named-volume retention across application
replacement, read-only ledger, unsafe-mount refusal and existing authenticated
database/TLS/native-image/outage behavior. Source is uncommitted; no push or
deployment. Independent off-host durability, coordinated backups/retention,
restore acceptance, operational schedules and native devices remain pending.

## Latest source delivery: committed PWA and connected runtime

The owner's commit request is delivered locally on `feature/pwa-foundation`:
`4c51224` contains the public PWA/static packaging; `011b36e` contains checked
ingress, the connected image, mounted credentials and verified PostgreSQL TLS.
The containing documentation commit records the implementation/runbooks and
closure. Exact staged source trees pass TypeScript and 169/181 default tests;
the executed integration/build/container evidence is retained in the owning docs.
Earlier uncommitted statements below describe implementation checkpoints.

No source push, merge, image publication, deployment, managed migration or real
credential change. Environment-specific storage/backup/removal scheduling and
deployed trust/device acceptance remain pending.

## Latest local implementation: runtime files and database CA trust

[Runtime file inputs](../deployment/runtime-secrets.md) now resolve DB URL,
auth secret and CA from protected absolute regular-file mounts before startup.
Conflicting/malformed inputs fail privately. Explicit PostgreSQL CA enables
verified TLS, including loopback, without URL overrides or global trust changes.

TypeScript/181 tests and seven actual Linux container results pass. The TLS-only
PostgreSQL fixture proves encrypted restricted sessions, specific wrong CA/name
and non-TLS refusal, mounted credentials absent from the initial container env,
native Chromium login/session/SSR/logout and existing image/outage checks. Four
host ingress results pass. This continues the same uncommitted PWA branch.
Deployed secret distribution/rotation, real database trust and durable storage/
backup/device acceptance remain open; no real data or deployment changes.

## Latest local implementation: connected Node image

The [connected image](../deployment/connected-container.md) now packages the
checked middleware artifact, production dependencies, native decoder and exact
transport source dependencies, running as UID 1000. Its dedicated context omits
local state, original photos and database/development tooling. Startup validates
configuration privately; TCP liveness and checked database readiness are distinct.

Actual Linux image validation passes six Node results, including synthetic
PostgreSQL/Argon2 login through TLS in native Chromium, secure session/SSR/logout,
native Sharp output, runtime filesystem restrictions and database outage/recovery.
TypeScript, 177 default tests and four host ingress build/TLS/browser results pass.
All work remains uncommitted on `feature/pwa-foundation` alongside the PWA changes.
No production publication/deployment, managed migration or real account change.
Deployed secrets/proxy/database/storage/backup and device acceptance remain open.

## Latest local implementation: checked Node ingress

Continued on `feature/pwa-foundation`, preserving its PWA work, with an optional
[middleware/native Node transport](../deployment/trusted-ingress.md). The socket
proxy and single-hop HTTPS/visitor headers are checked before adapter request
construction; private peer throttling uses server locals. Exact build/runtime
mode/origin agreement and a narrow static asset handler preserve the PWA boundary.
Default direct/standalone access remains unchanged.

TypeScript, all 175 default tests, four actual ingress build/TLS/browser results,
default connected build, two static release checks and the complete existing
PostgreSQL/Chromium workspace journey pass. This proves local synthetic TLS cookie
acceptance; deployed proxy chains/certificate trust and authenticated production
HTTPS remain separate gates. See ADR-014 and the linked verification matrix.
Changes remain uncommitted; no push, deployment or managed-database changes.

## Latest local implementation: PWA installation foundation

Local `develop` now matches fetched `origin/develop` at `54d692c` (PR #43),
including management-list commit `dddf741`. Continued on `feature/pwa-foundation`
with [FR-015 public installation metadata](../frontend/discovery/pwa-foundation.md):
stable manifest identity/start/scope, standalone display, existing-pin icons and
public discovery/place head links. Static and connected builds explicitly include
these assets. No worker or offline cache is registered.

TypeScript, 169 default tests, two release checks, three public-output checks,
connected build/asset comparison and Chromium metadata/icon/mobile checks pass.
Source remains uncommitted. Native installation, device/Safari, production HTTPS
and ingress acceptance remain pending; this is not full FR-015 acceptance.
Shared/partial removal remains separate. No database changes, push or deployment.

Container follow-up: corrected Docker's exact manifest/icon context allowlist and
explicit Nginx manifest MIME. Host types/169 tests and the actual local Linux image
build, six Node container results and all three browser scripts pass, including
PWA assets, revalidation and Chromium diagnostics under Nginx CSP. See the linked
PWA evidence. The disposable container was removed; source remains uncommitted.

## Latest local implementation: management lists and search

Updated local `develop` from `af7eefa` to remote `9ccbfdb` by fast-forward, then
created `feature/management-lists-search`. The tree now implements
[account and assignment directories](../data-platform/catalog/management-lists-search.md):
administrator email/role/status search; business and active-owner candidates;
author-scoped assignment proposal search/state filters; 25-item UUID pagination
and inline selection into existing versioned editors. SQL repeats passive
session/role checks; account reads retain recent administrator assurance.
Migration seventeen adds two narrow runtime functions without raw table grants.

The owner authorized commit and normal push on `feature/management-lists-search`;
the containing commit delivers this implementation and its verification records.
Earlier delivery statements below
are historical; the previous feature is now merged into remote `develop` in PR #42.
No deployment, managed local migration or real account/catalog mutation was performed.
Account/ownership lists and candidate search are implemented. Remaining feature work
includes shared/partial removal and PWA; production/device acceptance remains.
Verification is recorded in the linked contract.

## Historical checkpoints

Source delivery: implementations are committed locally on
`feature/admin-metrics-removal-workflows`, created from `develop` at `af7eefa`.
`d7d7adf` delivers administrator metrics; `007def2` delivers independent manifests
and restore verification; `663f6a8` delivers reviewed erasure, physical cleanup
and backup replay. The containing documentation commit updates product context
and delivery records. Each implementation tree passed TypeScript, 154/161/165
default tests, its 14/15/16-version migration verification and eight artifact
tests. Prior full integration evidence remains applicable; source was unchanged
during commit preparation. No push/merge/deployment or real cleanup was performed.
Earlier local/uncommitted statements below are historical. Production ingress,
packaging, independent backup/storage, scheduling and device acceptance remain.

Current continuation: the owner authorized [reviewed whole-place removal,
physical cleanup and restore replay](../data-platform/catalog/removal-execution-runbook.md).
Migration sixteen adds the offline workflow, persistent maintenance, private leases
and media reconciliation receipts; previous hashes remain unchanged. The actual
older-dump replay test and prior PostgreSQL/Chromium workflows pass, with TypeScript,
165 default tests, artifacts, connected/release builds and full database suite.
Shared/partial scopes fail closed; no real records/files were erased. Operation
requires an approved withdrawal, explicit offline intent and separately bound
stores. Changes remain local and uncommitted; environment-specific deployment,
backup expiry, scheduling and device/accessibility acceptance remain pending.

Current continuation: `PRODUCT.md` is updated to the current context schema.
[Removal metadata status, independent export and configured restore verification](../data-platform/catalog/removal-manifest-runbook.md)
are implemented locally with migration fifteen and two narrow runtime grants.
Real PostgreSQL tests prove export ordering, metadata/grant isolation, completion
guards and runtime denial/recovery after covered data reappears. TypeScript,
161 default tests, artifact/migration/connected-build and full disposable suites
pass. Reviewed erasure execution, complete shared-copy coverage, physical cleanup,
replay and production storage acceptance remain the next increment. No real data
removal, deployment or local managed migration was performed.

Administrator summaries and aggregate page-view reporting are now implemented
locally on `develop`; see [scope, contract and verification](../data-platform/catalog/dashboard-http-ui.md).
Migration fourteen is additive; previous thirteen hashes are preserved. Private
admin-only reads distinguish metrics outage and precollection history. Anonymous
signals have no visitor identity/cookies/referrer. TypeScript, 154 default tests,
artifact/migration/build/release checks and disposable PostgreSQL/Chromium workspace
journeys pass. No commit/push/deployment or managed local migration in this turn.
Next: operational removal workflows and remaining production acceptance gates.
The previous management feature is merged in PR #41; delivery statements below
are dated historical checkpoints.

Current reference for delivered work and continuation. Detailed historical
checkpoints remain in [project progress](project-progress.md),
[session handoff](session-handoff.md) and [validation](../data-platform/delivery/validation.md).

Session closure, 2026-10-24: `d0b71e4` and `0ee9ad9` were pushed successfully to
`origin/feature/authenticated-management-workflows` after a fresh fetch and
no-divergence check. The containing documentation commit records delivery;
earlier no-push statements are historical. No merge/deployment or managed local
migration was performed. Continue with administrator summaries/aggregate metrics.

## Current continuation: owner reports and staff inbox — 2026-10-24

Owners inspect published reference prices and send a scoped changed/unchanged
assertion. Operators/administrators can acknowledge/dismiss it or link an eligible
draft, with version checks and no public activation/date refresh. Current SQL
assignment/role/base checks, immutable retry and original-author history prevent
cross-owner leakage or silent confirmation of a newer publication.
[Contract, plan and verification](../data-platform/catalog/price-reports-http-ui.md).

Thirteen verified migrations, four narrow runtime report entry points, no new
tables/dependencies and unchanged prior SQL. TypeScript, 149 default tests, eight
artifact tests, release/connected builds and actual PostgreSQL/Chromium journeys
pass, including concurrency, new-head staleness, lost-success retry and narrow
owner/staff layouts. Managed local migration thirteen applies on normal startup;
no real account/report changes or push/deployment. The owner authorized the
containing local implementation commit. Continue with
administrator catalog summaries/aggregate metrics; ingress and operational removal
remain pending.

## Previous continuation: assigned-business public pages — 2026-10-24

Owners can find their current approved businesses and eligible public pages in
`/workspace/`. The passive paginated endpoint enforces current account/session,
role and assignment scope in HTTP and SQL. It shows empty/no-public-page states,
Spanish/English links and retry, with private-list cleanup and stale-response
protection. [Contract, plan and evidence](../data-platform/catalog/owner-business-http-ui.md).

Twelve manifest-verified migrations; the first eleven checksums are unchanged.
One restricted EXECUTE grant adds no raw private-table reads or writes. TypeScript,
144 default tests, eight artifact checks, release/connected builds and the real
PostgreSQL/Chromium content/image/owner workflow pass. Existing accounts and
managed local data are unchanged; migration twelve applies on normal startup.
The owner authorized the containing local implementation commit; no
push/merge/deployment. Continue with scoped owner reports
and staff inbox; metrics and production ingress remain pending.

## Previous continuation: private image upload and rights review — 2026-10-23

Administrators/operators can upload static JPEG/PNG/WebP with progress, cancellation,
local/private previews, credit and permission evidence. Processing verifies bytes,
auto-orients, bounds dimensions and strips metadata into immutable private WebP.
Administrators explicitly review rights after password confirmation. Public
delivery additionally requires an approved published-place link; rights withdrawal
denies subsequent requests including prior ETags. Operators see only their own
uploads; owners are denied. [Contract and evidence](../data-platform/catalog/media-upload-http-ui.md).

Eleven manifest-verified migrations, 140 default tests, eight artifact tests,
native processing/security checks, private Vite filesystem/import denial,
release/connected builds and the complete disposable PostgreSQL suite pass.
Actual PostgreSQL/Chromium journeys verify separate rights/content approvals,
immutable retry, role/cross-operator privacy, quota and mobile reflow. Screenshots
were inspected; the static detector's two hidden-preview findings are documented.
Owned test servers/containers were cleaned up. Managed local migration eleven is
applied; discovery still has all five places and the browser smoke passes without
reading/resetting the chosen password. Changes remain uncommitted; no deployment.

Next: assigned-business public-page lookup, followed by scoped owner reports and
staff review. Dashboard metrics, trusted ingress/HTTPS, production Node/native
packaging/resource limits and operational orphan/removal/restore workflows remain
separate work.

## Previous continuation: catalog content HTTP and workspace — 2026-10-23

The owner requested the next pending implementation. Administrators/operators
now have Catalog content in `/workspace/`: bounded catalog/proposal search,
current-head selection, category/place drafts, complete bilingual/typed editing,
source registration, approved-image selection, explicit save/submit, administrator
reauthentication and approval/rejection, and proposed withdrawal. Public heads
remain unchanged until approval. Owners/restricted accounts are denied. Unedited
room/menu/price/contact/source children are preserved; no verification date or
missing rate is fabricated.

[Contract, boundaries and evidence](../data-platform/catalog/content-http-ui.md).
The tenth additive migration exposes guarded catalog reads/source registration
with narrow EXECUTE grants; all first nine checksums are unchanged. TypeScript,
135 default tests, eight artifact tests, release/connected builds, real disposable
PostgreSQL/browser content journeys and the complete PostgreSQL suite pass:
96 SQL cases, two races, eight migration lifecycle, 16 role, 12 identity, 12 account,
17 ownership, 18 content, seven public and 24 private HTTP cases. New browser
evidence verifies draft privacy, freeze, operator/owner denials, explicit admin
publication, localized output, child preservation, missing-fact rejection and
mobile reflow. Temporary resources were removed; screenshots inspected and the
mechanical UI detector returned no findings.

This continuation is uncommitted; no push/deployment or real content/account
mutation was performed by testing. Media upload/processing, assigned-business
lookup, dashboards/metrics and production ingress remain pending.
The owned local development database has received migration ten and the app is
running on port 4321. Its real discovery/login browser smoke passes with the
owner's private password untouched; all five existing public places are retained.

## Owner-authorized local source delivery — previous checkpoint, 2026-10-23

The owner requested commits for the accumulated implementations on
`feature/authenticated-management-workflows`. `c1e3743` delivers persistent local
startup, the atomic reference-catalog/media bootstrap, canonical catalog URL and
empty-map/directions corrections. `4f96667` delivers separate public discovery,
full-page login and guarded workspaces with role-filtered markup and their tests.
The containing documentation commit records current operation, requirements,
verification and continuation. TypeScript, all 130 default tests and whitespace
checks passed again before committing. Private credentials, state, media and
screenshots remain ignored. No push, merge, release or production deployment.
Earlier uncommitted statements below describe their historical checkpoints.

## Separate public discovery and full-page workspaces — 2026-10-23

The owner requested full-page account/management screens and confirmed `/` as
the public places link. Public discovery no longer opens a login modal or loads
account forms/controllers. Connected `/login/` and `/workspace/` reuse the existing
server identity boundary: anonymous/revoked sessions return to login; restricted
sessions must change password first. Server rendering filters management forms
by role, while task APIs/SQL retain their existing authority checks. Operator
changes still need administrator approval. Static builds exclude the new routes.

[Requirements, boundaries and evidence](../data-platform/identity/access-pages.md)
supersede the earlier shared login/map landing. Existing account/ownership tasks
now occupy the full page; content editing, dashboard metrics and assigned-owner
page lookup remain pending. No migration, account mutation or password reset.

Passed: TypeScript; 130 default tests; two release tests; connected build;
isolated Chromium access/account/ownership journeys with all roles, native
cookies, guarded/expired/restricted sessions, unauthorized endpoint denial,
reauthentication, approval/conflicts and mobile layouts. Screenshots were visually
inspected and the mechanical UI detector reported no findings. The real local
PostgreSQL browser smoke passes with `--skip-login`; the owner's private password
was not requested or changed. Local source delivery is recorded above; no push
or production deployment is included.

## Connected local catalog and empty-map correction — previous checkpoint, 2026-10-23

Owner-authorized continuation now bootstraps the five existing reference places
into an empty managed local PostgreSQL catalog, preserving public IDs, localized
facts, contacts, sources and room rates. Startup reuses the import marker and
never overwrites subsequent catalog/account changes. Independently populated
catalogs are skipped. Authorized media uses the existing public projection and
media route; four unapproved photographs are replaced with a neutral placeholder.
No arrival verification, current source check or missing rate is invented.
See [local bootstrap boundaries](../contributing/local-development.md#local-reference-catalog-bootstrap)
for the local legacy import exception to normal editorial submission validation.

Valid empty catalogs now initialize the map and retain their translated empty
state. Connected detail directions fall back to the reference marker when no
verified arrival is supplied. Production/configured startup and migration/grant
definitions are unchanged. The default local instance has received the import;
the owner's already-changed password is preserved.

Executed: TypeScript; 126 default tests; two release tests; disposable PostgreSQL
import rollback/restart/edit/account/grant checks; and the real local browser
journey for login entry, five markers, modal/media/directions, ten localized
public pages and mocked empty-catalog map recovery. The browser ran with
`--skip-login` because the owner already chose a private password; authentication
with that password was not retested. Tile requests were disabled in this smoke.
A separate browser check with real OpenStreetMap requests loaded 14 tiles,
reported five markers and a ready map, with no failed requests; its screenshot
was visually inspected at `.cache/local-catalog-map.png`.
No commit, push or production deployment was performed. Next remains catalog
content editing/review, role destinations and lists/search.

## Local startup correction — previous checkpoint, 2026-10-23

`npm start`/`npm run dev` now start the real connected application with isolated,
persistent local PostgreSQL and a generated first-administrator credential.
The [local runbook](../contributing/local-development.md) documents setup,
credentials, persistence, shutdown and explicit public/configured modes. Static
build output remains available. The browser catalog request now uses the trailing
slash required by Astro, fixing a connected development 404.

Verified: TypeScript, 123 default tests, two release tests, dev/build cache
isolation, real PostgreSQL/browser login before and after restart, mandatory
password-change screen, Secure/HttpOnly cookies, logout and empty public catalog.
The browser test changed no password and made no external requests. A local
development database/admin were provisioned; no production target was changed.
This correction is uncommitted on `feature/authenticated-management-workflows`;
the earlier implementation is published as `279e7bf` on that branch.

## Previous source delivery checkpoint

The owner subsequently authorized committing the accumulated implementation.
`d044419` records the permanent modularity/repository-organization instruction.
The containing `feat(platform)` commit delivers the cohesive login/password,
administrator account and ownership proposal/review HTTP/UI workflows, their
tests and documentation on the existing `develop` branch. Earlier uncommitted
statements below record their implementation checkpoints and are superseded by
this delivery. TypeScript, all 117 default tests and `git diff --check` were rerun
successfully before committing; the documented browser/build/PostgreSQL evidence
and its limits remain applicable. No push, merge, release or deployment is included.

## Latest implementation: ownership review HTTP/UI

The [ownership proposal workflow](../data-platform/catalog/ownership-http-ui.md)
now allows operators/admins to reserve businesses, prepare/save proposals, submit
them and perform administrator approval/rejection. The active owner changes only
after approval. TypeScript, 117 default tests, release/connected builds, browser
ownership/login/account journeys and full disposable PostgreSQL pass; private
built-server HTTP coverage now has 24 cases. No migrations/dependencies or real
relationships were added. Source delivery is recorded above.
Next: catalog content editing/review and owner lookup, role destinations and lists.

## Previous increment: administrator account HTTP/UI

Continued implementation adds [administrator account management](../data-platform/identity/account-http-ui.md)
over the existing account service and PostgreSQL adapter. Unrestricted administrators
can reauthenticate, create operators/owners, look up accounts by ID, change access
and reset passwords, with version checks and one-time credential handling.
TypeScript, 108 default tests, eight artifact tests, nine migration checksums,
static/connected builds, browser access/admin/public/recovery flows and the full
disposable PostgreSQL suite pass. HTTP coverage now includes 18 auth/account cases.
This is local uncommitted work; no real provisioning or deployment occurred.
Next: catalog/ownership management and full role workspaces; account lists/search
and uncertain-creation lookup remain separate follow-ups.

## Previous increment: login and own-password UI

The owner authorized continuing with login/password changes after the folder
review. The [access UI](../data-platform/identity/login-ui.md) now implements
opt-in connected entry, passive session restore, login, mandatory/voluntary
password change and logout. Anonymous/direct-place access is preserved; role
workspaces remain the next increment. TypeScript, 99 default tests, release and
connected builds, native-cookie Chromium fixture and public/location browser
regressions pass. This implementation is local and uncommitted; no real accounts,
migrations, provisioning or deployment were performed. The linked report records
scope, commands/evidence and acceptance limits.

## Documentation categorization follow-up — historical delivery

The owner requested organizing documentation before further product implementation.
The local follow-up moves 59 Markdown documents into responsibility-based folders
and repairs repository-wide links. The [documentation index](../README.md) and
[connected-platform index](../data-platform/README.md) provide navigation and
placement rules. The performance report generator follows the new quality path;
the SQL snapshot and operational database tooling paths remain stable.

Validation resolves all 599 relative links/fragments with zero missing targets;
every document is reachable from the index. The generated performance report
matches the relocated document, migration verification and eight artifact tests
pass, and the SQL snapshot is byte-identical. Full runtime suites were not rerun
for this navigation-only change; see the index for limits and local evidence.

The owner approved committing and normally pushing this follow-up to the existing
`origin/feature/modular-refactor-http-identity`; the containing commit delivers it.
The preceding source-folder change is `6063835`. The documentation move changes
neither implemented behavior nor the feature priorities below; no merge or
deployment is included.

## Capability-folder follow-up

The owner requested extending modular categorization to components, domain, UI,
tests and tools, then invoked `feature-finish` to authorize documentation, commit
and normal push. The [repository guide](../contributing/repository-structure.md) is the current
reference for module ownership, dependency directions, test placement and commands.
Earlier review paths remain historical.

The completed change moves 76 files, repairs imports and runner/sidecar paths,
and discovers default unit/HTTP tests automatically. Runtime behavior, public URLs,
database migrations and operational CLI entry points are preserved. All 79 source
modules compare equal after resolving import paths. The verification section in
the guide records passing TypeScript, 93 default tests, artifact/build/media/HTML
checks, browser flows and full disposable PostgreSQL/HTTP checks, plus their limits.

Delivery uses the existing tracked branch `feature/modular-refactor-http-identity`
on `origin`; the commit containing this section carries the folder follow-up.
No merge, deployment, real migration or provisioning is part of this closure.
The remaining feature priorities below are unchanged.

## Source delivery

Branch: `feature/modular-refactor-http-identity`, based on `develop` at `f1f329b`.
The 14 implementation/documentation commits through `9a8d19a` were pushed to
`origin`, with upstream tracking configured. This status update follows that
implementation range as a separate documentation commit. No merge, deployment,
real database migration or real account provisioning has been performed.

| Order | Commit | Delivered scope |
| --- | --- | --- |
| 1 | `4afeb13` | Modular refactor baseline and known failures |
| 2 | `0a23e5c` | Pure place model separated from static catalog composition |
| 3 | `0edadf1` | Browser catalog HTTP transport moved into infrastructure |
| 4 | `6b01a7d` | Explicit category input and domain category validation |
| 5 | `c3a88ea` | Province data separated from geometry rules |
| 6 | `6b020f5` | Shared category icon registry and rendering |
| 7 | `46b7fac` | Discovery screen orchestration moved into UI |
| 8 | `259c161` | Approved-image filesystem adapter separated from HTTP |
| 9 | `c8d7e25` | Pure connected-server configuration validation |
| 10 | `733e826` | Shared PostgreSQL query interface |
| 11 | `c6248cb` | Runtime pool, database identity checks and shutdown adapter |
| 12 | `84c184a` | pg SSR loading and approved-media verification fixes |
| 13 | `2fe2961` | Opt-in HTTP identity, ninth migration and shared throttle |
| 14 | `9a8d19a` | Consolidated architecture, verification and handoff documentation |

## Implemented behavior

- Anonymous map/catalog, localized place pages and approved media remain available.
  The optional connected Node runtime reads the approved PostgreSQL projection;
  the default static build and its deployment are preserved.
- Identity/account services, reviewed ownership and grouped content services are
  implemented behind server boundaries. Their existence does not imply browser
  management endpoints or role screens are delivered.
- Opt-in HTTP identity provides CSRF bootstrap, login, passive session lookup,
  own-password change, reauthentication and logout. Secure cookies, exact-origin
  checks, bounded request handling and shared PostgreSQL throttling are tested.
- Nine versioned migrations and narrow runtime grants are implemented and tested
  against disposable databases. The first eight migration hashes are preserved.

See the [HTTP identity runbook](../data-platform/identity/http-identity.md),
[connected runtime](../data-platform/catalog/connected-server.md),
[modular review](../quality/modular-organization-review.md) and
[baseline corrections](../quality/baseline-remediation.md) for boundaries and evidence.

## Verification and evidence limits

Each reconstructed commit checkpoint passed TypeScript and its full Node suite:
78 tests before category extraction, 81 afterward and 93 with HTTP identity.
Authentication checkpoints also passed migration verification and eight database
artifact tests. Logs are local under `.cache/ordered-implementation-commits/`.

The final disposable integration completed at
`2026-10-23T17:05:15.278044+00:00`: 96 SQL cases, two races, eight migration
lifecycle cases, 16 role, 12 identity, 12 account, 17 ownership, 18 content,
seven public DB/HTTP and 12 new HTTP identity/throttle cases passed. Rechecking
after committing matched 44 source hashes and 35 built files. Fixtures rolled
back, both HTTP servers stopped and both disposable containers were removed.
Build/release/content checks and browser smoke passed; the 19 static output files
retained their preceding hashes. Full evidence and limitations are in
[validation](../data-platform/delivery/validation.md) and the identity runbook.

Ignored `.cache/` logs are local evidence, not published CI artifacts. Cookie
assertions for auth use a manual Node cookie jar; browser-native secure-cookie
acceptance is still pending. No production readiness claim follows from these
local results.

## Remaining work and continuation order

| Priority | Pending work | Completion evidence needed |
| --- | --- | --- |
| Delivered locally | Login and mandatory/voluntary password-change UI | [UI and native-cookie fixture evidence](../data-platform/identity/login-ui.md); real HTTPS/ingress and cross-browser acceptance remain separate |
| Delivered locally | Protected administrator account management HTTP/UI | [Account workflow](../data-platform/identity/account-http-ui.md) and [implemented account lists/search](../data-platform/catalog/management-lists-search.md) |
| Delivered locally | Protected ownership proposal/review HTTP/UI | [Ownership workflow](../data-platform/catalog/ownership-http-ui.md) and [implemented lists/candidate search](../data-platform/catalog/management-lists-search.md) |
| Delivered locally | Full-page role entry/navigation and protected catalog content HTTP/UI | [Access pages](../data-platform/identity/access-pages.md) and [content workflow](../data-platform/catalog/content-http-ui.md) |
| Delivered locally | Private image upload/processing and administrator rights review | [Media workflow and PostgreSQL/browser evidence](../data-platform/catalog/media-upload-http-ui.md); production resource/operational gates remain |
| Delivered locally | Owner public-page lookup | [Assigned businesses and PostgreSQL/browser evidence](../data-platform/catalog/owner-business-http-ui.md); current authorization, pagination, bilingual links and empty/retry states |
| Delivered locally | Scoped owner price-status reports and staff inbox | [HTTP/UI and PostgreSQL/browser evidence](../data-platform/catalog/price-reports-http-ui.md); no public activation/date refresh |
| Delivered locally | Administrator catalog summaries and aggregate metrics | [Defined UTC ranges, privacy/allowlist, honest history and independent outage behavior](../data-platform/catalog/dashboard-http-ui.md), verified in disposable PostgreSQL/Chromium |
| Delivered locally | Removal metadata status, independent manifest export and restore gate | [Prerequisite runbook and disposable SQL/runtime evidence](../data-platform/catalog/removal-manifest-runbook.md) |
| Delivered locally | Reviewed whole-place removal, leased physical cleanup and offline replay | [Operational contract and actual older-dump verification](../data-platform/catalog/removal-execution-runbook.md); shared/partial scopes require additional review |
| Deployment prerequisite | Trusted proxy/peer extraction, HTTPS and native browser cookie behavior | Explicit ingress trust configuration and end-to-end browser validation |
| Release gates | Production Node/native packaging/configuration, resource caps, backup/restore and removal handling, accessibility/device/performance acceptance | Environment-specific implementation and documented acceptance evidence |

Auth remains disabled by default; the default enabled path supports direct Node
connections and rejects forwarded identity. The optional checked middleware
transport is described above and requires separate deployed-topology acceptance.
Real provisioning,
migration and deployment require their own concrete environment work; this
source push does not perform them.
