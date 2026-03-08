# V1: Session Summary Files — Per-Slice Plan

**Slice:** V1 (of 2)
**Parts:** C1.1–C1.7
**Demo:** Run orchestrator on a completed session. After synthesize, console prints "=== Summarize Phase ===" and progress. `sessions/{id}/summary/` appears with README.md (with planned-vs-built table), decisions.md, timeline.md, gaps.md (with real next steps), and modules/*.md (with module connections).

**R coverage after V1:** R3 (architecture), R4 (planned vs built), R5 (what's next), R6 (generic)

---

## Step 1: Add `'summarize'` to the phase system

Three files maintain the phase ordering. All three need `'summarize'` inserted after `'synthesize'`.

| # | File | Line | Change |
|---|------|------|--------|
| 1a | `src/types/state.ts:13-14` | Phase union | Add `\| 'summarize'` after `'synthesize'` |
| 1b | `src/cli.ts:182` | `phaseOrder` array | Insert `'summarize'` after `'synthesize'` |
| 1c | `src/core/state.ts:113` | `canProceedToPhase()` array | Insert `'summarize'` after `'synthesize'` |
| 1d | `src/core/state.ts:125` | `getNextPhase()` array | Insert `'summarize'` after `'synthesize'` |

**Verify:** `bun run test` — any tests that hardcode phase order should still pass (state tests use the Phase type, not a literal list).

---

## Step 2: Add `case 'summarize'` block in cli.ts

Insert between `case 'synthesize'` (ends line 1049) and `case 'verify'` (line 1051). The block calls the existing `runSummarize()` from `commands/summarize.ts`.

**What it does (N2):**

```
case 'summarize': {
  console.log('=== Summarize Phase ===\n');
  await stateManager.startPhase('summarize');
  await createCheckpoint(sessionId, 'summarize', 'started');

  console.log('Generating session summary...');
  const { analysis } = await runSummarize(sessionId);

  console.log(`Summary written to: sessions/${sessionId}/summary/`);

  await stateManager.completePhase('summarize');
  await createCheckpoint(sessionId, 'summarize', 'ended');
  break;
}
```

**Imports needed:** Add `import { runSummarize } from './commands/summarize.js';` to cli.ts.

**Why `runSummarize()`:** It already wires the full N3→N4→N5→N6→N7 chain (analyzeSession → extractDecisions → decomposeIntoModules → generateSummary → writeSummaryFiles). Returns `{ analysis, decisions, modules }` — V2 will use `analysis` to feed `buildDocPrompt()`.

**Wires to future V2:** The returned `analysis` is passed to `buildDocPrompt()` in V2. In V1, we capture it but don't use it beyond this block.

---

## Step 3: Fix module connections (closes C1.3 gap → R3)

The spike (spike-c1.3.md) found that `decomposeIntoModules()` never reads `PlanItem.prerequisites` — so modules have no connections. The data exists but is unused.

### 3a: Add `connections` field to `Module` interface

**File:** `src/core/summarization/module-decomposer.ts:15-22`

```typescript
export interface Module {
  name: string;
  purpose: string;
  implementation: string;
  keyChoices: string[];
  files: string[];
  relatedArtifacts: string[];
  connections: { target: string; reason: string }[];  // NEW
}
```

### 3b: Derive connections from `PlanItem.prerequisites`

**File:** `src/core/summarization/module-decomposer.ts` — in `decomposeIntoModules()`, after the module-building loop (after line 80, before line 82).

Logic:
1. Build a `planIdToModule: Map<string, string>` mapping each plan ID → module name
2. For each plan in `executionPlan.plans`, check its `prerequisites`
3. If a prerequisite's module differs from the current plan's module → add a connection `{ target: prerequisitModule, reason: "plan title depends on prereq title" }`
4. Deduplicate connections per module (same target → merge reasons)

```typescript
// Build plan→module map
const planToModule = new Map<string, string>();
for (const [groupName, planIds] of Object.entries(planGroups)) {
  for (const id of planIds) {
    planToModule.set(id, formatModuleName(groupName));
  }
}

// Derive cross-module connections from prerequisites
for (const mod of modules) {
  mod.connections = [];
}
const moduleByName = new Map(modules.map(m => [m.name, m]));

for (const plan of analysis.executionPlan!.plans) {
  const thisModule = planToModule.get(plan.id);
  if (!thisModule) continue;
  for (const prereqId of plan.prerequisites) {
    const prereqModule = planToModule.get(prereqId);
    if (prereqModule && prereqModule !== thisModule) {
      const mod = moduleByName.get(thisModule);
      if (mod && !mod.connections.some(c => c.target === prereqModule)) {
        const prereqPlan = analysis.executionPlan!.plans.find(p => p.id === prereqId);
        mod.connections.push({
          target: prereqModule,
          reason: `${plan.title} depends on ${prereqPlan?.title ?? prereqId}`,
        });
      }
    }
  }
}
```

### 3c: Initialize `connections: []` in `createSingleModuleFallback()`

**File:** `src/core/summarization/module-decomposer.ts:202-211` — add `connections: []` to the returned module.

### 3d: Render connections in `generateModuleContent()`

**File:** `src/core/summarization/summary-writer.ts` — in `generateModuleContent()`, after the "Related Artifacts" section (around line 398):

```typescript
// Module connections
if (module.connections.length > 0) {
  lines.push('## Dependencies');
  lines.push('');
  for (const conn of module.connections) {
    lines.push(`- **${conn.target}** — ${conn.reason}`);
  }
  lines.push('');
}
```

---

## Step 4: Fix planned-vs-built table (closes C1.4 gap → R4)

The spike (spike-c1.4.md) found that `generateReadme()` only shows "What Was Delivered" (completed titles). The execution plan + results are both in `SessionAnalysis` and share a joinable ID.

**File:** `src/core/summarization/summary-writer.ts` — in `generateReadme()`, replace the "What Was Delivered" section (lines 102-110) with a planned-vs-built table.

### 4a: Build the status lookup

```typescript
// Build plan status lookup from execution results
const planStatusMap = new Map<string, string>();
if (analysis.executionResult) {
  for (const wave of analysis.executionResult.waves) {
    for (const pr of wave.planResults) {
      planStatusMap.set(pr.planId, pr.status);
    }
  }
}
```

### 4b: Render the planned-vs-built table

Replace the "What Was Delivered" section with:

```typescript
// Planned vs Built
if (analysis.executionPlan && analysis.executionPlan.plans.length > 0) {
  lines.push('## Planned vs Built');
  lines.push('');
  lines.push('| Status | Plan | Description |');
  lines.push('|--------|------|-------------|');
  for (const plan of analysis.executionPlan.plans) {
    const status = planStatusMap.get(plan.id);
    const marker = status === 'completed' ? '✓' : status === 'failed' ? '✗' : status === 'skipped' ? '○' : '—';
    const desc = plan.description.length > 80
      ? plan.description.slice(0, 77) + '...'
      : plan.description;
    lines.push(`| ${marker} | ${plan.title} | ${desc} |`);
  }
  lines.push('');
}
```

The `—` marker covers plans that exist in the plan but never appeared in execution results (never reached).

---

## Step 5: Enrich gaps.md with plan descriptions (strengthens R5)

Currently `gaps.md` lists `"Plan Title (status)"` — just a title. The consumer doesn't know what the plan was supposed to do or what to do next.

**File:** `src/core/summarization/session-analyzer.ts:108-117` — change gap collection to include description.

Currently:
```typescript
gaps.push(`${plan.title} (${plan.status})`);
```

Change to:
```typescript
gaps.push(`**${plan.title}** (${plan.status}) — ${plan.description}`);
```

Also in `generateGaps()` (`summary-writer.ts:263-271`): after the "Incomplete Items" list, add plans that were in the execution plan but never ran:

```typescript
// Plans that never reached execution
if (analysis.executionPlan) {
  const executedIds = new Set<string>();
  if (analysis.executionResult) {
    for (const wave of analysis.executionResult.waves) {
      for (const pr of wave.planResults) {
        executedIds.add(pr.planId);
      }
    }
  }
  const unexecuted = analysis.executionPlan.plans.filter(p => !executedIds.has(p.id));
  if (unexecuted.length > 0) {
    lines.push('## Never Executed');
    lines.push('');
    lines.push('These plans were in the execution plan but never reached execution:');
    lines.push('');
    for (const plan of unexecuted) {
      lines.push(`- **${plan.title}** — ${plan.description}`);
    }
    lines.push('');
  }
}
```

---

## Step 6: Tests

### 6a: State phase tests
Verify `getNextPhase('synthesize')` returns `'summarize'` and `getNextPhase('summarize')` returns `'verify'`. Check existing state tests — they may need the new phase value.

### 6b: Module connections test
Test that `decomposeIntoModules()` populates `connections` when plans have cross-module prerequisites:
- Two plans in different keyword groups (e.g., "Setup project" → setup group, "Database schema" → database group)
- Database plan has `prerequisites: ['p1']` (the setup plan)
- Assert: database module has `connections: [{ target: 'Setup', reason: '...' }]`

### 6c: Planned-vs-built table test
Test that `generateReadme()` renders a markdown table with ✓/✗/○/— markers for each plan item.

### 6d: Gaps enrichment test
Test that `generateGaps()` includes "Never Executed" section when plans exist but have no corresponding execution records.

---

## Affordance ↔ Code Summary

| # | Affordance | Existing? | Code Location | Step |
|---|------------|-----------|---------------|------|
| N1 | `phaseOrder` includes `'summarize'` | **modify** | `src/cli.ts:182` | 1b |
| N2 | `case 'summarize'` block | **new** | `src/cli.ts` — after line 1049 | 2 |
| N11 | `startPhase('summarize')` / `completePhase('summarize')` | **existing** | `src/core/state.ts:29-98` | 1a-d (type addition) |
| N3 | `analyzeSession(sessionId)` | **existing** | `src/core/summarization/session-analyzer.ts` | — |
| N4 | `extractDecisions(sessionId, analysis)` | **existing** | `src/core/summarization/decision-extractor.ts` | — |
| N5 | `decomposeIntoModules(sessionId, analysis)` | **modify** | `src/core/summarization/module-decomposer.ts` | 3 |
| N6 | `generateSummary(...)` | **existing** | `src/core/summarization/summary-writer.ts:23-36` | — |
| N7 | `writeSummaryFiles(...)` | **existing** | `src/core/summarization/summary-writer.ts:41-63` | — |
| U1 | console: "=== Summarize Phase ===" | **new** | cli.ts case block | 2 |
| U2 | console: progress | **new** | cli.ts case block | 2 |
| U4 | `summary/README.md` (with planned-vs-built) | **modify** | `summary-writer.ts:68-139` | 4 |
| U5 | `summary/decisions.md` | **existing** | — | — |
| U6 | `summary/timeline.md` | **existing** | — | — |
| U7 | `summary/gaps.md` (with descriptions + never-executed) | **modify** | `summary-writer.ts:255-304`, `session-analyzer.ts:108-117` | 5 |
| U8 | `summary/modules/*.md` (with connections) | **modify** | `summary-writer.ts:323-401` | 3d |

---

## Wires to V2

N2 wires to → N8 (`buildDocPrompt`), and N3 returns to → N8. In V1, these wires are dead — the `case 'summarize'` block only runs the summary pipeline. V2 will add N8–N10 (C1.8–C1.10) after the `runSummarize()` call, using the returned `analysis` to build the doc prompt.

---

## V1 Slice Diagram

```mermaid
flowchart TB
    subgraph P2["P2: Session Storage"]
        S3["S3: state.xml"]
        S4["S4: artifacts/"]
    end

    subgraph P1_1["P1.1: Summarize Phase"]
        N1["N1: phaseOrder + 'summarize'"]
        N2["N2: case 'summarize'"]
        N11["N11: startPhase / completePhase"]

        subgraph summaryFlow["C1.1–C1.6: Session Summary"]
            N3["N3: analyzeSession()"]
            N4["N4: extractDecisions()"]
            N5["N5: decomposeIntoModules()"]
            N6["N6: generateSummary()"]
            N7["N7: writeSummaryFiles()"]
        end

        subgraph docsFlow["C1.8–C1.10: Project Docs"]
            N8["N8: buildDocPrompt()"]
            N9["N9: runWrite('documenter')"]
            N10["N10: writeProjectDocs()"]
        end

        U1["U1: phase header"]
        U2["U2: summary progress"]
        U3["U3: docs progress"]
    end

    subgraph P3["P3: Summary Output"]
        U4["U4: README.md"]
        U5["U5: decisions.md"]
        U6["U6: timeline.md"]
        U7["U7: gaps.md"]
        U8["U8: modules/*.md"]
    end

    subgraph P4["P4: Project Output"]
        U9["U9: README.md"]
        U10["U10: ARCHITECTURE.md"]
        U11["U11: STATUS.md"]
    end

    N1 --> N2
    N2 --> N11
    N2 --> N3

    S4 -.-> N3
    S4 -.-> N4
    S4 -.-> N5

    N3 -.-> N4
    N3 -.-> N5
    N3 -.-> N6
    N4 -.-> N6
    N5 -.-> N6
    N6 -.-> N7

    N7 --> U4
    N7 --> U5
    N7 --> U6
    N7 --> U7
    N7 --> U8

    N11 --> S3
    N7 -.-> U2

    %% V1 (this slice) = green
    classDef thisSlice fill:#90EE90,stroke:#228B22,color:#000
    %% Future (V2) = dashed transparent
    classDef future fill:none,stroke:#ddd,color:#bbb,stroke-dasharray:3 3
    %% Stores
    classDef store fill:#e6e6fa,stroke:#9370db,color:#000

    class N1,N2,N11,N3,N4,N5,N6,N7,U1,U2,U4,U5,U6,U7,U8 thisSlice
    class N8,N9,N10,U3,U9,U10,U11 future
    class S3,S4 store
```
