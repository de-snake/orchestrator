/**
 * Agent XML format registry
 * Single source of truth for expected output formats and parsers
 */

import { findChild, findChildren, getText } from './xml-utils.js';
import type { XmlNode } from '../types/index.js';

// --- Output type definitions ---

export interface ClarificationOutput {
  questions: Array<{
    id: string;
    question: string;
    purpose: string;
    defaultAnswer?: string;
  }>;
}

export interface ResearchOutput {
  query: string;
  scope: string;
  findings: Array<{
    title: string;
    source: string;
    content: string;
    relevance: string;
  }>;
  patterns?: string[];
  gaps?: string[];
  summary: string;
}

export interface DocumentOutput {
  title: string;
  purpose: string;
  sections: Array<{ id: string; heading: string; content: string }>;
  keyPoints: string[];
  references: string[];
}

export interface RefinementOutput {
  refinedPrompt: string;
}

export interface PlanFeedback {
  planId: string;
  score: number;
  strengths: string[];
  weaknesses: string[];
  recommendations: string[];
  assessment: string;
}

export interface AnalysisOutput {
  overallScore: number;
  verdict: string;
  criteria: Array<{ name: string; score: number; assessment: string }>;
  planFeedback: PlanFeedback[];
  strengths: string[];
  weaknesses: string[];
  recommendations: string[];
  summary: string;
}

export interface IntentOutput {
  goal: string;
  constraints: string[];
  preferences: string[];
  scope: { included: string[]; excluded: string[] };
  successCriteria: string[];
}

export interface PlanItem {
  id: string;
  title: string;
  description: string;
  executorType: string;
  prerequisites: string[];
  complexity: 'low' | 'medium' | 'high';
  acceptanceCriteria: string[];
  wave?: number;
  deliverable?: string; // filename this plan item writes to (e.g. "data-model.md")
}

export interface Deliverable {
  filename: string;      // "data-model.md"
  description: string;   // what this file should contain
}

export interface DeliverableAssignment {
  deliverables: Deliverable[];
  assignments: Array<{ planId: string; filename: string }>;
  reasoning: string;
}

export interface SpecialistAssignment {
  assignments: Array<{ planId: string; specialization: string }>;
  reasoning: string;
}

export interface ExecutionPlanOutput {
  summary: string;
  plans: PlanItem[];
  deliverables?: Deliverable[];
}

export interface CoderOutput {
  task: string;
  filesChanged: Array<{ path: string; description: string }>;
  summary: string;
  testResults?: string;
}

export interface DomainAnalysisOutput {
  domains: Array<{ name: string; confidence: 'high' | 'medium' | 'low'; reason: string }>;
  reasoning: string;
}

export interface RequirementItem {
  id: string;          // "R0", "R1", etc.
  text: string;        // Full requirement text
  status: string;      // "core-goal" | "must-have" | "nice-to-have" | "undecided" | "out"
}

export interface RequirementsOutput {
  requirements: RequirementItem[];
  reasoning: string;
}

export interface ShapePart {
  id: string;          // "A1", "A2", etc.
  mechanism: string;   // What this part builds or changes
  flag: string;        // "" (understood) or "unknown" (flagged)
}

export interface Shape {
  id: string;          // "A", "B", "C"
  title: string;       // Short descriptive title
  parts: ShapePart[];
}

export interface ShapesOutput {
  decisionAxes: string[];
  shapes: Shape[];
  reasoning: string;
}

export interface FitCheckCell {
  requirementId: string;  // "R0", "R1", etc.
  requirementStatus: string; // "core-goal" | "must-have" | "nice-to-have" | "undecided" | "out"
  shapeId: string;        // "A", "B", "C"
  fits: boolean;
  evidence: string;       // Exact quote from shape part, or explanation for ❌
  partId: string;         // "A1", "A2" — which part delivers it (empty if ❌)
}

export interface FitCheckMatrixOutput {
  cells: FitCheckCell[];
  summary: string;
}

export interface SelectedShapeOutput {
  shapeId: string;        // "A", "B", "C" — the winning shape
  coverage: number;       // How many requirements it passes
  total: number;          // Total requirements checked
  flags: string[];        // Parts with unknown mechanisms (empty = all resolved)
  reasoning: string;      // Why this shape was selected
}

export interface DetailedPart {
  id: string;          // "A1", "A2", etc. (from selected shape)
  mechanism: string;   // Concrete mechanism description
  confidence: string;  // "confirmed" | "proposed"
}

export interface SharedResource {
  resource: string;    // file path, system name, or DB table
  parts: string[];     // part IDs that touch it ["A1", "A3"]
  sequence: string;    // required ordering description
}

export interface InheritedContext {
  partId: string;      // which part this context belongs to
  codeRefs: string[];  // file:line references
  citations: string[]; // research citations
  criteria: string[];  // specific acceptance criteria
}

export interface ValidationGate {
  partId: string;      // which part needs validation
  condition: string;   // what must be confirmed before execution
}

export interface DetailedShapeOutput {
  shapeId: string;
  parts: DetailedPart[];
  sharedResources: SharedResource[];
  inheritedContext: InheritedContext[];
  validationGates: ValidationGate[];
  reasoning: string;
}

export interface BreadboardPlace {
  id: string;          // "P1", "P2", etc.
  name: string;        // "Shape Phase", "Backend API"
  description: string;
}

export interface BreadboardAffordance {
  id: string;          // "N1", "U1", etc.
  placeId: string;     // which place it belongs to
  name: string;        // "validateJWT(token)"
  type: string;        // "interface" | "implementation"
  control: string;     // "call" | "observe" | "write" | "render" | "config"
  wiresOut: string[];  // ["N2", "P3"]
  returnsTo: string[]; // ["N1", "U5"]
}

export interface BreadboardOutput {
  places: BreadboardPlace[];
  affordances: BreadboardAffordance[];
  reasoning: string;
}

export interface Slice {
  id: string;            // "V1", "V2", etc.
  title: string;         // "Requirements + Shape Generation"
  mechanism: string;     // Which parts this slice demonstrates
  affordanceIds: string[]; // ["N1", "N2", "U1"] — from breadboard
  verification: string;  // Concrete command/test to prove slice works
}

export interface SlicesOutput {
  slices: Slice[];
  reasoning: string;
}

export interface BigPictureOutput {
  frame: string;           // Problem + outcome summary
  requirements: string;    // Key requirements with statuses
  selectedShape: string;   // Winning shape + parts summary
  fitSummary: string;      // Fit check results summary
  breadboardSummary: string; // Key places + wiring patterns
  slicesSummary: string;   // Ordered slices with verification
  reasoning: string;
}

export interface UsabilityOutput {
  complexity: 'simple' | 'complex';
  assessment: string;           // Why simple or complex
  usageDocs?: string;           // Getting-started guide + usage walkthrough (only if complex)
  workedExamples?: string;      // Worked examples (only if complex)
}

export interface ProjectDocsOutput {
  readme: string;
  architecture: string;
  status: string;
}

export interface PlanExecutionRecord {
  planId: string;
  title: string;
  executorType: string;
  status: 'completed' | 'failed' | 'skipped';
  artifactName: string;
  retries: number;
  evaluations: Array<{ score: number; verdict: string; feedback: string }>;
  costUsd: number;
  durationMs: number;
}

export interface WaveResult {
  wave: number;
  status: 'completed' | 'partial' | 'failed';
  planResults: PlanExecutionRecord[];
}

export interface ExecutionResult {
  summary: string;
  overallStatus: 'success' | 'partial' | 'failed';
  waves: WaveResult[];
  totalCostUsd: number;
  totalDurationMs: number;
}

