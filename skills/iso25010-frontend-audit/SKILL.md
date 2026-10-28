---
name: iso25010-frontend-audit
description: Audit an existing web interface (screenshots, running URL, or source code) against ISO/IEC 25010 quality, focusing on Usability/Interaction capability, accessibility, responsive behavior, states and consistency, and produce a prioritized report with concrete fixes. Use this skill whenever the user asks to review, critique, evaluate, improve, QA, "revisar", "auditar" or "mejorar" a UI, screen, dashboard, form, component or page, or shares a screenshot of an interface, even if they do not mention ISO or UX.
---

# ISO 25010 Frontend Audit

Evaluate an existing UI and return a prioritized, evidence-based report, then (if asked) apply the fixes using the companion skill `iso25010-frontend`.

## Workflow
1. **Collect evidence**: screenshots, URL, or source files. Note viewport, theme, language, role (e.g. administrator). If only a screenshot is given, state what cannot be verified (keyboard, contrast values, states not shown).
2. **Identify the user task** each screen supports and the expected primary action.
3. **Walk the checklist** in `references/checklist.md` (sections A–H). For each item: Pass / Fail / N/A / Not verifiable, with concrete evidence (element, text, location).
4. **Measure when code is available**: contrast ratios, target sizes, computed font sizes, heading outline, focus styles, nested scroll containers, console errors, Lighthouse/axe output.
5. **Prioritize**: P0 (blocker), P1 (must fix), P2 (improve). Group related findings into a single fix.
6. **Report** in the format below. Be specific: say what to change and to what value/component, not "improve hierarchy".
7. **Offer to implement** the fixes, starting with P0/P1 and quick wins. When implementing, follow `iso25010-frontend` rules and re-run the checklist.

## Report format
```
# UI audit: {screen/product}
Scope and evidence: {what was reviewed, what could not be verified}

## Scorecard
| Characteristic | Status (Good / Needs work / Poor) | Key reason |
(Appropriateness, Learnability, Operability, Error protection, Self-descriptiveness,
 Aesthetics/Engagement, Accessibility, Responsive, Performance/Reliability/Security/Maintainability)

## Top fixes (highest impact first)
1. [P1] {Problem} — Evidence: {where} — Fix: {specific change} — ISO: {subcharacteristic}
...

## Detailed findings by section A–H
(only failed/not-verifiable items, with evidence and fix)

## What works well
(2–4 items to keep; avoid regressions)

## Next step
{recommended implementation order}
```

## Frequent findings to look for (patterns seen in real admin/workspace UIs)
- Records rendered as a stack of outlined buttons; row action ("Propose withdrawal") repeated under every row with the same visual weight as navigation → convert rows to list items with a status badge and one overflow/row-action area.
- All buttons share one secondary style ("Back to your account", "New proposal", "Add place"); no hierarchy → one primary, others secondary/tertiary; remove redundant back button if the sidebar covers it.
- Search button full-width and primary under a short input → inline input + submit, same height.
- Nested scrollbar inside a column; three narrow columns with large empty space → tabs/segmented control or one list with pagination; define content width.
- Heavy outline around the main heading (focus or debug style) → remove or use tabindex -1 with subtle outline.
- Redundant headings ("Administration" / "Administrator" / "Catalog overview") → single h1, one-line description.
- KPI/label rows with the number far from the label across a wide gap → table or definition list with constrained width and aligned columns, or KPI cards.
- Mixed languages in UI vs data ("Atractivos" with English controls) → single UI language; mark data language with `lang`; consider localizing category labels.
- Status as muted inline text ("Untitled proposal · draft") → badge with text + icon and proper name ("Untitled proposal" → "Proposal without title").
- Collapsed sections with weak affordance ("Upload and review images") → visible chevron, count, hover/focus states, don't hide primary tasks.
- Small helper text (13–14 px) in light gray → ≥ 14 px with ≥ 4.5:1 contrast.
- Native date inputs without validation feedback → explicit range validation and applied-range summary.

## Principles
- Be honest about uncertainty; never claim contrast or keyboard results you did not verify.
- Praise what works; the report guides change, it does not judge.
- Prefer a few high-impact fixes over a long list of nitpicks.
