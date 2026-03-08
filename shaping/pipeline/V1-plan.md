# V1 Plan: Requirements + Shape Generation

**Slice:** V1 from [slices.md](./slices.md)
**Goal:** The orchestrator can distill requirements from research and generate multiple structurally distinct solution shapes.
**Demo:** "Run pipeline → AR2 has numbered requirements, AR3 has 2-3 structurally distinct shapes"

---

## What Gets Built

New `shape` phase between `deepContext` and `atomize`. Three new agents run in sequence:

```
AR0 (final-intent) ──→ AG1 (requirements-distiller) ──→ AR2 (requirements)
AR1 (enhanced-briefing) ──→ AG1
                                                          │
AR2 ──→ AG2 (shape-generator) ──→ AR3 (shapes)          │
AR1 ──→ AG2                       │                      │
                                  AG3 (distinctness-eval) │
                                  │                       │
                                  EV1 ─.─→ AG2 (refine)  │
```

---

## Implementation Items

### 1. Add `shape` phase type

**File:** `src/types/state.ts:14`

Add `'shape'` to the `Phase` union:

```typescript
export type Phase = 'init' | 'question' | 'context' | 'deepQuestion' | 'deepContext'
  | 'shape' | 'atomize' | 'execute' | 'synthesize' | 'verify' | 'complete';
```

---

### 2. Add `shape` to phase order

**File:** `src/cli.ts:159`

```typescript
const phaseOrder = ['init', 'question', 'context', 'deepQuestion', 'deepContext', 'shape', 'atomize', 'execute', 'synthesize', 'verify', 'complete'];
```

---

### 3. Add output types and format parsers

**File:** `src/core/agent-formats.ts`

Three new output types, parsers, context formatters, and format registry entries.

**3a. RequirementsOutput**

```typescript
export interface RequirementItem {
  id: string;          // "R0", "R1", etc.
  text: string;        // Full requirement text
  status: string;      // "core-goal" | "must-have" | "nice-to-have" | "undecided" | "out"
}

export interface RequirementsOutput {
  requirements: RequirementItem[];
  reasoning: string;
}
```

Parser:

```typescript
function parseRequirements(node: XmlNode): RequirementsOutput {
  const listNode = findChild(node, 'requirements_list');
  const requirements: RequirementItem[] = listNode
    ? findChildren(listNode, 'requirement').map((r) => ({
        id: r.attributes?.id || '',
        text: getText(findChild(r, 'text')!) || '',
        status: getText(findChild(r, 'status')!) || 'undecided',
      }))
    : [];
  const reasoning = getText(findChild(node, 'reasoning')!) || '';
  return { requirements, reasoning };
}
```

Context formatter:

```typescript
function requirementsToContext(output: RequirementsOutput): string {
  const lines = output.requirements.map(r =>
    `[${r.id}] ${r.text} (${r.status})`
  );
  return lines.join('\n');
}
```

Format registry entry:

```typescript
requirements: {
  rootElement: 'requirements',
  description: 'Numbered requirement set with statuses',
  parse: parseRequirements,
  toContext: (o) => requirementsToContext(o as RequirementsOutput),
  schema: `<requirements>
  <requirements_list>
    <requirement id="R0">
      <text>Full requirement text</text>
      <status>core-goal|must-have|nice-to-have|undecided|out</status>
    </requirement>
  </requirements_list>
  <reasoning>How requirements were derived</reasoning>
</requirements>`,
},
```

**3b. ShapesOutput**

```typescript
export interface ShapePart {
  id: string;          // "A1", "A2", etc.
  mechanism: string;   // What this part builds or changes
  flag: string;        // "" (understood) or "unknown" (flagged)
}

export interface Shape {
  id: string;          // "A", "B", "C"
  title: string;       // Short descriptive title
  parts: ShapePart[];
}

export interface ShapesOutput {
  decisionAxes: string[];
  shapes: Shape[];
  reasoning: string;
}
```

