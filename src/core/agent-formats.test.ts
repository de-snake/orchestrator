import { describe, it, expect } from 'vitest';
import { readFile } from 'fs/promises';
import { resolve } from 'path';
import { parse } from './xml-utils.js';
import {
  parseOutput,
  outputToContext,
  parsedToContext,
  getAgentFormat,
  getExpectedRoot,
  getSchema,
  AGENT_FORMATS,
  type ClarificationOutput,
  type ResearchOutput,
  type DocumentOutput,
  type RefinementOutput,
  type AnalysisOutput,
  type PlanFeedback,
  type IntentOutput,
  type ExecutionPlanOutput,
  type DeliverableAssignment,
  type PlanItem,
  type VerificationOutput,
} from './agent-formats.js';

const FIXTURES_DIR = resolve(import.meta.dirname, '../../test-fixtures');

describe('parseOutput', () => {
  it('throws for unknown format', () => {
    const node = { tag: 'foo' };
    expect(() => parseOutput('nonexistent', node)).toThrow('Unknown format');
  });
});

describe('parseOutput - clarification', () => {
  it('parses questions from XML', () => {
    const node = parse(`<clarification>
      <questions>
        <question id="q1">
          <text>What framework?</text>
          <purpose>To choose architecture</purpose>
        </question>
        <question id="q2">
          <text>What database?</text>
          <purpose>To pick ORM</purpose>
        </question>
      </questions>
    </clarification>`);

    const result = parseOutput<ClarificationOutput>('clarification', node);

    expect(result.questions).toHaveLength(2);
    expect(result.questions[0].id).toBe('q1');
    expect(result.questions[0].question).toBe('What framework?');
    expect(result.questions[0].purpose).toBe('To choose architecture');
    expect(result.questions[1].id).toBe('q2');
  });

  it('handles missing questions node', () => {
    const node = parse('<clarification></clarification>');
    const result = parseOutput<ClarificationOutput>('clarification', node);
    expect(result.questions).toEqual([]);
  });

  it('auto-generates IDs when missing', () => {
    const node = parse(`<clarification>
      <questions>
        <question>
          <text>Question without ID</text>
          <purpose>Testing</purpose>
        </question>
      </questions>
    </clarification>`);

    const result = parseOutput<ClarificationOutput>('clarification', node);
    expect(result.questions[0].id).toBe('q1');
  });
});

describe('parseOutput - researcher', () => {
  it('parses research fixture', async () => {
    const xml = await readFile(resolve(FIXTURES_DIR, 'known-good-samples/research-output.xml'), 'utf-8');
    // Strip XML declaration
    const cleaned = xml.replace(/<\?xml[^?]*\?>/, '').trim();
    const node = parse(cleaned);

    const result = parseOutput<ResearchOutput>('researcher', node);

    expect(result.query).toBe('How to implement user authentication in Node.js');
    expect(result.scope).toBe('external');
    expect(result.findings).toHaveLength(3);
    expect(result.findings[0].title).toBe('JWT-based Authentication');
    expect(result.findings[0].relevance).toBe('high');
    expect(result.findings[0].source).toBe('Node.js Best Practices Guide');
    expect(result.findings[1].relevance).toBe('high');
    expect(result.findings[2].relevance).toBe('medium');
    expect(result.summary).toContain('JWT authentication');
  });

  it('handles empty findings', () => {
    const node = parse(`<research>
      <query>test</query>
      <scope>internal</scope>
      <summary>Nothing found</summary>
    </research>`);

    const result = parseOutput<ResearchOutput>('researcher', node);
    expect(result.findings).toEqual([]);
    expect(result.query).toBe('test');
  });
});

