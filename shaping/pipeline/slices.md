# Slices: Integrating Shaping into Orchestrator

**Input:** [breadboard-a.md](./breadboard-a.md)

---

## Slice Summary

| # | Slice | Mechanism | Affordances | Demo |
|---|-------|-----------|-------------|------|
| V1 | Requirements + Shape Generation | A1, A2 | AG1, AG2, AG3, EV1, AR2, AR3 | "Run pipeline → requirements have numbered R's, shapes are structurally distinct" |
| V2 | Fit Check + Selection + Spikes | A3, A4, A5 | AG4, EV2, AG5, AG6, AR4, AR5 | "Run pipeline → fit-check matrix has evidence citations, selected shape has no flags" |
| V3 | Detailing + Breadboarding | A6, A7 | AG7, AG8, AR6, AR7 | "Run pipeline → detailed shape has confidence markers, breadboard has affordances + wiring" |
| V4 | Slicing + Big Picture | A8, A10 | AG9, AG11, AR8, AR11 | "Run pipeline → slices with verification cmds, big picture synthesizes all shaping artifacts" |
| V5 | Slice Execution Loop | A11, A12, A13 | AG12, AR12, Light Atomize*, Execute* | "Run full pipeline → per-slice JIT planning, waves execute within each slice, verification per slice" |
| V6 | Usability Gate | A9 | AG10, EV3, AR9, Synthesize* | "Run full pipeline → complex output gets usage walkthrough in synthesis" |

\* = existing component, modified

---

## Per-Slice Affordance Tables

### V1: Requirements + Shape Generation

**"The orchestrator explores the solution space."**

Backbone slice. Establishes the new `shape` phase, proves pipeline extension works, delivers first shaping capability: distill requirements from research, generate multiple structurally distinct shapes.

**Agent Affordances**

| ID | Place | Affordance | Wires Out |
|----|-------|------------|-----------|
| **AG1** | A1: Req Distillation | requirements-distiller agent | → AR2 |
| **AG2** | A2: Shape Generation | shape-generator agent | → AR3 |
| **AG3** | A2: Shape Generation | distinctness-evaluator agent (refinement loop) | → AG2 (feedback) |

**Artifact Affordances**

| ID | Place | Affordance | Consumed By |
|----|-------|------------|-------------|
| **AR2** | A1: Req Distillation | requirements — numbered R0-Rn with statuses | AG2, AG4 (V2), AG5 (V2), AG11 (V4), Atomize (V4) |
| **AR3** | A2: Shape Generation | shapes — 2-3 shapes, each with named parts and mechanisms | AG4 (V2) |

**Evaluator Affordances**

| ID | Place | Affordance | Wires Out |
|----|-------|------------|-----------|
| **EV1** | A2: Shape Generation | distinctness evaluation — scores structural divergence | → AG2 (refine if too similar) |

**Wiring from existing:**
- AR0 (final-intent) → AG1
- AR1 (enhanced-briefing) → AG1, AG2

---

### V2: Fit Check + Selection + Spike Resolution

**"The orchestrator evaluates and chooses."**

Adds evaluation: each shape checked against requirements with evidence-backed verdicts. Selector picks the best shape. If unknown mechanisms are flagged, researcher resolves them.

**Agent Affordances**

| ID | Place | Affordance | Wires Out |
|----|-------|------------|-----------|
| **AG4** | A3: Fit Check | fit-checker agent (critical stance, evidence-first) | → AR4 |
| **AG5** | A4: Shape Selection | shape-selector agent | → AG6 (if flags) or → AR5 (if no flags) |
| **AG6** | A5: Spike Resolution | researcher agent (existing, reused). Conditional — skipped if no flags | → AR5 |

**Artifact Affordances**

| ID | Place | Affordance | Consumed By |
|----|-------|------------|-------------|
| **AR4** | A3: Fit Check | fit-check-matrix — binary pass/fail per R×Shape, with evidence citations | AG5, AG11 (V4) |
| **AR5** | A4/A5: Selection + Spikes | selected-shape — winning shape with all mechanisms resolved (no flags) | AG7 (V3), AG11 (V4) |

