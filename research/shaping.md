# Deep Research Skill — Shaping

## Frame

### Problem
- When entering an unfamiliar domain, research is shallow — first Google result, one blog post, done
- No systematic way to ensure breadth (multiple source types) or depth (following references, seeking contradictions)
- Easy to stop too early and miss important papers, failure modes, or alternative approaches
- No structured output — research findings live in chat history and get lost

### Outcome
- A repeatable research workflow that produces a reviewable document
- Research covers academic papers, blog posts, repos, talks, and failure modes
- Depth is enforced — multiple sources per question, thread-following, contradiction-seeking
- User stays in control via checkpoints — can steer, reprioritize, go deeper

---

## Requirements (R)

| ID | Requirement | Status |
|----|-------------|--------|
| R0 | Produce a structured research document with citations that can be reviewed, shared, and referenced later | Core goal |
| R1 | Decompose a topic into research questions across multiple categories (landscape, mechanics, comparison, case studies, failure modes) | Must-have |
| R2 | Use multiple source types per question — papers, blogs, repos, docs, talks — not just one | Must-have |
| R3 | Enforce minimum depth per question — at least 3 distinct sources before synthesizing | Must-have |
| R4 | Follow references — when a source cites a paper or repo, go read the primary source | Must-have |
| R5 | Seek contradictions — don't just collect agreeing sources, actively look for opposing views | Must-have |
| R6 | User checkpoints every 2-3 questions — user can steer, reprioritize, add questions, go deeper | Must-have |
| R7 | Cap depth per question to prevent infinite loops (hard limit on tool calls) | Must-have |
| R8 | Note recency of sources — flag outdated information | Nice-to-have |
| R9 | Gap analysis at the end — what do we know well, partially, not at all | Nice-to-have |
| R10 | Findings persist to files at each checkpoint — research can resume across conversations, building on prior results | Must-have |
| R11 | Works with the MCP tools we have (exa, firecrawl, arxiv) + summarize CLI | Must-have |
| R12 | Appetite: ~15 minutes per research session (a session = one invocation, may span multiple checkpoints) | Must-have |
| R13 | Parallelize tool calls where possible without losing quality — breadth searches can run in parallel, thread-following is sequential | Must-have |
| R14 | When a tool fails, report the failure in the output (source unavailable, tool error) — never silently skip | Must-have |

---

## A: Current Draft (Existing SKILL.md)

Four-phase workflow with question decomposition, research cycles, gap detection, and document output.

| Part | Mechanism | Flag |
|------|-----------|:----:|
| **A1** | **Question decomposition** — generate 10-15 questions across 5 categories, present to user for approval | |
| **A2** | **Tool strategy** — mapping of source types to MCP tools (exa for breadth, arxiv for papers, firecrawl for scraping, summarize CLI for YouTube) | |
| **A3** | **Per-question depth cycle** — 2 searches with different angles, 1-2 scrapes, 1-2 thread-follows, 3+ sources minimum, 6-call hard cap | |
| **A4** | **Checkpoints** — after every 2-3 questions, present findings + emerging themes + suggested adjustments to user | |
| **A5** | **Gap detection** — after all questions done, identify what we know well / partially / not at all | |
| **A6** | **Document output** — structured markdown with Q&A findings, thematic synthesis, key takeaways, source index | |

---

## Fit Check (R × A parts)

Which part of Shape A satisfies which requirement?

