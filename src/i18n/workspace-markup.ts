import { createWorkspaceTranslator, type WorkspaceMessageKey, type WorkspaceMessageParameters } from './workspace-messages.ts';

type Binding = WorkspaceMessageKey | readonly [WorkspaceMessageKey, WorkspaceMessageParameters];

// Astro renders workspace markup in Spanish; the browser re-applies the saved language from the
// same data attributes (see src/ui/settings/workspace-language.ts).
export function workspaceMarkup() {
  const t = createWorkspaceTranslator('es');
  const key = (binding: Binding) => typeof binding === 'string' ? binding : binding[0];
  const parameters = (binding: Binding) => typeof binding === 'string' ? undefined : binding[1];
  return {
    t: (binding: Binding) => t(key(binding), parameters(binding)),
    // Attributes that mark an element's text content as translatable.
    i: (binding: Binding) => ({ 'data-i18n': key(binding), ...(parameters(binding) ? { 'data-i18n-params': JSON.stringify(parameters(binding)) } : {}) }),
    // Translated attribute values, e.g. a({ 'aria-label': 'workspaceNavbarAccountMenu' }).
    a: (bindings: Record<string, Binding>) => ({
      ...Object.fromEntries(Object.entries(bindings).map(([name, binding]) => [name, t(key(binding), parameters(binding))])),
      'data-i18n-attrs': JSON.stringify(Object.fromEntries(Object.entries(bindings).map(([name, binding]) => [name, parameters(binding) ? [key(binding), parameters(binding)] : [key(binding)]])))
    })
  };
}