describe('parseOutput - analyst', () => {
  it('parses analysis fixture', async () => {
    const xml = await readFile(resolve(FIXTURES_DIR, 'known-good-samples/analysis-output.xml'), 'utf-8');
    const cleaned = xml.replace(/<\?xml[^?]*\?>/, '').trim();
    const node = parse(cleaned);

    const result = parseOutput<AnalysisOutput>('analyst', node);

    expect(result.overallScore).toBe(85);
    expect(result.verdict).toBe('pass');
    expect(result.criteria).toHaveLength(4);
    expect(result.criteria[0].name).toBe('relevance');
    expect(result.criteria[0].score).toBe(90);
    expect(result.planFeedback).toEqual([]);
    expect(result.strengths).toHaveLength(4);
    expect(result.weaknesses).toHaveLength(3);
    expect(result.recommendations).toHaveLength(3);
    expect(result.summary).toContain('solid foundation');
  });

  it('parses plan_feedback when present', () => {
    const node = parse(`<analysis>
      <overall_score>60</overall_score>
      <verdict>fail</verdict>
      <criteria>
        <criterion name="quality">
          <score>60</score>
          <assessment>Needs work</assessment>
        </criterion>
      </criteria>
      <strengths><item>Good structure</item></strengths>
      <weaknesses><item>Incomplete output</item></weaknesses>
      <recommendations><item>Add more detail</item></recommendations>
      <plan_feedback>
        <plan id="p1">
          <score>90</score>
          <strengths><item>Thorough research</item></strengths>
          <weaknesses><item>Minor formatting issues</item></weaknesses>
          <recommendations><item>Clean up formatting</item></recommendations>
          <assessment>Solid output overall</assessment>
        </plan>
        <plan id="p2">
          <score>40</score>
          <strengths></strengths>
          <weaknesses><item>Missing key content</item><item>Off-topic sections</item></weaknesses>
          <recommendations><item>Rewrite with focus on requirements</item></recommendations>
          <assessment>Does not meet acceptance criteria</assessment>
        </plan>
      </plan_feedback>
      <summary>Mixed results across plans.</summary>
    </analysis>`);

    const result = parseOutput<AnalysisOutput>('analyst', node);

    expect(result.planFeedback).toHaveLength(2);
    expect(result.planFeedback[0].planId).toBe('p1');
    expect(result.planFeedback[0].score).toBe(90);
    expect(result.planFeedback[0].strengths).toEqual(['Thorough research']);
    expect(result.planFeedback[0].weaknesses).toEqual(['Minor formatting issues']);
    expect(result.planFeedback[0].recommendations).toEqual(['Clean up formatting']);
    expect(result.planFeedback[0].assessment).toBe('Solid output overall');

    expect(result.planFeedback[1].planId).toBe('p2');
    expect(result.planFeedback[1].score).toBe(40);
    expect(result.planFeedback[1].strengths).toEqual([]);
    expect(result.planFeedback[1].weaknesses).toEqual(['Missing key content', 'Off-topic sections']);
    expect(result.planFeedback[1].assessment).toBe('Does not meet acceptance criteria');
  });

  it('includes plan feedback in context when present', () => {
    const analysis: AnalysisOutput = {
      overallScore: 60,
      verdict: 'fail',
      criteria: [{ name: 'quality', score: 60, assessment: 'Needs work' }],
      planFeedback: [
        {
          planId: 'p1',
          score: 90,
          strengths: ['Good'],
          weaknesses: [],
          recommendations: [],
          assessment: 'Well done',
        },
        {
          planId: 'p2',
          score: 40,
          strengths: [],
          weaknesses: ['Bad'],
          recommendations: ['Fix it'],
          assessment: 'Needs rework',
        },
      ],
      strengths: [],
      weaknesses: [],
      recommendations: [],
      summary: 'Mixed results.',
    };

    const text = parsedToContext('analyst', analysis);
    expect(text).toContain('Per-plan feedback:');
    expect(text).toContain('[p1] Score: 90/100');
    expect(text).toContain('Strengths: Good');
    expect(text).toContain('[p2] Score: 40/100');
    expect(text).toContain('Weaknesses: Bad');
    expect(text).toContain('Recommendations: Fix it');
  });
});

describe('parseOutput - writer', () => {
  it('parses document structure', () => {
    const node = parse(`<document>
      <title>Project Briefing</title>
      <purpose>Context for planning</purpose>
      <sections>
        <section id="overview">
          <heading>Overview</heading>
          <content>This is the overview section.</content>
        </section>
        <section id="findings">
          <heading>Key Findings</heading>
          <content>These are the findings.</content>
        </section>
      </sections>
      <key_points>
        <point>First takeaway</point>
        <point>Second takeaway</point>
      </key_points>
      <references>
        <reference>Source A</reference>
      </references>
    </document>`);

    const result = parseOutput<DocumentOutput>('writer', node);

    expect(result.title).toBe('Project Briefing');
    expect(result.purpose).toBe('Context for planning');
    expect(result.sections).toHaveLength(2);
    expect(result.sections[0].id).toBe('overview');
    expect(result.sections[0].heading).toBe('Overview');
    expect(result.keyPoints).toEqual(['First takeaway', 'Second takeaway']);
    expect(result.references).toEqual(['Source A']);
  });

  it('handles missing optional fields', () => {
    const node = parse(`<document>
      <title>Minimal</title>
      <purpose>Test</purpose>
    </document>`);

    const result = parseOutput<DocumentOutput>('writer', node);
    expect(result.sections).toEqual([]);
    expect(result.keyPoints).toEqual([]);
    expect(result.references).toEqual([]);
  });
});

