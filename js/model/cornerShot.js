// Chance of each corners / shots-on-target bet for a fixture, from each team's whole-season record.
// Tested on past matches: splitting teams further by home/away or by half scored worse than this (too few games per split),
// so a team has one attacking and one defending number, and the league's own home/away and half pattern is laid on top.

// How many league-average games are mixed into each team's record, so a few big games cannot swing it.
const PRIOR_MATCHES = 8;
// Teams with fewer games than this get no estimate at all.
export const MINIMUM_TEAM_MATCHES = 6;
// A past record needs this many games before the page quotes it as evidence.
export const MINIMUM_RECORD_MATCHES = 20;
// Past picks are split into up to this many equal groups, from lowest model chance to highest, so a rare bet still gets useful groups.
const MAXIMUM_BANDS = 5;
const CORNER_LEGS = {
  homeFirst: (match) => match.homeCorners[0],
  homeSecond: (match) => match.homeCorners[1],
  awayFirst: (match) => match.awayCorners[0],
  awaySecond: (match) => match.awayCorners[1]
};
const SHOT_LEGS = { homeShots: (match) => match.homeShots, awayShots: (match) => match.awayShots };
const HALF_SHOT_LEGS = {
  homeShotsFirst: (match) => match.homeShotsByHalf[0],
  homeShotsSecond: (match) => match.homeShotsByHalf[1],
  awayShotsFirst: (match) => match.awayShotsByHalf[0],
  awayShotsSecond: (match) => match.awayShotsByHalf[1]
};

// True when both teams won 2+ corners in that half (index 0 = first half, 1 = second half).
const bothTeamsInHalf = (match, half) => match.homeCorners[half] >= 2 && match.awayCorners[half] >= 2;
const bothTeamsShots = (match, count) => match.homeShots >= count && match.awayShots >= count;
const everyTeamEveryHalf = (match) => bothTeamsInHalf(match, 0) && bothTeamsInHalf(match, 1);
const totalInHalf = (match, half) => match.homeCorners[half] + match.awayCorners[half] >= 2;
const shotsInBothHalves = (halves) => halves.every((count) => count >= 2);
const everyTeamShotsEveryHalf = (match) => shotsInBothHalves(match.homeShotsByHalf) && shotsInBothHalves(match.awayShotsByHalf);
const allCornerLegs = (p) => p.homeFirst * p.homeSecond * p.awayFirst * p.awaySecond;
const allShotLegs = (p) => p.homeShotsFirst * p.homeShotsSecond * p.awayShotsFirst * p.awayShotsSecond;

