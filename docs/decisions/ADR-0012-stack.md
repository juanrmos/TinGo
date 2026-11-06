# ADR-012: Technology stack for the first increment

Status: **Accepted**. Prepared and primary sources reviewed: 2026-10-18. Owner acceptance: explicitly approved in writing on 2026-10-18 for Astro + TypeScript browser modules with pre-rendered public pages. Implementation authorization: not granted.

Owner inputs (self-reported and unverified, 2026-10-18): Experience: basic general programming and web fundamentals; not yet fluent in Astro or TypeScript. The AI agent will perform implementation under owner review and approval when separately authorized; no implementation is authorized now. Homelab: not yet inventoried; OS, CPU, RAM and free disk remain unverified owner inputs to be supplied before ADR-009 hosting work. No hardware values are assumed.

> ADR-012 was accepted on 2026-10-18. The proposal text below, including its Proposed wording, is preserved as the historical record written before acceptance.

This expands the existing ADR-012 candidate; it does not allocate a new ID. [Architecture index](../03-design/architecture/architecture.md#adr-candidates) retains a summary only. Related decisions: ADR-011 delivery/indexability, ADR-001/002 mapping, ADR-005 location, ADR-008 localization, and later ADR-006/007 administration/persistence.

## Context and decision boundary

D-07 confirms indexability; FR-018 requires readable public place content without executing the map. FR-017 requires stable place/locale URLs across hosting changes. The first increment is a local, anonymous, read-only fixture experience covering FR-001 through FR-010, FR-014 and FR-016 through FR-018. No database, authentication, administration, hosting or deployment is included. FR-015 installation/PWA work is deferred; the stack should leave it feasible.

About 30 places is a launch target, not a cap or quality gate; no artificial record cap. The 30/100/200-record scalability plan measures a candidate approach, not product eligibility. QR-012 confirms a $0 incremental software/service subscription ceiling; hardware, traffic, capacity and the owner's operating experience have not been verified. No host was inspected.

## Alternatives and criteria matrix

All ratings below are engineering judgments for this scope, not measured scores. Each row includes how to verify the judgment after the required approvals.

| Criterion | A: Astro + TypeScript browser modules | B: SvelteKit + TypeScript | C: Django templates + separate browser map modules | Planned verification / evidence needed |
| --- | --- | --- | --- | --- |
| Indexable delivery, D-07/FR-018 | Pre-render localized place HTML; map enhances it separately. Later on-demand routes are possible | Pre-render public routes or use server rendering; avoid an empty client-only fallback | Server templates can deliver readable HTML; dynamic server process needed for the ordinary path | Fetch es/en core content with JavaScript disabled; inspect canonical locale URLs, crawl/error responses (QR-015) |
| Maintainability, QR-001 to QR-003 | Small initial surface if browser state stays in explicit modules; uncontrolled event handlers are a risk | Reactive components may simplify growing interaction state; more framework concepts to learn | Clear server/domain boundaries, but Python plus browser-language boundary and two translation mechanisms | Review dependency direction, map-provider replacement exercise, clean local setup and requirement traceability |
| Owner operation | Learn HTML/CSS, TypeScript, package/runtime updates, reproducible builds and artifact rollback; later server operation if added | Learn the above plus Svelte reactivity, route/data-loading conventions and adapter behavior | Learn Python environments, Django configuration/templates, security updates and service operation, plus browser map code | Owner walkthrough and written runbook review; experience is unknown, not scored as familiar |
| Homelab resources | Pre-rendering moves work to builds; static artifacts avoid an application server for public reads; no RAM/CPU claim | Static output possible; dynamic deployment adds a Node service | Dynamic process and reverse-proxy/static-file responsibilities later; database not required for the fixture itself | Owner supplies OS/CPU/RAM/storage allocation, build budget and concurrent workloads; assess later, do not touch homelab now |
| VPS portability | Transfer generated assets; a future Node adapter is a different operational step | Static artifacts or Node-server adapter are available | Transfer app/config/media and operate a Python web service | Document a simulated URL/config migration locally; hosting topology remains ADR-009 |
| $0 ceiling, QR-012 | Framework license permits use without a mandatory hosted subscription; tile/host costs remain separate | Package metadata declares MIT; full chosen-distribution/dependency notices still need review | Permissive source license; no paid framework subscription required by this proposal | License/notice inventory, provider policy and traffic worksheet; no free-host capacity promise |
| i18n es/en, FR-010 | Locale routes plus confirmed JSON UI dictionaries and independent content translations | Locale routes/content dictionaries need explicit application conventions | Server i18n exists, but retain confirmed JSON browser UI dictionaries rather than silently replacing them | Dictionary parity, browser/stored/link precedence, denied storage and missing-description fallback; ADR-008 remains Proposed |
| Stable URLs, FR-017 | Build all published locale entries and preserve aliases/redirect plan | Route/prerender entries need a complete enumeration and migration contract | Named routes and public IDs can resolve at request time | Direct entry, reload/history, slug changes and host migration without changing place IDs; ADR-011 |
| PWA later, FR-015 deferred | Browser manifest/service-worker design can be added later; none in this increment | Documented service-worker support; no offline guarantee follows | Browser PWA layer needs separate design from server templates | Review ADR-003/004 later; installation and downloads are not part of done here |
| Later admin/auth/persistence, ADR-006/007 | Add a separately reviewed admin/publication capability; build invalidation/withdrawal may become costly | Server-capable route model provides a possible integration point; auth/storage still separate choices | Admin/auth ecosystem is an advantage if later editing dominates; not a reason to implement it now | Reassess authorization, validation, publication freshness and operator burden before any admin increment |

Capabilities in this matrix are supported by the primary-source ledger below. Performance, ease of operation, capacity and total-cost conclusions remain hypotheses until measured/reviewed.

## Recommended option, not an accepted decision

Recommend **A: Astro with TypeScript browser modules, pre-rendered public place content and a separately loaded map** for the read-only first increment. The inference is that a mostly fixed public catalog benefits from readable generated HTML and a small explicit browser layer; Astro documents pre-rendering, browser scripts, locale routing and optional on-demand delivery. No UI component framework, runtime version, package set or hosting service is selected here.

ADR-011 must independently approve the proposed delivery mode, canonical/redirect/error contract and freshness implications; accepting this stack ADR alone does not accept ADR-011. Preserve a usable core public page if the map script fails. Ordinary entry language negotiation must not make canonical locale content depend on executing the map; exact root-route negotiation remains ADR-008/011.

Do not recommend B for this increment yet: stronger component state conventions may help a more interactive product, but their learning/abstraction cost has not been justified by the current scope. Reverse that preference if the owner already operates SvelteKit comfortably or prototype state coordination is materially clearer there.

Do not recommend C for this increment yet: server administration is a plausible later strength, but a server runtime and dual-language application boundary add work before an admin/database feature is in scope. Reverse that preference if verified owner Python/Django experience and near-term admin requirements outweigh static publication simplicity. These are reasons to defer alternatives, not permanent rejections.

## Risks, migration and reversal

| Risk / trigger | Proposed response | Planned verification |
| --- | --- | --- |
| Pre-rendered withdrawals/rebuilds cannot satisfy the reviewed freshness contract (QR-010/INV-11) later | Reopen ADR-011 and evaluate on-demand pages while retaining stable place IDs/locale URLs | Later publication/withdrawal and rollback drill; not claimed by a read-only fixture |
| Browser interaction state becomes difficult to maintain, QR-001/002 | First isolate domain/filter/selection state; then compare component approach B if the owner can operate it | Module review, race tests and provider-swap exercise; record concrete complexity rather than subjective preference |
| QR-004/005 fails with 30/100/200 data | Separate catalog parse/filter/render from map/provider costs; review ADR-005/007 before selecting server filtering | Per-size timing/payload evidence and proposed margin; no threshold selected now |
| Owner skills or build/resource allocation do not fit A | Reconsider B/C using the same matrix rather than assuming familiarity or hardware capacity | Owner walkthrough/resource inventory; still unverified |
| Later auth/storage demands exceed the proposal | Keep adapters and domain IDs independent; decide ADR-006/007 before adding those features | Later authorization, export/import, media/rights and recovery evidence |

Migration path (proposed): keep verified source content and localized dictionaries independent of page templates; export public records with stable IDs and public URL aliases; replace static page production with a reviewed server adapter or alternative stack; regenerate/re-resolve the same canonical URLs; test unknown/unpublished handling, host migration and rollback locally before any separately approved deployment. Nothing here requires introducing a database in the first increment.

## Primary-source ledger and review limits

Every source below was opened/reviewed on **2026-10-18**. No version is pinned; implementation must recheck supported versions and license notices when explicitly authorized. Links describe capabilities, not benchmark results.

- [Astro rendering](https://docs.astro.build/en/guides/on-demand-rendering/): pre-rendering and optional server adapters.
- [Astro browser scripts](https://docs.astro.build/en/guides/client-side-scripts/): independent browser interaction code.
- [Astro locale routing](https://docs.astro.build/en/guides/internationalization/): routing support; TinGO's confirmed dictionary/precedence rules still need application design.
- [Astro license](https://github.com/withastro/astro/blob/main/LICENSE): permissive MIT terms, with bundled notices.
- [SvelteKit static delivery](https://svelte.dev/docs/kit/adapter-static), [Node delivery](https://svelte.dev/docs/kit/adapter-node), and [service workers](https://svelte.dev/docs/kit/service-workers): alternative delivery paths and later browser caching support.
- [SvelteKit package metadata](https://github.com/sveltejs/kit/blob/main/packages/kit/package.json): declared license; attempted standalone license URLs did not yield a readable license, so distribution-specific notice review remains open.
- [Django localization](https://docs.djangoproject.com/en/stable/topics/i18n/), [admin](https://docs.djangoproject.com/en/stable/ref/contrib/admin/), [deployment checklist](https://docs.djangoproject.com/en/stable/howto/deployment/checklist/), and [license](https://github.com/django/django/blob/main/LICENSE): alternative server capabilities and responsibilities. No database/auth feature is thereby authorized.

Unverified: owner's stack experience, OS/resource allocation, future traffic, supported-version pinning, actual dependency/license inventory, build/interaction performance and launch operating cost. These require owner input or a later authorized implementation/prototype; no dependencies were installed and no host was accessed.

## Approval and verification gate

Owner must review the matrix, the unresolved operator/resource inputs, ADR-011 and the [first-increment plan](../archive/first-increment/first-increment-plan.md). Proposed acceptance evidence: all scoped ACs mapped to verification; QR-001 to QR-003 module/setup review; FR-010/017/018 locale/direct-entry/no-map checks; QR-004/005 measured separately per load size; QR-012 cost worksheet. All remain planned. Status stays **Proposed** until explicit written ADR approval; code requires separate explicit written implementation approval.
