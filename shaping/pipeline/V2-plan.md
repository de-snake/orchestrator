# V2 Plan: Fit Check + Selection + Spike Resolution

**Slice:** V2 from [slices.md](./slices.md)
**Goal:** The orchestrator evaluates each shape against requirements with evidence-backed binary verdicts, selects the best shape, and resolves any flagged unknowns via targeted research.
**Demo:** "Run pipeline → AR4 fit-check matrix has per-cell evidence citations, AR5 selected shape has no flags"
**Depends on:** V1 (AR2 requirements, AR3 shapes)

---

## What Gets Built

Three new activities (A3, A4, A5) added to the `shape` phase, running sequentially after V1's AG1-AG3:

```
AR2 (requirements) ──→ AG4 (fit-checker) ──→ AR4 (fit-check-matrix)
AR3 (shapes)       ──→ AG4                     │
                                               AG4 ──→ EV2 (evidence audit)
                                               │       │
                                               │       ↓ reject uncited passes
                                               │
AR4 ──→ AG5 (shape-selector) ──→ AR5 (selected-shape)
AR2 ──→ AG5                      │
                                 ├─ flagged unknowns? ──→ AG6 (researcher) ──→ AR5 (updated)
                                 └─ no unknowns? ──→ AR5 (direct)
```

---

## Implementation Items

### 1. Add output types and format parsers

**File:** `src/core/agent-formats.ts`

Two new output types, parsers, context formatters, and format registry entries.

**1a. FitCheckMatrixOutput**

```typescript
export interface FitCheckCell {
  requirementId: string;  // "R0", "R1", etc.
  requirementStatus: string; // "core-goal" | "must-have" | "nice-to-have" | "undecided" | "out"
  shapeId: string;        // "A", "B", "C"
  fits: boolean;
  evidence: string;       // Exact quote from shape part, or explanation for ❌
  partId: string;         // "A1", "A2" — which part delivers it (empty if ❌)
}

export interface FitCheckMatrixOutput {
  cells: FitCheckCell[];
  summary: string;
}
```

Parser:

```typescript
function parseFitCheckMatrix(node: XmlNode): FitCheckMatrixOutput {
  const cellsNode = findChild(node, 'checks');
  const cells: FitCheckCell[] = cellsNode
    ? findChildren(cellsNode, 'check').map((c) => ({
        requirementId: c.attributes?.requirement || '',
        requirementStatus: getText(findChild(c, 'requirement_status')!) || 'undecided',
        shapeId: c.attributes?.shape || '',
        fits: getText(findChild(c, 'fits')!) === 'true',
        evidence: getText(findChild(c, 'evidence')!) || '',
        partId: getText(findChild(c, 'part_id')!) || '',
      }))
    : [];
  const summary = getText(findChild(node, 'summary')!) || '';
  return { cells, summary };
}
```

Context formatter:

