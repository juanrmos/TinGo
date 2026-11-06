# INC-11 narrowed prototype authorization

Status: **Granted** (2026-10-18, owner: Paul Tarazona). This document records the authorization boundary for **INC-11 only**. The grant table below defines the permitted scope. Optional portions marked Excluded are not authorized.

## References and decision boundary

Use the [INC-11 prototype brief](inc-11-map-prototype-brief.md), [first-increment plan](first-increment-plan.md), [sample-place worksheet](inc-11-sample-places.md), [map ADRs](../../decisions/ADR-0001-0002-map.md), [requirements](../../02-requirements/requirements.md) and [quality targets](../../04-engineering/quality-and-risks.md).

ADR-012 is Accepted. ADR-001/002 remain Proposed; D-01/D-03/D-05 remain open. This owner-granted scope narrows the brief for INC-11 evidence gathering before final map/geography decisions. It does not accept any provider, renderer, boundary, Rmax, fallback center, radius steps or pan limits, and does not authorize production integration or INC-12 through INC-30.

The grant authorizes preparation of a plan first. Execution and feature/map-prototype branch creation must wait for the owner's written approval of that plan. Arrival and photo evidence are missing and are not prerequisites to unrelated, explicitly authorized marker-only checks; dependent checks remain blocked / not evaluated. The complete real-sample and integrated acceptance requirements in the brief and first-increment plan are not declared satisfied by this narrowed grant.

## Permitted scope and exclusions

- C-01 (Leaflet + OSMF Standard raster) and C-02 (MapLibre GL JS + OSMF vector) are comparison candidates only. Policy, license, supported version/schema, style and asset checks must pass before live use. Neither is selected as the production provider.
- INC-11-A and INC-11-B may freeze the narrowed inputs and admit compliant configurations. INC-11-C is limited to marker-only views. INC-11-D is limited to checks independent of real photos/permissions, including list/marker keyboard reachability and map-failure recovery where feasible. Missing arrivals/photos must never be presented as verified access or completed checks.
- INC-11-E may calculate local real-marker and synthetic sensitivity counts within approved inputs; no live tiles for synthetic points. Only each sample marker is currently an identified analysis center, and 1 km is the confirmed default radius. A city-center point, extra radii, viewing scales and unresolved geographic-source matters must be proposed with provenance and reviewed before dependent rows or geographic claims proceed. No Rmax or boundary is chosen here.
- INC-11-G must report results, limitations, blocked and not-evaluated items. INC-11-F and optional provider-free QR-004/005 scaling loads are Excluded and left for INC-29.
- Rural arrival-point comparisons, Google Maps arrival tests and all real-photo/permission-dependent checks are blocked / not evaluated until the owner supplies evidence and authorizes those checks. No placeholder image completes the brief's real-photo requirement. C-03/C-04 MapTiler tests are not authorized until the owner confirms eligibility in writing; C-05 self-hosting is Excluded.

## Forbidden actions

- No prototype execution, application code, scaffolding, dependency installs, dataset generation, measurements or local server startup before the owner's written plan approval. After approval, only the tools and checks within this grant may run.
- No production application integration, admin/auth/database, PWA/service worker, offline-download features, analytics, hosting/deployment, homelab access or paid dependency/billing activation.
- No push, merge, release, tag or publication. Prototype branch creation and local commits are allowed only as stated in the Git branch/commit scope row of the grant table.
- No provider selection or invented Rmax, fallback center, radius steps, boundary or panning limits. No guessed places, marker/arrival coordinates, city distances, photos, contact channels, translations or permission evidence.
- No tile scraping, archives, broad automated pan/zoom, live-provider stress tests, cache bypass, unauthorized screenshots/exports, borrowed API keys or unreviewed endpoint substitutions. Respect the source-specific policies and attribution in the brief.
- No visitor tracking, persisted visitor location, visitor coordinates sent to TinGO, private permission evidence in Git/public assets or account secrets in traces/reports. Map requests disclose viewed areas to third parties; do not claim otherwise.

## Prerequisites and blocked evidence

| Prerequisite | Required evidence / disposition |
| --- | --- |
| Written plan approval | Present the scoped plan and wait for explicit written owner approval before branch creation or execution. The grant below does not itself approve an unwritten plan |
| Reviewed candidates and policies | Admit only C-01/C-02 after exact renderer/version/schema/style/assets, notices, caching, attribution and current policies are reviewed. Recheck the OSMF raster and vector usage policies on the day of live use; do not assume capacity or source interchangeability |
| Marker-only sample | The three named places and unchanged marker pairs are owner-verified in the cited revision. Other editorial fields remain owner to confirm. Arrival points/tests and authorized photos/rights remain empty; record dependent checks as blocked, not passed |
| Geographic/count inputs | Use the granted marker centers and 1 km baseline only within the approved plan. Propose additional centers/radii/scales with source and reasoning; await written approval for dependent rows. Boundary eligibility/source rights and uncertainty remain explicit limitations; do not invent a boundary or province-coverage claim |
| Conditions and tooling | Node.js/npm, authorized renderers, localhost only; owner computer only. Record actual machine/browser/profile and unsupported device evidence. Emulation is not proof; no real-device compatibility claim |
| Synthetic scope | Included only for D-01 sensitivity counts, clearly test-only and never publishable, with no live tile requests. Document distribution/seed assumptions in the plan; optional scaling loads are Excluded |

