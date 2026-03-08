import { describe, it, expect } from 'vitest';
import {
  escapeXml,
  unescapeXml,
  serialize,
  parse,
  getText,
  findChild,
  findChildren,
  document,
} from './xml-utils.js';
import type { XmlNode } from '../types/index.js';

describe('escapeXml', () => {
  it('escapes special characters', () => {
    expect(escapeXml('<test>')).toBe('&lt;test&gt;');
    expect(escapeXml('a & b')).toBe('a &amp; b');
    expect(escapeXml('"quoted"')).toBe('&quot;quoted&quot;');
    expect(escapeXml("it's")).toBe('it&apos;s');
  });

  it('handles text without special chars', () => {
    expect(escapeXml('plain text')).toBe('plain text');
  });
});

describe('unescapeXml', () => {
  it('unescapes XML entities', () => {
    expect(unescapeXml('&lt;test&gt;')).toBe('<test>');
    expect(unescapeXml('a &amp; b')).toBe('a & b');
    expect(unescapeXml('&quot;quoted&quot;')).toBe('"quoted"');
    expect(unescapeXml('it&apos;s')).toBe("it's");
  });
});

describe('serialize', () => {
  it('serializes self-closing tags', () => {
    const node: XmlNode = { tag: 'empty' };
    expect(serialize(node)).toBe('<empty />');
  });

  it('serializes with attributes', () => {
    const node: XmlNode = {
      tag: 'item',
      attributes: { id: '1', name: 'test' },
    };
    expect(serialize(node)).toBe('<item id="1" name="test" />');
  });

  it('serializes text content', () => {
    const node: XmlNode = { tag: 'message', text: 'Hello World' };
    expect(serialize(node)).toBe('<message>Hello World</message>');
  });

  it('escapes text content', () => {
    const node: XmlNode = { tag: 'code', text: 'a < b && c > d' };
    expect(serialize(node)).toBe('<code>a &lt; b &amp;&amp; c &gt; d</code>');
  });

  it('serializes nested nodes', () => {
    const node: XmlNode = {
      tag: 'root',
      children: [
        { tag: 'child', text: 'one' },
        { tag: 'child', text: 'two' },
      ],
    };
    const result = serialize(node);
    expect(result).toContain('<root>');
    expect(result).toContain('<child>one</child>');
    expect(result).toContain('<child>two</child>');
    expect(result).toContain('</root>');
  });

  it('handles mixed children', () => {
    const node: XmlNode = {
      tag: 'parent',
      children: ['text before', { tag: 'inner' }, 'text after'],
    };
    const result = serialize(node);
    expect(result).toContain('text before');
    expect(result).toContain('<inner />');
    expect(result).toContain('text after');
  });
});

