/** Browser and Node API. Codes are pseudonymous. No automatic storage or submission. */
export const INVITE: 'the-gauntlet/invite/1';
export const ENTRY: 'the-gauntlet/player/1';
export const COLLECTION: 'the-gauntlet/players/1';
export type Activity =
  | 'speedrunner'
  | 'duelist'
  | 'alchemist'
  | 'outfitter'
  | 'strategist'
  | 'hotshot'
  | 'pathfinder'
  | 'lorekeeper'
  | 'roleplayer'
  | 'completionist'
  | 'builder'
  | 'optimizer'
  | 'rival'
  | 'lifeline'
  | 'host'
  | 'caretaker'
  | 'solver'
  | 'thrill-seeker'
  | 'virtuoso'
  | 'instigator'
  | 'ghost'
  | 'survivor'
  | 'driver'
  | 'coach';
export type Goal = Activity | 'other' | 'unsure';
export type Visit = 'yes' | 'no' | 'unknown';
export type Retry = Visit | 'unavailable';
export type Week = Retry | 'pending';
export type Source = 'game-events' | 'self-report';
export type Rating = 1 | 2 | 3 | 4 | 5 | 6 | 7 | null;
export type Reason =
  | 'learn'
  | 'new'
  | 'next'
  | 'feel'
  | 'people'
  | 'stuck'
  | 'repeat'
  | 'difficulty'
  | 'time'
  | 'enough'
  | 'other'
  | 'skip';
export type LaterReason =
  | 'improve'
  | 'goal'
  | 'discover'
  | 'feel'
  | 'social'
  | 'routine'
  | 'repeat'
  | 'stuck'
  | 'complete'
  | 'time'
  | 'forgot'
  | 'other'
  | 'skip';
export const activities: Readonly<Record<Activity, string>>;
export const other: Record<'other' | 'unsure', string>;
export const choices: Record<Goal, string>;
export const NEW: Record<Visit, string>;
export const endChoice: Record<Retry, string>;
export const returnChoice: Record<Week, string>;
export const sources: readonly Source[];

export interface Binding {
  study: string;
  build: string;
  lock: string;
}
export interface Invitation extends Binding {
  schema: typeof INVITE;
}
export interface Identity {
  token: string;
  profile: Goal;
  firstVisit: Visit;
}
export interface Link extends Invitation, Identity {}
interface ResponseFields extends Binding, Identity {
  schema: typeof ENTRY;
  consent: true;
  again: Retry;
  week: Week;
}
export interface GameRecord extends ResponseFields {
  source: 'game-events';
}
export interface SelfReport extends ResponseFields {
  source: 'self-report';
  secondary: Activity | null;
  after: Goal;
  enjoyment: Rating;
  frustration: Rating;
  intent: Visit;
  reason: Reason;
  weekReason: LaterReason;
}
export type PlayerRecord = GameRecord | SelfReport;
export interface Collection extends Binding {
  schema: typeof COLLECTION;
  players: PlayerRecord[];
}
export type GameEvent =
  | { type: 'start' | 'choice' | 'retry' | 'leave'; ms: number }
  | { type: 'visit'; ms: number; voluntary: boolean };
export interface ObservationWindow {
  /** Actual complete observation since the initial start, in milliseconds. */
  coveredThroughMs: number;
  /** Only true with known access and full observation. */
  followupAvailable: boolean;
}
export interface PlayerSession extends Readonly<Identity> {
  /** The player had a genuine opportunity to start another attempt. */
  offer(ms: number): void;
  /** Called after confirming that a voluntary retry actually began. */
  retry(ms: number): void;
  /** An explicit stop. Before an offer this counts as no opportunity. */
  stop(ms: number): void;
  visit(ms: number, voluntary: boolean): void;
  snapshot(window: Pick<ObservationWindow, 'coveredThroughMs'> & Partial<ObservationWindow>): GameRecord;
  discard(): void;
}
export type StartOptions = { optIn: boolean; build: string } & (
  { link: Link; profile?: never; firstVisit?: never } | { link?: never; profile: Goal; firstVisit: Visit }
);
export function startPlayer(invite: Invitation, options: StartOptions): PlayerSession;
export function gameEntry(
  invite: Invitation,
  input: Identity & ObservationWindow & { optIn: boolean; events: readonly GameEvent[] }
): GameRecord;
export function newPlayerCode(): string;
export function checkInvite(input: unknown): Invitation;
export function pairing(invite: Invitation, link: unknown): Identity;
export function player(row: unknown, invite: Invitation): PlayerRecord;
export function collection(invite: Invitation, payloads: readonly unknown[]): Collection;
export function mergePlayers(invite: Invitation, payloads: readonly unknown[]): PlayerRecord[];
export function suitable(s: unknown): s is string;
export function fingerprint(s: unknown): s is string;
export function valid(ok: unknown, what: string): asserts ok;
export function fields(obj: unknown, keys: readonly string[]): void;
export const definitions: Readonly<Record<string, unknown>>;
export function validateEntry(row: unknown, invite: Invitation, defs: typeof definitions): PlayerRecord;
