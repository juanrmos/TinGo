# INC-11 prototype authorization draft

Status: **Granted**. Prepared: 2026-10-18. This unsigned document records a proposed authorization boundary for **INC-11 only**. Creating, committing or reviewing it does not grant permission to run a prototype, create application code, install dependencies or execute measurements. The current task is documentation only.

## References and decision boundary

Use the [INC-11 prototype brief](inc-11-map-prototype-brief.md), [first-increment plan](first-increment-plan.md), [sample-place worksheet](inc-11-sample-places.md), [map ADRs](adr/ADR-001-002-map.md), [requirements](requirements.md) and [quality targets](quality-and-risks.md).

ADR-012 is Accepted. ADR-001/002 remain Proposed; D-01/D-03/D-05 remain open. A later explicit, scoped INC-11 grant may authorize evidence gathering before final map/geography decisions. It does not accept any provider, renderer, boundary, Rmax, fallback center, radius steps or pan limits, and does not authorize INC-01 production execution or INC-12 through INC-30.

## Proposed permitted scope after an explicit grant

- Build an isolated local map experiment for the owner-approved subset of C-01 through C-04 from the brief, with equivalent minimal real-sample list/card access. Record exact renderer versions, source/style/assets and configuration for each pairing. No production integration follows automatically.
- Inspect approved real sample markers and independently verified arrival points through bounded human map viewing. Gather rural-detail, keyboard/list reachability, attribution, request/cache, failure-recovery and observed payload/timing evidence under the reviewed conditions.
- Calculate provider-independent D-01 geodesic radius counts for the reviewed real sample around owner-reviewed candidate analysis centers and each sample marker, including the confirmed 1 km default in the candidate radius set. Test candidates remain unselected product decisions.
- Generate sparse/clustered synthetic 30/100/200-point distributions for D-01 sensitivity counts only if explicitly included in the grant below. Keep these separate from the real sample and never publishable. Do not request live tiles for synthetic distributions.
- Run optional provider-free QR-004/005 load experiments only if explicitly included in the grant below. Record exploratory results separately from integrated INC-29 verification; do not claim production compliance or infer an unlimited catalog size.
- Use only local tooling, dependency setup and local prototype serving explicitly identified in the grant. Local viewing is not public hosting or deployment. Candidate C-05 self-hosted tiles remains outside this draft's scope.

## Forbidden actions

- Before the status is explicitly changed by an owner grant: no prototype/application code, scaffolding, dependency installs, dataset generation, benchmark execution, service activation or prototype server startup.
- Even after a scoped INC-11 grant: no production application integration, admin/auth/database, PWA/service worker, offline-download features, analytics, hosting/deployment, homelab access or paid dependency/billing activation.
- No push, merge, release, tag or publication. Future prototype commits/branch creation require explicit Git instructions in the grant or a later owner instruction; this draft supplies none.
- No provider selection or invented Rmax, fallback center, radius steps, boundary or panning limits. No guessed places, marker/arrival coordinates, city distances, photos, contact channels, translations or permission evidence.
- No tile scraping, archives, broad automated pan/zoom, live-provider stress tests, cache bypass, unauthorized screenshots/exports, borrowed API keys or unreviewed endpoint substitutions. Respect the source-specific policies and attribution in the brief.
- No visitor tracking, persisted visitor location, visitor coordinates sent to TinGO, private permission evidence in Git/public assets or account secrets in traces/reports. Map requests disclose viewed areas to third parties; do not claim otherwise.

## Prerequisites to execution

| Prerequisite                     | Required evidence / disposition                                                                                                                                                                                                                                                                              |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Explicit scope grant             | Completed owner grant below, dated and tied to reviewed document revisions; status stays Not granted until that explicit instruction exists                                                                                                                                                                  |
| Reviewed candidates and policies | Named pairings; exact version/style/asset/endpoint inventory; current policy-review date; attribution/cache/rights checks; $0 subscription compatibility. Missing account/key eligibility blocks affected MapTiler tests; no account is created by this draft                                                |
| Verified owner sample            | Owner chooses the representative 3-5-place sample from the candidate pool, including any chosen lodging/food entry; candidate selection alone is not verification. Complete the brief's coordinates, arrivals, rural Google Maps test, content and photo-rights requirements; private evidence stays private |
| Geography/count inputs           | Reviewed boundary-source status/CRS/rights and uncertainty; candidate analysis centers and comparison radii, including 1 km. Missing inputs block affected count rows; source leads are not accepted boundaries                                                                                              |
| Conditions and tooling           | Named executor, environment/device coverage, allowed tooling/dependencies/local server, test conditions and agreed viewing scales. Review proposed budgets; record unavailable real-device evidence rather than treating emulation as proof                                                                  |
| Synthetic scope                  | Explicit separate inclusion or exclusion of D-01 synthetic counts and optional provider-free load tests, including seeds/distribution assumptions, rights-cleared test assets and data separation                                                                                                            |

