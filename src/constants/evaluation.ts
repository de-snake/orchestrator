/**
 * Evaluation criteria registry
 * Defines criteria sets for analyst agent evaluations
 */

export interface Criterion {
  name: string;
  weight: number; // 0-100, should sum to 100 within a set
  description: string;
  levels?: Record<1 | 2 | 3 | 4 | 5, string>;
}

export interface CriteriaSet {
  name: string;
  description: string;
  passingScore: number;
  criteria: Criterion[];
}

export const CRITERIA_SETS: Record<string, CriteriaSet> = {
  /** @deprecated Unused in current pipeline. Will be superseded by wave-type rubrics in Section 7. */
  research: {
    name: 'Research Quality',
    description: 'Evaluate information gathering results',
    passingScore: 70,
    criteria: [
      { name: 'relevance', weight: 30, description: 'Findings directly applicable to the query' },
      { name: 'completeness', weight: 25, description: 'Major aspects and angles covered' },
      { name: 'accuracy', weight: 25, description: 'Information is correct and up-to-date' },
      { name: 'actionability', weight: 20, description: 'Findings can inform decisions' },
    ],
  },

  /** @deprecated Unused in current pipeline. Will be superseded by wave-type rubrics in Section 7. */
  briefing: {
    name: 'Briefing Quality',
    description: 'Evaluate synthesized briefing documents',
    passingScore: 75,
    criteria: [
      { name: 'clarity', weight: 30, description: 'Information is clear and well-organized' },
      { name: 'completeness', weight: 25, description: 'All relevant context is included' },
      { name: 'accuracy', weight: 25, description: 'Information accurately reflects sources' },
      { name: 'utility', weight: 20, description: 'Briefing enables informed planning' },
    ],
  },

  /** @deprecated Unused in current pipeline. Will be superseded by wave-type rubrics in Section 7. */
  plan: {
    name: 'Plan Quality',
    description: 'Evaluate implementation plans',
    passingScore: 80,
    criteria: [
      { name: 'feasibility', weight: 25, description: 'Plan is technically achievable' },
      { name: 'completeness', weight: 25, description: 'All necessary steps are included' },
      { name: 'clarity', weight: 20, description: 'Steps are clear and unambiguous' },
      { name: 'risk_awareness', weight: 15, description: 'Risks are identified and mitigated' },
      { name: 'efficiency', weight: 15, description: 'Plan avoids unnecessary work' },
    ],
  },

  output: {
    name: 'Output Quality',
    description: 'Evaluate final deliverables',
    passingScore: 85,
    criteria: [
      { name: 'correctness', weight: 30, description: 'Output meets requirements' },
      { name: 'completeness', weight: 25, description: 'All requirements addressed' },
      { name: 'quality', weight: 25, description: 'Output is well-crafted' },
      { name: 'maintainability', weight: 20, description: 'Output is maintainable long-term' },
    ],
  },

  /** @deprecated Unused in current pipeline. Will be superseded by wave-type rubrics in Section 7. */
  prompt: {
    name: 'Prompt Quality',
    description: 'Evaluate task prompts for clarity',
    passingScore: 70,
    criteria: [
      { name: 'clarity', weight: 35, description: 'Requirements are clear and unambiguous' },
      { name: 'completeness', weight: 30, description: 'All necessary context is provided' },
      { name: 'scope', weight: 20, description: 'Scope is well-defined and achievable' },
      { name: 'testability', weight: 15, description: 'Success criteria are measurable' },
    ],
  },

  execution_plan: {
    name: 'Execution Plan Quality',
    description: 'Evaluate decomposed execution plans',
    passingScore: 75,
    criteria: [
      {
        name: 'coverage',
        weight: 25,
        description: 'Plan covers all aspects of the intent',
        levels: {
          1: 'Misses major intent aspects. Core goals not represented in any plan item.',
          2: 'Covers 1-2 primary goals but ignores significant requirements or constraints.',
          3: 'Covers primary goals. Secondary requirements partially addressed.',
          4: 'Comprehensive coverage including secondary aspects. Minor gaps.',
          5: 'Captures all explicit and implicit requirements including edge cases.',
        },
      },
      {
        name: 'granularity',
        weight: 20,
        description: 'Each item is appropriately sized for single-agent execution',
        levels: {
          1: 'Items are either trivially small or require multi-agent coordination.',
          2: 'Most items are mis-sized. Several would take multiple agents or are trivial.',
          3: 'Items are reasonable size. A few could be split or merged.',
          4: 'Items are well-scoped for single agents. Minor sizing adjustments possible.',
          5: 'Each item is optimally scoped: complex enough to be meaningful, focused enough for one agent.',
        },
      },
      {
        name: 'dependencies',
        weight: 20,
        description: 'Prerequisites are correct, complete, and enable parallelism',
        levels: {
          1: 'Dependencies are missing or circular. Execution order is unclear.',
          2: 'Some dependencies declared but critical ones missing. Limited parallelism.',
          3: 'Core dependencies correct. Some missing edges or unnecessary serialization.',
          4: 'Dependencies are accurate and enable good parallelism. Minor omissions.',
          5: 'All dependencies correct. Maximum parallelism achieved. No unnecessary edges.',
        },
      },
      {
        name: 'acceptance_criteria',
        weight: 20,
        description: 'Each item has specific, testable acceptance criteria',
        levels: {
          1: 'Acceptance criteria missing or purely subjective ("works correctly").',
          2: 'Some items have criteria but they are vague or untestable.',
          3: 'Most items have criteria. Some are specific and testable, others vague.',
          4: 'Nearly all items have specific, testable criteria. Minor gaps.',
          5: 'Every item has concrete, measurable acceptance criteria that a reviewer could verify.',
        },
      },
      {
        name: 'executability',
        weight: 15,
        description: 'Items are unambiguous and can be executed without further clarification',
        levels: {
          1: 'Items are vague or require significant interpretation. Agent cannot proceed.',
          2: 'Items provide direction but key details are missing. Frequent clarification needed.',
          3: 'Items are understandable. Some ambiguity in scope or approach.',
          4: 'Items are clear with minor ambiguities. Agent can proceed with confidence.',
          5: 'Items are precise, self-contained, and unambiguous. No clarification needed.',
        },
      },
    ],
  },

  research_wave: {
    name: 'Research Wave Quality',
    description: 'Evaluate research wave execution output',
    passingScore: 70,
    criteria: [
      {
        name: 'relevance',
        weight: 30,
        description: 'Findings directly applicable to the query',
        levels: {
          1: 'Findings are off-topic or address a different question entirely',
          2: 'Some findings relate to the topic but miss the core question',
          3: 'Findings address the main question with minor tangential content',
          4: 'All findings are relevant with clear connection to the query',
          5: 'Findings are precisely targeted, with prioritization by relevance',
        },
      },
      {
        name: 'completeness',
        weight: 25,
        description: 'Major aspects and angles covered',
        levels: {
          1: 'Only one aspect investigated; major gaps obvious',
          2: 'A few aspects covered but significant gaps remain',
          3: 'Main aspects covered; some secondary angles missing',
          4: 'Comprehensive coverage with minor omissions',
          5: 'Exhaustive coverage including edge cases and counter-arguments',
        },
      },
      {
        name: 'accuracy',
        weight: 25,
        description: 'Information is correct and up-to-date',
        levels: {
          1: 'Contains factual errors or outdated information throughout',
          2: 'Some facts are correct but key claims are unverified or wrong',
          3: 'Core facts are accurate; minor inaccuracies in details',
          4: 'All claims are accurate with sources cited where relevant',
          5: 'Verified accuracy with cross-referenced sources and caveats noted',
        },
      },
      {
        name: 'actionability',
        weight: 20,
        description: 'Findings can inform decisions',
        levels: {
          1: 'Findings are purely descriptive with no practical implications',
          2: 'Some implications mentioned but not actionable',
          3: 'Clear implications stated; can inform next steps',
          4: 'Specific recommendations provided with trade-offs discussed',
          5: 'Actionable recommendations with prioritization and risk assessment',
        },
      },
    ],
  },

  coding_wave: {
    name: 'Coding Wave Quality',
    description: 'Evaluate coding wave execution output',
    passingScore: 80,
    criteria: [
      {
        name: 'correctness',
        weight: 30,
        description: 'Output meets requirements',
        levels: {
          1: 'Code does not compile/parse or has syntax errors. Fundamental misunderstanding of requirements.',
          2: 'Compiles but produces incorrect output for basic/happy-path inputs.',
          3: 'Correct for the happy path. Fails on edge cases or unusual inputs.',
          4: 'Handles most edge cases. Minor issues remain in uncommon scenarios.',
          5: 'Handles all identified edge cases with robust error handling. Behavior matches spec completely.',
        },
      },
      {
        name: 'completeness',
        weight: 25,
        description: 'All requirements addressed',
        levels: {
          1: 'Addresses less than half of stated requirements',
          2: 'Addresses some requirements but key features are missing',
          3: 'Core requirements met; optional or secondary items incomplete',
          4: 'All stated requirements addressed with minor gaps',
          5: 'All requirements met including edge cases and error handling',
        },
      },
      {
        name: 'code_quality',
        weight: 25,
        description: 'Output is well-crafted and follows best practices',
        levels: {
          1: 'Code is unreadable, no structure, naming conventions violated',
          2: 'Some structure but inconsistent style and poor naming',
          3: 'Readable code with adequate structure; follows project conventions',
          4: 'Clean, well-structured code with clear intent and good naming',
          5: 'Exemplary code quality: idiomatic, well-abstracted, self-documenting',
        },
      },
      {
        name: 'safety',
        weight: 20,
        description: 'No security vulnerabilities or dangerous patterns',
        levels: {
          1: 'Contains critical vulnerabilities (injection, data exposure)',
          2: 'Security concerns present but not immediately exploitable',
          3: 'No obvious vulnerabilities; basic input validation present',
          4: 'Proper security practices applied; inputs validated and sanitized',
          5: 'Defense-in-depth approach; security considerations documented',
        },
      },
    ],
  },

  mixed_wave: {
    name: 'Mixed Wave Quality',
    description: 'Evaluate mixed-type wave execution output',
    passingScore: 75,
    criteria: [
      {
        name: 'completeness',
        weight: 30,
        description: 'All plan items produce expected outputs',
        levels: {
          1: 'Fewer than half of plan items completed',
          2: 'Some items completed but major deliverables missing',
          3: 'Core items completed; secondary items incomplete',
          4: 'All items completed with minor gaps',
          5: 'All items completed with outputs exceeding acceptance criteria',
        },
      },
      {
        name: 'correctness',
        weight: 25,
        description: 'Outputs meet their acceptance criteria',
        levels: {
          1: 'Most outputs fail their acceptance criteria',
          2: 'Some outputs pass but key deliverables fail',
          3: 'Core outputs pass acceptance criteria',
          4: 'All outputs pass with minor deviations',
          5: 'All outputs pass with clear evidence of criteria satisfaction',
        },
      },
      {
        name: 'coherence',
        weight: 25,
        description: 'Outputs work together as a cohesive whole',
        levels: {
          1: 'Outputs contradict each other or are incompatible',
          2: 'Outputs are independent but do not integrate well',
          3: 'Outputs are compatible and address the overall intent',
          4: 'Outputs integrate well with consistent patterns',
          5: 'Outputs form a cohesive whole with clear cross-references',
        },
      },
      {
        name: 'quality',
        weight: 20,
        description: 'Overall quality of delivered outputs',
        levels: {
          1: 'Outputs are unusable or require complete rework',
          2: 'Outputs need significant revision to be usable',
          3: 'Adequate quality; usable with minor improvements',
          4: 'Good quality; well-crafted and professional',
          5: 'Exceptional quality; polished and production-ready',
        },
      },
    ],
  },

  distinctness: {
    name: 'Shape Distinctness',
    description: 'Evaluate structural distinctness between solution shapes',
    passingScore: 70,
    criteria: [
      {
        name: 'decision_axis_divergence',
        weight: 40,
        description: 'Shapes sit on opposite sides of a meaningful architectural choice',
        levels: {
          1: 'No identifiable decision axis — shapes are the same approach',
          2: 'Decision axis exists but is superficial (library choice, naming)',
          3: 'Decision axis is meaningful but shapes only partially diverge along it',
          4: 'Clear decision axis with shapes on opposite sides',
          5: 'Multiple clear decision axes with shapes representing genuinely different bets',
        },
      },
      {
        name: 'part_divergence',
        weight: 35,
        description: 'Majority of parts are structurally different, not renamed or reshuffled',
        levels: {
          1: 'Parts are the same mechanisms with different wording',
          2: 'Most parts overlap, 1-2 minor differences',
          3: 'Some shared parts but meaningful differences in several mechanisms',
          4: 'Majority of parts are different mechanisms',
          5: 'Almost no overlap — fundamentally different sets of mechanisms',
        },
      },
      {
        name: 'system_difference',
        weight: 25,
        description: 'Implementing each shape would produce systems with different components, data flows, or boundaries',
        levels: {
          1: 'Same system either way',
          2: 'Minor differences in implementation, same architecture',
          3: 'Some architectural differences but similar overall structure',
          4: 'Different architectures — different components or data flows',
          5: 'Fundamentally different systems with different boundaries and topologies',
        },
      },
    ],
  },
};