| Req | Requirement | Status | A1 | A2 | A3 | A4 | A5 | A6 |
|-----|-------------|--------|----|----|----|----|----|----|
| R0 | Produce a structured research document with citations that can be reviewed, shared, and referenced later | Core goal | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ |
| R1 | Decompose a topic into research questions across multiple categories (landscape, mechanics, comparison, case studies, failure modes) | Must-have | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| R2 | Use multiple source types per question — papers, blogs, repos, docs, talks — not just one | Must-have | ❌ | ✅ | ✅ | ❌ | ❌ | ❌ |
| R3 | Enforce minimum depth per question — at least 3 distinct sources before synthesizing | Must-have | ❌ | ❌ | ✅ | ❌ | ❌ | ❌ |
| R4 | Follow references — when a source cites a paper or repo, go read the primary source | Must-have | ❌ | ❌ | ✅ | ❌ | ❌ | ❌ |
| R5 | Seek contradictions — don't just collect agreeing sources, actively look for opposing views | Must-have | ❌ | ❌ | ✅ | ❌ | ❌ | ❌ |
| R6 | User checkpoints every 2-3 questions — user can steer, reprioritize, add questions, go deeper | Must-have | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ |
| R7 | Cap depth per question to prevent infinite loops (hard limit on tool calls) | Must-have | ❌ | ❌ | ✅ | ❌ | ❌ | ❌ |
| R8 | Note recency of sources — flag outdated information | Nice-to-have | ❌ | ❌ | ✅ | ❌ | ❌ | ❌ |
| R9 | Gap analysis at the end — what do we know well, partially, not at all | Nice-to-have | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ |
| R10 | Findings persist to files at each checkpoint — research can resume across conversations, building on prior results | Must-have | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| R11 | Works with the MCP tools we have (exa, firecrawl, arxiv) + summarize CLI | Must-have | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ |
| R12 | Appetite: ~15 minutes per research session | Must-have | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| R13 | Parallelize tool calls where possible without losing quality | Must-have | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| R14 | When a tool fails, report the failure in the output — never silently skip | Must-have | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |

**Legend:**
- A1 = Question decomposition
- A2 = Tool strategy
- A3 = Per-question depth cycle
- A4 = Checkpoints
- A5 = Gap detection
- A6 = Document output

**Notes:**
- R0: Only A6 (document output) delivers this. A3 produces findings but doesn't structure them into a document — A6 does.
- R2: A2 (tool strategy) maps source types to tools. A3 (depth cycle) enforces "2 searches with different angles." Both needed.
- R3–R5, R7–R8: All live inside A3's depth cycle rules — the per-question loop is where depth is enforced.
- R10: **No part addresses this.** No file persistence, no resume mechanism. Total gap.
- R12: **No part addresses this.** No appetite concept. 10-15 questions × depth cycle = unbounded time.
- R13: **No part addresses this.** A3 describes a sequential cycle with no parallelization guidance.
- R14: **No part addresses this.** A2 maps tools but has no error handling. A3 depth cycle doesn't mention failures.

### Summary

| Status | Count | Requirements |
|--------|-------|-------------|
| Covered | 10 | R0, R1, R2, R3, R4, R5, R6, R7, R8, R9, R11 |
| **Not covered** | **4** | **R10, R12, R13, R14** |

Shape A needs 4 new parts to pass.

**Selected shape:** A (only shape explored — passes fit check after adding A7-A10)

---

## Proposed New Parts

### A7: Checkpoint persistence

Write findings to a research file on disk at each checkpoint. On resume (new conversation), read the file to restore state.

| Part | Mechanism |
|------|-----------|
| **A7.1** | **Research state file** — `research-[topic-slug].md` in working directory. Contains: question list (with status: pending/done/skipped), findings per question (sources + synthesis), and session metadata (date, questions remaining) |
| **A7.2** | **Write at checkpoint** — after each batch of 2-3 questions, append findings to the state file before presenting to user. File is always valid markdown — even if session is interrupted, what's written is usable |
| **A7.3** | **Resume on invoke** — when `/deep-research` is invoked and a state file exists for the topic, read it, show what's been done, and offer to continue from where we left off (next pending question) or start fresh |

### A8: Session scoping (~15 min appetite)

Scope each session to fit within ~15 minutes. Research questions are prioritized; one session tackles a batch, not all.

| Part | Mechanism |
|------|-----------|
| **A8.1** | **Session budget** — each session researches **4-6 questions** (at 4-6 tool calls each = 16-36 calls, fits in ~15 min). Remaining questions stay pending in the state file for the next session |
| **A8.2** | **Priority ordering** — at checkpoint 1 (question approval), user assigns priority. Session tackles highest-priority questions first. Lower-priority questions may never get researched — and that's fine |
| **A8.3** | **Session end** — after the budgeted questions, run gap analysis on what's been done so far (not waiting for all questions), write final state, present summary. User can invoke again for another session |

### A9: Parallel tool calls

Run independent searches in parallel. Keep sequential flow where later calls depend on earlier results.

