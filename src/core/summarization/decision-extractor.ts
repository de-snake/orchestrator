/**
 * Decision extractor - identifies key decisions from session artifacts
 */

import {
  loadArtifactAsContext,
  artifactExists,
  listArtifacts,
} from '../artifact.js';
import { runWrite, type WriteResult } from '../../commands/write.js';
import type { SessionAnalysis } from './session-analyzer.js';

export type WriteFn = (content: string, sessionId: string, formatName: string) => Promise<WriteResult>;

export interface Decision {
  title: string;
  context: string;
  choice: string;
  reasoning: string;
  alternatives?: string[];
  tradeoffs?: string;
}

/**
 * Extract key decisions from session artifacts using LLM analysis
 */
export async function extractDecisions(
  sessionId: string,
  analysis: SessionAnalysis,
  writeFn: WriteFn = runWrite,
): Promise<Decision[]> {
  // Collect relevant artifacts for decision extraction
  const decisionSources: string[] = [];

  // Load research artifacts (often contain architectural decisions)
  const artifactNames = await listArtifacts(sessionId);
  const researchArtifacts = artifactNames.filter(
    name => name.includes('research') || name.includes('briefing')
  );

  for (const name of researchArtifacts.slice(0, 5)) { // Limit to prevent context overflow
    try {
      const content = await loadArtifactAsContext(sessionId, name);
      decisionSources.push(`<artifact name="${name}">\n${content.slice(0, 3000)}\n</artifact>`);
    } catch {
      // Skip inaccessible artifacts
    }
  }

  // Include execution plan for plan-level decisions
  if (analysis.executionPlan) {
    decisionSources.push(`<execution_plan>\n${JSON.stringify(analysis.executionPlan, null, 2)}\n</execution_plan>`);
  }

  // Include intent for context
  if (analysis.intent) {
    decisionSources.push(`<intent>\n${JSON.stringify(analysis.intent, null, 2)}\n</intent>`);
  }

  // Build prompt for decision extraction
  const prompt = buildDecisionExtractionPrompt(decisionSources, analysis);

  try {
    const result = await writeFn(prompt, sessionId, 'writer');
    return parseDecisionsFromOutput(result.text);
  } catch (err) {
    console.error('Failed to extract decisions via LLM:', err);
    // Fallback: extract decisions heuristically from plan
    return extractDecisionsHeuristically(analysis);
  }
}

/**
 * Build prompt for LLM-based decision extraction
 */
function buildDecisionExtractionPrompt(sources: string[], analysis: SessionAnalysis): string {
  return `Analyze the following session artifacts and identify 3-7 key decisions that were made.

For each decision, extract:
- **Title**: A short name for the decision (e.g., "Use SQLite for storage")
- **Context**: Why this decision was needed
- **Choice**: What was decided
- **Reasoning**: Why this choice was made
- **Alternatives**: Other options that were considered (if mentioned)
- **Trade-offs**: What was sacrificed by this choice (if mentioned)

Focus on architectural, technical, and design decisions that would be valuable for someone understanding this work later.

## Original Goal
${analysis.request.refined}

## Source Artifacts
${sources.join('\n\n')}

## Output Format
Format your response as a document with sections for each decision:

## Decision 1: [Title]
**Context**: [Why needed]
**Choice**: [What was chosen]
**Reasoning**: [Why]
**Alternatives**: [Other options considered]
**Trade-offs**: [What was sacrificed]

## Decision 2: ...
(continue for each decision)

Provide a document with key decisions identified from the artifacts above.`;
}

/**
 * Parse decisions from LLM output
 * Handles:
 * 1. Structured format with **Context**:, **Choice**:, etc. markers
 * 2. Plain text format where the content describes the decision
 */
