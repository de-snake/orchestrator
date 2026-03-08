# Implementation Status

## Architecture

**Commands** = thin agent wrappers (one agent each, with validation/retries/logging/checkpoints).
**cli.ts** = phase orchestrator (chains commands, manages state transitions, artifact flow).

```
cli.ts (orchestrator)
  ├── question phase:     question cmd (analyst) → readline → write cmd (writer/refine)
  ├── context phase:      research cmd (researcher) × N parallel → write cmd (writer/brief)
  ├── deepQuestion phase: question cmd (analyst+briefing) → readline → write cmd (writer/intent)
  ├── deepContext phase:  research cmd (researcher+briefing) × 7 parallel → write cmd (writer/enhance)
  ├── shape phase:        analyst agent (requirements-distiller) → analyst agent (shape-generator) → analyst agent (distinctness-evaluator) → analyst agent (fit-checker) → evidence audit → analyst agent (shape-selector) → researcher agent (spike-resolver, conditional) → analyst agent (shape-detailer) → analyst agent (breadboarder) → analyst agent (slicer) → analyst agent (big-picture-synthesizer)
  ├── execute phase:      FOR EACH SLICE (V1, V2, ...):
  │                         ├─ per-slice-planner (AG12: JIT planning) → slice plan items
  │                         ├─ light atomize: computeWaves → assignSpecializations → assignDeliverables
  │                         ├─ executeWave (parallel per wave, quality gate + retries, deliverable file writing)
  │                         └─ collect outputs → feed to next slice planner
  │                       → cumulative execution-result
  ├── usability phase:    load intent + execution outputs + breadboard → usability-evaluator (AG10 → EV3) → complexity assessment → AR9 (usability artifact with optional usage docs)
  ├── synthesize phase:   load exec-* outputs + usability docs (if complex) → write cmd (writer/synthesis, deliverables-aware + usage documentation)
  ├── summarize phase:    analyzeSession → extractDecisions → decomposeIntoModules → generateSummary → writeSummaryFiles → sessions/{id}/summary/
  │                       + V2 project docs: buildDocPrompt → runWrite(documenter) → writeProjectDocs → sessions/{id}/output/{README,ARCHITECTURE,STATUS}.md
  └── verify phase:       load requirements + big-picture + exec outputs → goal-verifier analyst → VerificationOutput (per-requirement pass/fail with evidence)

  Post-shape confirmation (between shape and execute, unless --skip-confirm):
    analyst identifies gray areas → question phase → locked preferences artifact → fed to JIT planner

  STATE.md digest: written at every phase boundary → sessions/{id}/STATE.md (<100 lines)

  Context monitoring: agent-runner tracks turn count + spinning detection (same file read 3+ times)

dev.ts (manual testing)
  ├── question    → analyst agent
  ├── research    → researcher agent
  ├── write       → writer agent
  ├── execute     → executor agents (per plan item)
  ├── synthesize  → writer agent (synthesis)
  ├── verify      → goal-verifier analyst (per-requirement traceability)
  ├── import      → shaping-importer analyst (markdown → orchestrator artifacts)
  ├── start/list/status → infrastructure
```

### Data Flow (Artifact Chain)

Two separate concerns:
1. **Artifacts** store typed output in JSON envelopes (`{ format, data, toolUsage?, costUsd? }`).
2. **Inter-agent text** is derived via `parsedToContext()` — same call on live run and resume.
3. **Debug output** (raw agent XML) goes to `logs/agent-output/`, not artifacts.

```
Live path:
  agent → XML → parseOutput() → typed object → saveStructuredArtifact(format, data)
                                      │
                              parsedToContext() → clean text → next agent

Resume path:
  artifact .txt → loadArtifactAsContext() → parsedToContext() → clean text → next agent
  artifact .txt → loadStructuredArtifact() → envelope.data → typed object
```