export const EVIDENCE_REQUIREMENTS = `
EVIDENCE REQUIREMENTS (mandatory):
- Each criterion assessment MUST include 1-3 verbatim quotes from the output
- If fewer than 1 relevant quote can be extracted, score is capped at 2/5
- High scores (4-5) require at least 2 supporting quotes
- Explain how each quote maps to the rubric level BEFORE stating the score
`.trim();

export const SCORE_INFLATION_MITIGATION = `
SCORING METHODOLOGY:
1. Categorical 1-5 per-criterion scoring (NOT holistic 0-100) — prevents score compression
2. Use rubric-anchored level descriptions above — creates distributional spread
3. Extract verbatim evidence quotes BEFORE scoring — creates mechanical score caps
4. Calibrate: a score of 3 represents adequate work; 4-5 should be reserved for genuinely strong output
5. Scores of 1 and 2 are expected in at least 10% of per-criterion assessments across evaluations
`.trim();

export const ATOMIZER_FEEDBACK_FORMAT = `
Respond with your analysis in this XML format:

<analysis>
  <overall_score>0-100</overall_score>
  <verdict>pass|fail|needs_revision</verdict>
  <criteria>
    <criterion name="criterion_name">
      <score>0-100</score>
      <assessment>Evidence and reasoning for this score</assessment>
    </criterion>
  </criteria>
  <strengths>
    <item>Specific strength with evidence</item>
  </strengths>
  <weaknesses>
    <item>Specific weakness with evidence</item>
  </weaknesses>
  <recommendations>
    <item>Actionable improvement suggestion</item>
  </recommendations>
  <summary>Brief overall assessment</summary>
</analysis>
`.trim();

