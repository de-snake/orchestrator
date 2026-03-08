# Self-Documenting Output — Breadboard

## Shape Reference

**Selected shape: C** — Summarize phase: session summary pipeline + project documentation agent.

| Part | Mechanism |
|------|-----------|
| C1.1–C1.6 | Session summary: `analyzeSession()` → `extractDecisions()` → `decomposeIntoModules()` → `generateSummary()` → writes to `sessions/{id}/summary/` |
| C1.7 | Phase wiring: `case 'summarize'` runs pipeline then documenter |
| C1.8–C1.10 | Documentation agent: `buildDocPrompt()` → `runWrite('documenter')` → writes README.md, ARCHITECTURE.md, STATUS.md into `sessions/{id}/output/` |

---

## Places

| # | Place | Description |
|---|-------|-------------|
| P1 | Orchestrator Pipeline | `cli.ts` orchestrate() — the phase loop |
| P1.1 | Summarize Phase | New `case 'summarize'` block after `synthesize`, before `verify` |
| P2 | Session Storage | Existing `sessions/{id}/` on disk (artifacts/, state.xml) |
| P3 | Summary Output | `sessions/{id}/summary/` — operator-facing session docs |
| P4 | Project Output | `sessions/{id}/output/` — consumer-facing project docs |

---

## UI Affordances

