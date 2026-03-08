# Self-Documenting Orchestrator Output — Shaping

## Frame

### Source

> This /Users/ilya/.claude/telegram-crm was created as a result of session mlfe5kaw-uaex2z of orchestrator-clean. But I don't know how to use it and how it works.

> You want to solve it specifically for this project, but it's more about changing the orchestrator so the result of future work is already self-sufficient.

### Problem

- The orchestrator produces code artifacts but no "how to use this" layer
- A human receiving orchestrator output can't orient themselves — what's real, what's a stub, how to run it, what the architecture is
- The session artifacts (in `sessions/`) contain the plan and wave results, but they're internal orchestrator data — not designed for the consumer of the output
- Every orchestrator run will have this problem unless we fix it at the source

### Outcome

- Orchestrator output is self-documenting — a new person (or future-you) can pick it up and understand it without external help
- The consumer knows: what was built, how to run it, what's placeholder, what the architecture is, and what remains to be done

---

## Requirements (R)

| ID | Requirement | Status |
|----|-------------|--------|
| R0 | Orchestrator output must be self-sufficient — consumer can understand it without the orchestrator | Core goal |
| R1 | Consumer knows how to install and run the project | Must-have |
| R2 | Consumer can distinguish working code from empty placeholders/stubs | Must-have |
| R3 | Consumer understands the architecture (modules, data model, how they connect) | Must-have |
| R4 | Consumer knows what was planned vs. what was actually built | Must-have |
| R5 | Consumer knows what to do next (what remains, what the plan was) | Must-have |
| R6 | Solution works for any orchestrator run, not just telegram-crm | Must-have |

---

## Shapes

### A: Wire Dormant Summarization Into Output

Reuse the existing `summarization/` module. Instead of only writing to `sessions/{id}/summary/`, also place summary files into `sessions/{id}/output/` where the consumer looks.

| Part | Mechanism |
|------|-----------|
| **A1** | Add `summarize` phase to `phaseOrder` after `synthesize` |
| **A2** | Call existing `analyzeSession()` → `extractDecisions()` → `decomposeIntoModules()` → `generateSummary()` → `writeSummaryFiles()` |
| **A3** | Modify `writeSummaryFiles()` to also write into `output/` directory |

### B: New Documentation Agent

Create a new specialization that runs after execution. An LLM agent reads context (intent, plan, execution results, breadboard) and writes tailored project documentation into the output directory.

| Part | Mechanism |
|------|-----------|
| **B1** | New `documenter` specialization (analyst family) with a documentation prompt |
| **B2** | Agent receives: intent, execution plan, execution results, breadboard, deliverable manifest |
| **B3** | Agent writes: README.md, ARCHITECTURE.md, STATUS.md into `output/` |
| **B4** | Add `document` phase to `phaseOrder` after `synthesize` |

### C: Summarization for Operator + Agent for Consumer

Two mechanisms for two audiences. Dormant summarization produces session-level docs for the operator. New agent produces project-level docs for the code consumer.

| Part | Mechanism |
|------|-----------|
| **C1** | = A (session summary in `sessions/{id}/summary/`) |
| **C2** | = B (project docs in `sessions/{id}/output/`) |

---

## Fit Check

| Req | Requirement | Status | A | B | C |
|-----|-------------|--------|---|---|---|
| R0 | Orchestrator output must be self-sufficient — consumer can understand it without the orchestrator | Core goal | ✅ | ✅ | ✅ |
| R1 | Consumer knows how to install and run the project | Must-have | ❌ | ✅ | ✅ |
| R2 | Consumer can distinguish working code from empty placeholders/stubs | Must-have | ❌ | ✅ | ✅ |
| R3 | Consumer understands the architecture (modules, data model, how they connect) | Must-have | ✅ | ✅ | ✅ |
| R4 | Consumer knows what was planned vs. what was actually built | Must-have | ✅ | ✅ | ✅ |
| R5 | Consumer knows what to do next (what remains, what the plan was) | Must-have | ✅ | ✅ | ✅ |
| R6 | Solution works for any orchestrator run, not just telegram-crm | Must-have | ✅ | ✅ | ✅ |

**Notes:**
- A fails R1: The existing summarization module generates a session timeline and deliverable list, but doesn't produce "how to install and run" — it has no access to the project's actual tech stack or setup steps
- A fails R2: Module decomposer groups plans by area (database, search, etc.) but doesn't distinguish complete code from empty placeholders — it only sees plan titles, not code content
- B passes R1/R2: An LLM agent can read execution outputs and infer setup steps, and can identify stubs vs. working code from the execution context

**Selected shape: C**

---

## Fit Check (R × C)

