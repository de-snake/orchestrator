# V6 Plan: Usability Gate

**Status:** ✅ **COMPLETED** — 2026-02-09

**Slice:** V6 from [slices.md](./slices.md)
**Goal:** After all slices execute, assess output complexity. Simple outputs pass through to Synthesize as-is. Complex outputs generate a usage walkthrough, getting-started guide, and worked examples as part of synthesis.
**Demo:** "Run full pipeline → complex output gets usage walkthrough in synthesis"
**Depends on:** V5 (AR10 cumulative execution outputs, Synthesize phase)

---

## What Gets Built

One new activity (A9: Usability Gate) inserts between Execute and Synthesize. Synthesize is modified to receive the usability artifact.

```
Execute → AR10 (cumulative outputs)
                   │
AR10 + AR7 ──→ AG10 (usability-evaluator) ──→ EV3 (complexity assessment)
                                                   │
                                     ┌─────────────┴─────────────┐
                                     │                           │
                                 complex                      simple
                                     │                           │
                              AR9 (usability artifact      → Synthesize
                              with usage docs)                  (as-is)
                                     │
                                → Synthesize (modified:
                                  incorporates usage docs)
```

**Key structural change:** A new `usability` phase is added between `execute` and `synthesize` in the phase sequence. Synthesize is modified to load the usability artifact and incorporate usage documentation when the output is complex.

---

## Implementation Items

### 1. Add UsabilityOutput type and parser

**File:** `src/core/agent-formats.ts`

**1a. Interface** (add after `BigPictureOutput`)

```typescript
export interface UsabilityOutput {
  complexity: 'simple' | 'complex';
  assessment: string;           // Why simple or complex
  usageDocs?: string;           // Getting-started guide + usage walkthrough (only if complex)
  workedExamples?: string;      // Worked examples (only if complex)
}
```

**1b. Parser** (add after `parseBigPicture`)

```typescript
function parseUsability(node: XmlNode): UsabilityOutput {
  const complexity = (getText(findChild(node, 'complexity')!) || 'simple') as 'simple' | 'complex';
  const assessment = getText(findChild(node, 'assessment')!) || '';
  const usageDocs = getText(findChild(node, 'usage_docs')!) || undefined;
  const workedExamples = getText(findChild(node, 'worked_examples')!) || undefined;
  return { complexity, assessment, usageDocs, workedExamples };
}
```

**1c. Context formatter** (add after `bigPictureToContext`)

```typescript
function usabilityToContext(output: UsabilityOutput): string {
  const lines = [
    `Complexity: ${output.complexity}`,
    `Assessment: ${output.assessment}`,
  ];
  if (output.usageDocs) {
    lines.push(`\n## Usage Documentation\n\n${output.usageDocs}`);
  }
  if (output.workedExamples) {
    lines.push(`\n## Worked Examples\n\n${output.workedExamples}`);
  }
  return lines.join('\n');
}
```

**1d. Format registry entry** (add after `big_picture` entry in `AGENT_FORMATS`)

```typescript
usability: {
  rootElement: 'usability',
  description: 'Usability assessment with optional usage documentation',
  parse: parseUsability,
  toContext: (o) => usabilityToContext(o as UsabilityOutput),
  schema: `<usability>
  <complexity>simple|complex</complexity>
  <assessment>Why the output is simple or complex — what factors were considered</assessment>
  <usage_docs>Getting-started guide and usage walkthrough (ONLY if complex, omit if simple)</usage_docs>
  <worked_examples>2-3 concrete worked examples showing typical usage (ONLY if complex, omit if simple)</worked_examples>
</usability>`,
},
```

---

### 2. Add usability-evaluator specialization

**File:** `src/constants/specializations.ts`

Add one entry under the shaping specializations section (after `per-slice-planner`):

```typescript
// ── Shaping specializations (V6) ──
'usability-evaluator': {
  description: 'Assesses output complexity and generates usage documentation for complex outputs. Evaluates whether output is intuitive or needs walkthrough.',
  agentName: 'analyst', formatName: 'usability',
  maxTurns: 15, skipPermissions: true,
  aliases: ['usability', 'usability-gate'],
},
```

Update the file header comment from `25 canonical specializations` to `26 canonical specializations` and the analyst count from `14` to `15`:

```
 * 26 canonical specializations across 4 agent types:
 * - researcher (4): scope, architecture, stack, pitfalls
 * - coder (4): refactor, greenfield, testing, integration
 * - analyst (15): clarification, plan-generator, plan-evaluator, quality-gate, requirements-distiller, shape-generator, distinctness-evaluator, fit-checker, shape-selector, shape-detailer, breadboarder, slicer, big-picture-synthesizer, per-slice-planner, usability-evaluator
 * - writer (3): distiller, briefing, synthesis
