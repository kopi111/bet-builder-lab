// Replays every UEFA Nations League match since September 2022: rates countries only on matches before each match day and scores
// the 1X2 and over 2.5 forecasts against the base rate, for a few time-decay half-lives.
// Usage: node tools/check-nations-league.mjs   (needs data/international-matches.json from tools/international-data.mjs)
import fs from 'node:fs/promises';
import { DEFAULT_SETTINGS } from '../js/config.js';
import { toNationsLeagueHistory } from '../js/data/nationsLeague.js';
import { LeagueModel } from '../js/model/leagueModel.js';
import { ScoreMatrix } from '../js/model/scoreMatrix.js';

const TEST_FROM = new Date('2022-09-01');
const HALF_LIVES = [180, 365, 540, 730];

const history = toNationsLeagueHistory(JSON.parse(await fs.readFile(new URL('../data/international-matches.json', import.meta.url))));
const tested = history.matches.filter((match) => match.tournament === 'UEFA Nations League' && match.kickoff >= TEST_FROM && match.weight === 1);
const matchDays = [...new Set(tested.map((match) => match.kickoff.getTime()))];

for (const halfLifeDays of HALF_LIVES) report(halfLifeDays, replay({ ...DEFAULT_SETTINGS, halfLifeDays }));

// This function fits one model per match day and forecasts that day's matches.
function replay(settings) {
  return matchDays.flatMap((time) => {
    const model = LeagueModel.fit(history.matches, new Date(time), settings);
    return tested.filter((match) => match.kickoff.getTime() === time).map((match) => forecast(model, match, settings)).filter(Boolean);
  });
}

// This function gives the 1X2 and over 2.5 chances for one match and what actually happened.
function forecast(model, match, settings) {
  const sample = (team) => model.teamSample(team).matches;
  if (Math.min(sample(match.home), sample(match.away)) < settings.minimumTeamMatches) return undefined;
  const expected = model.goals.table.expected(match.home, match.away);
  const matrix = new ScoreMatrix(expected.home, expected.away, settings.dixonColesRho);
  const { homeGoals, awayGoals } = match.stats;
  return {
    result: [matrix.sumWhere((h, a) => h > a), matrix.sumWhere((h, a) => h === a), matrix.sumWhere((h, a) => h < a)],
    actualResult: homeGoals > awayGoals ? 0 : homeGoals === awayGoals ? 1 : 2,
    over: matrix.sumWhere((h, a) => h + a > 2.5),
    actualOver: homeGoals + awayGoals > 2.5
  };
}

// This function prints log-loss skill against the base rate and how often the favourite and strong picks won.
function report(halfLifeDays, rows) {
  const mix = [0, 1, 2].map((outcome) => rows.filter((r) => r.actualResult === outcome).length / rows.length);
  const overRate = rows.filter((r) => r.actualOver).length / rows.length;
  const loss = (p) => -Math.log(Math.max(p, 1e-9));
  const resultLoss = average(rows, (r) => loss(r.result[r.actualResult]));
  const resultBase = average(rows, (r) => loss(mix[r.actualResult]));
  const overLoss = average(rows, (r) => loss(r.actualOver ? r.over : 1 - r.over));
  const overBase = average(rows, (r) => loss(r.actualOver ? overRate : 1 - overRate));
  const favouriteWon = average(rows, (r) => Number(r.result.indexOf(Math.max(...r.result)) === r.actualResult));
  const strong = rows.filter((r) => Math.max(...r.result) >= 0.7);
  const strongWon = average(strong, (r) => Number(r.result.indexOf(Math.max(...r.result)) === r.actualResult));
  const strongSaid = average(strong, (r) => Math.max(...r.result));
  console.log(`half-life ${halfLifeDays} d: ${rows.length} of ${tested.length} matches | 1X2 skill ${pct(1 - resultLoss / resultBase)} | O2.5 skill ${pct(1 - overLoss / overBase)} | favourite won ${pct(favouriteWon)} | 70%+ picks: ${strong.length}, said ${pct(strongSaid)}, won ${pct(strongWon)}`);
}

function average(rows, valueOf) {
  return rows.reduce((sum, row) => sum + valueOf(row), 0) / rows.length;
}

function pct(value) {
  return `${(100 * value).toFixed(1)}%`;
}
