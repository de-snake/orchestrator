/**
 * Agent runner - spawns agents via Claude CLI
 * Handles subprocess management, XML parsing, and format recovery
 */

import { readFile, writeFile, mkdir } from 'fs/promises';
import { join } from 'path';
import { execa, type ExecaError } from 'execa';
import { createLogger, globalLogger } from './logger.js';
import { getSessionPath } from './session.js';
import { parse, escapeXml } from './xml-utils.js';
import { getSchema, getExpectedRoot } from './agent-formats.js';
import type { XmlNode } from '../types/index.js';
import {
  type AgentBounds,
  getAgentBounds,
  mergeAgentBounds,
} from '../constants/agents.js';

const AGENTS_DIR = join(import.meta.dirname, '../../agents');

// Re-export for backward compatibility
export { type AgentBounds, getAgentBounds, mergeAgentBounds };

// ──────────────────────────────────────────────────────────────────

export interface AgentConfig {
  /** Agent name (maps to agents/{name}.md) */
  name: string;
  /** Full prompt to send */
  prompt: string;
  /** Expected format name (for validation and recovery) */
  formatName?: string;
  /** Timeout in ms (default 5 minutes) */
  timeout?: number;
  /** Session ID for logging */
  sessionId?: string;
  /** Optional per-call tool/turns/permissions override (merged with tools.json defaults) */
  boundsOverride?: Partial<AgentBounds>;
  /** Resolved bundle names for logging (informational only) */
  bundleNames?: string[];
}

export interface ToolCall {
  tool: string;
  input: Record<string, unknown>;
  result?: string;
  error?: boolean;
}

export interface ToolUsage {
  /** All tool calls made during execution */
  calls: ToolCall[];
  /** Tool calls that were attempted but denied */
  deniedCalls: Array<{
    tool: string;
    input: Record<string, unknown>;
  }>;
  /** Convenience counts */
  summary: {
    total: number;
    byTool: Record<string, number>;
  };
}

export interface AgentResult {
  /** Raw output from agent */
  output: string;
  /** Parsed XML */
  xml: XmlNode;
  /** Execution time in ms */
  duration: number;
  /** Whether formatter was used to recover */
  usedFormatter?: boolean;
  /** Tool usage statistics */
  toolUsage: ToolUsage;
  /** Cost in USD */
  costUsd?: number;
  /** Number of assistant turns observed */
  turnCount?: number;
  /** Whether spinning was detected (same file read 3+ times without edit) */
  spinningDetected?: boolean;
}

/**
 * Error thrown when agent fails after all recovery attempts.
 * Carries toolUsage and costUsd so callers (e.g. research retry loop) can accumulate stats.
 */
export class AgentError extends Error {
  constructor(
    message: string,
    public readonly output: string,
    public readonly toolUsage: ToolUsage,
    public readonly costUsd: number,
    public readonly duration: number,
  ) {
    super(message);
    this.name = 'AgentError';
  }
}

/**
 * Load an agent prompt template
 */
export async function loadAgentPrompt(agentName: string): Promise<string> {
  const agentPath = join(AGENTS_DIR, `${agentName}.md`);
  return readFile(agentPath, 'utf-8');
}

/**
 * Build prompt by replacing {{placeholder}} with values
 */
export function buildPrompt(template: string, values: Record<string, string>): string {
  let result = template;
  for (const [key, value] of Object.entries(values)) {
    result = result.replace(new RegExp(`\\{\\{${key}\\}\\}`, 'g'), value);
  }
  return result;
}

interface StreamJsonMessage {
  type: 'system' | 'assistant' | 'user' | 'result';
  subtype?: string;
  message?: {
    content?: Array<{
      type: string;
      name?: string;
      input?: Record<string, unknown>;
      text?: string;
    }>;
  };
  tool_use_result?: {
    stdout?: string;
    stderr?: string;
    isImage?: boolean;
  };
  result?: string;
  duration_ms?: number;
  total_cost_usd?: number;
  permission_denials?: Array<{
    tool_name: string;
    tool_input: Record<string, unknown>;
  }>;
}

interface ClaudeRunResult {
  output: string;
  stderr: string;
  toolUsage: ToolUsage;
  costUsd: number;
  durationMs: number;
  textBlocks: string[];
  resultSubtype: string;
  /** Number of assistant turns observed */
  turnCount: number;
  /** Whether spinning was detected (same file read 3+ times without edit) */
  spinningDetected: boolean;
}

/**
 * Run Claude CLI and get output with comprehensive tool usage stats
 */