export interface VerificationItem {
  requirementId: string;    // "R0", "R1"
  requirementText: string;
  status: string;           // "core-goal" | "must-have" | etc.
  verdict: 'pass' | 'fail';
  evidence: string;         // What proves this R is met (file path, behavior, etc.)
  gap?: string;             // If fail: what's missing
}

export interface VerificationOutput {
  items: VerificationItem[];
  overallVerdict: 'pass' | 'partial' | 'fail';
  summary: string;
  unaddressedGaps: string[];
}

// --- Parsers ---

function parseClarification(node: XmlNode): ClarificationOutput {
  const questionsNode = findChild(node, 'questions');
  if (!questionsNode) return { questions: [] };

  const questions = findChildren(questionsNode, 'question').map((q, i) => ({
    id: q.attributes?.id ?? `q${i + 1}`,
    question: getText(findChild(q, 'text') ?? q),
    purpose: getText(findChild(q, 'purpose')!) ?? '',
    defaultAnswer: q.attributes?.default,
  }));

  return { questions };
}

function parseResearch(node: XmlNode): ResearchOutput {
  const query = getText(findChild(node, 'query')!) || '';
  const scope = getText(findChild(node, 'scope')!) || '';
  const summary = getText(findChild(node, 'summary')!) || '';

  const findingsNode = findChild(node, 'findings');
  const findings = findingsNode
    ? findChildren(findingsNode, 'finding').map((f) => ({
        title: getText(findChild(f, 'title')!) || '',
        source: getText(findChild(f, 'source')!) || '',
        content: getText(findChild(f, 'content')!) || '',
        relevance: f.attributes?.relevance || 'medium',
      }))
    : [];

  const patternsNode = findChild(node, 'patterns');
  const patterns = patternsNode
    ? findChildren(patternsNode, 'pattern').map(p => getText(p))
    : undefined;

  const gapsNode = findChild(node, 'gaps');
  const gaps = gapsNode
    ? findChildren(gapsNode, 'gap').map(g => getText(g))
    : undefined;

  return { query, scope, findings, patterns, gaps, summary };
}

function parseDocument(node: XmlNode): DocumentOutput {
  const title = getText(findChild(node, 'title')!) || '';
  const purpose = getText(findChild(node, 'purpose')!) || '';

  const sectionsNode = findChild(node, 'sections');
  const sections = sectionsNode
    ? findChildren(sectionsNode, 'section').map((s) => ({
        id: s.attributes?.id || '',
        heading: getText(findChild(s, 'heading')!) || '',
        content: getText(findChild(s, 'content')!) || '',
      }))
    : [];

  const keyPointsNode = findChild(node, 'key_points');
  const keyPoints = keyPointsNode
    ? findChildren(keyPointsNode, 'point').map((p) => getText(p))
    : [];

  const referencesNode = findChild(node, 'references');
  const references = referencesNode
    ? findChildren(referencesNode, 'reference').map((r) => getText(r))
    : [];

  return { title, purpose, sections, keyPoints, references };
}

function parseRefinement(node: XmlNode): RefinementOutput {
  const promptNode = findChild(node, 'refined_prompt');
  return { refinedPrompt: promptNode ? getText(promptNode) : '' };
}

function parseAnalysis(node: XmlNode): AnalysisOutput {
  const overallScore = parseInt(getText(findChild(node, 'overall_score')!) || '0', 10);
  const verdict = getText(findChild(node, 'verdict')!) || '';
  const summary = getText(findChild(node, 'summary')!) || '';

  const criteriaNode = findChild(node, 'criteria');
  const criteria = criteriaNode
    ? findChildren(criteriaNode, 'criterion').map((c) => ({
        name: c.attributes?.name || '',
        score: parseInt(getText(findChild(c, 'score')!) || '0', 10),
        assessment: getText(findChild(c, 'assessment')!) || '',
      }))
    : [];

  const strengths = findChild(node, 'strengths')
    ? findChildren(findChild(node, 'strengths')!, 'item').map((i) => getText(i))
    : [];

  const weaknesses = findChild(node, 'weaknesses')
    ? findChildren(findChild(node, 'weaknesses')!, 'item').map((i) => getText(i))
    : [];

  const recommendations = findChild(node, 'recommendations')
    ? findChildren(findChild(node, 'recommendations')!, 'item').map((i) => getText(i))
    : [];

  const planFeedbackNode = findChild(node, 'plan_feedback');
  const planFeedback: PlanFeedback[] = planFeedbackNode
    ? findChildren(planFeedbackNode, 'plan').map((p) => ({
        planId: p.attributes?.id || '',
        score: parseInt(getText(findChild(p, 'score')!) || '0', 10),
        strengths: findChild(p, 'strengths')
          ? findChildren(findChild(p, 'strengths')!, 'item').map(i => getText(i))
          : [],
        weaknesses: findChild(p, 'weaknesses')
          ? findChildren(findChild(p, 'weaknesses')!, 'item').map(i => getText(i))
          : [],
        recommendations: findChild(p, 'recommendations')
          ? findChildren(findChild(p, 'recommendations')!, 'item').map(i => getText(i))
          : [],
        assessment: getText(findChild(p, 'assessment')!) || '',
      }))
    : [];

  return { overallScore, verdict, criteria, planFeedback, strengths, weaknesses, recommendations, summary };
}

function parseIntent(node: XmlNode): IntentOutput {
  const goal = getText(findChild(node, 'goal')!) || '';

  const constraintsNode = findChild(node, 'constraints');
  const constraints = constraintsNode
    ? findChildren(constraintsNode, 'item').map((i) => getText(i))
    : [];

  const preferencesNode = findChild(node, 'preferences');
  const preferences = preferencesNode
    ? findChildren(preferencesNode, 'item').map((i) => getText(i))
    : [];

  const scopeNode = findChild(node, 'scope');
  const includedNode = scopeNode ? findChild(scopeNode, 'included') : null;
  const excludedNode = scopeNode ? findChild(scopeNode, 'excluded') : null;
  const scope = {
    included: includedNode ? findChildren(includedNode, 'item').map((i) => getText(i)) : [],
    excluded: excludedNode ? findChildren(excludedNode, 'item').map((i) => getText(i)) : [],
  };

  const criteriaNode = findChild(node, 'success_criteria');
  const successCriteria = criteriaNode
    ? findChildren(criteriaNode, 'item').map((i) => getText(i))
    : [];

  return { goal, constraints, preferences, scope, successCriteria };
}

function parseExecutionPlan(node: XmlNode): ExecutionPlanOutput {
  const summary = getText(findChild(node, 'summary')!) || '';

  const plansNode = findChild(node, 'plans');
  const plans: PlanItem[] = plansNode
    ? findChildren(plansNode, 'plan').map((p) => {
        const prereqsNode = findChild(p, 'prerequisites');
        const acNode = findChild(p, 'acceptance_criteria');
        const deliverableNode = findChild(p, 'deliverable');
        const deliverable = deliverableNode ? getText(deliverableNode) : undefined;
        const item: PlanItem = {
          id: p.attributes?.id || '',
          title: getText(findChild(p, 'title')!) || '',
          description: getText(findChild(p, 'description')!) || '',
          executorType: getText(findChild(p, 'executor_type')!) || '',
          prerequisites: prereqsNode
            ? findChildren(prereqsNode, 'item').map((i) => getText(i))
            : [],
          complexity: (getText(findChild(p, 'complexity')!) || 'medium') as 'low' | 'medium' | 'high',
          acceptanceCriteria: acNode
            ? findChildren(acNode, 'item').map((i) => getText(i))
            : [],
        };
        if (deliverable) item.deliverable = deliverable;
        return item;
      })
    : [];

  // Parse optional top-level deliverables list
  const deliverablesNode = findChild(node, 'deliverables');
  const deliverables: Deliverable[] | undefined = deliverablesNode
    ? findChildren(deliverablesNode, 'deliverable').map((d) => ({
        filename: getText(findChild(d, 'filename')!) || '',
        description: getText(findChild(d, 'description')!) || '',
      }))
    : undefined;

  const result: ExecutionPlanOutput = { summary, plans };
  if (deliverables && deliverables.length > 0) result.deliverables = deliverables;
  return result;
}

