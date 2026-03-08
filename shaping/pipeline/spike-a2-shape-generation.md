# A2 Spike: Can an LLM Reliably Generate Distinct Solution Shapes?

## Context

A2 requires a new agent that generates 2-3 mutually exclusive solution approaches (shapes), each with concrete parts and mechanisms. The risk is that the LLM produces superficially different versions of the same idea — rewording rather than genuinely different architectural choices.

The current system already has a plan generator that takes intent + enhanced-briefing and produces structured output. Shape generation would use similar inputs but produce alternatives instead of a single plan.

## Goal

Understand what prompt techniques and structural constraints would make shape generation produce genuinely distinct approaches, and whether the existing refinement loop pattern can enforce distinctness.

## Questions

| # | Question |
|---|----------|
| **A2-Q1** | What makes two shapes genuinely distinct vs superficially different? What structural property can we test for? |
| **A2-Q2** | The current plan generator uses anti-patterns ("you MUST avoid...") and decomposition rules to constrain output. What equivalent constraints would force shape distinctness? |
| **A2-Q3** | The current refinement loop (generate → evaluate → refine, up to 3 iterations) drives plan quality. Can the same pattern drive shape distinctness — and what would the evaluator score on? |
| **A2-Q4** | Does the enhanced-briefing (research output) already contain multiple approaches that could seed shape generation, or would the LLM be inventing from scratch? |
| **A2-Q5** | Are there known prompt patterns (e.g., "first propose approach X, then propose an approach that does NOT use X") that reliably produce divergent outputs from LLMs? |

## Acceptance

Spike is complete when we can describe the prompt structure, constraints, and evaluation criteria that would make A2 produce genuinely distinct shapes — or conclude that it can't be made reliable enough.

---

## Answers

### A2-Q4: Does enhanced-briefing already contain multiple approaches?

**Partially.** The deep research (especially `stack` and `pitfalls` topics) organically surfaces alternatives — "why this over alternatives", "what NOT to use". But the research prompts don't systematically ask for alternatives as a primary goal. The briefing synthesis is optimized for confident direction (feeding the plan generator), not exploration.

**Implication:** Shape generation wouldn't be inventing from scratch — there's raw material in the research. But the research would need to be tweaked to more explicitly surface "here are 2-3 ways to approach this" for each major decision point.

### A2-Q1: What makes two shapes genuinely distinct?

Two shapes are distinct when they differ on **which parts they contain or how those parts work** — not on surface description. Testable structural property: shapes should differ on at least one requirement in the fit check (one passes where the other fails), OR they should use fundamentally different mechanisms for the same requirement.

**Example of distinct:** Shape A uses URL state for persistence, Shape B uses localStorage. They have different tradeoff profiles.
**Example of NOT distinct:** Shape A "creates a search component", Shape B "builds a search widget". Same mechanism, different words.

### A2-Q2: What constraints force distinctness?

Drawing from the plan generator's anti-pattern approach:

- **Structural constraint:** Each shape must name its parts. Two shapes must differ on at least one part or use a different mechanism for the same part.
- **Anti-pattern:** "Do NOT generate shapes that differ only in naming, ordering, or level of detail. Shapes must make different architectural tradeoffs."
- **Seed constraint:** The prompt could explicitly name a decision axis — "Generate one shape that uses X, and one that does NOT use X" — derived from alternatives found in the enhanced-briefing.

### A2-Q3: Can the refinement loop drive distinctness?

Yes. The existing pattern (generate → evaluate → refine, 3 iterations) maps directly:

- **Evaluator scores on:** (1) Are shapes structurally distinct? (2) Does each shape have concrete mechanisms, not vague descriptions? (3) Does the fit check reveal different tradeoff profiles?
- **Feedback:** "Shapes A and B both use the same state management approach. Revise Shape B to use a fundamentally different mechanism."
- **Pass threshold:** At least one requirement where shapes disagree (one ✅, one ❌).

### A2-Q5: Known prompt patterns for divergent outputs?

Two patterns that work:

1. **Negation seeding:** "First propose Shape A. Then propose Shape B that does NOT use [key mechanism from A]." Forces structural divergence.
2. **Decision axis extraction:** From the enhanced-briefing, identify the 1-2 biggest decision points (e.g., "server-side vs client-side", "build vs buy"). Generate one shape per side of each axis.

Pattern 2 is stronger because it's grounded in research rather than arbitrary negation.

## Conclusion

A2 is **feasible with these conditions:**

1. **Research phase needs a tweak** — enhanced-briefing should explicitly surface decision axes ("major decision points with 2+ viable approaches")
2. **Shape generation prompt uses decision-axis seeding** — not "generate 3 shapes" open-ended, but "here are the key decision axes from research; generate one shape per side"
3. **Refinement loop evaluates distinctness** — evaluator checks structural divergence, not just quality

The mechanism is: **decision axes from research → seeded shape generation → distinctness evaluation loop**.