describe('parseOutput - refinement', () => {
  it('parses refined prompt', () => {
    const node = parse(`<refinement>
      <refined_prompt>Build a REST API with JWT authentication and PostgreSQL</refined_prompt>
    </refinement>`);

    const result = parseOutput<RefinementOutput>('refinement', node);
    expect(result.refinedPrompt).toBe('Build a REST API with JWT authentication and PostgreSQL');
  });

  it('handles missing prompt', () => {
    const node = parse('<refinement></refinement>');
    const result = parseOutput<RefinementOutput>('refinement', node);
    expect(result.refinedPrompt).toBe('');
  });
});

describe('outputToContext', () => {
  it('converts clarification XML to clean text', () => {
    const node = parse(`<clarification>
      <questions>
        <question id="q1">
          <text>What framework?</text>
          <purpose>To choose architecture</purpose>
        </question>
      </questions>
    </clarification>`);

    const text = outputToContext('clarification', node);
    expect(text).toContain('[q1] What framework?');
    expect(text).toContain('Purpose: To choose architecture');
    expect(text).not.toContain('<');
  });

  it('converts research XML to clean text with relevance tags', () => {
    const node = parse(`<research>
      <query>auth patterns</query>
      <scope>internal</scope>
      <findings>
        <finding relevance="high">
          <title>JWT Auth</title>
          <source>src/auth.ts</source>
          <content>Uses jsonwebtoken library</content>
        </finding>
      </findings>
      <summary>Auth uses JWT</summary>
    </research>`);

    const text = outputToContext('researcher', node);
    expect(text).toContain('Scope: internal');
    expect(text).toContain('### JWT Auth [high]');
    expect(text).toContain('Uses jsonwebtoken library');
    expect(text).toContain('Summary: Auth uses JWT');
    expect(text).not.toContain('"');
  });

  it('converts document XML to markdown', () => {
    const node = parse(`<document>
      <title>Briefing</title>
      <purpose>Context</purpose>
      <sections>
        <section id="s1">
          <heading>Overview</heading>
          <content>Project overview here</content>
        </section>
      </sections>
      <key_points>
        <point>Key takeaway</point>
      </key_points>
      <references />
    </document>`);

    const text = outputToContext('writer', node);
    expect(text).toContain('## Overview');
    expect(text).toContain('Project overview here');
    expect(text).toContain('- Key takeaway');
  });

  it('converts refinement XML to plain text', () => {
    const node = parse(`<refinement>
      <refined_prompt>Build a REST API</refined_prompt>
    </refinement>`);

    const text = outputToContext('refinement', node);
    expect(text).toBe('Build a REST API');
  });

  it('throws for unknown format', () => {
    const node = { tag: 'foo' };
    expect(() => outputToContext('nonexistent', node)).toThrow('Unknown format');
  });
});

describe('parsedToContext', () => {
  it('converts parsed object to text', () => {
    const parsed: ClarificationOutput = {
      questions: [{ id: 'q1', question: 'Why?', purpose: 'Clarity' }],
    };
    const text = parsedToContext('clarification', parsed);
    expect(text).toContain('[q1] Why?');
    expect(text).toContain('Purpose: Clarity');
  });
});

