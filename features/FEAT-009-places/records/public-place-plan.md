# Public place pages and sharing — local implementation

Owner authorized a branch from develop and implementation on 2026-10-19.
Branch: feature/discovery-public-links, base 6e83d7c (PR #24).

Latest owner revision: tourist details now open in a modal over the same blurred
map, with real local photos, reference admission/hours and directions. See
[current interaction, media provenance and verification](place-modal-review.md).
This supersedes the earlier standalone/no-map-import presentation and media-free
local scope; historical evidence below remains labeled by checkpoint.

## Scope and contract

- Generate static HTML at `/{es|en}/places/{encoded stable ID}/`. IDs are identity;
  names may change without breaking URLs. No name slugs or additional dependencies.
- The public article is prerendered and readable without map execution or JavaScript.
  A shared map shell now supplies the background; public entry suppresses automatic
  geolocation. Raw coordinates are omitted from the visitor article. Owner-authorized
  Internet research now supplies short
  original es/en descriptions and attributed visit references, linked sources and
  consultation dates. Selected Internet photographs are local assets with documented
  provenance/reuse limits; no verified arrivals or contacts are invented.
- Explicit public-page language wins. Map entry `/?place=ID&lang=es|en` preserves
  selection independently of radius/location; absent link language retains existing
  stored/browser precedence. Link locale is not persisted without an explicit choice.
- Share/copy uses the public page and active language. Unsupported/denied sharing
  leaves a labeled selectable URL; cancellation retains browsing context.
- Static generation uses the same filtered public catalog as discovery. Drafts and
  unknown IDs generate no page. `404.html` has bilingual discovery recovery and noindex.
  Hosts must serve this as HTTP 404, never rewrite unknown place URLs to the map/200.
- `PUBLIC_SITE_URL` configures the deployment origin for absolute canonical and
  es/en alternate URLs. Without a supplied origin local pages omit those tags;
  production canonical acceptance remains pending. No invented public domain.
- A hosting move must retain the public domain and paths, or supply explicit old-host
  redirects. Changing only the deployment origin does not change identity; redirect
  infrastructure and domain ownership cannot be proven by a local build.

## Milestones and verification

1. Static localized routes, safe recovery, stable path functions and locale precedence.
2. Map-to-page navigation, direct selection and native share/clipboard fallback.
3. Unit checks, type checking, build; raw/no-JavaScript and mocked browser journeys
   at mobile and desktop sizes, with `?tiles=off` and zero external requests.

Affected areas: Astro pages/config, place-link domain helpers, locale controller,
map entry/selection binding, sharing UI, dictionaries, page styles and tests.
Rollback: revert this scoped change; catalog and province geometry remain unchanged.

## Limits

This implements a reviewable local subset of FR-017/018, INC-14/26/27/28.
ADR-011 delivery/URL choices above are implementation assumptions for owner review,
not a claim of formal ADR acceptance. Complete real content/verified arrivals,
final canonical origin, live redirect/crawl behavior, real-device native sharing,
Safari and screen-reader review remain pending. The discovery shell retains its
existing local-review noindex. No hosting, publishing, push or merge is included.

### Sourced content continuation

The owner's follow-up authorized collecting public Internet information for all three
places. See [research, photo candidates and conflicts](../../../docs/01-product/place-content-research.md).
Public pages now render optional plain-text descriptions/visit notes and source links,
plus description metadata. Missing English text falls back visibly to Spanish with
`lang="es"`; missing text is omitted. Source dates mean online consultation only.
Catalog parsing rejects malformed text, impossible dates, credential-bearing or
non-HTTPS source links; the public projection drops private fields including nested
source metadata. No media download, new dependency or external embed was added.

An isolated copied-source build under ignored `.cache/public-place-review/` exercises
missing descriptions, Spanish fallback, hostile text and draft/private exclusion in
all generated HTML, JavaScript and catalog output. The real catalog and `dist` are
not modified by this test. Run `npm.cmd run test:public-content`.

| Requirement / risk | Verification |
| --- | --- |
| FR-010 missing description translation | Unit helper cases and isolated built HTML language/fallback assertions |
| FR-018 no-JavaScript content and metadata | Public-page browser and generated-output checks in both locales |
| Draft/private data exclusion | Client catalog unit case and isolated build scan of HTML/JSON/JS |
| Unsafe content/source handling | Escaped script text in built HTML; invalid source schemes/credentials and dates rejected |
| FR-017 regression | Direct selection/reload/history, language and share journeys retained |

## Executed verification — 2026-10-19

Sourced-content follow-up: `npm.cmd run check`, `npm.cmd test` (46 passing), build,
`npm.cmd run test:public-content` (one isolated build passing), generated-output
inspection, public-page browser suite and all four category cases passed after the
new text/source fields. Page screenshots were reviewed again at 360 and 1440 px.
The earlier 41-test checkpoint and other regression results below predate this
content extension. Canonical behavior is additionally checked by the isolated build.

- `npm.cmd run check`: passed.
- `npm.cmd test`: 41 unit tests passed, including stable paths, draft/unknown
  resolution and explicit-link locale precedence without automatic persistence.
- `npm.cmd run build`: passed; six localized place pages, discovery and 404 generated.
- `npm.cmd run test:dev-build`: one integration test passed, including a build.
- `python tests/public-places-browser.py --origin http://127.0.0.1:4337`: passed;
  six no-JavaScript pages, unknown IDs/404s, mobile/desktop selection/reload/history,
  locale changes, denied/successful clipboard and native-share cancellation.
  Public pages and valid direct discovery links requested no geolocation.
- `python tests/public-places-output.py`: passed against `dist` without a site origin.
- Test-only canonical build: `PUBLIC_SITE_URL=https://tingo.example`, output under
  ignored `.cache/public-place-review/canonical-build`. Output inspection with
  `--directory .cache/public-place-review/canonical-build --site https://tingo.example`
  passed for absolute canonicals and both locale alternates. This reserved example
  origin is test-only, not a selected public domain; regular dist remains origin-free.
- Existing category browser checks (four cases), provincial viewport checks (two
  sizes), and geolocation browser checks (21 cases) passed. All browser suites
  reported zero external requests/page errors; no real device location or tiles used.
- Mobile/desktop screenshots inspected; no horizontal overflow on public pages.
  Evidence remains ignored under `.cache/public-place-review/`.

Native OS sharing, production HTTP/crawl behavior and actual host redirects were
not exercised. No fresh performance acceptance is claimed for this rendering change.
The owner confirmed local-only review for now; a future company subdomain is possible,
but none has been selected or configured.
