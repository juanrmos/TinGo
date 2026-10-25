---
name: 04-task-decomposition
description: >
  Break an approved feature or implementation plan into independent, testable engineering tasks
  with ordering and clear completion conditions.
  Trigger: When scope needs a backlog or agent-parallel work allocation.
license: Apache-2.0
metadata:
  author: paultb
  version: "1.0"
---

# Task decomposition

## Workflow
1. Use the source requirements and architectural constraints. Avoid creating new scope.
2. Split by observable vertical slices and clear ownership, not arbitrary line counts or files alone.
3. Give each task: ID, objective, prerequisites, touched components, expected artifact, acceptance checks and definition of done.
4. Separate exploration/spikes from implementation work where uncertainty is material.
5. Build a dependency graph; identify which tasks can run independently and which share files, migrations or contracts.
6. Keep each task narrowly reviewable; if it has many independent acceptance criteria, split it.
7. Include required regression, integration, documentation and rollout tasks where applicable.
8. Reconcile coverage against every requirement and call out unassigned requirements.

## Task format
`TASK-001 | Goal | Depends on | Scope | Acceptance checks | Verification | Risk`

## Guardrails
Do not describe tasks as complete without implementation and executed verification evidence. Avoid parallelizing overlapping edits in the same working tree; prefer separate Git worktrees and integration review.