describe('format registry', () => {
  it('all formats have required fields', () => {
    for (const [name, format] of Object.entries(AGENT_FORMATS)) {
      expect(format.rootElement, `${name} should have rootElement`).toBeTruthy();
      expect(format.schema, `${name} should have schema`).toBeTruthy();
      expect(format.description, `${name} should have description`).toBeTruthy();
      expect(format.parse, `${name} should have parse function`).toBeTypeOf('function');
      expect(format.toContext, `${name} should have toContext function`).toBeTypeOf('function');
    }
  });

  it('getAgentFormat returns format', () => {
    expect(getAgentFormat('researcher')?.rootElement).toBe('research');
    expect(getAgentFormat('unknown')).toBeUndefined();
  });

  it('getExpectedRoot returns root element', () => {
    expect(getExpectedRoot('analyst')).toBe('analysis');
    expect(getExpectedRoot('writer')).toBe('document');
  });

  it('getSchema returns schema string', () => {
    expect(getSchema('clarification')).toContain('<clarification>');
    expect(getSchema('unknown')).toBeUndefined();
  });

  it('intent format has correct root element', () => {
    expect(getExpectedRoot('intent')).toBe('intent');
    expect(getSchema('intent')).toContain('<intent>');
    expect(getSchema('intent')).toContain('<goal>');
    expect(getSchema('intent')).toContain('<success_criteria>');
  });

  it('planner format has correct root element', () => {
    expect(getExpectedRoot('planner')).toBe('execution_plan');
    expect(getSchema('planner')).toContain('<execution_plan>');
    expect(getSchema('planner')).toContain('<plan id=');
  });
});

describe('parseOutput - intent', () => {
  it('parses full intent XML', () => {
    const node = parse(`<intent>
      <goal>Build a REST API</goal>
      <constraints>
        <item>Must use TypeScript</item>
        <item>Must be stateless</item>
      </constraints>
      <preferences>
        <item>Prefer Express over Koa</item>
      </preferences>
      <scope>
        <included>
          <item>User CRUD endpoints</item>
          <item>Authentication</item>
        </included>
        <excluded>
          <item>Admin panel</item>
        </excluded>
      </scope>
      <success_criteria>
        <item>All endpoints return JSON</item>
        <item>Tests pass with 80% coverage</item>
      </success_criteria>
    </intent>`);

    const result = parseOutput<IntentOutput>('intent', node);

    expect(result.goal).toBe('Build a REST API');
    expect(result.constraints).toEqual(['Must use TypeScript', 'Must be stateless']);
    expect(result.preferences).toEqual(['Prefer Express over Koa']);
    expect(result.scope.included).toEqual(['User CRUD endpoints', 'Authentication']);
    expect(result.scope.excluded).toEqual(['Admin panel']);
    expect(result.successCriteria).toEqual(['All endpoints return JSON', 'Tests pass with 80% coverage']);
  });

  it('handles minimal intent XML', () => {
    const node = parse(`<intent>
      <goal>Quick task</goal>
    </intent>`);

    const result = parseOutput<IntentOutput>('intent', node);
    expect(result.goal).toBe('Quick task');
    expect(result.constraints).toEqual([]);
    expect(result.preferences).toEqual([]);
    expect(result.scope.included).toEqual([]);
    expect(result.scope.excluded).toEqual([]);
    expect(result.successCriteria).toEqual([]);
  });

  it('round-trips through toContext', () => {
    const intent: IntentOutput = {
      goal: 'Build API',
      constraints: ['TypeScript only'],
      preferences: ['Use Express'],
      scope: { included: ['Users'], excluded: ['Admin'] },
      successCriteria: ['Tests pass'],
    };
    const text = parsedToContext('intent', intent);
    expect(text).toContain('Goal: Build API');
    expect(text).toContain('TypeScript only');
    expect(text).toContain('Use Express');
    expect(text).toContain('Included: Users');
    expect(text).toContain('Excluded: Admin');
    expect(text).toContain('Tests pass');
  });
});