function parseCoder(node: XmlNode): CoderOutput {
  const task = getText(findChild(node, 'task')!) || '';
  const summary = getText(findChild(node, 'summary')!) || '';
  const testResults = getText(findChild(node, 'test_results')!) || undefined;

  const filesNode = findChild(node, 'files_changed');
  const filesChanged = filesNode
    ? findChildren(filesNode, 'file').map((f) => ({
        path: f.attributes?.path || '',
        description: getText(f),
      }))
    : [];

  return { task, filesChanged, summary, testResults };
}

function parseDeliverableAssignment(node: XmlNode): DeliverableAssignment {
  const deliverablesNode = findChild(node, 'deliverables');
  const deliverables: Deliverable[] = deliverablesNode
    ? findChildren(deliverablesNode, 'deliverable').map((d) => ({
        filename: getText(findChild(d, 'filename')!) || '',
        description: getText(findChild(d, 'description')!) || '',
      }))
    : [];

  const assignmentsNode = findChild(node, 'assignments');
  const assignments = assignmentsNode
    ? findChildren(assignmentsNode, 'assign').map((a) => ({
        planId: a.attributes?.plan_id || '',
        filename: getText(a) || '',
      }))
    : [];

  const reasoning = getText(findChild(node, 'reasoning')!) || '';

  return { deliverables, assignments, reasoning };
}

function parseSpecialistAssignment(node: XmlNode): SpecialistAssignment {
  const assignmentsNode = findChild(node, 'assignments');
  const assignments = assignmentsNode
    ? findChildren(assignmentsNode, 'assign').map((a) => ({
        planId: a.attributes?.plan_id || '',
        specialization: getText(a) || '',
      }))
    : [];
  const reasoning = getText(findChild(node, 'reasoning')!) || '';
  return { assignments, reasoning };
}

function parseDomainAnalysis(node: XmlNode): DomainAnalysisOutput {
  const domainsNode = findChild(node, 'domains');
  const domains = domainsNode
    ? findChildren(domainsNode, 'domain').map((d) => ({
        name: d.attributes?.name || '',
        confidence: (d.attributes?.confidence as 'high' | 'medium' | 'low') || 'medium',
        reason: getText(d) || '',
      }))
    : [];

  const reasoning = getText(findChild(node, 'reasoning')!) || '';

  return { domains, reasoning };
}

function parseRequirements(node: XmlNode): RequirementsOutput {
  const listNode = findChild(node, 'requirements_list');
  const requirements: RequirementItem[] = listNode
    ? findChildren(listNode, 'requirement').map((r) => ({
        id: r.attributes?.id || '',
        text: getText(findChild(r, 'text')!) || '',
        status: getText(findChild(r, 'status')!) || 'undecided',
      }))
    : [];
  const reasoning = getText(findChild(node, 'reasoning')!) || '';
  return { requirements, reasoning };
}

function parseShapes(node: XmlNode): ShapesOutput {
  const axesNode = findChild(node, 'decision_axes');
  const decisionAxes = axesNode
    ? findChildren(axesNode, 'axis').map(a => getText(a))
    : [];

  const shapesNode = findChild(node, 'shapes_list');
  const shapes: Shape[] = shapesNode
    ? findChildren(shapesNode, 'shape').map((s) => {
        const partsNode = findChild(s, 'parts');
        const parts: ShapePart[] = partsNode
          ? findChildren(partsNode, 'part').map((p) => ({
              id: p.attributes?.id || '',
              mechanism: getText(findChild(p, 'mechanism')!) || '',
              flag: getText(findChild(p, 'flag')!) || '',
            }))
          : [];
        return {
          id: s.attributes?.id || '',
          title: s.attributes?.title || '',
          parts,
        };
      })
    : [];

  const reasoning = getText(findChild(node, 'reasoning')!) || '';
  return { decisionAxes, shapes, reasoning };
}

function parseFitCheckMatrix(node: XmlNode): FitCheckMatrixOutput {
  const cellsNode = findChild(node, 'checks');
  const cells: FitCheckCell[] = cellsNode
    ? findChildren(cellsNode, 'check').map((c) => ({
        requirementId: c.attributes?.requirement || '',
        requirementStatus: getText(findChild(c, 'requirement_status')!) || 'undecided',
        shapeId: c.attributes?.shape || '',
        fits: getText(findChild(c, 'fits')!) === 'true',
        evidence: getText(findChild(c, 'evidence')!) || '',
        partId: getText(findChild(c, 'part_id')!) || '',
      }))
    : [];
  const summary = getText(findChild(node, 'summary')!) || '';
  return { cells, summary };
}

function parseSelectedShape(node: XmlNode): SelectedShapeOutput {
  const shapeId = getText(findChild(node, 'shape_id')!) || '';
  const coverage = parseInt(getText(findChild(node, 'coverage')!) || '0', 10);
  const total = parseInt(getText(findChild(node, 'total')!) || '0', 10);
  const reasoning = getText(findChild(node, 'reasoning')!) || '';

  const flagsNode = findChild(node, 'flags');
  const flags = flagsNode
    ? findChildren(flagsNode, 'flag').map(f => getText(f))
    : [];

  return { shapeId, coverage, total, flags, reasoning };
}

function parseDetailedShape(node: XmlNode): DetailedShapeOutput {
  const shapeId = getText(findChild(node, 'shape_id')!) || '';
  const reasoning = getText(findChild(node, 'reasoning')!) || '';

  const partsNode = findChild(node, 'parts');
  const parts: DetailedPart[] = partsNode
    ? findChildren(partsNode, 'part').map((p) => ({
        id: p.attributes?.id || '',
        mechanism: getText(findChild(p, 'mechanism')!) || '',
        confidence: getText(findChild(p, 'confidence')!) || 'proposed',
      }))
    : [];

  const resourcesNode = findChild(node, 'shared_resources');
  const sharedResources: SharedResource[] = resourcesNode
    ? findChildren(resourcesNode, 'resource').map((r) => {
        const partsListNode = findChild(r, 'parts');
        return {
          resource: getText(findChild(r, 'name')!) || '',
          parts: partsListNode
            ? findChildren(partsListNode, 'part_id').map(p => getText(p))
            : [],
          sequence: getText(findChild(r, 'sequence')!) || '',
        };
      })
    : [];

  const contextNode = findChild(node, 'inherited_context');
  const inheritedContext: InheritedContext[] = contextNode
    ? findChildren(contextNode, 'context').map((c) => ({
        partId: c.attributes?.part_id || '',
        codeRefs: findChild(c, 'code_refs')
          ? findChildren(findChild(c, 'code_refs')!, 'ref').map(r => getText(r))
          : [],
        citations: findChild(c, 'citations')
          ? findChildren(findChild(c, 'citations')!, 'citation').map(ci => getText(ci))
          : [],
        criteria: findChild(c, 'criteria')
          ? findChildren(findChild(c, 'criteria')!, 'criterion').map(cr => getText(cr))
          : [],
      }))
    : [];

  const gatesNode = findChild(node, 'validation_gates');
  const validationGates: ValidationGate[] = gatesNode
    ? findChildren(gatesNode, 'gate').map((g) => ({
        partId: g.attributes?.part_id || '',
        condition: getText(g) || '',
      }))
    : [];

  return { shapeId, parts, sharedResources, inheritedContext, validationGates, reasoning };
}

