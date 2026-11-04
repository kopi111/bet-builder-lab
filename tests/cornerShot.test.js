// Tests for the Corners & SOT page's reader and model.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readMatchStats } from '../js/data/espnMatchStats.js';
import { BETS, atLeast, betCanUse, betLabel, fitCornerShotModel, fitLeagueModels, forecastFixture, replayedWinRate, teamSeasonRecord, testedRecord, walkForwardStudy } from '../js/model/cornerShot.js';

const FIXTURE = { id: '1', date: '2026-08-01T20:00Z', home: 'Athletico-PR', away: 'Grêmio' };

// A team's box score as ESPN sends it.
const boxTeam = (homeAway, displayName, corners, shots) => ({
  homeAway,
  team: { displayName },
  statistics: [{ name: 'wonCorners', displayValue: String(corners) }, { name: 'shotsOnTarget', displayValue: String(shots) }]
});

// A corner line, with the unreliable "team" tag set to whatever the test wants.
const cornerEntry = (period, sentenceTeam, taggedTeam) => ({
  text: `Corner, ${sentenceTeam}. Conceded by Someone.`,
  play: { type: { type: 'corner-awarded' }, period: { number: period }, team: { displayName: taggedTeam } }
});

// A full summary with the given commentary and official corner totals.
const summaryWith = (commentary, homeTotal, awayTotal, homeShots = 5, awayShots = 3) => ({
  boxscore: { teams: [boxTeam('home', 'Athletico Paranaense', homeTotal, homeShots), boxTeam('away', 'Grêmio', awayTotal, awayShots)] },
  commentary: [...commentary, { text: 'Match ends, Athletico Paranaense 1, Gremio 0.' }]
});

test('corners go to the team named in the sentence, not the wrong team tag', () => {
  const stats = readMatchStats(summaryWith([cornerEntry(1, 'Grêmio', 'Athletico Paranaense'), cornerEntry(2, 'Athletico Paranaense', 'Grêmio')], 1, 1), FIXTURE);
  assert.deepEqual(stats.homeCorners, [0, 1]);
  assert.deepEqual(stats.awayCorners, [1, 0]);
  assert.equal(stats.cornersChecked, true);
  assert.equal(stats.homeShots, 5);
});

test('a match whose commentary misses a corner is not trusted', () => {
  assert.equal(readMatchStats(summaryWith([cornerEntry(1, 'Grêmio', 'Grêmio')], 0, 2), FIXTURE).cornersChecked, false);
});

// A commentary line for a shot, with a chosen play type and sentence.
const shotEntry = (period, type, text) => ({ text, play: { type: { type }, period: { number: period } } });

test('shots count per half, including saves ESPN mislabels as blocked', () => {
  const stats = readMatchStats(summaryWith([
    shotEntry(1, 'shot-on-target', 'Attempt saved. Pedro (Athletico Paranaense) right footed shot.'),
    shotEntry(2, 'shot-blocked', 'Attempt saved. Pedro (Athletico Paranaense) header is saved.'),
    shotEntry(2, 'goal', 'Goal! Athletico Paranaense 0, Grêmio 1. Silva (Grêmio) right footed shot.'),
    shotEntry(2, 'shot-blocked', 'Attempt blocked. Pedro (Athletico Paranaense) left footed shot is blocked.')
  ], 0, 0, 2, 1), FIXTURE);
  assert.deepEqual(stats.homeShotsByHalf, [1, 1]);
  assert.deepEqual(stats.awayShotsByHalf, [0, 1]);
  assert.equal(stats.shotsChecked, true);
});

test('a 0-0 total is not treated as checked, since an empty commentary also counts zero', () => {
  const stats = readMatchStats(summaryWith([], 0, 0, 0, 0), FIXTURE);
  assert.equal(stats.cornersChecked, false);
  assert.equal(stats.shotsChecked, false);
});

test('each league gets its own model', () => {
  const models = fitLeagueModels([...season(), ...season().map((match) => ({ ...match, league: 'OTHER', home: `${match.home} B`, away: `${match.away} B` }))]);
  assert.equal(forecastFixture(models.get('TEST'), 'Strong', 'Weak').covered, true);
  assert.equal(forecastFixture(models.get('OTHER'), 'Strong', 'Weak').covered, false);
});

test('the full bet needs corners and SOT from both teams in both halves', () => {
  const fullHouse = BETS.find((bet) => bet.key === 'fullHouse');
  const match = { homeCorners: [2, 2], awayCorners: [2, 2], homeShotsByHalf: [2, 2], awayShotsByHalf: [2, 2] };
  assert.equal(fullHouse.won(match), true);
  assert.equal(fullHouse.won({ ...match, awayShotsByHalf: [2, 1] }), false);
  assert.equal(fullHouse.won({ ...match, homeCorners: [1, 2] }), false);
});

test('bets only count matches whose half split was checked', () => {
  const fullHouse = BETS.find((bet) => bet.key === 'fullHouse');
  const good = season()[0];
  assert.equal(betCanUse(fullHouse, good), true);
  assert.equal(betCanUse(fullHouse, { ...good, shotsChecked: false }), false);
  assert.equal(betCanUse(BETS.find((bet) => bet.key === 'homeShots3'), { ...good, shotsChecked: false, cornersChecked: false }), true);
});

