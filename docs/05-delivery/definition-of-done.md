# Definition of done

When a change counts as delivered, and the working rules that surround delivery. The criteria come from the architecture proposal and application readiness; the working rules are carried forward from the 2026-10-19 handoff, where they were recorded as "Working constraints", and the owner can revise them.

## A change is done when

- Each scoped acceptance criterion has a recorded result, and unresolved failures and limitations stay visible ([architecture, Definition of done](../03-design/architecture/architecture.md)).
- The relevant checks ran at the smallest sufficient level, then the TypeScript check and the default suite; changes to Astro imports or scripts also ran build and browser checks ([making a change](../04-engineering/repository-structure.md#making-a-change), [testing strategy](../04-engineering/testing-strategy.md)).
- TinGO-owned controls and pages received keyboard, focus and accessibility review, and both usage contexts (on-site mobile, remote planner) were considered (F-13).
- Status is stated with the project vocabulary: implemented, partial, superseded or deferred proposal ([application readiness](application-readiness.md#requirement-precedence-and-status-vocabulary)).
- Documents are in their owning phase folder, reachable from the [documentation index](../README.md), with links repaired when files move.
- Claims are honest: a local pass is not production readiness, and unrun or unverified boundaries are reported ([PRODUCT.md](../../PRODUCT.md#capabilities-and-constraints)).
- No secrets or private rights evidence are exposed.

## Delivery rules (from the 2026-10-19 handoff)

- Use small local Conventional Commits and stop at agreed checkpoints for owner review.
- No push, merge or tag without explicit owner authorization.
- Before requesting command approval, show the full script. If a command fails, report the exact error and stop for owner direction; do not silently retry.
- Ask before additional downloads or dependencies.
- Automated browser tests use `?tiles=off`; never request live tiles or automate live-provider pan and zoom.
- Private evidence and the original national dataset stay out of Git.
- Older README and planning documents contain pre-implementation statements; do not mistake them for the implemented state recorded in the delivery documents.

The original wording, with its dated context, is in the [handoff archive](../archive/session-handoff-2026-10-18-to-27.md#working-constraints). Current delivery state is in [implementation status](implementation-status.md) and the [live handoff](session-handoff.md).