describe('parseOutput - planner', () => {
  it('parses execution plan XML', () => {
    const node = parse(`<execution_plan>
      <summary>Build the API in three phases</summary>
      <plans>
        <plan id="p1">
          <title>Set up project</title>
          <description>Initialize TypeScript project with dependencies</description>
          <executor_type>writer</executor_type>
          <prerequisites></prerequisites>
          <complexity>low</complexity>
          <acceptance_criteria>
            <item>package.json exists</item>
            <item>TypeScript compiles</item>
          </acceptance_criteria>
        </plan>
        <plan id="p2">
          <title>Implement routes</title>
          <description>Create CRUD endpoints for users</description>
          <executor_type>writer</executor_type>
          <prerequisites>
            <item>p1</item>
          </prerequisites>
          <complexity>medium</complexity>
          <acceptance_criteria>
            <item>All CRUD operations work</item>
          </acceptance_criteria>
        </plan>
      </plans>
    </execution_plan>`);

    const result = parseOutput<ExecutionPlanOutput>('planner', node);

    expect(result.summary).toBe('Build the API in three phases');
    expect(result.plans).toHaveLength(2);
    expect(result.plans[0].id).toBe('p1');
    expect(result.plans[0].title).toBe('Set up project');
    expect(result.plans[0].executorType).toBe('writer');
    expect(result.plans[0].prerequisites).toEqual([]);
    expect(result.plans[0].complexity).toBe('low');
    expect(result.plans[0].acceptanceCriteria).toEqual(['package.json exists', 'TypeScript compiles']);
    expect(result.plans[1].id).toBe('p2');
    expect(result.plans[1].prerequisites).toEqual(['p1']);
    expect(result.plans[1].complexity).toBe('medium');
  });

  it('handles empty plan', () => {
    const node = parse(`<execution_plan>
      <summary>Nothing to do</summary>
    </execution_plan>`);

    const result = parseOutput<ExecutionPlanOutput>('planner', node);
    expect(result.summary).toBe('Nothing to do');
    expect(result.plans).toEqual([]);
  });

  it('round-trips through toContext', () => {
    const plan: ExecutionPlanOutput = {
      summary: 'Two-step plan',
      plans: [
        {
          id: 'p1', title: 'Step 1', description: 'Do first thing',
          executorType: 'writer', prerequisites: [], complexity: 'low',
          acceptanceCriteria: ['Done'], wave: 0,
        },
        {
          id: 'p2', title: 'Step 2', description: 'Do second thing',
          executorType: 'writer', prerequisites: ['p1'], complexity: 'high',
          acceptanceCriteria: ['Also done'], wave: 1,
        },
      ],
    };
    const text = parsedToContext('planner', plan);
    expect(text).toContain('Summary: Two-step plan');
    expect(text).toContain('[p1] Step 1 [wave 0] (low)');
    expect(text).toContain('[p2] Step 2 [wave 1] (high)');
    expect(text).toContain('Prerequisites: p1');
  });
});

// ── Research: patterns/gaps parsing and context ──────────────────────

describe('parseResearch - patterns and gaps', () => {
  it('extracts patterns and gaps from XML', () => {
    const node = parse(`<research>
      <query>auth patterns</query>
      <scope>external</scope>
      <findings>
        <finding relevance="high">
          <title>JWT Auth</title>
          <source>docs</source>
          <content>JWT is standard</content>
        </finding>
      </findings>
      <patterns>
        <pattern>All services use token-based auth</pattern>
        <pattern>Refresh tokens stored in httpOnly cookies</pattern>
      </patterns>
      <gaps>
        <gap>No info on rate limiting strategy</gap>
        <gap>OAuth provider configuration unclear</gap>
      </gaps>
      <summary>Auth patterns identified</summary>
    </research>`);

    const result = parseOutput<ResearchOutput>('researcher', node);
    expect(result.patterns).toEqual([
      'All services use token-based auth',
      'Refresh tokens stored in httpOnly cookies',
    ]);
    expect(result.gaps).toEqual([
      'No info on rate limiting strategy',
      'OAuth provider configuration unclear',
    ]);
  });

  it('returns undefined for patterns/gaps when absent', () => {
    const node = parse(`<research>
      <query>test</query>
      <scope>internal</scope>
      <findings></findings>
      <summary>Nothing found</summary>
    </research>`);

    const result = parseOutput<ResearchOutput>('researcher', node);
    expect(result.patterns).toBeUndefined();
    expect(result.gaps).toBeUndefined();
  });
});