/**
 * Get a criteria set by name
 */
export function getCriteriaSet(name: string): CriteriaSet | undefined {
  return CRITERIA_SETS[name];
}

/**
 * Format criteria for inclusion in analyst prompt
 */
export function formatCriteriaForPrompt(criteriaSetName: string): string {
  const set = CRITERIA_SETS[criteriaSetName];
  if (!set) {
    return '';
  }

  const lines = [
    `## Evaluation: ${set.name}`,
    `Passing Score: ${set.passingScore}/100`,
    '',
    '## Scoring Methodology (G-Eval)',
    'For EACH criterion below:',
    '1. State the criterion and review its rubric levels',
    '2. Quote 1-3 specific items as evidence',
    '3. Explain how the evidence maps to the rubric level',
    '4. Assign a categorical score (1-5)',
    '5. If no evidence is quotable, score MUST be <= 2',
    '',
    'Score anchor: 3 = adequate (meets basic expectations). Do NOT default to 4-5.',
    '',
    '## Criteria',
  ];

  for (const c of set.criteria) {
    lines.push(`### ${c.name} (${c.weight}%)`);
    lines.push(c.description);
    if (c.levels) {
      for (const [level, desc] of Object.entries(c.levels)) {
        lines.push(`  ${level}/5: ${desc}`);
      }
    }
    lines.push('');
  }

  if (criteriaSetName.endsWith('_wave')) {
    lines.push('', EVIDENCE_REQUIREMENTS);
    lines.push('', SCORE_INFLATION_MITIGATION);
  }
  return lines.join('\n');
}

/**
 * Calculate weighted score from individual criterion scores
 */
export function calculateWeightedScore(criteriaSetName: string, scores: Record<string, number>): number {
  const set = CRITERIA_SETS[criteriaSetName];
  if (!set) {
    return 0;
  }

  let totalScore = 0;
  let totalWeight = 0;

  for (const criterion of set.criteria) {
    const score = scores[criterion.name];
    if (score !== undefined) {
      totalScore += score * criterion.weight;
      totalWeight += criterion.weight;
    }
  }

  return totalWeight > 0 ? totalScore / totalWeight : 0;
}

/**
 * Determine verdict based on score and criteria set
 */
export function getVerdict(criteriaSetName: string, score: number): 'pass' | 'fail' | 'needs_revision' {
  const set = CRITERIA_SETS[criteriaSetName];
  if (!set) {
    return score >= 70 ? 'pass' : 'fail';
  }

  if (score >= set.passingScore) {
    return 'pass';
  } else if (score >= set.passingScore - 15) {
    return 'needs_revision';
  }
  return 'fail';
}

/**
 * List all available criteria set names
 */
export function listCriteriaSets(): string[] {
  return Object.keys(CRITERIA_SETS);
}