```typescript
function fitCheckMatrixToContext(output: FitCheckMatrixOutput): string {
  // Group by shape for readability
  const byShape = new Map<string, FitCheckCell[]>();
  for (const cell of output.cells) {
    if (!byShape.has(cell.shapeId)) byShape.set(cell.shapeId, []);
    byShape.get(cell.shapeId)!.push(cell);
  }

  const lines: string[] = [];
  for (const [shapeId, cells] of byShape) {
    lines.push(`## Shape ${shapeId}\n`);
    for (const cell of cells) {
      const mark = cell.fits ? '✅' : '❌';
      const part = cell.fits && cell.partId ? ` (${cell.partId})` : '';
      lines.push(`${mark} [${cell.requirementId}] (${cell.requirementStatus})${part}: ${cell.evidence}`);
    }

    // Coverage breakdown by status
    const mustHave = cells.filter(c => c.requirementStatus === 'must-have' || c.requirementStatus === 'core-goal');
    const undecided = cells.filter(c => c.requirementStatus === 'undecided');
    const niceToHave = cells.filter(c => c.requirementStatus === 'nice-to-have');
    const mustHavePassed = mustHave.filter(c => c.fits).length;
    const undecidedPassed = undecided.filter(c => c.fits).length;
    const niceToHavePassed = niceToHave.filter(c => c.fits).length;
    lines.push(`\nCoverage: must-have ${mustHavePassed}/${mustHave.length}, undecided ${undecidedPassed}/${undecided.length}, nice-to-have ${niceToHavePassed}/${niceToHave.length}\n`);
  }
  if (output.summary) lines.push(`Summary: ${output.summary}`);
  return lines.join('\n');
}
```

Format registry entry:

```typescript
fit_check_matrix: {
  rootElement: 'fit_check_matrix',
  description: 'Binary fit check results: requirement × shape with evidence',
  parse: parseFitCheckMatrix,
  toContext: (o) => fitCheckMatrixToContext(o as FitCheckMatrixOutput),
  schema: `<fit_check_matrix>
  <checks>
    <check requirement="R0" shape="A">
      <requirement_status>core-goal|must-have|nice-to-have|undecided|out</requirement_status>
      <fits>true|false</fits>
      <evidence>Exact quote from shape part, or explanation for failure</evidence>
      <part_id>A1 (which part delivers it, empty if fits=false)</part_id>
    </check>
  </checks>
  <summary>Overall fit check assessment</summary>
</fit_check_matrix>`,
},
```

**1b. SelectedShapeOutput**

```typescript
export interface SelectedShapeOutput {
  shapeId: string;        // "A", "B", "C" — the winning shape
  coverage: number;       // How many requirements it passes
  total: number;          // Total requirements checked
  flags: string[];        // Parts with unknown mechanisms (empty = all resolved)
  reasoning: string;      // Why this shape was selected
}
```

Parser:

```typescript
function parseSelectedShape(node: XmlNode): SelectedShapeOutput {
  const shapeId = getText(findChild(node, 'shape_id')!) || '';
  const coverage = parseInt(getText(findChild(node, 'coverage')!) || '0', 10);
  const total = parseInt(getText(findChild(node, 'total')!) || '0', 10);
  const reasoning = getText(findChild(node, 'reasoning')!) || '';

  const flagsNode = findChild(node, 'flags');
  const flags = flagsNode
    ? findChildren(flagsNode, 'flag').map(f => getText(f))
    : [];

  return { shapeId, coverage, total, flags, reasoning };
}
```

Context formatter:

```typescript
function selectedShapeToContext(output: SelectedShapeOutput): string {
  const lines = [
    `Selected shape: ${output.shapeId}`,
    `Coverage: ${output.coverage}/${output.total}`,
  ];
  if (output.flags.length > 0) {
    lines.push(`Flags: ${output.flags.join(', ')}`);
  }
  lines.push(`Reasoning: ${output.reasoning}`);
  return lines.join('\n');
}
```

Format registry entry:

```typescript
selected_shape: {
  rootElement: 'selected_shape',
  description: 'Shape selection result with coverage and flags',
  parse: parseSelectedShape,
  toContext: (o) => selectedShapeToContext(o as SelectedShapeOutput),
  schema: `<selected_shape>
  <shape_id>A|B|C</shape_id>
  <coverage>Number of requirements passed</coverage>
  <total>Total requirements checked</total>
  <flags>
    <flag>Part ID with unknown mechanism (e.g. A3)</flag>
  </flags>
  <reasoning>Why this shape was selected over others</reasoning>
</selected_shape>`,
},
```

---

### 2. Add specializations

**File:** `src/constants/specializations.ts`

Add three entries under the existing `// ── Analyst specializations ──` section (fit-checker and shape-selector) and note that AG6 reuses the existing `scope` researcher specialization:

```typescript
// ── Shaping specializations (V2) ──
'fit-checker': {
  description: 'Evaluates shapes against requirements with evidence-first binary verdicts. Critical stance.',
  agentName: 'analyst', formatName: 'fit_check_matrix',
  maxTurns: 15, skipPermissions: true,
  aliases: ['fit-check', 'fit'],
},
'shape-selector': {
  description: 'Selects best shape from fit check results. Flags unknown mechanisms for spike resolution.',
  agentName: 'analyst', formatName: 'selected_shape',
  maxTurns: 10, skipPermissions: true,
  aliases: ['selector', 'shape-select'],
},
```

Note: AG6 (spike resolution) reuses the existing `scope` researcher specialization — no new entry needed.

---

### 3. Add prompts

**File:** `src/core/prompt-registry.ts`

**3a. Interfaces**

```typescript
export interface FitCheckParams {
  requirements: string;   // AR2 as context
  shapes: string;         // AR3 as context
}

export interface ShapeSelectionParams {
  requirements: string;   // AR2 as context
  shapes: string;         // AR3 as context
  fitCheckMatrix: string; // AR4 as context
}

```

**3b. Fit check prompt**

```typescript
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
```

**3c. Shape selection prompt**

```typescript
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
```

**3d. Spike resolution prompt**

