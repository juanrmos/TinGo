# TinGO product context

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Tourists exploring Leoncio Prado on mobile and travelers planning remotely on desktop.
They want to understand a place, decide whether to visit, and find directions.
Administrators review and publish catalog changes, manage access and assignments,
and inspect aggregate page views. Operators prepare catalog/media/ownership
proposals, primarily on mobile. Business owners consult assigned public pages
and send price-status reports for staff review.

## Product Purpose

Help visitors discover real places around Tingo María through a map and useful
Spanish/English visitor information. No visitor account is required.

## Positioning

Discovery is limited to Leoncio Prado, with a map and bilingual public place
information. Published information follows administrator review.

## Operating Context

Public discovery starts at `/`; shared links open the selected place directly.
Account access uses `/login/` and role-guarded `/workspace/`. Public place pages
do not automatically request GPS; discovery follows the accepted location policy.
Directions use the device's current location in Google Maps. Workflows must
remain usable on mobile and desktop, including interrupted requests and retries.

## Capabilities and Constraints

- Preserve anonymous discovery, Spanish/English public links and existing IDs
  for surviving content.
- Operators propose changes; administrators approve public activation. Upload
  rights approval and content publication are separate decisions.
- Owner reports concern the currently inspected public price revision. They do
  not publish prices or refresh verification dates.
- Administrator statistics count aggregate page views, not unique visitors.
  Collection uses allowlisted public routes, no persistent visitor identifiers
  and no invented history before enablement.
- Removed information must leave metadata-only audit records. Whole-place
  operational erasure requires an approved withdrawal, explicit offline intent,
  independent export, cleanup and restore proofs. Shared/partial scopes need
  additional review; ordinary withdrawal does not prove erasure. Production
  independent storage and rollout require environment-specific acceptance.
- Production ingress, packaging, backup/restore, resource limits and real-device
  acceptance require environment-specific evidence. Local test success does not
  establish production readiness.

## Brand Personality

Clear, welcoming and practical, following the existing interface and owner's
explicit focus on tourist experience. Preserve the established TinGO identity.

## Anti-references

Technical catalog records presented as tourist pages, coordinate-led information,
unnecessary navigation, and content that obscures how to visit.

## Evidence on Hand

The five owner-supplied reference places, their visitor information and reference
image assets are recorded in `src/data/` and `public/images/places/`. Runtime
connected publication has its own validation and review rules. Missing arrival
checks, hotel rates, verification dates or rights evidence must not be invented.
Confirmed requirements are in `docs/data-platform/requirements/`; implementation
and verification checkpoints are in `docs/project/` and the capability contracts.

## Product Principles

- Help visitors decide whether and how to visit a real place.
- Preserve public access without requiring an account.
- Keep proposed/private information separate from approved public information.
- Make failed or uncertain work recoverable without claiming premature success.
- Minimize stored visitor data and distinguish missing evidence from zero.

## Design Principles

- Keep the map as browsing context; place details open in one focused modal.
- Lead with actual place photography and useful visitor information.
- Prioritize description, entry references and directions over technical metadata.
- Preserve language, selection and browsing context when opening/closing details.
- Keep sources and image credits available through progressive disclosure.

The implemented visual decisions that follow from these principles are recorded
in the [design brief](docs/product/design-brief.md).

## Accessibility & Inclusion

Spanish and English, mobile and desktop, keyboard focus and escape/close behavior,
readable contrast, reduced motion and content readable without map execution.
WCAG review is evidence-based; no certification is claimed.