// Every bet the page can show. "chance" estimates it for a fixture from the leg chances, "won" settles it on a finished match.
// "usesCorners" and "usesHalfShots" mark bets that need a checked half split of that stat; the rest can use every match.
// "side" and "teamWon" appear on bets about one team, and settle the bet from that team's own corners and shots.
export const BETS = [
  { key: 'fullHouse', name: 'Each team 2+ corners and 2+ SOT in each half', usesCorners: true, usesHalfShots: true, main: true,
    chance: (p) => allCornerLegs(p) * allShotLegs(p), won: (match) => everyTeamEveryHalf(match) && everyTeamShotsEveryHalf(match) },
  { key: 'allFour', name: 'Each team 2+ corners in each half', usesCorners: true, main: true,
    chance: allCornerLegs, won: everyTeamEveryHalf },
  { key: 'shotsEachHalf', name: 'Each team 2+ SOT in each half', usesHalfShots: true, main: true,
    chance: allShotLegs, won: everyTeamShotsEveryHalf },
  { key: 'totalEachHalf', name: 'Match total 2+ corners in each half', usesCorners: true,
    chance: (p) => p.totalFirst * p.totalSecond, won: (match) => totalInHalf(match, 0) && totalInHalf(match, 1) },
  { key: 'homeFirst', side: 'home', teamWon: (team) => team.corners[0] >= 2, name: 'Home team 2+ corners in the 1st half', usesCorners: true,
    chance: (p) => p.homeFirst, won: (match) => match.homeCorners[0] >= 2 },
  { key: 'homeSecond', side: 'home', teamWon: (team) => team.corners[1] >= 2, name: 'Home team 2+ corners in the 2nd half', usesCorners: true,
    chance: (p) => p.homeSecond, won: (match) => match.homeCorners[1] >= 2 },
  { key: 'awayFirst', side: 'away', teamWon: (team) => team.corners[0] >= 2, name: 'Away team 2+ corners in the 1st half', usesCorners: true,
    chance: (p) => p.awayFirst, won: (match) => match.awayCorners[0] >= 2 },
  { key: 'awaySecond', side: 'away', teamWon: (team) => team.corners[1] >= 2, name: 'Away team 2+ corners in the 2nd half', usesCorners: true,
    chance: (p) => p.awaySecond, won: (match) => match.awayCorners[1] >= 2 },
  { key: 'homeBothHalves', side: 'home', teamWon: (team) => team.corners.every((count) => count >= 2), name: 'Home team 2+ corners in both halves', usesCorners: true,
    chance: (p) => p.homeFirst * p.homeSecond, won: (match) => match.homeCorners.every((count) => count >= 2) },
  { key: 'awayBothHalves', side: 'away', teamWon: (team) => team.corners.every((count) => count >= 2), name: 'Away team 2+ corners in both halves', usesCorners: true,
    chance: (p) => p.awayFirst * p.awaySecond, won: (match) => match.awayCorners.every((count) => count >= 2) },
  { key: 'bothFirstHalf', name: 'Both teams 2+ corners in the 1st half', usesCorners: true,
    chance: (p) => p.homeFirst * p.awayFirst, won: (match) => bothTeamsInHalf(match, 0) },
  { key: 'bothSecondHalf', name: 'Both teams 2+ corners in the 2nd half', usesCorners: true,
    chance: (p) => p.homeSecond * p.awaySecond, won: (match) => bothTeamsInHalf(match, 1) },
  { key: 'homeShotsBothHalves', side: 'home', teamWon: (team) => shotsInBothHalves(team.shotsByHalf), name: 'Home team 2+ SOT in both halves', usesHalfShots: true,
    chance: (p) => p.homeShotsFirst * p.homeShotsSecond, won: (match) => shotsInBothHalves(match.homeShotsByHalf) },
  { key: 'awayShotsBothHalves', side: 'away', teamWon: (team) => shotsInBothHalves(team.shotsByHalf), name: 'Away team 2+ SOT in both halves', usesHalfShots: true,
    chance: (p) => p.awayShotsFirst * p.awayShotsSecond, won: (match) => shotsInBothHalves(match.awayShotsByHalf) },
  { key: 'bothShots2', name: 'Both teams 2+ SOT', chance: (p) => p.homeShots2 * p.awayShots2, won: (match) => bothTeamsShots(match, 2) },
  { key: 'bothShots3', name: 'Both teams 3+ SOT', chance: (p) => p.homeShots3 * p.awayShots3, won: (match) => bothTeamsShots(match, 3) },
  { key: 'bothShots4', name: 'Both teams 4+ SOT', chance: (p) => p.homeShots4 * p.awayShots4, won: (match) => bothTeamsShots(match, 4) },
  { key: 'homeShots3', side: 'home', teamWon: (team) => team.shots >= 3, name: 'Home team 3+ SOT', chance: (p) => p.homeShots3, won: (match) => match.homeShots >= 3 },
  { key: 'awayShots3', side: 'away', teamWon: (team) => team.shots >= 3, name: 'Away team 3+ SOT', chance: (p) => p.awayShots3, won: (match) => match.awayShots >= 3 },
  { key: 'homeShots4', side: 'home', teamWon: (team) => team.shots >= 4, name: 'Home team 4+ SOT', chance: (p) => p.homeShots4, won: (match) => match.homeShots >= 4 },
  { key: 'awayShots4', side: 'away', teamWon: (team) => team.shots >= 4, name: 'Away team 4+ SOT', chance: (p) => p.awayShots4, won: (match) => match.awayShots >= 4 }
];

// True when a match's data can settle this bet.
export function betCanUse(bet, match) {
  return (!bet.usesCorners || match.cornersChecked) && (!bet.usesHalfShots || match.shotsChecked);
}

// How often the bet won across the given matches, counting only those that can settle it.
export function betRecord(matches, bet) {
  const usable = matches.filter((match) => betCanUse(bet, match));
  return { wins: usable.filter(bet.won).length, matches: usable.length };
}

