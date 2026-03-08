/**
 * XML type definitions for orchestrator I/O
 */

export interface XmlNode {
  tag: string;
  attributes?: Record<string, string>;
  children?: (XmlNode | string)[];
  text?: string;
}

export interface XmlSerializable {
  toXml(): XmlNode;
}

export interface XmlDeserializable<T> {
  fromXml(node: XmlNode): T;
}

// Agent input/output types
export interface AgentInput {
  prompt: string;
  context?: Record<string, unknown>;
  scope?: 'internal' | 'external';
}

export interface AgentOutput {
  content: string;
  metadata?: Record<string, string>;
}

// Standard response wrapper
export interface XmlResponse {
  status: 'success' | 'error';
  data?: XmlNode;
  error?: string;
}