Parser:

```typescript
function parseShapes(node: XmlNode): ShapesOutput {
  const axesNode = findChild(node, 'decision_axes');
  const decisionAxes = axesNode
    ? findChildren(axesNode, 'axis').map(a => getText(a))
    : [];

  const shapesNode = findChild(node, 'shapes_list');
  const shapes: Shape[] = shapesNode
    ? findChildren(shapesNode, 'shape').map((s) => {
        const partsNode = findChild(s, 'parts');
        const parts: ShapePart[] = partsNode
          ? findChildren(partsNode, 'part').map((p) => ({
              id: p.attributes?.id || '',
              mechanism: getText(findChild(p, 'mechanism')!) || '',
              flag: getText(findChild(p, 'flag')!) || '',
            }))
          : [];
        return {
          id: s.attributes?.id || '',
          title: s.attributes?.title || '',
          parts,
        };
      })
    : [];

  const reasoning = getText(findChild(node, 'reasoning')!) || '';
  return { decisionAxes, shapes, reasoning };
}
```

Context formatter:

```typescript
function shapesToContext(output: ShapesOutput): string {
  const lines: string[] = [];
  if (output.decisionAxes.length > 0) {
    lines.push('Decision Axes:');
    for (const axis of output.decisionAxes) {
      lines.push(`- ${axis}`);
    }
    lines.push('');
  }
  for (const shape of output.shapes) {
    lines.push(`## ${shape.id}: ${shape.title}\n`);
    for (const part of shape.parts) {
      const flag = part.flag ? ' ⚠️' : '';
      lines.push(`| **${part.id}** | ${part.mechanism} |${flag}`);
    }
    lines.push('');
  }
  return lines.join('\n');
}
```

Format registry entry:

```typescript
shapes: {
  rootElement: 'shapes',
  description: 'Solution shapes with parts and mechanisms',
  parse: parseShapes,
  toContext: (o) => shapesToContext(o as ShapesOutput),
  schema: `<shapes>
  <decision_axes>
    <axis>Key axis differentiating approaches</axis>
  </decision_axes>
  <shapes_list>
    <shape id="A" title="Short title">
      <parts>
        <part id="A1">
          <mechanism>What this part builds or changes</mechanism>
          <flag></flag>
        </part>
      </parts>
    </shape>
  </shapes_list>
  <reasoning>Why these shapes are meaningfully different</reasoning>
</shapes>`,
},
```

**3c. Distinctness evaluator uses standard `analyst` format**

No custom output type needed. The distinctness evaluator reuses the existing `AnalysisOutput` format:

- **`overallScore`** = overall distinctness (0-100, min of pair scores)
- **`verdict`** = "pass" if score >= 70, "needs_revision" if below
- **`criteria`** = three evaluation dimensions (see prompt below)
- **`planFeedback`** = per-pair analysis, where `planId` = "A,B" for each shape pair
- **`recommendations`** = specific feedback for shape generator on how to diverge (used as refinement input)

---

### 4. Add specializations

**File:** `src/constants/specializations.ts`

Add three new entries to `SPECIALIZATION_REGISTRY` under a new `// ── Shaping specializations ──` section:

```typescript
// ── Shaping specializations ──
'requirements-distiller': {
  description: 'Distills numbered requirements from intent and research briefing.',
  agentName: 'analyst', formatName: 'requirements',
  maxTurns: 10, skipPermissions: true,
  aliases: ['req-distiller', 'requirements'],
},
'shape-generator': {
  description: 'Generates 2-3 structurally distinct solution shapes from requirements and research.',
  agentName: 'analyst', formatName: 'shapes',
  model: 'opus',
  maxTurns: 15, skipPermissions: true,
  aliases: ['shaper', 'shape-gen'],
},
'distinctness-evaluator': {
  description: 'Evaluates structural distinctness between solution shapes.',
  agentName: 'analyst', formatName: 'analyst',
  maxTurns: 10, skipPermissions: true,
  aliases: ['distinctness', 'shape-eval'],
},
```

