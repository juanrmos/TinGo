import { createLocaleController } from './locale.ts';

// The private workspace keeps its own preference so the public map language is unaffected.
export const WORKSPACE_LOCALE_STORAGE_KEY = 'tingo.workspace.locale';

// An empty language list means browser languages never choose the workspace locale: Spanish is the default.
export function createWorkspaceLocaleController(storage: Parameters<typeof createLocaleController>[1]) {
  return createLocaleController([], storage, undefined, WORKSPACE_LOCALE_STORAGE_KEY);
}
