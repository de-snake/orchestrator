# Deep Research Skill — Slices

## Breadboard

### Places

| # | Place | Description |
|---|-------|-------------|
| P1 | Session Start | User invokes `/deep-research`, skill decides resume vs fresh |
| P2 | Question Review | User sees questions, edits, prioritizes |
| P3 | Research Cycle | Batch of 2-3 questions researched, checkpoint presented |
| P4 | Session End | Gap analysis + document output |
| P5 | State File | On-disk persistence (`research-[topic].md`) |

### UI Affordances

| # | Place | Affordance | Control | Wires Out | Returns To |
|---|-------|------------|---------|-----------|------------|
| U1 | P1 | Resume prompt ("Continue or start fresh?") | user choice | → N1 | — |
| U2 | P2 | Question table (categorized, with priority markers) | user edits | → N3 | — |
| U3 | P3 | Checkpoint summary (findings + themes + adjustments) | user steers | → N4 | — |
| U4 | P3 | Tool failure notices | render | — | — |
| U5 | P4 | Gap analysis (well / partially / not at all) | render | — | — |
| U6 | P4 | Session end summary ("5/12 done, invoke again") | render | — | — |
| U7 | P5 | Research document file | render | — | — |

### Code Affordances

| # | Place | Affordance | Control | Wires Out | Returns To |
|---|-------|------------|---------|-----------|------------|
| N1 | P1 | Check for existing state file | call | → U1 (if exists), → N2 (if fresh) | — |
| N2 | P2 | Generate questions (10-15, 5 categories) | call | → U2 | — |
| N2b | P2 | Write initial research file (questions only) | call | → P5 | — |
| N3 | P2 | Priority assignment + session budget (top 4-6) | call | → N4 | — |
| N4 | P3 | Select next batch (2-3 questions) | call | → N5a | — |
| N5a | P3 | Spawn research subagent (Task tool, general-purpose) with batch questions + depth rules | call | → N5b | — |
| N5b | P3 (subagent) | Subagent: searches + scrapes + thread-follows + synthesis (all tool calls stay in subagent context) | call | → N7 | → N9 |
| N7 | P3 (subagent) | Source minimum (3+) + 6-call cap | guard | → N8 | — |
| N8 | P3 (subagent) | Record tool failures + attempt fallback | call | → N9 | — |
| N9 | P3 | Receive synthesized findings from subagent (compact) | return | → N10 | — |
| N10 | P3 | Append findings to research file on disk | call | → P5 | — |
| N11 | P3 | Present checkpoint to user | call | → U3 | — |
| N12 | P4 | Gap detection (partial if budget exhausted, full if all done) | call | → U5, → U6 | — |
| N13 | P4 | Document assembly (themes, takeaways, source index — append to existing file) | call | → U7 | — |
| N14 | P1 | Read state file, restore question list + prior findings | call | → N4 | — |

### Breadboard Diagram

```mermaid
flowchart TB
    subgraph P1["P1: Session Start"]
        N1["N1: check state file"]
        U1["U1: resume prompt"]
        N14["N14: restore state"]
    end

    subgraph P2["P2: Question Review"]
        N2["N2: generate questions"]
        U2["U2: question table"]
        N3["N3: prioritize + budget"]
    end

    subgraph P3["P3: Research Cycle"]
        N4["N4: select next batch"]
        N5["N5: parallel searches"]
        N6["N6: scrapes + follows"]
        N7["N7: 3-source min / 6-call cap"]
        N8["N8: failure handling + fallback"]
        N9["N9: synthesize finding"]
        N10["N10: write state to disk"]
        N11["N11: present checkpoint"]
        U3["U3: checkpoint summary"]
        U4["U4: tool failure notices"]
    end

    subgraph P4["P4: Session End"]
        N12["N12: gap detection"]
        N13["N13: document assembly"]
        U5["U5: gap analysis"]
        U6["U6: session end summary"]
    end

    subgraph P5["P5: State File"]
        U7["U7: research-topic.md"]
    end

    %% Session start flow
    N1 -->|exists| U1
    U1 -->|continue| N14
    N14 --> N4
    N1 -->|fresh| N2
    U1 -->|start fresh| N2

    %% Question review
    N2 --> U2
    U2 -->|user edits| N3
    N3 --> N4

    %% Research cycle
    N4 --> N5
    N5 --> N6
    N6 --> N7
    N7 --> N8
    N8 --> U4
    N8 --> N9
    N9 --> N10
    N10 --> P5
    N10 --> N11
    N11 --> U3

    %% Checkpoint loop or end
    U3 -->|continue| N4
    U3 -->|budget exhausted| N12

    %% Session end
    N12 --> U5
    N12 --> U6
    N12 --> N13
    N13 --> U7

    classDef ui fill:#ffb6c1,stroke:#d87093,color:#000
    classDef nonui fill:#d3d3d3,stroke:#808080,color:#000

    class U1,U2,U3,U4,U5,U6,U7 ui
    class N1,N2,N3,N4,N5,N6,N7,N8,N9,N10,N11,N12,N13,N14 nonui
```

