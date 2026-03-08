import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createLogger, serializeLogEntry, globalLogger } from './logger.js';
import type { LogEntry } from '../types/index.js';
import { parse, findChild, getText } from './xml-utils.js';

describe('serializeLogEntry', () => {
  it('serializes a basic log entry', () => {
    const entry: LogEntry = {
      timestamp: '2024-01-01T12:00:00.000Z',
      level: 'info',
      source: 'test',
      message: 'Test message',
    };

    const xml = serializeLogEntry(entry);
    const node = parse(xml);

    expect(node.tag).toBe('log');
    expect(getText(findChild(node, 'timestamp')!)).toBe('2024-01-01T12:00:00.000Z');
    expect(getText(findChild(node, 'level')!)).toBe('info');
    expect(getText(findChild(node, 'source')!)).toBe('test');
    expect(getText(findChild(node, 'message')!)).toBe('Test message');
  });

  it('includes data when present', () => {
    const entry: LogEntry = {
      timestamp: '2024-01-01T12:00:00.000Z',
      level: 'debug',
      source: 'test',
      message: 'With data',
      data: { key: 'value', count: 42 },
    };

    const xml = serializeLogEntry(entry);
    const node = parse(xml);
    const dataNode = findChild(node, 'data');

    expect(dataNode).toBeDefined();
    const dataText = getText(dataNode!);
    expect(dataText).toContain('"key": "value"');
    expect(dataText).toContain('"count": 42');
  });
});

describe('createLogger', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('logs info level by default', async () => {
    const logger = createLogger({ source: 'test' });

    await logger.info('Test info');
    expect(console.log).toHaveBeenCalled();
  });

  it('respects minLevel', async () => {
    const logger = createLogger({ source: 'test', minLevel: 'warn' });

    await logger.info('Should not appear');
    await logger.warn('Should appear');

    expect(console.log).not.toHaveBeenCalled();
    expect(console.warn).toHaveBeenCalled();
  });

  it('uses error console for error level', async () => {
    const logger = createLogger({ source: 'test' });

    await logger.error('Test error');
    expect(console.error).toHaveBeenCalled();
  });

  it('creates child loggers', async () => {
    const logger = createLogger({ source: 'parent' });
    const child = logger.child('child');

    await child.info('Child message');

    expect(console.log).toHaveBeenCalledWith(
      expect.stringContaining('[parent:child]'),
      expect.anything()
    );
  });
});

describe('globalLogger', () => {
  it('creates a logger without session context', () => {
    const logger = globalLogger('global-test');

    expect(typeof logger.info).toBe('function');
    expect(typeof logger.warn).toBe('function');
    expect(typeof logger.error).toBe('function');
    expect(typeof logger.debug).toBe('function');
    expect(typeof logger.child).toBe('function');
  });
});