function parseBreadboard(node: XmlNode): BreadboardOutput {
  const reasoning = getText(findChild(node, 'reasoning')!) || '';

  const placesNode = findChild(node, 'places');
  const places: BreadboardPlace[] = placesNode
    ? findChildren(placesNode, 'place').map((p) => ({
        id: p.attributes?.id || '',
        name: getText(findChild(p, 'name')!) || '',
        description: getText(findChild(p, 'description')!) || '',
      }))
    : [];

  const affordancesNode = findChild(node, 'affordances');
  const affordances: BreadboardAffordance[] = affordancesNode
    ? findChildren(affordancesNode, 'affordance').map((a) => {
        const wiresOutNode = findChild(a, 'wires_out');
        const returnsToNode = findChild(a, 'returns_to');
        return {
          id: a.attributes?.id || '',
          placeId: getText(findChild(a, 'place_id')!) || '',
          name: getText(findChild(a, 'name')!) || '',
          type: getText(findChild(a, 'type')!) || 'implementation',
          control: getText(findChild(a, 'control')!) || 'call',
          wiresOut: wiresOutNode
            ? findChildren(wiresOutNode, 'wire').map(w => getText(w))
            : [],
          returnsTo: returnsToNode
            ? findChildren(returnsToNode, 'wire').map(w => getText(w))
            : [],
        };
      })
    : [];

  return { places, affordances, reasoning };
}

function parseSlices(node: XmlNode): SlicesOutput {
  const reasoning = getText(findChild(node, 'reasoning')!) || '';

  const slicesNode = findChild(node, 'slices');
  const slices: Slice[] = slicesNode
    ? findChildren(slicesNode, 'slice').map((s) => {
        const affordancesNode = findChild(s, 'affordance_ids');
        return {
          id: s.attributes?.id || '',
          title: getText(findChild(s, 'title')!) || '',
          mechanism: getText(findChild(s, 'mechanism')!) || '',
          affordanceIds: affordancesNode
            ? findChildren(affordancesNode, 'id').map(a => getText(a))
            : [],
          verification: getText(findChild(s, 'verification')!) || '',
        };
      })
    : [];

  return { slices, reasoning };
}

function parseBigPicture(node: XmlNode): BigPictureOutput {
  return {
    frame: getText(findChild(node, 'frame')!) || '',
    requirements: getText(findChild(node, 'requirements')!) || '',
    selectedShape: getText(findChild(node, 'selected_shape')!) || '',
    fitSummary: getText(findChild(node, 'fit_summary')!) || '',
    breadboardSummary: getText(findChild(node, 'breadboard_summary')!) || '',
    slicesSummary: getText(findChild(node, 'slices_summary')!) || '',
    reasoning: getText(findChild(node, 'reasoning')!) || '',
  };
}

function parseUsability(node: XmlNode): UsabilityOutput {
  const complexity = (getText(findChild(node, 'complexity')!) || 'simple') as 'simple' | 'complex';
  const assessment = getText(findChild(node, 'assessment')!) || '';
  const usageDocs = getText(findChild(node, 'usage_docs')!) || undefined;
  const workedExamples = getText(findChild(node, 'worked_examples')!) || undefined;
  return { complexity, assessment, usageDocs, workedExamples };
}

function parseProjectDocs(node: XmlNode): ProjectDocsOutput {
  const readmeNode = findChild(node, 'readme');
  const archNode = findChild(node, 'architecture');
  const statusNode = findChild(node, 'status');
  return {
    readme: readmeNode ? getText(readmeNode) : '',
    architecture: archNode ? getText(archNode) : '',
    status: statusNode ? getText(statusNode) : '',
  };
}

function parseVerification(node: XmlNode): VerificationOutput {
  const itemsNode = findChild(node, 'items');
  const items: VerificationItem[] = itemsNode
    ? findChildren(itemsNode, 'item').map(n => ({
        requirementId: n.attributes?.requirement_id ?? getText(findChild(n, 'requirement_id')!) ?? '',
        requirementText: getText(findChild(n, 'requirement_text')!) ?? '',
        status: getText(findChild(n, 'status')!) ?? '',
        verdict: (getText(findChild(n, 'verdict')!) ?? 'fail') as 'pass' | 'fail',
        evidence: getText(findChild(n, 'evidence')!) ?? '',
        gap: findChild(n, 'gap') ? getText(findChild(n, 'gap')!) : undefined,
      }))
    : [];

  const gapsNode = findChild(node, 'unaddressed_gaps');
  const gaps = gapsNode
    ? findChildren(gapsNode, 'gap').map(g => getText(g))
    : [];

  return {
    items,
    overallVerdict: (getText(findChild(node, 'overall_verdict')!) ?? 'fail') as 'pass' | 'partial' | 'fail',
    summary: getText(findChild(node, 'summary')!) ?? '',
    unaddressedGaps: gaps,
  };
}

// --- Context formatters (typed object → clean text for next agent) ---

function clarificationToContext(output: ClarificationOutput): string {
  return output.questions
    .map(q => `[${q.id}] ${q.question}${q.purpose ? `\n  Purpose: ${q.purpose}` : ''}`)
    .join('\n\n');
}

function researchToContext(output: ResearchOutput): string {
  const findings = output.findings.length > 0
    ? output.findings.map(f => `### ${f.title} [${f.relevance}]\n${f.content}`).join('\n\n')
    : 'No findings';

  const gapsSection = output.gaps?.length
    ? `\nGaps:\n${output.gaps.map(g => `- ${g}`).join('\n')}`
    : '';

  return `Scope: ${output.scope}\nFindings:\n${findings}${gapsSection}\nSummary: ${output.summary || 'No summary'}`;
}

function documentToContext(output: DocumentOutput): string {
  const sections = output.sections
    .map(s => `## ${s.heading}\n\n${s.content}`)
    .join('\n\n');

  const keyPoints = output.keyPoints.length > 0
    ? `\n\n## Key Points\n\n${output.keyPoints.map(p => `- ${p}`).join('\n')}`
    : '';

  return `${sections}${keyPoints}`;
}

function refinementToContext(output: RefinementOutput): string {
  return output.refinedPrompt;
}

function analysisToContext(output: AnalysisOutput): string {
  const criteria = output.criteria
    .map(c => `- ${c.name}: ${c.score}/100 — ${c.assessment}`)
    .join('\n');

  let text = `Score: ${output.overallScore}/100\nVerdict: ${output.verdict}\n\nCriteria:\n${criteria}\n\nSummary: ${output.summary}`;

  if (output.planFeedback.length > 0) {
    text += '\n\nPer-plan feedback:';
    for (const pf of output.planFeedback) {
      text += `\n\n[${pf.planId}] Score: ${pf.score}/100`;
      if (pf.strengths.length > 0) text += `\n  Strengths: ${pf.strengths.join('; ')}`;
      if (pf.weaknesses.length > 0) text += `\n  Weaknesses: ${pf.weaknesses.join('; ')}`;
      if (pf.recommendations.length > 0) text += `\n  Recommendations: ${pf.recommendations.join('; ')}`;
      if (pf.assessment) text += `\n  Assessment: ${pf.assessment}`;
    }
  }

  return text;
}

