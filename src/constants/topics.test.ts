/**
 * Tests for topics.ts - Research Topics Registry
 */

import { describe, it, expect } from 'vitest';
import {
  RESEARCH_TOPICS,
  listTopics,
  getTopic,
  type TopicName,
  type ResearchTopic,
} from './topics.js';

describe('RESEARCH_TOPICS', () => {
  it('should have 5 topics defined', () => {
    expect(Object.keys(RESEARCH_TOPICS)).toHaveLength(5);
  });

  it('should include all expected topics', () => {
    expect(RESEARCH_TOPICS).toHaveProperty('overview');
    expect(RESEARCH_TOPICS).toHaveProperty('stack');
    expect(RESEARCH_TOPICS).toHaveProperty('features');
    expect(RESEARCH_TOPICS).toHaveProperty('architecture');
    expect(RESEARCH_TOPICS).toHaveProperty('pitfalls');
  });

  it('each topic should have required properties', () => {
    for (const [name, topic] of Object.entries(RESEARCH_TOPICS)) {
      expect(topic.name).toBe(name);
      expect(typeof topic.description).toBe('string');
      expect(topic.description.length).toBeGreaterThan(0);
      expect(typeof topic.promptInstructions).toBe('string');
      expect(topic.promptInstructions.length).toBeGreaterThan(0);
    }
  });
});

describe('listTopics', () => {
  it('should return all topic names', () => {
    const topics = listTopics();
    expect(topics).toHaveLength(5);
    expect(topics).toContain('overview');
    expect(topics).toContain('stack');
    expect(topics).toContain('features');
    expect(topics).toContain('architecture');
    expect(topics).toContain('pitfalls');
  });
});

describe('getTopic', () => {
  it('should return topic for valid name', () => {
    const topic = getTopic('stack');
    expect(topic).toBeDefined();
    expect(topic?.name).toBe('stack');
    expect(topic?.description).toBe('Technology stack choices');
  });

  it('should return undefined for invalid name', () => {
    const topic = getTopic('invalid-topic');
    expect(topic).toBeUndefined();
  });

  it('should return topics with non-empty promptInstructions', () => {
    for (const name of listTopics()) {
      const topic = getTopic(name);
      expect(topic?.promptInstructions).toContain('Research');
    }
  });
});

describe('topic promptInstructions', () => {
  it('stack topic should mention technologies and frameworks', () => {
    const topic = getTopic('stack');
    expect(topic?.promptInstructions).toContain('Technologies');
    expect(topic?.promptInstructions).toContain('frameworks');
  });

  it('features topic should mention table stakes and differentiators', () => {
    const topic = getTopic('features');
    expect(topic?.promptInstructions).toContain('Table stakes');
    expect(topic?.promptInstructions).toContain('Differentiators');
  });

  it('architecture topic should mention components and data flow', () => {
    const topic = getTopic('architecture');
    expect(topic?.promptInstructions).toContain('components');
    expect(topic?.promptInstructions).toContain('Data flow');
  });

  it('pitfalls topic should mention mistakes and risks', () => {
    const topic = getTopic('pitfalls');
    expect(topic?.promptInstructions).toContain('mistakes');
    expect(topic?.promptInstructions).toContain('Prevention');
  });
});
