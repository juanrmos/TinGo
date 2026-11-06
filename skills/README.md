# Team engineering skills

This folder contains the 31 priority skills listed in [AGENTS.md](../AGENTS.md),
including their supporting templates and references. They are shared workflow
guides for teammates and coding assistants. No separate installation is required
to read and follow them; this folder does not automatically register skills in an
assistant's skill catalog.

## How to use

1. Read the repository instructions and the current requirements and progress.
2. Select only the skills relevant to the task. Read the corresponding `SKILL.md`
   before starting, and use its templates when helpful.
3. Follow existing project conventions and authorized scope. Do not run all 30
   workflows for every change or create documents without a concrete need.
4. Record decisions, verification results and remaining work in the relevant
   project documentation. Report only checks that were actually performed.

## Skill directory

| Stage | Skill | Use when |
| --- | --- | --- |
| Discovery | [01-product-discovery](01-product-discovery/SKILL.md) | Defining a product, users, value and MVP boundaries |
| Requirements | [01-requirements-engineering](01-requirements-engineering/SKILL.md) | Turning a feature request into verifiable requirements |
| UX | [02-design-system-engineering](02-design-system-engineering/SKILL.md) | Consolidating shared design tokens and component variants |
| UX | [02-frontend-design](02-frontend-design/SKILL.md) | Giving new or reshaped UI a deliberate visual identity |
| UX | [02-impeccable](02-impeccable/SKILL.md) | Designing, auditing, refining and verifying frontend interfaces |
| UX | [02-ux-flow-design](02-ux-flow-design/SKILL.md) | Defining journeys, navigation, interactions and states |
| UX | [02-ux-usability-accessibility](02-ux-usability-accessibility/SKILL.md) | Reviewing usability, accessibility and error recovery |
| UX | [02-ux-wireframes-prototypes](02-ux-wireframes-prototypes/SKILL.md) | Specifying layouts and prototypes before frontend work |
| Design | [03-api-contract-design](03-api-contract-design/SKILL.md) | Designing interfaces across integration boundaries |
| Design | [03-architecture-design](03-architecture-design/SKILL.md) | Choosing application structure, interfaces and dependencies |
| Design | [03-data-flow-design](03-data-flow-design/SKILL.md) | Tracing information, stores and trust boundaries |
| Design | [03-data-model-design](03-data-model-design/SKILL.md) | Designing persistence, integrity and migrations |
| Design | [03-domain-modeling](03-domain-modeling/SKILL.md) | Defining business concepts, invariants and lifecycle |
| Planning | [04-frontend-refinement](04-frontend-refinement/SKILL.md) | Coordinating presentation refinement of functioning interfaces |
| Planning | [04-enterprise-application-ui](04-enterprise-application-ui/SKILL.md) | Auditing and incrementally refining enterprise admin/back-office screens |
| Planning | [04-implementation-planning](04-implementation-planning/SKILL.md) | Planning nontrivial implementation and dependencies |
| Planning | [04-task-decomposition](04-task-decomposition/SKILL.md) | Breaking an approved plan into testable tasks |
| Implementation | [05-clean-code](05-clean-code/SKILL.md) | Improving readability while preserving behavior |
| Implementation | [05-clean-implementation](05-clean-implementation/SKILL.md) | Implementing approved features and fixes |
| Implementation | [05-component-composition](05-component-composition/SKILL.md) | Refactoring component composition while preserving behavior |
| Implementation | [05-modular-development](05-modular-development/SKILL.md) | Improving module cohesion and dependency boundaries |
| Verification | [06-quality-audit](06-quality-audit/SKILL.md) | Assessing quality and prioritizing technical debt with evidence |
| Verification | [06-responsive-visual-qa](06-responsive-visual-qa/SKILL.md) | Verifying responsive appearance with browser evidence |
| Verification | [06-test-design](06-test-design/SKILL.md) | Deriving risk-based tests from requirements and behavior |
| Verification | [06-webapp-testing](06-webapp-testing/SKILL.md) | Testing local web applications through Playwright |
| Delivery | [07-documentation-writer](07-documentation-writer/SKILL.md) | Creating Diataxis tutorials, how-to guides, reference and explanations |
| Delivery | [07-feature-finish](07-feature-finish/SKILL.md) | Completing explicitly requested documentation, validation, commits and push |
| Delivery | [07-software-engineering-best-practices](07-software-engineering-best-practices/SKILL.md) | Reviewing engineering practices, Git delivery and quality checks |
| Supporting tools | [08-computer-use](08-computer-use/SKILL.md) | Controlling Windows applications with the connected runtime |
| Supporting tools | [08-openai-docs](08-openai-docs/SKILL.md) | Consulting official OpenAI and Codex documentation |
| Supporting tools | [08-skill-creator](08-skill-creator/SKILL.md) | Creating and maintaining skills and their resources |

