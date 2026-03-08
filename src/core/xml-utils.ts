/**
 * XML serialization utilities
 * Foundation for all I/O in the orchestrator
 */

import type { XmlNode } from '../types/index.js';

/**
 * Escape special XML characters
 */
export function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Unescape XML entities
 */
export function unescapeXml(text: string): string {
  return text
    .replace(/&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&gt;/g, '>')
    .replace(/&lt;/g, '<')
    .replace(/&amp;/g, '&');
}

/**
 * Serialize an XmlNode to XML string
 */
export function serialize(node: XmlNode, indent = 0): string {
  const padding = '  '.repeat(indent);
  const attrs = node.attributes
    ? Object.entries(node.attributes)
        .map(([k, v]) => ` ${k}="${escapeXml(v)}"`)
        .join('')
    : '';

  // Self-closing tag for empty nodes
  if (!node.children?.length && !node.text) {
    return `${padding}<${node.tag}${attrs} />`;
  }

  // Text-only node
  if (node.text && !node.children?.length) {
    const escapedText = escapeXml(node.text);
    // Multi-line text gets its own lines
    if (node.text.includes('\n')) {
      return `${padding}<${node.tag}${attrs}>\n${escapedText}\n${padding}</${node.tag}>`;
    }
    return `${padding}<${node.tag}${attrs}>${escapedText}</${node.tag}>`;
  }

  // Node with children
  const childContent = node.children
    ?.map((child) => {
      if (typeof child === 'string') {
        return `${padding}  ${escapeXml(child)}`;
      }
      return serialize(child, indent + 1);
    })
    .join('\n');

  return `${padding}<${node.tag}${attrs}>\n${childContent}\n${padding}</${node.tag}>`;
}

/**
 * Parse XML string to XmlNode
 * Simple recursive descent parser
 */
export function parse(xml: string): XmlNode {
  // Strip XML comments before parsing
  const trimmed = xml.replace(/<!--[\s\S]*?-->/g, '').trim();

  // Try self-closing first (before regular opening tag)
  const selfClose = trimmed.match(/^<(\w+)([^>]*)\s*\/>/);
  if (selfClose) {
    return {
      tag: selfClose[1],
      attributes: parseAttributes(selfClose[2]),
    };
  }

  // Find opening tag
  const openMatch = trimmed.match(/^<(\w+)([^>]*)>/);
  if (!openMatch) {
    throw new Error(`Invalid XML: cannot find opening tag in "${trimmed.slice(0, 50)}..."`);
  }

  const tag = openMatch[1];
  const attrString = openMatch[2];
  const attributes = parseAttributes(attrString);

  // Find closing tag
  const closeTag = `</${tag}>`;
  const closeIndex = findMatchingClose(trimmed, tag);
  if (closeIndex === -1) {
    throw new Error(`Invalid XML: no closing tag for <${tag}>`);
  }

  const innerContent = trimmed.slice(openMatch[0].length, closeIndex).trim();

  // CDATA section as sole content
  if (innerContent.startsWith('<![CDATA[') && innerContent.endsWith(']]>')) {
    const cdataText = innerContent.slice(9, -3);
    return { tag, attributes, text: cdataText };
  }

  // Check if inner content has child elements
  if (innerContent.startsWith('<')) {
    const children = parseChildren(innerContent);
    return { tag, attributes, children };
  }

  // Text content
  if (innerContent) {
    return { tag, attributes, text: unescapeXml(innerContent) };
  }

  return { tag, attributes };
}

/**
 * Parse attribute string into Record
 */
function parseAttributes(attrString: string): Record<string, string> | undefined {
  const attrs: Record<string, string> = {};
  const regex = /(\w+)="([^"]*)"/g;
  let match;
  while ((match = regex.exec(attrString)) !== null) {
    attrs[match[1]] = unescapeXml(match[2]);
  }
  return Object.keys(attrs).length > 0 ? attrs : undefined;
}

/**
 * Find the matching closing tag index, handling nesting
 */