```
START
  └─ saves: original-prompt (envelope: format="raw", data=string)

QUESTION PHASE (cli.ts)
  ├─ question cmd: analyst → ClarificationOutput → envelope (format="clarification")
  ├─ readline: collect answers
  ├─ write cmd: refines prompt → envelope (format="refinement", data=RefinementOutput)
  └─ inter-agent text always via loadArtifactAsContext() / parsedToContext()

CONTEXT PHASE (cli.ts)
  ├─ try loadResearchFromArtifact() first (resume via loadStructuredArtifact)
  ├─ else: research cmd × N parallel → envelope (format="researcher", data=ResearchOutput, toolUsage, costUsd)
  │   └─ formattedSource = parsedToContext('researcher') wrapped in <source> tags
  ├─ cli.ts joins formattedSource from results (live or resumed)
  ├─ write cmd: synthesizes briefing → envelope (format="writer", data=DocumentOutput)
  └─ tool usage / cost saved in envelope for debugging, never passed to next agent

DEEP QUESTION PHASE (cli.ts)
  ├─ question cmd with contextBriefing → deep-questions envelope (format="clarification")
  ├─ readline: collect answers
  ├─ write cmd: intent synthesis → envelope (format="intent", data=IntentOutput)
  └─ fallback: concat prompt + Q&A + briefing

DEEP CONTEXT PHASE (cli.ts)
  ├─ try loadResearchFromArtifact() per scope (resume via loadStructuredArtifact)
  ├─ else: research cmd × 7 parallel (with contextBriefing + artifactPrefix: 'deep-')
  │   └─ saves: deep-{scope}-research envelopes
  ├─ write cmd: enhanced briefing (merge mode) → envelope (format="writer")
  └─ uses original context-briefing as base

EXECUTE PHASE (cli.ts → per-slice loop) — V5 architecture
  ├─ loads: slices (AR8), big-picture (AR11), breadboard (AR7), requirements (AR2), final-intent, enhanced-briefing
  ├─ creates output/ directory
  ├─ FOR EACH SLICE (V1, V2, ...) sequentially:
  │   ├─ A11: PER-SLICE PLANNER (AG12)
  │   │   ├─ analyst agent (per-slice-planner, format="planner")
  │   │   │   └─ inputs: slice details, big picture, breadboard, requirements, prior slice outputs
  │   │   └─ saves: slice-{id}-plan envelope (format="planner", data=ExecutionPlanOutput)
  │   │
  │   ├─ A12: LIGHT ATOMIZE (code-based, no LLM)
  │   │   ├─ computeWaves() → topological wave assignment
  │   │   ├─ assignSpecializations() → assigns specialization types to plan items
  │   │   ├─ assignDeliverables() → assigns output files to plan items
  │   │   └─ saves: slice-{id}-execution-plan envelope (format="planner", with specializations + deliverables)
  │   │
  │   ├─ A13: EXECUTE WAVES (inner loop via executeWave)
  │   │   ├─ saves execution-plan as 'execution-plan' (executeWave contract)
  │   │   ├─ executeWave: groups plans by wave, executes waves sequentially
  │   │   │   ├─ within each wave: plans execute in parallel using assigned executor agents
  │   │   │   │   ├─ if plan has deliverable: agent reads/creates file in output/
  │   │   │   │   └─ saves: exec-{planId} envelope (format per executor type)
  │   │   │   ├─ quality gate per wave: analyst agent evaluates outputs
  │   │   │   └─ retry loop (max 2) for failed plans with feedback
  │   │   └─ saves: slice-{id}-execution-result envelope (format="execution_result")
  │   │
  │   └─ collect completed plan outputs → priorSliceOutputs for next slice's planner
  │
  └─ saves: execution-result envelope (cumulative, all waves from all slices)

SYNTHESIZE PHASE (cli.ts)
  ├─ loads: final-intent (or prompt fallback), execution-plan (for deliverables), execution-result
  ├─ loops completed plans → loadArtifactAsContext('exec-{planId}') → <exec> tagged XML
  ├─ if deliverables: synthesisPrompt refines existing files + creates README index
  ├─ if no deliverables (legacy): synthesisPrompt merges into single document
  ├─ deliverable manifest: [OK]/[MISSING] per expected file
  └─ saves: synthesis-result envelope (format="writer", data=DocumentOutput)
```

---

## Core Infrastructure

### xml-utils.ts
**Purpose**: XML serialization/parsing - foundation for all structured I/O.

**Key Functions**:
- `serialize(node)` - Convert XmlNode to XML string
- `parse(xml)` - Parse XML string to XmlNode (supports CDATA sections)
- `escapeXml/unescapeXml` - Handle special characters
- `findChild/findChildren` - Navigate parsed XML
- `getText` - Extract text content from nodes

**CDATA support**: Parser handles `<![CDATA[...]]>` sections — content passes through without entity escaping. Used by logger for JSON data.

---

### session.ts
**Purpose**: Manage session directories and state persistence.

**Session Directory Structure**:
```
sessions/{session_id}/
├── state.xml      # Current session state
├── logs/          # XML log files by date
│   └── agent-output/  # Raw agent output (debug)
├── artifacts/     # Output documents (JSON envelopes)
└── checkpoints/   # Recovery snapshots
```

**Key Functions**:
- `createSession(prompt)` - Create new session, returns SessionState
- `loadSession(id)` - Load session from state.xml
- `saveState(state)` - Persist state to state.xml
- `updateSession(id, updates)` - Partial state update
- `transitionPhase(id, phase)` - Move to next phase
- `listSessions()` - List all session IDs

---

### state.ts
**Purpose**: Higher-level state operations with logging.

**Key Functions**:
- `createStateManager(sessionId)` - Returns manager with startPhase/completePhase/failPhase
- `canProceedToPhase(id, phase)` - Check if transition allowed
- `getNextPhase(current)` - Get next phase in sequence

**Phase Order**: init → question → context → deepQuestion → deepContext → shape → execute → usability → synthesize → summarize → verify → complete

---

### checkpoint.ts
**Purpose**: Crash recovery via state snapshots.

**Pattern**: Two levels of checkpoints:
- Phase-level: `{phase}_started` / `{phase}_ended` (managed by cli.ts)
- Agent-level: `research_{scope}_started` / `write_{format}_ended` (managed by commands)

**State embedding**: State snapshot is embedded as a nested `<session>` XML node inside `<stateSnapshot>`, not as escaped text. This keeps checkpoint files human-readable.

**Key Functions**:
- `createCheckpoint(sessionId, phase, event)` - Save snapshot
- `needsRecovery(sessionId)` - Check if interrupted mid-phase
- `recoverFromCheckpoint(sessionId)` - Get state to resume from

---

### artifact.ts
**Purpose**: Persist typed output for resume + debugging.

**Storage format**: `{name}.txt` (raw content) + `{name}.meta.json` (id, type, createdAt, custom metadata). No XML wrapping — content is never escaped.

**Envelope format**: All artifacts use a standard JSON envelope:
```json
{
  "format": "writer",         // AGENT_FORMATS key or "raw"
  "data": { ... },            // typed parsed object, or string for "raw"
  "toolUsage": { ... },       // optional (research)
  "costUsd": 0.05             // optional (research)
}
```
- `format` = format name from AGENT_FORMATS, `"raw"` for plain strings, or `"metric"` for metric data
- `data` = typed parsed object, or string for `"raw"`
- Debug agent output lives in `logs/agent-output/` (not artifacts)

**Key Functions**:
- `saveStructuredArtifact(sessionId, type, name, format, data, options?)` — Save with envelope
- `loadStructuredArtifact<T>(sessionId, name)` — Load and parse envelope
- `loadArtifactAsContext(sessionId, name)` — Load artifact as context text (envelope-aware, backward compatible with legacy plain-text artifacts)
- `saveArtifact` / `getArtifactContent` — Low-level API (still available)

