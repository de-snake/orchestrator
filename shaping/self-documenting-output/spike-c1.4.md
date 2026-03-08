# C1.4 Spike: generateReadme() vs R4

## Context

C1.4 (`generateReadme()`) fails R4: "Consumer knows what was planned vs. what was actually built." The function lists completed plan titles as "What Was Delivered" but never shows the original plan. The consumer sees what succeeded — not what was expected, what failed, or what was skipped. We need to understand what data is available and whether the gap is closable.

## Goal

Understand what `generateReadme()` actually renders, what plan/execution data exists in `SessionAnalysis`, and what would be needed to show planned-vs-built.

## Questions

| # | Question |
|---|----------|
| **C1.4-Q1** | What sections does `generateReadme()` produce, and what data populates each? |
| **C1.4-Q2** | Where does the "What Was Delivered" list come from, and what does it contain? |
| **C1.4-Q3** | What data exists for "what was planned"? Is the full execution plan available? |
| **C1.4-Q4** | What data exists for "what failed/was skipped"? How is it represented? |
| **C1.4-Q5** | Does the timeline (C1.5) already partially cover R4? What does it show that README doesn't? |

## Answers

### C1.4-Q1: What sections does `generateReadme()` produce?

`generateReadme()` (`summary-writer.ts:68-139`) renders these sections:

| Section | Data source | What it shows |
|---------|-------------|---------------|
| Title | `analysis.request.refined` (truncated to 80 chars) | Session name |
| Session metadata | `sessionId`, `state.createdAt`, `state.currentPhase`, `work.totalCost`, `work.totalDuration` | ID, date, phase, cost, duration |
| Original Request | `analysis.request.original` | Verbatim original prompt |
| Refined Intent | `analysis.request.refined` | Only shown if different from original |
| What Was Delivered | `analysis.outcomes.deliverables` | Bullet list of completed plan titles |
| Key Outcomes | `analysis.executionResult.summary` | LLM-generated execution summary |
| Success Criteria | `analysis.request.successCriteria` | Bullet list from intent |
| Documentation | Hardcoded links | Links to decisions.md, timeline.md, gaps.md, modules/ |

**What's missing:** No "What Was Planned" section. No comparison of plan vs result. No per-plan status (completed/failed/skipped). The consumer sees deliverables (successes) and success criteria (goals) but has no way to compare the two.

### C1.4-Q2: Where does "What Was Delivered" come from?

`session-analyzer.ts:108-117`:

```typescript
for (const wave of executionResult.waves) {
  for (const plan of wave.planResults) {
    if (plan.status === 'completed') {
      deliverables.push(plan.title);
    } else {
      gaps.push(`${plan.title} (${plan.status})`);
    }
  }
}
```

`deliverables` = titles of plans with `status === 'completed'` from `ExecutionResult.waves[].planResults`.

Each `PlanExecutionRecord` (`agent-formats.ts:256-266`) has: `planId`, `title`, `executorType`, `status` (completed/failed/skipped), `artifactName`, `retries`, `evaluations[]` (score/verdict/feedback), `costUsd`, `durationMs`.

**The list is title-only.** No description, no status indicator, no link to what was expected.

### C1.4-Q3: What data exists for "what was planned"?

Two sources:

**1. `SessionAnalysis.executionPlan: ExecutionPlanOutput`** — the ORIGINAL plan before execution.

Contains `plans: PlanItem[]` where each `PlanItem` has:
- `id` (e.g., `'p1'`)
- `title`
- `description` — what the plan item is supposed to do
- `executorType` — the specialist type
- `prerequisites: string[]` — dependency IDs
- `complexity` — low/medium/high
- `acceptanceCriteria: string[]` — what "done" means
- `wave?: number` — execution order
- `deliverable?: string` — filename this plan writes to

Also has `summary: string` — high-level plan summary, and optional `deliverables: Deliverable[]` — top-level deliverable list with filenames and descriptions.

**2. `SessionAnalysis.executionResult: ExecutionResult`** — what ACTUALLY happened.

