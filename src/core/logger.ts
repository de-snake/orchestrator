/**
 * XML-based logging system
 * Logs are written in XML format to session log directories
 */

import { appendFile, mkdir } from 'fs/promises';
import { join } from 'path';
import { serialize } from './xml-utils.js';
import type { XmlNode } from '../types/index.js';
import type { LogEntry } from '../types/index.js';
import { getSessionPath } from './session.js';

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

interface LoggerOptions {
  sessionId?: string;
  source: string;
  minLevel?: LogLevel;
}

const LEVEL_ORDER: Record<LogLevel, number> = {
  debug: 0,
  info: 1,
  warn: 2,
  error: 3,
};

/**
 * Create a logger instance for a component
 */
export function createLogger(options: LoggerOptions) {
  const { sessionId, source, minLevel = 'info' } = options;

  async function log(level: LogLevel, message: string, data?: Record<string, unknown>) {
    if (LEVEL_ORDER[level] < LEVEL_ORDER[minLevel]) {
      return;
    }

    const entry: LogEntry = {
      timestamp: new Date().toISOString(),
      level,
      source,
      message,
      data,
    };

    // Always output to console
    const consoleMethod = level === 'error' ? 'error' : level === 'warn' ? 'warn' : 'log';
    const prefix = `[${entry.timestamp}] [${level.toUpperCase()}] [${source}]`;
    console[consoleMethod](`${prefix} ${message}`, data ? data : '');

    // Write to session log if sessionId provided
    if (sessionId) {
      await writeToSessionLog(sessionId, entry);
    }
  }

  return {
    debug: (message: string, data?: Record<string, unknown>) => log('debug', message, data),
    info: (message: string, data?: Record<string, unknown>) => log('info', message, data),
    warn: (message: string, data?: Record<string, unknown>) => log('warn', message, data),
    error: (message: string, data?: Record<string, unknown>) => log('error', message, data),
    child: (childSource: string) =>
      createLogger({ sessionId, source: `${source}:${childSource}`, minLevel }),
  };
}

/**
 * Serialize log entry to XML
 * Uses CDATA for JSON data to avoid entity escaping
 */
export function serializeLogEntry(entry: LogEntry): string {
  const children: XmlNode[] = [
    { tag: 'timestamp', text: entry.timestamp },
    { tag: 'level', text: entry.level },
    { tag: 'source', text: entry.source },
    { tag: 'message', text: entry.message },
  ];

  const inner = children.map(c => serialize(c, 1)).join('\n');

  if (!entry.data) {
    return `<log>\n${inner}\n</log>`;
  }

  const json = JSON.stringify(entry.data, null, 2);
  return `<log>\n${inner}\n  <data><![CDATA[${json}]]></data>\n</log>`;
}

/**
 * Write log entry to session log file
 */
async function writeToSessionLog(sessionId: string, entry: LogEntry): Promise<void> {
  const logsDir = join(getSessionPath(sessionId), 'logs');
  const date = entry.timestamp.split('T')[0];
  const logFile = join(logsDir, `${date}.xml`);

  try {
    await mkdir(logsDir, { recursive: true });
    const xml = serializeLogEntry(entry);
    await appendFile(logFile, xml + '\n', 'utf-8');
  } catch (err) {
    // Don't fail on log write errors, just warn
    console.warn(`Failed to write log: ${err}`);
  }
}

/**
 * Create a global logger (no session context)
 */
export function globalLogger(source: string, minLevel?: LogLevel) {
  return createLogger({ source, minLevel });
}