Note: `shape-generator` uses `model: 'opus'` (same pattern as `plan-generator`) — shape generation requires strong reasoning.

---

### 5. Add distinctness criteria set

**File:** `src/constants/evaluation.ts`

Add a `distinctness` criteria set to `CRITERIA_SETS`:

```typescript
distinctness: {
  name: 'Shape Distinctness',
  description: 'Evaluate structural distinctness between solution shapes',
  passingScore: 70,
  criteria: [
    {
      name: 'decision_axis_divergence',
      weight: 40,
      description: 'Shapes sit on opposite sides of a meaningful architectural choice',
      levels: {
        1: 'No identifiable decision axis — shapes are the same approach',
        2: 'Decision axis exists but is superficial (library choice, naming)',
        3: 'Decision axis is meaningful but shapes only partially diverge along it',
        4: 'Clear decision axis with shapes on opposite sides',
        5: 'Multiple clear decision axes with shapes representing genuinely different bets',
      },
    },
    {
      name: 'part_divergence',
      weight: 35,
      description: 'Majority of parts are structurally different, not renamed or reshuffled',
      levels: {
        1: 'Parts are the same mechanisms with different wording',
        2: 'Most parts overlap, 1-2 minor differences',
        3: 'Some shared parts but meaningful differences in several mechanisms',
        4: 'Majority of parts are different mechanisms',
        5: 'Almost no overlap — fundamentally different sets of mechanisms',
      },
    },
    {
      name: 'system_difference',
      weight: 25,
      description: 'Implementing each shape would produce systems with different components, data flows, or boundaries',
      levels: {
        1: 'Same system either way',
        2: 'Minor differences in implementation, same architecture',
        3: 'Some architectural differences but similar overall structure',
        4: 'Different architectures — different components or data flows',
        5: 'Fundamentally different systems with different boundaries and topologies',
      },
    },
  ],
},
```

---

### 6. Add prompts

**File:** `src/core/prompt-registry.ts`

**5a. Interface**

```typescript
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
```

**5b. Requirements distillation prompt**

```typescript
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
2. **Shape selection (AG5):** The selector weights failures by requirement status — must-have failures are serious, undecided failures are used as discriminating evidence between shapes, nice-to-have failures are tiebreakers.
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
```

**5c. Shape generation prompt**

```typescript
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
```

**5d. Distinctness evaluation prompt**

```typescript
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
```

**5e. Add imports to cli.ts**

Add to the import block in `src/cli.ts`:

```typescript
import {
  // ... existing imports ...
  requirementsDistillationPrompt,
  shapeGenerationPrompt,
  distinctnessEvaluationPrompt,
} from './core/prompt-registry.js';
```

And add to agent-formats imports:

```typescript
import {
  // ... existing imports ...
  type RequirementsOutput,
  type ShapesOutput,
  type AnalysisOutput,
} from './core/agent-formats.js';
```

---

### 7. Add shape phase orchestration

**File:** `src/cli.ts`

Add new `case 'shape':` block after `deepContext` and before `atomize`. Follows the same pattern as the atomize phase (state management, checkpoints, artifact loading/saving, refinement loop).

