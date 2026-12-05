/**
 * Public entry point for the pure scheduling and validation engine.
 * Phase 4 adds operating calendar, staffing override, and absence evaluation.
 * Phase 5 adds deterministic monthly roster generation here.
 * Phase 6 adds independent constraint validation and conflict diagnostics here.
 */

export * from './constants.js';
export * from './calendar.js';
export * from './generator.js';
export * from './validator.js';
export * from './views.js';
export * from './editor.js';
export * from './changes.js';
