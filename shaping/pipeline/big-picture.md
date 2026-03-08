# Integrating Shaping into Orchestrator — Big Picture

**Selected shape:** A (Shaping Integrated into Pipeline)

---

## Frame

### Problem

- Orchestrator produces outputs with blind gaps and insufficient quality for production use
- Complex tasks require 4+ manual orchestrator sessions (specs → approach comparison → architecture → implementation)
- The human is doing the strategic thinking between sessions — deciding what to explore next, what approach to pick, how to structure it
- This defeats the purpose: the orchestrator should handle complex tasks autonomously

### Outcome

- A single orchestrator session can take a complex task from problem understanding through to production-ready implementation
- The orchestrator itself performs the strategic thinking that currently requires human intervention between sessions
- Quality gaps and blind spots are caught and addressed within the pipeline, not discovered after the fact
- Output is either intuitive to use or includes extensive usage documentation

---

## Shape

### Fit Check (R × A)

| Req | Requirement | Status | A |
|-----|-------------|--------|---|
| R0 | Single session handles problem understanding → approach selection → architecture → implementation | Core goal | ✅ |
| R1 | Orchestrator identifies and compares multiple solution approaches before committing to one | Must-have | ✅ |
| R2 | Orchestrator catches blind spots and quality gaps during execution, not after | Must-have | ✅ |
| R3 | Output quality is production-ready without requiring follow-up sessions | Must-have | ✅ |
| R4 | Output is usable: either intuitive to use, or for complex products includes extensive documentation walking through usage flow | Must-have | ✅ |

### Parts

```
Current:   ... DeepContext → Atomize → Execute → Synthesize → Verify
Shape A:   ... DeepContext → [A1-A7 Shape] → [A8 Slice] → [A10 Big Picture]
           → for each slice:
               [A11 Per-slice planner] → [A12 Light Atomize] → [A13 Execute waves] → Verify slice
           → [A9 Usability+Synthesize] → Verify
```

**Phase 1: Shape — the strategic middle (between DeepContext and Atomize)**

| Part | Mechanism | Flag |
|------|-----------|:----:|
| **A1** | **Requirements distillation** — Agent takes final-intent + enhanced-briefing, outputs numbered requirement set with statuses | |
| **A2** | **Shape generation** — Decision axes from research seed shape generator; produces 2-3 shapes per axis side; distinctness refinement loop ([spike-a2](./spike-a2-shape-generation.md)) | |
| **A3** | **Fit check** — Evidence-first: agent cites specific part ID for each pass, critical stance, flagged unknowns auto-fail ([spike-a3](./spike-a3-fit-check.md)) | |
| **A4** | **Shape selection** — Selects winning shape based on fit check, flags unknown mechanisms | |
| **A5** | **Spike resolution** — Researcher agent resolves flagged unknowns with concrete mechanisms (conditional — skipped if no flags) | |
| **A6** | **Shape detailing** — Parts + confidence markers + shared resource map + inherited context + validation gates ([spike-a6](./spike-a6-shape-detailing.md)) | |
| **A7** | **Breadboarding** — Interface + implementation affordances per module boundary, wiring diagram reveals topology ([spike-a7](./spike-a7-breadboarding.md)) | |

**Phase 2: Slice + Big Picture — preparation for execution**

| Part | Mechanism | Flag |
|------|-----------|:----:|
| **A8** | **Slicing** — Minimal testable path (backbone) → extend by orthogonal concern → each slice includes verification command ([spike-a8](./spike-a8-slicing.md)) | |
| **A10** | **Big Picture** — Synthesizes requirements, fit check, selected shape, breadboard, and slices into single overview. Feeds per-slice planner + execution agents + final deliverable | |

**Phase 2b: Slice Execution Loop — JIT planning + execution per slice**

| Part | Mechanism | Flag |
|------|-----------|:----:|
| **A11** | **Per-slice planner** — JIT: for each slice, takes slice affordances + verification cmd + Big Picture + prior slice outputs → plan items with prerequisites | |
| **A12** | **Light Atomize** — Specialist assignment + `computeWaves()` + deliverable assignment on one slice's plan items. No plan generation, no evaluation loop | |
| **A13** | **Slice executor loop** — Outer loop: slices (sequential). Inner loop: waves (parallel executors within wave, sequential across waves). Slice verification after final wave | |

