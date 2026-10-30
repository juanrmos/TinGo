import type { ContentRequest } from '../../application/catalog/content-service';
import type { WorkspaceLanguage } from '../settings/workspace-language';
import type { WorkspaceMessageKey, WorkspaceMessageParameters } from '../../i18n/workspace-messages';

const reasonMessage: Record<string, WorkspaceMessageKey> = {
  content_invalid: 'workspacePlacesReasonInvalid', source_missing: 'workspacePlacesReasonSource', conflict: 'workspacePlacesReasonConflict', other: 'workspaceRejectionOther'
};
type Row = [label: WorkspaceMessageKey, value: WorkspaceMessageKey, parameters: WorkspaceMessageParameters, multiline?: boolean];

// Who wrote, sent and decided a saved proposal, why it was rejected and the reviewer's note: read-only context above the editor.
export function renderProposalDetails(list: HTMLElement, language: WorkspaceLanguage, request: ContentRequest | null) {
  list.replaceChildren();
  const saved = request !== null && request.id !== '';
  list.hidden = !saved;
  if (!saved) return;
  const rows: Row[] = [['workspacePlacesDetailAuthor', 'workspaceFormatValue', { value: request.authorEmail }]];
  const moment = (by: string | null, at: string): [WorkspaceMessageKey, WorkspaceMessageParameters] =>
    by ? ['workspacePlacesDetailByAt', { by, at: { utc: at } }] : ['workspaceFormatValue', { value: { utc: at } }];
  if (request.submittedAt) rows.push(['workspacePlacesDetailSent', ...moment(request.submittedByEmail, request.submittedAt)]);
  if (request.decidedAt) rows.push(['workspacePlacesDetailDecided', ...moment(request.decidedByEmail, request.decidedAt)]);
  if (request.rejectionReason) rows.push(['workspacePlacesDetailReason', 'workspaceFormatValue', { value: { message: reasonMessage[request.rejectionReason] ?? 'workspaceRejectionOther' } }]);
  if (request.reviewNote) rows.push(['workspacePlacesDetailNote', 'workspaceFormatValue', { value: request.reviewNote }, true]);
  for (const [label, value, parameters, multiline] of rows) {
    const term = document.createElement('dt'), detail = document.createElement('dd');
    language.set(term, label); language.set(detail, value, parameters);
    if (multiline) detail.className = 'content-details-note';
    list.append(term, detail);
  }
}