function intentToContext(output: IntentOutput): string {
  const lines = [`Goal: ${output.goal}`];
  if (output.constraints.length > 0) {
    lines.push(`\nConstraints:\n${output.constraints.map(c => `- ${c}`).join('\n')}`);
  }
  if (output.preferences.length > 0) {
    lines.push(`\nPreferences:\n${output.preferences.map(p => `- ${p}`).join('\n')}`);
  }
  if (output.scope.included.length > 0 || output.scope.excluded.length > 0) {
    lines.push('\nScope:');
    if (output.scope.included.length > 0) {
      lines.push(`  Included: ${output.scope.included.join(', ')}`);
    }
    if (output.scope.excluded.length > 0) {
      lines.push(`  Excluded: ${output.scope.excluded.join(', ')}`);
    }
  }
  if (output.successCriteria.length > 0) {
    lines.push(`\nSuccess Criteria:\n${output.successCriteria.map(c => `- ${c}`).join('\n')}`);
  }
  return lines.join('\n');
}

function executionPlanToContext(output: ExecutionPlanOutput): string {
  const lines = [`Summary: ${output.summary}\n`];

  if (output.deliverables && output.deliverables.length > 0) {
    lines.push('Deliverables:');
    for (const d of output.deliverables) {
      lines.push(`  - ${d.filename}: ${d.description}`);
    }
    lines.push('');
  }

  for (const plan of output.plans) {
    const wave = plan.wave !== undefined ? ` [wave ${plan.wave}]` : '';
    const deliv = plan.deliverable ? ` → ${plan.deliverable}` : '';
    lines.push(`[${plan.id}] ${plan.title}${wave} (${plan.complexity})${deliv}`);
    lines.push(`  ${plan.description}`);
    if (plan.prerequisites.length > 0) {
      lines.push(`  Prerequisites: ${plan.prerequisites.join(', ')}`);
    }
    if (plan.acceptanceCriteria.length > 0) {
      lines.push(`  Acceptance: ${plan.acceptanceCriteria.join('; ')}`);
    }
    lines.push('');
  }
  return lines.join('\n');
}

function coderToContext(output: CoderOutput): string {
  const lines = [`Task: ${output.task}`];
  if (output.filesChanged.length > 0) {
    lines.push('\nFiles Changed:');
    for (const f of output.filesChanged) {
      lines.push(`- ${f.path}: ${f.description}`);
    }
  }
  lines.push(`\nSummary: ${output.summary}`);
  if (output.testResults) {
    lines.push(`\nTest Results: ${output.testResults}`);
  }
  return lines.join('\n');
}

function deliverableAssignmentToContext(output: DeliverableAssignment): string {
  const lines = ['Deliverables:'];
  for (const d of output.deliverables) {
    lines.push(`- ${d.filename}: ${d.description}`);
  }
  lines.push('');
  lines.push('Assignments:');
  for (const a of output.assignments) {
    lines.push(`- ${a.planId} → ${a.filename}`);
  }
  if (output.reasoning) {
    lines.push('');
    lines.push(`Reasoning: ${output.reasoning}`);
  }
  return lines.join('\n');
}

function specialistAssignmentToContext(output: SpecialistAssignment): string {
  const lines = ['Specialist Assignments:'];
  for (const a of output.assignments) {
    lines.push(`- ${a.planId} → ${a.specialization}`);
  }
  if (output.reasoning) {
    lines.push('');
    lines.push(`Reasoning: ${output.reasoning}`);
  }
  return lines.join('\n');
}

function domainAnalysisToContext(output: DomainAnalysisOutput): string {
  const domainsList = output.domains
    .map((d) => `- ${d.name} (${d.confidence}): ${d.reason}`)
    .join('\n');

  return `Domains identified:\n${domainsList}\n\nReasoning: ${output.reasoning}`;
}

function requirementsToContext(output: RequirementsOutput): string {
  const lines = output.requirements.map(r =>
    `[${r.id}] ${r.text} (${r.status})`
  );
  return lines.join('\n');
}

function shapesToContext(output: ShapesOutput): string {
  const lines: string[] = [];
  if (output.decisionAxes.length > 0) {
    lines.push('Decision Axes:');
    for (const axis of output.decisionAxes) {
      lines.push(`- ${axis}`);
    }
    lines.push('');
  }
  for (const shape of output.shapes) {
    lines.push(`## ${shape.id}: ${shape.title}\n`);
    for (const part of shape.parts) {
      const flag = part.flag ? ' ⚠️' : '';
      lines.push(`| **${part.id}** | ${part.mechanism} |${flag}`);
    }
    lines.push('');
  }
  return lines.join('\n');
}

function fitCheckMatrixToContext(output: FitCheckMatrixOutput): string {
  // Group by shape for readability
  const byShape = new Map<string, FitCheckCell[]>();
  for (const cell of output.cells) {
    if (!byShape.has(cell.shapeId)) byShape.set(cell.shapeId, []);
    byShape.get(cell.shapeId)!.push(cell);
  }

  const lines: string[] = [];
  for (const [shapeId, cells] of byShape) {
    lines.push(`## Shape ${shapeId}\n`);
    for (const cell of cells) {
      const mark = cell.fits ? '✅' : '❌';
      const part = cell.fits && cell.partId ? ` (${cell.partId})` : '';
      lines.push(`${mark} [${cell.requirementId}] (${cell.requirementStatus})${part}: ${cell.evidence}`);
    }

    // Coverage breakdown by status
    const mustHave = cells.filter(c => c.requirementStatus === 'must-have' || c.requirementStatus === 'core-goal');
    const undecided = cells.filter(c => c.requirementStatus === 'undecided');
    const niceToHave = cells.filter(c => c.requirementStatus === 'nice-to-have');
    const mustHavePassed = mustHave.filter(c => c.fits).length;
    const undecidedPassed = undecided.filter(c => c.fits).length;
    const niceToHavePassed = niceToHave.filter(c => c.fits).length;
    lines.push(`\nCoverage: must-have ${mustHavePassed}/${mustHave.length}, undecided ${undecidedPassed}/${undecided.length}, nice-to-have ${niceToHavePassed}/${niceToHave.length}\n`);
  }
  if (output.summary) lines.push(`Summary: ${output.summary}`);
  return lines.join('\n');
}

function selectedShapeToContext(output: SelectedShapeOutput): string {
  const lines = [
    `Selected shape: ${output.shapeId}`,
    `Coverage: ${output.coverage}/${output.total}`,
  ];
  if (output.flags.length > 0) {
    lines.push(`Flags: ${output.flags.join(', ')}`);
  }
  lines.push(`Reasoning: ${output.reasoning}`);
  return lines.join('\n');
}

function detailedShapeToContext(output: DetailedShapeOutput): string {
  const lines: string[] = [`Shape: ${output.shapeId}\n`];

  lines.push('## Parts\n');
  for (const part of output.parts) {
    lines.push(`[${part.id}] ${part.mechanism} (${part.confidence})`);
  }

  if (output.sharedResources.length > 0) {
    lines.push('\n## Shared Resources\n');
    for (const sr of output.sharedResources) {
      lines.push(`- ${sr.resource}: ${sr.parts.join(', ')} → ${sr.sequence}`);
    }
  }

  if (output.inheritedContext.length > 0) {
    lines.push('\n## Inherited Context\n');
    for (const ic of output.inheritedContext) {
      lines.push(`[${ic.partId}]`);
      if (ic.codeRefs.length > 0) lines.push(`  Code: ${ic.codeRefs.join(', ')}`);
      if (ic.citations.length > 0) lines.push(`  Citations: ${ic.citations.join(', ')}`);
      if (ic.criteria.length > 0) lines.push(`  Criteria: ${ic.criteria.join('; ')}`);
    }
  }

  if (output.validationGates.length > 0) {
    lines.push('\n## Validation Gates\n');
    for (const vg of output.validationGates) {
      lines.push(`- [${vg.partId}] ${vg.condition}`);
    }
  }

  if (output.reasoning) lines.push(`\nReasoning: ${output.reasoning}`);
  return lines.join('\n');
}

