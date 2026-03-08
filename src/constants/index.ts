/**
 * Constants module re-exports
 *
 * Two-layer research architecture:
 * - Topics: WHAT to research (overview, stack, features, architecture, pitfalls)
 * - Bundles: WHERE to research — selected deterministically from extracted domains
 *
 * Additional modules:
 * - Specializations: Agent specialization taxonomy and resolution
 * - Evaluation: Criteria sets for quality gates
 * - Tuning: Magic constants for refinement loops, timeouts, etc.
 * - Agents: Agent tool bounds and configuration
 * - Prompts: Role-specific prompt preambles
 */

export * from './topics.js';
export * from './tool-registry.js';
export * from './specializations.js';
export * from './evaluation.js';
export * from './tuning.js';
export * from './agents.js';
export * from './prompts/index.js';