**Phase 3: Usability + Synthesize — output quality gate**

| Part | Mechanism | Flag |
|------|-----------|:----:|
| **A9** | **Usability gate** — Evaluates output complexity. Simple: pass through. Complex: generates usage walkthrough + getting-started guide as part of synthesis | |

### Breadboard

```mermaid
flowchart TB
    subgraph existing_before["EXISTING: DeepContext"]
        AR0["AR0: final-intent"]
        AR1["AR1: enhanced-briefing\n(+ decision axes)"]
    end

    subgraph phase1["PHASE 1: SHAPE (A1-A7)"]
        subgraph a1["A1: REQ DISTILLATION"]
            AG1["AG1: requirements-\ndistiller agent"]
            AR2["AR2: requirements\n(R0-Rn + statuses)"]
        end

        subgraph a2["A2: SHAPE GENERATION"]
            AG2["AG2: shape-generator\nagent"]
            AG3["AG3: distinctness-\nevaluator agent"]
            EV1["EV1: distinctness\nevaluation"]
            AR3["AR3: shapes\n(2-3 with parts)"]
        end

        subgraph a3["A3: FIT CHECK"]
            AG4["AG4: fit-checker agent\n(critical stance)"]
            EV2["EV2: evidence audit"]
            AR4["AR4: fit-check matrix\n(binary R×S + evidence)"]
        end

        subgraph a4["A4: SHAPE SELECTION"]
            AG5["AG5: shape-selector\nagent"]
        end

        subgraph a5["A5: SPIKE RESOLUTION"]
            AG6["AG6: researcher agent\n(existing, reused)"]
            AR5["AR5: selected shape\n(all mechanisms resolved)"]
        end

        subgraph a6["A6: SHAPE DETAILING"]
            AG7["AG7: shape-detailer\nagent"]
            AR6["AR6: detailed shape"]
        end

        subgraph a7["A7: BREADBOARDING"]
            AG8["AG8: breadboarder\nagent"]
            AR7["AR7: breadboard\n(affordances + wiring)"]
        end
    end

    subgraph phase2["PHASE 2: SLICE + BIG PICTURE (A8, A10)"]
        subgraph a8["A8: SLICING"]
            AG9["AG9: slicer agent"]
            AR8["AR8: slices\n(ordered + verification cmds)"]
        end

        subgraph a10["A10: BIG PICTURE"]
            AG11["AG11: big-picture-\nsynthesizer agent"]
            AR11["AR11: big picture"]
        end
    end

    subgraph phase2b["PHASE 2b: SLICE EXECUTION LOOP (per slice)"]
        subgraph a11["A11: PER-SLICE PLANNER"]
            AG12["AG12: per-slice-planner\nagent (JIT)"]
            AR12["AR12: slice plan items\n(with prerequisites)"]
        end

        subgraph a12["A12: LIGHT ATOMIZE"]
            ATOM["Light Atomize:\nspecialist assignment +\ncomputeWaves() +\ndeliverable assignment"]
        end

        subgraph a13["A13: EXECUTE WAVES"]
            EXEC["Execute: wave runner\n(inner loop)"]
            SLICEVERIFY["Slice verification"]
            AR10["AR10: execution outputs\n(cumulative across slices)"]
        end
    end

    subgraph phase3["PHASE 3: USABILITY + SYNTHESIZE (A9)"]
        subgraph a9["A9: USABILITY GATE"]
            AG10["AG10: usability-\nevaluator agent"]
            EV3["EV3: complexity\nassessment"]
            AR9["AR9: usability artifact"]
        end
        SYNTH["Synthesize: writer"]
    end

    subgraph existing_verify["EXISTING: Verify"]
        VERIFY["Verify"]
    end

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

    %% Phase 2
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

    %% Phase 3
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

    %% Phase styling
    style existing_before fill:#f5f5f5,stroke:#999,stroke-width:2px
    style phase1 fill:#f0f8f0,stroke:#4caf50,stroke-width:3px
    style phase2 fill:#f0f0ff,stroke:#2196f3,stroke-width:3px
    style phase2b fill:#f5f0ff,stroke:#9c27b0,stroke-width:3px,stroke-dasharray:5 5
    style phase3 fill:#fff8f0,stroke:#ff9800,stroke-width:3px
    style existing_verify fill:#f5f5f5,stroke:#999,stroke-width:2px

    style a1 fill:#e8f5e9,stroke:#4caf50,stroke-width:1px
    style a2 fill:#e8f5e9,stroke:#4caf50,stroke-width:1px
    style a3 fill:#e8f5e9,stroke:#4caf50,stroke-width:1px
    style a4 fill:#e8f5e9,stroke:#4caf50,stroke-width:1px
    style a5 fill:#e8f5e9,stroke:#4caf50,stroke-width:1px
    style a6 fill:#e8f5e9,stroke:#4caf50,stroke-width:1px
    style a7 fill:#e8f5e9,stroke:#4caf50,stroke-width:1px
    style a8 fill:#e3f2fd,stroke:#2196f3,stroke-width:1px
    style a10 fill:#e3f2fd,stroke:#2196f3,stroke-width:1px
    style a11 fill:#f3e5f5,stroke:#9c27b0,stroke-width:1px
    style a12 fill:#f3e5f5,stroke:#9c27b0,stroke-width:1px
    style a13 fill:#f3e5f5,stroke:#9c27b0,stroke-width:1px
    style a9 fill:#fff3e0,stroke:#ff9800,stroke-width:1px

    classDef agent fill:#90caf9,stroke:#1565c0,color:#000
    classDef artifact fill:#a5d6a7,stroke:#2e7d32,color:#000
    classDef evaluator fill:#ffcc80,stroke:#ef6c00,color:#000
    classDef loop fill:#ce93d8,stroke:#9c27b0,color:#000

    class AG1,AG2,AG3,AG4,AG5,AG6,AG7,AG8,AG9,AG10,AG11,AG12 agent
    class AR0,AR1,AR2,AR3,AR4,AR5,AR6,AR7,AR8,AR9,AR10,AR11,AR12 artifact
    class EV1,EV2,EV3 evaluator
    class ATOM,EXEC,SLICEVERIFY,SYNTH,VERIFY existing
```