function parseDecisionsFromOutput(output: string): Decision[] {
  const decisions: Decision[] = [];

  // Split by "## Decision" or "##" for section headers
  const sectionRegex = /##\s*([^\n]+)\n+([\s\S]*?)(?=\n##\s|$)/g;
  const matches = output.matchAll(sectionRegex);

  for (const match of matches) {
    const heading = match[1].trim();
    const content = match[2].trim();

    // Skip non-decision sections (Key Points, etc.)
    const isDecisionSection = heading.toLowerCase().includes('decision') ||
        heading.match(/^(Use|Choose|Select|Implement|Single|Open|Hard|FTS|Modular)/i) !== null;

    if (!isDecisionSection) {
      continue;
    }

    // Extract title - remove "Decision N:" prefix if present
    let title = heading.replace(/^Decision\s*\d*:?\s*/i, '').trim();
    if (!title) continue;

    // Try structured extraction first (with ** markers)
    let context = extractField(content, 'Context');
    let choice = extractField(content, 'Choice');
    let reasoning = extractField(content, 'Reasoning') || extractField(content, 'Why');

    // If structured extraction fails, treat the whole content as a combined description
    if (!context && !choice && !reasoning && content.length > 0) {
      // Split content into paragraphs
      const paragraphs = content.split(/\n\n+/).filter(p => p.trim());

      if (paragraphs.length >= 1) {
        // First paragraph usually describes context/what/why combined
        // Use the full content as "choice" (what was decided) for plain text
        choice = content.replace(/\n---\s*$/, '').trim();
      }
    }

    const decision: Decision = {
      title,
      context: context || '',
      choice: choice || '',
      reasoning: reasoning || '',
    };

    const alternatives = extractField(content, 'Alternatives');
    if (alternatives && alternatives !== 'None' && alternatives !== 'N/A') {
      decision.alternatives = alternatives.split(/[,;]/).map(s => s.trim()).filter(Boolean);
    }

    const tradeoffs = extractField(content, 'Trade-offs') || extractField(content, 'Tradeoffs');
    if (tradeoffs && tradeoffs !== 'None' && tradeoffs !== 'N/A') {
      decision.tradeoffs = tradeoffs;
    }

    // Accept decision if we have a title and at least some content
    if (decision.title && (decision.context || decision.choice || decision.reasoning)) {
      decisions.push(decision);
    }
  }

  return decisions;
}

/**
 * Extract a field value from a decision block
 * Handles multiline content between **Field**: and the next **Field** or section end
 */
function extractField(block: string, fieldName: string): string | undefined {
  // Match **FieldName**: followed by content until next **Something** or end
  const regex = new RegExp(`\\*\\*${fieldName}\\*\\*:?\\s*([\\s\\S]*?)(?=\\n\\*\\*[A-Z]|$)`, 'i');
  const match = block.match(regex);
  if (!match) return undefined;

  // Clean up the extracted value - remove trailing dashes, whitespace
  let value = match[1].trim();
  // Remove standalone "---" separators at the end
  value = value.replace(/\n---\s*$/, '').trim();
  return value || undefined;
}

/**
 * Fallback: extract decisions heuristically from execution plan
 */
function extractDecisionsHeuristically(analysis: SessionAnalysis): Decision[] {
  const decisions: Decision[] = [];

  // Extract from intent constraints and preferences
  if (analysis.intent) {
    // Each constraint is a decision
    for (const constraint of analysis.intent.constraints.slice(0, 3)) {
      decisions.push({
        title: `Constraint: ${constraint.slice(0, 50)}...`,
        context: 'Project requirement',
        choice: constraint,
        reasoning: 'Specified as a constraint in the intent',
      });
    }

    // Each preference is a decision
    for (const preference of analysis.intent.preferences.slice(0, 2)) {
      decisions.push({
        title: `Preference: ${preference.slice(0, 50)}...`,
        context: 'Design preference',
        choice: preference,
        reasoning: 'Specified as a preference in the intent',
      });
    }
  }

  // Extract from execution plan
  if (analysis.executionPlan) {
    // The overall approach is a decision
    if (analysis.executionPlan.summary) {
      decisions.unshift({
        title: 'Overall Approach',
        context: 'How to accomplish the goal',
        choice: analysis.executionPlan.summary,
        reasoning: 'Determined during planning phase',
      });
    }
  }

  return decisions;
}
