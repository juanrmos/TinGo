# Agent instructions

## Language convention

Use Spanish for conversations between the user and the agent, including progress updates, questions, and final responses. Use English for all project artifacts, including code identifiers, comments, documentation, user-facing text, commit messages, and pull requests.

## Primary skills

The following 18 skills with numeric prefixes are priorities for this project. Prefer them when they match the scope and type of task:

- `01-product-discovery`
- `01-requirements-engineering`
- `02-ux-flow-design`
- `02-ux-usability-accessibility`
- `02-ux-wireframes-prototypes`
- `03-api-contract-design`
- `03-architecture-design`
- `03-data-flow-design`
- `03-data-model-design`
- `03-domain-modeling`
- `04-implementation-planning`
- `04-task-decomposition`
- `05-clean-code`
- `05-clean-implementation`
- `05-modular-development`
- `06-quality-audit`
- `06-test-design`
- `07-software-engineering-best-practices`

Select the skills relevant to each task; running all 18 for every change is unnecessary. Other available skills may complement them when relevant.

## Repository organization and modularity

Before creating, moving or substantially changing project files, read and follow
[the repository structure and contributor guide](docs/contributing/repository-structure.md).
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