async function runClaude(prompt: string, timeout: number, bounds?: AgentBounds): Promise<ClaudeRunResult> {
  const args = [
    '--print',
    '--verbose',
    '--output-format', 'stream-json',
    '-p', prompt,
  ];

  if (bounds?.tools !== undefined && bounds.tools !== null) {
    if (bounds.tools.length === 0) {
      // Disable all tools: built-in via --tools "" and MCP via --strict-mcp-config (with no --mcp-config)
      args.push('--tools', '', '--strict-mcp-config');
    } else {
      args.push('--tools', bounds.tools.join(','));
    }
  }

  if (bounds?.model) {
    args.push('--model', bounds.model);
  }

  if (bounds?.maxTurns) {
    args.push('--max-turns', String(bounds.maxTurns));
  }

  if (bounds?.skipPermissions) {
    args.push('--dangerously-skip-permissions');
  }

  const { stdout, stderr } = await execa('claude', args, {
    timeout,
    reject: false,
    stdin: 'ignore',
  });

  // Parse stream-json (newline-delimited JSON)
  const lines = stdout.split('\n').filter(line => line.trim());
  const toolCalls: ToolCall[] = [];
  const pendingCalls = new Map<string, ToolCall>();
  const textBlocks: string[] = [];
  let finalResult = '';
  let resultSubtype = '';
  let costUsd = 0;
  let durationMs = 0;
  let deniedCalls: Array<{ tool: string; input: Record<string, unknown> }> = [];

  // Context monitoring
  let turnCount = 0;
  let spinningDetected = false;
  const readCountByFile = new Map<string, number>();
  let lastEditFile: string | null = null;

  for (const line of lines) {
    try {
      const msg: StreamJsonMessage = JSON.parse(line);

      if (msg.type === 'assistant' && msg.message?.content) {
        turnCount++;
        for (const block of msg.message.content) {
          // Capture text blocks
          if (block.type === 'text' && block.text) {
            textBlocks.push(block.text);
          }
          // Capture tool_use calls
          if (block.type === 'tool_use' && block.name) {
            const call: ToolCall = {
              tool: block.name,
              input: block.input ?? {},
            };
            // Store pending call to match with result later
            pendingCalls.set(block.name + JSON.stringify(block.input), call);
            toolCalls.push(call);

            // Spinning detection: track Read calls per file
            if (block.name === 'Read' && typeof block.input?.file_path === 'string') {
              const filePath = block.input.file_path as string;
              const count = (readCountByFile.get(filePath) ?? 0) + 1;
              readCountByFile.set(filePath, count);
              if (count >= 3) {
                spinningDetected = true;
              }
            }
            // Reset read count for a file when it's edited/written
            if ((block.name === 'Edit' || block.name === 'Write') && typeof block.input?.file_path === 'string') {
              lastEditFile = block.input.file_path as string;
              readCountByFile.delete(lastEditFile);
            }
          }
        }

        // Turn limit warnings
        if (bounds?.maxTurns) {
          const pct = turnCount / bounds.maxTurns;
          if (pct >= 0.9) {
            globalLogger('agent-runner').error(`Agent near turn limit — may be stuck (${turnCount}/${bounds.maxTurns})`);
          } else if (pct >= 0.7) {
            globalLogger('agent-runner').warn(`Agent approaching turn limit (${turnCount}/${bounds.maxTurns})`);
          }
        }
      }

      if (msg.type === 'user' && msg.tool_use_result) {
        // Match result to most recent pending call (simplified matching)
        const result = msg.tool_use_result.stdout ?? '';
        const lastCall = toolCalls[toolCalls.length - 1];
        if (lastCall && !lastCall.result) {
          lastCall.result = result.slice(0, 500); // Truncate for storage
          lastCall.error = !!msg.tool_use_result.stderr;
        }
      }

      if (msg.type === 'result') {
        finalResult = msg.result ?? '';
        resultSubtype = msg.subtype ?? '';
        costUsd = msg.total_cost_usd ?? 0;
        durationMs = msg.duration_ms ?? 0;
        deniedCalls = (msg.permission_denials ?? []).map(d => ({
          tool: d.tool_name,
          input: d.tool_input,
        }));
      }
    } catch {
      // Skip unparseable lines
    }
  }

  // Build summary counts
  const byTool: Record<string, number> = {};
  for (const call of toolCalls) {
    byTool[call.tool] = (byTool[call.tool] ?? 0) + 1;
  }

  const toolUsage: ToolUsage = {
    calls: toolCalls,
    deniedCalls,
    summary: {
      total: toolCalls.length,
      byTool,
    },
  };

  // Log spinning detection
  if (spinningDetected) {
    globalLogger('agent-runner').warn('Spinning detected: agent read the same file 3+ times without editing');
  }

  return {
    output: finalResult,
    stderr,
    toolUsage,
    costUsd,
    durationMs,
    textBlocks,
    resultSubtype,
    turnCount,
    spinningDetected,
  };
}

