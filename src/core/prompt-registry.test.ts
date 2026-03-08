import { describe, it, expect } from 'vitest';
import {
  questionGenerationPrompt,
  refinementPrompt,
  researchPrompt,
  briefingSynthesisPrompt,
  intentSynthesisPrompt,
  atomizePrompt,
  atomizeEvaluationPrompt,
  criticalEvaluatorPrompt,
  questionGeneratorPrompt,
  planGeneratorPrompt,
  synthesisPrompt,
  deliverableSetterPrompt,
  specialistAssignerPrompt,
  researcherScopePrompt,
  researcherArchitecturePrompt,
  researcherStackPrompt,
  researcherPitfallsPrompt,
  executorRefactorPrompt,
  executorGreenfieldPrompt,
  executorTestingPrompt,
  executorIntegrationPrompt,
  getSpecializationPrompt,
} from './prompt-registry.js';
import { resolveSpecialization, buildSpecializationCatalog } from '../constants/specializations.js';
import type { ResolvedSpecialization } from '../constants/specializations.js';

describe('questionGenerationPrompt', () => {
  it('includes the user prompt', () => {
    const result = questionGenerationPrompt({ prompt: 'Build an API' });
    expect(result).toContain('<prompt>\nBuild an API\n</prompt>');
  });

  it('includes XML response format', () => {
    const result = questionGenerationPrompt({ prompt: 'test' });
    expect(result).toContain('<clarification>');
    expect(result).toContain('<question id="q1">');
  });
});

describe('refinementPrompt', () => {
  it('includes original prompt and Q&A', () => {
    const result = refinementPrompt({
      originalPrompt: 'Build an API',
      qaPairs: 'Q: Framework?\nA: Express',
    });
    expect(result).toContain('<original_prompt>\nBuild an API\n</original_prompt>');
    expect(result).toContain('<clarifications>\nQ: Framework?\nA: Express\n</clarifications>');
  });

  it('includes refinement XML format', () => {
    const result = refinementPrompt({ originalPrompt: 'x', qaPairs: 'y' });
    expect(result).toContain('<refinement>');
    expect(result).toContain('<refined_prompt>');
  });
});

describe('researchPrompt', () => {
  it('includes task and scope instructions', () => {
    const result = researchPrompt({
      prompt: 'Analyze auth patterns',
      scopeInstructions: '## Scope: internal\nSearch codebase...',
    });
    expect(result).toContain('<task>\nAnalyze auth patterns\n</task>');
    expect(result).toContain('## Scope: internal');
  });
});

describe('briefingSynthesisPrompt', () => {
  it('includes task and sources', () => {
    const result = briefingSynthesisPrompt({
      prompt: 'Build an API',
      sources: '<source name="internal">findings here</source>',
    });
    expect(result).toContain('<task>\nBuild an API\n</task>');
    expect(result).toContain('<source name="internal">');
  });

  it('includes synthesis instructions', () => {
    const result = briefingSynthesisPrompt({ prompt: 'x', sources: 'y' });
    expect(result).toContain('Synthesize information from all sources');
    expect(result).toContain('foundation for planning');
  });

  it('includes original briefing when provided (merge mode)', () => {
    const result = briefingSynthesisPrompt({
      prompt: 'Build an API',
      sources: '<source>new data</source>',
      originalBriefing: 'Previous briefing content here',
    });
    expect(result).toContain('<original_briefing>');
    expect(result).toContain('Previous briefing content here');
    expect(result).toContain('Retain all information from the original briefing');
    expect(result).not.toContain('foundation for planning');
  });

  it('uses create-from-scratch mode when no originalBriefing', () => {
    const result = briefingSynthesisPrompt({ prompt: 'x', sources: 'y' });
    expect(result).not.toContain('<original_briefing>');
    expect(result).toContain('foundation for planning');
  });
});

