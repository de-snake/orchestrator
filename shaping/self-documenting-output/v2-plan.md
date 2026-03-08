# V2: Project Docs for Consumer — Per-Slice Plan

**Slice:** V2 (of 2)
**Parts:** C1.8–C1.10
**Demo:** After V1's summary completes, the summarize phase continues. Console prints "Generating project documentation...". `sessions/{id}/output/` gets README.md (install + run + usage), ARCHITECTURE.md (module map + data model + connections), STATUS.md (working code vs placeholders vs next steps). Open the output directory cold — you can orient yourself.

**R coverage after V2:** R0 (self-sufficient), R1 (install/run), R2 (working vs placeholder), R3 (architecture), R4 (planned vs built), R5 (what's next), R6 (generic) — all Rs covered.

**Depends on:** V1 complete (phase wiring, `runSummarize()` returning `analysis`)

---

## Step 1: Register `documenter` specialization (N12)

**File:** `src/constants/specializations.ts` — add new entry in the "Writer specializations" section (after `synthesis`, before line 242).

```typescript
documenter: {
  description: 'Generates project-level documentation (README, ARCHITECTURE, STATUS) from session analysis and execution outputs.',
  agentName: 'writer', formatName: 'project-docs',
  model: 'sonnet',
  maxTurns: 100, skipPermissions: true,
  aliases: ['project-docs', 'doc-gen', 'document', 'project-documentation'],
},
```

**Why writer family:** The documenter reads analysis data and writes prose — same pattern as `synthesis` and `briefing`. No code tools needed (analyst family would also work, but writer is the correct semantic fit since output is prose files).

---

## Step 2: Create `project-docs` format parser (N14)

**File:** `src/core/agent-formats.ts` — add a new format entry.

The documenter agent outputs three files in a structured format. The format parser extracts them.

### 2a: Define the output type

```typescript
export interface ProjectDocsOutput {
  readme: string;
  architecture: string;
  status: string;
}
```

### 2b: Add format parser

The agent is instructed to output files delimited by `<file name="README.md">...</file>` tags. The parser extracts each file's content.

```typescript
function parseProjectDocs(text: string): ProjectDocsOutput {
  const extractFile = (name: string): string => {
    const regex = new RegExp(`<file\\s+name="${name}"[^>]*>([\\s\\S]*?)</file>`, 'i');
    const match = text.match(regex);
    return match ? match[1].trim() : '';
  };

  return {
    readme: extractFile('README.md'),
    architecture: extractFile('ARCHITECTURE.md'),
    status: extractFile('STATUS.md'),
  };
}
```

### 2c: Register in format registry

Add `'project-docs'` to the format dispatch in the existing format resolution logic (wherever formats are registered — likely in `agent-formats.ts` or a format registry).

---

## Step 3: Create `projectDocsPrompt()` builder (N13)

**File:** `src/core/prompt-registry.ts` — add a new prompt builder function.

The prompt gives the documenter agent everything it needs: session analysis, execution plan, execution results, module decomposition, and decisions. It instructs the agent to write three files.

```typescript
export function projectDocsPrompt(params: {
  analysis: SessionAnalysis;
  executionPlan: ExecutionPlanOutput;
  executionResult: ExecutionResult;
  modules: Module[];
  decisions: Decision[];
}): string {
  const { analysis, executionPlan, executionResult, modules, decisions } = params;

  // Build planned-vs-built summary
  const planStatusMap = new Map<string, string>();
  for (const wave of executionResult.waves) {
    for (const pr of wave.planResults) {
      planStatusMap.set(pr.planId, pr.status);
    }
  }
  const planStatusLines = executionPlan.plans.map(p => {
    const status = planStatusMap.get(p.id) ?? 'not-reached';
    return `- [${status}] ${p.title}: ${p.description}`;
  }).join('\n');

  // Build module summary
  const moduleSummary = modules.map(m => {
    const deps = m.connections.length > 0
      ? ` (depends on: ${m.connections.map(c => c.target).join(', ')})`
      : '';
    return `- ${m.name}${deps}: ${m.purpose}`;
  }).join('\n');

  // Build decisions summary
  const decisionSummary = decisions.map(d =>
    `- ${d.title}: ${d.choice}`
  ).join('\n');

  return `You are a technical documentation writer. Your job is to produce project-level documentation that lets a new developer pick up this codebase and understand it without external help.

You will write three files. Output each inside <file name="FILENAME">...</file> tags.

## Context

### Original Request
${analysis.request.original}

### Refined Intent
${analysis.request.refined}

### Execution Plan Summary
${executionPlan.summary}

### Plan Items (with execution status)
${planStatusLines}

### Modules
${moduleSummary}

### Key Decisions
${decisionSummary}

## Files To Write

### README.md
A project README for someone who just cloned this repo. Include:
- What this project does (1-2 sentences)
- Prerequisites (runtime, dependencies)
- How to install and run
- How to run tests (if applicable)
- Brief usage examples
- Link to ARCHITECTURE.md and STATUS.md for more detail

Do NOT include session metadata, costs, or orchestrator internals. This is a project README, not a session report.

### ARCHITECTURE.md
A technical architecture document. Include:
- High-level overview (what the system does, key design choices)
- Module map (list each module, its purpose, and how modules connect)
- Data model (entities, relationships, storage) — infer from execution outputs and plan descriptions
- Key patterns and conventions used

### STATUS.md
An honest status report. Include:
- What is working and complete (✓ items from execution)
- What is a stub or placeholder (look for items that "completed" but have minimal implementation)
- What failed or was never reached (✗ and — items)
- Recommended next steps (prioritized)
- Known limitations

Be honest about completeness. A developer reading this should know exactly what they're getting.

## Output Format

<file name="README.md">
(content here)
</file>

<file name="ARCHITECTURE.md">
(content here)
</file>

<file name="STATUS.md">
(content here)
</file>`;
}
```

### 3b: Register prompt in specialization system

**File:** `src/core/prompt-registry.ts` — add `'documenter'` to the prompt registration map so the specialization can find its prompt builder. (Follow the existing pattern used by other specializations with custom prompts.)

---

## Step 4: Create `buildDocPrompt()` (N8)

**File:** `src/core/summarization/doc-builder.ts` (new file)

This is a thin wrapper that takes V1's outputs and calls the prompt builder:

```typescript
import { projectDocsPrompt } from '../prompt-registry.js';
import type { SessionAnalysis } from './session-analyzer.js';
import type { Decision } from './decision-extractor.js';
import type { Module } from './module-decomposer.js';

export function buildDocPrompt(
  analysis: SessionAnalysis,
  decisions: Decision[],
  modules: Module[],
): string {
  return projectDocsPrompt({
    analysis,
    executionPlan: analysis.executionPlan!,
    executionResult: analysis.executionResult!,
    modules,
    decisions,
  });
}
```

---

## Step 5: Create `writeProjectDocs()` (N10)

**File:** `src/core/summarization/doc-builder.ts` (same file as step 4)

Parses the documenter agent's output and writes files to the output directory:

```typescript
import { mkdir, writeFile } from 'fs/promises';
import { join } from 'path';
import { getSessionPath } from '../session.js';

export interface ProjectDocsOutput {
  readme: string;
  architecture: string;
  status: string;
}

export function parseProjectDocs(text: string): ProjectDocsOutput {
  const extractFile = (name: string): string => {
    const regex = new RegExp(`<file\\s+name="${name}"[^>]*>([\\s\\S]*?)</file>`, 'i');
    const match = text.match(regex);
    return match ? match[1].trim() : '';
  };
  return {
    readme: extractFile('README.md'),
    architecture: extractFile('ARCHITECTURE.md'),
    status: extractFile('STATUS.md'),
  };
}

export async function writeProjectDocs(
  sessionId: string,
  docs: ProjectDocsOutput,
): Promise<void> {
  const outputDir = join(getSessionPath(sessionId), 'output');
  await mkdir(outputDir, { recursive: true });

  if (docs.readme) await writeFile(join(outputDir, 'README.md'), docs.readme, 'utf-8');
  if (docs.architecture) await writeFile(join(outputDir, 'ARCHITECTURE.md'), docs.architecture, 'utf-8');
  if (docs.status) await writeFile(join(outputDir, 'STATUS.md'), docs.status, 'utf-8');
}
```

---

## Step 6: Wire into `case 'summarize'` block (N2 update)

**File:** `src/cli.ts` — extend the V1 case block to add doc generation after `runSummarize()`.

The V1 block ends with the summary pipeline. V2 adds:

```typescript
case 'summarize': {
  console.log('=== Summarize Phase ===\n');
  await stateManager.startPhase('summarize');
  await createCheckpoint(sessionId, 'summarize', 'started');

  // V1: Session summary pipeline
  console.log('Generating session summary...');
  const { analysis, decisions, modules } = await runSummarize(sessionId);
  console.log(`Summary written to: sessions/${sessionId}/summary/`);

  // V2: Project documentation agent
  if (analysis.executionPlan && analysis.executionResult) {
    console.log('\nGenerating project documentation...');
    const docPrompt = buildDocPrompt(analysis, decisions, modules);
    const docResult = await runWrite(docPrompt, sessionId, 'writer', 'documenter');
    const docs = parseProjectDocs(docResult.text);
    await writeProjectDocs(sessionId, docs);
    console.log(`Project docs written to: sessions/${sessionId}/output/`);
  }

  await stateManager.completePhase('summarize');
  await createCheckpoint(sessionId, 'summarize', 'ended');
  break;
}
```

**Imports needed in cli.ts:**
- `import { buildDocPrompt, parseProjectDocs, writeProjectDocs } from './core/summarization/doc-builder.js';`

**Guard:** The `if (analysis.executionPlan && analysis.executionResult)` guard ensures the doc agent only runs when there's actual execution data to document. Sessions that failed before execution still get V1 summary files.

---

## Step 7: Tests

### 7a: Format parser test
Test `parseProjectDocs()` extracts three files from `<file>` tags. Test edge cases: missing file, empty content, extra whitespace.

### 7b: Prompt builder test
Test `projectDocsPrompt()` includes plan status lines, module connections, and decision summaries in the output string.

### 7c: Write test
Test `writeProjectDocs()` creates the output directory and writes README.md, ARCHITECTURE.md, STATUS.md with correct content.

### 7d: Integration guard test
Test that the `case 'summarize'` block skips doc generation when `executionPlan` or `executionResult` is missing (e.g., session failed during context phase).

---

## Affordance ↔ Code Summary

| # | Affordance | Status | Code Location | Step |
|---|------------|--------|---------------|------|
| N12 | `documenter` specialization entry | **new** | `src/constants/specializations.ts` | 1 |
| N14 | `project-docs` format parser | **new** | `src/core/summarization/doc-builder.ts` | 5 (2 merged into 5) |
| N13 | `projectDocsPrompt()` builder | **new** | `src/core/prompt-registry.ts` | 3 |
| N8 | `buildDocPrompt(analysis, decisions, modules)` | **new** | `src/core/summarization/doc-builder.ts` | 4 |
| N9 | `runWrite(docPrompt, sessionId, 'writer', 'documenter')` | **existing** | `src/commands/write.ts` (reuse) | 6 (just a call) |
| N10 | `writeProjectDocs(sessionId, docs)` | **new** | `src/core/summarization/doc-builder.ts` | 5 |
| U3 | console: "Generating project documentation..." | **new** | cli.ts case block | 6 |
| U9 | `output/README.md` | **new** (written by N10) | — | 5 |
| U10 | `output/ARCHITECTURE.md` | **new** (written by N10) | — | 5 |
| U11 | `output/STATUS.md` | **new** (written by N10) | — | 5 |

---

## V2 Slice Diagram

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

    subgraph config["CONFIG"]
        N12["N12: documenter spec"]
        N13["N13: projectDocsPrompt()"]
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
    N2 --> N8

    S4 -.-> N3
    S4 -.-> N4
    S4 -.-> N5
    S4 -.-> N8

    N3 -.-> N4
    N3 -.-> N5
    N3 -.-> N6
    N3 -.-> N8
    N4 -.-> N6
    N5 -.-> N6
    N6 -.-> N7

    N7 --> U4
    N7 --> U5
    N7 --> U6
    N7 --> U7
    N7 --> U8

    N12 -.-> N9
    N13 -.-> N8

    N8 -.-> N9
    N9 -.-> N10

    N10 --> U9
    N10 --> U10
    N10 --> U11

    N11 --> S3
    N7 -.-> U2
    N10 -.-> U3

    %% V2 (this slice) = blue
    classDef thisSlice fill:#87CEEB,stroke:#4682B4,color:#000
    %% Already built (V1) = grey
    classDef built fill:#d3d3d3,stroke:#808080,color:#000
    %% Stores
    classDef store fill:#e6e6fa,stroke:#9370db,color:#000
    %% Config
    classDef configNode fill:#fffacd,stroke:#daa520,color:#000

    class N8,N9,N10,N12,N13,U3,U9,U10,U11 thisSlice
    class N1,N2,N11,N3,N4,N5,N6,N7,U1,U2,U4,U5,U6,U7,U8 built
    class S3,S4 store
    class N12,N13 configNode
```
