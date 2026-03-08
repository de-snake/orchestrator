# Shape A Breadboard: Shaping Integrated into Pipeline

Backend pipeline — no UI affordances. All affordances are agents (processing), artifacts (data), and evaluators (quality gates).

Five integration points into the existing pipeline:
- **Phase 1 (A1-A7):** Shape — between DeepContext and execution
- **Phase 2 (A8):** Slice — breaks breadboard into vertical increments
- **Phase 2 (A10):** Big Picture — synthesizes shaping artifacts
- **Phase 2b (A11-A13):** Slice Execution Loop — JIT per-slice planning + light atomize + wave execution (replaces monolithic Atomize → Execute)
- **Phase 3 (A9):** Usability — merges with Synthesize/Verify

---

## Affordance Tables

### Agent Affordances

| ID | Phase | Place | Affordance | Wires Out |
|----|-------|-------|------------|-----------|
| **AG1** | Shape | A1: Req Distillation | requirements-distiller agent | → AR2 (produces requirements) |
| **AG2** | Shape | A2: Shape Generation | shape-generator agent | → AR3 (produces shapes) |
| **AG3** | Shape | A2: Shape Generation | distinctness-evaluator agent (refinement loop) | → AG2 (feedback to regenerate) |
| **AG4** | Shape | A3: Fit Check | fit-checker agent (critical stance, evidence-first) | → AR4 (produces fit check matrix) |
| **AG5** | Shape | A4: Shape Selection | shape-selector agent | → AR5 (produces selected shape) |
| **AG6** | Shape | A5: Spike Resolution | researcher agent (existing, reused) | → AR5 (updates shape with resolved mechanisms) |
| **AG7** | Shape | A6: Shape Detailing | shape-detailer agent | → AR6 (produces detailed shape) |
| **AG8** | Shape | A7: Breadboarding | breadboarder agent | → AR7 (produces breadboard) |
| **AG9** | Slice | A8: Slicing | slicer agent | → AR8 (produces slices) |
| **AG11** | Big Picture | A10: Big Picture | big-picture-synthesizer agent | → AR11 (produces big picture) |
| **AG12** | Slice Loop | A11: Per-slice Planner | per-slice-planner agent (JIT, runs per slice) | → AR12 (produces slice plan items) |
| **AG10** | Usability | A9: Usability + Synthesize | usability-evaluator agent | → AR9 (produces usability assessment + docs if needed) |

### Artifact Affordances

| ID | Phase | Place | Affordance | Consumed By |
|----|-------|-------|------------|-------------|
| **AR0** | Existing | DeepContext | final-intent artifact | AG1 |
| **AR1** | Existing | DeepContext (modified) | enhanced-briefing artifact (now includes decision axes) | AG1, AG2, AG7 |
| **AR2** | Shape | A1: Req Distillation | requirements artifact — numbered R0-Rn with statuses | AG2, AG4, AG5, AG11, Atomize |
| **AR3** | Shape | A2: Shape Generation | shapes artifact — 2-3 shapes, each with named parts and mechanisms | AG4 |
| **AR4** | Shape | A3: Fit Check | fit-check-matrix artifact — binary pass/fail per R×Shape, with evidence citations | AG5, AG11 |
| **AR5** | Shape | A4/A5: Selection + Spikes | selected-shape artifact — winning shape with all mechanisms resolved (no flags) | AG7, AG11 |
| **AR6** | Shape | A6: Shape Detailing | detailed-shape artifact — parts + confidence markers + shared resource map + inherited context + validation gates | AG8 |
| **AR7** | Shape | A7: Breadboarding | breadboard artifact — interface + implementation affordances per module, wiring diagram | AG9, AG10, AG11 |
| **AR8** | Slice | A8: Slicing | slices artifact — ordered vertical slices with verification commands | AG11, AG12 |
| **AR11** | Big Picture | A10: Big Picture | big-picture artifact — single-page overview: frame + fit check + parts + breadboard + slices. Consumed by per-slice planner + execution agents as architectural context, included in final deliverables | AG12, Execute agents, Synthesize |
| **AR12** | Slice Loop | A11: Per-slice Planner | slice plan items — plan items with prerequisites, scoped to one slice. Produced JIT before each slice executes | Light Atomize |
| **AR9** | Usability | A9: Usability + Synthesize | usability artifact — complexity assessment + usage docs (if complex) | Synthesize (modified) |
| **AR10** | Existing | Execute | execution outputs (per-wave artifacts) | AG10 |

### Evaluator Affordances

| ID | Phase | Place | Affordance | Wires Out |
|----|-------|-------|------------|-----------|
| **EV1** | Shape | A2: Shape Generation | distinctness evaluation — scores structural divergence between shapes | → AG2 (refine if shapes too similar) |
| **EV2** | Shape | A3: Fit Check | evidence audit — verifies each pass cites a specific part ID | → AR4 (reject uncited passes) |
| **EV3** | Usability | A9: Usability + Synthesize | complexity assessment — determines if output needs usage docs | → AG10 (generate docs or pass through) |

---

## Wiring Diagram

