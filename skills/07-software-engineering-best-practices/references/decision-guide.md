# Branching and quality decision guide

## Choose a branching strategy

1. Inspect AGENTS.md / CLAUDE.md, CONTRIBUTING, CI workflows, branch protections where accessible, and recent merged changes. Follow the documented strategy; branch names alone are not proof of policy.
2. If policy is absent and the user asks for a recommendation, prefer trunk-based / GitHub Flow for one actively deployed version with CI/CD and frequent integration.
3. Recommend GitFlow only when scheduled stabilization, parallel support, or release coordination justifies develop and release branches.
4. Use maintained version branches when multiple shipped versions need fixes. Identify each target and verify backports independently.
5. If the choice affects an active release or maintenance commitment and evidence is insufficient, clarify that decision before changing branch structure. For a routine patch, continue with the current authorized branch and disclose the assumption.

Do not create remotes, switch branches over user changes, initialize Git, or perform delivery operations merely because a strategy recommends them. Existing authorization and repository policy govern execution.

## Select checks by impact

| Change | Relevant verification |
| --- | --- |
| Documentation or configuration | Validate affected syntax, links, or configuration with existing tools; inspect the diff. |
| Local logic or bug fix | Run relevant existing tests and static checks; add a regression case when feasible. |
| API or integration | Check compatibility, boundary validation, failure behavior and affected integration tests. |
| Critical user flow | Exercise relevant end-to-end coverage if available, including recovery and authorization paths. |
| Data migration | Check representative data, integrity constraints, compatibility during rollout, and the project's rollback or recovery plan. |
| Dependencies, CI or deployment | Review lockfiles, trusted sources, permissions and affected pipeline/build checks. Require authorized deployment and applicable release gates. |

Use repository-defined commands and thresholds. Avoid adding infrastructure or exhaustive tests for a low-impact change without a concrete need. Missing tooling is a verification limitation, not a passing result. Do not confuse a successful local check with CI success or production readiness.

## Resolve uncertainty

Choose the smallest reversible change consistent with acceptance criteria. Ask only when unresolved ambiguity could cause incompatible behavior, data loss, unauthorized publication, or a consequential policy decision. Report observed results separately from recommendations and pending checks.