describe('parse', () => {
  it('parses self-closing tags', () => {
    const result = parse('<empty />');
    expect(result.tag).toBe('empty');
  });

  it('parses with attributes', () => {
    const result = parse('<item id="1" name="test" />');
    expect(result.tag).toBe('item');
    expect(result.attributes).toEqual({ id: '1', name: 'test' });
  });

  it('parses text content', () => {
    const result = parse('<message>Hello World</message>');
    expect(result.tag).toBe('message');
    expect(result.text).toBe('Hello World');
  });

  it('unescapes text content', () => {
    const result = parse('<code>a &lt; b &amp;&amp; c &gt; d</code>');
    expect(result.text).toBe('a < b && c > d');
  });

  it('parses nested elements', () => {
    const result = parse('<root><child>one</child><child>two</child></root>');
    expect(result.tag).toBe('root');
    expect(result.children).toHaveLength(2);
    const children = result.children as XmlNode[];
    expect(children[0].tag).toBe('child');
    expect(children[0].text).toBe('one');
    expect(children[1].tag).toBe('child');
    expect(children[1].text).toBe('two');
  });

  it('handles deeply nested structures', () => {
    const xml = '<a><b><c>deep</c></b></a>';
    const result = parse(xml);
    expect(result.tag).toBe('a');
    const b = (result.children as XmlNode[])[0];
    expect(b.tag).toBe('b');
    const c = (b.children as XmlNode[])[0];
    expect(c.tag).toBe('c');
    expect(c.text).toBe('deep');
  });

  it('throws on invalid XML', () => {
    expect(() => parse('not xml')).toThrow();
    expect(() => parse('<unclosed>')).toThrow();
  });

  it('strips XML comments before parsing', () => {
    const result = parse('<!-- comment --><root>hello</root>');
    expect(result.tag).toBe('root');
    expect(result.text).toBe('hello');
  });

  it('strips inline XML comments within content', () => {
    const result = parse('<root><child>one</child><!-- remaining items --><child>two</child></root>');
    expect(result.tag).toBe('root');
    expect(result.children).toHaveLength(2);
    const children = result.children as XmlNode[];
    expect(children[0].text).toBe('one');
    expect(children[1].text).toBe('two');
  });

  it('strips multiline XML comments', () => {
    const xml = `<root>
      <!--
        this is a
        multiline comment
      -->
      <child>value</child>
    </root>`;
    const result = parse(xml);
    expect(result.tag).toBe('root');
    const children = result.children as XmlNode[];
    expect(children[0].tag).toBe('child');
    expect(children[0].text).toBe('value');
  });

  it('handles child tag names that are prefixes of parent tag name', () => {
    const xml = `<requirements>
      <requirements_list>
        <requirement id="R0">
          <text>First requirement</text>
          <status>core-goal</status>
        </requirement>
      </requirements_list>
      <reasoning>Some reasoning</reasoning>
    </requirements>`;
    const result = parse(xml);
    expect(result.tag).toBe('requirements');
    const children = result.children as XmlNode[];
    expect(children).toHaveLength(2);
    expect(children[0].tag).toBe('requirements_list');
    expect(children[1].tag).toBe('reasoning');
  });
});

describe('round-trip', () => {
  it('preserves data through serialize/parse', () => {
    const original: XmlNode = {
      tag: 'session',
      attributes: { id: 'abc-123' },
      children: [
        { tag: 'prompt', text: 'Write a function' },
        {
          tag: 'phases',
          children: [
            { tag: 'phase', attributes: { name: 'init', status: 'completed' } },
            { tag: 'phase', attributes: { name: 'context', status: 'pending' } },
          ],
        },
      ],
    };

    const serialized = serialize(original);
    const parsed = parse(serialized);

    expect(parsed.tag).toBe(original.tag);
    expect(parsed.attributes).toEqual(original.attributes);
    expect(parsed.children).toHaveLength(2);
  });
});

describe('getText', () => {
  it('gets text from simple node', () => {
    const node: XmlNode = { tag: 'msg', text: 'hello' };
    expect(getText(node)).toBe('hello');
  });

  it('concatenates nested text', () => {
    const node: XmlNode = {
      tag: 'root',
      children: [{ tag: 'a', text: 'hello' }, ' ', { tag: 'b', text: 'world' }],
    };
    expect(getText(node)).toBe('hello world');
  });
});

describe('findChild', () => {
  it('finds child by tag', () => {
    const node: XmlNode = {
      tag: 'root',
      children: [
        { tag: 'first', text: '1' },
        { tag: 'second', text: '2' },
      ],
    };
    const found = findChild(node, 'second');
    expect(found?.text).toBe('2');
  });

  it('returns undefined for missing child', () => {
    const node: XmlNode = { tag: 'root', children: [] };
    expect(findChild(node, 'missing')).toBeUndefined();
  });
});

describe('findChildren', () => {
  it('finds all children by tag', () => {
    const node: XmlNode = {
      tag: 'list',
      children: [
        { tag: 'item', text: '1' },
        { tag: 'other', text: 'x' },
        { tag: 'item', text: '2' },
      ],
    };
    const items = findChildren(node, 'item');
    expect(items).toHaveLength(2);
    expect(items[0].text).toBe('1');
    expect(items[1].text).toBe('2');
  });
});

describe('document', () => {
  it('adds XML declaration', () => {
    const node: XmlNode = { tag: 'root' };
    const doc = document(node);
    expect(doc.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
    expect(doc).toContain('<root />');
  });
});
