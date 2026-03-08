# V1 Implementation Plan: Core Loop Works

## Slice Summary

| Field | Value |
|-------|-------|
| **Slice** | V1: Core Loop Works |
| **Parts** | A1 (question decomposition), A2 (tool strategy), A3 (depth cycle), A4 (checkpoints), A5 (gap detection), A6 (document output) |
| **Demo** | Run `/deep-research "RAG"`, get questions, research 2-3, see document |
| **Implementation target** | SKILL.md at `~/.claude/skills/deep-research/SKILL.md` |

---

## Affordance → Implementation Map

Each V1 affordance maps to a section of SKILL.md that needs to work correctly. The "implementation" is: run the skill, observe each affordance, fix SKILL.md where behavior doesn't match.

### Phase 1: Question Decomposition

| Affordance | What it does | SKILL.md section | Pass criteria |
|------------|-------------|------------------|---------------|
| **N2** | Generate 10-15 questions across 5 categories | Phase 1: Question Decomposition | 10-15 questions produced, all 5 categories (L, M, C, S, F) represented |
| **U2** | Present question table to user | Phase 1: Presenting Questions | Table is readable, grouped by category, numbered with prefixes |

### Phase 2: Research Cycle

| Affordance | What it does | SKILL.md section | Pass criteria |
|------------|-------------|------------------|---------------|
| **N4** | Select next batch of 2-3 questions | Phase 2: Research Cycle (intro) | After checkpoint, 2-3 questions selected for next batch |
| **N5** | 2 initial searches per question (different angles) | Phase 2: Per-Question Depth Rules §1 | 2 searches per question, varying tool OR query frame (breadth/depth/implementation/criticism) |
| **N6** | Scrapes + thread-follows | Phase 2: Per-Question Depth Rules §2-3 | At least 1 scrape of a promising URL; at least 1 thread-follow (paper→repo, blog→paper, claim→contradiction) |
| **N7** | 3-source minimum + 6-call cap | Phase 2: Per-Question Depth Rules §4-5 | No question synthesized with <3 sources; no question exceeds 6 tool calls |
| **N9** | Synthesize finding with citations + recency | Phase 2: Recording Findings | Each question gets a finding with sources (title, URL, type, date), 2-4 paragraph synthesis, confidence level, open threads |
| **N11** | Present checkpoint to user | Phase 2: Checkpoints | After every 2-3 questions: findings + emerging themes + suggested adjustments presented |
| **U3** | Checkpoint summary (user steers) | Phase 2: Checkpoints | User can: approve, add questions, reprioritize, go deeper, skip |

### Phase 3-4: Gap Detection + Document

| Affordance | What it does | SKILL.md section | Pass criteria |
|------------|-------------|------------------|---------------|
| **N12** | Gap detection | Phase 3: Gap Detection | "Know well / partially / not at all" sections populated based on confidence levels |
| **N13** | Document assembly | Phase 4: Document Output | Full document with Q&A findings, thematic synthesis, key takeaways, source index |
| **U5** | Gap analysis display | Phase 3 output | Readable gap analysis with recommended follow-up |
| **U7** | Research document file | Phase 4: File Output | `research-[topic-slug].md` written to working directory |

---

## Implementation Steps

### Step 1: Dry-run validation

**Goal:** Run `/deep-research "RAG"` and observe every affordance.

**Procedure:**
1. Invoke `/deep-research "RAG"`
2. At checkpoint 1 (question review), verify N2 + U2:
   - Are there 10-15 questions?
   - Are all 5 categories present (L, M, C, S, F)?
   - Is the table formatted correctly?
3. Approve questions, let research begin
4. Observe the first batch (2-3 questions):
   - N5: Are 2 searches happening per question with different angles?
   - N6: Is at least 1 scrape and 1 thread-follow happening?
   - N7: Is the 6-call cap enforced? Are 3+ sources collected?
   - N9: Is each finding properly synthesized with citations?
5. At checkpoint 2, verify N11 + U3:
   - Are findings + themes + adjustments presented?
   - Can I steer (add/remove/reprioritize)?
6. After all batches, verify N12 + U5:
   - Is gap analysis populated?
7. Verify N13 + U7:
   - Is `research-rag.md` written?
   - Does it have all sections (Q&A, themes, takeaways, source index)?

### Step 2: Record failures

After the dry run, record which affordances passed and which failed. Expected categories:

| Category | Likely issues |
|----------|--------------|
| Question quality | Too generic, missing categories, wrong count |
| Depth enforcement | Not enough searches, skipping scrapes, ignoring thread-follows |
| Call cap | Exceeding 6 calls or stopping too early |
| Synthesis quality | Too shallow, missing citations, no confidence rating |
| Checkpoint format | Missing themes or adjustments section |
| Document structure | Missing sections, broken source index |

### Step 3: Fix SKILL.md

For each failing affordance, edit the corresponding SKILL.md section:

| Affordance | If failing... | Fix approach |
|------------|--------------|--------------|
| N2 | Wrong count or missing categories | Strengthen the decomposition instructions, add explicit count constraint |
| N5 | Not varying angles | Add concrete examples of angle pairs per category |
| N6 | Skipping scrapes/follows | Make thread-follow triggers more explicit, add "you MUST scrape at least 1 URL" |
| N7 | Cap violation | Add explicit counting instruction: "Before each tool call, count calls so far for this question" |
| N9 | Shallow synthesis | Add word minimum, require citing specific source numbers |
| N11 | Bad checkpoint format | Tighten the checkpoint template |
| N13 | Incomplete document | Make document template sections mandatory with validation checklist |

### Step 4: Re-run and verify

Run `/deep-research` again on a different topic to confirm fixes work. Repeat steps 2-3 if needed.

---

## Verification Checklist

Run this after each test session:

| # | Check | Pass? |
|---|-------|-------|
| 1 | 10-15 questions generated | |
| 2 | All 5 categories represented (L, M, C, S, F) | |
| 3 | User can edit questions at checkpoint 1 | |
| 4 | 2 searches per question with different angles | |
| 5 | At least 1 scrape per question | |
| 6 | At least 1 thread-follow observed across session | |
| 7 | 3+ distinct sources per question | |
| 8 | No question exceeds 6 tool calls | |
| 9 | Finding has: sources list, synthesis, confidence, open threads | |
| 10 | Checkpoint shows: findings + themes + adjustments | |
| 11 | User can steer at checkpoint (add/skip/reprioritize) | |
| 12 | Gap analysis has: well / partially / not at all | |
| 13 | Document written to `research-[topic].md` | |
| 14 | Document has: Q&A, themes, takeaways, source index | |
| 15 | Source index has: title, type, date, URL, used-in | |

**V1 passes when all 15 checks are marked pass on a single session.**

---

## Out of Scope (V2, V3)

These are wired in the breadboard but NOT implemented in V1:

| Affordance | Slice | What happens in V1 |
|------------|-------|---------------------|
| N1, U1, N14 | V2 | No resume detection — every invocation starts fresh |
| N3 | V2 | No priority ordering — questions researched in order |
| N10 | V2 | No incremental checkpoint persistence — document written once at end |
| U6 | V2 | No session budget summary — session runs until all questions done or user stops |
| N5 parallel | V3 | Searches run sequentially (Claude may parallelize naturally, but no explicit instruction) |
| N8, U4 | V3 | No structured failure reporting — tool errors handled ad-hoc |