| # | Place | Component | Affordance | Control | Wires Out | Returns To |
|---|-------|-----------|------------|---------|-----------|------------|
| U1 | P1.1 | cli | console: "=== Summarize Phase ===" | render | — | — |
| U2 | P1.1 | cli | console: summary progress ("Generating session summary...") | render | — | — |
| U3 | P1.1 | cli | console: docs progress ("Generating project documentation...") | render | — | — |
| U4 | P3 | — | README.md (session overview) | file | — | — |
| U5 | P3 | — | decisions.md | file | — | — |
| U6 | P3 | — | timeline.md | file | — | — |
| U7 | P3 | — | gaps.md | file | — | — |
| U8 | P3 | — | modules/*.md | file | — | — |
| U9 | P4 | — | README.md (project setup + usage) | file | — | — |
| U10 | P4 | — | ARCHITECTURE.md (module map + data model) | file | — | — |
| U11 | P4 | — | STATUS.md (done vs placeholder vs next) | file | — | — |

---

## Code Affordances

| # | Place | Component | Affordance | Control | Wires Out | Returns To |
|---|-------|-----------|------------|---------|-----------|------------|
| N1 | P1 | cli.ts | `phaseOrder` includes `'summarize'` after `'synthesize'` | config | — | → N2 |
| N2 | P1.1 | cli.ts | `case 'summarize'` block | handler | → N3, → N8 | — |
| N3 | P1.1 | session-analyzer | `analyzeSession(sessionId)` | call | — | → N4, → N5, → N6, → N8 |
| N4 | P1.1 | decision-extractor | `extractDecisions(sessionId, analysis)` | call | — | → N6 |
| N5 | P1.1 | module-decomposer | `decomposeIntoModules(sessionId, analysis)` | call | — | → N6 |
| N6 | P1.1 | summary-writer | `generateSummary(sessionId, analysis, decisions, modules)` | call | — | → N7 |
| N7 | P1.1 | summary-writer | `writeSummaryFiles(sessionId, files)` | call | → S1 | → U2 |
| N8 | P1.1 | cli.ts | `buildDocPrompt(analysis, artifacts)` | call | — | → N9 |
| N9 | P1.1 | commands/write | `runWrite(docPrompt, sessionId, 'project-docs', 'documenter')` | call | — | → N10 |
| N10 | P1.1 | cli.ts | `writeProjectDocs(outputDir, result)` | call | → S2 | → U3 |
| N11 | P1.1 | stateManager | `startPhase('summarize')` / `endPhase('summarize')` | call | → S3 | — |
| N12 | — | specializations.ts | `documenter` entry in `SPECIALIZATION_REGISTRY` | config | — | → N9 |
| N13 | — | prompt-registry.ts | `projectDocsPrompt()` builder | config | — | → N8 |
| N14 | — | agent-formats.ts | `project-docs` format parser | config | — | → N9 |

---

## Data Stores

| # | Place | Store | Description |
|---|-------|-------|-------------|
| S1 | P3 | `summary/` | Written by N7 — session summary files |
| S2 | P4 | `output/` | Written by N10 — project doc files |
| S3 | P2 | `state.xml` | Phase status tracking |
| S4 | P2 | `artifacts/` | Read by N3, N4, N5, N8 — existing session artifacts |

Store wiring:
- S1 → U4, U5, U6, U7, U8 (consumer reads summary files)
- S2 → U9, U10, U11 (consumer reads project docs)
- S4 → N3, N4, N5, N8 (summarization + doc builder read artifacts)
- S3 ← N11 (phase tracking writes)

---

## Mermaid

```mermaid
flowchart TB
    subgraph P2["P2: Session Storage"]
        S3["S3: state.xml"]
        S4["S4: artifacts/"]
    end

    subgraph P1["P1: Orchestrator Pipeline"]
        N1["N1: phaseOrder includes 'summarize'"]

        subgraph P1_1["P1.1: Summarize Phase"]
            N2["N2: case 'summarize'"]
            N11["N11: startPhase / endPhase"]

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

            U1["U1: === Summarize Phase ==="]
            U2["U2: summary progress"]
            U3["U3: docs progress"]
        end
    end

    subgraph config["CONFIG (not a place)"]
        N12["N12: documenter specialization"]
        N13["N13: projectDocsPrompt()"]
        N14["N14: project-docs format"]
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

    %% Phase entry
    N1 --> N2
    N2 --> N11
    N2 --> N3
    N2 --> N8

    %% Read from storage
    S4 -.-> N3
    S4 -.-> N4
    S4 -.-> N5
    S4 -.-> N8

    %% Summary data flow
    N3 -.-> N4
    N3 -.-> N5
    N3 -.-> N6
    N3 -.-> N8
    N4 -.-> N6
    N5 -.-> N6
    N6 -.-> N7

    %% Summary writes
    N7 --> U4
    N7 --> U5
    N7 --> U6
    N7 --> U7
    N7 --> U8

    %% Docs config
    N12 -.-> N9
    N13 -.-> N8
    N14 -.-> N9

    %% Docs data flow
    N8 -.-> N9
    N9 -.-> N10

    %% Docs writes
    N10 --> U9
    N10 --> U10
    N10 --> U11

    %% State writes
    N11 --> S3

    %% Console
    N7 -.-> U2
    N10 -.-> U3

    classDef ui fill:#ffb6c1,stroke:#d87093,color:#000
    classDef nonui fill:#d3d3d3,stroke:#808080,color:#000
    classDef store fill:#e6e6fa,stroke:#9370db,color:#000
    classDef configNode fill:#fffacd,stroke:#daa520,color:#000

    class U1,U2,U3,U4,U5,U6,U7,U8,U9,U10,U11 ui
    class N1,N2,N3,N4,N5,N6,N7,N8,N9,N10,N11 nonui
    class N12,N13,N14 configNode
    class S3,S4 store
```

**Legend:**
- **Pink nodes (U)** = UI affordances (files the consumer reads, console output)
- **Grey nodes (N)** = Code affordances (functions, LLM calls)
- **Lavender nodes (S)** = Data stores (filesystem locations)
- **Yellow nodes (N12–N14)** = Config affordances (registrations, not runtime)
- **Solid lines** = Wires Out (writes to disk)
- **Dashed lines** = Returns To (data flow between functions, reads from storage)

---

## Slicing

### Slice Summary

| # | Slice | Parts | Affordances | Demo |
|---|-------|-------|-------------|------|
| V1 | Session summary files | C1.1–C1.7 | N1–N7, N11, U1, U2, U4–U8 | "Run orchestrator → `summary/` appears with README, decisions, timeline, gaps, modules" |
| V2 | Project docs for consumer | C1.8–C1.10 | N8–N10, N12–N14, U3, U9–U11 | "Run continues → `output/` has README (setup), ARCHITECTURE (modules), STATUS (done/stub/next)" |

### R coverage by slice

| | R0 | R1 | R2 | R3 | R4 | R5 | R6 |
|---|---|---|---|---|---|---|---|
| **after V1** | | | | ✅ | ✅ | ✅ | ✅ |
| **after V2** | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |

---

### V1: Session Summary Files

**Demo**: Run orchestrator on a completed session. After synthesize, console prints "=== Summarize Phase ===" and "Generating session summary...". `sessions/{id}/summary/` appears with README.md (with planned-vs-built table), decisions.md, timeline.md, gaps.md (with real next steps), and modules/*.md (with connection info).

| # | Place | Component | Affordance | Control | Wires Out | Returns To |
|---|-------|-----------|------------|---------|-----------|------------|
| N1 | P1 | cli.ts | `phaseOrder` includes `'summarize'` | config | — | → N2 |
| N2 | P1.1 | cli.ts | `case 'summarize'` block | handler | → N3, → N8 | — |
| N11 | P1.1 | stateManager | `startPhase('summarize')` / `endPhase('summarize')` | call | → S3 | — |
| N3 | P1.1 | session-analyzer | `analyzeSession(sessionId)` | call | — | → N4, → N5, → N6, → N8 |
| N4 | P1.1 | decision-extractor | `extractDecisions(sessionId, analysis)` | call | — | → N6 |
| N5 | P1.1 | module-decomposer | `decomposeIntoModules(sessionId, analysis)` | call | — | → N6 |
| N6 | P1.1 | summary-writer | `generateSummary(sessionId, analysis, decisions, modules)` | call | — | → N7 |
| N7 | P1.1 | summary-writer | `writeSummaryFiles(sessionId, files)` | call | → S1 | → U2 |
| U1 | P1.1 | cli | console: "=== Summarize Phase ===" | render | — | — |
| U2 | P1.1 | cli | console: "Generating session summary..." | render | — | — |
| U4 | P3 | — | README.md (session overview + planned-vs-built) | file | — | — |
| U5 | P3 | — | decisions.md | file | — | — |
| U6 | P3 | — | timeline.md | file | — | — |
| U7 | P3 | — | gaps.md (real next steps) | file | — | — |
| U8 | P3 | — | modules/*.md (with connections) | file | — | — |

**Wires to future slices:** N2 → N8 and N3 → N8 wire to the doc builder. In V1, N8 doesn't exist yet — the `case 'summarize'` block only runs the summary pipeline.

---

### V2: Project Docs for Consumer

**Demo**: After V1's summary completes, the summarize phase continues. Console prints "Generating project documentation...". `sessions/{id}/output/` gets README.md (install + run + usage), ARCHITECTURE.md (module map + data model + connections), STATUS.md (working code vs placeholders vs next steps). Open the output directory cold — you can orient yourself.

| # | Place | Component | Affordance | Control | Wires Out | Returns To |
|---|-------|-----------|------------|---------|-----------|------------|
| N12 | — | specializations.ts | `documenter` entry in `SPECIALIZATION_REGISTRY` | config | — | → N9 |
| N13 | — | prompt-registry.ts | `projectDocsPrompt()` builder | config | — | → N8 |
| N14 | — | agent-formats.ts | `project-docs` format parser | config | — | → N9 |
| N8 | P1.1 | cli.ts | `buildDocPrompt(analysis, artifacts)` | call | — | → N9 |
| N9 | P1.1 | commands/write | `runWrite(docPrompt, sessionId, 'project-docs', 'documenter')` | call | — | → N10 |
| N10 | P1.1 | cli.ts | `writeProjectDocs(outputDir, result)` | call | → S2 | → U3 |
| U3 | P1.1 | cli | console: "Generating project documentation..." | render | — | — |
| U9 | P4 | — | README.md (project setup + usage) | file | — | — |
| U10 | P4 | — | ARCHITECTURE.md (module map + data model) | file | — | — |
| U11 | P4 | — | STATUS.md (done vs placeholder vs next) | file | — | — |

**Already built (from V1):** N1, N2, N3, N11 — phase wiring and analysis. V2 plugs into the existing `case 'summarize'` block after the summary pipeline.

---

### V1 Slice Diagram

Complete breadboard. V1 affordances highlighted green; V2 affordances shown as future (dashed).

```mermaid
flowchart TB
    subgraph P2["P2: Session Storage"]
        S3["S3: state.xml"]
        S4["S4: artifacts/"]
    end

    subgraph P1_1["P1.1: Summarize Phase"]
        N1["N1: phaseOrder + 'summarize'"]
        N2["N2: case 'summarize'"]
        N11["N11: startPhase / endPhase"]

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
        N14["N14: project-docs format"]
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
    N14 -.-> N9

    N8 -.-> N9
    N9 -.-> N10

    N10 --> U9
    N10 --> U10
    N10 --> U11

    N11 --> S3
    N7 -.-> U2
    N10 -.-> U3

    %% V1 (this slice) = green
    classDef thisSlice fill:#90EE90,stroke:#228B22,color:#000
    %% Future (V2) = dashed transparent
    classDef future fill:none,stroke:#ddd,color:#bbb,stroke-dasharray:3 3
    %% Stores
    classDef store fill:#e6e6fa,stroke:#9370db,color:#000

    class N1,N2,N11,N3,N4,N5,N6,N7,U1,U2,U4,U5,U6,U7,U8 thisSlice
    class N8,N9,N10,N12,N13,N14,U3,U9,U10,U11 future
    class S3,S4 store
```

---

### V2 Slice Diagram

Complete breadboard. V2 affordances highlighted blue; V1 affordances shown as built (grey).

```mermaid
flowchart TB
    subgraph P2["P2: Session Storage"]
        S3["S3: state.xml"]
        S4["S4: artifacts/"]
    end

    subgraph P1_1["P1.1: Summarize Phase"]
        N1["N1: phaseOrder + 'summarize'"]
        N2["N2: case 'summarize'"]
        N11["N11: startPhase / endPhase"]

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
        N14["N14: project-docs format"]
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
    N14 -.-> N9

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

    class N8,N9,N10,N12,N13,N14,U3,U9,U10,U11 thisSlice
    class N1,N2,N11,N3,N4,N5,N6,N7,U1,U2,U4,U5,U6,U7,U8 built
    class S3,S4 store
```
