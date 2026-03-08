# V3 Plan: Detailing + Breadboarding

**Slice:** V3 from [slices.md](./slices.md)
**Goal:** The orchestrator elaborates the selected shape into detailed parts (with confidence markers, shared resource map, inherited context, validation gates) and maps them into concrete affordances with wiring.
**Demo:** "Run pipeline → AR6 detailed shape has confidence markers and shared resource map, AR7 breadboard has affordances + wiring diagram"
**Depends on:** V2 (AR5 selected shape with no flags)

---

## ✅ Implementation Status

**Status:** COMPLETE (2026-02-08)

**Implemented:**
- ✅ Added `DetailedShapeOutput` and `BreadboardOutput` types with parsers and context formatters to `src/core/agent-formats.ts`
- ✅ Added `detailed_shape` and `breadboard` format registry entries
- ✅ Added `shape-detailer` and `breadboarder` specializations to `src/constants/specializations.ts` (both Opus, 15 turns)
- ✅ Added `shapeDetailingPrompt` and `breadboardingPrompt` to `src/core/prompt-registry.ts`
- ✅ Fixed duplicate `const requirementsContext` declaration in `src/cli.ts`
- ✅ Implemented AG7 (shape detailing) and AG8 (breadboarding) in shape phase
- ✅ Updated test expectations (22 total specializations, 11 analyst specializations)
- ✅ All 631 tests passing

**Artifacts:**
- `detailed-shape.txt` - DetailedShapeOutput with confidence markers, shared resources, inherited context, validation gates
- `breadboard.txt` - BreadboardOutput with places, affordances, and wiring diagram

**Next:** V4 (Slicing) - Break breadboard into vertical implementation slices

---

## What Gets Built

Two new activities (A6, A7) appended to the `shape` phase, running sequentially after V2's AG4-AG6:

```
AR5 (selected shape) ──→ AG7 (shape-detailer) ──→ AR6 (detailed shape)
AR1 (enhanced-briefing) ──→ AG7
                                                    │
AR6 ──→ AG8 (breadboarder) ──→ AR7 (breadboard)
```

---

## Implementation Items

### 1. Add output types and format parsers

**File:** `src/core/agent-formats.ts`

Two new output types, parsers, context formatters, and format registry entries.

**1a. DetailedShapeOutput**

```typescript
export interface DetailedPart {
  id: string;          // "A1", "A2", etc. (from selected shape)
  mechanism: string;   // Concrete mechanism description
  confidence: string;  // "confirmed" | "proposed"
}

export interface SharedResource {
  resource: string;    // file path, system name, or DB table
  parts: string[];     // part IDs that touch it ["A1", "A3"]
  sequence: string;    // required ordering description
}

export interface InheritedContext {
  partId: string;      // which part this context belongs to
  codeRefs: string[];  // file:line references
  citations: string[]; // research citations
  criteria: string[];  // specific acceptance criteria
}

export interface ValidationGate {
  partId: string;      // which part needs validation
  condition: string;   // what must be confirmed before execution
}

export interface DetailedShapeOutput {
  shapeId: string;
  parts: DetailedPart[];
  sharedResources: SharedResource[];
  inheritedContext: InheritedContext[];
  validationGates: ValidationGate[];
  reasoning: string;
}
```

Parser:

```typescript
function parseDetailedShape(node: XmlNode): DetailedShapeOutput {
  const shapeId = getText(findChild(node, 'shape_id')!) || '';
  const reasoning = getText(findChild(node, 'reasoning')!) || '';

  const partsNode = findChild(node, 'parts');
  const parts: DetailedPart[] = partsNode
    ? findChildren(partsNode, 'part').map((p) => ({
        id: p.attributes?.id || '',
        mechanism: getText(findChild(p, 'mechanism')!) || '',
        confidence: getText(findChild(p, 'confidence')!) || 'proposed',
      }))
    : [];

  const resourcesNode = findChild(node, 'shared_resources');
  const sharedResources: SharedResource[] = resourcesNode
    ? findChildren(resourcesNode, 'resource').map((r) => {
        const partsListNode = findChild(r, 'parts');
        return {
          resource: getText(findChild(r, 'name')!) || '',
          parts: partsListNode
            ? findChildren(partsListNode, 'part_id').map(p => getText(p))
            : [],
          sequence: getText(findChild(r, 'sequence')!) || '',
        };
      })
    : [];

  const contextNode = findChild(node, 'inherited_context');
  const inheritedContext: InheritedContext[] = contextNode
    ? findChildren(contextNode, 'context').map((c) => ({
        partId: c.attributes?.part_id || '',
        codeRefs: findChild(c, 'code_refs')
          ? findChildren(findChild(c, 'code_refs')!, 'ref').map(r => getText(r))
          : [],
        citations: findChild(c, 'citations')
          ? findChildren(findChild(c, 'citations')!, 'citation').map(ci => getText(ci))
          : [],
        criteria: findChild(c, 'criteria')
          ? findChildren(findChild(c, 'criteria')!, 'criterion').map(cr => getText(cr))
          : [],
      }))
    : [];

  const gatesNode = findChild(node, 'validation_gates');
  const validationGates: ValidationGate[] = gatesNode
    ? findChildren(gatesNode, 'gate').map((g) => ({
        partId: g.attributes?.part_id || '',
        condition: getText(g) || '',
      }))
    : [];

  return { shapeId, parts, sharedResources, inheritedContext, validationGates, reasoning };
}
```

Context formatter:

```typescript
function detailedShapeToContext(output: DetailedShapeOutput): string {
  const lines: string[] = [`Shape: ${output.shapeId}\n`];

  lines.push('## Parts\n');
  for (const part of output.parts) {
    lines.push(`[${part.id}] ${part.mechanism} (${part.confidence})`);
  }

  if (output.sharedResources.length > 0) {
    lines.push('\n## Shared Resources\n');
    for (const sr of output.sharedResources) {
      lines.push(`- ${sr.resource}: ${sr.parts.join(', ')} → ${sr.sequence}`);
    }
  }

  if (output.inheritedContext.length > 0) {
    lines.push('\n## Inherited Context\n');
    for (const ic of output.inheritedContext) {
      lines.push(`[${ic.partId}]`);
      if (ic.codeRefs.length > 0) lines.push(`  Code: ${ic.codeRefs.join(', ')}`);
      if (ic.citations.length > 0) lines.push(`  Citations: ${ic.citations.join(', ')}`);
      if (ic.criteria.length > 0) lines.push(`  Criteria: ${ic.criteria.join('; ')}`);
    }
  }

  if (output.validationGates.length > 0) {
    lines.push('\n## Validation Gates\n');
    for (const vg of output.validationGates) {
      lines.push(`- [${vg.partId}] ${vg.condition}`);
    }
  }

  if (output.reasoning) lines.push(`\nReasoning: ${output.reasoning}`);
  return lines.join('\n');
}
```

Format registry entry:

```typescript
detailed_shape: {
  rootElement: 'detailed_shape',
  description: 'Detailed shape with confidence markers, shared resources, and validation gates',
  parse: parseDetailedShape,
  toContext: (o) => detailedShapeToContext(o as DetailedShapeOutput),
  schema: `<detailed_shape>
  <shape_id>A|B|C</shape_id>
  <parts>
    <part id="A1">
      <mechanism>Concrete mechanism description</mechanism>
      <confidence>confirmed|proposed</confidence>
    </part>
  </parts>
  <shared_resources>
    <resource>
      <name>File path, system, or DB table</name>
      <parts>
        <part_id>A1</part_id>
        <part_id>A3</part_id>
      </parts>
      <sequence>Required ordering: A1 before A3</sequence>
    </resource>
  </shared_resources>
  <inherited_context>
    <context part_id="A1">
      <code_refs>
        <ref>src/core/agent-formats.ts:42</ref>
      </code_refs>
      <citations>
        <citation>Research finding about X</citation>
      </citations>
      <criteria>
        <criterion>Must support Y format</criterion>
      </criteria>
    </context>
  </inherited_context>
  <validation_gates>
    <gate part_id="A2">Condition that must be confirmed before execution</gate>
  </validation_gates>
  <reasoning>How the shape was detailed</reasoning>
</detailed_shape>`,
},
```

**1b. BreadboardOutput**

