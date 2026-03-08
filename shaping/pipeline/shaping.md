# Integrating Shaping into Orchestrator — Shaping Doc

**Selected shape:** A (Shaping Integrated into Pipeline)

## Requirements (R)

| ID | Requirement | Status |
|----|-------------|--------|
| R0 | Single session handles problem understanding → approach selection → architecture → implementation | Core goal |
| R1 | Orchestrator identifies and compares multiple solution approaches before committing to one | Must-have |
| R2 | Orchestrator catches blind spots and quality gaps during execution, not after | Must-have |
| R3 | Output quality is production-ready without requiring follow-up sessions | Must-have |
| R4 | Output is usable: either intuitive to use, or for complex products includes extensive documentation walking through usage flow | Must-have |

---

## A: Shaping Integrated into Pipeline

Shaping phases don't form a monolithic block. They integrate at three points in the existing pipeline:

```
Current:   ... DeepContext → Atomize → Execute → Synthesize → Verify
Shape A:   ... DeepContext → [A1-A7 Shape] → [A8 Slice] → [A10 Big Picture]
           → for each slice:
               [A11 Per-slice planner] → [A12 Light Atomize] → [A13 Execute waves] → Verify slice
           → [A9 Usability+Synthesize] → Verify
```

**Phase 1: Shape (between DeepContext and Atomize) — the strategic middle**

| Part | Mechanism | Flag |
|------|-----------|:----:|
| **A1** | **Requirements distillation** — New agent takes final-intent + enhanced-briefing, outputs numbered requirement set with statuses | |
| **A2** | **Shape generation** — Research phase surfaces decision axes; shape generator produces one shape per side of key axis; refinement loop evaluates structural distinctness (see [spike-a2](./spike-a2-shape-generation.md)) | |
| **A3** | **Fit check** — Evidence-first evaluation: agent must cite specific shape part for each ✅, critical stance (assume ❌ until proven), flagged unknowns auto-fail (see [spike-a3](./spike-a3-fit-check.md)) | |
| **A4** | **Shape selection** — Agent selects winning shape based on fit check, flags unknown mechanisms | |
| **A5** | **Spike resolution** — For flagged unknowns, researcher agent runs targeted research to resolve HOW, updates shape parts with concrete mechanisms | |
| **A6** | **Shape detailing** — Outputs parts with mechanisms + confidence markers + shared resource map + inherited context (code refs, criteria) + validation gates (see [spike-a6](./spike-a6-shape-detailing.md)) | |
| **A7** | **Breadboarding** — Maps parts into interface affordances (inputs, outputs, contracts) + implementation affordances (handlers, stores, services) per module boundary. Wiring diagram reveals fan-out patterns, orthogonal concerns, conditional paths that the flat parts list hides (see [spike-a7](./spike-a7-breadboarding.md)) | |

**Phase 2: Slice + Big Picture — preparation for execution**

| Part | Mechanism | Flag |
|------|-----------|:----:|
| **A8** | **Slicing** — Breaks breadboard into vertical slices via: minimal testable path (backbone = Slice 1) → extend by orthogonal concern → each slice includes verification command (see [spike-a8](./spike-a8-slicing.md)) | |
| **A10** | **Big Picture** — Synthesizes requirements (AR2), selected shape (AR5), fit check (AR4), breadboard (AR7), and slices (AR8) into a single overview artifact. Serves as: (1) architectural context for execution agents — each executor sees where their slice fits, (2) deliverable — user gets a summary of decisions alongside the implementation | |

**Phase 2b: Slice Execution Loop — JIT planning + execution per slice**

| Part | Mechanism | Flag |
|------|-----------|:----:|
| **A11** | **Per-slice planner** — For each slice, agent takes slice affordances + verification command + Big Picture (AR11) + prior slice outputs, produces plan items with prerequisites scoped to that slice. Runs JIT before each slice executes, so later slices are informed by earlier execution results | |
| **A12** | **Light Atomize** — Specialist assignment (`assignSpecializations()`) + wave computation (`computeWaves()`) + deliverable assignment (`assignDeliverables()`) on one slice's plan items. No plan generation, no evaluation loop — the per-slice planner already did the decomposition | |
| **A13** | **Slice executor loop** — Outer loop iterates slices sequentially. Inner loop runs waves: parallel executors within a wave, sequential across waves. Slice verification command runs after final wave. Prior slice outputs available to next slice's planner | |