**Standard Artifacts**:
- `original-prompt` — User's initial prompt (format: `"raw"`)
- `generated-questions` — `ClarificationOutput` (format: `"clarification"`)
- `refined-prompt` — `RefinementOutput` (format: `"refinement"`)
- `{scope}-research` — `ResearchOutput` (format: `"researcher"`, with toolUsage/costUsd)
- `context-briefing` — `DocumentOutput` (format: `"writer"`)
- `deep-questions` — `ClarificationOutput` (format: `"clarification"`, briefing-informed)
- `final-intent` — `IntentOutput` (format: `"intent"`)
- `deep-{scope}-research` — Deep research per scope (7 scopes: internal, external, context7, stack, features, architecture, pitfalls)
- `enhanced-briefing` — `DocumentOutput` (format: `"writer"`)
- `requirements` — `RequirementsOutput` (format: `"requirements"`)
- `shapes` — `ShapesOutput` (format: `"shapes"`)
- `fit-check-matrix` — `FitCheckMatrixOutput` (format: `"fit_check_matrix"`)
- `selected-shape` — `SelectedShapeOutput` (format: `"selected_shape"`)
- `spike-resolution` — `ResearchOutput` (format: `"researcher"`, optional, only if flags exist)
- `detailed-shape` — `DetailedShapeOutput` (format: `"detailed_shape"`)
- `breadboard` — `BreadboardOutput` (format: `"breadboard"`)
- `slices` — `SlicesOutput` (format: `"slices"`)
- `big-picture` — `BigPictureOutput` (format: `"big_picture"`)
- `slice-{id}-plan` — Per-slice plan from JIT planner (format: `"planner"`, V5+)
- `slice-{id}-execution-plan` — Per-slice plan with waves/specialists/deliverables (format: `"planner"`, V5+)
- `slice-{id}-execution-result` — Per-slice execution result (format: `"execution_result"`, V5+)
- `execution-plan` — Current execution plan (overwritten per-slice in V5, was monolithic in V4)
- `exec-{planId}` — Per-plan execution output (format: varies by executor type, with toolUsage/costUsd)
- `execution-result` — `ExecutionResult` (format: `"execution_result"`, cumulative across all slices in V5)
- `synthesis-result` — `DocumentOutput` (format: `"writer"`)
- `metric-atomizer-quality` — Metric 1: atomizer plan quality (score, iteration, totalIterations)
- `metric-wave-{N}-resolutions` — Metric 2: specialization resolution method per plan
- `metric-wave-{N}-pass` — Metric 3: wave pass/fail record (waveType, passed, score, attempt)
- `metric-wave-{N}-score-distribution` — Metric 4: per-criterion score stats (stdDev, lowScoreRatio)
- `metric-cost-ratio` — Metric 5: generation vs evaluation cost ratio
- `metric-wave-{N}-pass-retry-{M}` — Metric 3 (retry): pass record for retry attempts
- `metric-refinement-records` — Metric 7: per-iteration refinement scores and improvement tracking

---

### logger.ts
**Purpose**: XML-formatted logging with console and file output. JSON data in `<data>` tags uses CDATA to avoid entity escaping of quotes and angle brackets.

---

### evaluation-criteria.ts
**Purpose**: Registry of evaluation criteria sets with G-Eval rubric-anchored scoring.

**Criterion Interface**: `{ name, weight, description, levels? }` — `levels` is optional `Record<1|2|3|4|5, string>` for rubric-anchored level descriptions.

**Registered Sets**: research (@deprecated), briefing (@deprecated), plan (@deprecated), output, prompt (@deprecated), execution_plan, research_wave, coding_wave, mixed_wave

**execution_plan** has G-Eval rubric levels on all 5 criteria: coverage (25%), granularity (20%), dependencies (20%), acceptance_criteria (20%), executability (15%).

**formatCriteriaForPrompt(name)**: Renders G-Eval methodology (5-step evidence-first scoring, "3 = adequate" anchor) + rubric level descriptions when present. Falls back to flat format for criteria without levels.

**ATOMIZER_FEEDBACK_FORMAT**: XML template constant for structured evaluation output. Aligned with analyst schema in agent-formats.ts.

**Wave-Type Evaluation**: `determineWaveType(planItems)` classifies waves by resolved specialization families (researcher→research, executor→coding, mixed). Three criteria sets (`research_wave` pass:70, `coding_wave` pass:80, `mixed_wave` pass:75) with rubric-anchored 1-5 levels, RULERS evidence requirements, and 5-layer anti-inflation stack.

**Key Functions**:
- `formatCriteriaForPrompt(name)` — Render criteria with G-Eval methodology for analyst prompts
- `determineWaveType(planItems)` — Classify wave by resolved specialization families
- `calculateWeightedScore(name, scores)` — Weighted average from per-criterion scores
- `getVerdict(name, score)` — pass / needs_revision / fail based on passing score threshold

---

### specialization.ts
**Purpose**: Specialization taxonomy with flat registry (25 specializations), alias table, fuzzy matching, and 4-step resolution pipeline.

**Specialization Registry** (26 total):
- **Researcher** (4 types): `scope`, `architecture`, `stack`, `pitfalls` — all use `researcher` agent/format
- **Coder** (4 types): `refactor`, `greenfield`, `testing`, `integration` — all use `coder` agent/format
- **Analyst** (14 types): `clarification`, `plan-generator`, `plan-evaluator`, `quality-gate`, `requirements-distiller`, `shape-generator`, `distinctness-evaluator`, `fit-checker`, `shape-selector`, `shape-detailer`, `breadboarder`, `slicer`, `big-picture-synthesizer`, `per-slice-planner` — all use `analyst` agent, various formats
- **Writer** (4 types): `distiller`, `briefing`, `synthesis`, `documenter` — all use `writer` agent, various formats

**Resolution Pipeline** (`resolveSpecialization(raw)`):
1. Exact match against 8 canonical names
2. 23-entry alias table (legacy names + synonyms → canonical)
3. Damerau-Levenshtein distance ≤ 2 (inline, zero dependencies)
4. Loud default to `scope` with WARN logging