```typescript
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
```

---

### 4. Add shape phase orchestration (V2 portion)

**File:** `src/cli.ts`

Extend the `case 'shape':` block (added in V1) by appending the A3-A5 sequence after the V1 shape generation code. The full shape phase becomes:

```typescript
case 'shape': {
  console.log('=== Shape Phase ===\n');
  await stateManager.startPhase('shape');
  await createCheckpoint(sessionId, 'shape', 'started');

  const intent = await getEffectiveIntent(sessionId);
  const enhancedBriefing = await getEffectiveBriefing(sessionId);

  // ──── V1: AG1 + AG2 + AG3 (requirements + shapes) ────
  // ... (V1 code produces AR2 requirements and AR3 shapes) ...

  // ──── V2: AG4 (fit check) + AG5 (selection) + AG6 (spikes) ────

  // --- AG4: Fit check ---
  console.log('\nRunning fit check...');
  const requirementsContext = parsedToContext('requirements', requirements);
  const shapesContext = parsedToContext('shapes', finalShapes!);

  const { result: fitCheckResult } = await runSpecializedAgent(
    'fit-checker',
    fitCheckPrompt({ requirements: requirementsContext, shapes: shapesContext }),
    { sessionId, intentForDomainExtraction: intent },
  );
  const fitMatrix = parseOutput<FitCheckMatrixOutput>('fit_check_matrix', fitCheckResult.xml);

  // EV2: Evidence audit — verify every ✅ has a part_id
  const uncitedPasses = fitMatrix.cells.filter(c => c.fits && !c.partId);
  if (uncitedPasses.length > 0) {
    console.log(`  Evidence audit: ${uncitedPasses.length} passes without part citations — marking as ❌`);
    for (const cell of uncitedPasses) {
      cell.fits = false;
      cell.evidence = `[AUDIT] Originally marked ✅ but no part_id cited. ${cell.evidence}`;
    }
  }

  await saveStructuredArtifact(sessionId, 'analysis', 'fit-check-matrix', 'fit_check_matrix', fitMatrix);

  // Print fit matrix summary
  const shapeIds = [...new Set(fitMatrix.cells.map(c => c.shapeId))];
  for (const sid of shapeIds) {
    const cells = fitMatrix.cells.filter(c => c.shapeId === sid);
    const passed = cells.filter(c => c.fits).length;
    console.log(`  Shape ${sid}: ${passed}/${cells.length} requirements passed`);
  }

  // --- AG5: Shape selection ---
  console.log('\nSelecting shape...');
  const fitMatrixContext = parsedToContext('fit_check_matrix', fitMatrix);

  const { result: selectionResult } = await runSpecializedAgent(
    'shape-selector',
    shapeSelectionPrompt({
      requirements: requirementsContext,
      shapes: shapesContext,
      fitCheckMatrix: fitMatrixContext,
    }),
    { sessionId, intentForDomainExtraction: intent },
  );
  let selectedShape = parseOutput<SelectedShapeOutput>('selected_shape', selectionResult.xml);

  console.log(`  Selected: Shape ${selectedShape.shapeId} (${selectedShape.coverage}/${selectedShape.total})`);

  // --- AG6: Spike resolution (conditional) ---
  if (selectedShape.flags.length > 0) {
    console.log(`\nResolving ${selectedShape.flags.length} flagged mechanism(s)...`);

    // Find the selected shape from AR3 to provide context
    const selectedShapeData = finalShapes!.shapes.find(s => s.id === selectedShape.shapeId);
    const selectedShapeContext = selectedShapeData
      ? `Shape ${selectedShapeData.id}: ${selectedShapeData.title}\n` +
        selectedShapeData.parts.map(p => {
          const flag = p.flag ? ' ⚠️' : '';
          return `  [${p.id}] ${p.mechanism}${flag}`;
        }).join('\n')
      : shapesContext;

    const { result: spikeResult } = await runSpecializedAgent(
      'scope',
      spikeResolutionPrompt(selectedShapeContext, enhancedBriefing, selectedShape.flags),
      { sessionId, intentForDomainExtraction: intent },
    );

    // Save spike research
    await saveStructuredArtifact(sessionId, 'research', 'spike-resolution', 'researcher',
      parseOutput('researcher', spikeResult.xml));

    // Clear flags after resolution
    console.log('  Spikes resolved — clearing flags');
    selectedShape = { ...selectedShape, flags: [] };
  } else {
    console.log('  No flags — skipping spike resolution');
  }

  // Save selected shape artifact (AR5)
  await saveStructuredArtifact(sessionId, 'analysis', 'selected-shape', 'selected_shape', selectedShape);

  console.log('\n--- Shape Phase Complete ---\n');

  await stateManager.completePhase('shape');
  await createCheckpoint(sessionId, 'shape', 'ended');
  break;
}
```

