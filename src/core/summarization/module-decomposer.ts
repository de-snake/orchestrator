/**
 * Module decomposer - breaks work into logical modules/components
 */

import {
  loadArtifactAsContext,
  artifactExists,
  listArtifacts,
} from '../artifact.js';
import { runWrite, type WriteResult } from '../../commands/write.js';
import type { SessionAnalysis } from './session-analyzer.js';

type WriteFn = (content: string, sessionId: string, formatName: string) => Promise<WriteResult>;

export interface Module {
  name: string;
  purpose: string;
  implementation: string;
  keyChoices: string[];
  files: string[];
  relatedArtifacts: string[];
  connections: { target: string; reason: string }[];
}

/**
 * Decompose session work into logical modules using execution plan and outputs
 */
export async function decomposeIntoModules(
  sessionId: string,
  analysis: SessionAnalysis,
  writeFn: WriteFn = runWrite,
): Promise<Module[]> {
  // If no execution plan, create a single module
  if (!analysis.executionPlan || analysis.executionPlan.plans.length === 0) {
    return createSingleModuleFallback(analysis);
  }

  // Group plans by logical area
  const modules: Module[] = [];
  const planGroups = groupPlansByArea(analysis);

  // Load execution outputs for each group
  const artifactNames = await listArtifacts(sessionId);

  for (const [groupName, planIds] of Object.entries(planGroups)) {
    const relatedArtifacts = artifactNames.filter(name => {
      const match = name.match(/exec-p(\d+)/);
      return match && planIds.includes(`p${match[1]}`);
    });

    // Collect outputs for this module
    const outputs: string[] = [];
    for (const artifactName of relatedArtifacts) {
      try {
        const content = await loadArtifactAsContext(sessionId, artifactName);
        outputs.push(`<output artifact="${artifactName}">\n${content.slice(0, 2000)}\n</output>`);
      } catch {
        // Skip inaccessible artifacts
      }
    }

    // Get plan details
    const plans = analysis.executionPlan!.plans.filter(p => planIds.includes(p.id));
    const purpose = plans.map(p => p.title).join('; ');
    const implementation = plans.map(p => p.description).join('\n\n');

    // Extract files mentioned in outputs (heuristic)
    const files = extractFilePaths(outputs.join('\n'));

    // Key choices from acceptance criteria
    const keyChoices = plans.flatMap(p => p.acceptanceCriteria).slice(0, 5);

    modules.push({
      name: formatModuleName(groupName),
      purpose,
      implementation,
      keyChoices,
      files,
      relatedArtifacts,
      connections: [],
    });
  }

  // Derive cross-module connections from prerequisites
  // Build planId → module name map
  const planToModule = new Map<string, string>();
  for (const [groupName, planIds] of Object.entries(planGroups)) {
    for (const pid of planIds) {
      planToModule.set(pid, formatModuleName(groupName));
    }
  }

  // Check each plan's prerequisites for cross-module references
  for (const plan of analysis.executionPlan!.plans) {
    const sourceModule = planToModule.get(plan.id);
    if (!sourceModule) continue;

    for (const prereq of plan.prerequisites) {
      const targetModule = planToModule.get(prereq);
      if (!targetModule || targetModule === sourceModule) continue;

      const mod = modules.find(m => m.name === sourceModule);
      if (!mod) continue;

      // Deduplicate: skip if we already have a connection to this target
      if (mod.connections.some(c => c.target === targetModule)) continue;

      const prereqPlan = analysis.executionPlan!.plans.find(p => p.id === prereq);
      const reason = prereqPlan
        ? `Depends on "${prereqPlan.title}"`
        : `Depends on ${prereq}`;

      mod.connections.push({ target: targetModule, reason });
    }
  }

  // If we have few modules, try to enrich with LLM
  if (modules.length <= 3) {
    return await enrichModulesWithLLM(sessionId, modules, analysis, writeFn);
  }

  return modules;
}

/**
 * Group execution plan items by logical area
 */
function groupPlansByArea(analysis: SessionAnalysis): Record<string, string[]> {
  const groups: Record<string, string[]> = {};

  if (!analysis.executionPlan) return groups;

  for (const plan of analysis.executionPlan.plans) {
    // Determine group based on executor type and title
    let group = determineGroup(plan.title, plan.executorType, plan.description);

    if (!groups[group]) {
      groups[group] = [];
    }
    groups[group].push(plan.id);
  }

  return groups;
}

/**
 * Determine which group a plan item belongs to
 */
