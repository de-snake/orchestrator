/**
 * Research Topics Registry
 *
 * Topics define WHAT to research. They are domain-agnostic categories
 * that apply to any implementation task:
 * - stack: Technology choices
 * - features: Feature requirements
 * - architecture: System design
 * - pitfalls: Common mistakes and risks
 */

export interface ResearchTopic {
  name: string;
  description: string;
  /** Instructions injected into the researcher prompt */
  promptInstructions: string;
}

export const RESEARCH_TOPICS: Record<string, ResearchTopic> = {
  overview: {
    name: 'overview',
    description: 'Existing project structure and patterns',
    promptInstructions: `Research the EXISTING CODEBASE:
- Existing implementations that relate to this task
- Patterns and conventions used in the codebase
- Dependencies and constraints
- Related documentation and configuration`,
  },

  stack: {
    name: 'stack',
    description: 'Technology stack choices',
    promptInstructions: `Research TECHNOLOGY STACK decisions:
- Technologies, frameworks, and libraries to use (with version recommendations)
- Rationale for each choice (why this over alternatives)
- What NOT to use and why (common traps, deprecated options)
- Compatibility considerations between chosen technologies
- Build and deployment tooling implications`,
  },

  features: {
    name: 'features',
    description: 'Feature requirements and priorities',
    promptInstructions: `Research FEATURE REQUIREMENTS:
- Table stakes features (must-have for a viable product)
- Differentiators (features that set this apart)
- Anti-features (things to explicitly NOT build)
- Feature complexity estimates (simple/moderate/complex)
- Feature dependencies (what must be built before what)`,
  },

  architecture: {
    name: 'architecture',
    description: 'System design and component structure',
    promptInstructions: `Research ARCHITECTURE decisions:
- Key components and their responsibilities
- Data flow between components
- Recommended build order (what to implement first)
- System boundaries and interfaces
- Communication patterns (sync/async, protocols, formats)`,
  },

  pitfalls: {
    name: 'pitfalls',
    description: 'Common mistakes and risks',
    promptInstructions: `Research COMMON PITFALLS and risks:
- Top 3-5 mistakes people make when building this
- Warning signs that indicate you are going wrong
- Prevention strategies for each pitfall
- Security considerations and vulnerabilities to avoid
- Which implementation phases are most likely to trigger each pitfall`,
  },
};

export type TopicName = keyof typeof RESEARCH_TOPICS;

/**
 * Get all topic names
 */
export function listTopics(): TopicName[] {
  return Object.keys(RESEARCH_TOPICS) as TopicName[];
}

/**
 * Get a topic by name
 */
export function getTopic(name: string): ResearchTopic | undefined {
  return RESEARCH_TOPICS[name];
}