## Required skills for later authorized work

- **07-software-engineering-best-practices:** preserve unrelated work, follow the explicit Git scope, verify narrow changes and report actual evidence.
- **04-task-decomposition:** follow INC-11-A through INC-11-G dependencies within this narrowed grant; do not treat blocked portions as complete.
- **05-clean-implementation:** keep the isolated prototype small, with catalog/radius/selection logic independent of map adapters and provider configuration.
- **06-test-design:** map permitted checks to observable results, boundary/failure cases and honest missing-evidence dispositions; separate real sample, behavior inputs and D-01 synthetic counts.
- **02-ux-usability-accessibility:** review keyboard/list reachability, focus and recovery within available computer evidence; record limitations without claiming certification.

Read applicable skill instructions before use. No agent delegation or parallel work is authorized by this document.

## Working rules

1. Inspect repository instructions, branch, working tree, cited revision and plan approval before execution. Preserve unrelated work and stage specific files. Use only the Git permissions in the grant.
2. Recheck current provider policies immediately before live use. Stop affected checks for policy/rights/cost conflicts. Do not switch to an unreviewed service or enable billing.
3. Use bounded human live-map inspection with HTTP cache preserved. No bulk or automated panning, cache resets that bypass provider requirements, tile archives or prefetch. Inject failures locally rather than exhausting quotas.
4. Record actual environment, sample/configuration revision, conditions, cache state and evidence references. Keep failures and unknowns; disclose style/device differences. Do not invent capacities, accuracy, results or rejection thresholds.
5. Keep private evidence out of Git; none is available yet. Redact tokens from traces. Synthetic points are test data, never public place records, and receive no live tiles.
6. Report configuration outcomes as not evaluated, blocked, rejected for the evaluated configuration, or eligible for owner review. Eligibility does not accept an ADR. Unverified names/descriptions are not verified findings; do not use them to establish access or coverage.
7. Hand evidence and remaining D-01/D-03/D-05 questions to the owner. No automatic production work, push, merge, tag or deployment follows.

## Required deliverables within the narrowed scope

- Dated input-readiness and source/configuration/license/policy ledger; refer to missing/private evidence honestly without embedding it.
- Isolated local experiment artifacts and reproducibility instructions only after written plan approval, with no secrets or production integration.
- Marker-only rural view observations, permitted accessibility/recovery checks and exploratory payload observations; mark arrivals, photo-dependent checks and unavailable device cells blocked / not evaluated.
- Separate real-marker and synthetic D-01 count matrices only for approved inputs, with method, provenance, inclusivity, uncertainty and limitations. Report pending center/radius/scale rows as blocked; no optional scaling report or integrated performance-compliance claim.
- INC-11-G candidate dispositions and requirement-to-evidence handoff, explicitly showing excluded INC-11-F, conditional MapTiler candidates and remaining open decisions. No final provider, Rmax or fallback center selected.

## Owner grant and signature

The table below records the owner's grant for INC-11 only. Empty required cells are not consent. Optional portions marked Excluded are not authorized. Approval of this document's wording alone is not execution authorization.

| Grant field | Owner entry |
| --- | --- |
| Owner name | Paul Tarazona |
| Authorized executor | Codex (AI agent) under owner review |
| Reviewed brief/plan/sample revisions | 01ba1d3 |
| Approved INC-11 candidates and tasks | Candidates C-01 and C-02 (OSMF-based, no account needed). C-03 and C-04 (MapTiler) are NOT authorized until account eligibility is confirmed by me in writing. C-05 excluded. Tasks: INC-11-A, INC-11-B, INC-11-C (marker-only subset), INC-11-D (checks that do not depend on photos), INC-11-E, INC-11-G (reporting blocked and not-evaluated items). INC-11-F excluded. |
| Approved real sample IDs and evidence references | Cueva de las Lechuzas, Catarata Gloriapata, Cascadas de Honolulu; marker coordinates verified by owner; no private evidence yet |
| Candidate geography/centers/radii and viewing scales | Analysis centers: each sample marker. A Tingo María city-center point, additional radius steps beyond the confirmed 1 km default, and viewing scales are NOT fixed by me: propose them with their source and reasoning in your plan, and do not compute any count row that depends on them until I approve them in writing. |
| Permitted tooling, dependencies and local prototype server | Node.js and npm; only the renderers of the authorized candidates; local dev server on localhost only; no hosting |
| Approved conditions and device-coverage limitations | Conditions as in the brief. Owner computer only; no real-device coverage; emulation is not proof. |
| D-01 synthetic counts explicitly included or excluded | Included (sensitivity counts only, no live tiles, never publishable, clearly marked test data) |
| Optional provider-free QR-004/005 loads explicitly included or excluded | Excluded (left for INC-29) |
| Git branch/commit scope, if any | Plan first and wait for my written approval. Then create feature/map-prototype from develop; local commits in small Conventional Commit steps allowed; no push, merge or tag until I review |
| Exceptions or narrower limits | Rural arrival-point comparison, arrival tests, and any check that depends on real photos or permissions are NOT authorized until I supply that evidence; record them as blocked / not evaluated. MapTiler tests excluded until eligibility is confirmed. |
| Explicit statement granting INC-11 execution only | I grant INC-11 execution only, within the scope above. |
| Grant date | 2026-10-18 |

Owner signature: Paul Tarazona    Date: 2026-10-18
