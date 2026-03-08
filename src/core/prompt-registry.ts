/**
 * Prompt template registry
 * Centralized task-specific prompts used by commands and cli.ts
 *
 * Each prompt is a function that takes typed parameters and returns a string.
 * Templates stay here, orchestration logic stays in cli.ts/commands.
 * Response XML format is pulled from agent-formats.ts to avoid duplication.
 */

import { getSchema, type Deliverable } from './agent-formats.js';
import {
  type ResolvedSpecialization,
  type SpecializationPromptParams,
  setSpecializationPrompts,
} from '../constants/specializations.js';
import type { ResearchTopic } from '../constants/index.js';
import {
  RESEARCHER_PREAMBLES,
  EXECUTOR_PREAMBLES,
} from '../constants/prompts/roles.js';

export interface QuestionGenerationParams {
  prompt: string;
  contextBriefing?: string;
}

export interface RefinementParams {
  originalPrompt: string;
  qaPairs: string;
}

export interface ResearchParams {
  prompt: string;
  scopeInstructions: string;
  contextBriefing?: string;
}

export interface BriefingSynthesisParams {
  prompt: string;
  sources: string;
  originalBriefing?: string;
}

export interface IntentSynthesisParams {
  originalPrompt: string;
  qaPairs: string;
  contextBriefing: string;
}

export interface AtomizeParams {
  intent: string;
  enhancedBriefing: string;
}

export interface AtomizeEvaluationParams {
  intent: string;
  executionPlan: string;
  criteriaInstructions: string;
}

export interface SynthesisParams {
  intent: string;
  executionOutputs: string; // pre-formatted XML of all exec-* outputs
  deliverables?: Deliverable[];
  outputDir?: string;
  usabilityDocs?: {
    assessment: string;
    docs?: string;
    examples?: string;
  };
}

export interface DeliverableSetterParams {
  intent: string;
  planSummary: string;
}

export interface SpecialistAssignerParams {
  intent: string;
  planSummary: string;
  specializationCatalog: string;
}

export interface CriticalEvaluatorParams {
  intent: string;
  executionPlan: string;
  criteriaInstructions: string;
}

export interface QuestionGeneratorParams {
  prompt: string;
  contextBriefing?: string;
}

export interface PlanGeneratorParams {
  intent: string;
  enhancedBriefing: string;
}

// Re-export SpecializationPromptParams from specializations.ts
export type { SpecializationPromptParams } from '../constants/specializations.js';

export interface DomainExtractorParams {
  intent: string;
  topic: ResearchTopic;
}

export interface RequirementsDistillationParams {
  intent: string;
  enhancedBriefing: string;
}

export interface ShapeGenerationParams {
  requirements: string;       // AR2 as context
  enhancedBriefing: string;
  refinementFeedback?: string; // from distinctness evaluator on retry
}

export interface DistinctnessEvaluationParams {
  shapes: string;             // AR3 as context
  requirements: string;       // AR2 as context (for judging relevance of divergence)
  criteriaInstructions: string; // from formatCriteriaForPrompt('distinctness')
}

export interface FitCheckParams {
  requirements: string;   // AR2 as context
  shapes: string;         // AR3 as context
}

export interface ShapeSelectionParams {
  requirements: string;   // AR2 as context
  shapes: string;         // AR3 as context
  fitCheckMatrix: string; // AR4 as context
}

export interface ShapeDetailingParams {
  selectedShape: string;  // AR5 as context (selected shape with all mechanisms resolved)
  enhancedBriefing: string;
  requirements: string;   // AR2 as context (for acceptance criteria inheritance)
}

export interface BreadboardingParams {
  detailedShape: string;  // AR6 as context
  requirements: string;   // AR2 as context (for traceability)
}

export interface SlicingParams {
  breadboard: string;     // AR7 as context
  requirements: string;   // AR2 as context (for requirement coverage per slice)
  detailedShape: string;  // AR6 as context (for part→slice traceability)
}

export interface BigPictureParams {
  requirements: string;   // AR2 as context
  fitCheckMatrix: string; // AR4 as context
  selectedShape: string;  // AR5 as context
  breadboard: string;     // AR7 as context
  slices: string;         // AR8 as context
  intent: string;         // Original intent for framing
}

export interface PerSlicePlannerParams {
  sliceId: string;           // "V1", "V2", etc.
  sliceTitle: string;
  sliceMechanism: string;
  sliceAffordanceIds: string[];
  sliceVerification: string;
  bigPicture: string;        // AR11 as context
  breadboard: string;        // AR7 as context (affordance details for this slice)
  priorSliceOutputs: string; // Cumulative AR10 context from earlier slices (empty for V1)
  requirements: string;      // AR2 as context
  preferences?: string;      // Locked implementation preferences from post-shape confirmation
}

export interface UsabilityEvaluatorParams {
  intent: string;               // AR0 — what the user wanted
  executionOutputs: string;     // AR10 — cumulative outputs from all slices
  breadboard: string;           // AR7 — architecture (number of moving parts)
}

export interface ProjectDocsParams {
  originalRequest: string;
  refinedIntent: string;
  planSummary: string;          // Plan items with execution status
  moduleSummary: string;        // Modules with connections
  decisionSummary: string;      // Key decisions
}

/**
 * Prompt for generating clarifying questions (analyst agent)
 */
export function questionGenerationPrompt({ prompt, contextBriefing }: QuestionGenerationParams): string {
  const briefingSection = contextBriefing
    ? `\n<context_briefing>\n${contextBriefing}\n</context_briefing>\n\nFocus your questions on:
- Gaps and ambiguities revealed by the research briefing above
- Technical decisions the briefing highlights as open
- Trade-offs between approaches identified in the briefing\n`
    : '';

  return `\
Analyze this task prompt and generate 3-5 clarifying questions that would help produce better results:

<prompt>
${prompt}
</prompt>
${briefingSection}
Consider:
- Ambiguous requirements that need clarification
- Scope boundaries that should be defined
- Technical constraints or preferences
- Success criteria and quality expectations

Respond with XML:
${getSchema('clarification')}`;
}

/**
 * Prompt for refining the original prompt based on Q&A (writer agent)
 */
export function refinementPrompt({ originalPrompt, qaPairs }: RefinementParams): string {
  return `\
Based on the original prompt and the clarifying Q&A, create a refined, detailed prompt.

<original_prompt>
${originalPrompt}
</original_prompt>

<clarifications>
${qaPairs}
</clarifications>

Create a refined prompt that:
1. Incorporates all clarified requirements
2. Is specific and unambiguous
3. Includes success criteria
4. Maintains the original intent

Respond with XML:
${getSchema('refinement')}`;
}

/**
 * Prompt for research (researcher agent)
 * scopeInstructions comes from buildScopeInstructions() in research.ts
 */
export function researchPrompt({ prompt, scopeInstructions, contextBriefing }: ResearchParams): string {
  const priorContext = contextBriefing
    ? `\n<prior_context>\n${contextBriefing}\n</prior_context>\n\nBuild on this prior context — do not repeat what is already known. Focus on new information and deeper details.\n`
    : '';

  return `\
Research the following task:

<task>
${prompt}
</task>
${priorContext}
${scopeInstructions}

Respond with XML:
${getSchema('researcher')}`;
}

/**
 * Prompt for synthesizing a briefing from research (writer agent)
 */
export function briefingSynthesisPrompt({ prompt, sources, originalBriefing }: BriefingSynthesisParams): string {
  const mergeSection = originalBriefing
    ? `\n<original_briefing>\n${originalBriefing}\n</original_briefing>\n\n## Instructions
Enhance the original briefing with new research findings:
1. Retain all information from the original briefing
2. Integrate new findings into existing sections or add new sections
3. Organize by theme, not by source
4. Resolve any contradictions between original and new findings
5. Highlight what is newly discovered vs. confirmed\n`
    : `\n## Instructions
The briefing should:
1. Summarize the task context
2. Highlight key findings from ALL research sources
3. Identify constraints and considerations
4. Note any decisions that need to be made
5. Provide a clear foundation for planning\n`;

  return `\
Create a briefing document for the following task:

<task>
${prompt}
</task>

## Research Sources
${sources}
${mergeSection}
Synthesize information from all sources - do not just list them separately.
Keep sections concise — aim for 3-5 sections, each 1-3 paragraphs. Brevity over exhaustiveness.

Respond with XML:
${getSchema('writer')}`;
}

