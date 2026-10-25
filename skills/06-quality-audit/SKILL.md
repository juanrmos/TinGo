---
name: 06-quality-audit
description: >
  Audit an existing codebase or change set for maintainability, reliability, security,
  testability and other relevant software quality attributes using concrete evidence.
  Trigger: For quality assessments, technical-debt triage or quality gates; not as a replacement
  for functional tests.
license: Apache-2.0
metadata:
  author: paultb
  version: "1.0"
---

# Software quality audit

1. Agree on purpose, scope, critical quality attributes, baseline and risk appetite. Prefer relevant ISO/IEC 25010:2023 attributes without assuming all matter equally.
2. Inspect architecture, source, change history when available, test suites, CI configuration and static analysis outputs such as SonarQube.
3. Collect reproducible findings: file/line, specific behavior or coupling problem, impact, evidence and proposed remediation.
4. Assess maintainability through modularity, reusability, analyzability, modifiability and testability. Examine cycles, complexity, duplication, change hotspots, boundaries and test difficulty in context.
5. Consider security, correctness, reliability, performance, interoperability and scalability only as evidenced and relevant. Do not claim load capacity or vulnerabilities without appropriate evidence.
6. Distinguish tool findings from confirmed defects; note false positives, unknowns and measurement limits.
7. Prioritize by impact, likelihood, affected users, cost and remediation risk, not metric scores alone.
8. Suggest targeted fixes and verification gates; identify missing tests or monitoring. Avoid mass refactoring merely to improve numeric grades.

## Output
Executive summary; findings ranked critical/high/medium/low; evidence and paths; quality-attribute mapping; actions; required checks; blind spots. Clearly distinguish executed vs proposed validations.