```typescript
export interface BreadboardPlace {
  id: string;          // "P1", "P2", etc.
  name: string;        // "Shape Phase", "Backend API"
  description: string;
}

export interface BreadboardAffordance {
  id: string;          // "N1", "U1", etc.
  placeId: string;     // which place it belongs to
  name: string;        // "validateJWT(token)"
  type: string;        // "interface" | "implementation"
  control: string;     // "call" | "observe" | "write" | "render" | "config"
  wiresOut: string[];  // ["N2", "P3"]
  returnsTo: string[]; // ["N1", "U5"]
}

export interface BreadboardOutput {
  places: BreadboardPlace[];
  affordances: BreadboardAffordance[];
  reasoning: string;
}
```

Parser:

```typescript
function parseBreadboard(node: XmlNode): BreadboardOutput {
  const reasoning = getText(findChild(node, 'reasoning')!) || '';

  const placesNode = findChild(node, 'places');
  const places: BreadboardPlace[] = placesNode
    ? findChildren(placesNode, 'place').map((p) => ({
        id: p.attributes?.id || '',
        name: getText(findChild(p, 'name')!) || '',
        description: getText(findChild(p, 'description')!) || '',
      }))
    : [];

  const affordancesNode = findChild(node, 'affordances');
  const affordances: BreadboardAffordance[] = affordancesNode
    ? findChildren(affordancesNode, 'affordance').map((a) => {
        const wiresOutNode = findChild(a, 'wires_out');
        const returnsToNode = findChild(a, 'returns_to');
        return {
          id: a.attributes?.id || '',
          placeId: getText(findChild(a, 'place_id')!) || '',
          name: getText(findChild(a, 'name')!) || '',
          type: getText(findChild(a, 'type')!) || 'implementation',
          control: getText(findChild(a, 'control')!) || 'call',
          wiresOut: wiresOutNode
            ? findChildren(wiresOutNode, 'wire').map(w => getText(w))
            : [],
          returnsTo: returnsToNode
            ? findChildren(returnsToNode, 'wire').map(w => getText(w))
            : [],
        };
      })
    : [];

  return { places, affordances, reasoning };
}
```

Context formatter:

```typescript
function breadboardToContext(output: BreadboardOutput): string {
  const lines: string[] = [];

  lines.push('## Places\n');
  for (const place of output.places) {
    lines.push(`[${place.id}] ${place.name}: ${place.description}`);
  }

  // Group affordances by place
  const byPlace = new Map<string, BreadboardAffordance[]>();
  for (const aff of output.affordances) {
    if (!byPlace.has(aff.placeId)) byPlace.set(aff.placeId, []);
    byPlace.get(aff.placeId)!.push(aff);
  }

  lines.push('\n## Affordances\n');
  for (const place of output.places) {
    const affs = byPlace.get(place.id) || [];
    if (affs.length === 0) continue;
    lines.push(`### ${place.id}: ${place.name}\n`);
    for (const aff of affs) {
      const wiresOut = aff.wiresOut.length > 0 ? ` → ${aff.wiresOut.join(', ')}` : '';
      const returnsTo = aff.returnsTo.length > 0 ? ` ← ${aff.returnsTo.join(', ')}` : '';
      lines.push(`[${aff.id}] ${aff.name} (${aff.type}, ${aff.control})${wiresOut}${returnsTo}`);
    }
    lines.push('');
  }

  if (output.reasoning) lines.push(`Reasoning: ${output.reasoning}`);
  return lines.join('\n');
}
```

Format registry entry:

```typescript
breadboard: {
  rootElement: 'breadboard',
  description: 'Breadboard with places, affordances, and wiring',
  parse: parseBreadboard,
  toContext: (o) => breadboardToContext(o as BreadboardOutput),
  schema: `<breadboard>
  <places>
    <place id="P1">
      <name>Module or boundary name</name>
      <description>What this place represents</description>
    </place>
  </places>
  <affordances>
    <affordance id="N1">
      <place_id>P1</place_id>
      <name>methodName() or component name</name>
      <type>interface|implementation</type>
      <control>call|observe|write|render|config</control>
      <wires_out>
        <wire>N2</wire>
      </wires_out>
      <returns_to>
        <wire>N3</wire>
      </returns_to>
    </affordance>
  </affordances>
  <reasoning>How parts were mapped into affordances and wiring</reasoning>
</breadboard>`,
},
```

---

### 2. Add specializations

**File:** `src/constants/specializations.ts`

Add two entries under the existing shaping specializations section:

```typescript
// ── Shaping specializations (V3) ──
'shape-detailer': {
  description: 'Elaborates selected shape into detailed parts with confidence markers, shared resource map, inherited context, and validation gates.',
  agentName: 'analyst', formatName: 'detailed_shape',
  model: 'opus',
  maxTurns: 15, skipPermissions: true,
  aliases: ['detailer', 'detail-shape'],
},
'breadboarder': {
  description: 'Maps detailed shape parts into interface and implementation affordances per module boundary with wiring diagram.',
  agentName: 'analyst', formatName: 'breadboard',
  model: 'opus',
  maxTurns: 15, skipPermissions: true,
  aliases: ['breadboard', 'board'],
},
```

Note: Both use `model: 'opus'` — detailing requires strong architectural reasoning, breadboarding requires mapping parts to concrete affordances with correct wiring topology.

---

### 3. Add prompts

**File:** `src/core/prompt-registry.ts`

**3a. Interfaces**

```typescript
export interface ShapeDetailingParams {
  selectedShape: string;  // AR5 as context (selected shape with all mechanisms resolved)
  enhancedBriefing: string;
  requirements: string;   // AR2 as context (for acceptance criteria inheritance)
}

