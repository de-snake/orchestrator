/**
 * Session and checkpoint type definitions
 */

export interface SessionState {
  id: string;
  createdAt: string;
  updatedAt: string;
  currentPhase: Phase;
  phases: PhaseRecord[];
}

export type Phase = 'init' | 'question' | 'context' | 'deepQuestion' | 'deepContext'
  | 'shape' | 'execute' | 'usability' | 'synthesize' | 'summarize' | 'verify' | 'complete';

export interface PhaseRecord {
  phase: Phase;
  startedAt: string;
  endedAt?: string;
  status: 'pending' | 'in_progress' | 'completed' | 'failed';
}

export interface Checkpoint {
  id: string;
  sessionId: string;
  phase: Phase | string;
  event: 'started' | 'ended' | string;
  timestamp: string;
  stateSnapshot: SessionState;
}

export interface Artifact {
  id: string;
  sessionId: string;
  type: ArtifactType;
  name: string;
  content: string;
  createdAt: string;
  metadata?: Record<string, string>;
}

export type ArtifactType =
  | 'briefing'
  | 'plan'
  | 'research'
  | 'analysis'
  | 'output'
  | 'intent'
  | 'execution'
  | 'metric'
  | 'log';

export interface LogEntry {
  timestamp: string;
  level: 'debug' | 'info' | 'warn' | 'error';
  source: string;
  message: string;
  data?: Record<string, unknown>;
}
