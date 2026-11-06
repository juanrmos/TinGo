# Product scope

This page summarizes what TinGO covers and what it leaves out. The requirements baseline owns the detail; when documents disagree, follow the precedence rules in [application readiness](../05-delivery/application-readiness.md#requirement-precedence-and-status-vocabulary), where later owner decisions supersede earlier wording.

## In scope

- Public map discovery with radius controls, place cards, external directions and contact, a bilingual (Spanish/English) interface, administrator catalog management, a PWA foundation and recoverable network errors ([requirements, Scope](../02-requirements/requirements.md#scope)).
- Discovery limited to Leoncio Prado. The owner-approved province polygon and the Tingo María reference point (-9.29532, -75.99574) are recorded as decision D-01; the default radius is 15 km and the maximum selects the whole province ([F-04](../02-requirements/requirements.md#confirmed-facts), [D-01](../02-requirements/requirements.md#decision-register-and-review-gates)).
- Later owner decisions added staff roles and workflows: operator proposals with administrator approval, owner price-status reports, an aggregate page-view dashboard and metadata-only audit for removed content. See [access and entry](../02-requirements/access-entry-requirements.md), [owner decisions](../02-requirements/owner-decisions.md) and [landing, dashboards and reports](../02-requirements/landing-dashboard-alerts.md).

## Launch size

About 30 places is a launch target, not a cap or a quality gate. Launching fewer complete, verified places is acceptable; completeness and verification take priority (F-02).

## Out of scope or deferred

- Prices and services without a fixed verified public location are excluded from the MVP (D-11). A guide, agency, transport or rental business with a fixed verified location may be listed as a normal place.
- Guaranteed offline viewing, user-selected downloads, background synchronization and offline routes are deferred; PWA does not mean guaranteed offline maps.
- Bookings, payments, commissions, promotions, text search, reviews, favorites and itinerary planning stay out unless added by an explicit scope revision.

The "Deferred" paragraph in the requirements baseline predates the later role and report scope above; use it for the offline, commerce and search exclusions only.