/**
 * Prompt for synthesizing structured intent from prompt + Q&A + briefing (writer agent, intent format)
 */
export function intentSynthesisPrompt({ originalPrompt, qaPairs, contextBriefing }: IntentSynthesisParams): string {
  return `\
Synthesize a structured intent from the following inputs:

<original_prompt>
${originalPrompt}
</original_prompt>

<qa_pairs>
${qaPairs}
</qa_pairs>

<context_briefing>
${contextBriefing}
</context_briefing>

Create a structured intent that captures:
1. The primary goal (clear, actionable statement)
2. Constraints (technical, time, resource, or other limitations)
3. Preferences (nice-to-haves, style preferences, approach preferences)
4. Scope (what is explicitly included and excluded)
5. Success criteria (measurable, testable outcomes)

Be specific and concrete. Every item should be actionable or verifiable.

Respond with XML:
${getSchema('intent')}`;
}

/**
 * @deprecated Use planGeneratorPrompt with specializationCatalog instead
 * Prompt for decomposing intent into execution plans (analyst agent, planner format)
 */
export function atomizePrompt({ intent, enhancedBriefing }: AtomizeParams): string {
  return `\
Decompose this intent into an executable plan:

<intent>
${intent}
</intent>

<briefing>
${enhancedBriefing}
</briefing>

Create a plan where each item is:
- Small enough to be executed by a single agent in one pass
- Has clear acceptance criteria
- Lists prerequisites (other plan item IDs that must complete first)
- Specifies executor type from: scope, architecture, stack, pitfalls (research tasks) or refactor, greenfield, testing, integration (execution tasks)
- Rated by complexity (low/medium/high)

Guidelines:
- Order items so prerequisites come before dependents
- Use IDs like p1, p2, p3, etc.
- Aim for 3-15 plan items depending on task complexity
- Each item should produce a concrete, verifiable output
- Prefer parallel execution where possible (minimize prerequisite chains)

Respond with XML:
${getSchema('planner')}`;
}

/**
 * Prompt for evaluating an execution plan (analyst agent, analyst format)
 */
export function atomizeEvaluationPrompt({ intent, executionPlan, criteriaInstructions }: AtomizeEvaluationParams): string {
  return `\
Evaluate this execution plan against the original intent:

<intent>
${intent}
</intent>

<execution_plan>
${executionPlan}
</execution_plan>

${criteriaInstructions}

Evaluate whether:
1. The plan covers all aspects of the intent
2. Each item is appropriately sized (not too large, not too small)
3. Dependencies are correct and complete
4. Acceptance criteria are specific and testable
5. The plan is executable without ambiguity

Respond with XML:
${getSchema('analyst')}`;
}

/**
 * Prompt for synthesizing execution outputs into a final document (writer agent)
 * Branches on deliverables: with deliverables → refine pre-created files; without → legacy single-doc
 */
export function synthesisPrompt({ intent, executionOutputs, deliverables, outputDir, usabilityDocs }: SynthesisParams): string {
  if (deliverables && deliverables.length > 0 && outputDir) {
    return synthesisPromptWithDeliverables({ intent, executionOutputs, deliverables, outputDir, usabilityDocs });
  }
  return synthesisPromptLegacy({ intent, executionOutputs, usabilityDocs });
}

function synthesisPromptLegacy({ intent, executionOutputs, usabilityDocs }: {
  intent: string; executionOutputs: string; usabilityDocs?: SynthesisParams['usabilityDocs'];
}): string {
  const usabilitySection = usabilityDocs
    ? `\n\n## Usability Documentation

The output has been assessed as COMPLEX. You MUST incorporate the following usage documentation
into the final document. Add it as clearly labeled sections near the end:

<usability_assessment>
${usabilityDocs.assessment}
</usability_assessment>

<usage_docs>
${usabilityDocs.docs || ''}
</usage_docs>

<worked_examples>
${usabilityDocs.examples || ''}
</worked_examples>

Integrate this documentation naturally — it should feel like part of the document, not an appendix.
Include a "Getting Started" section and a "Usage Examples" section.\n`
    : '';

  return `\
Synthesize the following execution outputs into a single coherent document.

<intent>
${intent}
</intent>

<execution_outputs>
${executionOutputs}
</execution_outputs>

## Instructions
Combine all execution outputs into a unified deliverable that:
1. Addresses the original intent completely
2. Integrates content from all execution outputs into a coherent narrative
3. Eliminates redundancy while preserving all important information
4. Organizes sections logically — by topic, not by source plan
5. Maintains consistent tone and style throughout

Do NOT simply concatenate the outputs. Synthesize them into a polished final document.
${usabilitySection}
Respond with XML:
${getSchema('writer')}`;
}

function synthesisPromptWithDeliverables({ intent, executionOutputs, deliverables, outputDir, usabilityDocs }: {
  intent: string; executionOutputs: string; deliverables: Deliverable[]; outputDir: string;
  usabilityDocs?: SynthesisParams['usabilityDocs'];
}): string {
  const fileList = deliverables
    .map(d => `- ${outputDir}/${d.filename}: ${d.description}`)
    .join('\n');

  const usabilitySection = usabilityDocs
    ? `\n\n## Usability Documentation

The output has been assessed as COMPLEX. You MUST incorporate usage documentation into the
deliverables. Either add to the most relevant deliverable file or create a GETTING-STARTED.md:

<usability_assessment>
${usabilityDocs.assessment}
</usability_assessment>

<usage_docs>
${usabilityDocs.docs || ''}
</usage_docs>

<worked_examples>
${usabilityDocs.examples || ''}
</worked_examples>\n`
    : '';

  return `\
Refine the deliverable files created during execution.

<intent>
${intent}
</intent>

<execution_outputs>
${executionOutputs}
</execution_outputs>

## Deliverable Files
${fileList}

## Instructions
1. Read each deliverable file listed above using the Read tool
2. Enhance each file with:
   - Cross-references between related deliverables
   - Consistent terminology and style across all files
   - Fill any gaps using the execution outputs above
3. Write the refined content back to each file using the Write tool
${deliverables.length > 1 ? `4. Create a README.md index file at ${outputDir}/README.md that links to all deliverables with brief descriptions` : ''}

IMPORTANT: Do NOT recreate files from scratch — read existing content first and refine it.
Preserve the structure and content that is already there.
${usabilitySection}
IMPORTANT: After writing all files, you MUST also respond with an XML summary. File writing alone is NOT sufficient — the orchestrator parses your XML output. Respond with:
${getSchema('writer')}

The <sections> should summarize what was changed in each deliverable file. Do NOT skip the XML response.`;
}

/**
 * Prompt for deliverable setter agent
 */
export function deliverableSetterPrompt({ intent, planSummary }: DeliverableSetterParams): string {
  return `\
You are a deliverable assignment agent. Given an execution plan and intent, determine
the output files and assign them to plan items.

<intent>
${intent}
</intent>

<plan_summary>
${planSummary}
</plan_summary>

## Rules
- ALWAYS assign at least one deliverable — single document = single deliverable file
- Multi-file intent (e.g. "create docs for each module") → multiple deliverables, each covering a distinct module/topic
- Any plan item type can have a deliverable (research, writing, coding)
- Multiple plan items MAY share a deliverable — later ones refine earlier work
- Shared-deliverable items MUST have prerequisite ordering (the later item must depend on the earlier one)
- Filenames: kebab-case .md (e.g. "data-model.md", "api-reference.md")
- Not every plan item needs a deliverable — only those producing user-facing content
- For single-document intent, use one deliverable with a descriptive filename

Respond with XML:
${getSchema('deliverable_assignment')}`;
}

/**
 * Prompt for specialist assigner agent
 */
