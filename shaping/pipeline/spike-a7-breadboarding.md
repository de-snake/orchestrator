# A7 Spike: What Does Breadboarding Look Like for Backend/Code-Only Work?

## Context

The shaping methodology defines breadboarding in terms of UI Affordances (things users see) and Non-UI Affordances (data stores, handlers, services). For backend/infrastructure work, there is no UI. A7 needs to produce a breadboard that reveals orthogonal concerns, shared dependencies, and wiring — but what are the "affordances" and "places" when there's no screen?

We already have a data point: `breadboard-a.md` breadboards Shape A itself (a backend pipeline) using agents, artifacts, and evaluators as affordances. That worked. The question is whether this generalizes to arbitrary backend tasks.

## Goal

Understand what "affordances" and "places" mean for backend work, what a useful breadboard looks like, and whether the value proposition (reveal orthogonal concerns, shared dependencies) holds without UI.

## Questions

| # | Question |
|---|----------|
| **A7-Q1** | What are "affordances" for backend work? What's the equivalent of "things users see" and "data stores, handlers"? |
| **A7-Q2** | What are "places" for backend work? What's the equivalent of "pages" or "screens"? |
| **A7-Q3** | Does breadboarding add value over A6 (shape detailing)? A6 already produces parts with mechanisms, shared resource maps, and wiring. What does the breadboard add? |
| **A7-Q4** | Can we validate this — does the breadboard we already made (breadboard-a.md) actually reveal something that the shape parts table didn't? |

## Acceptance

Spike is complete when we can describe the affordance taxonomy for backend work and articulate what breadboarding adds over shape detailing — or conclude that A7 is redundant with A6.

---

## Answers

### A7-Q1: What are "affordances" for backend work?

The shaping methodology's two categories map directly:

| Shaping Methodology | Backend Equivalent | Examples |
|---------------------|-------------------|----------|
| **UI Affordances** (things users/callers see and interact with) | **Interface Affordances** — observable boundaries of the system | API endpoints, CLI commands, config files, event emitters, exported functions, artifact schemas |
| **Non-UI Affordances** (data stores, handlers, services) | **Implementation Affordances** — internal components | Handlers, services, data stores, queues, caches, validators, transformers |

The key insight: "UI" doesn't mean "graphical." It means "the interface that callers interact with." For a backend system, callers are other code, other services, or the orchestrator pipeline itself. The interface affordances are:

- **Inputs the component accepts** (function signatures, API contracts, artifact schemas)
- **Outputs the component produces** (return values, artifacts, side effects)
- **Events the component emits** (logs, metrics, state transitions)

### A7-Q2: What are "places" for backend work?

| Shaping Methodology | Backend Equivalent | Examples |
|---------------------|-------------------|----------|
| **Places** (pages, screens, views) | **Modules / boundaries** — distinct areas of the system where changes land | Pipeline phases, service boundaries, packages, layers (data/logic/interface) |

For the orchestrator specifically:
- Each pipeline phase is a "place"
- Each agent type is a "place"
- Each artifact format is a "place"
- The execution engine (wave runner) is a "place"

### A7-Q3: Does breadboarding add value over A6?

A6 (shape detailing) produces:
- Parts with mechanisms
- Confidence markers
- Shared resource map
- Inherited context
- Validation gates

Breadboarding adds:
- **Concrete component names and signatures** — A6 says "authentication handler"; breadboard says "N3: validateJWT(token) → {userId, roles}" with specific wires in and out
- **Wiring diagram** — A6 lists shared resources; breadboard shows the actual data flow graph (what calls what, what reads what)
- **Orthogonal concern discovery** — When you lay out affordances spatially in places, you see which concerns are independent (can be built in parallel) and which are entangled. The parts table is a flat list; the breadboard is a topology.

**The value is in the wiring.** A6 knows the parts. A7 knows how they connect.

### A7-Q4: Does breadboard-a.md validate this?

Yes. Comparing Shape A's parts table vs its breadboard:

**Parts table showed:**
- A1-A6 as sequential phases with mechanisms

**Breadboard revealed:**
1. **AR1 fans out to 3 places** — enhanced-briefing is consumed by A1, A2, AND A6. The parts table makes it look like a sequential chain; the breadboard shows it's a fan-out pattern.
2. **Two independent refinement loops** — A2 (distinctness) and A3 (evidence audit) have internal loops that are orthogonal. The parts table lists them sequentially; the breadboard shows they're independent patterns.
3. **A5 is conditional with two paths** — The parts table says "spike resolution." The breadboard shows two distinct paths: unknowns → researcher, no unknowns → passthrough. This affects execution time estimates.
4. **Atomize receives TWO inputs** — AR6 (detailed shape) AND AR2 (requirements). The parts table implies A6 feeds Atomize; the breadboard shows requirements also flow through directly.

These are real architectural insights that weren't visible in the flat parts list.

## Conclusion

A7 is **not redundant with A6** and is **feasible for backend work:**

1. **Affordances map directly** — "UI affordances" = interface boundaries (inputs, outputs, contracts); "Non-UI affordances" = internal components (handlers, stores, services).
2. **Places map directly** — "Pages/screens" = module boundaries, pipeline phases, service boundaries.
3. **Value is in wiring** — A6 knows the parts; A7 knows how they connect. The topology reveals fan-out patterns, orthogonal concerns, conditional paths, and shared dependencies that a flat parts list hides.
4. **Already validated** — breadboard-a.md proved the pattern works for this exact kind of system.

The mechanism is: **shape detailing (A6) → breadboarding agent maps parts into interface + implementation affordances per place, with wiring → reveals topology that A6's flat list can't show**.