**Legacy Mapping**: `analyst` and `writer` agent types are used only in direct pipeline calls (quality gate, synthesis), not via taxonomy. Legacy executor type names (`researcher`, `writer`, `analyst`, `coder`, `custom`) are aliased to new canonical types.

**Returns**: `ResolvedSpecialization { canonical, family, config, wasDefault, method }` — `wasDefault` is true only when loud default (step 4) fires. `method` tracks the resolution path: `'exact'`, `'alias'`, `'levenshtein'`, or `'default'`.

**Config Fields**: `tools`, `maxTurns`, `skipPermissions` are defined per specialization and enforced via `boundsOverride` in `executePlanItem()` (CLI `--tools` hard enforcement + prompt TOOL CONSTRAINTS soft enforcement).

---

### plan-validation.ts
**Purpose**: 6 deterministic structural pre-checks that run BEFORE LLM scoring. Zero-cost CPU checks.

**Rules**: unique IDs, valid prerequisites (no self-refs), acyclic graph (via `computeWaves`), valid executor types (via `resolveSpecialization` — `wasDefault` must be false), non-empty acceptance criteria, deliverable conflicts (shared deliverable in same wave = parallel write conflict).

**Exports**: `validatePlan(plans): ValidationResult`, `validatePlanStructure(plans): ValidationResult` (skips executor type check), `formatValidationFeedback(result): string`

**Integration**: `validatePlanStructure` consumed by refinement loop (accepts `executorType: "pending"`). `validatePlan` available for full validation after specialist assignment. Failures trigger refinement without LLM call.

---

### specialist-assigner.ts
**Purpose**: Post-atomize agent that assigns specialization types to plan items. Follows the deliverable-setter pattern (focused agent with small context = less hallucination).

**Pipeline**: Atomizer → **Specialist Assigner** → Deliverable Setter → Execution → Synthesis

**Key Functions**:
- `assignSpecializations(sessionId, intent, executionPlan)` — Run focused analyst agent with `specialist_assignment` format, merge assignments back into the plan's `executorType` fields
- `mergeSpecialistAssignments(plan, assignment)` — Pure function: set `plan.executorType` on matched items

**Design**: Separates specialization assignment from plan generation. Plan generator sets `executorType: "pending"`, then specialist assigner uses the full specialization catalog to assign the best specialization for each plan item.

---

### deliverable-setter.ts
**Purpose**: Post-atomize agent that assigns deliverable output files to plan items. Follows the domain extractor pattern (focused agent with small context = less hallucination).

**Pipeline**: Atomizer → Specialist Assigner → **Deliverable Setter** → Execution → Synthesis

**Key Functions**:
- `assignDeliverables(sessionId, intent, executionPlan)` — Run focused analyst agent with `deliverable_assignment` format, merge assignments back into the plan
- `mergeDeliverableAssignments(plan, assignment)` — Pure function: set `plan.deliverable` on matched items, add `plan.deliverables` list

**Design**: Every run produces deliverables (single doc = single deliverable, multi-file = many). Any agent type can have a deliverable. Multiple agents can share a deliverable with prerequisite ordering.

---

### agent-formats.ts
**Purpose**: Single source of truth for agent output formats. Each format defines three things: XML schema (what agents produce), parser (XML → typed object), and context formatter (typed object → clean text for next agent or artifact).

**Format Lifecycle**:
```
schema → agent prompt    (what XML to produce)
parse() → typed object   (XML → structured data)
toContext() → clean text  (structured data → next agent input / artifact)
```

**Formats**:
| Format | Root | Typed Output | toContext produces |
|--------|------|--------------|-------------------|
| `analyst` | `<analysis>` | `AnalysisOutput` | Score + criteria + summary |
| `researcher` | `<research>` | `ResearchOutput` | Scope + `### Title [relevance]` findings + gaps section + summary |
| `writer` | `<document>` | `DocumentOutput` | Markdown with ## headings + key points |
| `clarification` | `<clarification>` | `ClarificationOutput` | `[id] question` with purpose |
| `refinement` | `<refinement>` | `RefinementOutput` | Plain prompt text |
| `intent` | `<intent>` | `IntentOutput` | Goal + constraints + scope + criteria |
| `planner` | `<execution_plan>` | `ExecutionPlanOutput` | Summary + plan items with waves + deliverables |
| `coder` | `<code_output>` | `CoderOutput` | Task + files changed + summary |
| `execution_result` | `<execution_result>` | `ExecutionResult` | Status + waves + plan results |
| `deliverable_assignment` | `<deliverable_assignment>` | `DeliverableAssignment` | Deliverables + assignments + reasoning |
| `specialist_assignment` | `<specialist_assignment>` | `SpecialistAssignment` | Specialist assignments + reasoning |
| `requirements` | `<requirements>` | `RequirementsOutput` | Numbered requirements with statuses |
| `shapes` | `<shapes>` | `ShapesOutput` | Solution shapes with parts and mechanisms |
| `fit_check_matrix` | `<fit_check_matrix>` | `FitCheckMatrixOutput` | Binary fit check: requirement × shape with evidence |
| `selected_shape` | `<selected_shape>` | `SelectedShapeOutput` | Selected shape with coverage and flags |
| `detailed_shape` | `<detailed_shape>` | `DetailedShapeOutput` | Detailed shape with confidence markers, shared resources, inherited context, validation gates |
| `breadboard` | `<breadboard>` | `BreadboardOutput` | Breadboard with places, affordances, and wiring diagram |
| `slices` | `<slices_output>` | `SlicesOutput` | Vertical implementation slices with verification commands |
| `big_picture` | `<big_picture>` | `BigPictureOutput` | Single-page overview synthesizing all shaping artifacts |
| `project_docs` | `<project_docs>` | `ProjectDocsOutput` | Project documentation files (README, ARCHITECTURE, STATUS) |

