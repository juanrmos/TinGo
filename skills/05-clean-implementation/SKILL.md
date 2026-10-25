---
name: 05-clean-implementation
description: >
  Implement approved application features and bug fixes with simple, readable, correct, modular
  and maintainable code following repository conventions.
  Trigger: When actually writing or changing production code; coordinate with requirements, plan
  and tests as needed.
license: Apache-2.0
metadata:
  author: paultb
  version: "1.0"
---

# Clean implementation

## Goal
Ship the smallest correct change that satisfies acceptance criteria and remains easy to understand, test and evolve. Prioritize correctness and project conventions over stylistic dogma.

## Procedure
1. Read repository instructions, affected implementation, callers, interfaces, relevant tests and acceptance criteria. Check `git status`; never overwrite unrelated work.
2. Identify the behavior to change, key invariants, failure modes, security/authorization boundaries and backward compatibility expectations. Resolve blocking ambiguity before changing contracts.
3. Select a minimal approach. Prefer existing idioms and framework facilities; avoid new dependencies or abstractions without a concrete need.
4. Implement a cohesive vertical slice with descriptive domain names, small focused functions and explicit data flow. Keep side effects and dependencies understandable.
5. Separate domain rules from transport/storage details where it materially improves testability; avoid layers or interfaces used only once with no benefit.
6. Apply SOLID pragmatically: single reasons to change, safe substitution, small meaningful interfaces and dependency direction, not mechanical class proliferation.
7. Handle invalid inputs, edge cases, error propagation, permissions, concurrency and transactions when relevant. Do not log secrets or leak sensitive details.
8. Add/update tests tied to behavior and regressions; run focused checks, then available broader checks if affordable. Never claim unexecuted checks passed.
9. Inspect the diff for unnecessary complexity, duplication, dead code, side effects, hidden state, broken compatibility and unrelated edits. Remove incidental changes.
10. Report changed files, design tradeoffs, evidence of verification and residual risks.

## Review questions
- Is the behavior correct on success, failure and boundary paths?
- Can a teammate understand names and intent without reading a long comment?
- Is each module cohesive and are dependencies explicit and appropriately directed?
- Is abstraction justified by a real variation point or coupling issue?
- Is code easier to test and change than before?
- Is the change narrowly scoped with meaningful automated verification?

## Avoid
Speculative architecture, blanket DRY extraction, overuse of patterns, silent catches, unnecessary flags, premature optimization, bypassing tests and broad rewrites. Seek approval before destructive or production-facing actions.