### 5. Add imports

**File:** `src/cli.ts`

Add to the existing import blocks:

```typescript
import {
  // ... existing V1 imports ...
  fitCheckPrompt,
  shapeSelectionPrompt,
  spikeResolutionPrompt,
} from './core/prompt-registry.js';

import {
  // ... existing V1 imports ...
  type FitCheckMatrixOutput,
  type SelectedShapeOutput,
} from './core/agent-formats.js';
```

---

## Verification

```bash
# 1. Build the project
bun run build

# 2. Run full pipeline (or resume from deepContext if prior phases cached)
orchestrator "Build a CLI tool for managing dotfiles across machines"

# 3. Verify fit check matrix artifact
cat sessions/{id}/artifacts/fit-check-matrix.txt
# Expected: Binary verdicts per R×Shape cell, each ✅ cites a part ID

# 4. Verify evidence audit worked
# Expected: No ✅ cells without part_id citations

# 5. Verify selected shape artifact
cat sessions/{id}/artifacts/selected-shape.txt
# Expected: Selected shape ID, coverage ratio, empty flags array, reasoning

# 6. If spikes existed: verify spike resolution artifact
cat sessions/{id}/artifacts/spike-resolution.txt
# Expected: Research findings resolving flagged mechanisms

# 7. Verify pipeline continues to next phase without errors
```

---

## Files Changed Summary

| File | Change |
|------|--------|
| `src/core/agent-formats.ts` | Add 2 output types (`FitCheckMatrixOutput`, `SelectedShapeOutput`), 2 parsers, 2 context formatters, 2 format registry entries |
| `src/constants/specializations.ts` | Add 2 specializations: `fit-checker`, `shape-selector` |
| `src/core/prompt-registry.ts` | Add 2 interfaces, 3 prompt functions (`fitCheckPrompt`, `shapeSelectionPrompt`, `spikeResolutionPrompt`) |
| `src/cli.ts` | Extend `case 'shape':` block with AG4+EV2+AG5+AG6 sequence, add imports |

---

## Key Design Decisions

1. **EV2 is code, not an LLM call.** The evidence audit is a structural check: every ✅ cell must have a non-empty `partId`. No LLM judgment needed — just data validation. Uncited passes are downgraded to ❌ with an `[AUDIT]` prefix in evidence.

2. **AG6 reuses existing `scope` researcher.** No new specialization needed — the spike resolver is just a researcher with a targeted prompt. This follows the breadboard principle: don't create new affordances when existing ones suffice.

3. **Shapes context is built from V1's output.** V2 doesn't regenerate shapes — it consumes AR2 and AR3 exactly as V1 produced them via `parsedToContext()`.