**ResearchOutput** has optional `patterns?: string[]` and `gaps?: string[]` fields. `parseResearch()` extracts `<patterns><pattern>` and `<gaps><gap>` XML elements (schema already tells agents to produce them). `researchToContext()` includes `[relevance]` tags on findings and appends a gaps section when present.

**Key Functions**:
- `parseOutput<T>(formatName, xmlNode)` — Parse agent XML into typed object
- `outputToContext(formatName, xmlNode)` — Parse + format in one step (XML → clean text)
- `parsedToContext(formatName, parsed)` — Format when you already have the parsed object
- `getSchema(name)` — Get XML schema for agent prompts
- `computeWaves(plans)` — Topological sort: assign wave numbers to PlanItem[] based on prerequisites

---

### agent-runner.ts
**Purpose**: Spawn Claude CLI subprocesses for agent execution with XML recovery.

**Key Functions**:
- `runAgent(name, prompt, options?)` — Spawn agent, parse output, track tools
- `mergeAgentBounds(base, override?)` — Merge specialization overrides with tools.json defaults
- `extractXml(output)` — Find XML in agent response (handles complete, truncated, and code-block wrapped)
- `repairXml(xml)` — Auto-close unclosed tags in truncated XML output
- `buildPrompt(template, values)` — Replace `{{placeholders}}`
- `buildFileWriteFallbackXml(output, formatName, logger?)` — Construct minimal `<document>` XML from plain text when agent did work but skipped XML
- `AgentConfig.boundsOverride` — Optional per-call tool/turns/permissions override

**Tool Tracking**: Uses `--verbose --output-format stream-json` to capture ALL tool calls.

**XML Recovery** (four layers):
1. `repairXml` — closes unclosed tags when model hits output token limit (free, instant)
2. TextBlocks scan — when XML not in `finalResult`, searches all `textBlocks` (recovers XML output before mid-stream tool use)
3. Formatter agent — rewrites output into correct schema (fallback, costs a haiku call)
4. Synthetic fallback — `buildFileWriteFallbackXml` constructs minimal `<document>` XML when agent made tool calls but returned no XML at all

**Error handling**: `spawnAgent` throws `AgentError` on failure (after all recovery attempts). `AgentError` carries `toolUsage`, `costUsd`, `output`, `duration` so callers (e.g. research retry loop) can accumulate stats from failed attempts. Callers use try/catch — no `success` field on `AgentResult`.

---

### prompt-registry.ts
**Purpose**: Centralized task-specific prompt templates.

**Prompts**:
| Function | Agent | Used By |
|----------|-------|---------|
| `questionGenerationPrompt({ prompt, contextBriefing? })` | analyst | question.ts |
| `refinementPrompt({ originalPrompt, qaPairs })` | writer | cli.ts |
| `researchPrompt({ prompt, scopeInstructions, contextBriefing? })` | researcher | research.ts |
| `briefingSynthesisPrompt({ prompt, sources, originalBriefing? })` | writer | cli.ts |
| `intentSynthesisPrompt({ originalPrompt, qaPairs, contextBriefing })` | writer | cli.ts (deepQuestion) |
| `atomizePrompt({ intent, enhancedBriefing })` | analyst | cli.ts (atomize) |
| `atomizeEvaluationPrompt({ intent, executionPlan, criteriaInstructions })` | analyst | cli.ts (atomize) |
| `synthesisPrompt({ intent, executionOutputs, deliverables?, outputDir? })` | writer | cli.ts (synthesize) |
| `deliverableSetterPrompt({ intent, planSummary })` | analyst | cli.ts (atomize, post-specialist) |
| `specialistAssignerPrompt({ intent, planSummary, specializationCatalog })` | analyst | cli.ts (atomize, post-plan) |
| `requirementsDistillationPrompt({ intent, enhancedBriefing })` | analyst | cli.ts (shape) |
| `shapeGenerationPrompt({ requirements, enhancedBriefing, refinementFeedback? })` | analyst | cli.ts (shape) |
| `distinctnessEvaluationPrompt({ shapes, requirements, criteriaInstructions })` | analyst | cli.ts (shape) |
| `fitCheckPrompt({ requirements, shapes })` | analyst | cli.ts (shape) |
| `shapeSelectionPrompt({ requirements, shapes, fitCheckMatrix })` | analyst | cli.ts (shape) |
| `spikeResolutionPrompt(selectedShape, enhancedBriefing, flags)` | researcher | cli.ts (shape) |
| `shapeDetailingPrompt({ selectedShape, enhancedBriefing, requirements })` | analyst | cli.ts (shape) |
| `breadboardingPrompt({ detailedShape, requirements })` | analyst | cli.ts (shape) |
| `slicingPrompt({ breadboard, requirements, detailedShape })` | analyst | cli.ts (shape) |
| `bigPicturePrompt({ requirements, fitCheckMatrix, selectedShape, breadboard, slices, intent })` | analyst | cli.ts (shape) |
| `perSlicePlannerPrompt({ sliceId, sliceTitle, sliceMechanism, sliceAffordanceIds, sliceVerification, bigPicture, breadboard, priorSliceOutputs, requirements })` | analyst | cli.ts (execute, per-slice) |
| `projectDocsPrompt({ originalRequest, refinedIntent, planSummary, moduleSummary, decisionSummary })` | writer | cli.ts (summarize, V2) |

Note: `questionGenerationPrompt`, `researchPrompt`, `briefingSynthesisPrompt` accept optional `contextBriefing`/`originalBriefing` fields. When present, they add context sections and change focus/instructions. When absent, they behave exactly as before.

