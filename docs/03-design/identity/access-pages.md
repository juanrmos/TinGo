# Separate public discovery and account pages — 2026-10-23

Current delivery: frontend refinement is committed on
`feature/workspace-frontend-refinement`, based on synchronized `develop` at
`9978c7a`. See the [source delivery checkpoint](../../05-delivery/session-handoff.md#source-delivery-on-git-flow-feature-branch---2026-10-27).
Earlier local/uncommitted statements retain their historical checkpoint scope.
No push, merge or deployment is included.

Status: owner-requested adjustment, implemented locally. The owner confirmed `/`
as the public link. This supersedes ACCESS-FR-001 and the common blurred-map
landing composition in PLATFORM-FR-017. Role permissions, shared public-place
links and administrator approval remain unchanged.

## Requirements and flow

| Requirement | Behavior and acceptance |
| --- | --- |
| ACCESS-PAGE-001 | `/` opens the public map/catalog without login, even when account access is enabled. Published place URLs remain public and preserve their locale/target. The public document contains no account forms or account-controller bundle. |
| ACCESS-PAGE-002 | `/login/` is a full-page staff/business-owner entry with a public-catalog link. It loads no map, tiles or geolocation. Valid unrestricted sessions redirect to `/workspace/`; restricted sessions must change their temporary password first. |
| ACCESS-PAGE-003 | `/workspace/` resolves the session on the server before rendering. Anonymous, expired or revoked sessions redirect to `/login/`; required password changes also return there. Role comes from the database-backed identity service, never the URL, local storage or a client-provided role. |
| ACCESS-PAGE-004 | Workspace uses the whole viewport with normal page scrolling, responsive forms and keyboard focus, without a modal or map background. Only administrators receive account-management markup; administrators/operators receive ownership-management markup; owners receive neither. |
| ACCESS-PAGE-005 | Workspace entry does not replace task authorization. Existing HTTP/application/SQL checks still enforce role, current account/session state, required password changes, recent reauthentication, CSRF, origin and optimistic versions. Operator submissions do not publish until administrator approval. |

Tourist: public root → explore/map/list → public place → public map. Staff/owner:
login → optional mandatory password change → workspace → available account task
or public catalog. Sign-out returns to login. Returning/reloading a private page
rechecks the session; browser restoration also performs a passive recheck.

The existing administrator account and ownership proposal workflows have moved
into the full-page workspace. This adjustment does not implement content editing,
dashboard statistics or assigned-business page lookup. Owners retain password,
sign-out and public-catalog access; their dedicated assigned-page list remains a
separate planned increment. No fake dashboard or assignment result is displayed.

## Security and implementation boundaries

`src/server/identity/access-pages.ts` invokes the existing `auth/session` handler
in process. It shares cookie parsing (including duplicate rejection), origin and
forwarded-peer checks and database session validation, without making HTTP calls
back to the server or adding a second cookie parser. Reads are passive and do
not renew the idle expiry. Errors fail closed; storage details are not rendered.
All account-page outcomes, including redirects/denials, use `Cache-Control:
no-store`. Private pages are excluded from indexing and use the existing security
headers. Redirect destinations are fixed local paths; private-route query strings
are rejected rather than accepted as return destinations.

Forwarded-peer and cross-site request restrictions are intentionally unchanged.
These routes use the current direct-Node trust model; production proxy/HTTPS
integration remains a separate deployment prerequisite. A separate URL is an
interaction boundary, not an authorization mechanism or a separate database.

Connected builds inject `/login/` and `/workspace/` from `src/server/routes/`.
Static builds have neither route. Public discovery no longer imports identity
controllers; account pages have their own client entry. Forms/one-time credentials
are cleared when leaving/hiding the relevant workspace, and sessions/CSRF tokens
remain in the existing host-only Secure/HttpOnly/SameSite cookies.

## Verification

- `npm run check`, `npm test`: TypeScript and all 130 default tests pass. Four new
  access-page HTTP tests cover anonymous/restricted/expired sessions, all roles,
  passive reads, redirect safety, duplicate cookies, origin/proxy rejection,
  disabled authentication and unavailable services.
- `npm run test:release` and `npm run build:server`: static release isolation and
  the connected server build pass; separate access/discovery client chunks are
  emitted. The existing dynamic-place `getStaticPaths` warning is unchanged.
- The three browser scenarios against the isolated access-site fixture pass:
  access pages, administrator accounts and ownership proposals/review. They use
  production guards/controllers over synthetic stores and native Chromium cookies.
  Coverage includes role-specific SSR markup, forbidden endpoint calls, password
  rotation, required changes, logout, expiry, reauthentication, optimistic conflicts,
  no automatic publication, keyboard navigation and 320/360/1440px layouts.
  Screenshots in `.cache/access-ui/` were visually inspected.
- `local-development-browser.py --origin http://127.0.0.1:4321 --skip-login` passes
  against the real local PostgreSQL app: public discovery, separate login, five
  markers, modal/media/directions, ten localized public pages and empty-catalog
  map initialization. The owner's chosen password was not requested or changed.

Browser scenarios mock/disable external resources; no production deployment,
proxy/cross-browser certification, database migration or real account mutation
is included. Owner-authorized source commits are `c1e3743` (local startup/catalog)
and `4f96667` (access pages); documentation follows in the containing commit.
No push, merge or deployment is included.


## Workspace presentation refinement - 2026-10-27

The workspace now uses role-filtered task navigation in the existing sidebar,
with grouped options and an inline, collapsible mobile menu at widths up to 800px.
Catalog summary and public page views sit side by side on wide screens and
stack below 1200px. The account strip separates role and task help; password access and sign-out
are in the workspace navbar. Login presentation and server-side authorization remain unchanged.

`WorkspaceNavigation.astro` renders the task controls; the browser coordinator
in `src/ui/identity/workspace-navigation.ts` invokes each existing task's Back
button before switching. Its original discard confirmation can cancel navigation;
closing also preserves the controller's credential cleanup and late-response
guards. Task selection exposes `aria-current` and keyboard activation retains
existing focus destinations. No application service, API or migration changed.

Workspace-specific semantic CSS properties retain the established palette:
ink `#18392d`, secondary text `#47634f`, action `#175e42`, surface `#edf4ef` and
border `#d1ded5`, with 8px group spacing and 32px section spacing. Styles are
scoped to the workspace and retain the existing focus ring and hidden states.

Verification: TypeScript and connected build pass; the default suite reports
235 passes and one platform skip. The disposable PostgreSQL/browser workspace
integration passes for dashboard, directories, content approval, private media,
owners, price reports and bilingual public subtypes. Access and account-management
browser regressions pass. `tests/browser/workspace-layout-browser.py` verifies
role navigation, task switching, password state, cancellation of unsaved changes,
focus and 320/375/768/1280/1440px reflow; final synthetic screenshots are ignored
under `.cache/workspace-layout/`. The Impeccable mechanical scan reported no
findings. The access fixture explicitly uses English Chromium locale to match
its existing English assertions, preserving its empty-storage security check.

These are local Chromium and automated checks, not physical-device, screen-reader,
full WCAG or production acceptance. No earlier screenshot baseline was captured
for this refinement. No real account, password or managed-local data was changed.


### Navbar and grouped sidebar follow-up

The administrator navigation lists Overview, Places, Images & rights, Business
assignments, Accounts and Reports under Workspace and Management groups, with
Settings anchored at the bottom; geometric SVG icons share one stroke style.
The 64px navbar shows the logo, a Workspace label and an avatar menu (role and
Sign out). Settings has General (View public places), Account (role) and
Security (Change password) sections and adds no new configuration. Operator and owner variants retain their server-filtered
tools. Images and rights opens the existing content controller and media details;
it introduces no separate permissions, upload flow or backend endpoint.

`WorkspaceNavbar.astro` owns public navigation, role, password and logout controls.
`WorkspaceNavigation.astro` owns task navigation and `WorkspaceIcon.astro` owns the
shared geometric icons. Existing control IDs and account/session handlers remain
intact. The workspace coordinator uses existing Back guards before navbar actions
or task switches; dismissing confirmation retains the pending task and edits.

On mobile, Menu exposes `aria-controls`/`aria-expanded`, expands navigation in the
normal document flow, closes after a selection and closes on Escape with focus
returned to the toggle. It is not a modal or a focus trap. Desktop navigation
remains visible and scrolls independently if viewport height is limited. The
sticky navbar preserves access to account actions while editing.

The layout browser regression includes the direct media shortcut, navbar discard
cancellation, mobile menu/Escape, keyboard selection and all role variants. Account
regressions now open the mobile menu before selecting Manage accounts. Screenshots
remain synthetic and local; no physical-device or assistive-technology acceptance
is inferred from the browser checks.
