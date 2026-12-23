// Compile with tsc --strict --noEmit --target ES2022 --module NodeNext tests/types.mts
import {
  startPlayer,
  gameEntry,
  player,
  mergePlayers,
  collection,
  type Goal,
  type PlayerRecord,
} from 'the-gauntlet/players';
import { invitation, verifyForecast, coverage } from 'the-gauntlet/forecast';
import { evaluate, tableRows } from 'the-gauntlet/validation';
import { checkIn } from 'the-gauntlet/check-in';
declare const input: unknown;
const f = await verifyForecast(input);
const invite = invitation(f);
const goal: Goal = coverage(f).ready[0].profile;
const options = { optIn: true, build: f.build, profile: goal, firstVisit: 'yes' } as const;
const session = startPlayer(invite, options);
session.offer(30);
session.retry(40);
const first = session.snapshot({ coveredThroughMs: 42 });
const event = gameEntry(invite, {
  token: first.token,
  profile: goal,
  firstVisit: 'yes',
  optIn: true,
  events: [
    { type: 'start', ms: 0 },
    { type: 'choice', ms: 30 },
    { type: 'retry', ms: 40 },
    { type: 'visit', ms: 86400000, voluntary: true },
  ],
  coveredThroughMs: 604800000,
  followupAvailable: true,
});
const answer: PlayerRecord = player(input, invite);
if (answer.source === 'self-report') answer.enjoyment?.toFixed(1);
const merged = mergePlayers(invite, [event, first, answer]);
const report = await evaluate(f, [collection(invite, merged)], { source: 'game-events', profile: goal });
report.scores[0].brier?.toFixed(4);
tableRows(report);
checkIn(invite).trim();
// @ts-expect-error A missing consent flag must fail type checking.
startPlayer(invite, { profile: goal, firstVisit: 'yes', build: f.build });
// @ts-expect-error A primary goal must be drawn from the supported vocabulary.
startPlayer(invite, { ...options, profile: 'undocumented' });
// @ts-expect-error Mixing source names must fail type checking.
await evaluate(f, merged, { source: 'mixed' });
// @ts-expect-error A later visit needs an explicit choice flag.
session.visit(86400000);
