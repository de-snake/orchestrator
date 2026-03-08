# C1.5 Spike: generateTimeline() vs R4

## Context

C1.5 (`generateTimeline()`) is marked ✅ for R4: "Consumer knows what was planned vs. what was actually built." The Execution Waves section lists every plan with a ✓/✗ status marker. But the C1.3 and C1.4 spikes revealed that ✅ marks were overly generous — so this spike verifies whether the timeline genuinely satisfies R4.

## Goal

Determine whether `generateTimeline()` actually gives the consumer a planned-vs-built picture, or whether it only shows execution results without the "planned" side.

## Questions

| # | Question |
|---|----------|
| **C1.5-Q1** | What does `generateTimeline()` render, section by section? |
| **C1.5-Q2** | Does the Execution Waves section show all plans (including those that weren't executed)? |
| **C1.5-Q3** | What data from `PlanExecutionRecord` is used vs available but unused? |
| **C1.5-Q4** | Does the timeline show what was *planned* — or only what was *executed*? |

## Answers

### C1.5-Q1: What does `generateTimeline()` render?

`generateTimeline()` (`summary-writer.ts:200-250`) produces two sections:

**Section 1: Phase timeline** (lines 208-227)

For each phase in `analysis.work.phases`:
```
## ✓ Phase Name (duration)

**Started**: date
**Ended**: date

**Artifacts**:
- `artifact-name` (type)
```

Shows orchestrator phases (init, question, context, execute, etc.) with completion status and timing. This is operational metadata — useful for the operator, but tells the consumer nothing about what was planned or built.

**Section 2: Execution Waves** (lines 230-247)

For each wave in `analysis.executionResult.waves`:
```
### ✓ Wave 1

- ✓ **Plan Title** (duration) - $cost
- ✗ **Failed Plan** (duration) - $cost
```

Shows per-plan completion status within execution waves. This is the R4-relevant section.

### C1.5-Q2: Does it show all plans, including unexecuted ones?

**No.** The timeline iterates `executionResult.waves[].planResults` — only plans that were actually executed (or attempted) appear. Plans that were in `executionPlan.plans` but never reached execution (e.g., because an earlier wave failed and execution stopped) would NOT appear.

The data source is `ExecutionResult` (what happened), not `ExecutionPlan` (what was intended). Any plan that was skipped before execution started is invisible.

### C1.5-Q3: What data is used vs available?

`PlanExecutionRecord` fields (`agent-formats.ts:256-266`):

| Field | Type | Used by timeline? |
|-------|------|-------------------|
| `planId` | `string` | No |
| `title` | `string` | Yes — rendered as bold text |
| `executorType` | `string` | No |
| `status` | completed/failed/skipped | Yes — mapped to ✓/✗/○ marker |
| `artifactName` | `string` | No |
| `retries` | `number` | No |
| `evaluations` | `Array<{score, verdict, feedback}>` | No |
| `costUsd` | `number` | Yes — appended as `$X.XXXX` |
| `durationMs` | `number` | Yes — formatted as duration |

**Unused but potentially valuable for R4:**
- `evaluations` — contains score, verdict, and feedback explaining *why* a plan succeeded or failed
- `retries` — shows how many attempts were needed
- `executorType` — shows what kind of agent ran the plan

### C1.5-Q4: Does the timeline show planned or only executed?

**Only executed.** The timeline draws entirely from `ExecutionResult`, never from `ExecutionPlan`. It answers "what happened during execution" — not "what was the plan."

Concretely, the timeline is missing:

1. **Plan descriptions** — what each plan was *supposed* to do (available in `PlanItem.description`)
2. **Acceptance criteria** — what "done" means for each plan (available in `PlanItem.acceptanceCriteria`)
3. **Plans that never ran** — if execution stopped at wave 2, wave 3+ plans are invisible
4. **Plan-to-result comparison** — no indication of whether a "completed" plan actually met its acceptance criteria vs just ran without crashing

## Gap Analysis

### What R4 requires

R4: "Consumer knows what was planned vs. what was actually built."

The key word is **"vs."** — a comparison between intent and outcome.

### What C1.5 delivers

The Execution Waves section shows **what was executed and whether it succeeded.** It does NOT show:
- What the plan *was* (intent side)
- Plans that never reached execution
- Whether completed plans met their acceptance criteria

### Revised fit assessment

| Aspect of R4 | C1.5 status | Why |
|---------------|-------------|-----|
| "What was planned" | ❌ | No plan descriptions, no acceptance criteria, draws only from ExecutionResult |
| "What was actually built" | Partial | Shows ✓/✗ per executed plan, but not what was built — only that it completed |
| "Planned vs built" comparison | ❌ | No comparison. Only the "built" side is shown. |

**C1.5 should be ❌ for R4**, not ✅. The timeline shows execution results chronologically — it does not give the consumer a planned-vs-built picture.

The timeline is useful for a different purpose: understanding the *flow* of work (what ran when, how long it took, what cost). This is operational context, not planned-vs-built.

### Data sources that could close the gap

Same as C1.4 spike — `executionPlan.plans` joined with `executionResult.waves[].planResults` by plan ID. But the timeline may not be the right place for this comparison — it's a chronological document. The planned-vs-built view is better suited to the README (C1.4) or a dedicated status section.

## Acceptance

Spike is complete. **C1.5 does not satisfy R4.** It shows execution results (✓/✗ per plan) but not the plan itself. The ✅ in the fit check should be revised to ❌. The timeline serves a different purpose — chronological operational context — and R4 is better addressed by fixing C1.4 (README planned-vs-built table) or delegating to C2.
