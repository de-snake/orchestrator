# C1.3 Spike: Module Decomposer vs R3

## Context

C1.3 (`decomposeIntoModules()`) fails R3: "Consumer understands the architecture (modules, data model, how they connect)." The function groups plan items by keyword heuristic and produces standalone `Module` objects with no connections or data model. We need to understand what it actually does, what data is available to it, and what changes would make it satisfy R3.

## Goal

Understand the mechanics of module decomposition well enough to describe what changes are needed — or whether R3 is better served by C2 alone.

## Questions

| # | Question |
|---|----------|
| **C1.3-Q1** | What does `Module` actually contain? What fields exist and what populates them? |
| **C1.3-Q2** | What does the keyword heuristic (`determineGroup()`) actually match on, and what groups does it produce? |
| **C1.3-Q3** | What data is available in `SessionAnalysis` that could inform connections between modules (e.g., plan prerequisites, shared files)? |
| **C1.3-Q4** | What data is available that could inform a data model section (e.g., schema artifacts, execution outputs mentioning tables/models)? |
| **C1.3-Q5** | What does the LLM enrichment path do, and when does it trigger? |
| **C1.3-Q6** | What does `modules/*.md` actually look like for a real session? |

## Answers

### C1.3-Q1: What does `Module` actually contain?

`Module` interface (`module-decomposer.ts:15-22`):

| Field | Type | Populated by |
|-------|------|-------------|
| `name` | `string` | `formatModuleName(groupName)` — capitalized group name from `determineGroup()` |
| `purpose` | `string` | `plans.map(p => p.title).join('; ')` — semicolon-joined plan titles. Overwritten by LLM `**Problem**` section if enrichment triggers. |
| `implementation` | `string` | `plans.map(p => p.description).join('\n\n')` — concatenated plan descriptions |
| `keyChoices` | `string[]` | `plans.flatMap(p => p.acceptanceCriteria).slice(0, 5)` — first 5 acceptance criteria across group plans |
| `files` | `string[]` | `extractFilePaths(outputs)` — regex extraction from execution output text (matches `src/...`, `*.ts`, etc.) |
| `relatedArtifacts` | `string[]` | Artifact names matching `exec-p{N}` where `p{N}` is a plan ID in the group |

**What's missing:** No `connections`, `dependsOn`, `dataModel`, or `relatedModules` field. Each module is a standalone island.

### C1.3-Q2: What does `determineGroup()` produce?

`determineGroup()` (`module-decomposer.ts:114-165`) matches on `title.toLowerCase()`, `description.toLowerCase()`, and `executorType`. It checks keywords in priority order:

| Priority | Group | Matches on |
|----------|-------|-----------|
| 1 | `verification` | executorType=`'stack'`, title has `'verify'` or `'research'` |
| 2 | `setup` | title has `'scaffold'`, `'setup'`, `'project structure'` |
| 3 | `database` | title has `'database'`, `'schema'`, `'db'` |
| 4 | `core` | title has `'crud'`, `'entity'`, `'relationship'` |
| 5 | `search` | title has `'search'`, `'fts'` |
| 6 | `traversal` | title has `'traversal'`, `'subgraph'`, `'graph'` |
| 7 | `testing` | executorType=`'testing'`, title has `'test'` |
| 8 | `integration` | executorType=`'integration'`, title has `'mcp'` or `'integration'` |
| 9 | `api` | title has `'tool'`, `'api'`, `'wrapper'` |
| 10 | fallback | `executorType \|\| 'general'` |

**Limitation:** The grouping is purely keyword-based on plan titles. Two plans that share files or have prerequisite dependencies won't be grouped together unless they happen to share keywords.

### C1.3-Q3: What data could inform connections?

`SessionAnalysis.executionPlan` contains `ExecutionPlanOutput.plans: PlanItem[]` where each `PlanItem` (`agent-formats.ts:74-84`) has:

| Field | Type | Connection potential |
|-------|------|-------------------|
| `prerequisites` | `string[]` | **Direct inter-plan references** (e.g., `['p1', 'p3']`). Plans reference other plan IDs they depend on. This is the primary data source for module connections. |
| `deliverable` | `string?` | Filename this plan writes to (e.g., `'data-model.md'`). Shared deliverables = shared output. |
| `wave` | `number?` | Topologically sorted from prerequisites. Plans in the same wave are independent; cross-wave means dependency. |

**The `prerequisites` field is the key.** If plan `p5` has `prerequisites: ['p2']`, and `p2` is in module "Database" while `p5` is in module "Search", then Search depends on Database. This data EXISTS in `SessionAnalysis` but `decomposeIntoModules()` never reads `plan.prerequisites` — it only reads `plan.title`, `plan.executorType`, `plan.description`, and `plan.acceptanceCriteria`.

Additionally, `files` extracted from execution outputs could show shared files across modules — two modules that both touch `src/schema.ts` have a connection. But the current code doesn't cross-reference files between modules.

### C1.3-Q4: What data could inform a data model?

Several sources exist but none are used for data model extraction:

1. **Execution outputs** (`exec-p{N}` artifacts): Contain `CoderOutput.filesChanged[]` with `{ path, description }`. Files like `schema.ts`, `models/`, `migrations/` indicate data model components. The raw text (truncated to 2000 chars) is loaded but only used for file path regex extraction, not for schema/model detection.

2. **Plan descriptions**: Plans with titles containing `'schema'`, `'database'`, `'entity'` are grouped into the `database` module — but their descriptions (which may detail tables and relationships) are concatenated as `implementation` text, not parsed for structure.

3. **Deliverables**: Plans may produce `data-model.md` or similar files. The `deliverable` field names the file but the content isn't read by the decomposer.

4. **No structured schema extraction**: There is no code that parses execution outputs for table names, column definitions, or entity relationships. Any schema information exists only as unstructured text within `implementation`.

### C1.3-Q5: What does LLM enrichment do, and when?

`enrichModulesWithLLM()` (`module-decomposer.ts:216-235`):

**Trigger:** When `modules.length <= 3` (i.e., the keyword heuristic produced 3 or fewer groups).

**What it does:** Sends a prompt to an LLM (via `runWrite()`) asking for Problem-Solution-Architecture per module. The prompt includes each module's name, purpose (plan titles), implementation (plan descriptions, truncated to 500 chars), and files.

**What it returns:** The LLM output is parsed by `parseEnrichedModules()` (`module-decomposer.ts:267-286`), which:
- Finds each module name as a `##` heading in the LLM output
- Extracts the `**Problem**:` section
- Overwrites `module.purpose` with the extracted problem text

**Limitation:** The enrichment only replaces `purpose`. It does NOT add connections, data model, or inter-module relationships. The LLM prompt doesn't ask about connections between modules. The `implementation` and other fields are untouched.

### C1.3-Q6: What does `modules/*.md` look like?

The `generateModuleContent()` function (`summary-writer.ts:323-397`) renders each module as:

```markdown
# {module.name}

## Problem
{module.purpose}

**Relevant Constraints**: (if any intent constraints match module name)

## Solution
{module.implementation}

**Key Implementation Points**:
- {acceptanceCriteria[0]}
- {acceptanceCriteria[1]}
...

## Architecture

### Design Decisions
The following acceptance criteria guided the implementation:
- {acceptanceCriteria[0]}
- ...

## Files
- `src/foo.ts`
- ...

## Related Artifacts
- `exec-p3`
- ...
```

**What's missing from the output:**
- No "How modules connect" section
- No "Data model" section
- No "Dependencies" or "Related modules" section
- The "Architecture" section is just acceptance criteria repeated — not actual architectural description
- No inter-module references anywhere in the rendered markdown

No real `summary/modules/` output currently exists in the repository (no completed session has run the summarize pipeline yet).

## Gap Analysis

### What R3 requires

R3: "Consumer understands the architecture (modules, data model, how they connect)."

Three sub-requirements:
1. **Modules** — what logical pieces exist
2. **Data model** — what the data structure/schema is
3. **How they connect** — dependencies and interactions between modules

### What C1.3 delivers

| Sub-requirement | Status | What exists |
|-----------------|--------|-------------|
| Modules | Partial | Groups plans by keyword → produces named modules with purpose/implementation. But grouping is by title keywords, not by actual code structure. |
| Data model | Missing | No extraction of schemas, tables, entities, or models. |
| How they connect | Missing | `Module` has no connections field. Prerequisites data exists but is unused. |

### Data sources that could close the gap

| Gap | Data source | Where it lives | What it provides |
|-----|-------------|-----------------|-----------------|
| Connections | `PlanItem.prerequisites: string[]` | `SessionAnalysis.executionPlan.plans` | Direct dependency graph between plans → maps to module-level dependencies |
| Connections | Shared files across modules | `Module.files` (already extracted) | Two modules touching same file = coupling |
| Data model | Plans in `database` group | `Module.implementation` for database group | Text describing schema, but unstructured |
| Data model | `CoderOutput.filesChanged[]` | Execution output artifacts | File paths like `schema.ts`, `models/` indicate data model files |
| Data model | `PlanItem.deliverable` | `SessionAnalysis.executionPlan.plans` | Files like `data-model.md` may contain schema info |

## Acceptance

Spike is complete. The gap between what C1.3 produces and what R3 requires is:

1. **Connections gap**: `PlanItem.prerequisites` provides a ready-made dependency graph between plan items. Since plans are grouped into modules, prerequisite edges crossing module boundaries = module-level connections. This data is already loaded into `SessionAnalysis` but never read by `decomposeIntoModules()`.

2. **Data model gap**: No structured schema extraction exists. Schema information is buried in unstructured execution output text and plan descriptions. Extracting it deterministically would require either (a) parsing execution outputs for schema patterns, or (b) LLM extraction from the database-group module content.

The connections gap is closable with deterministic code (read `prerequisites`, map plan→module, emit cross-module edges). The data model gap likely requires LLM extraction or is better delegated to C2.
