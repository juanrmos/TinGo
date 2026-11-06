# Agent instructions

## Language convention

Use Spanish for conversations between the user and the agent, including progress updates, questions, and final responses. Use English for all project artifacts, including code identifiers, comments, documentation, user-facing text, commit messages, and pull requests.

## Primary skills

The following 31 skills with numeric prefixes are priorities for this project.
Their project-local instructions and supporting resources live in `skills/`.
Prefer those copies when they match the scope and type of task; read
`skills/<skill-name>/SKILL.md` before applying a skill.

- `01-product-discovery`
- `01-requirements-engineering`
- `02-design-system-engineering`
- `02-frontend-design`
- `02-impeccable`
- `02-ux-flow-design`
- `02-ux-usability-accessibility`
- `02-ux-wireframes-prototypes`
- `03-api-contract-design`
- `03-architecture-design`
- `03-data-flow-design`
- `03-data-model-design`
- `03-domain-modeling`
- `04-enterprise-application-ui`
- `04-frontend-refinement`
- `04-implementation-planning`
- `04-task-decomposition`
- `05-clean-code`
- `05-clean-implementation`
- `05-component-composition`
- `05-modular-development`
- `06-quality-audit`
- `06-responsive-visual-qa`
- `06-test-design`
- `06-webapp-testing`
- `07-documentation-writer`
- `07-feature-finish`
- `07-software-engineering-best-practices`
- `08-computer-use`
- `08-openai-docs`
- `08-skill-creator`

Select the skills relevant to each task; running all 31 for every change is
unnecessary. Other available skills may complement them when relevant.
Unprefixed names such as `webapp-testing`, `impeccable`, `documentation-writer`,
`frontend-design`, `feature-finish`, `computer-use`, `openai-docs` and
`skill-creator` refer to the corresponding numeric project copies above.
See [the skill catalog](skills/README.md) for aliases, provenance and runtime
dependencies. Copying or maintaining a skill does not invoke its workflow.
When adding or maintaining project skills, keep them under `skills/` with the
matching numeric stage prefix. Preserve instructions, supporting resources and
upstream license/attribution; follow the catalog's metadata and provenance format.

## Frontend refinement: post-functional UI work

When UI logic and existing tests are complete, select `04-frontend-refinement` to coordinate refinement without rewriting domain logic. Read `skills/04-frontend-refinement/SKILL.md` first.

- For shared visual tokens and component variants: `02-design-system-engineering`.
- For presentation-component boundaries and composition: `05-component-composition`.
- For screenshots, breakpoints and visual regressions: `06-responsive-visual-qa`.
- For auditing and incrementally refining enterprise admin screens (tables, forms, workflows, dashboards): `04-enterprise-application-ui`. Audit first and change one bounded screen at a time.
- Reuse existing `02-frontend-design`, `02-impeccable`, `02-ux-usability-accessibility`, `05-modular-development`, `06-webapp-testing`, and `06-quality-audit` only as relevant.

The skills/ directory is a project snapshot, not automatically a Codex skill registry. Read these guides through AGENTS.md, or copy/link them into `.agents/skills/` if discoverability with `$` is required. Avoid duplicate registrations with identical names. Runtime dependencies (browser, Playwright, Impeccable engine) are separate.

## Repository organization and modularity

Before creating, moving or substantially changing project files, read and follow
[the repository structure and contributor guide](docs/04-engineering/repository-structure.md).
It defines folder responsibilities, module boundaries, dependency directions and
test placement for continued development.

- Organize source code, tests, tools and documentation by their existing
  responsibilities and capabilities. Extend the established structure when a new
  capability has a concrete responsibility; avoid generic `utils` folders, empty
  speculative layers and unnecessary forwarding modules.
- Keep domain rules independent of runtime configuration, concrete data, UI,
  application services and infrastructure. Application services coordinate use
  cases through contracts; infrastructure implements external I/O; server code
  composes dependencies. Keep browser behavior in `src/ui/` and rendered markup
  in `src/components/`. Browser imports must not reach private server, database,
  filesystem or Node security modules. Follow the guide's documented exceptions.
- When creating or moving files, update affected imports, entry points, package
  commands, test runners, fixture paths, generators and documentation links.
  Folder-only reorganizations must preserve public URLs and runtime behavior.
- Place documentation in its owning category and keep it reachable from the
  relevant index. Update the repository guide when responsibilities or execution
  paths change.
- Verify changes with the relevant type, test, build and reference checks. Report
  any unverified boundaries; do not treat organization alone as evidence that
  behavior is unchanged.