**Specialization Prompts** (preambles injected before task execution):
| Function | Family (Canonical) | Used By |
|----------|-------------------|---------|
| `researcherScopePrompt(params)` | researcher (scope) | executeWave.ts (via getSpecializationPrompt) |
| `researcherArchitecturePrompt(params)` | researcher (architecture) | executeWave.ts |
| `researcherStackPrompt(params)` | researcher (stack) | executeWave.ts |
| `researcherPitfallsPrompt(params)` | researcher (pitfalls) | executeWave.ts |
| `executorRefactorPrompt(params)` | coder (refactor) | executeWave.ts |
| `executorGreenfieldPrompt(params)` | coder (greenfield) | executeWave.ts |
| `executorTestingPrompt(params)` | coder (testing) | executeWave.ts |
| `executorIntegrationPrompt(params)` | coder (integration) | executeWave.ts |
| `getSpecializationPrompt(resolved, params)` | dispatch | executeWave.ts |

Each prompt is a typed function — templates stay here, orchestration logic stays in commands/cli.ts.

---

### research-scopes.ts
**Purpose**: Configurable research scopes with tool pattern requirements.

**Built-in Scopes**:
| Scope | Tool Patterns | Base Min |
|-------|---------------|----------|
| `internal` | `Read`, `Grep\|Glob` | 3, 2 |
| `external` | `WebSearch`, `WebFetch` | 1, 2 |
| `codealive` | `mcp__codealive_gearbox__.*` | 2 |
| `context7` | `mcp__context7__.*` | 2 |
| `stack` | `WebSearch`, `WebFetch` | 1, 2 |
| `features` | `WebSearch`, `WebFetch` | 1, 2 |
| `architecture` | `WebSearch`, `WebFetch` | 1, 2 |
| `pitfalls` | `WebSearch`, `WebFetch` | 1, 2 |

**Dynamic MCP Scopes**: `mcp:<server>` for any MCP server.

**Depth Scaling**: Requirements × (depth + 1). Max 2 retries with feedback.

---

## Commands (Agent Wrappers)

### question.ts — wraps analyst agent
**CLI**: `bun run src/dev.ts question --session <id>`

**Agent**: analyst (format: `clarification`)

Generates 3-5 clarifying questions, collects interactive answers via readline.
Does NOT refine the prompt — cli.ts handles that via write command.

**Exports**:
- `generateQuestions(prompt, sessionId, options?)` — options: `{ contextBriefing? }`
- `promptForAnswers(questions)`
- `runQuestionPhase(prompt, sessionId, options?)` — options: `{ answersFile?, contextBriefing?, artifactName? }`

**Saves**: `generated-questions` artifact (or custom `artifactName`) — `ClarificationOutput` JSON (typed, resumable)

---

### research.ts — wraps researcher agent
**CLI**: `bun run src/dev.ts research --session <id> --scope <scope> [--depth <0-3>]`

**Agent**: researcher (format: `researcher`)

Runs research for a scope with retry loop and tool usage validation.

**Exports**:
- `runResearch(prompt, sessionId, scopeConfig, depth?, options?)` — options: `{ contextBriefing?, artifactPrefix? }`
- `loadResearchFromArtifact(sessionId, scopeName)`

**Returns**: `ResearchWithToolUsage { research, formattedSource, toolUsage, costUsd }` — `formattedSource` is produced by `parsedToContext('researcher', research)` wrapped in `<source>` tags. Same shape returned by both `runResearch` (live) and `loadResearchFromArtifact` (resume).

**Saves**: `{prefix}{scope}-research` artifact — `{ research, toolUsage, costUsd }` JSON. Typed output for resume, debug data included.

---

### write.ts — wraps writer agent
**CLI**: `bun run src/dev.ts write --session <id> --input <artifact> [--format writer|refinement|intent]`

**Agent**: writer (format: `writer`, `refinement`, or `intent`)

Generic writer wrapper. Used for prompt refinement, briefing synthesis, and intent synthesis. Extracts text via `outputToContext(formatName, xml)`.

**Exports**: `runWrite(content, sessionId, formatName?)`

---

### executeWave.ts — wraps executor agents (per plan item)
**CLI**: `bun run src/dev.ts execute --session <id>`

**Agents**: researcher, coder (resolved via `resolveSpecialization()` from 8-type taxonomy)

Executes plan items wave by wave. Within each wave, plans run in parallel. After each wave, a wave-type-aware quality gate evaluates outputs using `determineWaveType()` to select the appropriate criteria set (research_wave/coding_wave/mixed_wave) and triggers retries (max 2). Wave-level retry feedback includes weaknesses, recommendations, and strengths from `AnalysisOutput`. `buildPlanItemPrompt` injects specialization-specific preambles (role, approach, tool constraints) via `getSpecializationPrompt()` before the task execution prompt. If a plan item has a `deliverable`, the prompt includes instructions to read/create the output file in `sessions/{id}/output/`.

**Exports**:
- `executeWave(sessionId)` — Main execute function, returns `ExecutionResult`
- `buildToolConstraints(allowedTools)` — Generate TOOL CONSTRAINTS prompt section (soft enforcement)
- `resolveSpecialization(raw)` — 4-step resolution: exact → alias → fuzzy → loud default (from `specialization.ts`)
- `identifyFailedPlans(analysis, completedPlans, criteriaSetName?)` — Extract failed plan IDs from analyst feedback (uses wave-type pass threshold)
- `determineWaveStatus(planResults)` / `determineOverallStatus(waves)` — Status helpers

**Saves**: `exec-{planId}` per plan, `execution-result` summary

---

### synthesize.ts — wraps writer agent (synthesis)
**CLI**: `bun run src/dev.ts synthesize --session <id>`

**Agent**: writer (format: `writer`)

Loads all completed execution outputs, formats them as tagged XML, and synthesizes into a final document via the writer agent. Deliverables-aware: if execution plan has deliverables, synthesis refines pre-created files and shows a manifest ([OK]/[MISSING] per file). Legacy sessions without deliverables use single-document synthesis.

**Exports**: `execute(args)` — Dev CLI entry point

**Saves**: `synthesis-result` artifact — `DocumentOutput` (format: `"writer"`)

---

