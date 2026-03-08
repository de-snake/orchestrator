# V4 Plan: Slicing + Big Picture

**Status:** ✅ **COMPLETED** — 2026-02-09

**Slice:** V4 from [slices.md](./slices.md)
**Goal:** The breadboard is sliced into vertical implementation increments with verification commands; all shaping artifacts are synthesized into a single-page big picture overview.
**Demo:** "Run pipeline → AR8 slices have ordered increments with verification commands, AR11 big picture synthesizes all shaping artifacts into one overview"
**Depends on:** V3 (AR7 breadboard with affordances + wiring)

---

## What Gets Built

Two new activities (A8, A10) appended to the `shape` phase, running sequentially after V3's AG7-AG8. AG9 (slicer) runs first because AG11 (big-picture-synthesizer) consumes AR8 (slices) as one of its inputs.

```
AR7 (breadboard) ──→ AG9 (slicer) ──→ AR8 (slices)
                                         │
AR2 (requirements) ──→ AG11 (big-picture-synthesizer) ──→ AR11 (big picture)
AR4 (fit-check-matrix) ──→ AG11
AR5 (selected-shape) ──→ AG11
AR7 (breadboard) ──→ AG11
AR8 (slices) ──→ AG11
```

---

## Implementation Items

### 1. Add output types and format parsers

**File:** `src/core/agent-formats.ts`

Two new output types, parsers, context formatters, and format registry entries.

**1a. SlicesOutput**

```typescript
export interface Slice {
  id: string;            // "V1", "V2", etc.
  title: string;         // "Requirements + Shape Generation"
  mechanism: string;     // Which parts this slice demonstrates
  affordanceIds: string[]; // ["N1", "N2", "U1"] — from breadboard
  verification: string;  // Concrete command/test to prove slice works
}

export interface SlicesOutput {
  slices: Slice[];
  reasoning: string;
}
```

Parser:

```typescript
function parseSlices(node: XmlNode): SlicesOutput {
  const reasoning = getText(findChild(node, 'reasoning')!) || '';

  const slicesNode = findChild(node, 'slices');
  const slices: Slice[] = slicesNode
    ? findChildren(slicesNode, 'slice').map((s) => {
        const affordancesNode = findChild(s, 'affordance_ids');
        return {
          id: s.attributes?.id || '',
          title: getText(findChild(s, 'title')!) || '',
          mechanism: getText(findChild(s, 'mechanism')!) || '',
          affordanceIds: affordancesNode
            ? findChildren(affordancesNode, 'id').map(a => getText(a))
            : [],
          verification: getText(findChild(s, 'verification')!) || '',
        };
      })
    : [];

  return { slices, reasoning };
}
```

Context formatter:

