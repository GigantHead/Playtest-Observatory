import type { Activity, Binding, Invitation } from './participant.mjs';
export const FORECAST: 'the-gauntlet/forecast/1';
export const METHOD: 'first-free-retry/1';
export const MIN_BOTS: 3;
export const LIMITS: Readonly<{ train: 20; test: 10 }>;
export type Coverage = 'unsupported' | 'absent' | 'thin' | 'ready';
export interface Controller {
  id: string;
  label: string;
  model: string;
  fingerprint: string;
}
export interface BotCounts {
  yes: number;
  no: number;
  open: number;
}
export interface Group {
  profile: Activity;
  supported: boolean;
  n: number;
  outcomes: BotCounts[];
}
export interface GroupStatus extends Group {
  status: Coverage;
}
export interface Forecast extends Binding {
  schema: typeof FORECAST;
  method: typeof METHOD;
  pilot: string;
  engine: string;
  strategy: string;
  browser: string;
  completed: string;
  board: number;
  rosterSeed: number;
  maps: 'shared' | 'varied';
  checks: number;
  profiles: number;
  steps: number;
  controllers: Controller[];
  groups: Group[];
}
export function invitation(f: Forecast): Invitation;
export function profileStatus(group: Group): Coverage;
export function probability(c: BotCounts): number;
export function coverage(f: Forecast): { rows: GroupStatus[]; ready: GroupStatus[]; totals: BotCounts[] };
export function verifyForecast(input: unknown): Promise<Forecast>;
/** Accepts a completed, verified study including all matched fresh visits. */
export function freezeStudy(study: unknown): Promise<Forecast>;
