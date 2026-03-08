# A6 Spike: What Detail Level Does Atomize Need From the Shape?

## Context

A6 breaks the selected shape into concrete parts that Atomize uses to generate plan items. Today, Atomize receives final-intent + enhanced-briefing and must simultaneously invent architecture AND plan tasks. The hypothesis is that providing a detailed shape would close quality gaps. But what level of detail is actually needed?

## Goal

Understand the concrete gaps between what Atomize receives today and what it would need to produce better plans, and whether shape detailing is the right mechanism to close those gaps.

## Questions

| # | Question |
|---|----------|
| **A6-Q1** | What does the plan generator currently receive, and where does it have to "invent" architecture? |
| **A6-Q2** | What concrete quality gaps in execution trace back to insufficient architectural guidance? |
| **A6-Q3** | What would a "detailed shape" need to contain to close those gaps? |
| **A6-Q4** | Is shape detailing the right phase for this, or should the enhanced-briefing itself be improved? |

## Acceptance

Spike is complete when we can describe the concrete output format of A6 that Atomize needs — or conclude that A6 isn't the right mechanism and propose where the fix belongs.

---

## Answers

### A6-Q1: Where does the plan generator invent architecture?

Evidence from real sessions reveals **5 types of architectural invention** the plan generator is forced to do:

1. **Decomposition strategy** — How to split work into parallel/serial items (research-first? write-first? interleaved?). The briefing doesn't prescribe this; the plan generator picks a strategy.

2. **Executor type determination** — Prompt says `executor_type: "pending"`, but the briefing's specificity forces the generator to match task descriptions to agent types (e.g., "Write the plan file..." = greenfield writing).

3. **Shared resource coordination** — When multiple tasks modify the same file, the plan generator must invent sequencing. In one session, 4 plans modify `executeWave.ts` but the DAG only captures high-level dependencies, not per-file ordering.

4. **Acceptance criteria inference** — The briefing contains detailed criteria buried in prose. The plan generator must extract and re-structure these into per-task acceptance criteria, often losing detail.

5. **Validation vs confirmation** — When research might contradict briefing assumptions, the plan generator has no signal about which parts of the briefing are proposals-to-validate vs hard constraints. It treats everything as confirmed.

### A6-Q2: What quality gaps trace back to missing architecture?

Two concrete examples from sessions:

**Gap 1: Research contradicts briefing, no way to reconcile.**
A briefing proposed 8 entity types. Research found only 6 valid + 2 missing. The writing task's acceptance criteria said "define all 8 entity types" AND "incorporate research improvements." The executor had to manually reconcile conflicting criteria — adding caveats to a structure that shouldn't have been committed to.

**Gap 2: Code location knowledge lost at plan boundary.**
The briefing cited specific file locations (e.g., `logger.ts:47-50`, `executeWave.ts:185,286,419`). The plan generator didn't inherit these references into plan items. The executor re-discovered what the briefing already found — 140 seconds and $0.60 of redundant work per task.

### A6-Q3: What would a detailed shape need to contain?

Based on the gaps, the shape detail output needs four things Atomize currently lacks:

1. **Parts with mechanisms** — Named parts (like shape parts in shaping methodology), each describing WHAT gets built and HOW. This gives Atomize a 1:1 mapping from parts to plan items, instead of forcing it to invent decomposition.

2. **Confidence markers** — Which parts are confirmed (hard constraints) vs proposals-to-validate (need research confirmation before execution). Atomize can then insert validation gates.

3. **Shared resource map** — Which parts touch the same files/systems, with required sequencing. Atomize can then set correct prerequisites beyond the logical dependency DAG.

4. **Inherited context** — Code references, research citations, and specific criteria that should flow from the shape into plan items, so executors don't re-discover what's already known.

### A6-Q4: Shape detailing or improved briefing?

**Both, but shape detailing is the right phase.**

The enhanced-briefing is a research synthesis — it describes what exists and what's possible. It shouldn't also prescribe architecture. That's a different concern.

Shape detailing sits between "here's what we know" (briefing) and "here are the tasks" (Atomize). Its job is exactly to make the architectural decisions that Atomize currently has to invent:
- How to decompose the work
- What's confirmed vs needs validation
- What touches what
- What context flows where

The briefing could be improved (better structure, fidelity markers), but the core gap is the missing architectural layer. Shape detailing fills it.

## Conclusion

A6 is **feasible with this output structure:**

```
Shape Detail Output:
├── Parts (named, with mechanisms)
│   ├── Part 1: [mechanism] — confidence: confirmed/proposed
│   ├── Part 2: [mechanism] — confidence: confirmed/proposed
│   └── ...
├── Shared Resource Map
│   ├── file/system → [parts that touch it] → required sequence
│   └── ...
├── Inherited Context (per part)
│   ├── Code references (file:line)
│   ├── Research citations
│   └── Specific acceptance criteria
└── Validation Gates
    └── [parts where research must confirm before execution]
```

Atomize then receives this instead of raw briefing, and generates plan items per-part with correct prerequisites, inherited context, and validation gates.

The mechanism is: **shape detail = architectural decisions + confidence markers + shared resource map + inherited context**.
