# Interaction patterns

Mandatory behavior per pattern. Apply only to the screen in scope.

## Tables
- Use `<table>` with `<th scope>` headers for ordinary tabular data. Use ARIA grid only for spreadsheet-like keyboard interaction.
- Provide search or filters when the dataset needs them; show active filters and a way to clear them.
- Show total results and pagination state. Cursor pagination must restart when filters change.
- Row actions are real buttons or links with an accessible name that includes the row subject.
- Distinguish loading, empty (no data), no results (filters applied), error and permission-denied.
- On narrow viewports keep critical columns and actions reachable: scroll the table region with a visible cue, or provide a compact alternative. Never hide a critical control.

## Forms
- Visible labels, required vs optional marked, help text linked with `aria-describedby`.
- Field-level validation with errors linked to the field; map server errors to fields when possible.
- Prevent duplicate submission; keep entered values after a failed submit.
- Warn before discarding unsaved changes when losing them is costly.
- Selecting from a search result fills the form; it does not save or submit.

## Dialog vs page
- Dialog: short confirmations and small edits. Page or multi-step flow: long or high-complexity forms.
- Dialogs trap focus, close on Escape, lock background scroll and return focus to the trigger.
- Destructive actions need confirmation, accessible cancellation and a backend permission check.

## Dashboards
- Lead with decisions and next actions. State metric scope, timezone and freshness.
- No decorative charts. Provide a text or table alternative for each chart. Show missing data as missing, never as zero.
- Align related time ranges. Never fabricate or reinterpret counts, visits or states.

## Status and feedback
- Use consistent, named states (for example draft, submitted, approved, rejected) with text, not color alone.
- Announce transient feedback politely (`role="status"`); reserve `role="alert"` for errors that need immediate attention.
- Offer a recovery action when one exists (retry, reload, return to sign-in).

## Navigation
- Highlight the active section with `aria-current`. Labels match product terminology and the i18n dictionaries.
- Hide or disable by permission for clarity only; the backend enforces authorization.

## Responsive
- Check 320, 360, 768 and 1440 px, plus 200% zoom. No horizontal page scroll except inside designated regions.
- Reflow, do not truncate, controls that carry meaning.