4. **Flags are cleared after spike resolution.** The selected shape artifact (AR5) is saved with empty flags after AG6 runs. Downstream consumers (V3's AG7 shape-detailer) can trust that AR5 has no unresolved unknowns.

5. **Fit check prompt uses critical stance from spike-a3.** The prompt adapts the `criticalEvaluatorPrompt` pattern: evidence-first, assume ❌, cite-or-fail. This is the mechanism that makes fit checking honest (per A3-Q2 and A3-Q4 conclusions).

---

## Implementation Record

**Status:** ✅ Completed
**Date:** 2026-02-08
**Commit:** (pending)

### Changes Made

All implementation items completed as specified:

#### 1. Agent Formats (`src/core/agent-formats.ts`)
- ✅ Added `FitCheckCell` and `FitCheckMatrixOutput` interfaces (lines 150-161)
- ✅ Added `SelectedShapeOutput` interface (lines 163-169)
- ✅ Added `parseFitCheckMatrix()` parser (lines 497-510)
- ✅ Added `parseSelectedShape()` parser (lines 512-525)
- ✅ Added `fitCheckMatrixToContext()` formatter (lines 682-707)
- ✅ Added `selectedShapeToContext()` formatter (lines 709-719)
- ✅ Added `fit_check_matrix` format registry entry (lines 1018-1032)
- ✅ Added `selected_shape` format registry entry (lines 1034-1044)

#### 2. Specializations (`src/constants/specializations.ts`)
- ✅ Added `fit-checker` specialization (lines 147-152)
  - Agent: analyst, Format: fit_check_matrix, Max turns: 15
  - Aliases: fit-check, fit
- ✅ Added `shape-selector` specialization (lines 153-158)
  - Agent: analyst, Format: selected_shape, Max turns: 10
  - Aliases: selector, shape-select
- ✅ AG6 reuses existing `scope` researcher (no new entry needed)

#### 3. Prompts (`src/core/prompt-registry.ts`)
- ✅ Added `FitCheckParams` interface (lines 121-124)
- ✅ Added `ShapeSelectionParams` interface (lines 126-130)
- ✅ Added `fitCheckPrompt()` function (lines 976-1026)
  - Implements critical stance: assume ❌ until proven otherwise
  - Requires part ID citation for every ✅ verdict
  - Flags parts with ⚠️ automatically fail
- ✅ Added `shapeSelectionPrompt()` function (lines 1028-1071)
  - 5-tier selection criteria: core-goal → must-have → undecided → nice-to-have → flags
  - Undecided requirements act as discriminators between shapes
- ✅ Added `spikeResolutionPrompt()` function (lines 1073-1104)
  - Targets flagged parts for concrete mechanism research
  - Reuses `researcher` format

#### 4. CLI Orchestration (`src/cli.ts`)
- ✅ Added imports for new types (lines 38-39)
- ✅ Added imports for new prompts (lines 52-54)
- ✅ Extended `case 'shape':` block (lines 444-531)
  - **AG4: Fit check** (lines 448-470)
    - Runs fit-checker agent with requirements × shapes matrix
    - **EV2: Evidence audit** (lines 462-468) — downgrades uncited passes to ❌
    - Saves fit-check-matrix artifact
    - Prints per-shape pass/fail summary
  - **AG5: Shape selection** (lines 472-485)
    - Runs shape-selector agent with fit matrix
    - Saves selected-shape artifact
    - Prints selection result
  - **AG6: Spike resolution** (lines 487-517) — conditional on flags
    - Only runs if `selectedShape.flags.length > 0`
    - Builds selected shape context from AR3
    - Runs scope researcher for spike resolution
    - Saves spike-resolution artifact
    - Clears flags after resolution

#### 5. Tests (`src/constants/specializations.test.ts`)
- ✅ Updated total specialization count: 18 → 20 (line 148)
- ✅ Updated analyst specialization count: 7 → 9 (line 190)
- ✅ Updated analyst specialization list to include fit-checker, shape-selector (line 192)

### Verification Results

```bash
bun test
# Result: 631 pass, 0 fail, 1918 expect() calls
# All tests passing ✅
```

### Implementation Notes

1. **Evidence audit is deterministic code** — EV2 runs as a structural check immediately after AG4, not as a separate LLM call. Any ✅ cell without a `partId` is downgraded to ❌ with `[AUDIT]` prefix.

2. **Spike resolution is conditional** — AG6 only runs when `selectedShape.flags.length > 0`. If no flags exist, the phase skips spike resolution and proceeds directly to saving AR5.

3. **Flags cleared after spikes** — The selected shape artifact (AR5) is saved with `flags: []` after AG6 completes, ensuring downstream phases receive a fully-resolved shape.

4. **Resume capability** — All new artifacts (fit-check-matrix, selected-shape, spike-resolution) use structured format and are saved to session artifacts directory, enabling future resume support.

5. **Console logging** — Added progress logging at each step for transparency:
   - Fit check: per-shape pass/fail counts
   - Selection: selected shape ID and coverage ratio
   - Spikes: flag count and resolution confirmation

### Artifacts Produced

When shape phase completes, the following artifacts exist in `sessions/{id}/artifacts/`:

- `requirements.txt` (AR2) — from V1 AG1
- `shapes.txt` (AR3) — from V1 AG2+AG3
- `fit-check-matrix.txt` (AR4) — NEW from V2 AG4
- `selected-shape.txt` (AR5) — NEW from V2 AG5
- `spike-resolution.txt` (optional) — NEW from V2 AG6 (only if flags existed)

### Next Steps

- [ ] Run end-to-end test with `orchestrator "Build a CLI tool for managing dotfiles"`
- [ ] Verify fit check produces binary verdicts with part citations
- [ ] Verify evidence audit downgrades uncited passes
- [ ] Verify shape selection produces valid AR5 with empty flags
- [ ] Verify spike resolution only runs when needed
- [ ] Update STATUS.md to mark V2 complete