| Req | Requirement | Status | C |
|-----|-------------|--------|---|
| R0 | Orchestrator output must be self-sufficient — consumer can understand it without the orchestrator | Core goal | ✅ |
| R1 | Consumer knows how to install and run the project | Must-have | ✅ |
| R2 | Consumer can distinguish working code from empty placeholders/stubs | Must-have | ✅ |
| R3 | Consumer understands the architecture (modules, data model, how they connect) | Must-have | ✅ |
| R4 | Consumer knows what was planned vs. what was actually built | Must-have | ✅ |
| R5 | Consumer knows what to do next (what remains, what the plan was) | Must-have | ✅ |
| R6 | Solution works for any orchestrator run, not just telegram-crm | Must-have | ✅ |

### Parts

| Part | Mechanism | Flag |
|------|-----------|:----:|
| **C1** | **Summarize phase** — session summary pipeline + project documentation agent | |
| C1.1 | `analyzeSession()` loads state + artifacts into `SessionAnalysis` struct: original/refined request, phase timeline, deliverables (completed plan titles), gaps (failed/skipped plan titles) | |
| C1.2 | `extractDecisions()` — LLM reads research artifacts + plan + intent, extracts 3-7 decisions with context/choice/reasoning/alternatives/tradeoffs. Heuristic fallback: constraints + preferences from intent. Writes `decisions.md`. | |
| C1.3 | `decomposeIntoModules()` — groups plan items by keyword heuristic. Per group: collects execution outputs, extracts file paths, builds `Module` with connections derived from `PlanItem.prerequisites` (cross-module edges → "Depends on" / "Required by"). If ≤3 modules, enriches with LLM. Writes `modules/*.md`. | |
| C1.4 | `generateReadme()` — session metadata, original request, refined intent, planned-vs-built status table (join `executionPlan.plans` ↔ `executionResult.planResults` by plan ID, render ✓/✗/○ + title + description), key outcomes summary. Writes `summary/README.md`. | |
| C1.5 | `generateTimeline()` — phase-by-phase with ✓/✗ status + duration, execution waves with per-plan status. Writes `timeline.md`. | |
| C1.6 | `generateGaps()` — failed/skipped plan descriptions + acceptance criteria from `executionPlan.plans`, plans that never ran (in plan but not in result), excluded scope from intent. Writes `gaps.md`. | |
| C1.7 | Phase wiring: add `'summarize'` to `phaseOrder`, `case 'summarize'` block calls `runSummarize()` then runs documenter agent. | |
| C1.8 | `buildDocPrompt()` — assembles prompt from C1.1 analysis + execution plan + execution results + breadboard + deliverable manifest. | |
| C1.9 | `runWrite(docPrompt, sessionId, 'documenter')` — documenter specialization (analyst family, same `runWrite()` as C1.2). LLM reads full execution context and writes project-level documentation. | |
| C1.10 | Write agent output to `sessions/{id}/output/`: README.md (setup + usage), ARCHITECTURE.md (module map + data model), STATUS.md (done vs placeholder vs next). | |

### Fit Check (C parts × R)

| Req | Requirement | Status | C1.1 | C1.2 | C1.3 | C1.4 | C1.5 | C1.6 | C1.7 | C1.8 | C1.9 | C1.10 |
|-----|-------------|--------|------|------|------|------|------|------|------|------|------|-------|
| R0 | Orchestrator output must be self-sufficient — consumer can understand it without the orchestrator | Core goal | | | | | | | | | ✅ | ✅ |
| R1 | Consumer knows how to install and run the project | Must-have | | | | | | | | | ✅ | |
| R2 | Consumer can distinguish working code from empty placeholders/stubs | Must-have | | | | | | | | | ✅ | |
| R3 | Consumer understands the architecture (modules, data model, how they connect) | Must-have | | | ✅ | | | | | | ✅ | |
| R4 | Consumer knows what was planned vs. what was actually built | Must-have | | | | ✅ | | | | | ✅ | |
| R5 | Consumer knows what to do next (what remains, what the plan was) | Must-have | | | | | | ✅ | | | ✅ | |
| R6 | Solution works for any orchestrator run, not just telegram-crm | Must-have | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |

**Notes:**
- C1.9 (documenter agent) uses the same `runWrite()` infrastructure as C1.2 (decision extraction). Not a new pattern — same mechanism, different prompt.
- R3: C1.3 covers modules + connections. C1.9 covers data model (ARCHITECTURE.md).
- R0-R2: C1.9 LLM agent infers setup steps, identifies stubs vs working code, produces self-sufficient project docs.
- R4/R5: covered by both deterministic C1 parts (C1.4, C1.6) and C1.9 (STATUS.md).

---

## Detail C: Breadboard

### Places

| # | Place | Description |
|---|-------|-------------|
| P1 | Summarize Phase | New phase in cli.ts, runs after synthesize |
| P2 | Session Storage | Existing artifacts + state on disk |
| P3 | Summary Output | `sessions/{id}/summary/` |
| P4 | Project Output | `sessions/{id}/output/` |

See [breadboard.md](./breadboard.md) for full affordance tables, data stores, wiring, and Mermaid diagrams.
