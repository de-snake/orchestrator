/**
 * /import command - Import interactive shaping artifacts into an orchestrator session
 *
 * Reads shaping artifacts (frame.md, shaping.md, slices.md, big-picture.md) from
 * a project directory and converts them into orchestrator-format artifacts, creating
 * a new session that can resume at the execute phase.
 *
 * Usage: bun run src/dev.ts import --from <path-to-project-dir>
 */

import { readFile, stat } from 'fs/promises';
import { join, resolve } from 'path';
import { createSession, getSessionPath } from '../core/session.js';
import { saveStructuredArtifact, saveArtifact } from '../core/artifact.js';
import { createCheckpoint } from '../core/checkpoint.js';
import { createStateManager } from '../core/state.js';
import { createLogger, globalLogger } from '../core/logger.js';
import {
  parseOutput,
  type RequirementsOutput,
  type DetailedShapeOutput,
  type BreadboardOutput,
  type SlicesOutput,
  type BigPictureOutput,
  type IntentOutput,
} from '../core/agent-formats.js';
import { runSpecializedAgent } from '../core/specialized-agent.js';
import { getSchema } from '../core/agent-formats.js';

interface ImportSource {
  /** Path to the project directory containing shaping artifacts */
  projectDir: string;
}

interface ImportedFile {
  name: string;
  content: string;
}

/**
 * Try to read a file, return null if not found
 */
async function tryReadFile(filePath: string): Promise<string | null> {
  try {
    await stat(filePath);
    return await readFile(filePath, 'utf-8');
  } catch {
    return null;
  }
}

/**
 * Import shaping artifacts from a project directory into a new orchestrator session
 */
