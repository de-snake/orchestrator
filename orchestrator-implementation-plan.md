# Orchestrator Clean Rebuild: Implementation Document

## Core Principles

### Two-Layer Architecture
1. **Layer 1: Primitives** - Reusable building blocks (build first)
2. **Layer 2: Pipeline Modules** - Compose primitives into orchestration phases

### Why Separate Primitives from Modules?

**Primitives** are generic, reusable operations:
- They have no knowledge of the orchestration pipeline
- They can be tested completely in isolation
- They are stateless (no session awareness)
- Example: Evaluator can evaluate ANY artifact, not just orchestrator outputs

**Pipeline Modules** are orchestration-specific phases:
- They know about the session and pipeline flow
- They compose primitives to achieve phase goals
- They manage state and checkpoints
- Example: /context uses Research + Synthesizer + Evaluator to produce a briefing

**Benefits of this separation:**
1. Primitives can be built and tested first, independently
2. Changes to primitives don't require understanding the full pipeline
3. Primitives can be reused in different modules
4. Easier to reason about each layer

### Component Specification Format

For each primitive and module, we define:

| Aspect | What It Answers |
|--------|-----------------|
| **Input** | What does it receive to start working? |
| **Output** | What does it produce when done? (also persisted as artifact) |
| **State** | What session/run data does it update? |
| **Logs** | What events does it record? |
| **Checkpoints** | What snapshots enable crash recovery? |
| **Testing** | How do we verify it works in isolation? |

This format ensures we fully understand what each component does before implementing it.

### Terminology
- **Input**: What the component receives to start working
- **Output** (= Artifact): What the component produces - always persisted to disk automatically
- **Logs**: Activity records (timestamped events for debugging/auditing) - XML format, verbose
- **State**: Session/run progress tracking (current phase, completed steps)
- **Checkpoint**: Full snapshot at phase start and end (enables crash recovery)

### Checkpointing Model
- **Two checkpoints per phase**: `{phase}_started` and `{phase}_ended`
- **Full snapshot**: All inputs/outputs/state for that phase
- **Restart logic**: If started but not ended → re-run that phase
- **Sequential only**: Continue from last completed checkpoint

### Logging Format
All logs in XML:
```xml
<log>
  <entry timestamp="ISO8601" component="..." level="info|debug|error">
    <event>what happened</event>
    <details>...</details>
  </entry>
</log>
```

### Format
All outputs and artifacts are **XML format** - works for both agent processing and human reading.

### Testing Philosophy
The **Analyst primitive** enables testing everything else:
- Build Evaluator first
- Use Analyst to test other primitives and modules
- Evaluator receives the state/logs/artifacts of the component being evaluated as context

---

# LAYER 1: PRIMITIVES (Unified with Executors)

Primitives are the reusable agent types. Each can be invoked to do work.

## Primitive 1: Analyst

**Purpose**: Evaluate quality, find issues, assess against criteria. (Replaces "Evaluator")

**Input**:
- Artifact to analyze (XML)
- Context: state/logs/artifacts that produced it
- Criteria: what to check for

**Output** (XML):
```xml
<analysis>
  <result>pass|fail</result>
  <strengths>
    <item>...</item>
  </strengths>
  <weaknesses>
    <item>...</item>
  </weaknesses>
  <suggestions>
    <item>...</item>
  </suggestions>
</analysis>
```

**Logs**:
- Analysis started (artifact ref, criteria summary)
- Each criterion checked
- Scores assigned
- Final result (pass/fail)
- Duration

**State**: None (stateless)

**Testing**:
1. Known good/bad samples → verify expected pass/fail
2. Human review calibration
3. Consistency check

**Build order**: 1 (FIRST - enables testing everything else)

---

## Primitive 2: Researcher

**Purpose**: Gather information from various sources. (Replaces "Research")

**Input**:
- Prompt: what to research (text)
- Scope: internal (KG + codebase) | external (web, docs) | both
- Depth: quick | thorough | very-thorough

**Output** (XML):
```xml
<research>
  <query>original prompt</query>
  <scope>internal|external|both</scope>
  <sources>
    <source>
      <type>kg|codebase|web|docs</type>
      <location>...</location>
      <content>...</content>
      <confidence>high|medium|low</confidence>
    </source>
  </sources>
  <findings>
    <finding>
      <summary>...</summary>
      <sources>source references</sources>
    </finding>
  </findings>
</research>
```

**Logs**:
- Research started (prompt, scope, depth)
- Each source queried (type, location)
- Each finding extracted
- Confidence assigned per source
- Research completed (source count, finding count, duration)

**State**: None