function findMatchingClose(xml: string, tag: string): number {
  let depth = 0;
  let i = 0;

  while (i < xml.length) {
    // Self-closing tag (word boundary prevents matching longer tag names)
    const selfClose = xml.slice(i).match(new RegExp(`^<${tag}\\b[^>]*/>`));
    if (selfClose) {
      i += selfClose[0].length;
      continue;
    }

    // Opening tag (word boundary prevents e.g. <requirements_list> matching <requirements>)
    const open = xml.slice(i).match(new RegExp(`^<${tag}\\b[^>]*>`));
    if (open) {
      depth++;
      i += open[0].length;
      continue;
    }

    // Closing tag
    const close = xml.slice(i).match(new RegExp(`^</${tag}>`));
    if (close) {
      depth--;
      if (depth === 0) {
        return i;
      }
      i += close[0].length;
      continue;
    }

    i++;
  }

  return -1;
}

/**
 * Parse child elements from inner content
 */
function parseChildren(content: string): (XmlNode | string)[] {
  const children: (XmlNode | string)[] = [];
  let remaining = content.trim();

  while (remaining.length > 0) {
    // Skip whitespace
    const wsMatch = remaining.match(/^(\s+)/);
    if (wsMatch) {
      remaining = remaining.slice(wsMatch[0].length);
      continue;
    }

    // Check for closing tag (means we're done with children at this level)
    if (remaining.startsWith('</')) {
      break;
    }

    // CDATA section
    if (remaining.startsWith('<![CDATA[')) {
      const cdataEnd = remaining.indexOf(']]>');
      if (cdataEnd === -1) {
        throw new Error('Unclosed CDATA section');
      }
      children.push(remaining.slice(9, cdataEnd));
      remaining = remaining.slice(cdataEnd + 3);
      continue;
    }

    // Text before next tag
    if (!remaining.startsWith('<')) {
      const nextTagIndex = remaining.indexOf('<');
      if (nextTagIndex === -1) {
        children.push(unescapeXml(remaining.trim()));
        break;
      }
      const text = remaining.slice(0, nextTagIndex).trim();
      if (text) {
        children.push(unescapeXml(text));
      }
      remaining = remaining.slice(nextTagIndex);
      continue;
    }

    // Self-closing tag (check before regular element)
    // Match tags ending in />
    const selfClose = remaining.match(/^<(\w+)([^>]*)\/>/)
    if (selfClose) {
      children.push({
        tag: selfClose[1],
        attributes: parseAttributes(selfClose[2]),
      });
      remaining = remaining.slice(selfClose[0].length);
      continue;
    }

    // Regular element (non-self-closing)
    // Match opening tags that DON'T end in />
    const openMatch = remaining.match(/^<(\w+)([^>]*)>/);
    if (openMatch) {
      const childTag = openMatch[1];
      const closeIndex = findMatchingClose(remaining, childTag);
      if (closeIndex === -1) {
        throw new Error(`Invalid XML: no closing tag for <${childTag}>`);
      }
      const fullElement = remaining.slice(0, closeIndex + `</${childTag}>`.length);
      children.push(parse(fullElement));
      remaining = remaining.slice(fullElement.length);
      continue;
    }

    // Something unexpected
    throw new Error(`Invalid XML at: "${remaining.slice(0, 50)}..."`);
  }

  return children;
}

/**
 * Extract text content from an XmlNode
 */
export function getText(node: XmlNode): string {
  if (node.text) return node.text;
  if (!node.children) return '';

  return node.children
    .map((child) => {
      if (typeof child === 'string') return child;
      return getText(child);
    })
    .join('');
}

/**
 * Find a child node by tag name
 */
export function findChild(node: XmlNode, tag: string): XmlNode | undefined {
  if (!node.children) return undefined;

  for (const child of node.children) {
    if (typeof child !== 'string' && child.tag === tag) {
      return child;
    }
  }
  return undefined;
}

/**
 * Find all child nodes by tag name
 */
export function findChildren(node: XmlNode, tag: string): XmlNode[] {
  if (!node.children) return [];

  return node.children.filter(
    (child): child is XmlNode => typeof child !== 'string' && child.tag === tag
  );
}

/**
 * Create a simple XML document wrapper
 */
export function document(rootNode: XmlNode): string {
  return `<?xml version="1.0" encoding="UTF-8"?>\n${serialize(rootNode)}`;
}