export async function runImport(source: ImportSource): Promise<{ sessionId: string; importedFiles: string[] }> {
  const logger = globalLogger('import');
  const projectDir = resolve(source.projectDir);

  console.log(`Importing shaping artifacts from: ${projectDir}\n`);

  // Scan for available shaping files
  const files: ImportedFile[] = [];
  const candidateFiles = [
    'frame.md',
    'shaping.md',
    'slices.md',
    'big-picture.md',
  ];

  for (const name of candidateFiles) {
    const content = await tryReadFile(join(projectDir, name));
    if (content) {
      files.push({ name, content });
      console.log(`  Found: ${name} (${content.length} chars)`);
    }
  }

  if (files.length === 0) {
    throw new Error(`No shaping artifacts found in ${projectDir}. Expected: ${candidateFiles.join(', ')}`);
  }

  // Create new session
  const state = await createSession();
  const sessionId = state.id;
  const sessionLogger = createLogger({ sessionId, source: 'import' });
  const stateManager = createStateManager(sessionId);

  console.log(`\nCreated session: ${sessionId}\n`);

  // Build combined context for the shaping-importer agent
  const combinedMarkdown = files.map(f =>
    `<file name="${f.name}">\n${f.content}\n</file>`
  ).join('\n\n');

  const importedFileNames: string[] = [];

  // ── Import frame.md → original-prompt + final-intent ──
  const frameFile = files.find(f => f.name === 'frame.md');
  if (frameFile) {
    // Extract problem statement as original prompt
    const problemMatch = frameFile.content.match(/##\s*Problem[\s\S]*?(?=##|$)/i);
    const originalPrompt = problemMatch ? problemMatch[0].trim() : frameFile.content.slice(0, 500);
    await saveArtifact(sessionId, 'intent', 'original-prompt', originalPrompt);
    importedFileNames.push('original-prompt');

    // Extract outcome as intent
    const outcomeMatch = frameFile.content.match(/##\s*Outcome[\s\S]*?(?=##|$)/i);
    if (outcomeMatch) {
      const intentData: IntentOutput = {
        goal: outcomeMatch[0].trim(),
        constraints: [],
        preferences: [],
        scope: { included: [], excluded: [] },
        successCriteria: [],
      };
      await saveStructuredArtifact(sessionId, 'intent', 'final-intent', 'intent', intentData);
      importedFileNames.push('final-intent');
    }

    sessionLogger.info('Imported frame.md');
  }

  // ── Import shaping.md → requirements + detailed-shape (via LLM parser) ──
  const shapingFile = files.find(f => f.name === 'shaping.md');
  if (shapingFile) {
    // Use shaping-importer agent to parse requirements
    console.log('  Parsing requirements from shaping.md...');
    try {
      const { result: reqResult } = await runSpecializedAgent(
        'shaping-importer',
        `Extract the numbered requirements (R0, R1, ...) from the shaping document below. Each requirement has an ID, text, and status (core-goal, must-have, nice-to-have, undecided, out).

<shaping_document>
${shapingFile.content}
</shaping_document>

Respond with XML:
${getSchema('requirements')}`,
        { sessionId },
      );
      const requirements = parseOutput<RequirementsOutput>('requirements', reqResult.xml);
      await saveStructuredArtifact(sessionId, 'analysis', 'requirements', 'requirements', requirements);
      importedFileNames.push('requirements');
      console.log(`    Extracted ${requirements.requirements.length} requirements`);
    } catch (err) {
      sessionLogger.warn('Failed to parse requirements from shaping.md', { error: String(err) });
      console.log('    Failed to parse requirements, saving raw');
      await saveArtifact(sessionId, 'analysis', 'requirements-raw', shapingFile.content);
    }

    // Parse selected shape
    console.log('  Parsing detailed shape from shaping.md...');
    try {
      const { result: shapeResult } = await runSpecializedAgent(
        'shaping-importer',
        `Extract the selected solution shape from the shaping document below. Identify the shape ID (A, B, C), its detailed parts with mechanisms and confidence levels.

<shaping_document>
${shapingFile.content}
</shaping_document>

Respond with XML:
${getSchema('detailed_shape')}`,
        { sessionId },
      );
      const detailedShape = parseOutput<DetailedShapeOutput>('detailed_shape', shapeResult.xml);
      await saveStructuredArtifact(sessionId, 'analysis', 'detailed-shape', 'detailed_shape', detailedShape);
      importedFileNames.push('detailed-shape');
      console.log(`    Extracted shape ${detailedShape.shapeId} with ${detailedShape.parts.length} parts`);
    } catch (err) {
      sessionLogger.warn('Failed to parse detailed shape', { error: String(err) });
    }

    sessionLogger.info('Imported shaping.md');
  }

  // ── Import slices.md → breadboard + slices (via LLM parser) ──
  const slicesFile = files.find(f => f.name === 'slices.md');
  if (slicesFile) {
    // Parse breadboard (affordance tables)
    console.log('  Parsing breadboard from slices.md...');
    try {
      const { result: bbResult } = await runSpecializedAgent(
        'shaping-importer',
        `Extract the breadboard (places and affordances with wiring) from the slices document below. Places have IDs (P1, P2...), affordances have IDs (N1, U1, S1...) with types (interface/implementation), control types, and wiring.

<slices_document>
${slicesFile.content}
</slices_document>

Respond with XML:
${getSchema('breadboard')}`,
        { sessionId },
      );
      const breadboard = parseOutput<BreadboardOutput>('breadboard', bbResult.xml);
      await saveStructuredArtifact(sessionId, 'analysis', 'breadboard', 'breadboard', breadboard);
      importedFileNames.push('breadboard');
      console.log(`    Extracted ${breadboard.places.length} places, ${breadboard.affordances.length} affordances`);
    } catch (err) {
      sessionLogger.warn('Failed to parse breadboard', { error: String(err) });
    }

    // Parse slices
    console.log('  Parsing slices from slices.md...');
    try {
      const { result: slicesResult } = await runSpecializedAgent(
        'shaping-importer',
        `Extract the vertical slices from the slices document below. Each slice has an ID (V1, V2...), title, mechanism, affordance IDs, and a verification command.

<slices_document>
${slicesFile.content}
</slices_document>

Respond with XML:
${getSchema('slices')}`,
        { sessionId },
      );
      const slices = parseOutput<SlicesOutput>('slices', slicesResult.xml);
      await saveStructuredArtifact(sessionId, 'analysis', 'slices', 'slices', slices);
      importedFileNames.push('slices');
      console.log(`    Extracted ${slices.slices.length} slices`);
    } catch (err) {
      sessionLogger.warn('Failed to parse slices', { error: String(err) });
    }

    sessionLogger.info('Imported slices.md');
  }

  // ── Import big-picture.md → big-picture ──
  const bigPicFile = files.find(f => f.name === 'big-picture.md');
  if (bigPicFile) {
    console.log('  Parsing big picture...');
    try {
      const { result: bpResult } = await runSpecializedAgent(
        'shaping-importer',
        `Extract the big picture synthesis from the document below. It contains: frame (problem + outcome), requirements summary, selected shape summary, fit check summary, breadboard summary, slices summary.

<big_picture_document>
${bigPicFile.content}
</big_picture_document>

Respond with XML:
${getSchema('big_picture')}`,
        { sessionId },
      );
      const bigPicture = parseOutput<BigPictureOutput>('big_picture', bpResult.xml);
      await saveStructuredArtifact(sessionId, 'analysis', 'big-picture', 'big_picture', bigPicture);
      importedFileNames.push('big-picture');
      console.log('    Big picture extracted');
    } catch (err) {
      sessionLogger.warn('Failed to parse big picture', { error: String(err) });
    }

    sessionLogger.info('Imported big-picture.md');
  }

  // ── Set session state to shape_ended (ready for execute) ──
  await stateManager.startPhase('shape');
  await stateManager.completePhase('shape');
  await createCheckpoint(sessionId, 'shape', 'ended');

  console.log(`\nImport complete: ${importedFileNames.length} artifacts created`);
  console.log(`Session ${sessionId} is ready for execute phase.`);
  console.log(`\nResume with:\n  bun run src/cli.ts --session ${sessionId}`);

  return { sessionId, importedFiles: importedFileNames };
}

export async function execute(args: string[]): Promise<void> {
  // Parse --from <path>
  let projectDir = '';
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--from' && args[i + 1]) {
      projectDir = args[i + 1];
      break;
    }
  }

  if (!projectDir) {
    console.error('Usage: bun run src/dev.ts import --from <path-to-project-dir>');
    console.error('\nExample:');
    console.error('  bun run src/dev.ts import --from projects/workspace-governance');
    process.exit(1);
  }

  try {
    const { sessionId, importedFiles } = await runImport({ projectDir });
    console.log(`\nSession: ${sessionId}`);
    console.log(`Imported: ${importedFiles.join(', ')}`);
  } catch (err) {
    console.error('Import failed:', err);
    process.exit(1);
  }
}
