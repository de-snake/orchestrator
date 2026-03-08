# A8 Spike: What Replaces "Demo-able UI" for Backend Slicing?

## Context

The shaping methodology requires every slice to end in "demo-able UI" — visible proof that the slice works. For backend/infrastructure work there's no screen to demo. A8 needs to break a breadboard into vertical slices, but the slice boundary criterion is undefined.

Additionally, the orchestrator already has a concept of "waves" (parallel execution groups). The relationship between slices and waves needs to be understood.

## Goal

Understand what "demo-able" means for backend work, how an LLM determines slice boundaries from a breadboard, and how slices map to the existing wave system.

## Questions

| # | Question |
|---|----------|
| **A8-Q1** | What is the principle behind "demo-able UI"? What's the backend equivalent? |
| **A8-Q2** | How does an LLM determine slice boundaries from a breadboard? What structural properties mark a good boundary? |
| **A8-Q3** | What's the relationship between slices and the existing wave system? Are they the same thing, complementary, or orthogonal? |
| **A8-Q4** | Can we validate this — if we sliced the breadboard from breadboard-a.md, what would the slices look like? |

## Acceptance

Spike is complete when we can describe the slice boundary criterion for backend work, the procedure for slicing a breadboard, and how slices feed into Atomize's wave system.

---

## Answers

### A8-Q1: What's the principle behind "demo-able"?

"Demo-able UI" isn't about having a screen. The principle is: **each slice produces observable, verifiable output that proves progress without reading the code.**

For UI work, "observable" = a user can see it on screen.
For backend work, "observable" = the system can verify it through its interfaces.

| UI Demo | Backend Equivalent |
|---------|-------------------|
| "Click the button, see the result" | "Run the command, check the output" |
| "Load the page, see data" | "Call the API, verify the response" |
| "Type in search, see filtered results" | "Run the pipeline, inspect the artifact" |
| "Refresh, state persists" | "Run the test suite, all pass" |

**Backend "demo-able" = testable through interfaces.** Concretely:

- A test suite passes that exercises the slice's affordances
- A CLI command produces expected output
- An API endpoint returns expected response
- A pipeline phase runs and produces a valid artifact
- A log/metric confirms the right behavior

The criterion: **after completing this slice, what command can you run to prove it works?** If you can't name a concrete verification command, the slice isn't vertical — it's a horizontal layer.

### A8-Q2: How does an LLM determine slice boundaries?

From the breadboard, slice boundaries follow from three structural properties:

**1. Minimal testable path.** Find the shortest path through the wiring diagram that produces verifiable output. That's Slice 1. Each subsequent slice extends the path.

Example from a hypothetical backend breadboard:
- Slice 1: Data store + handler + one endpoint → "curl returns 200 with data"
- Slice 2: Add validation → "curl with bad input returns 400"
- Slice 3: Add caching → "second curl is faster, cache-hit header present"

**2. Orthogonal concern independence.** The breadboard reveals which affordances are orthogonal (independent). Orthogonal groups can be sliced independently — they don't need to be ordered relative to each other.

Example: authentication and logging touch different affordances. Either can be Slice 2 or Slice 3.

**3. Dependency order from wiring.** Affordances that are "wired into" by many others must come early. Affordances that only wire out to the final output can come late.

**Procedure for slicing a breadboard:**
1. Identify the "backbone" — the minimal path from input to verifiable output
2. That backbone is Slice 1
3. For remaining affordances, group by orthogonal concern
4. Order groups by: what has dependencies on Slice 1? (those come next) vs what is independent? (those can be reordered)
5. For each slice, write the verification command ("how do you prove this works?")

**Constraint for the LLM:** Every slice must include a `verification` field describing the concrete command/test that proves the slice works. If the agent can't write a verification command, the slice is horizontal.

### A8-Q3: Slices vs waves — what's the relationship?

They're **complementary, not the same:**

| Concept | Purpose | Granularity | Determined by |
|---------|---------|-------------|---------------|
| **Slice** | Implementation order (what to build first) | Coarse — a coherent group of affordances | Breadboard topology + testability |
| **Wave** | Execution parallelism (what can run at the same time) | Fine — individual plan items | Prerequisite DAG |

**A slice contains one or more waves.** Slicing groups affordances into implementation increments; Atomize then decomposes each slice into plan items and organizes those into waves.

```
Slice 1 (backbone)
├── Wave 0: [data store setup, handler scaffold]  (parallel)
├── Wave 1: [endpoint wiring, integration test]   (depends on wave 0)

Slice 2 (validation)
├── Wave 2: [validator, error handler]             (parallel)
├── Wave 3: [validation test]                      (depends on wave 2)
```

**How slices feed into Atomize:** Instead of Atomize receiving a flat detailed shape and inventing decomposition, it receives an ordered list of slices. For each slice:
- The affordances in the slice define what plan items to generate
- The verification command defines the acceptance criteria for the slice's final plan item
- Cross-slice dependencies define wave boundaries

This is a significant upgrade over the current system where Atomize must simultaneously invent architecture, decomposition, AND ordering.

### A8-Q4: Validating with breadboard-a.md

If we sliced the Shape A breadboard:

**Slice 1: Requirements + one shape (backbone)**
- AG1 (requirements-distiller) + AR2 (requirements artifact)
- AG2 (shape-generator) + AR3 (shapes artifact) — single shape, no refinement loop yet
- Verification: "Run pipeline with test input, inspect requirements artifact has numbered R's, inspect shapes artifact has one shape with parts"

**Slice 2: Shape quality (refinement loops)**
- AG3 + EV1 (distinctness evaluator, refinement loop for A2)
- Verification: "Run pipeline, generate 2 shapes, verify distinctness score > threshold"

**Slice 3: Fit check + selection**
- AG4 + EV2 (fit-checker + evidence audit)
- AG5 (shape-selector) + AR5 (selected shape)
- Verification: "Run pipeline, inspect fit-check-matrix has binary verdicts with part citations, inspect selected-shape artifact"

**Slice 4: Spikes + detailing**
- AG6 (researcher, conditional)
- AG7 (shape-detailer) + AR6 (detailed shape)
- Verification: "Run pipeline with a shape that has flagged unknowns, verify researcher resolves them. Run through to AR6, inspect it has parts + confidence + resource map"

**Slice 5: Breadboard + slicing + Atomize integration**
- A7 breadboarding agent + A8 slicing agent
- Modified Atomize receiving sliced input
- Verification: "Run full pipeline end-to-end, verify Atomize produces per-slice plan items with correct wave boundaries"

This is a natural vertical decomposition. Each slice is testable. The backbone (Slice 1) is the minimum viable pipeline. Each subsequent slice adds a quality mechanism.

## Conclusion

A8 is **feasible:**

1. **"Demo-able" for backend = testable through interfaces.** Each slice must include a verification command. If you can't name one, the slice is horizontal.
2. **Slice boundaries follow from breadboard topology:** minimal testable path (backbone) → orthogonal concerns → dependency order.
3. **Slices are coarser than waves.** Each slice contains one or more waves. Atomize decomposes slices into plan items; waves are computed from plan item prerequisites.
4. **Validated:** Slicing breadboard-a.md produces 5 natural vertical slices, each with a concrete verification command.

The mechanism is: **breadboard topology → minimal testable path (Slice 1) → extend by orthogonal concern → each slice includes verification command → Atomize generates plan items per-slice → waves computed within slices**.