Contains `waves: WaveResult[]` → `planResults: PlanExecutionRecord[]` with per-plan `status`, `retries`, `evaluations[]`.

**The full plan exists.** `executionPlan.plans` is the complete list of what was intended. `executionResult.waves[].planResults` is the complete list of what happened. Both are available in `SessionAnalysis`. The README just doesn't use the plan side.

### C1.4-Q4: What data exists for failures/skips?

`analysis.outcomes.gaps` contains `"${plan.title} (${plan.status})"` for every plan where `status !== 'completed'`. This is used by `generateGaps()` (C1.6), not by `generateReadme()`.

Additionally, `PlanExecutionRecord` has:
- `evaluations: Array<{ score: number; verdict: string; feedback: string }>` — why a plan was retried or failed
- `retries: number` — how many attempts

This data exists but is only shown in the timeline (C1.5), not in the README.

### C1.4-Q5: Does the timeline (C1.5) partially cover R4?

Yes. `generateTimeline()` (`summary-writer.ts:200-250`) renders:

- Phase-by-phase status with `✓`/`✗`/`○` markers and durations
- **Execution Waves** section: for each wave, lists every plan with `✓`/`✗`/`○` + title + duration + cost

This means the timeline DOES show planned-vs-built at the plan level — every plan appears with its completion status. But:

1. **It's chronological, not comparative.** Plans are grouped by wave, not compared against the original plan.
2. **No descriptions.** Only titles + status. Consumer doesn't know what each plan was supposed to do.
3. **No acceptance criteria.** Consumer can't tell if a "completed" plan actually met its goals vs just ran without error.
4. **It's in timeline.md, not README.md.** Consumer must navigate to a secondary document to see any planned-vs-built information.

## Gap Analysis

### What R4 requires

R4: "Consumer knows what was planned vs. what was actually built."

Two things needed:
1. **What was planned** — the full list of intended work items with descriptions
2. **What was built** — per-item completion status, ideally against acceptance criteria

### What C1.4 delivers

| Need | Status | What exists |
|------|--------|-------------|
| What was planned | Missing | README shows deliverables (completed titles only). No "plan" section. |
| What was built (status) | Partial | "What Was Delivered" lists completions. Failures are in gaps.md, not README. |
| Comparative view | Missing | No side-by-side or status-per-plan. Consumer must cross-reference README + gaps.md + timeline.md manually. |

### Data sources that could close the gap

| Gap | Data source | Where it lives | What it provides |
|-----|-------------|-----------------|-----------------|
| Full plan list | `ExecutionPlanOutput.plans` | `analysis.executionPlan.plans` | All plan items with title, description, acceptance criteria |
| Plan summary | `ExecutionPlanOutput.summary` | `analysis.executionPlan.summary` | High-level plan intent |
| Per-plan status | `PlanExecutionRecord.status` | `analysis.executionResult.waves[].planResults` | completed/failed/skipped per plan |
| Plan-to-result join | `PlanItem.id` ↔ `PlanExecutionRecord.planId` | Both in `SessionAnalysis` | Join plan (intended) with result (actual) by ID |
| Deliverable files | `PlanItem.deliverable` + `Deliverable[]` | `analysis.executionPlan` | What files were supposed to be produced |

**The join is straightforward.** Both `PlanItem` and `PlanExecutionRecord` share a plan ID. Iterating `executionPlan.plans` and looking up each plan's status in `executionResult.waves[].planResults` produces a complete planned-vs-built table. All data is already in `SessionAnalysis`.

## Acceptance

Spike is complete. The gap is:

`generateReadme()` only shows the "completed" side of execution results. The full plan (`executionPlan.plans`) and per-plan execution status (`executionResult.waves[].planResults`) are both available in `SessionAnalysis` and share a joinable ID. A planned-vs-built section could be added to `generateReadme()` with deterministic code — no LLM needed. Iterate `executionPlan.plans`, look up each plan's status from `executionResult`, render a status table.