```

---

### 3. Add usability evaluator prompt

**File:** `src/core/prompt-registry.ts`

**3a. Interface** (add after `PerSlicePlannerParams`)

```typescript
export interface UsabilityEvaluatorParams {
  intent: string;               // AR0 — what the user wanted
  executionOutputs: string;     // AR10 — cumulative outputs from all slices
  breadboard: string;           // AR7 — architecture (number of moving parts)
}
```

**3b. Prompt function** (add after `perSlicePlannerPrompt`)

```typescript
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
```

---

### 4. Add usability phase to pipeline

**File:** `src/types/state.ts`

Update the Phase type:

```typescript
// Before:
export type Phase = 'init' | 'question' | 'context' | 'deepQuestion' | 'deepContext'
  | 'shape' | 'execute' | 'synthesize' | 'verify' | 'complete';

// After:
export type Phase = 'init' | 'question' | 'context' | 'deepQuestion' | 'deepContext'
  | 'shape' | 'execute' | 'usability' | 'synthesize' | 'verify' | 'complete';
```

---

### 5. Add usability phase to cli.ts

**File:** `src/cli.ts`

**5a. Update phaseOrder** (line 180)

```typescript
// Before:
const phaseOrder = ['init', 'question', 'context', 'deepQuestion', 'deepContext', 'shape', 'execute', 'synthesize', 'verify', 'complete'];

// After:
const phaseOrder = ['init', 'question', 'context', 'deepQuestion', 'deepContext', 'shape', 'execute', 'usability', 'synthesize', 'verify', 'complete'];
```

**5b. Add usability case block** (insert before the `case 'synthesize':` block)

```typescript
case 'usability': {
  console.log('=== Usability Gate ===\n');
  await stateManager.startPhase('usability');
  await createCheckpoint(sessionId, 'usability', 'started');

  // Load inputs
  const intent = await getEffectiveIntent(sessionId);

  // Load AR10 (execution outputs) — collect from all completed plans
  const execEnvelope = await loadStructuredArtifact<ExecutionResult>(sessionId, 'execution-result');
  const execResult = execEnvelope.data;

  const outputParts: string[] = [];
  for (const wave of execResult.waves) {
    for (const plan of wave.planResults) {
      if (plan.status !== 'completed') continue;
      try {
        const content = await loadArtifactAsContext(sessionId, plan.artifactName);
        outputParts.push(`<exec id="${plan.planId}" title="${plan.title}">\n${content}\n</exec>`);
      } catch {
        logger.warn(`Could not load artifact ${plan.artifactName}, skipping`);
      }
    }
  }
  const executionOutputs = outputParts.join('\n\n');

  // Load AR7 (breadboard)
  const breadboardEnvelope = await loadStructuredArtifact<BreadboardOutput>(sessionId, 'breadboard');
  const breadboardContext = parsedToContext('breadboard', breadboardEnvelope.data);

  // Run usability evaluator (AG10 → EV3)
  console.log('Evaluating output complexity...');
  const { result: usabilityResult } = await runSpecializedAgent(
    'usability-evaluator',
    usabilityEvaluatorPrompt({
      intent,
      executionOutputs,
      breadboard: breadboardContext,
    }),
    { sessionId, intentForDomainExtraction: intent },
  );
  const usability = parseOutput<UsabilityOutput>('usability', usabilityResult.xml);

  // Save AR9
  await saveStructuredArtifact(sessionId, 'analysis', 'usability', 'usability', usability);

  console.log(`  Complexity: ${usability.complexity}`);
  console.log(`  Assessment: ${usability.assessment.slice(0, 200)}${usability.assessment.length > 200 ? '...' : ''}`);
  if (usability.complexity === 'complex') {
    console.log('  Usage documentation generated');
  } else {
    console.log('  Simple output — no additional docs needed');
  }

  await stateManager.completePhase('usability');
  await createCheckpoint(sessionId, 'usability', 'ended');
  break;
}
```

**5c. Add import** for `usabilityEvaluatorPrompt`

In the existing prompt-registry import block, add:

```typescript
import {
  // ... existing imports ...
  usabilityEvaluatorPrompt,
} from './core/prompt-registry.js';
```

In the existing agent-formats import block, add:

```typescript
import {
  // ... existing imports ...
  type UsabilityOutput,
} from './core/agent-formats.js';
```

---

### 6. Modify Synthesize to incorporate usability docs

**File:** `src/cli.ts`

In the existing `case 'synthesize':` block, after loading `execResult` and before calling `synthesisPrompt`, load the usability artifact and pass it:

```typescript
// Load usability artifact (AR9)
const usabilityEnvelope = await loadStructuredArtifact<UsabilityOutput>(sessionId, 'usability');
const usabilityData = usabilityEnvelope.data;
```

Update the `synthesisPrompt` call to pass usability data:

```typescript
const synthesisResult = await runWrite(
  synthesisPrompt({
    intent,
    executionOutputs,
    deliverables,
    outputDir,
    usabilityDocs: usabilityData.complexity === 'complex'
      ? { assessment: usabilityData.assessment, docs: usabilityData.usageDocs, examples: usabilityData.workedExamples }
      : undefined,
  }),
  sessionId,
  'writer',
  'synthesis'
);
```

**File:** `src/core/prompt-registry.ts`

**6a. Update SynthesisParams**

```typescript
// Before:
export interface SynthesisParams {
  intent: string;
  executionOutputs: string;
  deliverables?: Deliverable[];
  outputDir?: string;
}