// Puts the real team names into a bet's wording.
export function betLabel(bet, home, away) {
  return bet.name.replace('Home team', home).replace('Away team', away);
}

// How often this team itself landed a single-team bet this season, home and away together.
// Returns undefined for bets about both teams, which have no one team's record to quote.
export function teamSeasonRecord(matches, team, bet) {
  if (!bet.teamWon) return undefined;
  // Keep this team's matches, leaving out unchecked half splits when the bet needs them.
  const played = matches.filter((match) => (match.home === team || match.away === team) && betCanUse(bet, match));
  // Read each match from this team's side, whichever end of the fixture they were.
  const wins = played.filter((match) => bet.teamWon(match.home === team
    ? { corners: match.homeCorners, shots: match.homeShots, shotsByHalf: match.homeShotsByHalf }
    : { corners: match.awayCorners, shots: match.awayShots, shotsByHalf: match.awayShotsByHalf })).length;
  return { wins, matches: played.length };
}

// One fitted model per league, because leagues differ and teams only meet within their own league.
export function fitLeagueModels(matches) {
  return new Map([...matchesByLeague(matches)].map(([league, games]) => [league, fitCornerShotModel(games)]));
}

// Splits a list of matches by league.
function matchesByLeague(matches) {
  const leagues = new Map();
  matches.forEach((match) => {
    if (!leagues.has(match.league)) leagues.set(match.league, []);
    leagues.get(match.league).push(match);
  });
  return leagues;
}

// Learns one league's pattern and each team's record from its finished matches.
export function fitCornerShotModel(matches) {
  const cornerMatches = matches.filter((match) => match.cornersChecked);
  const corners = describeLegs(cornerMatches, CORNER_LEGS);
  const shots = describeLegs(matches, SHOT_LEGS);
  return {
    corners,
    shots,
    halfShots: describeLegs(matches.filter((match) => match.shotsChecked), HALF_SHOT_LEGS),
    cornerRecords: teamRecords(cornerMatches, cornerTotals, corners.homeFirst.mean + corners.homeSecond.mean, corners.awayFirst.mean + corners.awaySecond.mean),
    shotRecords: teamRecords(matches, shotTotals, shots.homeShots.mean, shots.awayShots.mean)
  };
}

// Works out the average and how spread out the counts are for each leg, across all matches.
function describeLegs(matches, legs) {
  return Object.fromEntries(Object.entries(legs).map(([name, read]) => [name, describe(matches.map(read))]));
}

// Average of a list of counts, plus its spread relative to a plain Poisson (1 = Poisson, higher = more big and small games).
function describe(values) {
  const mean = values.reduce((sum, value) => sum + value, 0) / Math.max(values.length, 1);
  const variance = values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / Math.max(values.length, 1);
  return { mean, spread: mean > 0 ? Math.max(1, variance / mean) : 1 };
}

const cornerTotals = (match) => [match.homeCorners[0] + match.homeCorners[1], match.awayCorners[0] + match.awayCorners[1]];
const shotTotals = (match) => [match.homeShots, match.awayShots];

// For each team, adds up what they won and conceded against what an average side would have at that venue.
function teamRecords(matches, totals, homeAverage, awayAverage) {
  const records = new Map();
  const recordOf = (team) => {
    if (!records.has(team)) records.set(team, { matches: 0, won: 0, wonExpected: 0, conceded: 0, concededExpected: 0 });
    return records.get(team);
  };
  matches.forEach((match) => {
    const [home, away] = totals(match);
    addGame(recordOf(match.home), home, homeAverage, away, awayAverage);
    addGame(recordOf(match.away), away, awayAverage, home, homeAverage);
  });
  // A team's strength is how far above the league it runs, each side pulled gently toward average by the prior games.
  const typicalGame = (homeAverage + awayAverage) / 2;
  return new Map([...records].map(([team, record]) => [team, {
    matches: record.matches,
    attack: strength(record.won, record.wonExpected, typicalGame),
    defence: strength(record.conceded, record.concededExpected, typicalGame)
  }]));
}

// Records one game for one team.
function addGame(record, won, wonExpected, conceded, concededExpected) {
  record.matches += 1;
  record.won += won;
  record.wonExpected += wonExpected;
  record.conceded += conceded;
  record.concededExpected += concededExpected;
}

