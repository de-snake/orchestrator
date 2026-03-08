# V2 Implementation Plan: Persistence + Session Scoping

## Slice Summary

| Field | Value |
|-------|-------|
| **Slice** | V2: Persistence + Session Scoping |
| **Parts** | A7 (checkpoint persistence), A8 (session scoping) |
| **Demo** | Research 5 Qs, stop, invoke again, resume from Q6 |
| **Implementation target** | SKILL.md |

---

## What V1 Already Covers

V1 pulled forward partial persistence:
- **N2b** — writes initial research file after question approval
- **N10** — appends findings to file after each checkpoint batch

What's **missing** for resume to work:
- The file doesn't track which questions are done vs pending
- No resume detection on invoke
- No session budget — runs until all questions done or user stops
- No session end summary

---

## Affordance → Change Map

### New Affordances (V2)

| Affordance | What to add to SKILL.md |
|------------|------------------------|
| **N1** — Check for existing state file | Add **Phase 0: Session Start** before Phase 1. Check if `research-[topic-slug]/` folder exists. |
| **U1** — Resume prompt | If folder exists, read `research.md`, show progress summary, ask "Continue or start fresh?" |
| **N14** — Restore state | If continuing: parse file for done/pending questions, skip to Phase 2 with remaining pending questions |
| **N3** — Priority + session budget | At checkpoint 1, user assigns priority. Session processes top **4-6 questions** only. |
| **U6** — Session end summary | When budget exhausted: "X/Y questions done. Invoke `/deep-research` again to continue." |

### Modified Affordances (changes to V1 behavior)

| Affordance | Current (V1) | Change (V2) |
|------------|-------------|-------------|
| **N2b** — Write initial file | Writes questions without status | Add `[pending]` / `[done]` status markers per question |
| **N10** — Append findings | Appends findings only | Also update question status from `[pending]` to `[done]` |
| **N12** — Gap detection | Runs after all questions | Runs after budget exhausted (partial) OR all questions (full) |

---

## Changes to SKILL.md

### Change 1: Add Phase 0 (Session Start)

Insert before Phase 1. New section:

```markdown
## Phase 0: Session Start

Before generating questions, check if research already exists for this topic.

1. Check if `[working-directory]/research-[topic-slug]/research.md` exists
2. If **exists**: read the file, count done vs pending questions, present:

   "Found existing research on [topic]: X/Y questions done. Continue or start fresh?"

3. If **continue**: skip Phase 1, go directly to Phase 2 with the next batch of pending questions
4. If **start fresh** or **no file exists**: proceed to Phase 1
```

### Change 2: Question status tracking in research file

Modify the Phase 1 file format. Questions get status markers:

```markdown
## Research Questions

### Landscape
| # | Status | Question |
|---|--------|----------|
| L1 | pending | ... |
| L2 | pending | ... |

### Mechanics
| # | Status | Question |
|---|--------|----------|
| M1 | pending | ... |
```

When a question is researched, update its status to `done`. This is what N14 parses on resume.

### Change 3: Session budget (Phase 2 modification)

Add to Phase 2 intro:

```markdown
### Session Budget

Each session researches **4-6 questions maximum** (~15 min appetite).

At checkpoint 1 (after question approval), the user can assign priority by reordering.
Process questions in the order listed — highest priority first.

When the session budget is reached (4-6 questions researched):
- Stop research
- Proceed to Phase 3 (partial gap analysis)
- Present session end summary
```

### Change 4: Session end summary (Phase 3/4 modification)

After gap analysis, add:

```markdown
### Session Summary

**Questions done this session:** [count]
**Total progress:** X/Y questions complete
**Remaining:** [list of pending question IDs]

To continue: invoke `/deep-research "[topic]"` — it will resume from where you left off.
```

---

## Verification Checklist

| # | Check | Pass? |
|---|-------|-------|
| 1 | Fresh invoke: no resume prompt shown, goes to Phase 1 | |
| 2 | Questions in file have `pending` status markers | |
| 3 | After researching a batch, question status updated to `done` in file | |
| 4 | Session stops after 4-6 questions (budget enforced) | |
| 5 | Partial gap analysis runs on done questions only | |
| 6 | Session end summary shows X/Y progress | |
| 7 | Re-invoke same topic: resume prompt appears | |
| 8 | Choose "continue": skips Phase 1, picks up from next pending question | |
| 9 | Choose "start fresh": overwrites file, runs Phase 1 | |
| 10 | Research file is always valid markdown (readable mid-session) | |

**V2 passes when all 10 checks pass across two sessions (first session + resume session).**

---

## Out of Scope (V3)

| Affordance | Slice | What happens in V2 |
|------------|-------|---------------------|
| N5 parallel | V3 | Searches still sequential (or naturally parallelized by Claude) |
| N8, U4 | V3 | No structured failure reporting |