export interface BreadboardingParams {
  detailedShape: string;  // AR6 as context
  requirements: string;   // AR2 as context (for traceability)
}
```

**3b. Shape detailing prompt**

```typescript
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
```

**3c. Breadboarding prompt**

```typescript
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
```

---

### 4. Add shape phase orchestration (V3 portion)

**File:** `src/cli.ts`

**Pre-existing bug fix:** V2 declares `const requirementsContext` twice in the same `case 'shape'` block (line 379 and line 455), causing `TS2451: Cannot redeclare block-scoped variable`. Fix by removing the second declaration at line 455 — the variable from line 379 is already in scope and holds the same value.

Extend the `case 'shape':` block (after V2's AG4+AG5+AG6 code) by appending the A6+A7 sequence. The V3 additions come after `selectedShape` is saved:

```typescript
  // ──── V3: AG7 (shape detailing) + AG8 (breadboarding) ────

  // --- AG7: Shape detailing ---
  console.log('\nDetailing shape...');

  // Build selected shape context from AR3 + AR5
  const selectedShapeData = finalShapes!.shapes.find(s => s.id === selectedShape.shapeId);
  const selectedShapeFullContext = selectedShapeData
    ? `Shape ${selectedShapeData.id}: ${selectedShapeData.title}\n` +
      selectedShapeData.parts.map(p => {
        const flag = p.flag ? ' ⚠️' : '';
        return `  [${p.id}] ${p.mechanism}${flag}`;
      }).join('\n')
    : parsedToContext('selected_shape', selectedShape);

  const { result: detailResult } = await runSpecializedAgent(
    'shape-detailer',
    shapeDetailingPrompt({
      selectedShape: selectedShapeFullContext,
      enhancedBriefing,
      requirements: requirementsContext,
    }),
    { sessionId, intentForDomainExtraction: intent },
  );
  const detailedShape = parseOutput<DetailedShapeOutput>('detailed_shape', detailResult.xml);

  await saveStructuredArtifact(sessionId, 'analysis', 'detailed-shape', 'detailed_shape', detailedShape);

  console.log(`  Detailed ${detailedShape.parts.length} parts:`);
  for (const part of detailedShape.parts) {
    console.log(`    [${part.id}] ${part.mechanism.slice(0, 60)}... (${part.confidence})`);
  }
  if (detailedShape.sharedResources.length > 0) {
    console.log(`  Shared resources: ${detailedShape.sharedResources.length}`);
  }
  if (detailedShape.validationGates.length > 0) {
    console.log(`  Validation gates: ${detailedShape.validationGates.length}`);
  }

  // --- AG8: Breadboarding ---
  console.log('\nBreadboarding...');
  const detailedShapeContext = parsedToContext('detailed_shape', detailedShape);

  const { result: boardResult } = await runSpecializedAgent(
    'breadboarder',
    breadboardingPrompt({
      detailedShape: detailedShapeContext,
      requirements: requirementsContext,
    }),
    { sessionId, intentForDomainExtraction: intent },
  );
  const breadboard = parseOutput<BreadboardOutput>('breadboard', boardResult.xml);

  await saveStructuredArtifact(sessionId, 'analysis', 'breadboard', 'breadboard', breadboard);

  console.log(`  Places: ${breadboard.places.length}`);
  console.log(`  Affordances: ${breadboard.affordances.length}`);
  const interfaceCount = breadboard.affordances.filter(a => a.type === 'interface').length;
  const implCount = breadboard.affordances.filter(a => a.type === 'implementation').length;
  console.log(`    Interface: ${interfaceCount}, Implementation: ${implCount}`);