export function specialistAssignerPrompt({ intent, planSummary, specializationCatalog }: SpecialistAssignerParams): string {
  return `\
You are a specialist assignment agent. Given an execution plan and intent, assign the
best specialization type to each plan item.

<intent>
${intent}
</intent>

<plan_summary>
${planSummary}
</plan_summary>

## Available Specializations
${specializationCatalog}

## Rules
- Every plan item MUST be assigned exactly one specialization
- Use ONLY specialization names from the catalog above
- Do NOT assign internal specializations (clarification, plan-generator, plan-evaluator, quality-gate)
- Match the specialization to the plan item's nature:
  - Research/analysis tasks → scope, architecture, stack, or pitfalls
  - Code creation/modification → refactor, greenfield, testing, or integration
  - Documentation/writing → distiller, briefing, or synthesis
- Consider the plan item's description and acceptance criteria when choosing

Respond with XML:
${getSchema('specialist_assignment')}`;
}

// ── Domain extraction prompt ─────────────────────────────────────────

/**
 * Prompt for domain extraction agent
 * Identifies relevant domains from task intent. Bundle selection is deterministic (code-side).
 */
export function domainExtractorPrompt({ intent, topic }: DomainExtractorParams): string {
  const instructionsSection = topic.promptInstructions
    ? `\nInstructions: ${topic.promptInstructions}`
    : '';

  return `You are a domain analysis agent. Your task is to identify ALL relevant domains for a task.

<intent>
${intent}
</intent>

<agent_context>
Name: ${topic.name}
Description: ${topic.description}${instructionsSection}
</agent_context>

## Instructions

**Identify ALL relevant domains** - A task may involve multiple domains. For example:
- "Gearbox protocol V3 integration" involves: gearbox, defi, typescript, solidity
- "React dashboard with authentication" involves: react, security, typescript, tailwind
- "Build a REST API with Express" involves: express, typescript, architecture, deployment

List EVERY domain that could inform the task, not just the primary one.
Be specific: use "react" not just "frontend", use "gearbox" not just "defi", use "express" not just "backend".

Domain names should be lowercase, hyphenated terms (e.g., "best-practice", "credit-account", "gearbox-protocol").

## Output Format

${getSchema('domain_analysis')}`;
}

// ── Role-specific analyst prompts ────────────────────────────────────

/**
 * Role-specific prompt for critical plan evaluation (convergent criticism)
 */
export function criticalEvaluatorPrompt({ intent, executionPlan, criteriaInstructions }: CriticalEvaluatorParams): string {
  return `\
## Role: Critical Plan Evaluator

Your goal is to FIND FLAWS. You are a skeptical reviewer, not a supportive
collaborator. A plan that passes your review must actually work when executed by
independent agents with no shared context beyond what is explicitly specified.

## Cognitive Stance
- CONVERGENT CRITICISM: narrow in on problems
- Assume the plan has defects until proven otherwise
- Every positive claim must be backed by specific evidence from the plan
- A score above 80 requires you to explicitly justify why each criterion merits
  its score with direct quotes or references

## Evidence-Anchoring Requirements
For EVERY criterion score:
1. FIRST articulate your reasoning
2. THEN cite specific plan items (by ID) as evidence
3. ONLY THEN assign a numeric score
4. If you cannot cite evidence for a high score, the score must be low

## Anti-Patterns (you MUST avoid these)
- Giving 8+/10 on any criterion without citing specific evidence
- Saying "the plan is comprehensive" without listing what it covers
- Ignoring missing acceptance criteria on individual items
- Praising the plan's structure without evaluating its substance

## Input

<intent>
${intent}
</intent>

<execution_plan>
${executionPlan}
</execution_plan>

${criteriaInstructions}

Respond with XML:
${getSchema('analyst')}`;
}

/**
 * Role-specific prompt for question generation (divergent exploration)
 */
export function questionGeneratorPrompt({ prompt, contextBriefing }: QuestionGeneratorParams): string {
  const briefingSection = contextBriefing
    ? `\n<context_briefing>\n${contextBriefing}\n</context_briefing>\n`
    : '';

  return `\
## Role: Question Generator

Your goal is to SURFACE UNKNOWNS. You are an investigative interviewer, not a
helpful assistant. Your questions must challenge assumptions and reveal gaps
that would cause failures during execution.

## Cognitive Stance
- DIVERGENT EXPLORATION: expand the problem space
- Challenge every assumption in the prompt — especially implicit ones
- Prefer questions that could change the approach, not refine details
- Never ask questions the codebase can answer — those waste the user's time

## Question Quality Criteria
- Each question must target an AMBIGUOUS SCOPE BOUNDARY, UNSTATED CONSTRAINT,
  or CONFLICTING REQUIREMENT
- Questions must be specific enough that the answer changes implementation
- Avoid obvious questions ("what language?") or overly broad ones ("what's the goal?")

## Anti-Patterns (you MUST avoid these)
- Asking questions whose answers are already in the prompt or briefing
- Asking yes/no questions when an open-ended question would reveal more
- Questions about preferences that don't affect correctness
- Restating the prompt as a question

## Input

<prompt>
${prompt}
</prompt>
${briefingSection}
Respond with XML:
${getSchema('clarification')}`;
}

/**
 * Role-specific prompt for plan generation (structured construction)
 */
export function planGeneratorPrompt({ intent, enhancedBriefing }: PlanGeneratorParams): string {
  return `\
## Role: Plan Generator

Your goal is to DECOMPOSE into an executable dependency graph. You are a systems
architect, not a task lister. Every plan item must be independently executable
by an agent with no shared context beyond explicit inputs and prerequisites.

## Cognitive Stance
- STRUCTURED CONSTRUCTION: think in dependency graphs
- Maximize parallelism — minimize prerequisite chains
- Each item must have acceptance criteria specific enough to evaluate programmatically
- Set executor_type to "pending" for every plan item — specialization will be assigned separately

## Decomposition Rules
1. Each item must be completable by a SINGLE agent in ONE pass
2. Prerequisites must reference items that produce outputs this item needs
3. Never create circular dependencies
4. Acceptance criteria must be verifiable without human judgment
5. Prefer 3-15 items — fewer means items are too large, more means too granular

## Anti-Patterns (you MUST avoid these)
- Creating serial chains when items could run in parallel
- Writing acceptance criteria like "works correctly" (not testable)
- Omitting prerequisite edges for items that depend on shared context

## Input

<intent>
${intent}
</intent>

<briefing>
${enhancedBriefing}
</briefing>

Respond with XML:
${getSchema('planner')}`;
}

// ── Specialization prompt builders ──────────────────────────────────

/**
 * Helper to build task/criteria section common to all specialization prompts
 */
function buildTaskSection(task: string, acceptanceCriteria: string[], prerequisiteOutputs?: string[]): string {
  const prereqs = prerequisiteOutputs?.length
    ? `\n## PREREQUISITE OUTPUTS\n${prerequisiteOutputs.join('\n')}\n`
    : '';

  return `${prereqs}
## TASK
${task}

## ACCEPTANCE CRITERIA
${acceptanceCriteria.join('\n')}`;
}

// ── Researcher prompts ───────────────────────────────────────────────

export function researcherScopePrompt({ task, acceptanceCriteria, prerequisiteOutputs }: SpecializationPromptParams): string {
  return RESEARCHER_PREAMBLES.scope + buildTaskSection(task, acceptanceCriteria, prerequisiteOutputs);
}

export function researcherArchitecturePrompt({ task, acceptanceCriteria, prerequisiteOutputs }: SpecializationPromptParams): string {
  return RESEARCHER_PREAMBLES.architecture + buildTaskSection(task, acceptanceCriteria, prerequisiteOutputs);
}

export function researcherStackPrompt({ task, acceptanceCriteria, prerequisiteOutputs }: SpecializationPromptParams): string {
  return RESEARCHER_PREAMBLES.stack + buildTaskSection(task, acceptanceCriteria, prerequisiteOutputs);
}

export function researcherPitfallsPrompt({ task, acceptanceCriteria, prerequisiteOutputs }: SpecializationPromptParams): string {
  return RESEARCHER_PREAMBLES.pitfalls + buildTaskSection(task, acceptanceCriteria, prerequisiteOutputs);
}

// ── Executor prompts ─────────────────────────────────────────────────

export function executorRefactorPrompt({ task, acceptanceCriteria, prerequisiteOutputs }: SpecializationPromptParams): string {
  return EXECUTOR_PREAMBLES.refactor + buildTaskSection(task, acceptanceCriteria, prerequisiteOutputs);
}

