# Orchestrator Clean Rebuild

A multi-agent task orchestration system with CLI-driven architecture, XML-based I/O, and comprehensive testing.

## Design Principles

1. **CLI-driven orchestration**: `cli.ts` is a thin router that dispatches to command modules
2. **XML for all I/O**: Consistent structured format for agent communication
3. **Stateless agent prompts**: Primitives (analyst, researcher, writer) are pure prompts
4. **Two checkpoints per phase**: `{phase}_started` and `{phase}_ended` for crash recovery
5. **Analyst-as-tester pattern**: Analyst agent validates other agent outputs

## Quick Start

```bash
# Install dependencies
bun install

# Create a new session
bun run src/cli.ts start "Your task description"

# Answer clarifying questions
bun run src/cli.ts question --session <session_id>

# Gather context and create briefing
bun run src/cli.ts context --session <session_id>

# Check session status
bun run src/cli.ts status --session <session_id>

# List all sessions
bun run src/cli.ts list
```

## Directory Structure

```
orchestrator-clean/
├── src/
│   ├── cli.ts                # Main entry point, command router
│   ├── index.ts              # Library exports
│   ├── types/                # TypeScript type definitions
│   │   ├── xml.ts            # XML type definitions
│   │   └── state.ts          # Session/checkpoint types
│   ├── core/                 # Core infrastructure
│   │   ├── xml-utils.ts      # XML serialization
│   │   ├── session.ts        # Session directory management
│   │   ├── state.ts          # State management
│   │   ├── checkpoint.ts     # Crash recovery snapshots
│   │   ├── artifact.ts       # Output persistence
│   │   ├── logger.ts         # XML logging system
│   │   └── agent-runner.ts   # Spawn agents via Claude CLI
│   └── commands/             # Command implementations
│       ├── start.ts          # /start - create session
│       ├── question.ts       # /question - clarify intent
│       └── context.ts        # /context - gather context
├── agents/                   # Agent prompt templates
│   ├── analyst.md            # Quality evaluation
│   ├── researcher.md         # Information gathering
│   └── writer.md             # Content synthesis
├── sessions/                 # Runtime data (gitignored)
└── test-fixtures/            # Test samples
```

## Commands

### `start <prompt>`
Creates a new session with the given prompt.

### `question --session <id>`
Generates clarifying questions using the analyst agent, prompts for user answers, then refines the original prompt.

### `context --session <id>`
Runs internal and external research, evaluates quality, and synthesizes a briefing document.

### `status --session <id>`
Shows session status including phases, checkpoints, and artifacts.

### `list`
Lists all sessions.

## Testing

```bash
# Run all tests
bun test

# Run with coverage
bun test:coverage

# Watch mode
bun test:watch
```

## Agent Architecture

### Analyst
Evaluates artifacts against criteria and provides structured feedback with scores.

### Researcher
Gathers information from specified scope (internal codebase or external resources).

### Writer
Synthesizes information from multiple sources into coherent documents.

## Session Lifecycle

1. **init**: Session created, original prompt stored
2. **question**: Clarifying questions generated and answered, prompt refined
3. **context**: Research conducted, briefing document created
4. **plan**: (Future) Implementation plan created
5. **execute**: (Future) Plan executed
6. **review**: (Future) Results reviewed
7. **complete**: Session finished