---

## Slices

### Why 3 slices

A7 (persistence) and A8 (session scoping) are tightly coupled — session scoping only makes sense with persistence (how would you continue?). A9 (parallelization) and A10 (error handling) are both small prompt additions that don't warrant separate slices.

### Sliced Breadboard

```mermaid
flowchart TB
    subgraph slice1["V1: CORE LOOP WORKS"]
        subgraph P2_1["P2: Question Review"]
            N2["N2: generate questions"]
            U2["U2: question table"]
        end
        subgraph P3_1["P3: Research Cycle"]
            N4["N4: select batch"]
            N5["N5: searches"]
            N6["N6: scrapes + follows"]
            N7["N7: depth guards"]
            N9["N9: synthesize"]
            N11["N11: present checkpoint"]
            U3["U3: checkpoint summary"]
        end
        subgraph P4_1["P4: Session End"]
            N12["N12: gap detection"]
            N13["N13: document assembly"]
            U5["U5: gap analysis"]
            U7["U7: research doc"]
        end
    end

    subgraph slice2["V2: PERSISTENCE + SESSION SCOPING"]
        subgraph P1_2["P1: Session Start"]
            N1["N1: check state file"]
            U1["U1: resume prompt"]
            N14["N14: restore state"]
        end
        N3["N3: prioritize + budget"]
        N10["N10: write state to disk"]
        U6["U6: session end summary"]
    end

    subgraph slice3["V3: PARALLEL + ERROR HANDLING"]
        N5b["N5: parallel searches (upgraded)"]
        N8["N8: failure + fallback"]
        U4["U4: tool failure notices"]
    end

    %% V1 internal wiring
    N2 --> U2
    U2 --> N4
    N4 --> N5
    N5 --> N6
    N6 --> N7
    N7 --> N9
    N9 --> N11
    N11 --> U3
    U3 -->|continue| N4
    U3 -->|done| N12
    N12 --> U5
    N12 --> N13
    N13 --> U7

    %% V2 wiring
    N1 -->|exists| U1
    U1 -->|continue| N14
    N14 --> N4
    N1 -->|fresh| N2
    U2 --> N3
    N3 --> N4
    N9 --> N10
    N10 --> U7
    N12 --> U6

    %% V3 wiring
    N5b -.->|replaces| N5
    N7 --> N8
    N8 --> U4
    N8 --> N9

    %% Force slice ordering
    slice1 ~~~ slice2
    slice2 ~~~ slice3

    style slice1 fill:#e8f5e9,stroke:#4caf50,stroke-width:2px
    style slice2 fill:#e3f2fd,stroke:#2196f3,stroke-width:2px
    style slice3 fill:#fff3e0,stroke:#ff9800,stroke-width:2px

    style P2_1 fill:transparent,stroke:#888,stroke-width:1px
    style P3_1 fill:transparent,stroke:#888,stroke-width:1px
    style P4_1 fill:transparent,stroke:#888,stroke-width:1px
    style P1_2 fill:transparent,stroke:#888,stroke-width:1px

    classDef ui fill:#ffb6c1,stroke:#d87093,color:#000
    classDef nonui fill:#d3d3d3,stroke:#808080,color:#000

    class U1,U2,U3,U4,U5,U6,U7 ui
    class N1,N2,N3,N4,N5,N5b,N6,N7,N8,N9,N10,N11,N12,N13,N14 nonui
```

### Slices Grid

|  |  |  |
|:--|:--|:--|
| **V1: CORE LOOP WORKS**<br>⏳ PENDING<br><br>• Validate existing SKILL.md end-to-end<br>• Question decomposition (A1)<br>• Tool strategy + depth cycle (A2, A3)<br>• Checkpoints + gap detection (A4, A5)<br>• Document output (A6)<br><br>*Demo: Run `/deep-research "RAG"`, get questions, research 2-3, see document* | **V2: PERSISTENCE + SESSION SCOPING**<br>⏳ PENDING<br><br>• State file write at checkpoint (A7)<br>• Resume detection on invoke (A7)<br>• Priority ordering at checkpoint 1 (A8)<br>• Session budget: 4-6 questions (A8)<br><br>*Demo: Research 5 Qs, stop, invoke again, resume from Q6* | **V3: PARALLEL + ERROR HANDLING**<br>⏳ PENDING<br><br>• Parallel initial searches (A9)<br>• Parallel across batch questions (A9)<br>• Failure recording + fallback (A10)<br>• Surface failures at checkpoint (A10)<br><br>*Demo: See parallel searches fire, see tool failure in findings* |

---

## V1: Core Loop Works

Validate that the existing SKILL.md produces a real research session end-to-end.

### Affordances in this slice

**UI Affordances**

| # | Place | Affordance | Control | Wires Out | Returns To |
|---|-------|------------|---------|-----------|------------|
| U2 | P2 | Question table (categorized) | user edits | → N2b | — |
| U3 | P3 | Checkpoint summary (findings + themes + adjustments) | user steers | → N4 | — |
| U5 | P4 | Gap analysis (well / partially / not at all) | render | — | — |
| U7 | P5 | Research document file | render | — | — |