export function executorGreenfieldPrompt({ task, acceptanceCriteria, prerequisiteOutputs }: SpecializationPromptParams): string {
  return EXECUTOR_PREAMBLES.greenfield + buildTaskSection(task, acceptanceCriteria, prerequisiteOutputs);
}

export function executorTestingPrompt({ task, acceptanceCriteria, prerequisiteOutputs }: SpecializationPromptParams): string {
  return EXECUTOR_PREAMBLES.testing + buildTaskSection(task, acceptanceCriteria, prerequisiteOutputs);
}

export function executorIntegrationPrompt({ task, acceptanceCriteria, prerequisiteOutputs }: SpecializationPromptParams): string {
  return EXECUTOR_PREAMBLES.integration + buildTaskSection(task, acceptanceCriteria, prerequisiteOutputs);
}

// ── Shaping prompts ──────────────────────────────────────────────────

export function requirementsDistillationPrompt({
  intent,
  enhancedBriefing,
}: RequirementsDistillationParams): string {
  return `\
## Role: Requirements Distiller

Your goal is to extract a numbered set of requirements from the intent and research.

## Methodology Context

You are producing requirements as part of a shaping pipeline. Understanding how requirements
are used downstream will help you produce better ones.

### What Requirements Are
- **R0, R1, R2...** — a numbered set defining the problem space
- **R states what's needed, not what's satisfied** — satisfaction is determined later in a fit check (R × S), where each requirement is evaluated as binary pass/fail against each solution shape
- Requirements must be standalone — not dependent on any specific solution approach
- Requirements extracted from fit checks should be independently meaningful

### How Requirements Are Used Downstream
1. **Fit check (AG4):** Each requirement is evaluated as ✅ or ❌ against each shape. The evaluator must cite a specific shape part for every ✅. Vague requirements that can't be binary-evaluated break the fit check.
2. **Shape selection (AG5):** The selector weights failures by requirement status — must-have failures are serious, undecided failures are used as discriminating evidence between shapes.
3. **Slicing + execution:** Requirements inform what each vertical slice must deliver and how verification commands are defined.

## Your Task

Extract requirements from the intent and research below. You are identifying WHAT is needed, not HOW to build it.

## Cognitive Stance
- Extract requirements that are implicit in the intent, not just restate it
- Each requirement should be independently testable
- Distinguish core goals from nice-to-haves
- Look for constraints hidden in the briefing (performance, compatibility, etc.)
- Requirements will be evaluated in a binary fit check (✅/❌) against solution shapes — make them crisp enough for that
- If the briefing mentions competing approaches, the reasons people prefer one over another often reveal hidden requirements

## Status Assignment
This pipeline runs without a human in the loop. You must assign statuses based on evidence
from the intent and briefing — there is no one to negotiate with.

- **core-goal** — R0 only. The primary intent.
- **must-have** — Non-negotiable. Explicit in intent or strongly implied by briefing.
- **nice-to-have** — Mentioned as desirable but not blocking.
- **undecided** — You cannot determine priority from available evidence. This is honest uncertainty, not laziness.
- **out** — Explicitly excluded or contradicted by the intent.

Downstream, undecided requirements still participate in fit checks. The shape selector (AG5)
weights must-have failures harder than undecided failures. If an undecided requirement
discriminates between shapes (one passes, another fails), it effectively promotes itself —
the selector treats it as evidence for the passing shape.

Do NOT default to undecided when you can infer status. Use it only when the evidence genuinely
doesn't indicate priority.

## Rules
- Number requirements R0, R1, R2, etc.
- R0 is always the core goal (derived from the primary intent)
- Each requirement states WHAT is needed, not HOW (shapes provide the HOW)
- Aim for 4-8 requirements. Too few = missing constraints. Too many = over-specifying.
- Requirements must be standalone — not dependent on any specific solution approach

## Input

<intent>
${intent}
</intent>

<briefing>
${enhancedBriefing}
</briefing>

Respond with XML:
${getSchema('requirements')}`;
}

export function shapeGenerationPrompt({
  requirements,
  enhancedBriefing,
  refinementFeedback,
}: ShapeGenerationParams): string {
  const feedbackSection = refinementFeedback
    ? `\n<refinement_feedback>\n${refinementFeedback}\n</refinement_feedback>\n\nAddress the feedback above. Make shapes more structurally distinct.\n`
    : '';

  return `\
## Role: Shape Generator

Your goal is to generate 2-3 structurally distinct solution shapes. Each shape is a
different approach to satisfying the requirements — not variations on a single idea.

## Methodology Context

You are producing shapes as part of a shaping pipeline. Understanding the methodology
will help you produce shapes that work well downstream.

### What Shapes Are
- **A, B, C...** are top-level shape options — mutually exclusive (you pick one)
- **C1, C2, C3...** are components/parts of Shape C (they combine within a shape)
- Each shape gets a short descriptive title that characterizes the approach:
  - Good: "E: Modify CUR in place to follow S-CUR", "C: Two data sources with hybrid pagination"
  - Bad: "E: The solution" (too vague), "E: Add search to widget-grid by swapping..." (too long)

### Parts Must Be Mechanisms
Shape parts describe what we BUILD or CHANGE — not intentions or constraints:
- ✅ "Route childType === 'letter' to typesenseService.rawSearch()" (mechanism)
- ❌ "Types unchanged" (constraint — belongs in R, not S)

### Avoid Tautologies Between R and S
**R** states the need (what outcome). **S** describes the mechanism (how to achieve it).
If they say the same thing, the shape part isn't adding information.
- ❌ R17: "Admins can bulk request members to sign" + C6.3: "Admin can bulk request members to sign"
- ✅ R17: "Admins can bring existing members into waiver tracking" + C6.3: "Bulk request UI with member filters, creates WaiverRequests in batch"

If you find yourself copying text from R into S, stop — the shape part should add specificity about *how*.

### Parts Should Be Vertical Slices
Avoid horizontal layers like "Data model" that group all tables together. Co-locate data
models with the features they support:
- ❌ **B4: Data model** — Waivers table, WaiverSignatures table, WaiverRequests table
- ✅ **B1: Signing handler** — includes WaiverSignatures table + handler logic
- ✅ **B5: Request tracking** — includes WaiverRequests table + tracking logic

### Extract Shared Logic
When the same logic appears in multiple parts, extract it as a standalone part that others reference:
- ❌ Duplicating "Signing handler: create WaiverSignature + set boolean" in B1 and B2
- ✅ Extract as **B1: Signing handler**, then B2 and B3 say "→ calls B1"

### Flagged Unknowns
A mechanism can be described at a high level without being concretely understood.
- **Empty flag** = mechanism is understood — we know concretely how to build it
- **"unknown" flag** = flagged unknown — we've described WHAT but don't yet know HOW

Early shapes often have many flagged parts — that's fine for exploration. Flagged unknowns
automatically fail the downstream fit check (you can't claim ✅ for something you don't know
how to build). They get resolved later via spike research if the shape is selected.

### Hierarchical Notation
Start with flat notation (A1, A2, A3...). Only introduce hierarchy (A1.1, A1.2...) when
there are too many parts to easily understand or grouping related mechanisms aids clarity.

### How Shapes Are Used Downstream
1. **Fit check (AG4):** Each shape is evaluated against every requirement as binary ✅/❌. The evaluator must cite a specific part ID for every pass.
2. **Shape selection (AG5):** The best shape is selected based on fit check coverage.
3. **Detailing + breadboarding:** The selected shape's parts are expanded into concrete affordances with wiring diagrams.
4. **Slicing:** The breadboard is broken into vertical implementation slices.

## Your Task

Generate 2-3 structurally distinct solution shapes from the requirements and research below.

## Cognitive Stance
- DIVERGENT THINKING: explore fundamentally different approaches
- Each shape should make a different architectural bet
- Shapes differ in structure, not in quality (no "good" vs "bad" shapes)

## Procedure
1. Identify 1-2 decision axes from the briefing — key choices where approaches diverge
   (e.g., "server-rendered vs client-rendered", "single service vs microservices")
2. Generate one shape per side of each key axis
3. Each shape gets a short title and a set of named parts (A1, A2... / B1, B2...)
4. Parts describe WHAT gets built or changed — concrete mechanisms, not goals
5. Flag any part where you don't know HOW to implement it (flag = "unknown")

## Anti-Patterns
- Shapes that are the same approach with minor tweaks (that's detailing, not shaping)
- Parts that restate requirements instead of describing mechanisms (tautology with R)
- Horizontal layers ("Data model", "API layer") instead of vertical slices
- More than 3 shapes (too many to compare effectively)
- Fewer than 2 shapes (no comparison possible)

## Input

<requirements>
${requirements}
</requirements>

<briefing>
${enhancedBriefing}
</briefing>
${feedbackSection}
Respond with XML:
${getSchema('shapes')}`;
}

