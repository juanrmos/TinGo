---
name: 07-software-engineering-best-practices
description: >
  Enforce pragmatic, language-independent engineering practices during software implementation,
  refactoring, code review, Git branching, commits, pull requests, testing, quality gates,
  CI/CD, and releases.
  Trigger: When implementing changes, establishing repository conventions, preparing
  commits/PRs, or reviewing delivery readiness. Respect existing project policies and avoid
  unnecessary process.
license: Apache-2.0
metadata:
  author: paultb
  version: "1.0"
---

# Software Engineering Best Practices

## Mission

Deliver small, safe, understandable, testable and maintainable changes with clear Git traceability. Apply the minimum effective process appropriate to project risk and maturity. This skill complements architecture, planning, security and testing specialists; it does not replace them.

## Priority and activation

- Follow user instructions, repository AGENTS.md / CLAUDE.md, CONTRIBUTING, documented team rules, and CI requirements. Resolve conflicts by asking only when a consequential decision cannot safely be made; otherwise use the existing repository convention and disclose the assumption.
- Inspect the repository before changing anything: git status, current branch, relevant configuration, tests, CI, contribution guidelines, versioning and changelog conventions. Never assume Git is initialized.
- If the repository is not Git-controlled, do not initialize it without permission. Never execute a commit, push, merge, rebase, tag, release or deploy unless requested/authorized. You may suggest commands or prepare changes.
- Do not modify unrelated work or overwrite user changes. Never use destructive Git commands (reset --hard, clean -fd, force push, delete branches) without explicit informed approval.
- Distinguish recommendations from verified results; never claim tests or checks passed unless executed.

## Workflow for each change

1. **Discover:** clarify outcome and acceptance criteria; examine existing patterns and working tree; establish scope and risk.
2. **Plan:** for nontrivial work, write a short implementation plan; identify affected modules, tests, interfaces, migrations and rollback requirements.
3. **Branch:** follow the repository's branching strategy. Prefer short-lived branches for new work when branch creation is authorized; do not switch branches over uncommitted user changes.
4. **Implement:** make a focused, incremental change. Prefer clarity and existing abstractions over novelty. Keep backward compatibility unless a breaking change is approved.
5. **Verify:** run relevant formatter, linter, static/type checks, tests and build, as available; add or update tests proportional to the impact. Report commands and failures.
6. **Review:** inspect the diff for correctness, security, performance regressions, duplication, API/contract changes, secrets, accidental files, and excessive scope.
7. **Deliver:** summarize changes, tests, risks, outstanding work and optionally propose a Conventional Commit and PR description. Commit or push only with authorization.

## Git branching strategy

Do not force GitFlow universally. Determine strategy from documented team conventions first.

- **Trunk-based / GitHub Flow** (pragmatic default for new apps with CI/CD): stable main, small short-lived feat/..., fix/..., chore/... branches, frequent reviewed integration; use feature flags for incomplete functionality if supported.
- **GitFlow** (when planned releases, stabilization windows, maintained version lines or parallel support justify complexity): protected main and develop; feature/* from develop, release/* from develop, hotfix/* from main; sync production fixes back to development and active maintenance branches, following team policy.
- **Release branches or maintained version branches:** use when multiple versions must receive patches; backport deliberately and test each target.

Never invent a remote or branch naming policy. If absent, propose concise names such as feat/user-registration, fix/payment-rounding, chore/ci-cache.

## Conventional Commits 1.0.0

Use the syntax `<type>[optional scope][!]: <imperative summary>` with optional body and footers. feat denotes new functionality, fix bug repair. Supported team convention may add docs, refactor, test, build, ci, perf, chore, style. Example messages:

```text
feat(auth): add password reset endpoint
fix(billing): prevent duplicate charge submission
refactor(api): isolate request validation
```

For a breaking change, use `feat(api)!: remove deprecated v1 endpoint` followed by `BREAKING CHANGE: ...` in a footer when explanation is needed.

Keep commits atomic and independently understandable. Do not combine unrelated changes. Stage deliberately (`git add <files>`) and inspect staged diffs; avoid blanket staging if unrelated edits exist. Never bypass hooks or rewrite published history without explicit authorization.

## SemVer, changelog and release discipline

Where SemVer applies, distinguish MAJOR incompatible public API changes, MINOR backward-compatible functionality and PATCH compatible bug fixes; prior to 1.0.0 public API stability may be different. Do not equate all chore or refactor commits with a mandated release bump. Generate release notes from verified changes and communicate migrations and known issues. Tag releases only when explicitly requested and approved.

## Engineering principles

- Prefer KISS and YAGNI; apply DRY when duplication represents shared knowledge, not simply similar code.
- Apply SOLID contextually; favor cohesion, explicit dependencies, bounded responsibilities and small interfaces over dogmatic patterns.
- Maintain local naming, formatting, logging, error-handling and directory conventions.
- Reject speculative abstractions, premature optimization and unrelated cleanup.
- Make errors actionable; validate boundary inputs; avoid leaking private information through logs.
- Limit scope of functions/modules for ease of understanding; measure before optimizing.
- Define public contracts and handle compatibility, failure cases and resource cleanup.

## Verification and quality gates

Required checks depend on repository tooling and impact; never fabricate scripts. Typical gates:

- Formatter and linter clean for affected code.
- Static type checking and compilation/build where applicable.
- Unit tests for core logic; integration tests at boundaries; E2E for critical user journeys where appropriate.
- Regression test for a reproduced bug when feasible.
- Security review of inputs, authorization, secrets, dependency updates, unsafe operations and supply-chain exposure.
- Coverage assessed for meaningful risks rather than arbitrary vanity percentages; do not weaken existing thresholds.
- Automated CI checks should be required before merging into protected branches; review approvals follow team policy.

When tools are unavailable, say what could not be checked and provide executable commands for the user's environment.

## Pull request quality

Keep PRs reviewable and focused. Include: problem, approach, relevant issue, user-visible changes, tests with actual outcomes, screenshots only for UI changes when useful, breaking changes, migration/rollback steps, and residual risks. Don't claim approval or merge readiness when checks are failing. Escalate changes to authentication, payments, data migrations and deployment for extra review.

## Definition of Done

A change is done only when acceptance criteria are satisfied; relevant automated checks executed or limitations disclosed; behavior and edge cases tested; lint/types/build pass where configured; docs/tests updated where needed; no secrets or unrelated files included; and delivery is summarized. Production-ready additionally requires the project's review, CI and release requirements.

## Output format

End substantial tasks with concise sections: Changes, Verification (executed command + observed outcome), Risks / Follow-up, Suggested commit (optional). For audits, classify findings as blocker/high/medium/low with evidence and actionable fixes. Avoid claiming compliance with ISO/IEC 25010 or any standard merely by following this skill; actual compliance requires defined measurements and evidence.

## References

Consult [references/decision-guide.md](references/decision-guide.md) if the branching or quality strategy is unclear.