test('a match with no box score gives no record', () => {
  assert.equal(readMatchStats({ commentary: [] }, FIXTURE), undefined);
});

// A short season where "Strong" wins lots of corners and SOT, and "Weak" wins few. Every other game is a mirror fixture.
function season(games = 24) {
  return Array.from({ length: games }, (_, index) => {
    const date = `2026-0${1 + Math.floor(index / 10)}-${String(1 + (index % 10)).padStart(2, '0')}T20:00Z`;
    const strongAtHome = index % 2 === 0;
    const strong = { corners: [4, 5], shots: 7 };
    const weak = { corners: [1, 1], shots: 1 };
    const [home, away] = strongAtHome ? [strong, weak] : [weak, strong];
    return { id: String(index), league: 'TEST', date, home: strongAtHome ? 'Strong' : 'Weak', away: strongAtHome ? 'Weak' : 'Strong',
      homeCorners: home.corners, awayCorners: away.corners, homeShots: home.shots, awayShots: away.shots,
      homeShotsByHalf: [Math.ceil(home.shots / 2), Math.floor(home.shots / 2)], awayShotsByHalf: [Math.ceil(away.shots / 2), Math.floor(away.shots / 2)],
      cornersChecked: true, shotsChecked: true };
  });
}

test('a team that wins more corners gets a higher chance', () => {
  const forecast = forecastFixture(fitCornerShotModel(season()), 'Strong', 'Weak');
  assert.equal(forecast.covered, true);
  assert.ok(forecast.chances.homeBothHalves > forecast.chances.awayBothHalves);
  assert.ok(forecast.chances.homeShots3 > forecast.chances.awayShots3);
});

test('the four-leg bet is never likelier than any of its parts', () => {
  const { chances } = forecastFixture(fitCornerShotModel(season()), 'Strong', 'Weak');
  assert.ok(chances.allFour <= chances.homeBothHalves && chances.allFour <= chances.awayBothHalves);
  assert.ok(chances.fullHouse <= chances.allFour && chances.fullHouse <= chances.shotsEachHalf);
});

test('a team with too few games is not rated', () => {
  assert.equal(forecastFixture(fitCornerShotModel(season()), 'Strong', 'Promoted').covered, false);
});

test('the four-leg bet needs every team and half to reach two', () => {
  const allFour = BETS.find((bet) => bet.key === 'allFour');
  assert.equal(allFour.won({ homeCorners: [2, 2], awayCorners: [2, 3] }), true);
  assert.equal(allFour.won({ homeCorners: [2, 2], awayCorners: [1, 3] }), false);
});

test('atLeast matches a Poisson when there is no extra spread, and wider spread gives more low counts', () => {
  const mean = 3;
  const poisson = 1 - Math.exp(-mean) * (1 + mean);
  assert.ok(Math.abs(atLeast(2, mean, 1) - poisson) < 0.002);
  assert.ok(atLeast(2, mean, 2) < atLeast(2, mean, 1));
});

test('the replay never uses a match to forecast itself or anything before it', () => {
  const games = season();
  const study = walkForwardStudy(games, 12);
  const allFour = study.find((bet) => bet.key === 'allFour');
  assert.equal(allFour.tested, games.length - 12);
  assert.equal(allFour.bands.reduce((sum, band) => sum + band.matches, 0), allFour.tested);
});

test('a thin band borrows from its neighbours to reach enough games', () => {
  const betStudy = { bands: [{ from: 0.2, to: 0.3, matches: 15, wins: 3 }, { from: 0.3, to: 0.4, matches: 5, wins: 2 }, { from: 0.5, to: 0.6, matches: 40, wins: 20 }] };
  assert.deepEqual(testedRecord(betStudy, 0.35), { matches: 20, wins: 5, winRate: 0.25 });
});

test('bet wording uses the real team names', () => {
  assert.equal(betLabel(BETS.find((bet) => bet.key === 'homeShots3'), 'Flamengo', 'Grêmio'), 'Flamengo 3+ SOT');
});

test('a team season record counts that team from its own side, home and away', () => {
  const bet = BETS.find((candidate) => candidate.key === 'homeBothHalves');
  assert.deepEqual(teamSeasonRecord(season(), 'Strong', bet), { wins: 24, matches: 24 });
  assert.deepEqual(teamSeasonRecord(season(), 'Weak', bet), { wins: 0, matches: 24 });
});

test('a bet about both teams has no single team record', () => {
  assert.equal(teamSeasonRecord(season(), 'Strong', BETS.find((candidate) => candidate.key === 'allFour')), undefined);
});

test('a replayed bet compares groups against its own overall win rate', () => {
  assert.equal(replayedWinRate({ tested: 40, bands: [{ wins: 2 }, { wins: 6 }] }), 0.2);
});

test('replay groups cover every pick, lowest chance first', () => {
  const allFour = walkForwardStudy(season(60), 12).find((bet) => bet.key === 'allFour');
  assert.equal(allFour.bands.reduce((sum, band) => sum + band.matches, 0), allFour.tested);
  allFour.bands.forEach((band) => assert.ok(band.from <= band.to));
});