function determineGroup(title: string, executorType: string, description: string): string {
  const lowerTitle = title.toLowerCase();
  const lowerDesc = description.toLowerCase();

  // Research/verification tasks
  if (executorType === 'stack' || lowerTitle.includes('verify') || lowerTitle.includes('research')) {
    return 'verification';
  }

  // Setup/scaffolding
  if (lowerTitle.includes('scaffold') || lowerTitle.includes('setup') || lowerTitle.includes('project structure')) {
    return 'setup';
  }

  // Database/schema
  if (lowerTitle.includes('database') || lowerTitle.includes('schema') || lowerTitle.includes('db')) {
    return 'database';
  }

  // Core/CRUD functionality
  if (lowerTitle.includes('crud') || lowerTitle.includes('entity') || lowerTitle.includes('relationship')) {
    return 'core';
  }

  // Search functionality
  if (lowerTitle.includes('search') || lowerTitle.includes('fts')) {
    return 'search';
  }

  // Traversal/graph
  if (lowerTitle.includes('traversal') || lowerTitle.includes('subgraph') || lowerTitle.includes('graph')) {
    return 'traversal';
  }

  // Testing
  if (executorType === 'testing' || lowerTitle.includes('test')) {
    return 'testing';
  }

  // Integration/MCP
  if (executorType === 'integration' || lowerTitle.includes('mcp') || lowerTitle.includes('integration')) {
    return 'integration';
  }

  // API/tools
  if (lowerTitle.includes('tool') || lowerTitle.includes('api') || lowerTitle.includes('wrapper')) {
    return 'api';
  }

  // Default to executor type
  return executorType || 'general';
}

/**
 * Format group name to module name
 */
function formatModuleName(groupName: string): string {
  // Capitalize first letter
  return groupName.charAt(0).toUpperCase() + groupName.slice(1);
}

/**
 * Extract file paths mentioned in output text
 */
function extractFilePaths(text: string): string[] {
  const paths: string[] = [];

  // Match common file path patterns
  const patterns = [
    /(?:src|lib|test)\/[\w\-\/]+\.\w+/g,
    /[\w\-]+\.(ts|js|py|go|rs|json|yaml|yml|md)/g,
    /~\/[\w\-\/\.]+/g,
  ];

  for (const pattern of patterns) {
    const matches = text.match(pattern);
    if (matches) {
      paths.push(...matches);
    }
  }

  // Dedupe and return
  return [...new Set(paths)];
}

/**
 * Create a single module fallback when no execution plan exists
 */
function createSingleModuleFallback(analysis: SessionAnalysis): Module[] {
  return [{
    name: 'Main',
    purpose: analysis.request.refined,
    implementation: 'See artifacts for implementation details.',
    keyChoices: analysis.request.successCriteria.slice(0, 5),
    files: [],
    relatedArtifacts: analysis.work.artifacts.map(a => a.name),
    connections: [],
  }];
}

/**
 * Enrich modules with LLM analysis for better descriptions
 */
async function enrichModulesWithLLM(
  sessionId: string,
  modules: Module[],
  analysis: SessionAnalysis,
  writeFn: WriteFn = runWrite,
): Promise<Module[]> {
  // Only enrich if we have meaningful content
  if (modules.length === 0) return modules;

  try {
    const prompt = buildModuleEnrichmentPrompt(modules, analysis);
    const result = await writeFn(prompt, sessionId, 'writer');

    // Parse enriched modules from output
    return parseEnrichedModules(result.text, modules);
  } catch {
    // Return original modules on failure
    return modules;
  }
}

/**
 * Build prompt for module enrichment
 */
function buildModuleEnrichmentPrompt(modules: Module[], analysis: SessionAnalysis): string {
  const moduleList = modules.map(m => `
## ${m.name}
- Purpose: ${m.purpose}
- Implementation: ${m.implementation.slice(0, 500)}
- Files: ${m.files.join(', ') || 'N/A'}
`).join('\n');

  return `Analyze these implementation modules and provide a clear Problem-Solution-Architecture summary for each.

## Original Goal
${analysis.request.refined}

## Modules Identified
${moduleList}

For each module, provide:
1. **Problem**: What specific problem/need this module addresses
2. **Solution**: How the problem was solved (approach, patterns, technologies)
3. **Architecture**: Key design decisions and trade-offs

Format your response with clear sections for each module. Be concise but informative.`;
}

/**
 * Parse enriched module descriptions from LLM output
 */
function parseEnrichedModules(output: string, originalModules: Module[]): Module[] {
  // For now, return original modules with enriched purpose from LLM output
  // A more sophisticated parser could extract Problem/Solution/Architecture
  const enriched = [...originalModules];

  // Try to find each module in the output and extract description
  for (const module of enriched) {
    const regex = new RegExp(`##\\s*${module.name}[\\s\\S]*?(?=##|$)`, 'i');
    const match = output.match(regex);
    if (match) {
      // Extract problem description if found
      const problemMatch = match[0].match(/\*\*Problem\*\*:?\s*(.+?)(?=\*\*|##|$)/is);
      if (problemMatch) {
        module.purpose = problemMatch[1].trim();
      }
    }
  }

  return enriched;
}
