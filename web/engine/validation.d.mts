import type { Binding, Goal, Source } from './participant.mjs';
import type { BotCounts, Controller, GroupStatus, LIMITS, METHOD } from './forecast.mjs';
export type Estimate = number | null;
export interface Score {
  key: string;
  label: string;
  n: number;
  brier: Estimate;
  delta: Estimate;
  se: Estimate;
  actual: Estimate;
  predicted: Estimate;
}
export interface Sensitivity {
  observed: number;
  low: number;
  high: number;
  /** Zero means tied now. Null means the submitted unknowns cannot erase the difference. */
  minToErase: number | null;
}
export interface Primary extends Score {
  sensitivity: {
    unknown: number;
    vsNative: Sensitivity | null;
    vsHalf: Sensitivity | null;
    vsPooled: Sensitivity | null;
  } | null;
  kind: 'profile' | 'pooled' | 'constant';
  equalProfileError: Estimate;
  profileCount: number;
  calibration: {
    from: number;
    to: number;
    n: number;
    yes: number;
    predicted: Estimate;
    actual: Estimate;
  }[];
}
export interface Outcome {
  n: number;
  yes: number;
  no: number;
}
export interface RatingSummary {
  n: number;
  mean: Estimate;
  counts: number[];
}
export interface Answers {
  n: number;
  enjoyment: RatingSummary;
  frustration: RatingSummary;
  reasons: Record<string, number>;
  weekReasons: Record<string, number>;
  intent: Outcome;
}
export interface People extends Partial<Answers> {
  n: number;
  retry: Outcome;
  later: Outcome;
  week: Record<string, number>;
  immediate: Record<string, number>;
  after?: Record<string, number>;
  secondary?: Record<string, number>;
  known?: number;
  shifted?: number;
  retried?: Answers;
  stopped?: Answers;
  returned?: Answers;
  stayedAway?: Answers;
}
interface Agreement {
  n: number;
  agree: number;
}
export interface Validation extends Binding {
  schema: 'the-gauntlet/validation/1';
  method: typeof METHOD;
  source: Source;
  profile: Goal | null;
  controllers: Controller[];
  limits: typeof LIMITS;
  ready: number;
  flat: string[];
  totals: BotCounts[];
  profiles: (GroupStatus & {
    selected: number;
    people: People;
    predictions: { p: Estimate; brier: Estimate; ifAllOpenStop: Estimate; ifAllOpenRetry: Estimate }[];
  })[];
  records: number;
  sources: Partial<Record<Source, number>>;
  selection: number;
  excluded: number;
  reasons: Record<string, number>;
  people: People;
  linked: { linked: number; again: Agreement; week: Agreement };
  scores: Primary[];
  exploratory: {
    outcome: 'week' | 'enjoyment';
    n: number;
    missing: number;
    train: number;
    test: number;
    ready: boolean;
    scores: (Score & { fit: Record<string, number>; postPlay?: true })[];
  }[];
  interpretation: string[];
}
export function evaluate(
  forecast: unknown,
  inputs: readonly unknown[],
  options?: { source?: Source; profile?: Goal | null }
): Promise<Validation>;
export function tableRows(report: Validation): Record<string, string | number | null>[];
export function trainingCode(token: string): boolean;
