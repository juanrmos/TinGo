# Skill usage report — 2026-10-26

Status: historical local-session analysis. Generated at 2026-10-26T09:13:43.936099+00:00.

The most frequently observed skill is `07-software-engineering-best-practices`, with 76 explicit read requests across 29 of 34 project sessions (85.3%). The four leading skills account for 228 of 333 reads (68.5%): engineering practices, implementation, planning and test design.

## Scope and measurement

- Source: locally retained JSONL records under `~/.codex/sessions` and `~/.codex/archived_sessions`; 57 files scanned.
- Project selection: session metadata `cwd` must exactly match the TinGO repository path, normalized for case and separators. Sessions created elsewhere are excluded, even if they mention TinGO.
- Coverage: 34 historical project sessions, starting October 19–25, 2026 in America/Bogota (UTC−05:00); this report session is excluded to prevent self-counting.
- Observed activity: 333 explicit `Get-Content` requests for skill instruction files; 22 distinct skills; 30 sessions with at least one qualifying read (88.2%). The other four sessions have no detected qualifying reads.
- Unit: one requested skill-file read. Repeated reads count separately; the session column deduplicates each skill within each session. Percentages use all 333 reads or all 34 sessions, respectively.
- Normalize installations and versions by the containing skill folder name. Resolve the recorded JavaScript array that expands four skill paths.
- Exclude skill catalogs, prompt/instruction mentions, search results, tool-output echoes, generated documentation, copy/validation operations, source-writing heredocs, a two-header metadata inspection and one explicitly failed read of a missing skill path. Deduplicate outer calls by call ID.
- This is a workflow-use proxy: a read request does not prove full instructions were returned, understood or followed. Partial/truncated reads and rereads are included. Remaining requests are not individually certified as successful executions.
- Local retention may omit deleted, remote, imported or other-device history. No project-lifetime completeness, time spent, token cost, productivity or outcome-quality claims are possible from these counts.
- No JSON parsing errors or undecodable matched command literals were encountered. The detector targets the explicit read pattern observed in these records; unobserved invocation mechanisms may be missed.

The distinction between catalog metadata and loading the instruction file follows the [official skills documentation](https://developers.openai.com/api/docs/guides/tools-skills). The numeric results come exclusively from local project records.

## Complete ranking

| Rank | Skill | Reads | Share of reads | Sessions | Session coverage |
| ---: | --- | ---: | ---: | ---: | ---: |
| 1 | `07-software-engineering-best-practices` | 76 | 22.82% | 29 | 85.29% |
| 2 | `05-clean-implementation` | 64 | 19.22% | 23 | 67.65% |
| 3 | `04-implementation-planning` | 45 | 13.51% | 22 | 64.71% |
| 4 | `06-test-design` | 43 | 12.91% | 22 | 64.71% |
| 5 | `webapp-testing` | 14 | 4.20% | 10 | 29.41% |
| 6 | `06-quality-audit` | 12 | 3.60% | 9 | 26.47% |
| 7 | `impeccable` | 11 | 3.30% | 5 | 14.71% |
| 8 | `05-modular-development` | 11 | 3.30% | 3 | 8.82% |
| 9 | `01-requirements-engineering` | 10 | 3.00% | 8 | 23.53% |
| 10 | `documentation-writer` | 8 | 2.40% | 6 | 17.65% |
| 11 | `03-architecture-design` | 7 | 2.10% | 6 | 17.65% |
| 12 | `03-api-contract-design` | 7 | 2.10% | 6 | 17.65% |
| 13 | `02-ux-usability-accessibility` | 5 | 1.50% | 3 | 8.82% |
| 14 | `feature-finish` | 4 | 1.20% | 4 | 11.76% |
| 15 | `03-data-flow-design` | 3 | 0.90% | 3 | 8.82% |
| 16 | `03-data-model-design` | 3 | 0.90% | 3 | 8.82% |
| 17 | `computer-use` | 2 | 0.60% | 2 | 5.88% |
| 18 | `03-domain-modeling` | 2 | 0.60% | 2 | 5.88% |
| 19 | `02-ux-flow-design` | 2 | 0.60% | 2 | 5.88% |
| 20 | `skill-creator` | 2 | 0.60% | 2 | 5.88% |
| 21 | `frontend-design` | 1 | 0.30% | 1 | 2.94% |
| 22 | `openai-docs` | 1 | 0.30% | 1 | 2.94% |

## Daily activity

Dates below use America/Bogota and refer to the read event, not the session creation date.

| Date | Reads |
| --- | ---: |
| 2026-10-19 | 82 |
| 2026-10-20 | 19 |
| 2026-10-21 | 18 |
| 2026-10-22 | 46 |
| 2026-10-23 | 81 |
| 2026-10-24 | 54 |
| 2026-10-25 | 33 |

## Interpretation

- Engineering practices have the broadest session coverage. Implementation, planning and test design form the next most recurrent group. This is consistent with implementation and verification work in the retained period; it is not a measure of compliance.
- `05-modular-development` has 11 reads in only three sessions, while `webapp-testing` has 14 reads in ten sessions. Read frequency and breadth of use measure different things.
- Implementation and engineering practices appear together in 23 sessions. Test design and engineering practices appear together in 22. Co-occurrence means reads in the same session, not a guaranteed workflow sequence.
- Low or absent counts should be interpreted against task scope and retention. They are not evidence that a skill should be removed or that its practices were ignored.

## Priority skills with no qualifying reads

- `01-product-discovery`
- `02-ux-wireframes-prototypes`
- `04-task-decomposition`
- `05-clean-code`

14 of the 18 currently versioned priority skills have at least one qualifying read in this sample. Availability may have changed during the period.

## Reproduction and evidence

Local, ignored analysis files are retained in `.cache/skill-usage/`: `analyze.py`, `summary.json` and `evidence.json`. Run `python .cache/skill-usage/analyze.py` to refresh the local evidence. The helper is not a versioned application tool and requires the retained local Codex sessions. It explicitly excludes this report session and the identified inspection/failure cases.

The evidence file records session IDs, source-file locations, call IDs, line numbers, timestamps and normalized skill paths, without copying conversation bodies into the report. These private machine-local evidence files are intentionally not published. This document is a dated snapshot; later reruns may see additional sessions.

[Documentation index](../../README.md)