```typescript
function slicesToContext(output: SlicesOutput): string {
  const lines: string[] = [];

  for (const slice of output.slices) {
    lines.push(`## ${slice.id}: ${slice.title}`);
    lines.push(`Mechanism: ${slice.mechanism}`);
    lines.push(`Affordances: ${slice.affordanceIds.join(', ')}`);
    lines.push(`Verification: ${slice.verification}`);
    lines.push('');
  }

  if (output.reasoning) lines.push(`Reasoning: ${output.reasoning}`);
  return lines.join('\n');
}
```

Format registry entry:

```typescript
slices: {
  rootElement: 'slices_output',
  description: 'Vertical implementation slices with verification commands',
  parse: parseSlices,
  toContext: (o) => slicesToContext(o as SlicesOutput),
  schema: `<slices_output>
  <slices>
    <slice id="V1">
      <title>Slice title</title>
      <mechanism>Which parts/concerns this slice demonstrates</mechanism>
      <affordance_ids>
        <id>N1</id>
        <id>U1</id>
      </affordance_ids>
      <verification>Concrete command or test to prove this slice works</verification>
    </slice>
  </slices>
  <reasoning>How slices were determined from breadboard topology</reasoning>
</slices_output>`,
},
```

**1b. BigPictureOutput**

```typescript
export interface BigPictureOutput {
  frame: string;           // Problem + outcome summary
  requirements: string;    // Key requirements with statuses
  selectedShape: string;   // Winning shape + parts summary
  fitSummary: string;      // Fit check results summary
  breadboardSummary: string; // Key places + wiring patterns
  slicesSummary: string;   // Ordered slices with verification
  reasoning: string;
}
```

Parser:

```typescript
function parseBigPicture(node: XmlNode): BigPictureOutput {
  return {
    frame: getText(findChild(node, 'frame')!) || '',
    requirements: getText(findChild(node, 'requirements')!) || '',
    selectedShape: getText(findChild(node, 'selected_shape')!) || '',
    fitSummary: getText(findChild(node, 'fit_summary')!) || '',
    breadboardSummary: getText(findChild(node, 'breadboard_summary')!) || '',
    slicesSummary: getText(findChild(node, 'slices_summary')!) || '',
    reasoning: getText(findChild(node, 'reasoning')!) || '',
  };
}
```

Context formatter:

```typescript
function bigPictureToContext(output: BigPictureOutput): string {
  const lines: string[] = [];

  lines.push('# Big Picture\n');
  lines.push('## Frame\n');
  lines.push(output.frame);
  lines.push('\n## Requirements\n');
  lines.push(output.requirements);
  lines.push('\n## Selected Shape\n');
  lines.push(output.selectedShape);
  lines.push('\n## Fit Check\n');
  lines.push(output.fitSummary);
  lines.push('\n## Breadboard\n');
  lines.push(output.breadboardSummary);
  lines.push('\n## Slices\n');
  lines.push(output.slicesSummary);

  if (output.reasoning) lines.push(`\nReasoning: ${output.reasoning}`);
  return lines.join('\n');
}
```

Format registry entry:

```typescript
big_picture: {
  rootElement: 'big_picture',
  description: 'Single-page overview synthesizing all shaping artifacts',
  parse: parseBigPicture,
  toContext: (o) => bigPictureToContext(o as BigPictureOutput),
  schema: `<big_picture>
  <frame>Problem statement and desired outcome</frame>
  <requirements>Key requirements with statuses (R0-Rn)</requirements>
  <selected_shape>Winning shape: title, parts summary, why it won</selected_shape>
  <fit_summary>Fit check results: which requirements each shape passed/failed</fit_summary>
  <breadboard_summary>Key places, affordance topology, wiring patterns</breadboard_summary>
  <slices_summary>Ordered slices with mechanisms and verification commands</slices_summary>
  <reasoning>How artifacts were synthesized into this overview</reasoning>
</big_picture>`,
},
```

---

### 2. Add specializations

**File:** `src/constants/specializations.ts`

Add two entries under the existing shaping specializations section (after `breadboarder`):

```typescript
// ── Shaping specializations (V4) ──
'slicer': {
  description: 'Breaks a breadboard into vertical implementation slices with verification commands. Each slice is a testable increment.',
  agentName: 'analyst', formatName: 'slices',
  model: 'opus',
  maxTurns: 15, skipPermissions: true,
  aliases: ['slice', 'slice-breadboard'],
},
'big-picture-synthesizer': {
  description: 'Synthesizes all shaping artifacts (requirements, fit check, shape, breadboard, slices) into a single-page architectural overview.',
  agentName: 'analyst', formatName: 'big_picture',
  maxTurns: 15, skipPermissions: true,
  aliases: ['big-picture', 'synthesize-shape'],
},
```

**Note:** Slicer uses `model: 'opus'` — determining slice boundaries from breadboard topology requires strong structural reasoning (identifying minimal testable paths, orthogonal concerns, dependency ordering). Big-picture-synthesizer uses default model — it's a synthesis/summarization task, not architectural reasoning.

---

### 3. Add prompts

**File:** `src/core/prompt-registry.ts`

**3a. Interfaces**

```typescript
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
```

**3b. Slicing prompt**

```typescript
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
```

**3c. Big picture prompt**

```typescript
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
```

---

### 4. Add shape phase orchestration (V4 portion)

**File:** `src/cli.ts`

Replace the "Shape Phase Complete" log and phase completion (lines 600-604) with V4 code, then move the completion to after V4. The V4 additions come after `breadboard` is saved:

```typescript
        // ──── V4: AG9 (slicing) + AG11 (big picture) ────

        // --- AG9: Slicing ---
        console.log('\nSlicing breadboard...');
        const breadboardContext = parsedToContext('breadboard', breadboard);

        const { result: sliceResult } = await runSpecializedAgent(
          'slicer',
          slicingPrompt({
            breadboard: breadboardContext,
            requirements: requirementsContext,
            detailedShape: detailedShapeContext,
          }),
          { sessionId, intentForDomainExtraction: intent },
        );
        const slices = parseOutput<SlicesOutput>('slices', sliceResult.xml);

        await saveStructuredArtifact(sessionId, 'analysis', 'slices', 'slices', slices);

        console.log(`  Slices: ${slices.slices.length}`);
        for (const slice of slices.slices) {
          const affCount = slice.affordanceIds.length;
          console.log(`    ${slice.id}: ${slice.title} (${affCount} affordances)`);
          console.log(`      Verify: ${slice.verification.slice(0, 80)}${slice.verification.length > 80 ? '...' : ''}`);
        }

        // --- AG11: Big Picture ---
        console.log('\nSynthesizing big picture...');
        const slicesContext = parsedToContext('slices', slices);

        // Load fit-check-matrix and selected-shape contexts
        const fitCheckEnvelope = await loadStructuredArtifact<FitCheckMatrixOutput>(sessionId, 'fit-check-matrix');
        const fitCheckContext = parsedToContext('fit_check_matrix', fitCheckEnvelope.data);

        const selectedShapeEnvelope = await loadStructuredArtifact<SelectedShapeOutput>(sessionId, 'selected-shape');
        const selectedShapeContext = parsedToContext('selected_shape', selectedShapeEnvelope.data);

        const { result: bigPicResult } = await runSpecializedAgent(
          'big-picture-synthesizer',
          bigPicturePrompt({
            requirements: requirementsContext,
            fitCheckMatrix: fitCheckContext,
            selectedShape: selectedShapeContext,
            breadboard: breadboardContext,
            slices: slicesContext,
            intent,
          }),
          { sessionId, intentForDomainExtraction: intent },
        );
        const bigPicture = parseOutput<BigPictureOutput>('big_picture', bigPicResult.xml);

        await saveStructuredArtifact(sessionId, 'analysis', 'big-picture', 'big_picture', bigPicture);

        console.log('  Sections: frame, requirements, selected shape, fit, breadboard, slices');

        console.log('\n--- Shape Phase Complete ---\n');

        await stateManager.completePhase('shape');
        await createCheckpoint(sessionId, 'shape', 'ended');
        break;