### start.ts, list.ts, status.ts — infrastructure (no agents)

---

## CLI Entry Points

### cli.ts (Orchestrator)
**Purpose**: Chain commands into phases with state management.

**Phases**:
- **Question**: question cmd → readline → write cmd (refine) → save refined-prompt
- **Context**: try `loadResearchFromArtifact` (resume) → else research cmd × N (parallel) → write cmd (synthesize) → save briefing
- **Deep Question**: question cmd (with contextBriefing) → readline → write cmd (intent) → save final-intent
- **Deep Context**: try `loadResearchFromArtifact` per scope (resume) → else research cmd × 7 (parallel, with contextBriefing + prefix) → write cmd (enhanced briefing, merge mode) → save enhanced-briefing
- **Shape**: analyst agent (requirements-distiller) → save requirements → refinement loop (up to 3 iterations): analyst agent (shape-generator) → analyst agent (distinctness-evaluator) → pass/refine → save shapes → analyst agent (fit-checker) → evidence audit (code-based) → save fit-check-matrix → analyst agent (shape-selector) → save selected-shape → conditional spike resolution: if flags present → researcher agent (scope) → save spike-resolution → clear flags → analyst agent (shape-detailer) → save detailed-shape → analyst agent (breadboarder) → save breadboard → analyst agent (slicer) → save slices → analyst agent (big-picture-synthesizer) → save big-picture
- **Execute**: FOR EACH SLICE: analyst agent (per-slice-planner) → save slice plan → light atomize (computeWaves + assignSpecializations + assignDeliverables) → executeWave (parallel per wave, quality gate + retries) → save slice results → collect outputs for next slice → save cumulative execution-result
- **Synthesize**: load exec-* outputs → writer agent (synthesisPrompt) → save synthesis-result → stop (verify not yet implemented)

**Resume**: Context and deepContext phases check for existing research artifacts before re-running agents. `loadResearchFromArtifact()` returns the same `ResearchWithToolUsage` shape as `runResearch()`, so the rest of the phase is identical.

**Helpers**: `getPrompt()` — refined-prompt fallback to original-prompt

```bash
bun run src/cli.ts "prompt"              # New session
bun run src/cli.ts --session <id>        # Resume
bun run src/cli.ts --skip-questions "p"  # Skip Q&A
```

### dev.ts (Manual Commands)
```bash
bun run src/dev.ts start "prompt"
bun run src/dev.ts question --session <id>
bun run src/dev.ts research --session <id> --scope internal
bun run src/dev.ts research --session <id> --scope stack --depth 1
bun run src/dev.ts write --session <id> --input original-prompt
bun run src/dev.ts execute --session <id>
bun run src/dev.ts synthesize --session <id>
bun run src/dev.ts list
bun run src/dev.ts status --session <id>
```

---

## Test Fixtures

### test-fixtures/known-good-samples/
- `research-output.xml` - Valid researcher output
- `analysis-output.xml` - Valid analyst output (score: 85, pass)

### test-fixtures/known-bad-samples/
- `incomplete-research.xml` - Minimal, low-quality research
- `failing-analysis.xml` - Analysis with score 35, fail verdict

---

## Future Phases (Not Implemented)

| Phase | Purpose | Agents |
|-------|---------|--------|
| verify | Verify final results | analyst |

---

## Recent Implementations

### Fix: Writer Agent XML Recovery + Domain Extractor Truncation (February 10, 2026)

Fixed three failure modes in agent output handling:

**Problem 1 — XML lost between text blocks**: When an agent outputs XML, then uses tools, then outputs plain text, the Claude CLI's `result` event only contains the final text block. The XML from the earlier block is captured in `textBlocks` but never searched. This caused `project_docs` writer failures (~$0.31 wasted).

**Problem 2 — Agent skips XML entirely**: The synthesize writer follows file-writing instructions but ignores the XML summary requirement, returning plain text instead (~$0.25 wasted). Covers both file-write and read-only cases (e.g. writer reads deliverables, decides no changes needed).

**Problem 3 — Domain extractor prompt truncation**: `resolveSpecializedAgent` truncated intent to 500 chars with a hard `.slice(0, 500)`, cutting structured prompts mid-sentence. Haiku then asked clarifying questions instead of producing `<domain_analysis>` XML. Increased to 2000 chars with line-boundary truncation via `truncateAtLine()`.

**Fixes:**
1. **TextBlocks recovery** (root cause for P1) — When `extractXml` fails on `finalResult`, search all `textBlocks` (which captures every assistant text block including pre-tool-use output). This recovers XML that was output before the agent used tools.
2. **Prompt strengthening** — `synthesisPromptWithDeliverables` now has emphatic XML instructions ("MUST respond with XML", "File writing alone is NOT sufficient")
3. **Writer template** — `agents/writer.md` now states XML is required even when files are also written
4. **Synthetic fallback** — `buildFileWriteFallbackXml()` constructs minimal valid `<document>` XML from plain text when the agent did work (any tool calls) but returned no XML at all
5. **Truncation fix** — `resolveSpecializedAgent` now uses `truncateAtLine(intentText, 2000)` instead of `intentText.slice(0, 500)`, avoiding mid-sentence cutoffs that confuse the domain extractor

**Files Modified:**
- `src/core/agent-runner.ts` — textBlocks XML recovery before format recovery; `buildFileWriteFallbackXml()` export with `toolUsage.summary.total > 0` guard
- `src/core/prompt-registry.ts` — strengthened XML instruction in `synthesisPromptWithDeliverables`
- `agents/writer.md` — added XML compliance line to writing guidelines
- `src/core/agent-runner.test.ts` — 4 tests for synthetic fallback function
- `src/core/specialized-agent.ts` — `truncateAtLine()` helper, increased intent limit from 500 to 2000 chars

**Test Results:** All 654 tests passing

### V2: Project Docs for Consumer (February 10, 2026)

