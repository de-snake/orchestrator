/**
 * Shared command helpers
 */

/**
 * Parse --session value from args. Returns undefined if not found.
 */
export function parseSessionArg(args: string[]): string | undefined {
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--session' && args[i + 1]) {
      return args[i + 1];
    }
  }
  return undefined;
}

/**
 * Require --session from args. Exits with error if missing.
 */
export function requireSessionArg(args: string[], usage: string): string {
  const sessionId = parseSessionArg(args);
  if (!sessionId) {
    console.error('Error: --session <session_id> required');
    console.error(`Usage: ${usage}`);
    process.exit(1);
  }
  return sessionId;
}