**Legend:**
- **Blue nodes (AG)** = Agent affordances (LLM calls with specific prompts)
- **Green nodes (AR)** = Artifact affordances (data structures produced/consumed)
- **Orange nodes (EV)** = Evaluator affordances (quality gates and refinement loops)
- **Solid lines** = Wires Out (data flow, triggers)
- **Dashed lines** = Returns To (feedback loops, pass-through)
- **Green border** = Phase 1: Shape (A1-A7)
- **Blue border** = Phase 2: Slice + Big Picture (A8, A10)
- **Purple dashed border** = Phase 2b: Slice Execution Loop (A11-A13, repeats per slice)
- **Orange border** = Phase 3: Usability + Synthesize (A9)

---

## Slices

| # | Slice | Mechanism | Affordances | Demo |
|---|-------|-----------|-------------|------|
| [V1](./V1-plan.md) | Requirements + Shape Generation | A1, A2 | AG1, AG2, AG3, EV1, AR2, AR3 | "Run pipeline → requirements have numbered R's, shapes are structurally distinct" |
| V2 | Fit Check + Selection + Spikes | A3, A4, A5 | AG4, EV2, AG5, AG6, AR4, AR5 | "Run pipeline → fit-check matrix has evidence citations, selected shape has no flags" |
| V3 | Detailing + Breadboarding | A6, A7 | AG7, AG8, AR6, AR7 | "Run pipeline → detailed shape has confidence markers, breadboard has affordances + wiring" |
| V4 | Slicing + Big Picture | A8, A10 | AG9, AG11, AR8, AR11 | "Run pipeline → slices with verification cmds, big picture synthesizes all shaping artifacts" |
| V5 | Slice Execution Loop | A11, A12, A13 | AG12, AR12, Light Atomize\*, Execute\* | "Run full pipeline → per-slice JIT planning, waves execute within each slice, verification per slice" |
| V6 | Usability Gate | A9 | AG10, EV3, AR9, Synthesize\* | "Run full pipeline → complex output gets usage walkthrough in synthesis" |

\* = existing component, modified

**Coverage:** R1 after V2. R0, R2, R3 after V5. R4 after V6.

**Details:** [slices.md](./slices.md)