**Testing**: Use Analyst to assess research coverage and relevance

**Build order**: 2

---

## Primitive 3: Writer

**Purpose**: Produce coherent content by combining/synthesizing inputs. (Replaces "Synthesizer")

**Input**:
- N artifacts (XML)
- Context: purpose, format, constraints

**Output** (XML):
```xml
<writing>
  <inputs>list of input artifact references</inputs>
  <content>written content</content>
  <sources>citations to inputs</sources>
</writing>
```

**Logs**:
- Writing started (input count, context summary)
- Each input processed
- Conflicts detected (if any)
- Approach taken
- Completed (output size, duration)

**State**: None

**Testing**: Use Analyst to assess writing quality

**Build order**: 3

---

## Primitive 4: Planner

**Purpose**: Create plans, strategies, decompose goals into steps.

**Input**:
- Goal/intent (XML)
- Context: constraints, resources available

**Output** (XML):
```xml
<plan>
  <goal>what to achieve</goal>
  <steps>
    <step>
      <id>step-001</id>
      <description>what to do</description>
      <executor>which primitive handles this</executor>
      <prerequisites>step IDs this depends on</prerequisites>
    </step>
  </steps>
  <dependencies>dependency graph</dependencies>
</plan>
```

**Logs**:
- Planning started (goal summary)
- Each step identified
- Dependencies determined
- Plan structure created
- Completed (step count, duration)

**State**: None

**Testing**: Use Analyst to assess plan quality and feasibility

**Build order**: 4

---

## Primitive 5: Coder

**Purpose**: Write, modify, or analyze code.

**Input**:
- Task description (XML)
- Context: codebase info, constraints, style

**Output** (XML):
```xml
<code_output>
  <task>what was requested</task>
  <changes>
    <file path="...">
      <change type="create|modify|delete">
        <content>code content</content>
      </change>
    </file>
  </changes>
  <explanation>why these changes</explanation>
</code_output>
```

**Logs**:
- Coding started (task summary)
- Files analyzed
- Changes made
- Completed (files changed, duration)

**State**: None

**Testing**: Use Analyst to assess code quality

**Build order**: 5

---

# LAYER 2: PIPELINE MODULES

Pipeline order with gates:
```
/start → /question → /context → /deep-question → /deep-context
    → [GATE 1: context quality]
    → /atomize
    → [GATE 2: plan quality]
    → /execute (with per-plan gates)
    → /synthesize
    → /verify (FINAL GATE)
```

## Evaluation Gates

Gates use the Analyst primitive with phase-specific criteria. If evaluation fails, loop back to specified phase.

| Gate | After | Evaluates | Loop Back To |
|------|-------|-----------|--------------|
| Gate 1 | /deep-context | Context completeness | /deep-question |
| Gate 2 | /atomize | Plan quality & feasibility | /atomize |
| Gate 3 | Each plan in /execute | Plan output quality | Retry same plan |
| /verify | /synthesize | Deliverables vs requirements | Relevant earlier phase |

---

## Module 1: /start

**Purpose**: Create a new orchestration session.

**Input**: Initial user prompt (text)

**Output** (XML):
```xml
<session>
  <id>unique session ID</id>
  <created>timestamp</created>
  <initial_prompt>user's prompt</initial_prompt>
  <status>initialized</status>
</session>
```

**Logs**:
- Session creation started
- ID generated
- Directory created
- State file written
- Session creation completed

**State**:
- Session directory created at `sessions/{session_id}/`
- State file at `sessions/{session_id}/state.xml`

**Checkpoints**: `start_started`, `start_ended`

**Testing**:
- Call /start with prompt
- Verify: directory exists, state.xml valid, contains prompt

**Build order**: 4

---

## Module 2: /question

**Purpose**: Clarify user's scope/intent AND gather working preferences BEFORE context lookup.

**Input**: Session state with initial prompt

**Output** (XML):
```xml
<questioning>
  <initial_prompt>original prompt</initial_prompt>
  <questions>
    <question>
      <text>question asked</text>
      <answer>user's answer</answer>
      <impact>scope|approach|constraints</impact>
    </question>
  </questions>
  <refined_prompt>initial + clarifications incorporated</refined_prompt>
</questioning>
```

**Logs**:
- Question phase started
- Each question generated (text, rationale)
- Each answer received
- Refinement reasoning
- Refined prompt created
- Question phase completed

**State**: Updates session state with questioning phase complete

**Checkpoints**: `question_started`, `question_ended`

**Testing**: Use Analyst to assess:
- Question quality (relevant? helpful?)
- Answer incorporation (refinement uses answers?)
- Refined prompt quality (clear? complete?)

**Build order**: 5

