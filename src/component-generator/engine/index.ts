/**
 * Public API of the component generator engine. Pure TypeScript: no React, no DOM.
 * Renderers, the builder UI and tests import from here only.
 */
export * from './componentFactory'
export * from './componentComposer'
export * from './componentValidator'
export * from './codeGenerator'
export * from './responsiveEngine'
export * from '../utils/tokenResolver'
export * from '../utils/componentSerializer'
export { TEMPLATES, COMPOSITION_TEMPLATES, templateById, buttonTemplates, inputTemplates, cardTemplates, navigationTemplates, dataDisplayTemplates, feedbackTemplates, layoutTemplates } from '../templates'