| Part | Mechanism |
|------|-----------|
| **A9.1** | **Parallel initial searches** — the 2 breadth searches per question (e.g., exa + arxiv) fire as parallel tool calls in a single message. They don't depend on each other |
| **A9.2** | **Sequential thread-following** — scrapes and follow-ups run after initial searches return, because they depend on what was found. These stay sequential |
| **A9.3** | **Parallel across questions** — when processing a batch of 2-3 questions at a checkpoint, the initial searches for all questions in the batch can fire in parallel (up to 4-6 parallel calls). Thread-following for each question happens after its own initial results return |

### A10: Tool failure reporting

When a tool errors or returns empty, record it in the findings — never silently skip.

| Part | Mechanism |
|------|-----------|
| **A10.1** | **Record failures as sources** — in the per-question findings, log failed tool calls with type "error": `[Tool: arxiv search_papers] — error — "connection timeout"`. This counts toward the research record but not toward the 3-source minimum |
| **A10.2** | **Attempt fallback** — if the primary tool fails, try the fallback from the tool strategy table (e.g., exa fails → WebSearch). Only record as error if both primary and fallback fail |
| **A10.3** | **Surface in checkpoint** — at each checkpoint, if any tool failures occurred, list them under a "Tool Issues" heading so the user can decide whether to retry or skip |

---

## Updated Fit Check (R × A parts)

| Req | Requirement | Status | A1 | A2 | A3 | A4 | A5 | A6 | A7 | A8 | A9 | A10 |
|-----|-------------|--------|----|----|----|----|----|----|----|----|----|----|
| R0 | Produce a structured research document with citations that can be reviewed, shared, and referenced later | Core goal | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | ✅ | ❌ | ❌ | ❌ |
| R1 | Decompose a topic into research questions across multiple categories (landscape, mechanics, comparison, case studies, failure modes) | Must-have | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| R2 | Use multiple source types per question — papers, blogs, repos, docs, talks — not just one | Must-have | ❌ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| R3 | Enforce minimum depth per question — at least 3 distinct sources before synthesizing | Must-have | ❌ | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| R4 | Follow references — when a source cites a paper or repo, go read the primary source | Must-have | ❌ | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| R5 | Seek contradictions — don't just collect agreeing sources, actively look for opposing views | Must-have | ❌ | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| R6 | User checkpoints every 2-3 questions — user can steer, reprioritize, add questions, go deeper | Must-have | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| R7 | Cap depth per question to prevent infinite loops (hard limit on tool calls) | Must-have | ❌ | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| R8 | Note recency of sources — flag outdated information | Nice-to-have | ❌ | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| R9 | Gap analysis at the end — what do we know well, partially, not at all | Nice-to-have | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| R10 | Findings persist to files at each checkpoint — research can resume across conversations, building on prior results | Must-have | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ | ❌ |
| R11 | Works with the MCP tools we have (exa, firecrawl, arxiv) + summarize CLI | Must-have | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| R12 | Appetite: ~15 minutes per research session | Must-have | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ |
| R13 | Parallelize tool calls where possible without losing quality | Must-have | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ |
| R14 | When a tool fails, report the failure in the output — never silently skip | Must-have | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ |

**Notes:**
- R0: Now covered by both A6 (document structure) and A7 (persistence to file — the document is written incrementally, not just at the end)
- R10: A7.1-A7.3 provide the full persistence mechanism — state file, write at checkpoint, resume on invoke
- R12: A8.1 caps at 4-6 questions per session. A8.3 defines clean session end with partial gap analysis
- R13: A9.1 parallelizes initial searches. A9.3 parallelizes across questions in a batch. A9.2 keeps thread-following sequential
- R14: A10.1-A10.3 cover recording, fallback attempts, and surfacing failures to user

### Summary

All 14 requirements now have at least one covering part. No gaps remain.

---

## Breadboard & Slices

Breadboard and slicing details are in [slices.md](./slices.md).

### Slice Summary

| # | Slice | Parts | Demo |
|---|-------|-------|------|
| V1 | Core loop works | A1-A6 | Run `/deep-research "RAG"`, get questions, research 2-3, see document |
| V2 | Persistence + session scoping | A7, A8 | Research 5 Qs, stop, invoke again, resume from Q6 |
| V3 | Parallel + error handling | A9, A10 | See parallel searches fire, see tool failure in findings |
