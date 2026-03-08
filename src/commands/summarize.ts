/**
 * /summarize command - Generate structured documentation from a completed session
 *
 * Creates a summary/ directory inside the session folder with:
 * - README.md - Overview of what was requested and delivered
 * - decisions.md - Key decisions and their reasoning
 * - timeline.md - Chronological flow of work
 * - gaps.md - What wasn't addressed, open questions
 * - modules/*.md - Per-module/component breakdown
 *
 * Usage: bun run src/dev.ts summarize --session <id>
 */

import { sessionExists } from '../core/session.js';
import {
  analyzeSession,
  extractDecisions,
  decomposeIntoModules,
  generateSummary,
  writeSummaryFiles,
} from '../core/summarization/index.js';
import { parseSessionArg } from './_shared.js';

export async function execute(args: string[]): Promise<void> {
  // Parse --session argument
  const sessionId = parseSessionArg(args);

  if (!sessionId) {
    console.error('Usage: summarize --session <id>');
    console.error('');
    console.error('Options:');
    console.error('  --session <id>    Session ID to summarize (required)');
    process.exit(1);
  }

  // Verify session exists
  if (!(await sessionExists(sessionId))) {
    console.error(`Error: Session not found: ${sessionId}`);
    process.exit(1);
  }

  console.log(`\n=== Summarize Session ===\n`);
  console.log(`Session: ${sessionId}\n`);

  try {
    // Phase 1: Analyze session
    console.log('Analyzing session...');
    const analysis = await analyzeSession(sessionId);
    console.log(`  ✓ Found ${analysis.work.artifacts.length} artifacts`);
    console.log(`  ✓ ${analysis.outcomes.deliverables.length} deliverables, ${analysis.outcomes.gaps.length} gaps`);

    // Phase 2: Extract decisions
    console.log('\nExtracting decisions...');
    const decisions = await extractDecisions(sessionId, analysis);
    console.log(`  ✓ Identified ${decisions.length} key decisions`);

    // Phase 3: Decompose into modules
    console.log('\nDecomposing into modules...');
    const modules = await decomposeIntoModules(sessionId, analysis);
    console.log(`  ✓ Created ${modules.length} module summaries`);

    // Phase 4: Generate summary files
    console.log('\nGenerating summary...');
    const files = await generateSummary(sessionId, analysis, decisions, modules);
    console.log(`  ✓ Generated ${4 + files.modules.size} files`);

    // Phase 5: Write files
    console.log('\nWriting files...');
    await writeSummaryFiles(sessionId, files);

    console.log(`\n=== Summary Complete ===\n`);
    console.log(`Summary written to: sessions/${sessionId}/summary/`);
    console.log('');
    console.log('Files created:');
    console.log('  - README.md           Overview: what was requested, what was delivered');
    console.log('  - decisions.md        Key decisions and their reasoning');
    console.log('  - timeline.md         Chronological flow of work');
    console.log('  - gaps.md             What wasn\'t addressed, open questions');
    if (files.modules.size > 0) {
      console.log('  - modules/');
      for (const [name] of files.modules) {
        const fileName = name.toLowerCase().replace(/\s+/g, '-') + '.md';
        console.log(`      ${fileName}`);
      }
    }
  } catch (err) {
    console.error('\nError generating summary:', err);
    process.exit(1);
  }
}

/**
 * Run summarization programmatically (for testing or external callers)
 */
export async function runSummarize(sessionId: string): Promise<{
  analysis: Awaited<ReturnType<typeof analyzeSession>>;
  decisions: Awaited<ReturnType<typeof extractDecisions>>;
  modules: Awaited<ReturnType<typeof decomposeIntoModules>>;
}> {
  const analysis = await analyzeSession(sessionId);
  const decisions = await extractDecisions(sessionId, analysis);
  const modules = await decomposeIntoModules(sessionId, analysis);
  const files = await generateSummary(sessionId, analysis, decisions, modules);
  await writeSummaryFiles(sessionId, files);

  return { analysis, decisions, modules };
}