/**
 * Repair truncated XML by closing any unclosed tags
 */
export function repairXml(xml: string): string {
  const tagStack: string[] = [];
  const tagRegex = /<\/?(\w+)(?:\s[^>]*)?\/?>/g;
  let match;

  while ((match = tagRegex.exec(xml)) !== null) {
    const fullMatch = match[0];
    const tagName = match[1];

    if (fullMatch.endsWith('/>')) {
      // Self-closing, skip
      continue;
    } else if (fullMatch.startsWith('</')) {
      // Closing tag — pop if it matches top of stack
      if (tagStack.length > 0 && tagStack[tagStack.length - 1] === tagName) {
        tagStack.pop();
      }
    } else {
      // Opening tag
      tagStack.push(tagName);
    }
  }

  // Close unclosed tags in reverse order
  let repaired = xml;
  while (tagStack.length > 0) {
    const tag = tagStack.pop()!;
    repaired += `</${tag}>`;
  }

  return repaired;
}

/**
 * Extract XML from output (handles markdown code blocks and truncated XML)
 */
export function extractXml(output: string): string | null {
  // Try markdown code block first (complete)
  const codeBlockMatch = output.match(/```xml\s*([\s\S]*?)```/);
  if (codeBlockMatch) {
    return codeBlockMatch[1].trim();
  }

  // Determine XML source: truncated code block or bare output
  let xmlSource: string;
  const truncatedCodeBlock = output.match(/```xml\s*([\s\S]+)/);
  if (truncatedCodeBlock) {
    xmlSource = truncatedCodeBlock[1].trim();
  } else {
    xmlSource = output;
  }

  // Find the first opening tag (the root element)
  const firstTagMatch = xmlSource.match(/<(\w+)(?:\s[^>]*)?>/)
  if (!firstTagMatch) return null;

  const rootTag = firstTagMatch[1];
  const xmlStart = xmlSource.indexOf(firstTagMatch[0]);
  const xmlContent = xmlSource.slice(xmlStart);

  // Check if root tag has a matching closing tag
  const closeTag = `</${rootTag}>`;
  const closeIndex = xmlContent.lastIndexOf(closeTag);

  if (closeIndex !== -1) {
    // Complete XML — return from root open to root close
    return xmlContent.slice(0, closeIndex + closeTag.length);
  }

  // Truncated — repair by closing unclosed tags
  return repairXml(xmlContent);
}

/**
 * Try to format raw output using formatter agent
 */
async function tryFormat(
  rawOutput: string,
  formatName: string,
  timeout: number,
  logger: ReturnType<typeof createLogger>
): Promise<XmlNode | null> {
  const schema = getSchema(formatName);
  if (!schema) {
    logger.warn(`No schema found for format: ${formatName}`);
    return null;
  }

  logger.info('Attempting format recovery with formatter agent');

  try {
    const formatterTemplate = await loadAgentPrompt('formatter');
    const formatterPrompt = buildPrompt(formatterTemplate, {
      content: rawOutput,
      schema: schema,
    });

    const result = await runClaude(formatterPrompt, timeout, await getAgentBounds('formatter'));
    const xmlString = extractXml(result.output);

    if (!xmlString) {
      logger.warn('Formatter did not return valid XML');
      return null;
    }

    const xml = parse(xmlString);
    const expectedRoot = getExpectedRoot(formatName);

    if (expectedRoot && xml.tag !== expectedRoot) {
      logger.warn(`Formatter returned wrong root: expected ${expectedRoot}, got ${xml.tag}`);
      return null;
    }

    logger.info('Format recovery successful');
    return xml;
  } catch (err) {
    logger.error('Format recovery failed', { error: String(err) });
    return null;
  }
}

/**
 * Build fallback XML when agent wrote files but didn't return XML.
 * Only works for 'document' root format (writer agent).
 */
export function buildFileWriteFallbackXml(
  rawOutput: string,
  formatName: string,
  logger?: { warn: (msg: string) => void },
): XmlNode | null {
  const rootTag = getExpectedRoot(formatName);
  if (rootTag !== 'document') return null;

  logger?.warn('Constructing fallback XML from file-write output');
  const escaped = escapeXml(rawOutput);
  const fallbackXmlStr = `<document><title>Deliverable refinement</title><purpose>Files written by agent</purpose><sections><section id="summary"><heading>Summary</heading><content>${escaped}</content></section></sections><key_points><point>Deliverable files refined</point></key_points><references/></document>`;
  try {
    return parse(fallbackXmlStr);
  } catch {
    logger?.warn('Fallback XML construction failed');
    return null;
  }
}

/**
 * Spawn an agent and get its output
 */
export async function spawnAgent(config: AgentConfig): Promise<AgentResult> {
  const logger = config.sessionId
    ? createLogger({ sessionId: config.sessionId, source: 'agent-runner' })
    : globalLogger('agent-runner');

  const startTime = Date.now();

  try {
    const template = await loadAgentPrompt(config.name);
    const fullPrompt = buildPrompt(template, { prompt: config.prompt });

    const baseBounds = await getAgentBounds(config.name);
    const bounds = mergeAgentBounds(baseBounds, config.boundsOverride);
    const timeout = config.timeout ?? bounds.timeout ?? 300000; // 5 minutes default
    logger.info(`Spawning agent: ${config.name}`, {
      promptLength: fullPrompt.length,
      tools: bounds.tools ? `${bounds.tools.length} tools` : 'all',
      bundles: config.bundleNames?.join(', ') ?? 'n/a',
      model: bounds.model ?? 'default',
      maxTurns: bounds.maxTurns ?? 'unlimited',
      timeout,
    });

    const claudeResult = await runClaude(fullPrompt, timeout, bounds);
    const duration = Date.now() - startTime;

    if (claudeResult.stderr && claudeResult.stderr.length > 0) {
      logger.warn(`Agent stderr: ${claudeResult.stderr}`);
    }

    // Print agent text output to console
    for (const text of claudeResult.textBlocks) {
      for (const line of text.split('\n')) {
        console.log(`[${config.name}] ${line}`);
      }
    }

    logger.info(`Agent tool usage`, {
      total: claudeResult.toolUsage.summary.total,
      byTool: claudeResult.toolUsage.summary.byTool,
      denied: claudeResult.toolUsage.deniedCalls.length,
    });

    // Save raw output to log
    logger.info(`Agent raw output`, { output: claudeResult.output });

    if (claudeResult.output === '') {
      logger.warn('Agent returned empty output', {
        resultSubtype: claudeResult.resultSubtype,
        textBlockCount: claudeResult.textBlocks.length,
        toolCallCount: claudeResult.toolUsage.summary.total,
      });
      if (claudeResult.resultSubtype === 'error_max_turns') {
        logger.error(`Agent exhausted max turns (${bounds.maxTurns ?? 'unknown'})`, {
          deniedCalls: claudeResult.toolUsage.deniedCalls.length,
        });
      }
    }

    // ── Append written file paths to output ─────────────────────────
    // Always concat file paths from Write tool calls so downstream
    // agents can access them via Read.
    let effectiveOutput = claudeResult.output;

    const writeCalls = claudeResult.toolUsage.calls.filter(
      c => c.tool === 'Write' && typeof c.input?.file_path === 'string'
    );

    if (writeCalls.length > 0) {
      const paths = writeCalls.map(c => String(c.input.file_path));
      const uniquePaths = [...new Set(paths)];
      effectiveOutput += `\n\n[This agent wrote its output to files. Use the Read tool to access the full content at these paths.]\nWritten files:\n${uniquePaths.map(p => `- ${p}`).join('\n')}`;
      logger.info(`Agent wrote ${uniquePaths.length} file(s)`, { paths: uniquePaths });
    }

    // Try to extract and parse XML
    let xmlString = extractXml(effectiveOutput);
    let xml: XmlNode | null = null;
    let usedFormatter = false;

    // If no XML in finalResult, check earlier textBlocks (XML may precede tool use)
    if (!xmlString && claudeResult.textBlocks.length > 1) {
      const allText = claudeResult.textBlocks.join('\n');
      const fromBlocks = extractXml(allText);
      if (fromBlocks) {
        logger.info('Found XML in earlier text block (pre-tool-use output)');
        xmlString = fromBlocks;
        // Also update effectiveOutput so downstream logging/saving gets the full text
        effectiveOutput = allText + (effectiveOutput !== claudeResult.output ? effectiveOutput.slice(claudeResult.output.length) : '');
      }
    }

    // Detect if XML was repaired (truncated output)
    const hadCompleteXml = effectiveOutput.match(/<(\w+)[^>]*>[\s\S]*<\/\1>/) !== null;
    if (xmlString && !hadCompleteXml) {
      logger.info('Repaired truncated XML output');
    }

    if (xmlString) {
      try {
        xml = parse(xmlString);

        // Validate root element if format specified
        if (config.formatName) {
          const expectedRoot = getExpectedRoot(config.formatName);
          if (expectedRoot && xml.tag !== expectedRoot) {
            logger.warn(`Wrong root element: expected ${expectedRoot}, got ${xml.tag}`);
            xml = null;
          }
        }
      } catch (parseErr) {
        logger.warn('Failed to parse XML', { error: String(parseErr) });
      }
    }

    // Try formatter recovery if no valid XML and format is specified
    if (!xml && config.formatName) {
      xml = await tryFormat(effectiveOutput, config.formatName, timeout, logger);
      usedFormatter = xml !== null;
    }

    // Fallback: when agent did work (tool calls) but returned no XML, construct minimal document.
    // Covers both file-write and read-only cases (e.g. writer reads deliverables, decides no changes needed).
    if (!xml && claudeResult.toolUsage.summary.total > 0 && config.formatName) {
      xml = buildFileWriteFallbackXml(claudeResult.output, config.formatName, logger);
    }

    if (!xml) {
      logger.error(`Agent did not return valid XML: ${config.name}`);
      if (config.sessionId) {
        const debugDir = join(getSessionPath(config.sessionId), 'logs', 'agent-output');
        await mkdir(debugDir, { recursive: true });
        await writeFile(join(debugDir, `${config.name}-output-failed.txt`), effectiveOutput, 'utf-8');
      }
      throw new AgentError(
        `Agent did not return valid XML: ${config.name}`,
        effectiveOutput,
        claudeResult.toolUsage,
        claudeResult.costUsd,
        duration,
      );
    }

    logger.info(`Agent completed: ${config.name}`, { duration, usedFormatter });

    // Save raw output to debug log
    if (config.sessionId) {
      const debugDir = join(getSessionPath(config.sessionId), 'logs', 'agent-output');
      await mkdir(debugDir, { recursive: true });
      await writeFile(join(debugDir, `${config.name}-output.txt`), effectiveOutput, 'utf-8');
    }

    return {
      output: effectiveOutput,
      xml,
      duration,
      usedFormatter,
      toolUsage: claudeResult.toolUsage,
      costUsd: claudeResult.costUsd,
      turnCount: claudeResult.turnCount,
      spinningDetected: claudeResult.spinningDetected,
    };
  } catch (err) {
    // Re-throw AgentError as-is (from XML validation failure above)
    if (err instanceof AgentError) throw err;

    const duration = Date.now() - startTime;
    const execaErr = err as ExecaError;

    logger.error(`Agent failed: ${config.name}`, {
      error: execaErr.message,
      duration,
    });

    throw new AgentError(
      `Agent process failed: ${execaErr.message}`,
      String(execaErr.stdout ?? ''),
      { calls: [], deniedCalls: [], summary: { total: 0, byTool: {} } },
      0,
      duration,
    );
  }
}

/**
 * Run an agent with a specific prompt (convenience wrapper)
 */
export async function runAgent(
  agentName: string,
  prompt: string,
  options?: {
    formatName?: string;
    timeout?: number;
    sessionId?: string;
    boundsOverride?: Partial<AgentBounds>;
    bundleNames?: string[];
  },
): Promise<AgentResult> {
  return spawnAgent({
    name: agentName,
    prompt,
    ...options,
  });
}

/**
 * Merge tool usage from a source into a target (mutates target).
 * Consolidates the repeated 6-line accumulation pattern.
 */
export function mergeToolUsage(target: ToolUsage, source: ToolUsage): void {
  target.calls.push(...source.calls);
  target.deniedCalls.push(...source.deniedCalls);
  for (const [tool, count] of Object.entries(source.summary.byTool)) {
    target.summary.byTool[tool] = (target.summary.byTool[tool] ?? 0) + count;
  }
  target.summary.total += source.summary.total;
}

/**
 * Check if an agent prompt exists
 */
export async function agentExists(agentName: string): Promise<boolean> {
  try {
    await loadAgentPrompt(agentName);
    return true;
  } catch {
    return false;
  }
}
