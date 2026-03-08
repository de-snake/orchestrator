# V3 Implementation Plan: Parallel + Error Handling

## Slice Summary

| Field | Value |
|-------|-------|
| **Slice** | V3: Parallel + Error Handling |
| **Parts** | A9 (parallel tool calls), A10 (failure reporting) |
| **Demo** | See parallel searches fire, see tool failure in findings |
| **Implementation target** | SKILL.md (subagent prompt template + depth rules + checkpoint format) |

---

## Affordance → Change Map

### New Affordances (V3)

| Affordance | What to add to SKILL.md |
|------------|------------------------|
| **N5 (upgraded)** — Parallel initial searches | Add parallelization instructions to the **subagent prompt template** — the 2 initial searches per question fire as parallel tool calls |
| **N8** — Record tool failures + attempt fallback | Add failure handling rules to the **depth rules** section |
| **U4** — Tool failure notices at checkpoint | Add "Tool Issues" section to the **checkpoint format** |

---

## Changes to SKILL.md

### Change 1: Parallel searches (subagent prompt template)

Add to the subagent prompt template instructions:

```
## Parallelization Rules
- Fire the 2 initial searches per question as parallel tool calls (single message, multiple tool uses)
- If researching multiple questions in this batch, fire all initial searches across all questions in parallel (up to 6 parallel calls)
- Thread-following (scrapes, reference chasing) stays sequential — these depend on search results
```

This goes inside the subagent prompt, not in the main orchestration. The main session already spawns one subagent per batch — parallelization happens within the subagent.

### Change 2: Failure handling (depth rules)

Add after rule 6 (Synthesize):

```
7. **Tool failures** — when a tool errors or returns empty results:
   - Try the fallback tool from the strategy table (e.g., exa fails → WebSearch)
   - If both primary and fallback fail, record as: `[Tool: X] — error — "message"`
   - Failed tools count toward the 6-call cap but NOT toward the 3-source minimum
   - Never silently skip a failure — always record it
```

### Change 3: Tool issues at checkpoint (recording format + checkpoint)

Add to the subagent recording format:

```
**Tool issues:** [any tool failures encountered, or "None"]
```

Add to the checkpoint presentation format:

```
### Tool Issues
- [List any tool failures from this batch]
- [User can decide to retry or skip]
```

Only show the Tool Issues section if there were failures.

---

## Verification Checklist

| # | Check | Pass? |
|---|-------|-------|
| 1 | Initial 2 searches per question fire in parallel (visible in subagent output) | |
| 2 | When researching 2-3 questions, searches across questions fire in parallel | |
| 3 | Thread-follows still happen sequentially after search results | |
| 4 | When a tool errors, fallback is attempted | |
| 5 | When both primary + fallback fail, failure recorded in findings | |
| 6 | Failed tools don't count toward 3-source minimum | |
| 7 | Tool issues surfaced at checkpoint (if any occurred) | |
| 8 | No failures are silently skipped | |

**V3 passes when all 8 checks pass.**

---

## Scope Note

These are all changes to the subagent's behavior (prompt template + depth rules). The main session orchestration doesn't change — it still spawns subagents per batch, receives findings, writes to file, presents checkpoints.