After V1's summarize phase generates internal session summaries, V2 adds consumer-facing project documentation. A documenter agent reads session analysis data and produces README.md, ARCHITECTURE.md, and STATUS.md in `sessions/{id}/output/` — files that let a developer pick up the generated codebase cold.

**Implementation:**
- Added `ProjectDocsOutput` type with `readme`, `architecture`, `status` fields
- Added `project_docs` format with parser (`parseProjectDocs`), context formatter, and XML schema
- Added `documenter` specialization (writer agent, project_docs format, 26th canonical specialization)
- Added `projectDocsPrompt()` — prompt builder that takes original request, refined intent, plan status, module summary, and decision summary
- Created `src/core/summarization/doc-builder.ts` with `buildDocPrompt()` (assembles session analysis into documenter prompt) and `writeProjectDocs()` (writes output files)
- Extended `case 'summarize'` in cli.ts to call doc generation after V1 summary (guarded by `executionPlan && executionResult`)
- Updated barrel export in `src/core/summarization/index.ts`

**Files Modified:**
- `src/core/agent-formats.ts` — added ProjectDocsOutput, parseProjectDocs, projectDocsToContext, project_docs format entry
- `src/constants/specializations.ts` — added documenter specialization (4th writer type)
- `src/core/prompt-registry.ts` — added ProjectDocsParams, projectDocsPrompt()
- `src/core/summarization/doc-builder.ts` — **new** — buildDocPrompt(), writeProjectDocs()
- `src/core/summarization/index.ts` — added exports for doc-builder
- `src/cli.ts` — extended summarize phase with V2 doc generation, added imports
- `src/constants/specializations.test.ts` — updated counts (26 specializations, 4 writers)
- `src/core/summarization/__tests__/doc-builder.test.ts` — **new** — 15 tests for parser, prompt builder, file writer

**Test Results:** All 650 tests passing

### V1: Session Summary Files (February 10, 2026)

Integrated the existing summarization subsystem (`src/core/summarization/` and `src/commands/summarize.ts`) into the phase pipeline as a `'summarize'` phase between `'synthesize'` and `'verify'`. Enriched summary output with module connections, planned-vs-built tables, and enhanced gap descriptions.

**Implementation:**
- Added `'summarize'` to Phase union and all phaseOrder arrays (state.ts, cli.ts)
- Added `case 'summarize'` block in cli.ts calling `runSummarize(sessionId)`
- Added `connections: { target: string; reason: string }[]` to Module interface
- Cross-module connections derived from plan prerequisites (planId→module map, deduplication)
- Module files now render a "Dependencies" section listing cross-module connections
- README.md now renders a "Planned vs Built" markdown table with ✓/✗/○/— markers when execution plan+result are available; falls back to deliverables list otherwise
- Gap descriptions enriched with bold title and plan description: `**Title** (status) — description`
- gaps.md now includes "Never Executed" section for plans with no execution records

**Files Modified:**
- `src/types/state.ts` — added 'summarize' to Phase union
- `src/core/state.ts` — added 'summarize' to both phaseOrder arrays
- `src/cli.ts` — added 'summarize' to phaseOrder, import runSummarize, case block
- `src/core/summarization/module-decomposer.ts` — added connections field, derivation logic, fallback
- `src/core/summarization/summary-writer.ts` — Dependencies section, planned-vs-built table, Never Executed section
- `src/core/summarization/session-analyzer.ts` — enriched gap descriptions with bold title and description
- `src/core/state.test.ts` — updated getNextPhase (synthesize→summarize→verify)
- `src/core/summarization/__tests__/module-decomposer.test.ts` — added cross-module connections test
- `src/core/summarization/__tests__/summary-writer.test.ts` — added planned-vs-built table test, never-executed test, updated existing tests for new Module interface
- `src/core/summarization/__tests__/session-analyzer.test.ts` — added gap description format test

**Test Results:** All 635 tests passing

### V6: Usability Gate (February 9, 2026)

Added a new `usability` phase between `execute` and `synthesize` that assesses output complexity and generates usage documentation when needed.

**Implementation:**
- New `UsabilityOutput` type (complexity: simple|complex, assessment, usageDocs, workedExamples)
- New `usability-evaluator` specialization (analyst agent, 26th canonical specialization)
- `usabilityEvaluatorPrompt()` evaluates 4 dimensions: novelty, moving parts, integration surface, conceptual overhead
- Binary complexity decision: simple (pass through as-is) or complex (generate getting-started guide + worked examples)
- Synthesis phase modified to incorporate usage docs when complexity === 'complex'
- Resume support: checks for existing usability artifact before re-running evaluation
- Error handling: defaults to simple if no execution outputs or breadboard unavailable

**Files Modified:**
- `src/core/agent-formats.ts` — added UsabilityOutput, parseUsability, usabilityToContext, format registry
- `src/constants/specializations.ts` — added usability-evaluator (15th analyst specialization)
- `src/core/prompt-registry.ts` — added UsabilityEvaluatorParams, usabilityEvaluatorPrompt, updated SynthesisParams
- `src/types/state.ts` — added 'usability' to Phase union
- `src/core/state.ts` — added 'usability' to both phaseOrder arrays
- `src/cli.ts` — added usability case block, updated synthesize to load usability artifact, updated phaseOrder
- `src/constants/specializations.test.ts` — updated counts (26 specializations, 15 analysts)
- `src/core/state.test.ts` — updated getNextPhase tests (execute→usability→synthesize)

**Test Results:** All 631 tests passing ✓

### V5: Per-Slice Execution Loop (February 9, 2026)

Replaced monolithic atomize phase with per-slice execution loop. Execute phase now iterates slices sequentially: JIT planning (AG12: per-slice-planner) → light atomize (computeWaves + specialist/deliverable assignment) → wave execution → verification. Prior slice outputs feed next slice's planner. Phase sequence simplified from `shape → atomize → execute` to `shape → execute`. Added `per-slice-planner` specialization (25 total: 14 analyst types).