Final ADR-001/002 acceptance is not required merely to run a specifically authorized candidate experiment. Unresolved prerequisites must remain explicit: do not silently assume a gate passed or replace missing real input with synthetic data. Passing a prototype check does not accept a production ADR or authorize deployment.

## Required skills for later authorized work

- **07-software-engineering-best-practices:** repository inspection, narrow authorized changes, explicit Git scope, verification and honest evidence reporting.
- **04-task-decomposition:** follow the INC-11-A through INC-11-G dependencies in the brief; keep exploration distinct from production work and record blocked/not-evaluated tasks.
- **05-clean-implementation:** apply when writing the isolated prototype; keep catalog/radius/selection logic independent of the map adapter and provider configuration.
- **06-test-design:** derive the coverage, recovery, accessibility, boundary and measurement cases from the brief; distinguish real sample, isolated behavior inputs and permitted synthetic loads.
- **02-ux-usability-accessibility:** apply to keyboard/list/card reachability, focus, failure recovery and sparse-result review, recording limitations without claiming certification.

Read applicable skill instructions before use. Select any additional skill only when its task scope applies; this draft does not authorize agents, parallel delegation or unrelated workflows.

## Working rules

1. Start by checking repository instructions, branch, working tree and the signed scope/revisions. Preserve unrelated work; stage specific files. Do not commit, change branches or publish results beyond the owner's Git authorization.
2. Run only the admitted candidate configurations and authorized tasks from the brief. Recheck current provider policies immediately before live use. Stop affected work for policy/rights conflicts, cost requirements or missing evidence; report the blocker without switching to an unreviewed service.
3. Preserve HTTP provider caches during live human inspection. Isolate repeatable synthetic work from live tiles; never use a browser cache-reset procedure that violates a provider policy. Use local failure injection rather than quota exhaustion or disruptive traffic.
4. Record actual environment, sample/configuration revision, run conditions, cache state and evidence references. Keep raw failures and unknowns; compare candidates at matched view conditions and disclose style/device differences. No invented results, capacities or numerical rejection thresholds.
5. Keep public sample fields separate from private source/permission evidence. Use redacted trace URLs, sample IDs and private evidence references; no secrets or private evidence in deliverables. No synthetic record may enter public fixture/page generation.
6. Classify configurations as not evaluated, blocked, rejected for the evaluated configuration, or eligible for owner review. Rejection is valid prototype evidence; eligibility is not provider acceptance. Record any scope change for owner review before dependent work.
7. Hand findings to the owner for D-01/D-03 and later INC-01 review. Leave production decisions open and do not treat the report as permission to continue into implementation.

## Required deliverables after execution

- Dated authorization/input-readiness record and source/configuration/license/policy ledger, with private evidence referenced rather than embedded.
- Isolated local experiment artifacts within the granted scope and a concise reproducibility/run record identifying permitted tooling and configuration without secrets.
- Per-candidate rural marker/arrival comparison, accessibility/recovery results, attribution/cache/request review and payload/timing observations; failed, blocked and unavailable cells remain visible.
- Separate real-sample radius-count matrices with method, provenance, inclusivity, included IDs, uncertainty and sample limitations. Supply synthetic matrices and optional load reports only for explicitly authorized portions; otherwise mark not in scope/not measured.
- Candidate rejection/eligibility dispositions and a requirement-to-evidence handoff for INC-11, with unresolved D-01/D-03/D-05 items and proposed next questions. No selected provider, Rmax or fallback center; no integrated product-compliance claim.

## Owner grant and signature — intentionally incomplete

All value cells below are empty. Empty cells are not consent. This draft remains **Not granted**; the owner must explicitly grant a defined scope and resolve required inputs before execution. Optional portions left blank are excluded. Approval of this document's wording alone is not execution authorization.

| Grant field                                                             | Owner entry |
| ----------------------------------------------------------------------- | ----------- |
| Owner name                                                              | Paul        |
| Authorized executor                                                     |             |
| Reviewed brief/plan/sample revisions                                    |             |
| Approved INC-11 candidates and tasks                                    |             |
| Approved real sample IDs and evidence references                        |             |
| Candidate geography/centers/radii and viewing scales                    |             |
| Permitted tooling, dependencies and local prototype server              |             |
| Approved conditions and device-coverage limitations                     |             |
| D-01 synthetic counts explicitly included or excluded                   |             |
| Optional provider-free QR-004/005 loads explicitly included or excluded |             |
| Git branch/commit scope, if any                                         |             |
| Exceptions or narrower limits                                           |             |
| Explicit statement granting INC-11 execution only                       |             |
| Grant date                                                              |             |

Owner signature: Paul Tarazona Date: 2026-10-18