// After:
export interface SynthesisParams {
  intent: string;
  executionOutputs: string;
  deliverables?: Deliverable[];
  outputDir?: string;
  usabilityDocs?: {
    assessment: string;
    docs?: string;
    examples?: string;
  };
}
```

**6b. Update synthesisPrompt function**

Modify `synthesisPrompt` to pass usability docs to the underlying functions:

```typescript
export function synthesisPrompt({ intent, executionOutputs, deliverables, outputDir, usabilityDocs }: SynthesisParams): string {
  if (deliverables && deliverables.length > 0 && outputDir) {
    return synthesisPromptWithDeliverables({ intent, executionOutputs, deliverables, outputDir, usabilityDocs });
  }
  return synthesisPromptLegacy({ intent, executionOutputs, usabilityDocs });
}
```

**6c. Update synthesisPromptLegacy**

Add the usability section before the XML schema:

```typescript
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
```

**6d. Update synthesisPromptWithDeliverables**

Add the same usability parameter and section:

```typescript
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
Also respond with a summary of changes in XML:
${getSchema('writer')}`;
}
```

---

### 7. Update state.ts phase order arrays

**File:** `src/core/state.ts`

Update both `phaseOrder` arrays in `canProceedToPhase()` (line 113) and `getNextPhase()` (line 125):

```typescript
// Before:
const phaseOrder: Phase[] = ['init', 'question', 'context', 'deepQuestion', 'deepContext', 'shape', 'execute', 'synthesize', 'verify', 'complete'];

// After:
const phaseOrder: Phase[] = ['init', 'question', 'context', 'deepQuestion', 'deepContext', 'shape', 'execute', 'usability', 'synthesize', 'verify', 'complete'];
```

---

### 8. Update test expectations

**File:** `src/constants/specializations.test.ts`

- Registry count: 25 → 26 (line 148)
- Analyst count: 14 → 15 (line 191)
- Analyst list: add `'usability-evaluator'` to the expected array (line 192)

**File:** `src/core/state.test.ts`

- `getNextPhase('execute')` should return `'usability'` (not `'synthesize'`)
- Add: `getNextPhase('usability')` should return `'synthesize'`

---

## Verification

```bash
# 1. Build the project
bun run build

# 2. Run full test suite — must exit 0
bun test

# 3. Run full pipeline
orchestrator "Build a CLI tool for managing dotfiles across machines"

# 4. Verify usability artifact exists
cat sessions/{id}/artifacts/usability.txt
# Expected: UsabilityOutput with complexity assessment

# 5. Verify complexity determination
# If complex: usability.txt contains usage_docs and worked_examples
# If simple: usability.txt has complexity=simple, no docs

# 6. Verify synthesize phase receives usability docs
# If complex: synthesis-result should contain "Getting Started" section
# If simple: synthesis-result should be unchanged from pre-V6 behavior

# 7. Verify phase ordering
# Expected: execute → usability → synthesize (check session state)
```