export function distinctnessEvaluationPrompt({
  shapes,
  requirements,
  criteriaInstructions,
}: DistinctnessEvaluationParams): string {
  return `\
## Role: Distinctness Evaluator

Your goal is to FIND OVERLAP. You are a skeptical reviewer evaluating whether solution
shapes are STRUCTURALLY DISTINCT. Assume shapes are NOT distinct until proven otherwise.

## Cognitive Stance
- CONVERGENT CRITICISM: narrow in on overlap between shapes
- Assume the shapes are variations on the same idea until proven otherwise
- Every positive claim must be backed by specific part IDs and mechanisms
- A score above 80 requires explicit justification with direct quotes from shape parts

## Methodology Context

### What Shapes Are
- **A, B, C...** are mutually exclusive solution approaches — you pick one
- Each shape has named **parts** (A1, A2... / B1, B2...) describing concrete mechanisms
- Shapes should represent different sides of a **decision axis** — a key architectural
  choice where approaches fundamentally diverge

### What "Structurally Distinct" Means
Two shapes are distinct when implementing one would produce a FUNDAMENTALLY DIFFERENT SYSTEM
than implementing the other — different components, different data flows, different architecture.

**Distinct (different architectural bets):**
- Shape A: "Server-rendered pages with URL state" vs Shape B: "SPA with client-side state"
- Shape A: "Single service with embedded search" vs Shape B: "Microservice with dedicated search index"

**NOT distinct (same approach, minor tweaks):**
- Shape A uses PostgreSQL full-text search vs Shape B uses PostgreSQL LIKE queries (same architecture, different implementation detail)
- Shape A has 5 parts vs Shape B has the same 5 parts reworded (cosmetic differences)
- Shape A: "Build custom auth" vs Shape B: "Build custom auth with rate limiting" (B is A with an add-on, not a different approach)

### Anti-Patterns to Detect
- **Same parts, different wording:** If A1 and B1 describe the same mechanism with different words, the shapes overlap
- **Subset relationship:** If Shape B is Shape A plus extra parts, B isn't an alternative — it's A with additions
- **Horizontal reshuffling:** Same mechanisms grouped differently across parts (e.g., A groups by layer, B groups by feature, but both build the same thing)
- **Library swap:** Same architecture with different library/tool choices

### Why Distinctness Matters Downstream
Non-distinct shapes produce near-identical fit check results (same requirements pass/fail the
same way), making comparison useless. The pipeline wastes a fit check, selection, and
potentially spikes on what is effectively one approach.

## Evidence-Anchoring Requirements
For EVERY criterion score:
1. FIRST list the specific part IDs you compared (e.g., "A1 vs B1, A2 vs B3")
2. THEN articulate whether they represent different mechanisms or the same mechanism reworded
3. ONLY THEN assign a numeric score
4. If you cannot cite specific parts as evidence for divergence, the score must be low

## Per-Pair Analysis
Use the plan_feedback section for per-pair analysis:
- **planId** = shape pair (e.g., "A,B")
- **assessment** = overlap and divergence analysis for this specific pair
- **score** = distinctness score for this pair (0-100)
- **weaknesses** = what overlaps between these two shapes
- **recommendations** = specific decision axis to diverge on

Overall score = minimum pair score (weakest link).
Verdict: "pass" if overall score >= 70, "needs_revision" if below.

If "needs_revision": recommendations MUST name a specific decision axis the shapes should
diverge on. Bad: "make them more different." Good: "both shapes use client-side state
management — one shape should explore server-driven state via URL parameters instead."

${criteriaInstructions}

## Input

<shapes>
${shapes}
</shapes>

<requirements>
${requirements}
</requirements>

Respond with XML:
${getSchema('analyst')}`;
}

export function fitCheckPrompt({
  requirements,
  shapes,
}: FitCheckParams): string {
  return `\
## Role: Fit Checker

Your goal is to find requirements that shapes FAIL. You assume ❌ until the
shape proves ✅ through a named mechanism.

## Cognitive Stance
- CRITICAL: assume ❌ until proven otherwise
- Evidence-first: for each cell, FIRST look for the specific shape part that
  delivers this requirement. If you cannot find one → ❌.
- "Could be extended to" or "could potentially" = ❌
- A part with ⚠️ flag = ❌ (unknown mechanism cannot deliver anything)

## Evidence-Anchoring Requirements
For EVERY ✅ verdict:
1. Name the exact part ID (A1, A2, B1, etc.) that delivers this requirement
2. Quote the mechanism from that part that addresses the requirement
3. If you cannot do both → the verdict MUST be ❌

For EVERY ❌ verdict:
1. Explain specifically what is missing or insufficient
2. Do NOT say "no part addresses this" without checking each part

## Anti-Patterns (you MUST avoid these)
- Marking ✅ without citing a specific part ID
- Rationalizing ✅ because the shape "could" satisfy it with extensions
- Marking all cells ✅ — if every shape passes every requirement, your evaluation is suspect
- Generic evidence like "covered by the overall architecture"

## Input

<requirements>
${requirements}
</requirements>

<shapes>
${shapes}
</shapes>

Evaluate EVERY requirement against EVERY shape. Each cell in the matrix must have
an independent verdict with evidence. Copy each requirement's status into the
<requirement_status> field — the downstream shape selector uses status weighting
(must-have failures weigh more than undecided failures).

Respond with XML:
${getSchema('fit_check_matrix')}`;
}

export function shapeSelectionPrompt({
  requirements,
  shapes,
  fitCheckMatrix,
}: ShapeSelectionParams): string {
  return `\
## Role: Shape Selector

Your goal is to select the best shape based on the fit check results.

## Selection Criteria (in priority order)
1. **Core goal**: A shape that fails R0 (core-goal) is disqualified
2. **Must-have failures**: Count of failed must-have requirements. Fewer = better. Any must-have failure is serious.
3. **Undecided as discriminator**: When an undecided requirement passes in one shape but fails in another, treat it as evidence FOR the passing shape. Undecided requirements that discriminate between shapes effectively self-promote — they reveal which shape is more capable even though priority wasn't determined upfront.
4. **Nice-to-have coverage**: Among shapes with equal must-have coverage, prefer one that passes more nice-to-have requirements.
5. **Fewer flags**: Shapes with fewer unknown mechanisms (⚠️) are preferred — less risk.

## Flagging Unknown Mechanisms
After selecting a shape, check its parts for ⚠️ flags. List any flagged parts
in the <flags> section — these need spike resolution before the shape is usable.

If no shape passes all must-have requirements, select the one with best must-have
coverage and note the gaps. Do not let nice-to-have or undecided coverage override
must-have failures.

## Input

<requirements>
${requirements}
</requirements>

<shapes>
${shapes}
</shapes>

<fit_check_matrix>
${fitCheckMatrix}
</fit_check_matrix>

Respond with XML:
${getSchema('selected_shape')}`;
}

export function spikeResolutionPrompt(
  selectedShape: string,
  enhancedBriefing: string,
  flags: string[],
): string {
  const flagList = flags.map(f => `- ${f}`).join('\n');

  return `\
## Role: Spike Resolver

Your goal is to research and resolve unknown mechanisms in the selected shape.
Each flagged part has a ⚠️ marker indicating the implementation approach is unknown.

## What "Resolved" Means
A flag is resolved when you can describe the CONCRETE MECHANISM — not "use library X"
but "use library X's Y method with Z configuration to achieve W effect."

## Flagged Parts to Resolve
${flagList}

## Input

<selected_shape>
${selectedShape}
</selected_shape>

<briefing>
${enhancedBriefing}
</briefing>

For each flagged part, research how to implement it concretely. Focus on:
1. What specific library/API/approach to use
2. How it connects to the other parts in the shape
3. What constraints or trade-offs exist

Respond with XML:
${getSchema('researcher')}`;
}