## Aliases and local execution

The original unprefixed names map to these project copies:

| Original name | Project name |
| --- | --- |
| `webapp-testing` | `06-webapp-testing` |
| `impeccable` | `02-impeccable` |
| `documentation-writer` | `07-documentation-writer` |
| `frontend-design` | `02-frontend-design` |
| `feature-finish` | `07-feature-finish` |
| `computer-use` | `08-computer-use` |
| `openai-docs` | `08-openai-docs` |
| `skill-creator` | `08-skill-creator` |

Read instructions from this folder even when the assistant's catalog exposes the
original installed name. Repository instructions provide routing; this directory
does not install global skills or register runtime tools. Copying or maintaining
a skill does not activate its design, documentation, Git delivery or UI workflow.

Run bundled helpers from the project root using their full repository paths,
for example `python skills/06-webapp-testing/scripts/with_server.py --help`.
Use `skills/02-impeccable/scripts/impeccable.cmd` on Windows and
`skills/02-impeccable/scripts/impeccable` on systems with a POSIX shell.
The complete installed Impeccable snapshot includes its Windows x64 engine;
other platforms follow the launcher's existing runtime-resolution behavior.
Playwright and its browser installation, the Computer Use plugin and `@oai/sky`
runtime, and any connected tools referenced by other skills remain external
requirements. No runtime or dependency is installed by this snapshot.

## Shared snapshot

The original 18 skills were copied on 2026-10-19 from the project's priority set, with skill
contents preserved. This directory is a versioned snapshot; edits to personal
skill installations do not update it. Propose future changes through normal
repository review so the team can track changes to its workflow guidance.

On 2026-10-26, the eight additional skills observed in the
[historical project usage report](../docs/archive/quality/skill-usage-report-2026-10-26.md)
were copied from their installed sources, including references, scripts,
examples, agents, assets and available license files. The existing 18 snapshots
were retained unchanged. Stage `08` groups supporting tools outside the core
engineering sequence; prefixes express responsibility, not usage rank.

A read-pattern cross-check of 56 retained local Codex sessions outside the report
session also found that the ten most frequently read skills across projects are
all covered by this catalog. This is local observed usage, not a global Codex
popularity ranking; private aggregate evidence remains in
`.cache/skill-usage/global/summary.json`.

New entrypoints use the established numeric name, folded description with a
`Trigger:`, and `metadata.author`/`metadata.version` format. `paultb` identifies
the project adapter, not the upstream author. Existing upstream metadata is
retained, and `metadata.upstream-name` records the original skill name. Original
license fields and license files are preserved; an absent upstream license is
not replaced with an invented Apache-2.0 grant.

Instruction bodies and supporting files are preserved except for project name
and path adaptations and the complete English translation of `feature-finish`.
Computer Use's three external plugin documents are bundled under its own
`references/` directory. These adaptations do not remove workflow steps or
authorization requirements. [sources.json](sources.json) records original
frontmatter, portable source locations, adaptations and original/final SHA-256
hashes for all 103 imported files.
The root `.gitattributes` disables line-ending normalization for those eight
imported directories so the recorded file bytes remain stable across Git checkouts.

## Frontend refinement additions - 2026-10-27

Four project-authored integration skills were imported from
`~/Downloads/frontend-codex-skillpack/skills/`. Only header version metadata was
adapted; instruction bodies remain byte-for-byte identical to the source.
The package provides no third-party license grant. Original headers and file
checksums are recorded in [sources.json](sources.json).
[AGENTS.md](../AGENTS.md) routes frontend refinement to these skills as needed.
Importing them does not invoke their workflows or install runtimes.

## ISO 25010 frontend additions - 2026-10-27

Imported unchanged from `~/Downloads/iso25010-frontend-skills/skills/` into this
project and the global Codex skill directory at the owner's request. Original
names are intentionally preserved without numeric prefixes. All files were
verified byte-for-byte; [sources.json](sources.json) records SHA-256 checksums.

- [iso25010-frontend](iso25010-frontend/SKILL.md): frontend implementation guidance.
- [iso25010-frontend-audit](iso25010-frontend-audit/SKILL.md): evidence-based frontend quality audits.

Copying these skills does not invoke their workflows or install dependencies.

## Enterprise application UI addition - 2026-11-06

Imported `~/Downloads/SKILL.md` as [04-enterprise-application-ui](04-enterprise-application-ui/SKILL.md). The body is unchanged; only the header was adapted to the catalog format. The four reference files it names (`design-system.md`, `patterns.md`, `audit-checklist.md`, `sources.md`) were not provided with the source; they were authored for this project and live under `references/`. Importing it does not invoke its workflow. Checksums are in [sources.json](sources.json).
