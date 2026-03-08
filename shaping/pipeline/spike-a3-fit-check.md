# A3 Spike: Can an LLM Reliably Perform Binary Fit Checking?

## Context

A3 requires an agent that evaluates each shape against each requirement with a binary pass/fail verdict. The risk is rubber-stamping — the LLM rationalizes ✅ for everything because it can always construct an argument that a shape "could" satisfy a requirement.

The current system already has evaluation agents (plan evaluator, quality gate). Their real-world performance gives us evidence about LLM evaluation reliability.

## Goal

Understand whether an LLM can produce honest binary fit checks, what conditions make this reliable, and whether the current evaluation infrastructure can be adapted.

## Questions

| # | Question |
|---|----------|
| **A3-Q1** | Does the current evaluation system rubber-stamp? What's the real score distribution? |
| **A3-Q2** | Binary (pass/fail) vs numeric (0-100) — which is more resistant to rubber-stamping? |
| **A3-Q3** | The system has a `criticalEvaluatorPrompt` with skeptical stance that ISN'T used in the main loop. Would using it help? |
| **A3-Q4** | Could structural constraints force honest evaluation (e.g., "you MUST mark at least one ❌ per shape")? |
| **A3-Q5** | Could adversarial evaluation (one agent argues FOR failure, another FOR pass) improve reliability? |

## Acceptance

Spike is complete when we can describe the evaluation mechanism that makes fit checking honest — or conclude that LLM-based fit checking is too unreliable and propose an alternative.

---

## Answers

### A3-Q1: Does the current system rubber-stamp?

**No, but it's lenient.** Evidence from real sessions:

- Plan evaluator scores cluster at 88-91 (all pass the 75 threshold)
- Quality gate scores cluster at 88-93 for good outputs
- But: one mixed-quality wave scored [30, 70, 60, 72] — evaluators CAN fail things
- Evaluators catch real problems: dependency gaps, scope creep, test coverage holes, API ergonomics
- Feedback is specific and actionable, not generic praise

**The pattern:** evaluators are competent critics but not aggressive ones. They pass most things because most things that reach evaluation are already decent (survived earlier gates). They reserve failure for genuinely bad output.

**Key insight:** The system has a `criticalEvaluatorPrompt` with explicit skeptical stance ("find flaws", "assume defects") that is NOT used in the main refinement loop. The balanced evaluator is used instead.

### A3-Q2: Binary vs numeric — which resists rubber-stamping better?

**Binary is actually harder to rubber-stamp** than numeric, counterintuitively:

- Numeric: "I'll give it 78/100" — passes the 75 threshold while feeling critical
- Binary: "Does this shape satisfy this requirement? Yes or No" — no middle ground to hide in

The problem with binary isn't rubber-stamping, it's **rationalization**: the LLM constructs an argument for ✅ because any shape can theoretically be extended to satisfy any requirement. The fix is constraining what counts as satisfaction.

**Key constraint needed:** "A shape satisfies a requirement ONLY if one of its named parts directly delivers the requirement through a concrete mechanism. 'Could be extended to' or 'could potentially' = ❌."

### A3-Q3: Would the critical evaluator stance help?

**Yes, significantly.** The critical evaluator prompt already exists and has good anti-rubber-stamping patterns:

- "Your goal is to FIND FLAWS"
- "Assume the plan has defects until proven otherwise"
- "A score above 80 requires explicit justification"
- Anti-patterns: don't say "comprehensive" without listing contents

Adapting this for fit checking: "Your goal is to find requirements that shapes FAIL. Assume ❌ until the shape proves ✅ through a named mechanism."

### A3-Q4: Could structural constraints force honesty?

**Yes, but "at least one ❌" is the wrong constraint.** It would be gamed — the LLM picks the least important requirement to fail.

Better structural constraints:

1. **Evidence-first evaluation:** "For each cell, FIRST quote the shape part that delivers this requirement. If you cannot quote a specific part → ❌." This is the same pattern the current evaluator uses (verbatim evidence before scoring).

2. **Mechanism mapping:** "For each ✅, name the exact part (A1, A2, etc.) that delivers it. If no part maps → ❌." This makes the fit check verifiable against the shape's parts table.

3. **Flagged unknowns auto-fail:** "If the delivering part has ⚠️ flag → ❌." This is already in the shaping methodology.

### A3-Q5: Would adversarial evaluation help?

**Overkill for fit checking.** Adversarial patterns (prosecution/defense agents) add complexity and token cost for marginal gain. The evidence-first constraint (A3-Q4) achieves the same result more simply — if you can't point to the mechanism, it fails.

Adversarial evaluation would be more appropriate for the quality gate during execution, where outputs are complex enough to warrant multiple perspectives.

## Conclusion

A3 is **feasible with these conditions:**

1. **Use evidence-first evaluation** — agent must quote the specific shape part that delivers each requirement before marking ✅. No part cited = ❌.
2. **Use critical stance** — adapt the existing `criticalEvaluatorPrompt` pattern. "Assume ❌ until proven otherwise."
3. **Mechanism mapping** — every ✅ must name a part ID (A1, A2, etc.). This makes the fit check mechanically verifiable.
4. **Flagged unknowns auto-fail** — parts with ⚠️ cannot deliver ✅.

The mechanism is: **evidence-first + critical stance + mechanism mapping = honest fit checks**.

The existing infrastructure (critical evaluator prompt, evidence requirement pattern) already supports this. It's an adaptation, not a new invention.
