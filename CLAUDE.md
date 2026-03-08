# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
# Install dependencies
bun install

# Run full orchestrator (new session)
bun run src/cli.ts "Your task description"

# Resume a session
bun run src/cli.ts --session <id>

# Manual phase testing
bun run src/dev.ts question --session <id>
bun run src/dev.ts research --session <id> --scope internal

# Tests
bun run test                    # Full suite (631+ tests)
bunx --bun vitest run src/core/xml-utils.test.ts   # Single file
bunx --bun vitest run -t "test name pattern"        # Single test by name
bun run test:coverage           # With 80% threshold enforcement
bun run test:watch              # Watch mode
```

**Important**: Always use `bunx --bun vitest` (not plain `vitest`) because `bun:sqlite` is unavailable in Node.

## Architecture

### Two-Layer Design

**Primitives** (4 agent types in `agents/`): analyst, researcher, coder, writer — stateless prompt templates with `{{prompt}}` injection.

**Pipeline** (`src/cli.ts`): Phases execute sequentially, each chaining commands from `src/commands/`:
```
init → question → context → deepQuestion → deepContext → shape → execute → usability → synthesize → verify → complete
```

### Phase Pipeline Summary

- **question/deepQuestion**: analyst generates questions → readline → writer refines prompt/intent
- **context/deepContext**: researcher × N parallel → writer synthesizes briefing
- **shape**: 11-step analyst pipeline (requirements → shapes → fit-check → selection → spike → detail → breadboard → slices → big-picture)
- **execute**: Per-slice loop: JIT planner → light atomize (computeWaves + specialist + deliverable assignment) → executeWave (parallel within wave, sequential across waves, quality gates + retries)
- **usability**: analyst evaluates complexity → optional usage docs
- **synthesize**: writer merges execution outputs into final deliverables

### Data Flow Pattern

All inter-agent communication follows one pattern:
```
agent → XML → parseOutput<T>() → typed object → saveStructuredArtifact()
                                       ↓
                               parsedToContext() → clean text → next agent
```

Resume uses the same path: `loadStructuredArtifact<T>()` → `parsedToContext()` → identical text.

### Tool/Bundle System

Tools are **never** assigned directly. The domain extractor (`src/core/domain-extractor.ts`) selects bundles based on task intent:

| Bundle | Tools | Notes |
|--------|-------|-------|
| `files-read` | Read, Grep, Glob, LS | Always included |
| `files-write` | Edit, Write, Bash | Excluded for researcher family |
| `web-read` | WebSearch, WebFetch | Always included |
| `context7-read` | mcp\_\_context7\_\_* | Dynamic, domain-triggered |
| `codealive-read` | mcp\_\_codealive\_gearbox\_\_* | Dynamic, domain-triggered |

`resolveTools()` in `domain-extractor.ts` is the single entry point. `AgentContext.family` prevents writers from getting write tools.

### Specialization System

28 specializations across 4 families in `src/constants/specializations.ts`. Resolution pipeline: exact match → alias table → Levenshtein ≤ 2 → loud default to `scope`.

Plan items start with `executorType: "pending"` from the planner, then get assigned by the specialist-assigner post-atomize step.

### Key Source Files

| File | Role |
|------|------|
| `src/cli.ts` | Main orchestrator — all phase logic lives here |
| `src/core/agent-runner.ts` | Spawns Claude CLI subprocesses, XML recovery, tool tracking |
| `src/core/agent-formats.ts` | 20 output format definitions with parsers and context formatters |
| `src/core/prompt-registry.ts` | All prompt template functions (type-safe) |
| `src/core/domain-extractor.ts` | Two-phase tool resolution (LLM domain extraction → code bundle selection) |
| `src/core/artifact.ts` | Artifact persistence with JSON envelope format |
| `src/core/plan-validation.ts` | 6 deterministic structural pre-checks |
| `src/core/specialized-agent.ts` | Combines specialization + tool resolution + agent invocation |
| `src/constants/tool-registry.ts` | Bundle definitions, aliases, and tool metadata |
| `src/constants/specializations.ts` | Specialization registry and 4-step resolution |
| `src/commands/executeWave.ts` | Wave execution with parallel plans, quality gates, retries |
| `src/commands/verify.ts` | Goal-backward verification of requirements against implementation |
| `src/commands/import.ts` | Import interactive shaping artifacts into orchestrator sessions |

## Key Patterns

- **Bundles-only tools**: `SpecializationConfig` has no `tools` field. All tools come from bundles.
- **`boundsOverride` flow**: resolveTools → executePlanItem → runAgent → spawnAgent → runClaude
- **`mergeAgentBounds()`** merges base (from `AGENT_CONFIGS`) + specialization override; specialization wins when defined.
- **Immutable transforms**: `mergeSpecialistAssignments()`, `mergeDeliverableAssignments()` return new objects.
- **Artifact envelope**: `{ format, data, toolUsage?, costUsd? }` — format label enables type-safe deserialization.
- **Quality gates**: Wave-type-aware evaluation (research\_wave/coding\_wave/mixed\_wave criteria sets with different pass thresholds).

## Gotchas

- **bun:sqlite FTS5**: Standalone FTS5 tables fail on delete. Must use `content=tablename, content_rowid=rowid` for external content tables.
- **vi.mock ESM under Bun**: Factory-function mocks don't reliably intercept ESM imports. Use dependency injection (optional fn parameter) instead.
- **bun:sqlite strict mode numbered params**: `?1` used twice in SQL expects 1 value in `.all()`, not 2.
- **Linter auto-imports**: May add unused imports (e.g. `determineWaveType`). Check diffs after edits.
- **Flaky test**: `session.test.ts > lists sessions` has a directory race condition — pre-existing, not our bug.
- **`resolveSpecialization()` logging**: Uses globalLogger → noisy console output in validation scripts.
