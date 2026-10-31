import type { WorkspaceMessageKey } from './workspace-messages.ts';

// Presentation labels for internal values. The values themselves (roles, states) never change.
export const roleMessage: Record<'administrator' | 'operator' | 'business_owner', WorkspaceMessageKey> = {
  administrator: 'workspaceRoleAdministrator',
  operator: 'workspaceRoleOperator',
  business_owner: 'workspaceRoleBusinessOwner'
};
export const accountStatusMessage: Record<'active' | 'disabled', WorkspaceMessageKey> = {
  active: 'workspaceAccountsStatusActive',
  disabled: 'workspaceAccountsStatusDisabled'
};
// Proposal lifecycle shared by content and assignment proposals.
export const proposalStateMessage: Record<'draft' | 'submitted' | 'approved' | 'rejected' | 'discarded', WorkspaceMessageKey> = {
  draft: 'workspaceProposalStateDraft',
  submitted: 'workspaceProposalStateSubmitted',
  approved: 'workspaceProposalStateApproved',
  rejected: 'workspaceProposalStateRejected',
  discarded: 'workspaceProposalStateDiscarded'
};
// Price vocabulary shared by the owner price reports and the content editor.
export const priceKindMessage: Record<string, WorkspaceMessageKey> = {
  exact: 'workspacePriceKindExact',
  from: 'workspacePriceKindFrom',
  range: 'workspacePriceKindRange',
  on_request: 'workspacePriceKindOnRequest',
  unknown: 'workspacePriceKindUnknown'
};
export const chargingUnitMessage: Record<string, WorkspaceMessageKey> = {
  person: 'workspacePriceUnitPerson',
  night: 'workspacePriceUnitNight',
  room_night: 'workspacePriceUnitRoomNight',
  visit: 'workspacePriceUnitVisit',
  dish: 'workspacePriceUnitDish',
  other: 'workspacePriceUnitOther'
};
