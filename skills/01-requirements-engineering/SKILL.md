---
name: 01-requirements-engineering
description: >
  Translate a feature idea or ambiguous stakeholder request into verifiable functional and
  quality requirements before design or coding.
  Trigger: For new feature discovery, requirement clarification, or scope changes; not for a
  simple isolated bug fix.
license: Apache-2.0
metadata:
  author: paultb
  version: "1.0"
---

# Requirements engineering

## Workflow
1. Inspect the user's goal, existing behavior, repository conventions and relevant constraints. Do not assume product details from code alone.
2. Separate confirmed facts, assumptions, unanswered questions and out-of-scope items. Ask only decision-blocking questions; for nonblocking issues, state assumptions.
3. Define actors, goals, workflows, business rules, inputs/outputs, error paths, permissions, data constraints and integration requirements.
4. Write uniquely identified functional requirements (FR-001...) using testable language, avoiding vague words such as "fast" or "easy" without measures.
5. Document quality requirements (QR-001...) with measurable targets only when stakeholders supply or approve the targets. Consider reliability, performance, security, usability, maintainability and scalability where relevant.
6. Add acceptance criteria for normal, boundary, invalid and permission-sensitive behavior, ideally Given/When/Then.
7. Build a trace table: requirement -> acceptance criterion -> planned verification. Highlight contradictions and missing decisions.
8. Review for correctness, clarity, completeness relative to scope, consistency, feasibility, and verifiability. Do not implement unless requested.

## Output
- Goal and scope; stakeholders and constraints
- Numbered functional and quality requirements
- Business rules and edge cases
- Acceptance criteria and traceability
- Open questions, assumptions and risk register

## Guardrails
Do not invent stakeholder commitments, compliance obligations, SLAs or benchmarks. Keep terminology aligned with project language. Prefer small, changeable specifications to unnecessary paperwork.
