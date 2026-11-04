// Reads corners per half and shots on target out of one ESPN match summary.
// ESPN's "team" tag on a corner is often wrong, so the team is taken from the sentence itself ("Corner, Palmeiras. Conceded by ...").
// Its commentary can also miss events, so each match is checked against the official box score before its half split is trusted.

const CORNER_PLAY = 'corner-awarded';
const CORNER_SENTENCE = /^Corner,\s*(.+?)\.\s/;
const FINAL_SCORE_SENTENCE = /^Match ends, (.+?) \d+, (.+?) \d+\./;
const HALF_NUMBERS = [1, 2];
// Commentary play types that count as a shot on target. Own goals are left out because the box score does not credit them as shots.
const SHOT_ON_TARGET_PLAYS = new Set(['shot-on-target', 'goal', 'goal---header', 'goal---volley', 'goal---free-kick', 'penalty---scored', 'penalty---saved']);
const NAME_IN_BRACKETS = /\(([^()]+)\)/g;
// ESPN labels some saved shots as "blocked", but the sentence still says what happened.
const SAVED_SENTENCE = /^Attempt saved\b/;

// Turns a summary into one tidy match record. Returns undefined when ESPN published no box score for the match.
export function readMatchStats(summary, fixture) {
  // Find the official team totals, side by side.
  const box = readBoxScore(summary);
  if (!box) return undefined;
  // Count each team's corners in each half from the commentary.
  const names = teamNameLookup(summary);
  const corners = countCornersByHalf(summary.commentary || [], names);
  const shots = countShotsByHalf(summary.commentary || [], names);
  return {
    ...fixture,
    homeCorners: corners.home,
    awayCorners: corners.away,
    homeShots: box.home.shotsOnTarget,
    awayShots: box.away.shotsOnTarget,
    homeShotsByHalf: shots.home,
    awayShotsByHalf: shots.away,
    shotsChecked: bothTeamsAddUp(shots, box.home.shotsOnTarget, box.away.shotsOnTarget),
    // The half split is only trusted when both teams' counts add up to the official totals.
    cornersChecked: bothTeamsAddUp(corners, box.home.corners, box.away.corners)
  };
}

// Reads corners and shots on target for both sides, by home/away rather than by name, because ESPN spells names differently between feeds.
function readBoxScore(summary) {
  const teams = summary.boxscore?.teams || [];
  const home = readTeamTotals(teams.find((team) => team.homeAway === 'home'));
  const away = readTeamTotals(teams.find((team) => team.homeAway === 'away'));
  return home && away ? { home, away } : undefined;
}

// Pulls the two numbers we need from one team's box score. Returns undefined when they are missing.
function readTeamTotals(team) {
  const statistics = Object.fromEntries((team?.statistics || []).map((statistic) => [statistic.name, statistic.displayValue]));
  const corners = Number.parseInt(statistics.wonCorners, 10);
  const shotsOnTarget = Number.parseInt(statistics.shotsOnTarget, 10);
  return Number.isInteger(corners) && Number.isInteger(shotsOnTarget) ? { corners, shotsOnTarget } : undefined;
}

// Builds a lookup from every spelling of a team seen in this match to "home" or "away".
function teamNameLookup(summary) {
  const lookup = new Map();
  // Spellings used by the box score.
  (summary.boxscore?.teams || []).forEach((team) => lookup.set(comparableName(team.team?.displayName), team.homeAway));
  // Spellings used by the commentary: its final-score line always names the home side first.
  (summary.commentary || []).forEach((entry) => {
    const finalScore = FINAL_SCORE_SENTENCE.exec(entry.text || '');
    if (!finalScore) return;
    lookup.set(comparableName(finalScore[1]), 'home');
    lookup.set(comparableName(finalScore[2]), 'away');
  });
  return lookup;
}

// Removes accents and capitals so "Grêmio" and "Gremio" count as the same team.
function comparableName(name = '') {
  return name.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
}

// Goes through the commentary and adds one to [first half, second half] for the team named in each corner sentence.
function countCornersByHalf(commentary, names) {
  const corners = { home: [0, 0], away: [0, 0] };
  commentary.forEach((entry) => {
    const play = entry.play || {};
    // Skip everything that is not a corner, and anything in extra time.
    if (play.type?.type !== CORNER_PLAY || !HALF_NUMBERS.includes(play.period?.number)) return;
    const side = names.get(comparableName(CORNER_SENTENCE.exec(entry.text || '')?.[1]));
    if (side) corners[side][play.period.number - 1] += 1;
  });
  return corners;
}

// Same idea for shots on target. The shooter's team is in brackets: "Attempt saved. Pedro (Flamengo) right footed shot ...".
function countShotsByHalf(commentary, names) {
  const shots = { home: [0, 0], away: [0, 0] };
  commentary.forEach((entry) => {
    const play = entry.play || {};
    const isOnTarget = SHOT_ON_TARGET_PLAYS.has(play.type?.type) || SAVED_SENTENCE.test(entry.text || '');
    if (!isOnTarget || !HALF_NUMBERS.includes(play.period?.number)) return;
    // Take the first bracketed name that is one of the two teams.
    const side = [...(entry.text || '').matchAll(NAME_IN_BRACKETS)].map((found) => names.get(comparableName(found[1]))).find(Boolean);
    if (side) shots[side][play.period.number - 1] += 1;
  });
  return shots;
}

// True when both teams' half counts add up to their official totals.
// A 0-0 total proves nothing, because leagues without play-by-play also count zero, so it does not pass.
function bothTeamsAddUp(counts, homeTotal, awayTotal) {
  if (homeTotal + awayTotal === 0) return false;
  return addsUpTo(counts.home, homeTotal) && addsUpTo(counts.away, awayTotal);
}

// True when a team's two half counts add up to its official total.
function addsUpTo([firstHalf, secondHalf], total) {
  return firstHalf + secondHalf === total;
}