function breadboardToContext(output: BreadboardOutput): string {
  const lines: string[] = [];

  lines.push('## Places\n');
  for (const place of output.places) {
    lines.push(`[${place.id}] ${place.name}: ${place.description}`);
  }

  // Group affordances by place
  const byPlace = new Map<string, BreadboardAffordance[]>();
  for (const aff of output.affordances) {
    if (!byPlace.has(aff.placeId)) byPlace.set(aff.placeId, []);
    byPlace.get(aff.placeId)!.push(aff);
  }

  lines.push('\n## Affordances\n');
  for (const place of output.places) {
    const affs = byPlace.get(place.id) || [];
    if (affs.length === 0) continue;
    lines.push(`### ${place.id}: ${place.name}\n`);
    for (const aff of affs) {
      const wiresOut = aff.wiresOut.length > 0 ? ` → ${aff.wiresOut.join(', ')}` : '';
      const returnsTo = aff.returnsTo.length > 0 ? ` ← ${aff.returnsTo.join(', ')}` : '';
      lines.push(`[${aff.id}] ${aff.name} (${aff.type}, ${aff.control})${wiresOut}${returnsTo}`);
    }
    lines.push('');
  }

  if (output.reasoning) lines.push(`Reasoning: ${output.reasoning}`);
  return lines.join('\n');
}

function slicesToContext(output: SlicesOutput): string {
  const lines: string[] = [];

  for (const slice of output.slices) {
    lines.push(`## ${slice.id}: ${slice.title}`);
    lines.push(`Mechanism: ${slice.mechanism}`);
    lines.push(`Affordances: ${slice.affordanceIds.join(', ')}`);
    lines.push(`Verification: ${slice.verification}`);
    lines.push('');
  }

  if (output.reasoning) lines.push(`Reasoning: ${output.reasoning}`);
  return lines.join('\n');
}

function bigPictureToContext(output: BigPictureOutput): string {
  const lines: string[] = [];

  lines.push('# Big Picture\n');
  lines.push('## Frame\n');
  lines.push(output.frame);
  lines.push('\n## Requirements\n');
  lines.push(output.requirements);
  lines.push('\n## Selected Shape\n');
  lines.push(output.selectedShape);
  lines.push('\n## Fit Check\n');
  lines.push(output.fitSummary);
  lines.push('\n## Breadboard\n');
  lines.push(output.breadboardSummary);
  lines.push('\n## Slices\n');
  lines.push(output.slicesSummary);

  if (output.reasoning) lines.push(`\nReasoning: ${output.reasoning}`);
  return lines.join('\n');
}

function usabilityToContext(output: UsabilityOutput): string {
  const lines = [
    `Complexity: ${output.complexity}`,
    `Assessment: ${output.assessment}`,
  ];
  if (output.usageDocs) {
    lines.push(`\n## Usage Documentation\n\n${output.usageDocs}`);
  }
  if (output.workedExamples) {
    lines.push(`\n## Worked Examples\n\n${output.workedExamples}`);
  }
  return lines.join('\n');
}

function projectDocsToContext(output: ProjectDocsOutput): string {
  const parts: string[] = [];
  if (output.readme) parts.push(`# README.md\n\n${output.readme}`);
  if (output.architecture) parts.push(`# ARCHITECTURE.md\n\n${output.architecture}`);
  if (output.status) parts.push(`# STATUS.md\n\n${output.status}`);
  return parts.join('\n\n---\n\n');
}

function executionResultToContext(output: ExecutionResult): string {
  const lines = [
    `Status: ${output.overallStatus}`,
    `Summary: ${output.summary}`,
    `Cost: $${output.totalCostUsd.toFixed(4)}`,
    `Duration: ${(output.totalDurationMs / 1000).toFixed(1)}s`,
    '',
  ];
  for (const wave of output.waves) {
    lines.push(`Wave ${wave.wave} (${wave.status}):`);
    for (const plan of wave.planResults) {
      const retryInfo = plan.retries > 0 ? ` [${plan.retries} retries]` : '';
      lines.push(`  [${plan.planId}] ${plan.title} — ${plan.status}${retryInfo}`);
    }
  }
  return lines.join('\n');
}

function verificationToContext(output: VerificationOutput): string {
  const lines = [`Overall Verdict: ${output.overallVerdict}`, ''];
  for (const item of output.items) {
    const icon = item.verdict === 'pass' ? '✅' : '❌';
    lines.push(`${icon} ${item.requirementId} (${item.status}): ${item.requirementText}`);
    lines.push(`  Evidence: ${item.evidence}`);
    if (item.gap) lines.push(`  Gap: ${item.gap}`);
  }
  if (output.unaddressedGaps.length > 0) {
    lines.push('', 'Unaddressed Gaps:');
    for (const gap of output.unaddressedGaps) {
      lines.push(`- ${gap}`);
    }
  }
  lines.push('', `Summary: ${output.summary}`);
  return lines.join('\n');
}

// --- Format registry ---

export interface AgentFormat {
  rootElement: string;
  schema: string;
  description: string;
  parse: (node: XmlNode) => unknown;
  toContext: (output: unknown) => string;
}