---

## Module 3: /context

**Purpose**: Gather context from multiple sources based on refined prompt.

**Input**: Refined prompt (from /question)

**Process**:
1. Research(scope=internal, depth=thorough) → internal findings
2. Research(scope=external, depth=thorough) → external findings
3. Evaluate both research outputs
4. Synthesize findings → briefing document
5. Evaluate briefing

**Output** (XML):
```xml
<briefing>
  <refined_prompt>from /question</refined_prompt>
  <internal_research>research output reference</internal_research>
  <external_research>research output reference</external_research>
  <synthesized_context>
    <background>relevant background</background>
    <entities>key entities from KG</entities>
    <constraints>discovered constraints</constraints>
    <prior_work>related past work</prior_work>
  </synthesized_context>
</briefing>
```

**Logs**:
- Context phase started
- Internal research invoked
- Internal research completed (findings count)
- Internal research evaluated (pass/fail)
- External research invoked
- External research completed (findings count)
- External research evaluated (pass/fail)
- Synthesis started
- Synthesis completed
- Briefing evaluated (pass/fail)
- Context phase completed

**State**: Updates session with context phase complete

**Checkpoints**: `context_started`, `context_ended`

**Uses primitives**: Researcher (x2), Analyst (x3), Writer (x1)

**Testing**: Test each step with Evaluator

**Build order**: 6

---

## Module 4: /deep-question

**Purpose**: Deeper questioning based on context findings.

**Input**:
- Refined prompt (from /question)
- Briefing document (from /context)

**Output** (XML):
```xml
<deep_questioning>
  <briefing_reference>briefing artifact</briefing_reference>
  <questions>
    <question>
      <text>deep question informed by context</text>
      <context_source>what in briefing prompted this</context_source>
      <answer>user's answer</answer>
    </question>
  </questions>
  <final_intent>
    <goal>clear statement of what to achieve</goal>
    <constraints>all constraints gathered</constraints>
    <preferences>user preferences</preferences>
    <scope>what's in/out of scope</scope>
  </final_intent>
</deep_questioning>
```

**Logs**:
- Deep question phase started
- Briefing analyzed (gaps identified)
- Each deep question generated (context source)
- Each answer received
- Final intent constructed
- Final intent evaluated
- Deep question phase completed

**State**: Updates session with deep questioning complete

**Checkpoints**: `deep_question_started`, `deep_question_ended`

**Uses primitives**: Analyst

**Testing**: Evaluator assesses question relevance and final intent completeness

**Build order**: 7

---

## Module 5: /deep-context

**Purpose**: Same as /context but with deeper research depth. Research more thoroughly based on insights from deep-question.

**Input**:
- Final intent (from /deep-question)
- Original briefing (from /context)

**Process** (same as /context, deeper depth):
1. Research(scope=internal, depth=very-thorough) → deeper internal findings
2. Research(scope=external, depth=very-thorough) → deeper external findings
3. Evaluate both research outputs
4. Synthesize findings + original briefing → enhanced briefing
5. Evaluate enhanced briefing

**Output** (XML):
```xml
<deep_context>
  <original_briefing_ref>briefing artifact</original_briefing_ref>
  <internal_research>research output reference</internal_research>
  <external_research>research output reference</external_research>
  <enhanced_briefing>
    <background>updated background</background>
    <entities>updated entities</entities>
    <constraints>updated constraints</constraints>
    <prior_work>updated prior work</prior_work>
    <new_insights>from deeper research</new_insights>
  </enhanced_briefing>
</deep_context>
```

**Logs**:
- Deep context phase started
- Internal research invoked (very-thorough)
- Internal research completed
- Internal research evaluated (pass/fail)
- External research invoked (very-thorough)
- External research completed
- External research evaluated (pass/fail)
- Synthesis started
- Enhanced briefing created
- Enhanced briefing evaluated (pass/fail)
- Deep context phase completed

**State**: Updates session with deep context complete

**Uses primitives**: Researcher (x2), Analyst (x3), Writer (x1)

**Checkpoints**: `deep_context_started`, `deep_context_ended`

**Testing**: Test each step with Evaluator (same as /context)

**Build order**: 8

---

## Module 6: /atomize

**Purpose**: Decompose final intent into executable plans using the Planner primitive.

### Key Concepts

**Plan**: A discrete unit of work executed by one primitive
- Each plan has one executor (Researcher, Writer, Analyst, Planner, or Coder)
- Plans produce artifacts that can be used by later plans
- Example: "Research auth patterns" → Researcher → findings artifact