**Evaluator Affordances**

| ID | Place | Affordance | Wires Out |
|----|-------|------------|-----------|
| **EV2** | A3: Fit Check | evidence audit — verifies each pass cites a specific part ID | → AR4 (reject uncited passes) |

**Wiring from V1:**
- AR2 → AG4, AG5
- AR3 → AG4

**Wiring from existing:**
- AR1 (enhanced-briefing) → AG7 (consumed in V3, but input inherited here through AR5)

---

### V3: Detailing + Breadboarding

**"The orchestrator designs architecture."**

Selected shape gets elaborated into detailed parts (confidence markers, shared resources, validation gates) then mapped into concrete affordances with wiring.

**Agent Affordances**

| ID | Place | Affordance | Wires Out |
|----|-------|------------|-----------|
| **AG7** | A6: Shape Detailing | shape-detailer agent | → AR6 |
| **AG8** | A7: Breadboarding | breadboarder agent | → AR7 |

**Artifact Affordances**

| ID | Place | Affordance | Consumed By |
|----|-------|------------|-------------|
| **AR6** | A6: Shape Detailing | detailed-shape — parts + confidence markers + shared resource map + inherited context + validation gates | AG8 |
| **AR7** | A7: Breadboarding | breadboard — interface + implementation affordances per module, wiring diagram | AG9 (V4), AG10 (V5), AG11 (V4) |

**Wiring from V2:**
- AR5 → AG7

**Wiring from existing:**
- AR1 (enhanced-briefing) → AG7

---

### V4: Slicing + Big Picture

**"Shaping output is ready for execution."**

Breadboard is sliced into vertical increments. Big picture synthesizes all shaping decisions into a single overview. These artifacts feed the slice execution loop in V5.

**Agent Affordances**

| ID | Place | Affordance | Wires Out |
|----|-------|------------|-----------|
| **AG9** | A8: Slicing | slicer agent | → AR8 |
| **AG11** | A10: Big Picture | big-picture-synthesizer agent | → AR11 |

**Artifact Affordances**

| ID | Place | Affordance | Consumed By |
|----|-------|------------|-------------|
| **AR8** | A8: Slicing | slices — ordered vertical slices with verification commands | AG11, AG12 (V5) |
| **AR11** | A10: Big Picture | big-picture — single-page overview: frame + fit check + shape + breadboard + slices | AG12 (V5), Execute (V5), Synthesize (V6) |

**Wiring from V3:**
- AR7 → AG9

**Wiring from V1/V2:**
- AR2 → AG11
- AR4 → AG11
- AR5 → AG11
- AR7 → AG11

---

### V5: Slice Execution Loop

**"JIT planning + execution per slice."**

The 2-loop structure. Outer loop iterates slices sequentially. For each slice: per-slice planner generates plan items (informed by prior slice outputs), light atomize assigns specialists and computes waves, inner loop executes waves (parallel within wave, sequential across waves), then slice verification runs.

**Agent Affordances**

| ID | Place | Affordance | Wires Out |
|----|-------|------------|-----------|
| **AG12** | A11: Per-slice Planner | per-slice-planner agent (JIT) | → AR12 |

**Artifact Affordances**

| ID | Place | Affordance | Consumed By |
|----|-------|------------|-------------|
| **AR12** | A11: Per-slice Planner | slice plan items — plan items with prerequisites, scoped to one slice | Light Atomize |

**Modified Existing Components**

| Component | Modification |
|-----------|-------------|
| **Atomize** | Slimmed to Light Atomize: only `assignSpecializations()` + `computeWaves()` + `assignDeliverables()`. No plan generation, no evaluation loop. Runs per-slice on AR12 |
| **Execute** | Runs per-slice as inner wave loop. Passes AR11 (big picture) as architectural context to each execution agent. Outputs cumulate across slices in AR10 |