```

### 5. Add imports

**File:** `src/cli.ts`

Add to the existing import blocks:

```typescript
import {
  // ... existing V1/V2 imports ...
  shapeDetailingPrompt,
  breadboardingPrompt,
} from './core/prompt-registry.js';

import {
  // ... existing V1/V2 imports ...
  type DetailedShapeOutput,
  type BreadboardOutput,
} from './core/agent-formats.js';
```

---

## Verification

```bash
# 1. Build the project
bun run build

# 2. Run full pipeline (or resume from deepContext if prior phases cached)
orchestrator "Build a CLI tool for managing dotfiles across machines"

# 3. Verify detailed shape artifact
cat sessions/{id}/artifacts/detailed-shape.txt
# Expected: Parts with confidence markers (confirmed/proposed),
# shared resource map, inherited context, validation gates

# 4. Verify breadboard artifact
cat sessions/{id}/artifacts/breadboard.txt
# Expected: Places with IDs, affordances grouped by place,
# each with wires_out and returns_to

# 5. Verify detailed shape has confidence markers
# Expected: Every part has confidence = "confirmed" or "proposed"
# Every "confirmed" part has a citation

# 6. Verify breadboard covers all parts
# Expected: Every part ID from AR6 appears in at least one affordance

# 7. Verify pipeline continues to next phase without errors
```

---

## Files Changed Summary

| File | Change |
|------|--------|
| `src/core/agent-formats.ts` | Add 2 output types (`DetailedShapeOutput`, `BreadboardOutput`), 2 parsers, 2 context formatters, 2 format registry entries |
| `src/constants/specializations.ts` | Add 2 specializations: `shape-detailer`, `breadboarder` |
| `src/core/prompt-registry.ts` | Add 2 interfaces, 2 prompt functions (`shapeDetailingPrompt`, `breadboardingPrompt`) |
| `src/cli.ts` | Fix duplicate `const requirementsContext` (remove line 455 redeclaration), extend `case 'shape':` block with AG7+AG8 sequence, add imports |

---

## Key Design Decisions

1. **Both agents use `model: 'opus'`.** Shape detailing makes architectural decisions that determine execution quality — cheap models produce vague mechanisms. Breadboarding requires mapping abstract parts to concrete components with correct wiring topology — this is structural reasoning that benefits from Opus.

2. **Shape detailer receives requirements (AR2) alongside selected shape (AR5).** Requirements provide acceptance criteria that get inherited into per-part context. Without this, executors downstream would need to re-derive criteria from raw requirements.

3. **Breadboarder receives requirements (AR2) for traceability.** Requirements ensure the breadboard covers all R's — every requirement should be traceable to at least one affordance. This enables V4's slicer to verify requirement coverage per slice.

4. **AR6 preserves original part IDs from the shape.** Part IDs (A1, A2, etc.) flow through from AR3 → AR5 → AR6 → AR7. This traceability chain lets downstream consumers (slicer, big picture) trace any affordance back to the original shape decision.

5. **Breadboard uses the same affordance taxonomy as the skill prompt.** Interface affordances (observable boundaries) and implementation affordances (internal components) mirror the breadboarding methodology. For backend work, "UI affordances" become "interface affordances" — things callers interact with.

6. **Detailed shape context is built fresh from AR3 + AR5.** The shape detailer needs the full shape parts (from AR3's shapes) filtered to the selected shape (from AR5). The V2 code already constructs `selectedShapeFullContext` for spike resolution — V3 reuses the same pattern.

7. **No refinement loop for V3.** Unlike V1 (distinctness loop) and V2 (evidence audit), V3 runs AG7 → AG8 sequentially without evaluation. The quality gate is downstream: V4's slicer will reveal if the breadboard has gaps (unconnected affordances, missing wiring). Adding an evaluator here would add cost without clear benefit — breadboard quality is best validated structurally by consumption.
