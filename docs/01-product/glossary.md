# Glossary

Terms as the project documents define or use them. Each entry names its owning source; this page does not redefine anything.

| Term | Meaning |
| --- | --- |
| Visitor | An anonymous public user. No visitor account is required ([access and entry](../02-requirements/access-entry-requirements.md#domain-concepts-and-rules)). |
| Account | An authenticated identity using email and password. Administrators provision accounts. |
| Role | Administrator (full control), operator (prepares catalog, media and ownership proposals) or business owner (opens their business's public page and sends price-status reports). |
| Session | Authenticated access with a 30-minute idle and 8-hour absolute expiry ([session policy](../02-requirements/owner-decisions.md#session-policy-selected-under-delegated-judgment)). |
| Place, business, provider, account | Distinct concepts. One business may have several place pages; each place has zero or one business ([data platform](../03-design/data-platform/README.md#confirmed-decisions-and-proposed-defaults)). Public contact details never prove ownership. |
| Business ownership (assignment) | An operator proposes an assignment and an administrator approves it. One current owner per business; one owner may own many businesses. |
| Proposed / approved / published | Operators propose changes and administrators approve public activation. Only published records enter public discovery (BR-01). |
| Media | The workspace area for private image upload and rights review ([FEAT-011](../../features/FEAT-011-media-upload/spec.md)). |
| Rights review | The administrator's decision on an upload's permission and credit. Rights approval and content publication are separate decisions ([PRODUCT.md](../../PRODUCT.md#capabilities-and-constraints)). |
| Province boundary | The owner-approved Leoncio Prado polygon that limits discovery (decision D-01). |
| Verified coordinates vs. arrival destination | A place has verified marker coordinates; its directions destination can differ, for example a trail entrance (BR-02, BR-03). |
| Price-status report | An owner report about the currently inspected public price revision. It does not publish prices or refresh verification dates ([FEAT-010](../../features/FEAT-010-price-reports/spec.md)). |
| Aggregate page views | The administrator statistic. It counts allowlisted public-route views, not unique visitors ([FEAT-012](../../features/FEAT-012-admin-dashboard/spec.md)). |
| Metadata-only audit | What remains after removal: removed information leaves audit metadata only ([FEAT-006](../../features/FEAT-006-removal/spec.md)). |
| Stable identifiers | Categories and translations use stable IDs; display names are never identity keys (BR-07). |
| Discover | The discovery entry action that opens all places or the category grid (FR-009). |

For the conceptual model behind these terms see the [domain model](../03-design/architecture/domain-model.md).