export const AGENT_FORMATS: Record<string, AgentFormat> = {
  analyst: {
    rootElement: 'analysis',
    description: 'Quality evaluation with scoring',
    parse: parseAnalysis,
    toContext: (o) => analysisToContext(o as AnalysisOutput),
    schema: `<analysis>
  <overall_score>0-100</overall_score>
  <verdict>pass|fail|needs_revision</verdict>
  <criteria>
    <criterion name="criterion_name">
      <score>0-100</score>
      <assessment>Brief assessment</assessment>
    </criterion>
  </criteria>
  <strengths>
    <item>Specific strength</item>
  </strengths>
  <weaknesses>
    <item>Specific weakness</item>
  </weaknesses>
  <recommendations>
    <item>Actionable recommendation</item>
  </recommendations>
  <summary>Overall assessment paragraph</summary>
</analysis>`,
  },

  researcher: {
    rootElement: 'research',
    description: 'Information gathering results',
    parse: parseResearch,
    toContext: (o) => researchToContext(o as ResearchOutput),
    schema: `<research>
  <query>The research query</query>
  <scope>internal|external</scope>
  <findings>
    <finding relevance="high|medium|low">
      <title>Finding title</title>
      <source>Where found</source>
      <content>Detailed content</content>
    </finding>
  </findings>
  <patterns>
    <pattern>Identified pattern</pattern>
  </patterns>
  <gaps>
    <gap>Information not found</gap>
  </gaps>
  <summary>Research summary</summary>
</research>`,
  },

  writer: {
    rootElement: 'document',
    description: 'Synthesized document',
    parse: parseDocument,
    toContext: (o) => documentToContext(o as DocumentOutput),
    schema: `<document>
  <title>Document title</title>
  <purpose>Document purpose</purpose>
  <sections>
    <section id="section_id">
      <heading>Section heading</heading>
      <content>Section content</content>
    </section>
  </sections>
  <key_points>
    <point>Key takeaway</point>
  </key_points>
  <references>
    <reference>Source reference</reference>
  </references>
</document>`,
  },

  clarification: {
    rootElement: 'clarification',
    description: 'Clarifying questions',
    parse: parseClarification,
    toContext: (o) => clarificationToContext(o as ClarificationOutput),
    schema: `<clarification>
  <questions>
    <question id="q1">
      <text>Question text</text>
      <purpose>Why this helps</purpose>
    </question>
  </questions>
</clarification>`,
  },

  refinement: {
    rootElement: 'refinement',
    description: 'Refined prompt',
    parse: parseRefinement,
    toContext: (o) => refinementToContext(o as RefinementOutput),
    schema: `<refinement>
  <refined_prompt>The refined prompt text</refined_prompt>
</refinement>`,
  },

  intent: {
    rootElement: 'intent',
    description: 'Structured goal, constraints, scope, and success criteria',
    parse: parseIntent,
    toContext: (o) => intentToContext(o as IntentOutput),
    schema: `<intent>
  <goal>The primary goal</goal>
  <constraints>
    <item>Constraint</item>
  </constraints>
  <preferences>
    <item>Preference</item>
  </preferences>
  <scope>
    <included>
      <item>In scope</item>
    </included>
    <excluded>
      <item>Out of scope</item>
    </excluded>
  </scope>
  <success_criteria>
    <item>Measurable criterion</item>
  </success_criteria>
</intent>`,
  },

  planner: {
    rootElement: 'execution_plan',
    description: 'Execution plan with ordered plan items',
    parse: parseExecutionPlan,
    toContext: (o) => executionPlanToContext(o as ExecutionPlanOutput),
    schema: `<execution_plan>
  <summary>Plan overview</summary>
  <plans>
    <plan id="p1">
      <title>Plan item title</title>
      <description>What to do</description>
      <executor_type>agent type</executor_type>
      <prerequisites>
        <item>p0</item>
      </prerequisites>
      <complexity>low|medium|high</complexity>
      <acceptance_criteria>
        <item>Criterion</item>
      </acceptance_criteria>
      <deliverable>optional-filename.md</deliverable>
    </plan>
  </plans>
  <deliverables>
    <deliverable>
      <filename>optional-filename.md</filename>
      <description>What this deliverable contains</description>
    </deliverable>
  </deliverables>
</execution_plan>`,
  },

  coder: {
    rootElement: 'code_output',
    description: 'Code writing/modification output',
    parse: parseCoder,
    toContext: (o) => coderToContext(o as CoderOutput),
    schema: `<code_output>
  <task>What was requested</task>
  <files_changed>
    <file path="path/to/file">Description of change</file>
  </files_changed>
  <summary>What was done and why</summary>
  <test_results>Test output if applicable</test_results>
</code_output>`,
  },

  execution_result: {
    rootElement: 'execution_result',
    description: 'Overall execution summary (programmatically constructed)',
    parse: (node: XmlNode) => node as unknown, // Not agent-produced
    toContext: (o) => executionResultToContext(o as ExecutionResult),
    schema: `<execution_result>
  <summary>Execution summary</summary>
  <overall_status>success|partial|failed</overall_status>
  <waves>
    <wave number="0" status="completed|partial|failed">
      <plan id="p1" status="completed|failed|skipped">Plan title</plan>
    </wave>
  </waves>
  <total_cost_usd>0.00</total_cost_usd>
  <total_duration_ms>0</total_duration_ms>
</execution_result>`,
  },

  deliverable_assignment: {
    rootElement: 'deliverable_assignment',
    description: 'Deliverable file assignment for plan items',
    parse: parseDeliverableAssignment,
    toContext: (o) => deliverableAssignmentToContext(o as DeliverableAssignment),
    schema: `<deliverable_assignment>
  <deliverables>
    <deliverable>
      <filename>data-model.md</filename>
      <description>Data model and schema specification</description>
    </deliverable>
  </deliverables>
  <assignments>
    <assign plan_id="p1">data-model.md</assign>
  </assignments>
  <reasoning>Why these deliverables were chosen</reasoning>
</deliverable_assignment>`,
  },

  specialist_assignment: {
    rootElement: 'specialist_assignment',
    description: 'Specialist type assignment for plan items',
    parse: parseSpecialistAssignment,
    toContext: (o) => specialistAssignmentToContext(o as SpecialistAssignment),
    schema: `<specialist_assignment>
  <assignments>
    <assign plan_id="p1">scope</assign>
    <assign plan_id="p2">greenfield</assign>
  </assignments>
  <reasoning>Why these specializations were chosen</reasoning>
</specialist_assignment>`,
  },

  domain_analysis: {
    rootElement: 'domain_analysis',
    description: 'Domain extraction for tool bundle selection',
    parse: parseDomainAnalysis,
    toContext: (o) => domainAnalysisToContext(o as DomainAnalysisOutput),
    schema: `<domain_analysis>
  <domains>
    <domain name="domain_name" confidence="high|medium|low">Why this domain is relevant</domain>
    <!-- Add more <domain> elements for each relevant domain -->
  </domains>
  <reasoning>Overall reasoning for domain identification</reasoning>
</domain_analysis>`,
  },

  requirements: {
    rootElement: 'requirements',
    description: 'Numbered requirement set with statuses',
    parse: parseRequirements,
    toContext: (o) => requirementsToContext(o as RequirementsOutput),
    schema: `<requirements>
  <requirements_list>
    <requirement id="R0">
      <text>Full requirement text</text>
      <status>core-goal|must-have|nice-to-have|undecided|out</status>
    </requirement>
  </requirements_list>
  <reasoning>How requirements were derived</reasoning>
</requirements>`,
  },

  shapes: {
    rootElement: 'shapes',
    description: 'Solution shapes with parts and mechanisms',
    parse: parseShapes,
    toContext: (o) => shapesToContext(o as ShapesOutput),
    schema: `<shapes>
  <decision_axes>
    <axis>Key axis differentiating approaches</axis>
  </decision_axes>
  <shapes_list>
    <shape id="A" title="Short title">
      <parts>
        <part id="A1">
          <mechanism>What this part builds or changes</mechanism>
          <flag></flag>
        </part>
      </parts>
    </shape>
  </shapes_list>
  <reasoning>Why these shapes are meaningfully different</reasoning>
</shapes>`,
  },

  fit_check_matrix: {
    rootElement: 'fit_check_matrix',
    description: 'Binary fit check results: requirement × shape with evidence',
    parse: parseFitCheckMatrix,
    toContext: (o) => fitCheckMatrixToContext(o as FitCheckMatrixOutput),
    schema: `<fit_check_matrix>
  <checks>
    <check requirement="R0" shape="A">
      <requirement_status>core-goal|must-have|nice-to-have|undecided|out</requirement_status>
      <fits>true|false</fits>
      <evidence>Exact quote from shape part, or explanation for failure</evidence>
      <part_id>A1 (which part delivers it, empty if fits=false)</part_id>
    </check>
  </checks>
  <summary>Overall fit check assessment</summary>
</fit_check_matrix>`,
  },

  selected_shape: {
    rootElement: 'selected_shape',
    description: 'Shape selection result with coverage and flags',
    parse: parseSelectedShape,
    toContext: (o) => selectedShapeToContext(o as SelectedShapeOutput),
    schema: `<selected_shape>
  <shape_id>A|B|C</shape_id>
  <coverage>Number of requirements passed</coverage>
  <total>Total requirements checked</total>
  <flags>
    <flag>Part ID with unknown mechanism (e.g. A3)</flag>
  </flags>
  <reasoning>Why this shape was selected over others</reasoning>
</selected_shape>`,
  },

  detailed_shape: {
    rootElement: 'detailed_shape',
    description: 'Detailed shape with confidence markers, shared resources, and validation gates',
    parse: parseDetailedShape,
    toContext: (o) => detailedShapeToContext(o as DetailedShapeOutput),
    schema: `<detailed_shape>
  <shape_id>A|B|C</shape_id>
  <parts>
    <part id="A1">
      <mechanism>Concrete mechanism description</mechanism>
      <confidence>confirmed|proposed</confidence>
    </part>
  </parts>
  <shared_resources>
    <resource>
      <name>File path, system, or DB table</name>
      <parts>
        <part_id>A1</part_id>
        <part_id>A3</part_id>
      </parts>
      <sequence>Required ordering: A1 before A3</sequence>
    </resource>
  </shared_resources>
  <inherited_context>
    <context part_id="A1">
      <code_refs>
        <ref>src/core/agent-formats.ts:42</ref>
      </code_refs>
      <citations>
        <citation>Research finding about X</citation>
      </citations>
      <criteria>
        <criterion>Must support Y format</criterion>
      </criteria>
    </context>
  </inherited_context>
  <validation_gates>
    <gate part_id="A2">Condition that must be confirmed before execution</gate>
  </validation_gates>
  <reasoning>How the shape was detailed</reasoning>
</detailed_shape>`,
  },

  breadboard: {
    rootElement: 'breadboard',
    description: 'Breadboard with places, affordances, and wiring',
    parse: parseBreadboard,
    toContext: (o) => breadboardToContext(o as BreadboardOutput),
    schema: `<breadboard>
  <places>
    <place id="P1">
      <name>Module or boundary name</name>
      <description>What this place represents</description>
    </place>
  </places>
  <affordances>
    <affordance id="N1">
      <place_id>P1</place_id>
      <name>methodName() or component name</name>
      <type>interface|implementation</type>
      <control>call|observe|write|render|config</control>
      <wires_out>
        <wire>N2</wire>
      </wires_out>
      <returns_to>
        <wire>N3</wire>
      </returns_to>
    </affordance>
  </affordances>
  <reasoning>How parts were mapped into affordances and wiring</reasoning>
</breadboard>`,
  },

  slices: {
    rootElement: 'slices_output',
    description: 'Vertical implementation slices with verification commands',
    parse: parseSlices,
    toContext: (o) => slicesToContext(o as SlicesOutput),
    schema: `<slices_output>
  <slices>
    <slice id="V1">
      <title>Slice title</title>
      <mechanism>Which parts/concerns this slice demonstrates</mechanism>
      <affordance_ids>
        <id>N1</id>
        <id>U1</id>
      </affordance_ids>
      <verification>Concrete command or test to prove this slice works</verification>
    </slice>
  </slices>
  <reasoning>How slices were determined from breadboard topology</reasoning>
</slices_output>`,
  },

  big_picture: {
    rootElement: 'big_picture',
    description: 'Single-page overview synthesizing all shaping artifacts',
    parse: parseBigPicture,
    toContext: (o) => bigPictureToContext(o as BigPictureOutput),
    schema: `<big_picture>
  <frame>Problem statement and desired outcome</frame>
  <requirements>Key requirements with statuses (R0-Rn)</requirements>
  <selected_shape>Winning shape: title, parts summary, why it won</selected_shape>
  <fit_summary>Fit check results: which requirements each shape passed/failed</fit_summary>
  <breadboard_summary>Key places, affordance topology, wiring patterns</breadboard_summary>
  <slices_summary>Ordered slices with mechanisms and verification commands</slices_summary>
  <reasoning>How artifacts were synthesized into this overview</reasoning>
</big_picture>`,
  },

  usability: {
    rootElement: 'usability',
    description: 'Usability assessment with optional usage documentation',
    parse: parseUsability,
    toContext: (o) => usabilityToContext(o as UsabilityOutput),
    schema: `<usability>
  <complexity>simple|complex</complexity>
  <assessment>Why the output is simple or complex — what factors were considered</assessment>
  <usage_docs>Getting-started guide and usage walkthrough (ONLY if complex, omit if simple)</usage_docs>
  <worked_examples>2-3 concrete worked examples showing typical usage (ONLY if complex, omit if simple)</worked_examples>
</usability>`,
  },

  project_docs: {
    rootElement: 'project_docs',
    description: 'Project documentation files (README, ARCHITECTURE, STATUS)',
    parse: parseProjectDocs,
    toContext: (o) => projectDocsToContext(o as ProjectDocsOutput),
    schema: `<project_docs>
  <readme>Full README.md content</readme>
  <architecture>Full ARCHITECTURE.md content</architecture>
  <status>Full STATUS.md content</status>
</project_docs>`,
  },

  verification: {
    rootElement: 'verification',
    description: 'Goal-backward verification of requirements against implementation',
    parse: parseVerification,
    toContext: (o) => verificationToContext(o as VerificationOutput),
    schema: `<verification>
  <items>
    <item requirement_id="R0">
      <requirement_text>Full requirement text</requirement_text>
      <status>core-goal|must-have|nice-to-have</status>
      <verdict>pass|fail</verdict>
      <evidence>What proves this requirement is met (file paths, behaviors, test outputs)</evidence>
      <gap>If fail: what's missing (omit if pass)</gap>
    </item>
  </items>
  <overall_verdict>pass|partial|fail</overall_verdict>
  <summary>Overall verification assessment</summary>
  <unaddressed_gaps>
    <gap>Description of unaddressed gap</gap>
  </unaddressed_gaps>
</verification>`,
  },
};