**Loop Wiring:**
- AR8 (each slice) → AG12
- AR11 → AG12
- AR10 (prior slice outputs) -.→ AG12 (JIT feedback)
- AG12 → AR12 → Light Atomize → Execute waves → Slice verification -.→ AG12 (next slice)

**Wiring from V4:**
- AR8 → AG12
- AR11 → AG12, Execute

---

### V6: Usability Gate

**"Output quality is assured."**

After all slices execute, assesses output complexity. Simple outputs pass through. Complex outputs get usage walkthrough, getting-started guide, and worked examples as part of synthesis.

**Agent Affordances**

| ID | Place | Affordance | Wires Out |
|----|-------|------------|-----------|
| **AG10** | A9: Usability Gate | usability-evaluator agent | → EV3 |

**Artifact Affordances**

| ID | Place | Affordance | Consumed By |
|----|-------|------------|-------------|
| **AR9** | A9: Usability Gate | usability artifact — complexity assessment + usage docs (if complex) | Synthesize |

**Evaluator Affordances**

| ID | Place | Affordance | Wires Out |
|----|-------|------------|-----------|
| **EV3** | A9: Usability Gate | complexity assessment — determines if output needs usage docs | → AR9 (complex: generate docs) or → Synthesize (simple: pass through) |

**Modified Existing Components**

| Component | Modification |
|-----------|-------------|
| **Synthesize** | Receives AR9 (usability docs) + AR10 (execution outputs from all slices) + AR11 (big picture as deliverable). Incorporates usage documentation for complex outputs |

**Wiring from existing:**
- AR10 (execution outputs, cumulative) → AG10
- AR7 (V3) → AG10

**Wiring from V4:**
- AR11 → Synthesize

---

## Sliced Breadboard

