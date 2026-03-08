/**
 * Work summarization module
 * Generates structured documentation from completed sessions
 */

export { analyzeSession } from './session-analyzer.js';
export { extractDecisions } from './decision-extractor.js';
export { decomposeIntoModules } from './module-decomposer.js';
export { generateSummary, writeSummaryFiles } from './summary-writer.js';
export { buildDocPrompt, writeProjectDocs } from './doc-builder.js';

export type { SessionAnalysis, PhaseWork, ArtifactSummary } from './session-analyzer.js';
export type { Decision } from './decision-extractor.js';
export type { Module } from './module-decomposer.js';
export type { SummaryFiles } from './summary-writer.js';