**Wave**: A parallelization group
- Plans in the same wave run in parallel (no dependencies between them)
- Waves run sequentially (Wave 0 → Wave 1 → Wave 2...)
- Plans in later waves can depend on outputs from earlier waves

**Wave Assignment Algorithm**:
1. Build dependency graph from plan prerequisites
2. Wave 0 = plans with no prerequisites
3. Wave N = plans whose ALL prerequisites are in waves 0 to N-1

**Input**:
- Final intent (from /deep-question)
- Enhanced briefing (from /deep-context)

**Process**:
1. Use Planner primitive to decompose intent into plans
2. For each plan, assign executor type based on work type
3. Identify dependencies between plans
4. Assign waves using wave assignment algorithm
5. Use Analyst to evaluate plan quality

**Output** (XML):
```xml
<execution_plan>
  <intent_reference>final intent artifact</intent_reference>
  <plans>
    <plan>
      <id>plan-001</id>
      <title>short title</title>
      <description>what to do</description>
      <executor>researcher|writer|analyst|planner|coder</executor>
      <complexity>S|M|L</complexity>
      <prerequisites>plan IDs this depends on (empty for wave 0)</prerequisites>
      <wave>wave number</wave>
      <acceptance_criteria>how to verify success</acceptance_criteria>
      <expected_output>what artifact this produces</expected_output>
    </plan>
  </plans>
  <waves>
    <wave number="0">plan-001, plan-002 (no dependencies)</wave>
    <wave number="1">plan-003 (depends on wave 0 outputs)</wave>
  </waves>
  <dependency_graph>visual representation of plan dependencies</dependency_graph>
</execution_plan>
```

**Logs**:
- Atomize phase started
- Planner invoked with intent
- Each plan created (id, title, executor type)
- Dependencies identified
- Wave assignments computed
- Plan evaluated by Analyst (pass/fail)
- Atomize phase completed

**State**: Updates session with atomization complete

**Checkpoints**: `atomize_started`, `atomize_ended`

**Uses primitives**: Planner (to decompose), Analyst (for quality)

**Testing**:
- Structural: no circular dependencies, valid waves, all plans reachable
- Analyst: plan completeness, feasibility, proper executor assignments

**Build order**: 11

---

## Module 7: /execute

**Purpose**: Execute plans in waves with quality gates at wave level.

**Input**:
- Execution plan (from /atomize)
- Enhanced briefing + final intent (for context)

**Process**:
```
For each wave (sequential):
  1. Execute all plans in wave (parallel)
     - Each plan uses its assigned primitive (Researcher/Writer/Analyst/Planner/Coder)
     - Each plan produces an artifact
  2. Checkpoint: wave execution complete
  3. [GATE 3: Wave Quality Check]
     - Analyst evaluates wave outputs collectively
     - If fail: retry failed plans with feedback (max 2 retries)
     - If still fail after retries: mark wave as partial/failed
  4. Checkpoint: wave evaluation complete
  5. Move to next wave (only if current wave passed or acceptable)
```

**Output** (XML):
```xml
<execution_result>
  <plan_reference>execution plan artifact</plan_reference>
  <completed_plans>
    <plan id="plan-001">
      <status>completed|failed</status>
      <output_artifact>path to output</output_artifact>
      <evaluations>list of evaluation results</evaluations>
      <retries>number of retries</retries>
    </plan>
  </completed_plans>
  <wave_results>
    <wave number="0" status="completed"/>
    <wave number="1" status="completed"/>
  </wave_results>
  <overall_status>success|partial|failed</overall_status>
</execution_result>
```

**Logs**:
- Execute phase started
- Wave N started
- Plan X started (id, executor type)
- Plan X execution details
- Plan X completed/failed
- Plan X evaluated (pass/fail, score)
- Plan X retry N (if applicable, with feedback)
- Plan X artifact saved
- Wave N completed
- Execute phase completed

**State**: Updates after each plan completion (crash recovery point)

**Checkpoints**: `execute_started`, `wave_N_started`, `plan_X_completed`, `wave_N_ended`, `execute_ended`

**Uses primitives**:
- Researcher (for research plans)
- Writer (for writing plans)
- Analyst (for analysis plans AND for wave quality gate)
- Planner (for planning plans)
- Coder (for coding plans)

**Testing**:
- Single plan execution → artifact produced
- Evaluator triggers retry on bad output
- Wave ordering respected
- State survives crash mid-execution

**Build order**: 10

---

## Module 8: /synthesize

**Purpose**: Combine execution outputs into deliverables.

**Input**:
- All plan output artifacts (from /execute)
- Final intent (from /deep-question)