```mermaid
flowchart TB
    subgraph existing_before["EXISTING: DeepContext"]
        AR0["AR0: final-intent"]
        AR1["AR1: enhanced-briefing\n(+ decision axes)"]
    end

    subgraph phase1["PHASE 1: SHAPE (A1-A7)"]
        subgraph a1["A1: REQUIREMENTS DISTILLATION"]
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
            AR6["AR6: detailed shape\n(parts + confidence +\nresource map + context +\nvalidation gates)"]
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
            AR11["AR11: big picture\n(frame + fit check +\nparts + breadboard +\nslices)"]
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
            EXEC["Execute: wave runner\n(inner loop, big picture\npassed to each agent)"]
            SLICEVERIFY["Slice verification"]
            AR10["AR10: execution outputs\n(cumulative across slices)"]
        end
    end

    subgraph phase3["PHASE 3: USABILITY + SYNTHESIZE (A9)"]
        subgraph a9["A9: USABILITY GATE"]
            AG10["AG10: usability-\nevaluator agent"]
            EV3["EV3: complexity\nassessment"]
            AR9["AR9: usability artifact\n(assessment + docs\nif complex)"]
        end
        SYNTH["Synthesize: writer\n(incorporates usage docs +\nbig picture as deliverable)"]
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

    %% Phase styling
    style existing_before fill:#f5f5f5,stroke:#999,stroke-width:2px
    style phase1 fill:#f0f8f0,stroke:#4caf50,stroke-width:3px
    style phase2 fill:#f0f0ff,stroke:#2196f3,stroke-width:3px
    style phase2b fill:#f5f0ff,stroke:#9c27b0,stroke-width:3px,stroke-dasharray:5 5
    style phase3 fill:#fff8f0,stroke:#ff9800,stroke-width:3px
    style existing_verify fill:#f5f5f5,stroke:#999,stroke-width:2px

    %% Inner subgraph styling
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
    classDef existing fill:#e0e0e0,stroke:#757575,color:#000

    class AG1,AG2,AG3,AG4,AG5,AG6,AG7,AG8,AG9,AG10,AG11,AG12 agent
    class AR0,AR1,AR2,AR3,AR4,AR5,AR6,AR7,AR8,AR9,AR10,AR11,AR12 artifact
    class EV1,EV2,EV3 evaluator
    class ATOM,EXEC,SLICEVERIFY,SYNTH,VERIFY existing
```

**Legend:**
- **Blue nodes (AG)** = Agent affordances (LLM calls with specific prompts)
- **Green nodes (AR)** = Artifact affordances (data structures produced/consumed)
- **Orange nodes (EV)** = Evaluator affordances (quality gates and refinement loops)
- **Grey nodes** = Existing pipeline components (modified)
- **Solid lines** = Wires Out (data flow, triggers)
- **Dashed lines** = Returns To (feedback loops, pass-through)
- **Green border** = Phase 1: Shape (A1-A7)
- **Blue border** = Phase 2: Slice + Big Picture (A8, A10)
- **Purple dashed border** = Phase 2b: Slice Execution Loop (A11-A13, repeats per slice)
- **Orange border** = Phase 3: Usability + Synthesize (A9)
- **Grey border** = Existing pipeline phases

---

## Key Wiring Notes

1. **AR1 (enhanced-briefing) fans out to 3 places** — AG1 (requirements), AG2 (shape generation), AG7 (detailing). It's the primary knowledge source throughout Phase 1.

2. **A2 has an internal refinement loop** — AG2 generates shapes → AG3 evaluates distinctness → if too similar, AG2 regenerates with feedback. Max 3 iterations (reuses existing refinement constants).

3. **A3 has an evidence audit** — EV2 checks that every pass in the fit check cites a specific part ID. Uncited passes are rejected. This is structural, not a judgment call.

4. **A5 is conditional** — If shape selection produces no flagged unknowns, A5 is skipped and AG5 output flows directly to AR5.

5. **A7 → A8 is the Shape-to-Slice handoff** — Breadboard (AR7) is the input to slicing. This is where Phase 1 outputs feed Phase 2.

6. **AR11 (big picture) is the most-consumed new artifact** — feeds into AG12 (per-slice planner context), Execute (each agent sees where their slice fits), and Synthesize (included as a deliverable). It's the bridge between shaping decisions and execution.

7. **AG11 (big-picture-synthesizer) has the widest input fan-in** — consumes AR2 (requirements), AR4 (fit check), AR5 (selected shape), AR7 (breadboard), AR8 (slices). It's a pure synthesis agent, no generation.

8. **AR7 (breadboard) fans forward to three consumers** — AG9 (slicer), AG11 (big picture synthesizer), AG10 (usability evaluator).

9. **Phase 2b is a 2-loop structure** — Outer loop iterates slices sequentially (from AR8). For each slice: AG12 (per-slice planner) produces plan items → Light Atomize assigns specialists + computes waves → Execute runs waves (parallel within, sequential across) → Slice verification → next slice. Prior slice outputs (AR10) feed back into AG12 for JIT context.

10. **Light Atomize is a slimmed Atomize** — No plan generation or evaluation loop. Only `assignSpecializations()` + `computeWaves()` + `assignDeliverables()`. The per-slice planner (AG12) does the decomposition work that Atomize used to do, but scoped to one slice at a time.

11. **A9 has a conditional path** — EV3 assesses complexity. Simple outputs skip documentation and go straight to Synthesize. Complex outputs generate usage docs (AR9) that Synthesize incorporates.

12. **Synthesize receives three inputs** — Execution outputs (AR10, cumulative across all slices) for content, Big Picture (AR11) as architectural deliverable, and usability artifact (AR9) for documentation (if complex).