**Phase 3: Usability (merges with Synthesize/Verify) — output quality gate**

| Part | Mechanism | Flag |
|------|-----------|:----:|
| **A9** | **Usability gate** — After execution, evaluates output complexity. Simple outputs: pass through to Synthesize as-is. Complex outputs: generates usage walkthrough, getting-started guide, and worked examples as part of synthesis. Runs before or alongside Verify | |

**Flags:** None — all resolved.

---

## Fit Check (R × A)

| Req | Requirement | Status | A |
|-----|-------------|--------|---|
| R0 | Single session handles problem understanding → approach selection → architecture → implementation | Core goal | ✅ |
| R1 | Orchestrator identifies and compares multiple solution approaches before committing to one | Must-have | ✅ |
| R2 | Orchestrator catches blind spots and quality gaps during execution, not after | Must-have | ✅ |
| R3 | Output quality is production-ready without requiring follow-up sessions | Must-have | ✅ |
| R4 | Output is usable: either intuitive to use, or for complex products includes extensive documentation walking through usage flow | Must-have | ✅ |

**Notes:**
- A passes R1: A2 spike resolved — decision-axis seeding + distinctness evaluation makes shape generation feasible
- A passes R2: A3 spike resolved + A7 spike resolved — fit check catches requirement gaps, breadboard reveals hidden dependencies and orthogonal concerns
- A passes R3: A6 + A7 + A8 spikes resolved — shape detailing provides architecture, breadboard reveals topology, slicing produces testable increments with verification commands
- A passes R4: A9 evaluates output complexity from breadboard; simple outputs pass through, complex outputs get a documentation slice with usage walkthrough added to the slice list

---

## A × R (Parts → Requirements coverage)

| Part | Mechanism | Flag | R0: Single session | R1: Compare approaches | R2: Catch blind spots | R3: Quality | R4: Usability |
|------|-----------|:----:|:--:|:--:|:--:|:--:|:--:|
| **A1** | Requirements distillation | | ✅ | | ✅ | | |
| **A2** | Shape generation | | | ✅ | | | |
| **A3** | Fit check | | | ✅ | ✅ | | |
| **A4** | Shape selection | | ✅ | | | | |
| **A5** | Spike resolution | | | | ✅ | ✅ | |
| **A6** | Shape detailing | | ✅ | | | | |
| **A7** | Breadboarding | | | | ✅ | ✅ | |
| **A8** | Slicing | | ✅ | | | ✅ | |
| **A10** | Big Picture | | | | | ✅ | ✅ |
| **A11** | Per-slice planner | | ✅ | | ✅ | ✅ | |
| **A12** | Light Atomize | | | | | ✅ | |
| **A13** | Slice executor loop | | ✅ | | ✅ | ✅ | |
| **A9** | Usability planning | | | | | | ✅ |

**Notes:**
- A2 ✅ R1: Resolved via [spike-a2](./spike-a2-shape-generation.md) — decision-axis seeding + distinctness evaluation
- A3 ✅ R2: Resolved via [spike-a3](./spike-a3-fit-check.md) — evidence-first evaluation + critical stance
- A7 ✅ R2: Resolved via [spike-a7](./spike-a7-breadboarding.md) — wiring reveals hidden dependencies, fan-out patterns, conditional paths
- A7 ✅ R3: Resolved via [spike-a7](./spike-a7-breadboarding.md) — topology feeds slicing with structural insight A6's flat list can't provide
- A8 ✅ R3: Resolved via [spike-a8](./spike-a8-slicing.md) — vertical slices with verification commands
- A10 ✅ R3: Execution agents receive Big Picture as architectural context — each executor sees where their slice fits in the whole
- A10 ✅ R4: User gets a single-page summary of all architectural decisions alongside the implementation
- A11 ✅ R0: JIT planning means single session flows from shaping through per-slice execution without stopping
- A11 ✅ R2: Per-slice planner sees prior slice outputs — catches issues from earlier slices before planning next
- A11 ✅ R3: Focused decomposition per slice produces higher-quality plan items than monolithic decomposition of all slices at once
- A13 ✅ R0: Loop structure completes all slices in one session
- A13 ✅ R2: Slice verification after each slice catches problems before moving to the next
- A13 ✅ R3: Verification commands per slice ensure each increment is production-quality
- A9 ✅ R4: Evaluates output complexity from breadboard; adds documentation slice for complex outputs