```mermaid
flowchart TB
    subgraph existing_before["EXISTING: DeepContext"]
        AR0["AR0: final-intent"]
        AR1["AR1: enhanced-briefing\n(+ decision axes)"]
    end

    subgraph slice1["V1: REQUIREMENTS + SHAPE GENERATION"]
        subgraph s1_a1["A1: REQ DISTILLATION"]
            AG1["AG1: requirements-\ndistiller agent"]
            AR2["AR2: requirements\n(R0-Rn + statuses)"]
        end

        subgraph s1_a2["A2: SHAPE GENERATION"]
            AG2["AG2: shape-generator\nagent"]
            AG3["AG3: distinctness-\nevaluator agent"]
            EV1["EV1: distinctness\nevaluation"]
            AR3["AR3: shapes\n(2-3 with parts)"]
        end
    end

    subgraph slice2["V2: FIT CHECK + SELECTION + SPIKES"]
        subgraph s2_a3["A3: FIT CHECK"]
            AG4["AG4: fit-checker agent\n(critical stance)"]
            EV2["EV2: evidence audit"]
            AR4["AR4: fit-check matrix\n(binary R×S + evidence)"]
        end

        subgraph s2_a4["A4: SHAPE SELECTION"]
            AG5["AG5: shape-selector\nagent"]
        end

        subgraph s2_a5["A5: SPIKE RESOLUTION"]
            AG6["AG6: researcher agent\n(existing, reused)"]
            AR5["AR5: selected shape\n(all mechanisms resolved)"]
        end
    end

    subgraph slice3["V3: DETAILING + BREADBOARDING"]
        subgraph s3_a6["A6: SHAPE DETAILING"]
            AG7["AG7: shape-detailer\nagent"]
            AR6["AR6: detailed shape"]
        end

        subgraph s3_a7["A7: BREADBOARDING"]
            AG8["AG8: breadboarder\nagent"]
            AR7["AR7: breadboard\n(affordances + wiring)"]
        end
    end

    subgraph slice4["V4: SLICING + BIG PICTURE"]
        subgraph s4_a8["A8: SLICING"]
            AG9["AG9: slicer agent"]
            AR8["AR8: slices\n(ordered + verification)"]
        end

        subgraph s4_a10["A10: BIG PICTURE"]
            AG11["AG11: big-picture-\nsynthesizer agent"]
            AR11["AR11: big picture"]
        end
    end

    subgraph slice5["V5: SLICE EXECUTION LOOP (per slice)"]
        subgraph s5_a11["A11: PER-SLICE PLANNER"]
            AG12["AG12: per-slice-planner\nagent (JIT)"]
            AR12["AR12: slice plan items"]
        end

        subgraph s5_a12["A12: LIGHT ATOMIZE"]
            ATOM["Light Atomize:\nassign + waves"]
        end

        subgraph s5_a13["A13: EXECUTE WAVES"]
            EXEC["Execute: wave runner\n(inner loop)"]
            SLICEVERIFY["Slice verification"]
            AR10["AR10: execution outputs\n(cumulative)"]
        end
    end

    subgraph slice6["V6: USABILITY GATE"]
        subgraph s6_a9["A9: USABILITY"]
            AG10["AG10: usability-\nevaluator agent"]
            EV3["EV3: complexity\nassessment"]
            AR9["AR9: usability artifact"]
        end
        SYNTH["Synthesize (modified):\n+ usage docs + big picture"]
    end

    subgraph existing_verify["EXISTING: Verify"]
        VERIFY["Verify"]
    end

    %% Force slice ordering
    slice1 ~~~ slice2
    slice2 ~~~ slice3
    slice3 ~~~ slice4
    slice4 ~~~ slice5
    slice5 ~~~ slice6

    %% A1 wiring
    AR0 --> AG1
    AR1 --> AG1
    AG1 --> AR2

    %% A2 wiring
    AR2 --> AG2
    AR1 --> AG2
    AG2 --> AR3
    AR3 --> AG3
    AG3 --> EV1
    EV1 -.->|refine if too similar| AG2

    %% A3 wiring
    AR2 --> AG4
    AR3 --> AG4
    AG4 --> AR4
    AR4 --> EV2
    EV2 -.->|reject uncited passes| AR4

    %% A4 wiring
    AR4 --> AG5
    AR2 --> AG5

    %% A5 wiring
    AG5 -->|flagged unknowns| AG6
    AG6 --> AR5
    AG5 -->|no unknowns| AR5

    %% A6 wiring
    AR5 --> AG7
    AR1 --> AG7
    AG7 --> AR6

    %% A7 wiring
    AR6 --> AG8
    AG8 --> AR7

    %% Phase 2: Slice + Big Picture
    AR7 --> AG9
    AG9 --> AR8

    AR2 --> AG11
    AR4 --> AG11
    AR5 --> AG11
    AR7 --> AG11
    AR8 --> AG11
    AG11 --> AR11

    %% Phase 2b: Slice Execution Loop
    AR8 -->|each slice| AG12
    AR11 --> AG12
    AR10 -.->|prior slice outputs| AG12
    AG12 --> AR12
    AR12 --> ATOM
    ATOM --> EXEC
    AR11 --> EXEC
    EXEC --> SLICEVERIFY
    EXEC --> AR10
    SLICEVERIFY -.->|next slice| AG12

    %% Phase 3: Usability + Synthesize
    AR10 --> AG10
    AR7 --> AG10
    AG10 --> EV3
    EV3 -->|complex: generate docs| AR9
    EV3 -.->|simple: pass through| SYNTH
    AR9 --> SYNTH
    AR10 --> SYNTH
    AR11 --> SYNTH

    %% Verify
    SYNTH --> VERIFY

    %% Slice boundary styling
    style slice1 fill:#e8f5e9,stroke:#4caf50,stroke-width:2px
    style slice2 fill:#e3f2fd,stroke:#2196f3,stroke-width:2px
    style slice3 fill:#fff3e0,stroke:#ff9800,stroke-width:2px
    style slice4 fill:#f3e5f5,stroke:#9c27b0,stroke-width:2px
    style slice5 fill:#fff8e1,stroke:#ffc107,stroke-width:2px,stroke-dasharray:5 5
    style slice6 fill:#fce4ec,stroke:#e91e63,stroke-width:2px

    %% Existing styling
    style existing_before fill:#f5f5f5,stroke:#999,stroke-width:2px
    style existing_verify fill:#f5f5f5,stroke:#999,stroke-width:2px

    %% Nested subgraphs transparent
    style s1_a1 fill:transparent,stroke:#888,stroke-width:1px
    style s1_a2 fill:transparent,stroke:#888,stroke-width:1px
    style s2_a3 fill:transparent,stroke:#888,stroke-width:1px
    style s2_a4 fill:transparent,stroke:#888,stroke-width:1px
    style s2_a5 fill:transparent,stroke:#888,stroke-width:1px
    style s3_a6 fill:transparent,stroke:#888,stroke-width:1px
    style s3_a7 fill:transparent,stroke:#888,stroke-width:1px
    style s4_a8 fill:transparent,stroke:#888,stroke-width:1px
    style s4_a10 fill:transparent,stroke:#888,stroke-width:1px
    style s5_a11 fill:transparent,stroke:#888,stroke-width:1px
    style s5_a12 fill:transparent,stroke:#888,stroke-width:1px
    style s5_a13 fill:transparent,stroke:#888,stroke-width:1px
    style s6_a9 fill:transparent,stroke:#888,stroke-width:1px

    classDef agent fill:#90caf9,stroke:#1565c0,color:#000
    classDef artifact fill:#a5d6a7,stroke:#2e7d32,color:#000
    classDef evaluator fill:#ffcc80,stroke:#ef6c00,color:#000
    classDef existing fill:#e0e0e0,stroke:#757575,color:#000

    class AG1,AG2,AG3,AG4,AG5,AG6,AG7,AG8,AG9,AG10,AG11,AG12 agent
    class AR0,AR1,AR2,AR3,AR4,AR5,AR6,AR7,AR8,AR9,AR10,AR11,AR12 artifact
    class EV1,EV2,EV3 evaluator
    class ATOM,EXEC,SLICEVERIFY,SYNTH,VERIFY existing
```