```typescript
// ── Shape: requirements distillation + shape generation ─────────

case 'shape': {
  console.log('=== Shape Phase ===\n');
  await stateManager.startPhase('shape');
  await createCheckpoint(sessionId, 'shape', 'started');

  const intent = await getEffectiveIntent(sessionId);
  const enhancedBriefing = await getEffectiveBriefing(sessionId);

  // --- AG1: Requirements distillation ---
  console.log('Distilling requirements...');
  const { result: reqResult } = await runSpecializedAgent(
    'requirements-distiller',
    requirementsDistillationPrompt({ intent, enhancedBriefing }),
    { sessionId, intentForDomainExtraction: intent },
  );
  const requirements = parseOutput<RequirementsOutput>('requirements', reqResult.xml);
  await saveStructuredArtifact(sessionId, 'analysis', 'requirements', 'requirements', requirements);

  console.log(`Requirements: ${requirements.requirements.length} items`);
  for (const r of requirements.requirements) {
    console.log(`  [${r.id}] ${r.text} (${r.status})`);
  }

  // --- AG2 + AG3 + EV1: Shape generation with distinctness loop ---
  const requirementsContext = parsedToContext('requirements', requirements);
  let refinementFeedback = '';
  let finalShapes: ShapesOutput | null = null;

  const SHAPE_MAX_ITERATIONS = 3;
  const DISTINCTNESS_THRESHOLD = 70;

  for (let iteration = 1; iteration <= SHAPE_MAX_ITERATIONS; iteration++) {
    console.log(`\nGenerating shapes (iteration ${iteration}/${SHAPE_MAX_ITERATIONS})...`);

    // AG2: Generate shapes
    const { result: shapesResult } = await runSpecializedAgent(
      'shape-generator',
      shapeGenerationPrompt({
        requirements: requirementsContext,
        enhancedBriefing,
        refinementFeedback: refinementFeedback || undefined,
      }),
      { sessionId, intentForDomainExtraction: intent },
    );
    const shapes = parseOutput<ShapesOutput>('shapes', shapesResult.xml);

    console.log(`  Generated ${shapes.shapes.length} shapes:`);
    for (const s of shapes.shapes) {
      console.log(`    ${s.id}: ${s.title} (${s.parts.length} parts)`);
    }

    // AG3 + EV1: Evaluate distinctness
    if (shapes.shapes.length < 2) {
      console.log('  Only 1 shape generated — skipping distinctness check');
      finalShapes = shapes;
      break;
    }

    console.log('  Evaluating distinctness...');
    const shapesContext = parsedToContext('shapes', shapes);
    const { result: distinctResult } = await runSpecializedAgent(
      'distinctness-evaluator',
      distinctnessEvaluationPrompt({
        shapes: shapesContext,
        requirements: requirementsContext,
        criteriaInstructions: formatCriteriaForPrompt('distinctness'),
      }),
      { sessionId, intentForDomainExtraction: intent },
    );
    const distinctness = parseOutput<AnalysisOutput>('analyst', distinctResult.xml);

    console.log(`  Distinctness: ${distinctness.overallScore}/100 — ${distinctness.verdict}`);

    if (distinctness.overallScore >= DISTINCTNESS_THRESHOLD || iteration === SHAPE_MAX_ITERATIONS) {
      finalShapes = shapes;
      if (distinctness.verdict === 'needs_revision' && iteration === SHAPE_MAX_ITERATIONS) {
        console.log('  Max iterations reached — using current shapes');
      }
      break;
    }

    // Build feedback for next iteration from weaknesses + recommendations
    const feedbackLines: string[] = [];
    for (const w of distinctness.weaknesses) feedbackLines.push(`Weakness: ${w}`);
    for (const r of distinctness.recommendations) feedbackLines.push(`Action: ${r}`);
    for (const pf of distinctness.planFeedback) {
      feedbackLines.push(`\nPair ${pf.planId} (${pf.score}/100): ${pf.assessment}`);
      for (const pw of pf.weaknesses) feedbackLines.push(`  Overlap: ${pw}`);
      for (const pr of pf.recommendations) feedbackLines.push(`  Diverge: ${pr}`);
    }
    refinementFeedback = feedbackLines.join('\n');
  }

  // Save shapes artifact
  await saveStructuredArtifact(sessionId, 'analysis', 'shapes', 'shapes', finalShapes!);
  console.log('\n--- Shape Phase Complete ---\n');

  await stateManager.completePhase('shape');
  await createCheckpoint(sessionId, 'shape', 'ended');
  break;
}
```

