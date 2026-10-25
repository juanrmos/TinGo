---
name: 03-api-contract-design
description: >
  Design explicit HTTP, event or RPC interface contracts from approved user requirements and
  domain rules.
  Trigger: When multiple modules/services/clients integrate or when an API change may affect
  compatibility; skip for purely internal code without a contract boundary.
license: Apache-2.0
metadata:
  author: paultb
  version: "1.0"
---

# API and integration contract design

## Procedure
1. Identify consumers, use cases, authorization context, versioning and constraints. Inspect existing interfaces and conventions.
2. Define operations/events and their semantics, including identifiers, required/optional fields, validation, pagination and filtering where applicable.
3. Specify success, failure and permission behaviors; use stable error semantics and avoid leaking sensitive internals.
4. Model idempotency, retries, timeouts, ordering, consistency, schema evolution and rate limits only when the integration requires them.
5. Distinguish internal domain objects from public transport contracts. Avoid exposing persistence schema directly.
6. Write machine-readable OpenAPI/AsyncAPI/JSON Schema when appropriate; if tool support is absent, specify a reviewable contract draft without pretending it was validated.
7. Propose consumer/provider contract tests and backward-compatibility checks against the existing contract.
8. Request approval before changing public endpoints, persisted event schemas or client-visible errors.

## Gate
Every operation has a documented consumer, auth behavior, request, success, failure and compatibility rule; key contracts can be tested without UI.

## Deliverable
Concise interface inventory, approved schema proposal, example requests/responses with fake data, error matrix, compatibility notes and contract-test plan. Use `assets/api-contract-template.md`.