```

### 5. Add imports

**File:** `src/cli.ts`

Add to the existing import blocks:

```typescript
import {
  // ... existing V1/V2/V3 imports ...
  slicingPrompt,
  bigPicturePrompt,
} from './core/prompt-registry.js';

import {
  // ... existing V1/V2/V3 imports ...
  type SlicesOutput,
  type BigPictureOutput,
  type FitCheckMatrixOutput,
  type SelectedShapeOutput,
} from './core/agent-formats.js';
```

**Note:** `FitCheckMatrixOutput` and `SelectedShapeOutput` may already be imported from V2. If so, only add `SlicesOutput` and `BigPictureOutput`.

---

### 6. Update test expectations

**File:** Test files that assert specialization counts.

After adding 2 new specializations (`slicer`, `big-picture-synthesizer`), update:
- Total specialization count: 22 → 24
- Analyst specialization count: 11 → 13

Find these assertions by searching for `22` or `11` in test files related to specializations, and update them.

---

## Verification

```bash
# 1. Build the project
bun run build

# 2. Run full test suite — must exit 0
bun test

# 3. Run pipeline (or resume from V3's shape checkpoint)
orchestrator "Build a CLI tool for managing dotfiles across machines"

# 4. Verify slices artifact
cat sessions/{id}/artifacts/slices.txt
# Expected: Ordered V1-Vn slices, each with:
#   - title, mechanism, affordance IDs from breadboard
#   - Non-empty verification command
#   - V1 is the backbone (minimal testable path)