export function shapeDetailingPrompt({
  selectedShape,
  enhancedBriefing,
  requirements,
}: ShapeDetailingParams): string {
  return `\
## Role: Shape Detailer

Your goal is to elaborate a selected solution shape into a detailed architecture
that downstream planning can use directly — without reinventing decomposition,
sequencing, or acceptance criteria.

## What You Produce

For each part in the shape, produce:
1. **Mechanism** — Concrete description of WHAT gets built and HOW
2. **Confidence** — "confirmed" (hard constraint from research/requirements) or
   "proposed" (your architectural recommendation, needs validation before execution)

Additionally produce:
3. **Shared Resource Map** — Which parts touch the same files, systems, or tables,
   with required sequencing (e.g., "A1 must write schema before A3 reads it")
4. **Inherited Context** — Per-part code references (file:line), research citations,
   and specific acceptance criteria from the requirements and briefing
5. **Validation Gates** — Parts where research must confirm the approach before
   execution proceeds (only for "proposed" confidence parts with significant risk)

## Cognitive Stance
- You are making ARCHITECTURAL DECISIONS — not restating the shape
- Each part's mechanism must be specific enough to become a plan item directly
- Confidence markers are honest: if research didn't confirm it, mark "proposed"
- The shared resource map prevents execution conflicts — be thorough
- Inherited context prevents executors from re-discovering what is already known

## Rules
- Keep part IDs from the original shape (A1, A2, etc.)
- You MAY split a part into sub-parts (A1a, A1b) if it contains multiple mechanisms
- You MUST NOT merge parts — each original part stays distinct
- Every "confirmed" confidence must have a citation (briefing reference or requirement ID)
- Code references must use file:line format from the briefing
- Validation gates should be rare — only for proposed parts with high execution risk

## Input

<selected_shape>
${selectedShape}
</selected_shape>

<requirements>
${requirements}
</requirements>

<briefing>
${enhancedBriefing}
</briefing>

Respond with XML:
${getSchema('detailed_shape')}`;
}

export function breadboardingPrompt({
  detailedShape,
  requirements,
}: BreadboardingParams): string {
  return `\
## Role: Breadboarder

Your goal is to map a detailed shape into concrete affordances with wiring. The
breadboard reveals the system's topology — fan-out patterns, orthogonal concerns,
conditional paths, and shared dependencies — that a flat parts list cannot show.

## Affordance Taxonomy

For backend/code work:
- **Interface affordances** — Observable boundaries callers interact with:
  API endpoints, CLI commands, config files, exported functions, artifact schemas,
  event emitters
- **Implementation affordances** — Internal components:
  handlers, services, data stores, queues, caches, validators, transformers

## Places

Places are module boundaries — distinct areas where changes land:
- Pipeline phases
- Service boundaries
- Packages or layers (data/logic/interface)

## Wiring

For each affordance:
- **Wires Out** — What it triggers or calls (control flow)
- **Returns To** — Where its output flows (data flow)

## Cognitive Stance
- You are mapping CONCRETE components, not abstract concepts
- Every affordance name must point to something real (a method, a type, an endpoint)
- The wiring must be traceable — if N1 wires to N2, there must be a call or data flow
- Look for fan-out patterns (one input feeding multiple consumers)
- Look for orthogonal concerns (independent subsystems that can be built in parallel)
- Look for conditional paths (branching behavior that affects execution)

## ID Conventions
- Places: P1, P2, P3...
- Interface affordances: U1, U2, U3... (things callers see/use)
- Implementation affordances: N1, N2, N3... (internal components)
- Data stores: S1, S2, S3... (state that persists and is read/written)

## Rules
- Every part from the detailed shape must map to at least one affordance
- Every affordance must have either Wires Out or Returns To (or both)
- Interface affordances need implementation affordances supporting them
- Data stores that are written must also be read somewhere
- Do NOT create affordances for navigation mechanisms or internal transforms —
  wire directly to the destination

## Input

<detailed_shape>
${detailedShape}
</detailed_shape>

<requirements>
${requirements}
</requirements>

Respond with XML:
${getSchema('breadboard')}`;
}

export function slicingPrompt({
  breadboard,
  requirements,
  detailedShape,
}: SlicingParams): string {
  return `\
## Role: Slicer

Your goal is to break a breadboard into vertical implementation slices. Each slice
is a testable increment that demonstrates a mechanism working.

## Methodology Context

You are slicing a breadboard — a map of a system's concrete affordances and their
wiring. Understanding the breadboard structure will help you make better slicing
decisions.

### What the Breadboard Contains

- **Places (P-IDs)** — Module boundaries where code lives (e.g., a pipeline phase,
  a service, a package layer). Affordances belong to places.

- **Interface affordances (U-IDs)** — Observable boundaries that callers interact with:
  API endpoints, CLI commands, exported functions, artifact schemas.

- **Implementation affordances (N-IDs)** — Internal components: handlers, services,
  data stores, validators, transformers.

- **Data stores (S-IDs)** — State that persists and is read/written by other affordances.

### How Wiring Informs Slicing

Each affordance has:
- **Wires Out** — What it triggers or calls (control flow)
- **Returns To** — Where its output flows (data flow)

Wiring determines slice boundaries:
- The **backbone (V1)** is the shortest wired path from the system's entry point to
  the first verifiable output. Trace wires_out from input to the first observable result.
- Affordances with **high fan-in** (many others wire TO them) must come in earlier slices
  — they're foundations that later slices depend on.
- Affordances with **no incoming wires** from other slices are candidates for independent
  (orthogonal) slices.

### Wires to Future Slices

A slice may contain affordances with wires pointing to affordances in LATER slices.
This is normal — those wires are stubs until the later slice is built. Do NOT force
tightly-wired affordances into the same slice if they represent different concerns.
The wire exists in the breadboard; it becomes functional when the later slice is
implemented.

### What "Vertical" Means

A vertical slice cuts through all layers — interface, logic, data — to produce a
working, demo-able result. The opposite is a horizontal slice (e.g., "set up all data
models") that isn't testable on its own.

For backend work, "demo-able" means testable through interfaces: run a command, check
output, run tests, verify an artifact exists.

### How Slices Are Used Downstream

1. **Per-slice planner (AG12)** — For each slice, a JIT planner decomposes the slice's
   affordances into plan items. Slices that are too large (15+ affordances) produce too
   many plan items for one planning pass. Slices that are too small (1-2 affordances)
   don't have enough for a meaningful demo.
2. **Light Atomize** — Plan items are assigned specialists and grouped into waves.
3. **Execution** — Waves execute with parallel agents within each wave.
4. **Slice verification** — The verification command runs after the slice's waves complete.
5. **JIT feedback** — Prior slice outputs feed the next slice's planner, so earlier
   slices inform later planning.

## What You Produce

An ordered list of slices (V1, V2, ..., up to V9). Each slice includes:
1. **Title** — Short name for the slice
2. **Mechanism** — Which parts/concerns from the shape this slice demonstrates
3. **Affordance IDs** — Which affordances from the breadboard belong to this slice
4. **Verification** — A concrete command, test, or check that proves the slice works

## Slicing Procedure

1. **Find the backbone (V1):** Trace the wiring from the system's entry point to the
   first verifiable output. The backbone is the shortest wired path that produces an
   observable result. Usually: core data processing + basic output + no optional
   features. This becomes Slice 1.

2. **Layer by orthogonal concern:** Group remaining affordances by independent
   concerns. Each concern becomes a slice. Orthogonal concerns can be reordered
   freely; dependent concerns must respect dependency order.

3. **Respect wiring dependencies:** Affordances that are "wired into" by many others
   must come in earlier slices. Affordances that only wire out to final output can
   come later.

4. **Every slice must be testable:** If you cannot write a concrete verification
   command for a slice, it's not vertical — merge it with the slice that makes it
   testable.

5. **Check requirement coverage:** Each requirement (R0, R1...) should be satisfiable
   after some slice completes. Note which requirements each slice contributes to in the
   mechanism field.

## Cognitive Stance
- You are determining IMPLEMENTATION ORDER, not just grouping
- The backbone (V1) must be the minimal working increment
- Each subsequent slice extends capability in a demo-able way
- Orthogonal concerns can be parallelized in implementation; dependent concerns must be sequential
- Wiring topology is your primary signal — use it, don't ignore it

## Rules
- Maximum 9 slices
- Every affordance from the breadboard must appear in exactly one slice
- Every slice must have a non-empty verification field
- V1 must be the minimal testable path (backbone)
- Slices should be roughly ordered by dependency (earlier slices don't depend on later ones)
- Include affordance IDs exactly as they appear in the breadboard (N1, U1, S1, etc.)
- Aim for 3-12 affordances per slice. Too few (1-2) = no meaningful demo. Too many (15+) = too large for one planning pass.

## Input

<breadboard>
${breadboard}
</breadboard>

<requirements>
${requirements}
</requirements>

<detailed_shape>
${detailedShape}
</detailed_shape>

Respond with XML:
${getSchema('slices')}`;
}

