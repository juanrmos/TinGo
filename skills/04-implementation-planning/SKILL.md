---
name: 04-implementation-planning
description: >
  Create a scoped, dependency-aware technical execution plan from agreed requirements and
  repository architecture.
  Trigger: Before nontrivial feature implementations, migrations, or refactors; do not use for
  one-line routine edits.
license: Apache-2.0
metadata:
  author: paultb
  version: "1.0"
---

# Implementation planning

## Workflow
1. Inspect relevant code, tests, build scripts, guidance, and available execution environment before proposing changes.
2. Define current state, desired behavior, acceptance criteria, explicit exclusions and constraints.
3. Identify affected modules, files, interfaces, dependencies, external systems, migrations and permission implications.
4. Order work into small milestones with measurable checkpoints. Separate reversible changes from hazardous/irreversible ones.
5. Specify test strategy per milestone: unit, integration, contract, end-to-end and static checks as justified.
6. Surface key assumptions, uncertainties, decisions and rollback paths; flag approvals needed for destructive changes.
7. Propose a minimal first vertical slice, then follow-on increments. Do not fabricate effort estimates.
8. Present the plan and implement only when the user has asked for execution and permissions allow it.

## Output format
- Objective and acceptance criteria
- Repository evidence and constraints
- Milestones and their dependencies
- Files/components affected (confirmed or likely)
- Verification commands and pass/fail gates
- Risks, approvals, rollback

Keep planning proportional to risk and scope. Prefer explicit evidence to extensive speculative documentation.