# 5. Verify big picture artifact
cat sessions/{id}/artifacts/big-picture.txt
# Expected: Single overview with all 6 sections populated:
#   - frame, requirements, selected shape, fit summary, breadboard summary, slices summary
#   - References original IDs (R0, A1, N1, V1, etc.)

# 6. Verify all affordances assigned
# Expected: Every affordance ID from breadboard.txt appears in exactly one slice

# 7. Verify pipeline continues to atomize without errors
```

---

## Files Changed Summary

| File | Change |
|------|--------|
| `src/core/agent-formats.ts` | Add 2 output types (`SlicesOutput`, `BigPictureOutput`), 2 parsers, 2 context formatters, 2 format registry entries |
| `src/constants/specializations.ts` | Add 2 specializations: `slicer`, `big-picture-synthesizer` |
| `src/core/prompt-registry.ts` | Add 2 interfaces, 2 prompt functions (`slicingPrompt`, `bigPicturePrompt`) |
| `src/cli.ts` | Extend `case 'shape':` block with AG9+AG11 sequence (replace "Shape Phase Complete" location), add imports |
| Test files | Update specialization count assertions (22→24, 11→13) |

---

## Key Design Decisions

1. **AG9 (slicer) runs before AG11 (big-picture-synthesizer).** The big picture needs slices as input — it synthesizes ALL shaping artifacts including the slicing result. Running sequentially ensures AR8 is available for AG11.

2. **Slicer uses `model: 'opus'`.** Determining slice boundaries requires structural reasoning about breadboard topology — identifying minimal testable paths, orthogonal concerns, and dependency ordering. This is the same class of reasoning that breadboarding requires.

3. **Big-picture-synthesizer uses default model.** It's a synthesis/summarization task — combining existing artifacts into an overview without inventing new content. This doesn't require Opus-level reasoning.

4. **Slicer receives detailed shape (AR6) alongside breadboard (AR7).** The detailed shape provides part IDs and mechanisms that the slicer references in the `mechanism` field. Without AR6, the slicer would need to infer which parts map to which affordances purely from the breadboard.

5. **Big-picture-synthesizer has the widest input fan-in.** It consumes 5 artifacts (AR2, AR4, AR5, AR7, AR8) plus the original intent. This is by design — it's a pure synthesis agent. Loading AR4 and AR5 from saved artifacts (not from in-memory variables) is necessary because they were produced in earlier V2 code and only the artifact files persist.

6. **SlicesOutput includes `affordanceIds` as string arrays.** This enables downstream consumers (V5's per-slice planner) to look up the specific affordances for each slice from the breadboard, enabling targeted plan generation per slice.

7. **BigPictureOutput uses plain text fields, not structured sub-objects.** The big picture is consumed as a context document by execution agents and as a deliverable for users. Structured parsing of its internal sections adds complexity without benefit — downstream consumers read it as prose context, not as structured data.

8. **No refinement loop for V4.** Similar to V3's reasoning: slicing quality is best validated by consumption (V5's per-slice planner will reveal if slices are poorly bounded). Big picture quality is validated by its consumers reading it as context. Adding evaluators here would add cost without clear structural benefit.

9. **Both V4 activities run inside the existing `shape` phase.** The shape phase grows from A1-A8 (V1-V3) to A1-A10 (V4). This keeps the phase boundary at the transition to execution (atomize/execute). V5 will restructure the execution side.
