#!/usr/bin/env bun
/**
 * Dev CLI - Manual command execution for debugging/testing
 *
 * Usage:
 *   bun run src/dev.ts start "prompt"
 *   bun run src/dev.ts question --session <id>
 *   bun run src/dev.ts research --session <id> --scope <internal|external>
 *   bun run src/dev.ts write --session <id> --input <artifact-name>
 *   bun run src/dev.ts list
 *   bun run src/dev.ts status --session <id>
 */

type CommandModule = {
  execute: (args: string[]) => Promise<void>;
};

const commands: Record<string, () => Promise<CommandModule>> = {
  start: () => import('./commands/start.js'),
  question: () => import('./commands/question.js'),
  research: () => import('./commands/research.js'),
  write: () => import('./commands/write.js'),
  execute: () => import('./commands/executeWave.js'),
  synthesize: () => import('./commands/synthesize.js'),
  summarize: () => import('./commands/summarize.js'),
  verify: () => import('./commands/verify.js'),
  import: () => import('./commands/import.js'),
  list: () => import('./commands/list.js'),
  status: () => import('./commands/status.js'),
};

function showHelp(): void {
  console.log(`
Dev CLI - Manual command execution

Usage:
  dev <command> [options]

Commands:
  start <prompt>                                    Create a new session
  question --session <id>                           Generate questions + collect answers
  research --session <id> --scope <scope> [--depth] Run research for a scope
  write --session <id> --input <artifact>           Run writer agent on content
  execute --session <id>                            Execute plan items from atomize phase
  synthesize --session <id>                         Synthesize execution outputs into final document
  summarize --session <id>                          Generate structured documentation from completed session
  verify --session <id>                             Goal-backward verification of requirements
  import --from <path>                              Import shaping artifacts into new session
  list                                              List all sessions
  status --session <id>                             Show session status

Scopes:
  internal, external, codealive-gearbox, context7, mcp:<server>

Examples:
  bun run src/dev.ts start "Build an API"
  bun run src/dev.ts question --session abc123
  bun run src/dev.ts research --session abc123 --scope internal --depth 1
  bun run src/dev.ts write --session abc123 --input original-prompt --format refinement
  bun run src/dev.ts list

For full orchestration, use: bun run src/cli.ts <prompt>
`);
}

async function main(): Promise<void> {
  const [cmd, ...args] = process.argv.slice(2);

  if (!cmd || cmd === '--help' || cmd === '-h') {
    showHelp();
    return;
  }

  if (!(cmd in commands)) {
    console.error(`Unknown command: ${cmd}`);
    console.error('Run "bun run src/dev.ts --help" for usage.');
    process.exit(1);
  }

  try {
    const module = await commands[cmd]();
    await module.execute(args);
  } catch (err) {
    console.error(`Error executing ${cmd}:`, err);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