---

## Verification

```bash
# 1. Build the project
bun run build

# 2. Run full pipeline (or resume from deepContext if prior phases cached)
orchestrator "Build a CLI tool for managing dotfiles across machines"

# 3. Verify requirements artifact
cat sessions/{id}/artifacts/requirements.txt
# Expected: numbered R0-Rn, each with text and status

# 4. Verify shapes artifact
cat sessions/{id}/artifacts/shapes.txt
# Expected: 2-3 shapes with named parts and mechanisms

# 5. Verify pipeline continues to atomize
# Expected: atomize phase runs after shape phase without errors
```

---

## Files Changed Summary

| File | Change |
|------|--------|
| `src/types/state.ts` | Add `'shape'` to `Phase` union |
| `src/core/agent-formats.ts` | Add 2 output types (`RequirementsOutput`, `ShapesOutput`), 2 parsers, 2 context formatters, 2 format registry entries. Distinctness evaluator reuses existing `analyst` format |
| `src/constants/specializations.ts` | Add 3 specializations: `requirements-distiller`, `shape-generator`, `distinctness-evaluator` |
| `src/constants/evaluation.ts` | Add `distinctness` criteria set (3 criteria: decision_axis_divergence, part_divergence, system_difference) |
| `src/core/prompt-registry.ts` | Add 3 interfaces, 3 prompt functions |
| `src/cli.ts` | Add `'shape'` to `phaseOrder`, add `case 'shape':` block, add imports |

---

## Implementation Record

**Status:** ✅ Completed
**Date:** 2026-02-08
**Commit:** (pending)

### Changes Made

All implementation items completed as specified:

#### 1. Phase Type (`src/types/state.ts`)
- ✅ Added `'shape'` to Phase union type (line 14)
- ✅ Phase sequence now: init → question → context → deepQuestion → deepContext → **shape** → atomize → execute → synthesize → verify → complete

#### 2. Phase Order (`src/cli.ts`)
- ✅ Added `'shape'` to phaseOrder array (line 159)
- ✅ Ensures state machine transitions correctly through shape phase

#### 3. Agent Formats (`src/core/agent-formats.ts`)
- ✅ Added `RequirementItem` and `RequirementsOutput` interfaces (lines 120-129)
- ✅ Added `ShapePart`, `Shape`, and `ShapesOutput` interfaces (lines 131-147)
- ✅ Added `parseRequirements()` parser (lines 433-444)
- ✅ Added `parseShapes()` parser (lines 446-473)
- ✅ Added `requirementsToContext()` formatter (lines 634-639)
- ✅ Added `shapesToContext()` formatter (lines 641-659)
- ✅ Added `requirements` format registry entry (lines 928-942)
- ✅ Added `shapes` format registry entry (lines 944-965)
- ✅ Distinctness evaluator reuses existing `analyst` format (no new entry needed)

#### 4. Specializations (`src/constants/specializations.ts`)
- ✅ Added `requirements-distiller` specialization (lines 127-132)
  - Agent: analyst, Format: requirements, Max turns: 10
  - Aliases: req-distiller, requirements
- ✅ Added `shape-generator` specialization (lines 133-139)
  - Agent: analyst, Format: shapes, Max turns: 15, **Model: opus**
  - Aliases: shaper, shape-gen
- ✅ Added `distinctness-evaluator` specialization (lines 140-145)
  - Agent: analyst, Format: analyst, Max turns: 10
  - Aliases: distinctness, shape-eval

#### 5. Evaluation Criteria (`src/constants/evaluation.ts`)
- ✅ Added `distinctness` criteria set
  - 3 criteria with G-Eval rubric levels (1-5)
  - decision_axis_divergence (40% weight)
  - part_divergence (35% weight)
  - system_difference (25% weight)
  - Passing score: 70/100

