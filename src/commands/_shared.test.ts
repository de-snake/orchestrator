import { describe, it, expect, vi, beforeEach } from 'vitest';
import { parseSessionArg, requireSessionArg } from './_shared.js';

describe('parseSessionArg', () => {
  it('returns session id from args', () => {
    expect(parseSessionArg(['--session', 'abc123'])).toBe('abc123');
  });

  it('returns session id when other args present', () => {
    expect(parseSessionArg(['--topic', 'overview', '--session', 'abc', '--depth', '2'])).toBe('abc');
  });

  it('returns undefined when --session is missing', () => {
    expect(parseSessionArg(['--topic', 'overview'])).toBeUndefined();
  });

  it('returns undefined when --session has no value', () => {
    expect(parseSessionArg(['--session'])).toBeUndefined();
  });
});

describe('requireSessionArg', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('returns session id when present', () => {
    expect(requireSessionArg(['--session', 'abc'], 'test usage')).toBe('abc');
  });

  it('exits when --session is missing', () => {
    const mockExit = vi.spyOn(process, 'exit').mockImplementation(() => { throw new Error('exit'); });
    expect(() => requireSessionArg([], 'test usage')).toThrow('exit');
    expect(mockExit).toHaveBeenCalledWith(1);
    mockExit.mockRestore();
  });
});