**Code Affordances**

| # | Place | Affordance | Control | Wires Out | Returns To |
|---|-------|------------|---------|-----------|------------|
| N2 | P2 | Generate questions (10-15, 5 categories) | call | → U2 | — |
| N2b | P2 | Write initial research file (questions only) | call | → P5 | — |
| N4 | P3 | Select next batch (2-3 questions) | call | → N5a | — |
| N5a | P3 | Spawn research subagent with batch + depth rules | call | → N5b | — |
| N5b | P3 (subagent) | Subagent: searches + scrapes + follows + synthesis | call | → N9 | — |
| N9 | P3 | Receive synthesized findings from subagent | return | → N10 | — |
| N10 | P3 | Append findings to research file on disk | call | → P5 | — |
| N11 | P3 | Present checkpoint to user | call | → U3 | — |
| N12 | P4 | Gap detection | call | → U5 | — |
| N13 | P4 | Document assembly (append themes, takeaways, source index to file) | call | → U7 | — |

### What to verify

| Check | Pass criteria |
|-------|---------------|
| Questions generated | 10-15 questions across 5 categories (L, M, C, S, F) |
| User can edit | Checkpoint 1 lets user add/remove/reword questions |
| Depth rules enforced | 2 searches per question with different angles, 3+ sources |
| Thread-following | At least one follow-up scrape or reference-chase observed |
| 6-call cap | No question exceeds 6 tool calls |
| Checkpoint presentation | Findings + emerging themes + suggested adjustments shown |
| Gap analysis | Know well / partially / not at all sections populated |
| Document written | `research-[topic].md` with Q&A, themes, takeaways, source index |

### Likely fixes needed

The depth rules may be too aggressive or too loose. The document template may need tweaks. Checkpoint presentation may need work. V1 is validation — expect to iterate on SKILL.md.

---

## V2: Persistence + Session Scoping

Add A7 (state file) and A8 (session budget) to SKILL.md.

### Affordances added in this slice

**UI Affordances**

| # | Place | Affordance | Control | Wires Out | Returns To |
|---|-------|------------|---------|-----------|------------|
| U1 | P1 | Resume prompt ("Continue or start fresh?") | user choice | → N14 or → N2 | — |
| U6 | P4 | Session end summary ("5/12 done, invoke again") | render | — | — |

**Code Affordances**

| # | Place | Affordance | Control | Wires Out | Returns To |
|---|-------|------------|---------|-----------|------------|
| N1 | P1 | Check for existing state file | call | → U1 (if exists), → N2 (if fresh) | — |
| N14 | P1 | Read state file, restore questions + prior findings | call | → N4 | — |
| N3 | P2 | Priority assignment + session budget (top 4-6 questions) | call | → N4 | — |
| N10 | P3 | Write state to disk at checkpoint | call | → P5 | — |

### What to add to SKILL.md

1. **Session Start section** — before Phase 1, check for existing `research-[topic].md`. If found, present resume prompt. If resuming, read file, show what's done, continue from next pending question.

2. **Checkpoint persistence** — after each batch of 2-3 questions, write/update `research-[topic].md` with all findings so far. File is always valid markdown — even if session is interrupted, what's written is usable.

3. **Session budget** — each session researches 4-6 questions max. At checkpoint 1 (question approval), user assigns priority. Session tackles highest-priority first. Remaining questions stay pending for next session.

4. **Session end** — after budgeted questions done, run gap analysis on what's been researched so far (partial), write final state, present session end summary.

---

## V3: Parallel + Error Handling

Add A9 (parallel tool calls) and A10 (failure reporting) to SKILL.md.

### Affordances added in this slice

**UI Affordances**

| # | Place | Affordance | Control | Wires Out | Returns To |
|---|-------|------------|---------|-----------|------------|
| U4 | P3 | Tool failure notices at checkpoint | render | — | — |

**Code Affordances**

| # | Place | Affordance | Control | Wires Out | Returns To |
|---|-------|------------|---------|-----------|------------|
| N5 | P3 | Parallel initial searches (upgraded) | parallel call | → N6 | — |
| N8 | P3 | Record tool failures + attempt fallback | call | → U4, → N9 | — |

### What to add to SKILL.md

1. **Parallel searches** — the 2 breadth searches per question fire as parallel tool calls. When processing a batch of 2-3 questions, initial searches for all questions in the batch can fire in parallel (up to 4-6 parallel calls). Thread-following stays sequential.

2. **Failure recording** — when a tool errors or returns empty, record in findings as `[Tool: X] — error — "message"`. Counts toward research record but not toward 3-source minimum.

3. **Fallback attempts** — if primary tool fails, try fallback from strategy table. Only record as error if both primary and fallback fail.

4. **Surface at checkpoint** — if any tool failures occurred, list under "Tool Issues" heading so user can decide to retry or skip.
