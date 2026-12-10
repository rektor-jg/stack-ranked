export const SUBJECT_TYPES = [
  'company',
  'product',
  'technology',
  'concept',
  'habit',
  'object',
  'place',
  'event',
] as const;
export type SubjectType = (typeof SUBJECT_TYPES)[number];

export const DECISIONS = [
  'Promoted',
  'Retained',
  'Lateral Move',
  'Performance Improvement Plan',
  'Promoted to Legacy',
] as const;
export type Decision = (typeof DECISIONS)[number];

export const RATING_LABELS: Record<number, string> = {
  5: 'Redefines Expectations',
  4: 'Exceeds Expectations',
  3: 'Meets Expectations',
  2: 'Needs Improvement',
  1: 'Unsatisfactory',
};

export interface Source {
  id: number;
  url: string;
  title: string;
  domain: string;
}

export interface Fact {
  id: string; // "F1"
  date: string; // "2026-04" or "2026-04-28"
  text: string;
  sourceIds: number[];
}

export interface Competency {
  name: string;
  score: number; // 1-5
  comment: string;
}

export interface Achievement {
  text: string;
  factIds: string[];
  sourceIds: number[];
  /** Set by the HR Compliance pass when the claim isn't backed by its cited fact. */
  redacted?: boolean;
  redactionNote?: string;
}

export interface ReviewBody {
  jobTitle: string;
  department: string;
  manager: string;
  rating: number; // 1-5
  competencies: Competency[];
  achievements: Achievement[];
  development: string[];
  managerComment: string;
  goals: string[];
  decision: Decision;
  decisionNote: string;
}

export interface ModelReceipt {
  classifier: string;
  research: string | null;
  writer: string;
  compliance: string | null;
}

export interface Review {
  slug: string;
  displayName: string;
  subjectType: SubjectType;
  employeeId: string;
  vibesMode: boolean;
  body: ReviewBody;
  sources: Source[];
  facts: Fact[];
  models: ModelReceipt;
  credits: number;
  durationMs: number;
  requestedVia: 'web' | 'agent' | 'seed';
  requests: number;
  createdAt: string;
}

/** Events streamed (NDJSON) from POST /api/review to the browser. */
export type ReviewEvent =
  | { stage: 'opened'; displayName: string; slug: string; cached: boolean }
  | { stage: 'refused'; reason: string; message: string }
  | { stage: 'source'; source: Source }
  | { stage: 'drafting' }
  | { stage: 'compliance' }
  | { stage: 'done'; review: Review }
  | { stage: 'error'; message: string };
