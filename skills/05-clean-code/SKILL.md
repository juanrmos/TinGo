---
name: 05-clean-code
description: >
  Improve code readability, naming, control flow and local design while preserving behavior.
  Trigger: For clean-code cleanup or readability evaluation; for feature implementation prefer
  05-clean-implementation.
license: Apache-2.0
metadata:
  author: paultb
  version: "1.0"
---

# Clean code cleanup

1. Confirm the scope and whether behavior must remain unchanged. Review tests and local conventions first.
2. Locate concrete readability costs: ambiguous names, dense branching, mixed responsibilities, long parameter lists, hidden side effects, duplication with real maintenance cost and misleading comments.
3. Make the smallest improvement that reduces cognitive load. Prefer expressive names, straightforward control flow and explicit contracts.
4. Extract functions or types only when boundaries become clearer; do not turn every helper into a service or interface.
5. Preserve public behavior, errors, timing-sensitive contracts and performance constraints. Add characterization tests before risky restructuring.
6. Run formatting, lint/type checks and relevant tests; review the diff for accidental behavior changes.
7. Explain the specific maintenance problem solved and the evidence that behavior remains intact.

## Heuristics, not laws
Short code is not always readable. DRY is not a mandate to unify unrelated concepts. SOLID is a tool for changeability, not an instruction to add layers. Prefer repository consistency to personal formatting preferences.