**Legend:**
- **Green boundary (V1)** = Requirements + Shape Generation
- **Blue boundary (V2)** = Fit Check + Selection + Spikes
- **Orange boundary (V3)** = Detailing + Breadboarding
- **Purple boundary (V4)** = Slicing + Big Picture
- **Yellow dashed boundary (V5)** = Slice Execution Loop (repeats per slice)
- **Pink boundary (V6)** = Usability Gate
- **Grey boundary** = Existing pipeline (unmodified or modified in-place)
- **Blue nodes (AG)** = Agent affordances
- **Green nodes (AR)** = Artifact affordances
- **Orange nodes (EV)** = Evaluator affordances
- **Grey nodes** = Existing components

---

## Slice × Requirements Coverage

| Slice | R0: Single session | R1: Compare approaches | R2: Catch blind spots | R3: Quality | R4: Usability |
|-------|:--:|:--:|:--:|:--:|:--:|
| **V1: Req + Shapes** | | ✅ | | | |
| **V2: Fit + Select** | ✅ | ✅ | ✅ | | |
| **V3: Detail + Board** | | | ✅ | ✅ | |
| **V4: Slice + Big Picture** | | | | ✅ | |
| **V5: Slice Exec Loop** | ✅ | | ✅ | ✅ | |
| **V6: Usability** | | | | | ✅ |

**After V2:** R1 fully satisfied — multiple shapes generated, evaluated, selected.
**After V5:** R0, R2, R3 fully satisfied — single session end-to-end with JIT per-slice planning, blind spots caught via slice verification + prior slice feedback, quality via focused per-slice decomposition.
**After V6:** R4 fully satisfied — usability gate + docs for complex outputs.