---

## Files Changed Summary

| File | Change |
|------|--------|
| `src/core/agent-formats.ts` | Add `UsabilityOutput` interface, `parseUsability()` parser, `usabilityToContext()` formatter, `usability` format registry entry |
| `src/constants/specializations.ts` | Add 1 specialization: `usability-evaluator` (analyst, usability format). Update header comment counts |
| `src/core/prompt-registry.ts` | Add `UsabilityEvaluatorParams` interface, `usabilityEvaluatorPrompt()` function. Update `SynthesisParams` to include `usabilityDocs`. Update `synthesisPromptLegacy` and `synthesisPromptWithDeliverables` to incorporate usability docs when complex |
| `src/types/state.ts` | Add `'usability'` to Phase union |
| `src/core/state.ts` | Add `'usability'` to both `phaseOrder` arrays |
| `src/cli.ts` | Add `'usability'` to phaseOrder, add `case 'usability':` block, modify `case 'synthesize':` to load usability artifact, add imports |
| `src/constants/specializations.test.ts` | Update registry count (25→26), analyst count (14→15), add `'usability-evaluator'` to expected analyst list |
| `src/core/state.test.ts` | Update `getNextPhase` expectations: `execute→usability`, add `usability→synthesize` |

---

## Key Design Decisions

1. **Usability is a separate phase, not inlined into Synthesize.** The breadboard (slices.md) shows AG10 → EV3 → AR9 → Synthesize as a distinct flow. Making it a separate phase means: (a) the usability artifact is saved independently for debugging, (b) resume works at the phase boundary, (c) Synthesize doesn't need to do two unrelated things (assess complexity AND write docs).

2. **The usability evaluator uses the analyst agent.** It produces a structured assessment (complexity + optional docs), fitting the analyst pattern. Using `formatName: 'usability'` with a new format rather than reusing `analyst` format — the AnalysisOutput schema (scores, criteria, strengths/weaknesses) doesn't fit the complexity-assessment-plus-docs shape.

3. **Usage docs are generated by the evaluator, not by a separate writer.** The breadboard shows AG10 doing both assessment AND doc generation in one step (EV3 is the assessment, AR9 is the artifact). Having the evaluator produce docs in-line is simpler than splitting into evaluate-then-generate — one agent call instead of two.

4. **Synthesize loads usability docs from the artifact, not from a flag.** The usability phase saves AR9 as a structured artifact. Synthesize loads it and checks `complexity`. This decouples the two phases — Synthesize doesn't need to know how the assessment was made, just whether it was simple or complex.

5. **synthesisPrompt receives usability docs as an optional parameter.** Both `synthesisPromptLegacy` and `synthesisPromptWithDeliverables` accept the optional `usabilityDocs` parameter. When present and complexity is complex, the prompt includes a section instructing the writer to incorporate the usage documentation. When absent or simple, the prompt is unchanged from pre-V6.

6. **No model override for usability-evaluator.** Unlike shape-detailer or breadboarder (which use opus for topology reasoning), the usability evaluator does straightforward assessment against a rubric. The default model (sonnet) is sufficient.

7. **The complexity decision is binary (simple/complex), not a score.** The breadboard shows EV3 as a binary branch: complex → generate docs, simple → pass through. A numeric score would require an arbitrary threshold. Binary makes the decision explicit and the downstream logic trivial.

8. **Execution outputs are re-collected in the usability phase.** The usability phase collects execution outputs from `exec-{planId}` artifacts the same way Synthesize does (iterating wave planResults). This is intentional — the usability phase needs the full output text to assess complexity, not just the summary in ExecutionResult.

9. **Big picture (AR11) is not passed to the usability evaluator.** The breadboard shows `AR10 → AG10` and `AR7 → AG10` but not `AR11 → AG10`. The breadboard is the right input for assessing structural complexity (number of places, affordances, wiring density). The big picture is a narrative summary that doesn't add to complexity assessment.