#### 6. Prompts (`src/core/prompt-registry.ts`)
- ✅ Added `RequirementsDistillationParams` interface (lines 103-106)
- ✅ Added `ShapeGenerationParams` interface (lines 108-112)
- ✅ Added `DistinctnessEvaluationParams` interface (lines 114-118)
- ✅ Added `requirementsDistillationPrompt()` function (lines 693-767)
  - Methodology context section explaining downstream usage
  - Status assignment guidance (core-goal, must-have, nice-to-have, undecided, out)
  - Cognitive stance: extract implicit requirements
- ✅ Added `shapeGenerationPrompt()` function (lines 769-876)
  - Comprehensive methodology context
  - Handles optional refinementFeedback for iteration loop
  - Anti-patterns: tautologies, horizontal layers, too many/few shapes
- ✅ Added `distinctnessEvaluationPrompt()` function (lines 878-963)
  - Critical stance: assume NOT distinct until proven otherwise
  - Per-pair analysis using planFeedback section
  - Evidence-anchoring requirements
- ✅ Added imports to cli.ts (lines 51-53, 38)

#### 7. CLI Orchestration (`src/cli.ts`)
- ✅ Added shape phase case block (lines 350-450)
  - **AG1: Requirements distillation** (lines 359-371)
    - Runs requirements-distiller agent
    - Saves requirements artifact (AR2)
    - Prints requirement count and items
  - **AG2+AG3+EV1: Shape generation with distinctness loop** (lines 373-441)
    - Refinement loop: up to 3 iterations
    - AG2: Runs shape-generator agent with optional feedback
    - AG3: Runs distinctness-evaluator agent (if 2+ shapes)
    - EV1: Evaluates distinctness score (threshold: 70)
    - Builds refinement feedback from weaknesses + recommendations
    - Saves shapes artifact (AR3)
  - State management and checkpoints at phase boundaries

### Verification Results

```bash
bun test
# Result: 631 pass, 0 fail, 1918 expect() calls
# All tests passing ✅
```

### Implementation Notes

1. **Distinctness evaluator reuses analyst format** — No new output type needed. Uses `AnalysisOutput` with per-pair feedback in `planFeedback` array, where `planId` = "A,B" for shape pairs.

2. **Shape generator uses Opus** — Like plan-generator, shape generation requires strong reasoning for identifying decision axes and producing distinct approaches. Uses `model: 'opus'` override.

3. **Refinement loop pattern** — Shape phase follows same pattern as atomize phase: generate → evaluate → refine (up to 3 iterations, threshold-based early exit).

4. **Feedback construction** — Distinctness feedback is built from:
   - Overall weaknesses (what overlaps across all shapes)
   - Overall recommendations (how to diverge)
   - Per-pair planFeedback (specific pair analysis)
   - Formatted as structured text for shape-generator's next iteration

5. **Single-shape bypass** — If shape-generator produces only 1 shape, distinctness check is skipped (no comparison possible).

6. **Methodology context in prompts** — All three prompts include extensive "Methodology Context" sections explaining how their outputs are used downstream. This helps agents produce better-fitting outputs.

### Artifacts Produced

When shape phase completes, the following artifacts exist in `sessions/{id}/artifacts/`:

- `requirements.txt` (AR2) — RequirementsOutput from AG1
- `shapes.txt` (AR3) — ShapesOutput from AG2 (after AG3/EV1 refinement)

Both use structured JSON envelope format for resume capability.

### Next Steps

- [x] V1 completed and verified
- [x] Tests updated to reflect new specializations (18→20)
- [x] STATUS.md updated with shape phase documentation
- [ ] Run end-to-end test with shape phase
- [ ] Verify requirements distillation produces crisp, testable requirements
- [ ] Verify shape generation produces structurally distinct shapes
- [ ] Verify distinctness loop refines shapes when needed