**Output** (XML):
```xml
<synthesis_result>
  <plan_outputs>references to all plan outputs</plan_outputs>
  <deliverables>
    <deliverable>
      <type>document|code|analysis|recommendation</type>
      <content>synthesized content</content>
      <sources>which plans contributed</sources>
    </deliverable>
  </deliverables>
  <citations>source attribution</citations>
</synthesis_result>
```

**Logs**:
- Synthesize phase started
- Inputs gathered (count, refs)
- Synthesis started
- Each deliverable created
- Synthesis completed
- Synthesis evaluated (pass/fail)
- Synthesize phase completed

**State**: Updates session with synthesis complete

**Checkpoints**: `synthesize_started`, `synthesize_ended`

**Uses primitives**: Writer (Analyst evaluation happens in /verify)

**Testing**: Given mock plan outputs, produces coherent deliverables

**Build order**: 11

---

## Module 9: /verify (FINAL GATE)

**Purpose**: Final evaluation gate - verify deliverables against original requirements. Uses full execution context to decide: accept, or loop back to which phase.

**Input** (full context for decision-making):
- Synthesis result (from /synthesize) - the deliverables
- Final intent (from /deep-question) - the goal
- Execution plan (from /atomize) - the plan structure
- Execution trace (from /execute) - what happened, retries, wave results

**Output** (XML):
```xml
<verification>
  <intent_reference>final intent artifact</intent_reference>
  <deliverables_reference>synthesis result artifact</deliverables_reference>
  <requirements_coverage>
    <requirement>
      <text>requirement from intent</text>
      <covered>yes|partial|no</covered>
      <evidence>what deliverable addresses this</evidence>
    </requirement>
  </requirements_coverage>
  <gaps>
    <gap>
      <requirement>what's missing</requirement>
      <severity>blocking|minor</severity>
      <suggestion>how to address</suggestion>
    </gap>
  </gaps>
  <overall>
    <coverage_score>percentage</coverage_score>
    <recommendation>accept|revise|restart</recommendation>
  </overall>
</verification>
```

**Logs**:
- Verify phase started
- Each requirement checked (covered/partial/no)
- Each gap identified (severity)
- Coverage score calculated
- Recommendation determined
- Verify phase completed

**State**: Updates session with verification complete (or triggers revision)

**Checkpoints**: `verify_started`, `verify_ended`

**Uses primitives**: Analyst

**Testing**:
- Known complete deliverable → passes
- Known incomplete → identifies gaps correctly

**Build order**: 12

---

# BUILD ORDER SUMMARY

| Order | Component | Type | Est. Sessions | Gate |
|-------|-----------|------|---------------|------|
| 1 | Analyst | Primitive | 2-3 | Known samples pass/fail correctly |
| 2 | Researcher | Primitive | 2 | Analyst approves coverage |
| 3 | Writer | Primitive | 1-2 | Analyst approves quality |
| 4 | Planner | Primitive | 1-2 | Analyst approves plan quality |
| 5 | Coder | Primitive | 2 | Analyst approves code quality |
| 6 | /start | Module | 1 | Directory + state.xml valid |
| 7 | /question | Module | 1-2 | Analyst approves refinement |
| 8 | /context | Module | 2-3 | Analyst approves briefing |
| 9 | /deep-question | Module | 1-2 | Analyst approves final intent |
| 10 | /deep-context | Module | 2-3 | Analyst approves enhanced briefing |
| 11 | /atomize | Module | 2 | Valid plan structure + Analyst |
| 12 | /execute | Module | 3-4 | Plans execute with quality gates |
| 13 | /synthesize | Module | 1-2 | Analyst approves deliverables |
| 14 | /verify | Module | 1-2 | Coverage calculation works |

**Total: ~22-31 sessions**

---

# SESSION GUIDELINES

## Session Sizes
- **Small**: 1 function + tests (30-60 min)
- **Medium**: 1 primitive or module (2-4 hours)
- **Large**: Integration of 2 components (4-6 hours)

## When to Stop
1. Tests failing with unclear cause → document & stop
2. Unexpected dependency → document & stop
3. Scope creep → document & stop
4. 4+ hours → document & stop

## Handoff
End every session with NEXT_SESSION.md:
- What was done
- What to do next
- Blockers found
- Test status

---

# WHAT WE'RE AVOIDING

1. **Building everything before testing** - Each component tested in isolation
2. **Complex formats** - All XML, consistent everywhere
3. **Separate artifact management** - Output = Artifact (auto-persisted)
4. **Over-thinking the whole system** - Focus on current component's I/O
5. **Silent failures** - Evaluator catches issues immediately

---

*Version: 3.0*
*Created: 2026-02-04*
*Methodology: Interactive first-principles definition*