describe('researchToContext - relevance and gaps', () => {
  it('includes relevance tags in findings', () => {
    const research: ResearchOutput = {
      query: 'test',
      scope: 'internal',
      findings: [
        { title: 'Finding A', source: 'src', content: 'Content A', relevance: 'high' },
        { title: 'Finding B', source: 'src', content: 'Content B', relevance: 'low' },
      ],
      summary: 'Summary',
    };
    const text = parsedToContext('researcher', research);
    expect(text).toContain('### Finding A [high]');
    expect(text).toContain('### Finding B [low]');
    expect(text).toContain('Content A');
    expect(text).toContain('Content B');
  });

  it('appends gaps section when gaps are present', () => {
    const research: ResearchOutput = {
      query: 'test',
      scope: 'external',
      findings: [
        { title: 'F1', source: 's', content: 'C1', relevance: 'medium' },
      ],
      gaps: ['Missing rate limit info', 'No caching docs'],
      summary: 'Partial results',
    };
    const text = parsedToContext('researcher', research);
    expect(text).toContain('Gaps:');
    expect(text).toContain('- Missing rate limit info');
    expect(text).toContain('- No caching docs');
  });

  it('omits gaps section when gaps are absent', () => {
    const research: ResearchOutput = {
      query: 'test',
      scope: 'internal',
      findings: [
        { title: 'F1', source: 's', content: 'C1', relevance: 'high' },
      ],
      summary: 'Done',
    };
    const text = parsedToContext('researcher', research);
    expect(text).not.toContain('Gaps:');
  });

  it('omits gaps section when gaps array is empty', () => {
    const research: ResearchOutput = {
      query: 'test',
      scope: 'internal',
      findings: [],
      gaps: [],
      summary: 'Done',
    };
    const text = parsedToContext('researcher', research);
    expect(text).not.toContain('Gaps:');
  });
});

// ── Deliverable assignment format ─────────────────────────────────────

describe('parseOutput - deliverable_assignment', () => {
  it('parses deliverables and assignments from XML', () => {
    const node = parse(`<deliverable_assignment>
      <deliverables>
        <deliverable>
          <filename>data-model.md</filename>
          <description>Data model specification</description>
        </deliverable>
        <deliverable>
          <filename>api-reference.md</filename>
          <description>API endpoint documentation</description>
        </deliverable>
      </deliverables>
      <assignments>
        <assign plan_id="p1">data-model.md</assign>
        <assign plan_id="p3">api-reference.md</assign>
        <assign plan_id="p6">data-model.md</assign>
      </assignments>
      <reasoning>Two distinct output files needed for separate concerns</reasoning>
    </deliverable_assignment>`);

    const result = parseOutput<DeliverableAssignment>('deliverable_assignment', node);

    expect(result.deliverables).toHaveLength(2);
    expect(result.deliverables[0].filename).toBe('data-model.md');
    expect(result.deliverables[0].description).toBe('Data model specification');
    expect(result.deliverables[1].filename).toBe('api-reference.md');

    expect(result.assignments).toHaveLength(3);
    expect(result.assignments[0]).toEqual({ planId: 'p1', filename: 'data-model.md' });
    expect(result.assignments[1]).toEqual({ planId: 'p3', filename: 'api-reference.md' });
    expect(result.assignments[2]).toEqual({ planId: 'p6', filename: 'data-model.md' });

    expect(result.reasoning).toBe('Two distinct output files needed for separate concerns');
  });

  it('handles empty deliverables', () => {
    const node = parse(`<deliverable_assignment>
      <deliverables></deliverables>
      <assignments></assignments>
      <reasoning>No deliverables needed</reasoning>
    </deliverable_assignment>`);

    const result = parseOutput<DeliverableAssignment>('deliverable_assignment', node);
    expect(result.deliverables).toEqual([]);
    expect(result.assignments).toEqual([]);
    expect(result.reasoning).toBe('No deliverables needed');
  });

  it('converts to context text', () => {
    const assignment: DeliverableAssignment = {
      deliverables: [
        { filename: 'data-model.md', description: 'Data model spec' },
      ],
      assignments: [
        { planId: 'p1', filename: 'data-model.md' },
      ],
      reasoning: 'Single output file',
    };
    const text = parsedToContext('deliverable_assignment', assignment);
    expect(text).toContain('Deliverables:');
    expect(text).toContain('- data-model.md: Data model spec');
    expect(text).toContain('Assignments:');
    expect(text).toContain('- p1 → data-model.md');
    expect(text).toContain('Reasoning: Single output file');
  });
});