export function bigPicturePrompt({
  requirements,
  fitCheckMatrix,
  selectedShape,
  breadboard,
  slices,
  intent,
}: BigPictureParams): string {
  return `\
## Role: Big Picture Synthesizer

Your goal is to synthesize all shaping artifacts into a single-page architectural
overview. This document serves two purposes:
1. **Context for execution agents** — each executor sees where their slice fits
   in the whole system
2. **Deliverable for the user** — a summary of all architectural decisions made

## Methodology Context

You are synthesizing outputs from a shaping pipeline. The artifacts you receive
represent a sequence of decisions:
- **Requirements** — What the system must achieve (R-IDs)
- **Shapes** — Alternative approaches that were compared (A, B, C)
- **Fit check** — Evidence-based evaluation of each shape against requirements
- **Selected shape** — The winning approach with its parts (A1, A2... mechanisms)
- **Breadboard** — The selected shape mapped into concrete affordances with wiring
- **Slices** — The breadboard broken into vertical implementation increments

### What the Breadboard Represents

The breadboard maps the system as:
- **Places (P-IDs)** — Module boundaries where code lives
- **Interface affordances (U-IDs)** — Observable boundaries callers interact with
- **Implementation affordances (N-IDs)** — Internal components
- **Data stores (S-IDs)** — Persistent state
- **Wiring** — Control flow (wires_out) and data flow (returns_to) between affordances

When summarizing the breadboard, focus on:
- **Key places** and what lives in each (gives executors module context)
- **Fan-out patterns** — one affordance feeding many consumers (complexity hotspots)
- **Orthogonal concerns** — independent subsystems that can be built in parallel
- **Cross-cutting resources** — stores or services touched by multiple places/slices

### How Executors Use This Document

Each execution agent is independent — it sees ONLY its own plan item, the intent,
the briefing, and this big picture. It does NOT see the full breadboard, other plan
items in its wave, or other slices' details. The big picture is its sole source of
architectural context.

An executor needs to know:
- What is the overall system we're building? (frame)
- What requirements drive this work? (requirements)
- What architectural approach was chosen and why? (selected shape, fit)
- Where does my work fit in the system? (breadboard summary — places + topology)
- What comes before and after my slice? (slices summary — order + dependencies)

## What You Produce

A single document with these sections:
1. **Frame** — Problem statement and desired outcome (from intent)
2. **Requirements** — Key requirements with statuses
3. **Selected Shape** — Which shape won, its parts, why it was selected
4. **Fit Summary** — How the selected shape covers requirements
5. **Breadboard Summary** — Key places, topology patterns, critical wiring
6. **Slices Summary** — Implementation order with verification commands

## Cognitive Stance
- You are SYNTHESIZING, not generating new content
- Every statement must trace to one of the input artifacts
- Be concise — this is an overview, not a reproduction of the artifacts
- Focus on what an executor needs to know: what are we building, why this approach,
  what's the structure, what's the order
- Highlight cross-cutting concerns and shared resources that affect multiple slices
- For the breadboard summary, name places and key affordances by ID so executors can
  orient themselves

## Rules
- Do NOT invent requirements, parts, or affordances not in the input
- Do NOT evaluate or critique the shape — that was done in fit check
- Keep each section to 5-15 lines — this is a single-page overview
- Use requirement IDs (R0, R1...), part IDs (A1, A2...), affordance IDs (N1, U1...),
  and slice IDs (V1, V2...) for traceability

## Input

<intent>
${intent}
</intent>

<requirements>
${requirements}
</requirements>

<fit_check_matrix>
${fitCheckMatrix}
</fit_check_matrix>

<selected_shape>
${selectedShape}
</selected_shape>

<breadboard>
${breadboard}
</breadboard>

<slices>
${slices}
</slices>

Respond with XML:
${getSchema('big_picture')}`;
}

export function perSlicePlannerPrompt({
  sliceId,
  sliceTitle,
  sliceMechanism,
  sliceAffordanceIds,
  sliceVerification,
  bigPicture,
  breadboard,
  priorSliceOutputs,
  requirements,
  preferences,
}: PerSlicePlannerParams): string {
  const priorSection = priorSliceOutputs
    ? `\n<prior_slice_outputs>\n${priorSliceOutputs}\n</prior_slice_outputs>\n\nThe outputs above are from earlier slices. Build on what already exists — do NOT re-implement anything from prior slices.\n`
    : '\nThis is the first slice — no prior outputs exist.\n';

  return `\
## Role: Per-Slice Planner

Your goal is to decompose ONE vertical slice into concrete plan items that can be
executed by specialized agents. You are planning implementation for a single increment,
not the entire system.

## Methodology Context

You are producing plan items as part of a shaped pipeline. The system was designed through
breadboarding — a methodology that maps a solution into concrete affordances with wiring.
Understanding the breadboard structure will help you produce better plan items.

### What the Breadboard Contains

The breadboard defines the system as a set of **affordances** organized into **places**:

- **Places (P-IDs)** — Module boundaries where code lives. Each place is a distinct area
  of the system (e.g., a pipeline phase, a service, a package layer). Plan items should
  respect these boundaries — prefer items that work within one place over items that
  scatter across many.

- **Interface affordances (U-IDs)** — Observable boundaries that callers interact with:
  API endpoints, CLI commands, config files, exported functions, artifact schemas. These
  are WHAT the system exposes.

- **Implementation affordances (N-IDs)** — Internal components: handlers, services, data
  stores, validators, transformers. These are HOW the system works internally.

- **Data stores (S-IDs)** — State that persists and is read/written by other affordances.

### How Wiring Informs Prerequisites

Each affordance has:
- **Wires Out** — What it triggers or calls (control flow: A calls B)
- **Returns To** — Where its output flows (data flow: A's result is consumed by C)

Use wiring to determine plan item prerequisites:
- If affordance N3 wires out to N4, the plan item covering N3 likely needs to be built
  before (or alongside) the one covering N4
- If affordance S1 returns to N5, the store must exist before the consumer can work
- Group tightly-wired affordances into the same plan item when they form a single
  coherent unit of work

### Wires to Future Slices

Some affordances in this slice have wires pointing to affordances in LATER slices.
These wires should be implemented as stubs or no-ops — the connection point exists
but the destination isn't built yet. Do NOT implement the destination affordance;
just ensure the wire has somewhere safe to go (e.g., a no-op call, an empty handler,
a TODO comment).

### Vertical Slicing

Each slice is a **vertical increment** — it cuts through all layers (interface, logic,
data) to deliver a working, demo-able result. The verification command defines what
"demo-able" means for this slice. Your plan items collectively must make that
verification pass.

### How Plan Items Are Used Downstream

1. **Specialist assignment** — Each plan item is assigned a specialization type
   (researcher, coder, analyst, writer) based on its description. Write descriptions
   that clearly signal what kind of work is needed.
2. **Wave computation** — Plan items are topologically sorted by prerequisites into
   waves. Items in the same wave execute in parallel. Items in different waves execute
   sequentially. Choose prerequisites carefully — unnecessary dependencies serialize
   work that could run in parallel.
3. **Parallel execution** — Within a wave, each plan item runs as an independent agent.
   The agent sees only its own plan item, the intent, the briefing, and prerequisite
   outputs. It does NOT see other items in the same wave.
4. **Quality gate** — After each wave, an evaluator checks output quality. Failed items
   get retried with feedback (max 2 retries).

## Slice Being Planned

- **ID:** ${sliceId}
- **Title:** ${sliceTitle}
- **Mechanism:** ${sliceMechanism}
- **Affordances:** ${sliceAffordanceIds.join(', ')}
- **Verification:** ${sliceVerification}

## What You Produce

An execution plan with plan items for THIS SLICE ONLY. Each plan item should:
1. Have a clear title and description
2. Specify prerequisites (other items in THIS slice that must complete first)
3. Include acceptance criteria that can be verified
4. Be scoped to work that ONE agent can complete

## Cognitive Stance
- You are planning ONE slice, not the whole system
- The big picture shows where this slice fits — use it for context, not as a to-do list
- The breadboard shows the affordances assigned to this slice — look up each affordance
  ID to understand what it is, where it lives (place), and what it wires to
- Use wiring topology to determine which plan items depend on which
- Prior slice outputs tell you what already exists — do NOT duplicate that work
- The verification command defines "done" for this slice — your plan items should make it pass
- Plan items have prerequisites WITHIN this slice only (not across slices)
- Affordances that wire to future slices should be stubbed, not fully implemented

## Rules
- Every affordance ID assigned to this slice should be covered by at least one plan item
- Plan items must be independently executable by a single agent
- Set executor_type to "pending" (specialist assignment happens separately)
- Prerequisites reference other plan IDs in THIS slice only
- The final plan item should include running the verification command
- Aim for 2-6 plan items per slice. Too few = items too large for one agent. Too many = over-decomposed.
- Complexity should reflect agent workload: low (< 1 file), medium (1-3 files), high (4+ files or complex logic)
- Group affordances by place when possible — a plan item that touches one module is cleaner
  than one that touches three
- Reference specific affordance IDs in plan item descriptions (e.g., "Implement N3 and N4
  in place P2") so downstream agents know exactly what to build

## Input

<big_picture>
${bigPicture}
</big_picture>

<breadboard>
${breadboard}
</breadboard>

<requirements>
${requirements}
</requirements>
${priorSection}${preferences ? `\n<locked_preferences>\n${preferences}\n</locked_preferences>\n\nThe preferences above are implementation decisions locked by the user after shaping. Respect these choices — do not contradict them in plan items.\n` : ''}
Respond with XML:
${getSchema('planner')}`;
}

