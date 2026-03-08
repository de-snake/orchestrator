# Spike: Research Depth Mechanics

## Context

We've configured four MCP servers (exa, firecrawl, arxiv, youtube-transcript) to power the deep-research skill. Before finalizing the skill's tool strategy and depth rules, we need to understand how each tool actually behaves — what it returns, where it excels, and where it falls short.

## Goal

Learn the practical characteristics of each research tool so we can write informed depth rules in the skill.

## Test Topic Used

**RAG (Retrieval Augmented Generation)** — chosen because it has papers, blog posts, repos, YouTube talks, and comparisons across all source types.

---

## Findings

### B3-Q1: Exa vs Arxiv

**Status:** Done

#### Exa (`web_search_exa`)
- Returns **mixed results**: arxiv papers, blog posts (Microsoft, Medium), Springer articles — all in one query
- Includes full text snippets (long, rich content inline)
- Results are **broad but noisy** — a single query returned 2 arxiv papers, 1 Microsoft blog, 1 Springer article, 1 Medium post
- Good for **discovery** — finding what source types exist for a topic
- Does NOT return structured metadata (no author list, no categories, no publish dates in a clean format)
- `get_code_context_exa` is excellent for GitHub/docs — returned LangChain RAG tutorials, code snippets, and docs in a single call

#### Arxiv (`search_papers`)
- Returns **structured metadata**: id, title, authors, abstract, categories, publish date, PDF URL
- Results are **focused and academic** — only papers, no blog noise
- Supports category filtering (`cs.CL`, `cs.AI`) and date ranges — very precise
- Abstracts are complete and clean
- Papers can be downloaded and read in full via `download_paper` + `read_paper`

#### Key Insight: Complementary, Not Overlapping
- **Exa for breadth**: "What exists on this topic?" — finds blogs, repos, papers, docs in one sweep
- **Arxiv for depth**: "What does the academic literature say?" — precise, structured, filterable
- **Exa finds papers too**, but with less metadata and no full-text download
- **Use both**: Exa first to survey the landscape, then Arxiv to drill into specific papers found

---

### B3-Q2: Firecrawl Content Quality

**Status:** Done

#### GitHub README (FLARE repo)
- Got full README content: description, setup instructions, code blocks, citation
- Also got repo metadata: stars (666), forks (59), contributors, last commit date
- **Quality: Good** — usable for "is this project active? what does it do?"
- **Noise: Medium** — lots of GitHub chrome (navigation, login prompts, file tables) mixed in
- `onlyMainContent: true` helps but doesn't fully strip GitHub UI

#### Blog Post (Microsoft RAG techniques)
- Got **excellent full article content**: all 6 sections (full-text search, vector search, chunking, hybrid search, query rewriting, re-ranking)
- Clean, well-structured markdown with headers and lists
- Also got sidebar/footer content (related posts, author bio) but minimal noise
- **Quality: Excellent** — this is the sweet spot for Firecrawl
- `onlyMainContent: true` worked well here

#### Summary
| Source Type | Quality | Noise Level | Recommendation |
|-------------|---------|-------------|----------------|
| Blog posts | Excellent | Low | Primary use case for Firecrawl |
| GitHub READMEs | Good | Medium | Use Firecrawl, but `exa.get_code_context_exa` may be faster for overview |
| Arxiv papers | Not tested directly | — | Use arxiv `read_paper` instead; Firecrawl on arxiv HTML pages is wasteful |

---

### B3-Q3: Multi-Search Patterns

**Status:** Done

#### What We Observed

A single search (even with a good query) returns a **biased slice**:
- Exa query "RAG techniques 2024 2025" → heavy on survey papers, light on implementations
- Exa query "RAG research paper arxiv" → different set, more systematic reviews
- Arxiv query `ti:"retrieval augmented generation"` → specific papers with RAG in title (FLARE, CoRAG, Parametric RAG, DP-KSA)

**No single query covers the space.** The three searches above had almost zero overlap in results.

#### Pattern: Vary Query Angle, Not Just Keywords

Effective multi-search means changing the **angle**, not just adding synonyms:
1. **Breadth query** (Exa): broad topic terms → surveys, overviews, blog posts
2. **Depth query** (Arxiv): title-specific or category-filtered → seminal papers
3. **Implementation query** (Exa code search): "how to build X" → repos, tutorials, docs
4. **Failure/criticism query** (Exa): "X problems" or "X limitations" → contrarian sources

#### Concrete Rule for the Skill

Per question, require **at least 2 searches with different angles**:
- Different tools (exa + arxiv) OR different query frames (survey vs implementation vs failure)
- This naturally produces 6-10 distinct sources per question from which to pick the best 3+

---

### B3-Q4: Thread-Following Mechanics

**Status:** Done

#### What "Follow This Thread" Means in Practice

From the spike, we observed natural thread-following patterns:

1. **Paper → Repo**: Arxiv FLARE paper (2305.06983) → GitHub repo `jzbjyb/FLARE` → scraped README for implementation details
2. **Blog → Paper**: Microsoft blog mentioned RAG techniques → could follow to the original RAG paper by Lewis et al.
3. **Search → Scrape**: Exa found Microsoft blog URL → Firecrawl scraped full content
4. **Paper → Paper**: Arxiv results cited other papers (e.g., "first introduced by Meta AI in 2020") → could follow to original

#### How to Express This in the Skill Prompt

The key is **conditional triggers**, not unbounded recursion:

```
After each search result, check:
- Does it reference a specific paper? → fetch that paper via arxiv
- Does it mention a GitHub repo? → scrape the README via firecrawl
- Does it make a claim about X? → search for a contradicting source
- Does it reference a primary source for a key claim? → go read that source

Stop following threads when:
- You have 3+ distinct sources that agree on the answer
- The thread leads to a source older than 5 years (unless it's foundational)
- You've done 6+ tool calls for a single question
```

#### The 6-Call Cap

A practical depth limit per question:
- 2 initial searches (different angles)
- 1-2 follow-up scrapes (most promising leads)
- 1-2 thread-follows (paper referenced, repo mentioned, contradiction sought)
- **Total: 4-6 tool calls per question**
- This prevents infinite loops while ensuring real depth

---

### B3-Q5: YouTube Transcript

**Status:** Resolved — replaced MCP server with `npx @steipete/summarize`

The `youtube-transcript` MCP server (`@kimtaeyoon83/mcp-server-youtube-transcript`) was **non-functional**:
- Returned `[object Object]` or "Could not find captions" for all tested videos

**Replacement:** `npx -y @steipete/summarize` (steipete/summarize, 2.2k stars, MIT, npm package)
- Approach discovered from openclaw/openclaw skills/summarize SKILL.md
- Uses YouTube internal API (youtubei + captionTracks) for transcript extraction
- Works for videos with public caption tracks (~30% of videos)
- Optional fallbacks for broader coverage:
  - `APIFY_API_TOKEN` — Apify scraping actor for reliable caption extraction
  - `yt-dlp` + Whisper — audio download + transcription
- **Tested:** Rick Astley video returned full transcript. Karpathy/tech talks returned page description (no public captions). Graceful fallback in all cases.

**Decision:** Removed `youtube-transcript` MCP server from `.mcp.json`. Added `npx @steipete/summarize` as Bash tool in skill. For videos without public captions, fall back to Exa search for blog summaries of talks.

---

## Updated Tool Strategy (Post-Spike)

| Need | Primary Tool | When | Notes |
|------|-------------|------|-------|
| Survey the landscape | `exa` web_search_exa | First search for any question | Broad, mixed results — good for discovery |
| Academic papers | `arxiv` search_papers → read_paper | When you need rigorous sources | Structured metadata, full-text reading |
| Code/implementation | `exa` get_code_context_exa | "How to build X" questions | Returns code + docs in one call |
| Read a specific page | `firecrawl` scrape | After finding a URL worth reading | Excellent on blogs, good on GitHub |
| Find pages on a site | `firecrawl` map | When you know the site but not the page | Use search param to narrow |
| YouTube transcripts | Bash: `npx -y @steipete/summarize "URL" --youtube auto --extract-only` | When a YouTube talk is referenced | Works for public captions; falls back gracefully. Optional: set APIFY_API_TOKEN for broader coverage |
| General web fallback | WebSearch / WebFetch | When MCP tools fail | Built-in, always available |

## Updated Depth Rules (Post-Spike)

Per research question:
1. **2 searches minimum** with different angles (different tools or different query frames)
2. **1-2 scrapes** of most promising URLs found
3. **1-2 thread-follows** for references, repos, or contradictions
4. **3+ distinct sources** before synthesizing an answer
5. **6 tool calls max** per question (hard cap to prevent loops)
6. **Always check recency** — note dates, flag anything older than 2 years

---

## Acceptance Criteria Check

| Criterion | Met? | Evidence |
|-----------|------|----------|
| Which tool for which source type | Yes | See updated tool strategy table above |
| What "depth" means in concrete tool calls | Yes | 4-6 calls per question: 2 searches + 1-2 scrapes + 1-2 follows |
| How to prompt for recursive follow-up without infinite loops | Yes | Conditional triggers with 6-call cap and 3-source minimum |

**Spike is complete.**

---

## Next Steps

1. Update SKILL.md with the revised tool strategy and depth rules from this spike
2. Remove youtube-transcript from the skill (or mark as optional/broken)
3. Add the "query angle" pattern to the skill's multi-search guidance
4. Add the conditional thread-following triggers to the per-question depth rules
5. Run a real `/deep-research` session to validate end-to-end