// 1.0 = league average. Above 1 means more than average: more won for attack, more given away for defence.
function strength(observed, expected, typicalGame) {
  const prior = PRIOR_MATCHES * typicalGame;
  return (observed + prior) / (expected + prior);
}

// Estimates every bet for one fixture. Returns covered: false when either team has too few checked games.
export function forecastFixture(model, home, away) {
  // Look up both teams and refuse to guess for sides without enough history.
  const homeCorners = model.cornerRecords.get(home);
  const awayCorners = model.cornerRecords.get(away);
  const homeShots = model.shotRecords.get(home);
  const awayShots = model.shotRecords.get(away);
  if (![homeCorners, awayCorners, homeShots, awayShots].every((record) => record?.matches >= MINIMUM_TEAM_MATCHES)) return { covered: false };
  // Expected count for each leg: league average x this side's attack x the opponent's defence.
  const expected = {
    homeFirst: model.corners.homeFirst.mean * homeCorners.attack * awayCorners.defence,
    homeSecond: model.corners.homeSecond.mean * homeCorners.attack * awayCorners.defence,
    awayFirst: model.corners.awayFirst.mean * awayCorners.attack * homeCorners.defence,
    awaySecond: model.corners.awaySecond.mean * awayCorners.attack * homeCorners.defence,
    homeShots: model.shots.homeShots.mean * homeShots.attack * awayShots.defence,
    awayShots: model.shots.awayShots.mean * awayShots.attack * homeShots.defence,
    homeShotsFirst: model.halfShots.homeShotsFirst.mean * homeShots.attack * awayShots.defence,
    homeShotsSecond: model.halfShots.homeShotsSecond.mean * homeShots.attack * awayShots.defence,
    awayShotsFirst: model.halfShots.awayShotsFirst.mean * awayShots.attack * homeShots.defence,
    awayShotsSecond: model.halfShots.awayShotsSecond.mean * awayShots.attack * homeShots.defence
  };
  // Turn the expected counts into the chance of each leg, then of each bet.
  const legChances = legProbabilities(model, expected);
  return { covered: true, expected, chances: Object.fromEntries(BETS.map((bet) => [bet.key, bet.chance(legChances)])) };
}

// The chance of each single leg landing.
function legProbabilities(model, expected) {
  const corners = (leg) => atLeast(2, expected[leg], model.corners[leg].spread);
  const halfShots = (leg) => atLeast(2, expected[leg], model.halfShots[leg].spread);
  const homeShots = (count) => atLeast(count, expected.homeShots, model.shots.homeShots.spread);
  const awayShots = (count) => atLeast(count, expected.awayShots, model.shots.awayShots.spread);
  return {
    homeFirst: corners('homeFirst'),
    homeSecond: corners('homeSecond'),
    awayFirst: corners('awayFirst'),
    awaySecond: corners('awaySecond'),
    totalFirst: atLeast(2, expected.homeFirst + expected.awayFirst, Math.max(model.corners.homeFirst.spread, model.corners.awayFirst.spread)),
    totalSecond: atLeast(2, expected.homeSecond + expected.awaySecond, Math.max(model.corners.homeSecond.spread, model.corners.awaySecond.spread)),
    homeShotsFirst: halfShots('homeShotsFirst'),
    homeShotsSecond: halfShots('homeShotsSecond'),
    awayShotsFirst: halfShots('awayShotsFirst'),
    awayShotsSecond: halfShots('awayShotsSecond'),
    homeShots2: homeShots(2),
    homeShots3: homeShots(3),
    homeShots4: homeShots(4),
    awayShots2: awayShots(2),
    awayShots3: awayShots(3),
    awayShots4: awayShots(4)
  };
}

// Chance of a count reaching at least "target", allowing for counts that vary more than a plain Poisson (negative binomial).
export function atLeast(target, mean, spread) {
  // With almost no extra spread the formula below divides by nearly zero, so use a slight spread as the floor.
  const safeSpread = Math.max(spread, 1.001);
  const successShare = 1 / safeSpread;
  const shape = mean / (safeSpread - 1);
  // Add up the chance of 0, 1, ... target-1 events, each worked out from the one before, then take the rest.
  let chanceOfCount = successShare ** shape;
  let chanceBelowTarget = 0;
  for (let count = 0; count < target; count += 1) {
    chanceBelowTarget += chanceOfCount;
    chanceOfCount *= ((count + shape) / (count + 1)) * (1 - successShare);
  }
  return 1 - chanceBelowTarget;
}