describe('questionGenerationPrompt - optional contextBriefing', () => {
  it('includes context briefing section when provided', () => {
    const result = questionGenerationPrompt({
      prompt: 'Build an API',
      contextBriefing: 'Prior research findings...',
    });
    expect(result).toContain('<context_briefing>');
    expect(result).toContain('Prior research findings...');
    expect(result).toContain('Gaps');
  });

  it('omits context briefing section when not provided', () => {
    const result = questionGenerationPrompt({ prompt: 'Build an API' });
    expect(result).not.toContain('<context_briefing>');
  });
});

describe('researchPrompt - optional contextBriefing', () => {
  it('includes prior context section when provided', () => {
    const result = researchPrompt({
      prompt: 'Analyze auth',
      scopeInstructions: '## Scope: internal',
      contextBriefing: 'Already known: JWT is used',
    });
    expect(result).toContain('<prior_context>');
    expect(result).toContain('Already known: JWT is used');
    expect(result).toContain('do not repeat');
  });

  it('omits prior context section when not provided', () => {
    const result = researchPrompt({
      prompt: 'Analyze auth',
      scopeInstructions: '## Scope: internal',
    });
    expect(result).not.toContain('<prior_context>');
  });
});

describe('intentSynthesisPrompt', () => {
  it('includes all three inputs', () => {
    const result = intentSynthesisPrompt({
      originalPrompt: 'Build an API',
      qaPairs: 'Q: Framework?\nA: Express',
      contextBriefing: 'JWT auth is standard',
    });
    expect(result).toContain('<original_prompt>');
    expect(result).toContain('Build an API');
    expect(result).toContain('<qa_pairs>');
    expect(result).toContain('Q: Framework?');
    expect(result).toContain('<context_briefing>');
    expect(result).toContain('JWT auth is standard');
  });

  it('includes intent XML schema', () => {
    const result = intentSynthesisPrompt({
      originalPrompt: 'x',
      qaPairs: 'y',
      contextBriefing: 'z',
    });
    expect(result).toContain('<intent>');
    expect(result).toContain('<goal>');
    expect(result).toContain('<success_criteria>');
  });
});

describe('atomizePrompt', () => {
  it('includes intent and briefing', () => {
    const result = atomizePrompt({
      intent: 'Build a REST API with auth',
      enhancedBriefing: 'Comprehensive briefing...',
    });
    expect(result).toContain('<intent>');
    expect(result).toContain('Build a REST API with auth');
    expect(result).toContain('<briefing>');
    expect(result).toContain('Comprehensive briefing...');
  });

  it('includes planner XML schema', () => {
    const result = atomizePrompt({ intent: 'x', enhancedBriefing: 'y' });
    expect(result).toContain('<execution_plan>');
    expect(result).toContain('<plan id=');
  });
});

describe('atomizeEvaluationPrompt', () => {
  it('includes intent, plan, and criteria', () => {
    const result = atomizeEvaluationPrompt({
      intent: 'Build API',
      executionPlan: '[p1] Set up project...',
      criteriaInstructions: 'coverage (25%): Plan covers all aspects',
    });
    expect(result).toContain('<intent>');
    expect(result).toContain('Build API');
    expect(result).toContain('<execution_plan>');
    expect(result).toContain('[p1] Set up project...');
    expect(result).toContain('coverage (25%)');
  });

  it('includes analyst XML schema', () => {
    const result = atomizeEvaluationPrompt({ intent: 'x', executionPlan: 'y', criteriaInstructions: 'z' });
    expect(result).toContain('<analysis>');
    expect(result).toContain('<overall_score>');
  });
});

// ── Role-specific analyst prompt tests ───────────────────────────────

