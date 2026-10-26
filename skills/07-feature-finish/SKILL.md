---
name: 07-feature-finish
description: >
  Finish a feature by documenting changes and pending work, validating the implementation,
  creating commits and pushing. Trigger: The user requests feature completion or delivery;
  creating or installing this skill does not run its workflow.
metadata:
  author: "paultb"
  version: "1.0"
  upstream-name: "feature-finish"
---

# Feature Finish

Execute the following phases in order within the scope requested by the user.
Respect explicit session instructions, project conventions and environment
permissions. Do not commit or push if the user excludes those actions.

## Phase 1: Documentation

1. Review the implemented changes.
2. Identify completed and pending functionality.
3. Use the existing documentation skill: `07-documentation-writer` in this project, or the available equivalent. Read its `SKILL.md` before applying it.
4. Update the project's traceability documents, preserving the distinction between current and historical results.
5. Do not invent functionality or results.

## Phase 2: Validation

1. Inspect `git status` and `git diff`, including staged changes and new files.
2. Run the appropriate tests for the scope and project commands. Reuse previous evidence only if it matches the current changes exactly; report what ran and what could not be verified.
3. Verify that changes to deliver contain no secrets or sensitive files, without displaying their contents in output.
4. Stop the process if there are critical failures.

## Phase 3: Commits

1. Use the existing commit skill. In this environment, `07-software-engineering-best-practices` covers commits and Git delivery; prefer a project-specific skill if available. Read its `SKILL.md` before applying it.
2. Include documentation changes.
3. Create coherent, descriptive commits following repository conventions.
4. Stage files explicitly; do not include changes unrelated to the feature or overwrite the user's work.
5. Review the staged diff before each commit. If the feature is already committed, verify its commits and do not create empty commits or rewrite published history.

## Phase 4: Push

1. Identify the current branch and its destination remote from repository configuration and context.
2. Confirm that it is not a protected branch, according to project policies and available remote configuration. Stop on a detached HEAD or if an allowed destination cannot be established; do not guess the remote or switch branches to bypass protections.
3. Verify that the feature commits exist and review which commits will be pushed; stop if they include unauthorized unrelated work.
4. Perform a normal push to the remote branch. Configure upstream for a new branch when the destination is established.
5. Never use `--force`, `--force-with-lease` or variants that force an update.
6. Verify the command result and tracking state. A remote rejection is a failure; do not resolve it through unrequested merges, rebases or protection changes.

## Phase 5: Summary

Report:

- Updated documentation.
- Executed validations and their results.
- Created commits or verified existing commits, with their hashes.
- Branch and remote used.
- Push result.
- Pending work.
- Errors or blockers encountered.

If a phase fails, stop and report the problem, identifying the phase, the error,
completed actions and what was left unexecuted. Do not claim that a pending or
failed phase was completed.