// --- Public API ---

/**
 * Parse agent output XML into typed object
 */
export function parseOutput<T>(formatName: string, node: XmlNode): T {
  const format = AGENT_FORMATS[formatName];
  if (!format) {
    throw new Error(`Unknown format: ${formatName}`);
  }
  return format.parse(node) as T;
}

/**
 * Parse agent output XML and convert to clean text for the next agent
 */
export function outputToContext(formatName: string, node: XmlNode): string {
  const format = AGENT_FORMATS[formatName];
  if (!format) {
    throw new Error(`Unknown format: ${formatName}`);
  }
  const parsed = format.parse(node);
  return format.toContext(parsed);
}

/**
 * Convert already-parsed output to clean text for the next agent
 */
export function parsedToContext(formatName: string, parsed: unknown): string {
  const format = AGENT_FORMATS[formatName];
  if (!format) {
    throw new Error(`Unknown format: ${formatName}`);
  }
  return format.toContext(parsed);
}

/**
 * Get format for an agent
 */
export function getAgentFormat(agentName: string): AgentFormat | undefined {
  return AGENT_FORMATS[agentName];
}

/**
 * Get expected root element for an agent
 */
export function getExpectedRoot(agentName: string): string | undefined {
  return AGENT_FORMATS[agentName]?.rootElement;
}

/**
 * Get schema for formatting
 */
export function getSchema(agentName: string): string | undefined {
  return AGENT_FORMATS[agentName]?.schema;
}

/**
 * Topological sort: assign wave numbers to plan items based on prerequisites.
 * Wave 0 = no prereqs, wave N = all prereqs in earlier waves.
 * Throws on cycles.
 */
export function computeWaves(plans: PlanItem[]): PlanItem[] {
  const byId = new Map(plans.map(p => [p.id, p]));
  const waves = new Map<string, number>();
  const visiting = new Set<string>();

  function resolve(id: string): number {
    if (waves.has(id)) return waves.get(id)!;
    if (visiting.has(id)) throw new Error(`Cycle detected involving plan item: ${id}`);
    visiting.add(id);

    const plan = byId.get(id);
    if (!plan) {
      // Unknown prereq — treat as already resolved
      waves.set(id, -1);
      visiting.delete(id);
      return -1;
    }

    let maxPrereqWave = -1;
    for (const prereq of plan.prerequisites) {
      const prereqWave = resolve(prereq);
      if (prereqWave > maxPrereqWave) maxPrereqWave = prereqWave;
    }

    const wave = maxPrereqWave + 1;
    waves.set(id, wave);
    visiting.delete(id);
    return wave;
  }

  for (const plan of plans) {
    resolve(plan.id);
  }

  return plans.map(p => ({ ...p, wave: waves.get(p.id) ?? 0 }));
}
