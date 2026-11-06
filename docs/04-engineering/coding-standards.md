# Coding standards

The conventions below come from [AGENTS.md](../../AGENTS.md) and the [repository guide](repository-structure.md). This page does not add rules beyond them; the project defines no further linter or naming rules in its documents, so check `tsconfig.json` and `package.json` before assuming any.

## Language

Conversation with the owner is in Spanish. Every project artifact is in English: code identifiers, comments, documentation, user-facing source text, commit messages and pull requests. Product text and content are Spanish/English (requirement A-10).

## Layers and dependencies

- Domain rules are pure: they take explicit arguments and do not depend on runtime configuration, concrete data, UI, application services or infrastructure.
- Application services coordinate use cases through contracts; infrastructure implements external I/O; server code composes the dependencies.
- Browser behavior lives in `src/ui/` and rendered markup in `src/components/`. Browser imports must not reach private server, database, filesystem or Node security modules.
- Import the owning file directly. No compatibility barrels, generic `utils` folders, speculative layers or forwarding modules.

Full folder responsibilities and dependency directions: [How the application fits together](repository-structure.md#how-the-application-fits-together) and [dependencies and module contracts](repository-structure.md#dependencies-and-module-contracts).

## Changing and moving files

- Put validation in the domain, use cases in application services, I/O in infrastructure, markup in components and events in UI controllers; add tests at the relevant level ([making a change](repository-structure.md#making-a-change)).
- When moving a file, update imports, Astro script entries, browser source URLs, package commands, test runner paths and documentation links, and update the repository guide if a responsibility changes.
- Place documentation in its owning phase folder and keep it reachable from the [documentation index](../README.md).

## Commits

Use small Conventional Commits (for example `feat(workspace): …`, `fix(workspace): …`, `docs: …`) as in the repository history. Delivery rules are in the [definition of done](../05-delivery/definition-of-done.md).