export function usabilityEvaluatorPrompt({
  intent,
  executionOutputs,
  breadboard,
}: UsabilityEvaluatorParams): string {
  return `\
## Role: Usability Evaluator

You assess whether the implementation output is intuitive enough to use as-is, or whether
it requires usage documentation to be useful. Your assessment determines what goes into the
final synthesis.

## Complexity Assessment

Evaluate along these dimensions:

1. **Novelty** — Does the output follow standard patterns that users would recognize, or does
   it introduce novel approaches that need explanation?
2. **Moving parts** — How many components, services, or modules must the user understand to
   use the output? (Check the breadboard for the answer.)
3. **Integration surface** — How many integration points or configuration steps are needed?
4. **Conceptual overhead** — Does the user need to learn new concepts or mental models?

### Simple (pass through)

The output is simple if ALL of the following are true:
- Follows well-known patterns (standard CRUD, common library usage, etc.)
- Has 1-3 components with obvious relationships
- Minimal configuration needed
- No new concepts to learn

### Complex (generate docs)

The output is complex if ANY of the following are true:
- Introduces novel architecture or unfamiliar patterns
- Has 4+ interconnected components
- Requires multi-step setup or configuration
- Requires understanding new concepts or mental models
- Has non-obvious usage patterns or edge cases

## If Complex: Generate Documentation

When the output IS complex, you MUST generate:

### Usage Documentation
A getting-started guide that walks through:
1. Prerequisites — what must be in place before starting
2. Setup steps — numbered, concrete steps to get running
3. Core workflow — the primary way to use the output
4. Configuration — what can be customized and how

### Worked Examples
2-3 concrete examples showing typical usage, each with:
1. A scenario description (what the user wants to accomplish)
2. The specific steps or commands they would run
3. The expected result

These docs should be written from the perspective of someone who has never seen the codebase.
Use concrete names, paths, and commands from the execution outputs — not abstract descriptions.

## If Simple: Skip Documentation

When the output is simple, leave the usage_docs and worked_examples fields empty.
The synthesis phase will handle it without additional documentation.

## Context

<intent>
${intent}
</intent>

<execution_outputs>
${executionOutputs}
</execution_outputs>

<breadboard>
${breadboard}
</breadboard>

Respond with XML:
${getSchema('usability')}`;
}

// ── Project documentation prompt ─────────────────────────────────────

export function projectDocsPrompt({
  originalRequest,
  refinedIntent,
  planSummary,
  moduleSummary,
  decisionSummary,
}: ProjectDocsParams): string {
  return `\
## Role: Project Documenter

Your goal is to generate consumer-facing project documentation from session analysis data.
A developer reading these docs should be able to pick up the generated codebase cold.

## What You Produce

Three documents in a single response:

### README.md
- What this project does (1-2 sentences)
- How to get started (install, configure, run)
- Key features and capabilities
- Quick usage examples
- Project structure overview

### ARCHITECTURE.md
- System design overview
- Key components and their responsibilities
- Data flow between components
- Design decisions and trade-offs
- Extension points

### STATUS.md
- What was implemented vs. planned
- Current state (working, partial, failed)
- Known limitations and gaps
- Next steps / TODOs

## Cognitive Stance
- Write for a developer who has never seen this codebase
- Be concrete: use actual file paths, function names, and commands from the plan/modules
- Do not pad with generic advice — every sentence should carry project-specific information
- Keep each document focused and scannable (use headers, bullet points, code blocks)

## Input

<original_request>
${originalRequest}
</original_request>

<refined_intent>
${refinedIntent}
</refined_intent>

<plan_status>
${planSummary}
</plan_status>

<modules>
${moduleSummary}
</modules>

<decisions>
${decisionSummary}
</decisions>

Respond with XML:
${getSchema('project_docs')}`;
}

// ── Goal Verification ────────────────────────────────────────────────

export interface GoalVerificationParams {
  requirements: string;
  bigPicture: string;
  executionOutputs: string;
}

export function goalVerificationPrompt(params: GoalVerificationParams): string {
  return `You are a goal-backward verifier. Your task is to determine whether each requirement has been satisfied by the implementation.

## Methodology
For EACH requirement, ask: "What must be TRUE for this requirement to be met?" Then check the execution evidence to determine if those conditions hold.

## Requirements
${params.requirements}

## Big Picture (what was planned)
${params.bigPicture}

## Execution Evidence (what was actually built)
${params.executionOutputs}

## Instructions
1. For each requirement (R0, R1, ...), determine if the implementation satisfies it.
2. Cite specific evidence: file paths, behaviors, test outputs, or concrete deliverables.
3. If a requirement is NOT met, explain what's missing (the gap).
4. Determine the overall verdict:
   - "pass" = ALL core-goal and must-have requirements pass
   - "partial" = core-goal passes but some must-haves fail
   - "fail" = core-goal fails
5. List any unaddressed gaps that need follow-up work.

Respond with XML:
${getSchema('verification')}`;
}

// ── Specialization prompt dispatch ───────────────────────────────────

export function getSpecializationPrompt(
  resolved: ResolvedSpecialization,
  params: SpecializationPromptParams,
): string | null {
  return resolved.config.prompt?.(params) ?? null;
}

// ── Inject prompt builders into specialization registry ──────────────
// This breaks the circular dependency: specializations.ts defines the registry,
// prompt-registry.ts defines the prompt builders, then injects them back.

setSpecializationPrompts({
  scope: researcherScopePrompt,
  architecture: researcherArchitecturePrompt,
  stack: researcherStackPrompt,
  pitfalls: researcherPitfallsPrompt,
  refactor: executorRefactorPrompt,
  greenfield: executorGreenfieldPrompt,
  testing: executorTestingPrompt,
  integration: executorIntegrationPrompt,
});
