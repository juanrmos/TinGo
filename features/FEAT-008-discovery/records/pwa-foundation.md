# Public PWA foundation

Status: implemented locally on `feature/pwa-foundation`, based on `develop`
at `54d692c` (PR #43). Native installation acceptance is pending.

Source delivery: `4c51224` commits this PWA/static scope; `011b36e` commits the
connected continuation. See [delivery status](../../../docs/archive/session-handoff-2026-10-18-to-27.md).
Uncommitted statements in earlier verification checkpoints below are historical.

Later continuation: [checked Node ingress](../../../docs/05-delivery/deployment/trusted-ingress.md)
adds optional middleware delivery and local HTTPS/native-cookie verification.
Its synthetic TLS evidence does not complete device installation or deployed
HTTPS acceptance; the PWA behavior described here remains network-based.

## Scope and acceptance

FR-015's first increment adds installation metadata to discovery and both
localized public place routes. Supporting browsers can use their own install
action. Browsers without installation support retain the ordinary public site.
There is no custom install prompt, installation requirement or offline-download UI.

`/manifest.webmanifest` declares TinGO, stable identity `/`, start URL `/`, root
scope, standalone display and the existing green theme. Launching from the app
icon opens ordinary discovery and its existing language/location rules. Public
place links retain their path and language. Root scope includes same-origin
management routes when visited; it grants no authorization and changes no session,
role, CSRF or private response policy. Private pages do not promote installation.

Opaque PNGs at 192 and 512 pixels support manifest installation; the 512-pixel
icon keeps the existing map pin inside the maskable safe area. A 180-pixel Apple
touch icon and SVG favicon use the same shape. These are technical application
icons derived from the existing interface, not a new brand identity. Regenerate
PNGs after an SVG change with `node scripts/generate-app-icons.mjs`, using the
already installed Sharp dependency. Inspect the resulting icons before delivery.

## Delivery, caching and rollback

`AppMetadata.astro` owns public head markup. `preparePublicAssets` copies the
manifest and four icon files explicitly into both static and connected builds,
independently of the fixture-photo allowlist. No directory-wide copy is introduced.
The Docker build context also allowlists these five exact files, preserving the
exclusion of unrelated local assets. Nginx explicitly serves the manifest as
`application/manifest+json`, with the inherited security and revalidation headers.

The application registers no service worker and creates no Cache Storage entries.
Catalog, media, tile and private-session behavior remains network-based. There is
no offline-map promise, background synchronization or location persistence. The
browser's ordinary HTTP cache continues to follow deployment response headers;
the existing static Nginx policy revalidates non-fingerprinted assets. Future CDN
or connected hosting must also revalidate the manifest/icons and serve the
manifest with a JSON-compatible content type, preferably
`application/manifest+json`. Browser-controlled installed metadata refresh may
lag a deployment. Identity and start URL should remain stable across icon updates.

Production requires HTTPS; loopback is sufficient for local validation. HTTPS,
trusted ingress and installation acceptance on actual devices remain deployment
gates. A future service worker requires a separately reviewed cache/update policy,
including exclusion of private routes and provider tile rules.

Rollback removes the metadata component references and allowlisted assets. There
is no worker registration or application cache to retire. Previously installed
shortcuts are controlled by the browser/device and may remain until uninstalled.

Reference: [MDN installability requirements](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable).

## Executed verification

- `npm.cmd run check` and `npm.cmd test`: TypeScript and all 169 existing tests pass.
- `npm.cmd run test:release`: both release checks pass. The generated manifest,
  public-route links, touch icon and decoded opaque 192/512-pixel PNGs are checked
  alongside the existing restricted-photo and clean-rebuild protections.
- `python tests/integration/build/public-places-output.test.py --site https://tingo.example`:
  all three output checks pass.
- `npm.cmd run build:server`: connected build passes. All five installation
  assets in its client output were compared byte-for-byte with their source files.
- `python tests/browser/pwa-browser.py --directory dist`: actual Chromium parses
  the manifest without errors on discovery and Spanish/English place routes,
  retrieves icons and touch icon, reports no worker registrations/Cache Storage,
  and renders the mobile public page with no page errors or external requests.
  Reports include the browser version and CDP installability diagnostics; an
  empty diagnostics list is not proof of native installation acceptance.
  The script owns an ephemeral loopback HTTP server, uses disabled tiles and
  mocked geolocation, and shuts down its server when the process exits.
- The PNG icon and 360px public-page screenshot were visually inspected.

Evidence stays ignored under `.cache/pwa-review/`. Browser tests do not install
an operating-system application or prove native standalone behavior, install
promotion, HTTPS ingress, device/Safari support, offline availability or app-icon
metadata refresh. No database changes or production deployment were performed.

## Container delivery continuation — 2026-10-24

The first local implementation omitted the new files from `.dockerignore`'s
build-context allowlist. Normal host builds succeeded, but the container build
would lack required installation assets. This continuation adds only the manifest
and four exact icon paths and adds a dedicated Nginx manifest location with an
explicit MIME type. Existing cache/security headers are inherited; no immutable
caching is introduced for these stable URLs.

Executed `TINGO_BROWSER_TESTS=1 node --test tests/container/container.test.mjs`
against the explicit local `desktop-linux` engine. All six Node results pass,
including five HTTP subtests. Coverage includes exact packaged icon inventory,
manifest identity/scope/start/display, image/manifest MIME, GET/HEAD, ETag and
conditional 304 responses with `no-cache`, missing assets and security headers.
The existing restricted-file, catalog, public-route and log-privacy checks pass.
The real Linux image build also runs TypeScript and the static Astro build.

All three browser scripts pass against the actual Nginx output: ten no-JavaScript
pages plus discovery/modal/recovery; mobile/desktop staging-map behavior with
mocked tiles; and PWA metadata on discovery and both place locales. Chromium
147.0.7727.15 reports no manifest or installability errors on those three routes,
no service workers/Cache Storage, no page errors and zero live provider requests.
These results still do not install a native application or exercise real HTTPS.

Local test image: `tingo-local-test:1792895433352`, ID
`sha256:f889f2d0a07b05b3cd9a8b779e562dc1144a53b56cae4b56c3fa5a7b3b09e2a0`.
The reserved build origin is `https://tingo.example`; the image is test evidence,
not a release for a real hostname. The disposable container was stopped/removed
by teardown; the local image/build cache remains. Docker Desktop was initially
stopped and was started to run this check. No dependencies were added.

Host TypeScript and all 169 default tests were also rerun and pass. The source
remains local and uncommitted on `feature/pwa-foundation`. Native-device/Safari
installation, HTTPS/trusted ingress, connected production packaging and separately
reviewed shared/partial removal remain pending.