describe('parseOutput - planner with deliverables', () => {
  it('parses deliverable field in plan items', () => {
    const node = parse(`<execution_plan>
      <summary>Plan with deliverables</summary>
      <plans>
        <plan id="p1">
          <title>Write data model</title>
          <description>Document the data model</description>
          <executor_type>writer</executor_type>
          <prerequisites></prerequisites>
          <complexity>medium</complexity>
          <acceptance_criteria>
            <item>Complete data model documented</item>
          </acceptance_criteria>
          <deliverable>data-model.md</deliverable>
        </plan>
        <plan id="p2">
          <title>Write API docs</title>
          <description>Document API endpoints</description>
          <executor_type>writer</executor_type>
          <prerequisites><item>p1</item></prerequisites>
          <complexity>medium</complexity>
          <acceptance_criteria>
            <item>All endpoints documented</item>
          </acceptance_criteria>
        </plan>
      </plans>
      <deliverables>
        <deliverable>
          <filename>data-model.md</filename>
          <description>Data model specification</description>
        </deliverable>
      </deliverables>
    </execution_plan>`);

    const result = parseOutput<ExecutionPlanOutput>('planner', node);

    expect(result.plans[0].deliverable).toBe('data-model.md');
    expect(result.plans[1].deliverable).toBeUndefined();
    expect(result.deliverables).toHaveLength(1);
    expect(result.deliverables![0].filename).toBe('data-model.md');
    expect(result.deliverables![0].description).toBe('Data model specification');
  });

  it('backward compat: missing deliverables returns undefined', () => {
    const node = parse(`<execution_plan>
      <summary>Legacy plan</summary>
      <plans>
        <plan id="p1">
          <title>Step 1</title>
          <description>Do something</description>
          <executor_type>writer</executor_type>
          <prerequisites></prerequisites>
          <complexity>low</complexity>
          <acceptance_criteria><item>Done</item></acceptance_criteria>
        </plan>
      </plans>
    </execution_plan>`);

    const result = parseOutput<ExecutionPlanOutput>('planner', node);

    expect(result.plans[0].deliverable).toBeUndefined();
    expect(result.deliverables).toBeUndefined();
  });

  it('includes deliverable in context output', () => {
    const plan: ExecutionPlanOutput = {
      summary: 'Plan with deliverables',
      deliverables: [
        { filename: 'data-model.md', description: 'Data model spec' },
      ],
      plans: [
        {
          id: 'p1', title: 'Write model', description: 'Doc the model',
          executorType: 'writer', prerequisites: [], complexity: 'medium',
          acceptanceCriteria: ['Done'], wave: 0, deliverable: 'data-model.md',
        },
      ],
    };
    const text = parsedToContext('planner', plan);
    expect(text).toContain('Deliverables:');
    expect(text).toContain('- data-model.md: Data model spec');
    expect(text).toContain('→ data-model.md');
  });
});

// ── Verification format ───────────────────────────────────────────────

describe('parseOutput - verification', () => {
  it('parses verification items from XML', () => {
    const node = parse(`<verification>
      <items>
        <item requirement_id="R0">
          <requirement_text>Core requirement</requirement_text>
          <status>core-goal</status>
          <verdict>pass</verdict>
          <evidence>File src/main.ts implements the feature</evidence>
        </item>
        <item requirement_id="R1">
          <requirement_text>Must have feature</requirement_text>
          <status>must-have</status>
          <verdict>fail</verdict>
          <evidence>Partially implemented</evidence>
          <gap>Missing error handling</gap>
        </item>
      </items>
      <overall_verdict>partial</overall_verdict>
      <summary>Core goal met but one must-have is incomplete</summary>
      <unaddressed_gaps>
        <gap>Error handling for R1</gap>
      </unaddressed_gaps>
    </verification>`);

    const result = parseOutput<VerificationOutput>('verification', node);
    expect(result.items).toHaveLength(2);
    expect(result.items[0].requirementId).toBe('R0');
    expect(result.items[0].verdict).toBe('pass');
    expect(result.items[1].verdict).toBe('fail');
    expect(result.items[1].gap).toBe('Missing error handling');
    expect(result.overallVerdict).toBe('partial');
    expect(result.unaddressedGaps).toEqual(['Error handling for R1']);
  });

  it('handles empty verification', () => {
    const node = parse(`<verification>
      <items></items>
      <overall_verdict>pass</overall_verdict>
      <summary>No requirements to verify</summary>
      <unaddressed_gaps></unaddressed_gaps>
    </verification>`);

    const result = parseOutput<VerificationOutput>('verification', node);
    expect(result.items).toEqual([]);
    expect(result.overallVerdict).toBe('pass');
  });
});
