# Staging basemap correction — 2026-10-20

Scope: restore the existing Leaflet/OSMF basemap at
`https://tingo-staging.zentrycorp.dev`. No provider migration, API key,
dependency update, infrastructure edit or deployment is included. The correction
is now recorded in local commit `2b0586477188007adf3b90a59446a921cfb7e4ee`
on `chore/dokploy-preparation` (verified at the documentation checkpoint).
The local remote-tracking ref matches; its live remote state and integration into
`release/v1.0.0` were not rechecked. No commit, push, merge or deployment was
performed by that documentation checkpoint. The previous audit established
that release commit `903cd9fd08852ebe06e67f0a2fd78dde5ae4f9bf` has the same files
as local base `1fb68c68a54f01770b75164b0d85d77aa2f99bb5`.

## Cause and correction

`src/config/tile-source.json` previously set `localDevelopmentOnly: true`.
The discovery entry (now `src/ui/discovery.ts`, formerly `src/map/discovery.ts`)
required both `import.meta.env.DEV` and a loopback hostname.
Astro production builds substitute false for DEV, so Leaflet never created the
tile layer. Independently, Nginx CSP allowed only self/data images and would have
blocked the provider even if the layer were enabled. Markers use local Leaflet
layers and therefore still worked. These were intentional preparation gates.

The source now declares `deployedHosts: ["tingo-staging.zentrycorp.dev"]`.
`tile-policy.ts` permits that exact host or loopback development; production
loopback, other deployed hosts and lookalike suffixes remain disabled. `?tiles=off`
still overrides both paths. Host scoping is an operational safeguard, not access
control. The browser, rather than PUBLIC_SITE_URL, determines the current host.
The allowlist must be explicitly reviewed if the staging hostname changes.

Nginx adds only `https://tile.openstreetmap.org` to `img-src`. No wildcard,
subdomain, script, font, connection, proxy or TLS relaxation is added. Browser
image loads do not need connect-src permission. All other security headers,
private staging noindex, genuine 404/405, media exclusions and runtime controls
are retained. A second CSP imposed by ingress can still block tiles; policies
intersect rather than override one another.

## Provider decision and restrictions

Reviewed primary sources on 2026-10-20:

- [OSMF raster tile policy](https://operations.osmfoundation.org/policies/tiles/).
- [Terms of Use](https://osmfoundation.org/wiki/Terms_of_Use).
- [Attribution guidelines](https://osmfoundation.org/wiki/Licence/Attribution_Guidelines).
- [Privacy policy](https://osmfoundation.org/wiki/Privacy_Policy).
- [Copyright/licensing](https://www.openstreetmap.org/copyright).

OSMF permits ordinary interactive web viewing with policy-compliant requests;
deployment alone does not require a different provider. The endpoint remains
`https://tile.openstreetmap.org/{z}/{x}/{y}.png`, without subdomains or keys.
Capacity is limited, with no published fixed numeric quota or SLA; blocking can
occur without notice. This is suitable for modest interactive staging evaluation,
not evidence of production capacity. Recheck terms before broader use.

Preserve visible linked `© OpenStreetMap contributors` attribution, including on
mobile and while cards are open. The existing overlay and collision avoidance
remain. Settings now link to provider privacy and terms alongside the existing
notice that providers see the viewed map area.

Browser-native image requests use the browser User-Agent, normal HTTP caching
and a Referer. Retain `strict-origin-when-cross-origin`: it sends the staging
origin without page paths, queries or coordinates. Do not add no-referrer,
cache-busting parameters, no-cache request headers, anonymous tile proxies,
service-worker prefetch, archives or offline tile downloads. Leaflet retains
`keepBuffer: 0`, `updateWhenIdle: true`, `updateWhenZooming: false`, no retina
expansion and no world wrapping. Only interactive viewport tiles are requested.
Browser cache eviction/settings can affect reuse; inspect real browser cache
behavior without disabling its cache. Nginx asset caching does not control these
direct third-party requests.

OSMF/CDN receives the user's public IP, browser metadata, requesting origin and
tile coordinates, revealing the viewed area. GPS coordinates are not uploaded
as a separate payload, but following location changes the requested map area.
Private ingress does not hide this metadata from the tile provider. No TinGO
cookies, Cloudflare Access token or application authorization is intentionally
forwarded to the provider; no credentialed tile fetch/proxy is introduced.

## Verification and acceptance

Regression cases cover host/mode/opt-out policy, the exact CSP image allowance,
real production bundles behind local Nginx, successful tiles and failed-tile retry,
mobile/desktop attribution, simulated geolocation, category/radius filtering,
markers, zoom, details, directions links and provider-free behavior.

`tests/staging-map-browser.py` exposes a virtual staging origin only inside
Playwright routing. Application responses are forwarded exclusively to the
loopback container; every provider request is fulfilled with synthetic PNG data.
The real staging server and live OSMF tiles are never contacted. This exercises
the production host guard and browser-enforced CSP without provider load or
automated live pan/zoom. It checks Referer, request type and absence of query/cache
bypass. It cannot prove live provider availability, real GPS or browser cache reuse.

Executed locally on 2026-10-20:

| Command/check | Result |
| --- | --- |
| `npm run check` | Passed TypeScript checking |
| `npm test` | 58/58 passed, including host/mode/opt-out regression |
| `npm run test:release` | 2/2 passed; two static builds, origin validation, canonical routes and restricted-media exclusion |
| `npm run test:image-service` | 1/1 passed |
| `npm run test:public-content` | 1/1 passed |
| `npm run test:dev-build` | 1/1 passed; development/build dependency-cache isolation |
| `TINGO_BROWSER_TESTS=1 node --test tests/container.test.mjs` | Final run 5/5 passed, local Linux amd64 Nginx and both browser scripts |
| Production browser scripts within container suite | Ten no-JS routes, CSP/catalog recovery; mobile/desktop virtual staging tests; unrelated image and tile-host fetch probes blocked by CSP |
| `tests/province-browser.py` | Both 360/1440 viewport checks passed with mock tiles |
| `tests/geolocation-browser.py` | 18 scenarios passed |
| `tests/categories-browser.py` | Four scenarios passed |
| `tests/recovery-browser.py` | Final isolated run on loopback port 4341: 23 scenarios passed |
| `git diff --check` | Passed |

The new production test initially assumed the 15 km GPS filter showed all five
markers and that All places left Settings open. Both test assumptions were
corrected to follow the existing UI behavior; no application workaround was added.
The older recovery suite also expected the now-restricted hotel photo; its photo
failure/stall cases now use the approved cave image, preserving media safeguards.
One subsequent recovery attempt failed its initial catalog wait; the complete
isolated rerun passed without another application change. No unexplained failure
is presented as a successful execution.

The final container run retained local image `tingo-local-test:1792487008787`,
config ID `sha256:12fd54368a9f34acd5e8f72ffb0f2b5d4711a3ad13abb1d14ea4211b0d54fc12`.
Test containers were removed by teardown. Build cache/local images and ignored
browser evidence remain. This is a test-origin image, not the future staging
release artifact. No fresh vulnerability scan is claimed.

Recommendation: GO for review/integration of this scoped fix once authorized;
deployment remains a separate decision with existing security/access gates and
a bounded manual provider/HTTPS/cache/GPS smoke check still outstanding.

## Applying through Dokploy after authorization

1. Review/authorize integration of this exact change into `release/v1.0.0`, then
   separately authorize commit/push. Recheck the current release tip and record
   the new approved source SHA; do not reuse the old revision label for new code.
2. Keep Dockerfile `Dockerfile`, context `.`, target `runtime`, internal HTTP
   port 8080, branch `release/v1.0.0`, existing private HTTPS route and Autodeploy OFF.
3. In Environment → Build-time Arguments retain
   `PUBLIC_SITE_URL=https://tingo-staging.zentrycorp.dev` and set
   `SOURCE_REVISION` to the new approved full SHA. No tile environment variable,
   API key, NODE_ENV or PORT entry is needed. Keep runtime settings/secrets empty
   and Create Environment File OFF unless separately reviewed requirements exist.
4. After separate deployment authorization, use Deploy to fetch/build the new
   source. Reload cannot replace the compiled JS or Nginx configuration. Rebuild
   alone may reuse already-downloaded source; verify the fetched SHA first.
5. Through the approved private route, make one bounded manual visit: inspect
   effective CSP/Referer, tile 200/cache behavior, attribution, markers, filtering,
   GPS permissions, detail/direct routes and directions. Do not automate traffic
   against OSMF. Verify unauthorized access remains denied and `?tiles=off` works.
6. Retain the previous image/config for rollback. If deployment fails, use that
   artifact rather than rebuilding a mutable old tag. Previous tile-disabled
   behavior is an expected limitation of that rollback.

Existing security exceptions, restricted-source photograph rights, private-ingress
verification and build-resource controls are not accepted or resolved by this
fix. Historical deployment/security reports remain evidence for their original
snapshots; their tile-disabled descriptions are superseded only within this scope.