// Replays each league in date order: each match is forecast only from games before it, then settled, so results are honest.
// Results are pooled across leagues, so a win rate has enough games behind it.
export function walkForwardStudy(matches, firstTestedAfter) {
  const picks = new Map(BETS.map((bet) => [bet.key, []]));
  matchesByLeague(matches).forEach((games) => replayLeague(games, firstTestedAfter, picks));
  return BETS.map((bet) => summariseBet(bet, picks.get(bet.key), matches));
}

// Replays one league, adding its picks to the pooled list.
function replayLeague(games, firstTestedAfter, picks) {
  const ordered = [...games].sort((a, b) => a.date.localeCompare(b.date));
  ordered.forEach((match, index) => {
    const earlier = ordered.slice(0, index);
    // Wait until enough checked games have built up to start testing.
    if (earlier.filter((game) => game.cornersChecked).length < firstTestedAfter) return;
    const forecast = forecastFixture(fitCornerShotModel(earlier), match.home, match.away);
    if (!forecast.covered) return;
    BETS.filter((bet) => betCanUse(bet, match)).forEach((bet) => {
      // Record what the model said, what this league's average said, and what really happened.
      const record = betRecord(earlier, bet);
      picks.get(bet.key).push({ chance: forecast.chances[bet.key], leagueAverage: record.wins / Math.max(record.matches, 1), won: bet.won(match) });
    });
  });
}

// Boils one bet's replayed picks down to its league rate, model score and win rate per chance band.
function summariseBet(bet, picks, matches) {
  const overall = betRecord(matches, bet);
  const squaredError = (read) => picks.reduce((sum, pick) => sum + (read(pick) - Number(pick.won)) ** 2, 0) / Math.max(picks.length, 1);
  return {
    key: bet.key,
    name: bet.name,
    leagueMatches: overall.matches,
    leagueWins: overall.wins,
    tested: picks.length,
    modelError: squaredError((pick) => pick.chance),
    averageError: squaredError((pick) => pick.leagueAverage),
    bands: chanceBands(picks)
  };
}

// Sorts picks by model chance, cuts them into equal groups, and counts how each group really did.
function chanceBands(picks) {
  const sorted = [...picks].sort((a, b) => a.chance - b.chance);
  const bandCount = Math.max(1, Math.min(MAXIMUM_BANDS, Math.floor(sorted.length / MINIMUM_RECORD_MATCHES)));
  return Array.from({ length: bandCount }, (_, index) => {
    const group = sorted.slice(Math.floor((index * sorted.length) / bandCount), Math.floor(((index + 1) * sorted.length) / bandCount));
    return { from: group[0]?.chance ?? 0, to: group[group.length - 1]?.chance ?? 0, matches: group.length, wins: group.filter((pick) => pick.won).length };
  }).filter((band) => band.matches > 0);
}

// How far a chance sits from a band: zero when it falls inside.
function distanceFromBand(band, chance) {
  if (chance < band.from) return band.from - chance;
  return chance > band.to ? chance - band.to : 0;
}

// The win rate of every replayed pick for a bet, the fair number to compare one group against.
export function replayedWinRate(betStudy) {
  const wins = betStudy.bands.reduce((sum, band) => sum + band.wins, 0);
  return wins / Math.max(betStudy.tested, 1);
}

// How past picks at about this chance did. Thin bands borrow from their nearest neighbours until they have enough games.
export function testedRecord(betStudy, chance) {
  const bands = betStudy?.bands || [];
  if (!bands.length) return { matches: 0, wins: 0, winRate: NaN };
  // Start from the band nearest this chance, then widen outward one band at a time.
  const byDistance = [...bands].sort((a, b) => distanceFromBand(a, chance) - distanceFromBand(b, chance));
  let matches = 0;
  let wins = 0;
  for (const band of byDistance) {
    matches += band.matches;
    wins += band.wins;
    if (matches >= MINIMUM_RECORD_MATCHES) break;
  }
  return { matches, wins, winRate: wins / matches };
}