describe('criticalEvaluatorPrompt', () => {
  it('contains CONVERGENT CRITICISM and all 4 evidence-anchoring steps', () => {
    const result = criticalEvaluatorPrompt({
      intent: 'Build API',
      executionPlan: '<plan>...</plan>',
      criteriaInstructions: 'coverage (25%)',
    });
    expect(result).toContain('CONVERGENT CRITICISM');
    expect(result).toContain('FIRST articulate your reasoning');
    expect(result).toContain('THEN cite specific plan items');
    expect(result).toContain('ONLY THEN assign a numeric score');
    expect(result).toContain('If you cannot cite evidence');
  });

  it('interpolates intent, executionPlan, criteriaInstructions and includes analyst schema', () => {
    const result = criticalEvaluatorPrompt({
      intent: 'Build a REST API with auth',
      executionPlan: '[p1] Set up project structure',
      criteriaInstructions: 'coverage (25%): Plan covers all aspects',
    });
    expect(result).toContain('<intent>\nBuild a REST API with auth\n</intent>');
    expect(result).toContain('<execution_plan>\n[p1] Set up project structure\n</execution_plan>');
    expect(result).toContain('coverage (25%): Plan covers all aspects');
    expect(result).toContain('<analysis>');
  });

  it('contains no Handlebars syntax', () => {
    const result = criticalEvaluatorPrompt({
      intent: 'x',
      executionPlan: 'y',
      criteriaInstructions: 'z',
    });
    expect(result).not.toMatch(/\{\{/);
  });
});

describe('questionGeneratorPrompt', () => {
  it('contains DIVERGENT EXPLORATION and SURFACE UNKNOWNS', () => {
    const result = questionGeneratorPrompt({ prompt: 'Build an API' });
    expect(result).toContain('DIVERGENT EXPLORATION');
    expect(result).toContain('SURFACE UNKNOWNS');
  });

  it('interpolates prompt and includes clarification schema', () => {
    const result = questionGeneratorPrompt({ prompt: 'Build a REST API' });
    expect(result).toContain('<prompt>\nBuild a REST API\n</prompt>');
    expect(result).toContain('<clarification>');
  });

  it('includes context_briefing when provided', () => {
    const result = questionGeneratorPrompt({
      prompt: 'Build an API',
      contextBriefing: 'Prior research findings about auth patterns',
    });
    expect(result).toContain('<context_briefing>');
    expect(result).toContain('Prior research findings about auth patterns');
  });

  it('omits context_briefing when not provided', () => {
    const result = questionGeneratorPrompt({ prompt: 'Build an API' });
    expect(result).not.toContain('<context_briefing>');
  });
});

describe('planGeneratorPrompt', () => {
  it('contains STRUCTURED CONSTRUCTION and DECOMPOSE', () => {
    const result = planGeneratorPrompt({
      intent: 'Build API',
      enhancedBriefing: 'briefing',
    });
    expect(result).toContain('STRUCTURED CONSTRUCTION');
    expect(result).toContain('DECOMPOSE');
  });

  it('contains "pending" instruction for executor_type', () => {
    const result = planGeneratorPrompt({
      intent: 'Build API',
      enhancedBriefing: 'briefing',
    });
    expect(result).toContain('pending');
    expect(result).toContain('specialization will be assigned separately');
  });

  it('does NOT contain specialization catalog', () => {
    const result = planGeneratorPrompt({
      intent: 'Build API',
      enhancedBriefing: 'briefing',
    });
    expect(result).not.toContain('Specialization Catalog');
    expect(result).not.toContain('legacy executor types');
  });

  it('interpolates intent and briefing, includes planner schema', () => {
    const result = planGeneratorPrompt({
      intent: 'Build a REST API with auth',
      enhancedBriefing: 'Comprehensive briefing about JWT',
    });
    expect(result).toContain('<intent>\nBuild a REST API with auth\n</intent>');
    expect(result).toContain('<briefing>\nComprehensive briefing about JWT\n</briefing>');
    expect(result).toContain('<execution_plan>');
  });
});

// ── Specialization prompt tests ──────────────────────────────────────

const baseParams = {
  task: 'Refactor the auth module',
  acceptanceCriteria: ['All tests pass', 'No behavioral changes'],
};

const paramsWithPrereqs = {
  ...baseParams,
  prerequisiteOutputs: ['<output id="p1">Previous research findings</output>'],
};

describe('researcherScopePrompt', () => {
  it('contains LOCAL CODEBASE analyst identity', () => {
    const result = researcherScopePrompt(baseParams);
    expect(result).toContain('LOCAL CODEBASE analyst');
  });

  it('interpolates task', () => {
    const result = researcherScopePrompt(baseParams);
    expect(result).toContain('Refactor the auth module');
  });

  it('joins acceptanceCriteria', () => {
    const result = researcherScopePrompt(baseParams);
    expect(result).toContain('All tests pass\nNo behavioral changes');
  });

  it('includes prerequisiteOutputs when provided', () => {
    const result = researcherScopePrompt(paramsWithPrereqs);
    expect(result).toContain('PREREQUISITE OUTPUTS');
    expect(result).toContain('Previous research findings');
  });

  it('omits prerequisiteOutputs section when empty', () => {
    const result = researcherScopePrompt(baseParams);
    expect(result).not.toContain('PREREQUISITE OUTPUTS');
  });

  it('contains no Handlebars syntax', () => {
    const result = researcherScopePrompt(baseParams);
    expect(result).not.toMatch(/\{\{/);
  });
});

describe('researcherArchitecturePrompt', () => {
  it('contains SYSTEM DESIGN researcher identity', () => {
    const result = researcherArchitecturePrompt(baseParams);
    expect(result).toContain('SYSTEM DESIGN researcher');
  });

  it('interpolates task and joins acceptanceCriteria', () => {
    const result = researcherArchitecturePrompt(baseParams);
    expect(result).toContain('Refactor the auth module');
    expect(result).toContain('All tests pass\nNo behavioral changes');
  });

  it('includes prerequisiteOutputs when provided', () => {
    const result = researcherArchitecturePrompt(paramsWithPrereqs);
    expect(result).toContain('PREREQUISITE OUTPUTS');
  });

  it('omits prerequisiteOutputs section when empty', () => {
    const result = researcherArchitecturePrompt(baseParams);
    expect(result).not.toContain('PREREQUISITE OUTPUTS');
  });

  it('contains no Handlebars syntax', () => {
    expect(researcherArchitecturePrompt(baseParams)).not.toMatch(/\{\{/);
  });
});

describe('researcherStackPrompt', () => {
  it('contains TECHNOLOGY EVALUATOR identity', () => {
    const result = researcherStackPrompt(baseParams);
    expect(result).toContain('TECHNOLOGY EVALUATOR');
  });

  it('interpolates task and joins acceptanceCriteria', () => {
    const result = researcherStackPrompt(baseParams);
    expect(result).toContain('Refactor the auth module');
    expect(result).toContain('All tests pass\nNo behavioral changes');
  });

  it('includes prerequisiteOutputs when provided', () => {
    const result = researcherStackPrompt(paramsWithPrereqs);
    expect(result).toContain('PREREQUISITE OUTPUTS');
  });

  it('omits prerequisiteOutputs section when empty', () => {
    const result = researcherStackPrompt(baseParams);
    expect(result).not.toContain('PREREQUISITE OUTPUTS');
  });

  it('mentions Context7 in tool constraints', () => {
    const result = researcherStackPrompt(baseParams);
    expect(result).toContain('Context7');
  });

  it('contains no Handlebars syntax', () => {
    expect(researcherStackPrompt(baseParams)).not.toMatch(/\{\{/);
  });
});

describe('researcherPitfallsPrompt', () => {
  it('contains RISK ANALYST identity', () => {
    const result = researcherPitfallsPrompt(baseParams);
    expect(result).toContain('RISK ANALYST');
  });

  it('interpolates task and joins acceptanceCriteria', () => {
    const result = researcherPitfallsPrompt(baseParams);
    expect(result).toContain('Refactor the auth module');
    expect(result).toContain('All tests pass\nNo behavioral changes');
  });

  it('includes prerequisiteOutputs when provided', () => {
    const result = researcherPitfallsPrompt(paramsWithPrereqs);
    expect(result).toContain('PREREQUISITE OUTPUTS');
  });

  it('omits prerequisiteOutputs section when empty', () => {
    const result = researcherPitfallsPrompt(baseParams);
    expect(result).not.toContain('PREREQUISITE OUTPUTS');
  });

  it('contains no Handlebars syntax', () => {
    expect(researcherPitfallsPrompt(baseParams)).not.toMatch(/\{\{/);
  });
});

describe('executorRefactorPrompt', () => {
  it('contains REFACTORING SPECIALIST identity', () => {
    const result = executorRefactorPrompt(baseParams);
    expect(result).toContain('REFACTORING SPECIALIST');
  });

  it('interpolates task and joins acceptanceCriteria', () => {
    const result = executorRefactorPrompt(baseParams);
    expect(result).toContain('Refactor the auth module');
    expect(result).toContain('All tests pass\nNo behavioral changes');
  });

  it('includes prerequisiteOutputs when provided', () => {
    const result = executorRefactorPrompt(paramsWithPrereqs);
    expect(result).toContain('PREREQUISITE OUTPUTS');
  });

  it('omits prerequisiteOutputs section when empty', () => {
    const result = executorRefactorPrompt(baseParams);
    expect(result).not.toContain('PREREQUISITE OUTPUTS');
  });

  it('mentions running tests before/after', () => {
    const result = executorRefactorPrompt(baseParams);
    expect(result).toContain('tests BEFORE');
    expect(result).toContain('tests AFTER');
  });

  it('contains no Handlebars syntax', () => {
    expect(executorRefactorPrompt(baseParams)).not.toMatch(/\{\{/);
  });
});

describe('executorGreenfieldPrompt', () => {
  it('contains IMPLEMENTATION SPECIALIST identity', () => {
    const result = executorGreenfieldPrompt(baseParams);
    expect(result).toContain('IMPLEMENTATION SPECIALIST');
  });

  it('interpolates task and joins acceptanceCriteria', () => {
    const result = executorGreenfieldPrompt(baseParams);
    expect(result).toContain('Refactor the auth module');
    expect(result).toContain('All tests pass\nNo behavioral changes');
  });

  it('includes prerequisiteOutputs when provided', () => {
    const result = executorGreenfieldPrompt(paramsWithPrereqs);
    expect(result).toContain('PREREQUISITE OUTPUTS');
  });

  it('omits prerequisiteOutputs section when empty', () => {
    const result = executorGreenfieldPrompt(baseParams);
    expect(result).not.toContain('PREREQUISITE OUTPUTS');
  });

  it('contains no Handlebars syntax', () => {
    expect(executorGreenfieldPrompt(baseParams)).not.toMatch(/\{\{/);
  });
});

describe('executorTestingPrompt', () => {
  it('contains TEST ENGINEER identity', () => {
    const result = executorTestingPrompt(baseParams);
    expect(result).toContain('TEST ENGINEER');
  });

  it('interpolates task and joins acceptanceCriteria', () => {
    const result = executorTestingPrompt(baseParams);
    expect(result).toContain('Refactor the auth module');
    expect(result).toContain('All tests pass\nNo behavioral changes');
  });

  it('includes prerequisiteOutputs when provided', () => {
    const result = executorTestingPrompt(paramsWithPrereqs);
    expect(result).toContain('PREREQUISITE OUTPUTS');
  });

  it('omits prerequisiteOutputs section when empty', () => {
    const result = executorTestingPrompt(baseParams);
    expect(result).not.toContain('PREREQUISITE OUTPUTS');
  });

  it('mentions meaningful assertions', () => {
    const result = executorTestingPrompt(baseParams);
    expect(result).toContain('meaningful assertions');
  });

  it('contains no Handlebars syntax', () => {
    expect(executorTestingPrompt(baseParams)).not.toMatch(/\{\{/);
  });
});

describe('executorIntegrationPrompt', () => {
  it('contains INTEGRATION SPECIALIST identity', () => {
    const result = executorIntegrationPrompt(baseParams);
    expect(result).toContain('INTEGRATION SPECIALIST');
  });

  it('interpolates task and joins acceptanceCriteria', () => {
    const result = executorIntegrationPrompt(baseParams);
    expect(result).toContain('Refactor the auth module');
    expect(result).toContain('All tests pass\nNo behavioral changes');
  });

  it('includes prerequisiteOutputs when provided', () => {
    const result = executorIntegrationPrompt(paramsWithPrereqs);
    expect(result).toContain('PREREQUISITE OUTPUTS');
  });

  it('omits prerequisiteOutputs section when empty', () => {
    const result = executorIntegrationPrompt(baseParams);
    expect(result).not.toContain('PREREQUISITE OUTPUTS');
  });

  it('mentions contract compliance', () => {
    const result = executorIntegrationPrompt(baseParams);
    expect(result).toContain('contract');
  });

  it('contains no Handlebars syntax', () => {
    expect(executorIntegrationPrompt(baseParams)).not.toMatch(/\{\{/);
  });
});

// ── getSpecializationPrompt dispatch tests ───────────────────────────

describe('getSpecializationPrompt', () => {
  it('returns non-null for all 4 researcher specializations', () => {
    for (const canonical of ['scope', 'architecture', 'stack', 'pitfalls']) {
      const resolved = resolveSpecialization(canonical);
      const result = getSpecializationPrompt(resolved, baseParams);
      expect(result).not.toBeNull();
      expect(typeof result).toBe('string');
    }
  });

  it('returns non-null for all 4 executor specializations', () => {
    for (const canonical of ['refactor', 'greenfield', 'testing', 'integration']) {
      const resolved = resolveSpecialization(canonical);
      const result = getSpecializationPrompt(resolved, baseParams);
      expect(result).not.toBeNull();
      expect(typeof result).toBe('string');
    }
  });

  it('returns null for analyst specializations (no prompt builder)', () => {
    // plan-generator removed (deprecated in V5)
    for (const canonical of ['clarification', 'plan-evaluator', 'quality-gate']) {
      const resolved = resolveSpecialization(canonical);
      const result = getSpecializationPrompt(resolved, baseParams);
      expect(result).toBeNull();
    }
  });

  it('returns null for writer specializations (no prompt builder)', () => {
    for (const canonical of ['distiller', 'briefing', 'synthesis']) {
      const resolved = resolveSpecialization(canonical);
      const result = getSpecializationPrompt(resolved, baseParams);
      expect(result).toBeNull();
    }
  });

  it('returns null for unknown canonical name', () => {
    const resolved: ResolvedSpecialization = {
      canonical: 'unknown',
      config: {
        description: 'Unknown specialization',
        agentName: 'researcher', formatName: 'researcher',
        maxTurns: 10, skipPermissions: false,
        aliases: [],
      },
      wasDefault: false,
      method: 'default',
    };
    const result = getSpecializationPrompt(resolved, baseParams);
    expect(result).toBeNull();
  });

  it('dispatches researcher vs executor correctly', () => {
    const scopeResolved = resolveSpecialization('scope');
    const scopeResult = getSpecializationPrompt(scopeResolved, baseParams);
    expect(scopeResult).toContain('LOCAL CODEBASE analyst');

    const refactorResolved = resolveSpecialization('refactor');
    const refactorResult = getSpecializationPrompt(refactorResolved, baseParams);
    expect(refactorResult).toContain('REFACTORING SPECIALIST');
  });
});

// ── atomizePrompt updated type list ──────────────────────────────────

describe('atomizePrompt - updated executor types', () => {
  it('contains canonical specialization names', () => {
    const result = atomizePrompt({ intent: 'x', enhancedBriefing: 'y' });
    expect(result).toContain('scope, architecture, stack, pitfalls');
    expect(result).toContain('refactor, greenfield, testing, integration');
  });

  it('does NOT contain legacy executor type names', () => {
    const result = atomizePrompt({ intent: 'x', enhancedBriefing: 'y' });
    expect(result).not.toContain('researcher, writer, analyst, coder');
  });
});

// ── specialistAssignerPrompt ──────────────────────────────────────────

describe('specialistAssignerPrompt', () => {
  it('includes intent and plan summary', () => {
    const result = specialistAssignerPrompt({
      intent: 'Build a REST API',
      planSummary: '[p1] Research\n[p2] Implement',
      specializationCatalog: 'catalog entries',
    });
    expect(result).toContain('<intent>\nBuild a REST API\n</intent>');
    expect(result).toContain('<plan_summary>');
    expect(result).toContain('[p1] Research');
    expect(result).toContain('[p2] Implement');
  });

  it('includes specialization catalog', () => {
    const catalog = buildSpecializationCatalog();
    const result = specialistAssignerPrompt({
      intent: 'Build API',
      planSummary: 'plan',
      specializationCatalog: catalog,
    });
    expect(result).toContain('### scope');
    expect(result).toContain('### greenfield');
    expect(result).toContain('### testing');
  });

  it('includes specialist_assignment XML schema', () => {
    const result = specialistAssignerPrompt({
      intent: 'test',
      planSummary: 'test',
      specializationCatalog: 'catalog',
    });
    expect(result).toContain('<specialist_assignment>');
    expect(result).toContain('<assign plan_id=');
  });

  it('includes assignment rules', () => {
    const result = specialistAssignerPrompt({
      intent: 'test',
      planSummary: 'test',
      specializationCatalog: 'catalog',
    });
    expect(result).toContain('Every plan item MUST be assigned exactly one specialization');
    expect(result).toContain('Do NOT assign internal specializations');
  });
});

// ── synthesisPrompt — deliverables branching ─────────────────────────

describe('synthesisPrompt', () => {
  it('uses legacy mode when no deliverables', () => {
    const result = synthesisPrompt({
      intent: 'Build an API',
      executionOutputs: '<exec>output</exec>',
    });
    expect(result).toContain('Synthesize the following execution outputs into a single coherent document');
    expect(result).not.toContain('Refine the deliverable files');
    expect(result).not.toContain('DELIVERABLE');
  });

  it('uses deliverables mode when deliverables provided', () => {
    const result = synthesisPrompt({
      intent: 'Build an API',
      executionOutputs: '<exec>output</exec>',
      deliverables: [
        { filename: 'data-model.md', description: 'Data model spec' },
        { filename: 'api-docs.md', description: 'API documentation' },
      ],
      outputDir: '/sessions/test/output',
    });
    expect(result).toContain('Refine the deliverable files');
    expect(result).toContain('/sessions/test/output/data-model.md');
    expect(result).toContain('/sessions/test/output/api-docs.md');
    expect(result).toContain('Cross-references');
    expect(result).toContain('README.md');
  });

  it('omits README instruction for single deliverable', () => {
    const result = synthesisPrompt({
      intent: 'Build an API',
      executionOutputs: '<exec>output</exec>',
      deliverables: [
        { filename: 'output.md', description: 'Single output' },
      ],
      outputDir: '/sessions/test/output',
    });
    expect(result).toContain('Refine the deliverable files');
    expect(result).not.toContain('README.md');
  });

  it('falls back to legacy when deliverables present but no outputDir', () => {
    const result = synthesisPrompt({
      intent: 'Build an API',
      executionOutputs: '<exec>output</exec>',
      deliverables: [
        { filename: 'output.md', description: 'Output' },
      ],
    });
    expect(result).toContain('Synthesize the following execution outputs into a single coherent document');
    expect(result).not.toContain('Refine the deliverable files');
  });
});

// ── deliverableSetterPrompt ──────────────────────────────────────────

describe('deliverableSetterPrompt', () => {
  it('includes intent and plan summary', () => {
    const result = deliverableSetterPrompt({
      intent: 'Create multi-file docs',
      planSummary: '[p1] Research\n[p2] Write data model\n[p3] Write API docs',
    });
    expect(result).toContain('<intent>\nCreate multi-file docs\n</intent>');
    expect(result).toContain('<plan_summary>');
    expect(result).toContain('[p1] Research');
    expect(result).toContain('[p3] Write API docs');
  });

  it('includes deliverable assignment rules', () => {
    const result = deliverableSetterPrompt({
      intent: 'test',
      planSummary: 'test',
    });
    expect(result).toContain('ALWAYS assign at least one deliverable');
    expect(result).toContain('kebab-case .md');
    expect(result).toContain('prerequisite ordering');
  });

  it('includes deliverable_assignment XML schema', () => {
    const result = deliverableSetterPrompt({
      intent: 'test',
      planSummary: 'test',
    });
    expect(result).toContain('<deliverable_assignment>');
    expect(result).toContain('<assign plan_id=');
  });
});
