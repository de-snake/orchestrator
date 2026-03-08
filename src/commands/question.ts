/**
 * /question command - Generate clarifying questions and collect answers
 *
 * Wraps the analyst agent. Generates questions, collects interactive answers.
 * Does NOT refine the prompt — that's done by cli.ts via the write command.
 *
 * Usage: bun run src/dev.ts question --session <id>
 */

import { createInterface } from 'readline';
import { readFile } from 'fs/promises';
import { createCheckpoint } from '../core/checkpoint.js';
import { saveStructuredArtifact, loadArtifactAsContext } from '../core/artifact.js';
import { createLogger } from '../core/logger.js';
import { parseOutput, type ClarificationOutput } from '../core/agent-formats.js';
import { questionGenerationPrompt } from '../core/prompt-registry.js';
import { runSpecializedAgent } from '../core/specialized-agent.js';
import { requireSessionArg } from './_shared.js';

/**
 * Format questions + answers into Q&A pairs for prompt refinement
 */
export function formatQAPairs(
  questions: Array<{ id: string; question: string }>,
  answers: Map<string, string>
): string {
  return questions
    .map((q) => `Q: ${q.question}\nA: ${answers.get(q.id) || '(no answer)'}`)
    .join('\n\n');
}

export interface QuestionResult {
  /** Formatted Q&A pairs string, empty if no questions generated */
  qaPairs: string;
  /** Number of questions asked */
  questionCount: number;
}

/**
 * Generate clarifying questions using the analyst agent
 */
export async function generateQuestions(
  prompt: string,
  sessionId: string,
  options?: { contextBriefing?: string }
): Promise<ClarificationOutput> {
  const logger = createLogger({ sessionId, source: 'question' });

  console.log('Generating clarifying questions...');
  logger.info('Generating clarifying questions');
  await createCheckpoint(sessionId, 'question', 'question_generate_started');

  const { result } = await runSpecializedAgent('clarification', questionGenerationPrompt({
    prompt,
    contextBriefing: options?.contextBriefing,
  }), { sessionId, intentForDomainExtraction: prompt });

  const parsed = parseOutput<ClarificationOutput>('clarification', result.xml);
  logger.info('Questions generated', { count: parsed.questions.length });
  await createCheckpoint(sessionId, 'question', 'question_generate_ended');

  return parsed;
}

/**
 * Prompt user for answers interactively
 */
export async function promptForAnswers(
  questions: ClarificationOutput['questions']
): Promise<Map<string, string>> {
  const answers = new Map<string, string>();

  const rl = createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  const ask = (question: string): Promise<string> => {
    return new Promise((resolve) => {
      rl.question(question, (answer) => {
        resolve(answer);
      });
    });
  };

  console.log('\n=== Clarifying Questions ===\n');

  for (const q of questions) {
    console.log(`[${q.id}] ${q.question}`);
    if (q.purpose) {
      console.log(`    (${q.purpose})`);
    }

    const defaultHint = q.defaultAnswer ? ` [${q.defaultAnswer}]` : '';
    const answer = await ask(`Your answer${defaultHint}: `);

    answers.set(q.id, answer || q.defaultAnswer || '');
    console.log('');
  }

  rl.close();
  return answers;
}

/**
 * Load answers from a JSON file.
 * Format: { "q1": "answer1", "q2": "answer2", ... }
 * or: ["answer1", "answer2", ...]
 */
async function loadAnswersFromFile(
  filePath: string,
  questions: ClarificationOutput['questions']
): Promise<Map<string, string>> {
  const raw = await readFile(filePath, 'utf-8');
  const parsed = JSON.parse(raw);
  const answers = new Map<string, string>();

  if (Array.isArray(parsed)) {
    for (let i = 0; i < questions.length; i++) {
      answers.set(questions[i].id, parsed[i] ?? '');
    }
  } else {
    for (const q of questions) {
      answers.set(q.id, parsed[q.id] ?? '');
    }
  }

  return answers;
}

/**
 * Run question phase: generate questions + collect answers
 * Does NOT refine the prompt — cli.ts handles that via write command
 */
export async function runQuestionPhase(
  prompt: string,
  sessionId: string,
  options?: {
    answersFile?: string;
    contextBriefing?: string;
    artifactName?: string;
  }
): Promise<QuestionResult> {
  const logger = createLogger({ sessionId, source: 'question' });
  const artifactName = options?.artifactName ?? 'generated-questions';

  // Generate questions
  const questions = await generateQuestions(prompt, sessionId, {
    contextBriefing: options?.contextBriefing,
  });

  if (questions.questions.length === 0) {
    logger.info('No clarifying questions generated');
    return { qaPairs: '', questionCount: 0 };
  }

  // Save typed output (resumable) — parsedToContext() applied on load
  await saveStructuredArtifact(sessionId, 'analysis', artifactName, 'clarification', questions);

  // Get answers from file, interactively, or pause for non-TTY
  let answers: Map<string, string>;
  if (options?.answersFile) {
    logger.info('Loading answers from file', { path: options.answersFile });
    answers = await loadAnswersFromFile(options.answersFile, questions.questions);
  } else if (!process.stdin.isTTY) {
    // Non-interactive (e.g. running from Claude Code) — print questions and exit
    console.log('\n=== Clarifying Questions ===\n');
    for (const q of questions.questions) {
      console.log(`[${q.id}] ${q.question}`);
      if (q.purpose) console.log(`    (${q.purpose})`);
      console.log('');
    }
    console.log('=== Non-interactive mode ===');
    console.log(`Create answers file and resume:`);
    console.log(`  echo '["answer1", "answer2", ...]' > answers.json`);
    console.log(`  bun run src/cli.ts --session ${sessionId} --answers answers.json`);
    process.exit(0);
  } else {
    answers = await promptForAnswers(questions.questions);
  }

  logger.info('Questions answered', { count: answers.size });

  return {
    qaPairs: formatQAPairs(questions.questions, answers),
    questionCount: questions.questions.length,
  };
}


export async function execute(args: string[]): Promise<void> {
  const sessionId = requireSessionArg(args, 'orchestrator question --session <session_id>');
  const logger = createLogger({ sessionId, source: 'question' });

  try {
    // Load original prompt from artifact
    const originalPrompt = await loadArtifactAsContext(sessionId, 'original-prompt');
    logger.info('Starting question phase', { promptLength: originalPrompt.length });

    // Run question phase (generate + interactive answers)
    const { qaPairs, questionCount } = await runQuestionPhase(originalPrompt, sessionId);

    if (questionCount === 0) {
      console.log('No clarifying questions needed.');
      return;
    }

    // Display Q&A summary
    console.log('\n=== Q&A Summary ===\n');
    console.log(qaPairs);

    console.log('=== Next Steps ===');
    console.log('Prompt refinement will be handled by the orchestrator (cli.ts).');
    console.log(`Or manually: orchestrator write --session ${sessionId} --format refinement`);
  } catch (err) {
    logger.error('Question phase failed', { error: String(err) });
    console.error('Error:', err);
    process.exit(1);
  }
}
