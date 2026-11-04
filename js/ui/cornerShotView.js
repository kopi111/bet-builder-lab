// "Corners & SOT" page: ranks this week's matches across every covered league for the chosen bet, lists the single legs with a strong
// record, and shows how every bet did when replayed on past matches. Win rates quoted here come from that replay.
import { h, replaceContent, table, badge } from '../util/dom.js';
import { decimalOdds, kickoffText, percent, stampText } from '../util/format.js';
import { CORNER_SHOT_LEAGUES, CORNER_SHOT_UNAVAILABLE } from '../config.js';
import { loadCornerShotFixtures } from '../data/cornerShotFeed.js';
import { BETS, MINIMUM_RECORD_MATCHES, betLabel, betRecord, fitLeagueModels, forecastFixture, replayedWinRate, teamSeasonRecord, testedRecord } from '../model/cornerShot.js';
import { localDateKey } from '../util/time.js';
import { emptyState, errorPanel, kpi, loadingPanel, section } from './components.js';
import { loadStudyFile } from './threeMarketsView.js';

const MATCHES_URL = 'data/corner-shot-matches.json';
const STUDY_URL = 'data/corner-shot-study.json';
const BUILD_COMMAND = 'node tools/corner-shot-data.mjs';
const MAIN_BETS = BETS.filter((bet) => bet.main);
const LEG_BETS = BETS.filter((bet) => !bet.main);
const WIN_RATE_OPTIONS = [0.6, 0.7, 0.8, 0.9];
const ALL_LEAGUES = 'all';
// Long weeks are cut to the strongest matches so the page stays readable.
const MAXIMUM_MATCHES_SHOWN = 25;
const MAXIMUM_LEG_CARDS_SHOWN = 15;
// A match is called "best" when picks like it won at least this many times the league rate, and "weak" below the second figure.
const BEST_LIFT = 1.25;
const WEAK_LIFT = 0.75;
const filters = { betKey: MAIN_BETS[0].key, minimumWinRate: 0.7, scope: undefined, league: ALL_LEAGUES };

// Loads the data, fits one model per league and draws the page.
export async function renderCornerShot(view, parameter, isCurrent) {
  replaceContent(view, loadingPanel('Loading matches from every covered league…'));
  try {
    const [matchFile, study, fixtures] = await Promise.all([loadStudyFile(MATCHES_URL, BUILD_COMMAND), loadStudyFile(STUDY_URL, BUILD_COMMAND), loadCornerShotFixtures()]);
    if (!isCurrent()) return;
    const page = { rows: scoreFixtures(fixtures, fitLeagueModels(matchFile.matches)), study, matches: matchFile.matches };
    // Open on today when there are games today, otherwise on the whole week.
    filters.scope ??= page.rows.some(isToday) ? 'today' : 'week';
    drawPage(view, page);
  } catch (error) {
    if (isCurrent()) replaceContent(view, errorPanel(error, 'Corners & SOT unavailable'));
  }
}

// Adds the model's estimates to each fixture. A league with no saved matches gives a fixture no estimate.
function scoreFixtures(fixtures, models) {
  return fixtures.map((fixture) => {
    const model = models.get(fixture.league);
    return { fixture, forecast: model ? forecastFixture(model, fixture.home, fixture.away) : { covered: false } };
  });
}

const isToday = (row) => localDateKey(row.fixture.kickoff) === localDateKey(new Date());
const studyOf = (study, key) => study.bets.find((bet) => bet.key === key);
const betByKey = (key) => BETS.find((bet) => bet.key === key);
const leagueOf = (code) => CORNER_SHOT_LEAGUES.find((league) => league.code === code);
const leagueName = (code) => `${leagueOf(code).country} · ${leagueOf(code).name}`;
const inChosenLeague = (item) => filters.league === ALL_LEAGUES || (item.fixture?.league ?? item.league) === filters.league;
const inChosenDays = (row) => filters.scope === 'week' || isToday(row);

// Draws every panel, and redraws them whenever a filter changes.
function drawPage(view, page) {
  const redraw = () => drawPage(view, page);
  const inView = page.rows.filter((row) => inChosenDays(row) && inChosenLeague(row));
  const rated = inView.filter((row) => row.forecast.covered);
  replaceContent(view,
    summaryRow(rated, page),
    honestyNote(page.matches),
    filterBar(page.rows, redraw),
    bestMatchesPanel(rated, page.study, redraw),
    highWinRatePanel(rated, page, redraw),
    coverageNote(inView),
    evidenceToggle(page));
}

// The headline figures for the chosen bet.
function summaryRow(rows, { study, matches }) {
  const record = betRecord(matches.filter(inChosenLeague), betByKey(filters.betKey));
  const best = Math.max(0, ...rows.map((row) => row.forecast.chances[filters.betKey]));
  return h('div', { class: 'kpi-row' },
    kpi('Past win rate', percent(record.wins / Math.max(record.matches, 1)), `${record.wins} of ${record.matches} matches`),
    kpi('Best match shown', rows.length ? percent(best) : 'None', rows.length ? `Fair odds ${decimalOdds(1 / best)}` : 'No games in this view'),
    kpi('Matches rated', String(rows.length), filters.scope === 'today' ? 'Today' : 'Next 7 days'),
    kpi('Data updated', stampText(new Date(study.generatedAt)), filters.league === ALL_LEAGUES ? `${CORNER_SHOT_LEAGUES.length} leagues` : leagueName(filters.league)));
}

// Says plainly how far "high win rate" really goes for the main bet.
function honestyNote(matches) {
  const record = betRecord(matches.filter(inChosenLeague), betByKey(MAIN_BETS[0].key));
  return h('p', { class: 'callout callout-warn' },
    `"${MAIN_BETS[0].name}" needs eight things to land together, so it has won only ${percent(record.wins / Math.max(record.matches, 1))} of the time. No match has a high win rate for it. `,
    'For a truly high win rate, use the single legs lower down. There are no bookmaker prices for these markets here, so a high win rate does not mean a good bet: only take a price above the fair odds.');
}

// Today / This week switch and the league dropdown.
function filterBar(rows, redraw) {
  const dayChoice = (scope, text) => h('button', {
    type: 'button',
    class: `chip ${filters.scope === scope ? 'is-active' : ''}`,
    'aria-pressed': String(filters.scope === scope),
    onclick: () => { filters.scope = scope; redraw(); }
  }, text);
  return h('div', { class: 'filter-controls' }, dayChoice('today', 'Today'), dayChoice('week', 'This week'), leagueChooser(rows, redraw));
}

// League dropdown, with how many of this week's games each league has.
function leagueChooser(rows, redraw) {
  const gamesIn = (code) => rows.filter((row) => row.fixture.league === code).length;
  return h('select', { 'aria-label': 'League', onchange: (event) => { filters.league = event.target.value; redraw(); } },
    h('option', { value: ALL_LEAGUES, selected: filters.league === ALL_LEAGUES }, 'All leagues'),
    CORNER_SHOT_LEAGUES.map(({ code }) => h('option', { value: code, selected: filters.league === code }, `${leagueName(code)} (${gamesIn(code)})`)));
}

// Matches ranked for the chosen bet, highest chance first.
function bestMatchesPanel(rows, study, redraw) {
  const betStudy = studyOf(study, filters.betKey);
  const ranked = [...rows].sort((a, b) => b.forecast.chances[filters.betKey] - a.forecast.chances[filters.betKey]);
  return section('Best matches for this bet', 'Highest chance first. "Past picks" is how matches the model rated about the same really did, across all covered leagues.',
    betChooser(redraw),
    ranked.length ? ranked.slice(0, MAXIMUM_MATCHES_SHOWN).map((row) => matchCard(row, betStudy)) : noMatchesMessage(),
    ranked.length > MAXIMUM_MATCHES_SHOWN ? h('p', { class: 'muted small' }, `Showing the top ${MAXIMUM_MATCHES_SHOWN} of ${ranked.length}. Pick a league to see the rest.`) : '');
}

// Buttons for choosing the bet.
function betChooser(redraw) {
  return h('div', { class: 'chip-row' }, MAIN_BETS.map((bet) => h('button', {
    type: 'button',
    class: `chip ${filters.betKey === bet.key ? 'is-active' : ''}`,
    'aria-pressed': String(filters.betKey === bet.key),
    onclick: () => { filters.betKey = bet.key; redraw(); }
  }, bet.name)));
}

// The match's name, league and kick-off, shared by both kinds of card.
function matchHeading(fixture) {
  return h('header', {},
    h('strong', {}, `${fixture.home} v ${fixture.away}`),
    h('span', { class: 'muted small' }, `${leagueName(fixture.league)} · ${kickoffText(fixture.kickoff)}`));
}

// One match: its chance, fair odds, past record and the counts we expect in each half.
function matchCard({ fixture, forecast }, betStudy) {
  const chance = forecast.chances[betStudy.key];
  const record = testedRecord(betStudy, chance);
  const rating = matchRating(record, replayedWinRate(betStudy));
  return h('article', { class: `corner-card ${rating.tone === 'good' ? 'is-best' : ''}` },
    matchHeading(fixture),
    h('div', { class: 'corner-numbers' },
      h('span', { class: 'corner-chance' }, percent(chance, 1)),
      h('span', {}, 'Fair odds ', h('strong', { class: 'mono' }, decimalOdds(1 / chance))),
      badge(rating.text, rating.tone)),
    h('p', { class: 'small muted' }, recordText(record)),
    h('p', { class: 'small muted' }, expectedCountsText(forecast.expected)));
}

// Compares past picks at this level with all replayed picks for the bet.
function matchRating(record, rate) {
  if (record.matches < MINIMUM_RECORD_MATCHES) return { text: 'Too few past games', tone: 'neutral' };
  if (record.winRate >= rate * BEST_LIFT) return { text: 'Best for this bet', tone: 'good' };
  if (record.winRate <= rate * WEAK_LIFT) return { text: 'Weak for this bet', tone: 'bad' };
  return { text: 'About average', tone: 'neutral' };
}

function recordText(record) {
  return `Past picks at this level won ${percent(record.winRate, 0)} (${record.wins} of ${record.matches}).`;
}

function expectedCountsText(expected) {
  const pair = (home, away) => `${home.toFixed(1)}–${away.toFixed(1)}`;
  return `Expected 1st half: corners ${pair(expected.homeFirst, expected.awayFirst)}, SOT ${pair(expected.homeShotsFirst, expected.awayShotsFirst)}. 2nd half: corners ${pair(expected.homeSecond, expected.awaySecond)}, SOT ${pair(expected.homeShotsSecond, expected.awayShotsSecond)}.`;
}

// Single legs in each match that clear the chosen win rate, both on the model's number and on the past record.
function highWinRatePanel(rows, { study, matches }, redraw) {
  const cards = rows.map((row) => ({ row, legs: strongLegs(row, study) })).filter(({ legs }) => legs.length)
    .sort((a, b) => b.legs.length - a.legs.length);
  return section('High win rate legs', '"Similar picks" means matches across the covered leagues that the model rated about the same, not this team. The team\'s own season record sits beside it: when the two disagree, be careful. High win rates usually come with very short prices.',
    winRateChooser(redraw),
    cards.length ? cards.slice(0, MAXIMUM_LEG_CARDS_SHOWN).map((card) => legCard(card, matches)) : emptyState('No legs at this win rate', 'Try a lower win rate, or switch to This week.'),
    cards.length > MAXIMUM_LEG_CARDS_SHOWN ? h('p', { class: 'muted small' }, `Showing ${MAXIMUM_LEG_CARDS_SHOWN} of ${cards.length} matches. Pick a league to see the rest.`) : '');
}

// Dropdown for the lowest win rate to show.
function winRateChooser(redraw) {
  return h('div', { class: 'filter-controls' }, h('label', { class: 'field' }, 'Show win rate of at least',
    h('select', { onchange: (event) => { filters.minimumWinRate = Number(event.target.value); redraw(); } },
      WIN_RATE_OPTIONS.map((rate) => h('option', { value: rate, selected: rate === filters.minimumWinRate }, percent(rate, 0))))));
}

// Finds the qualifying legs for one match, strongest record first.
function strongLegs({ forecast }, study) {
  return LEG_BETS.map((bet) => {
    const chance = forecast.chances[bet.key];
    return { bet, chance, record: testedRecord(studyOf(study, bet.key), chance) };
  }).filter(({ chance, record }) => chance >= filters.minimumWinRate && record.winRate >= filters.minimumWinRate && record.matches >= MINIMUM_RECORD_MATCHES)
    .sort((a, b) => b.record.winRate - a.record.winRate);
}

// One match with its strong legs listed.
function legCard({ row: { fixture }, legs }, matches) {
  const leagueMatches = matches.filter((match) => match.league === fixture.league);
  return h('article', { class: 'corner-card' },
    matchHeading(fixture),
    h('ul', { class: 'corner-legs' }, legs.map(({ bet, chance, record }) => h('li', {},
      h('span', {}, betLabel(bet, fixture.home, fixture.away)),
      h('span', { class: 'muted' }, legEvidenceText(bet, fixture, chance, record, leagueMatches))))));
}

// The evidence line for one leg: similar picks, the team's own season where there is one team, and the fair odds.
function legEvidenceText(bet, fixture, chance, record, leagueMatches) {
  const team = bet.side === 'home' ? fixture.home : fixture.away;
  const own = teamSeasonRecord(leagueMatches, team, bet);
  const ownText = own ? ` · ${team} this season ${own.wins} of ${own.matches}` : '';
  return `Similar picks won ${percent(record.winRate, 0)} (${record.wins} of ${record.matches})${ownText} · Fair odds ${decimalOdds(1 / chance)}`;
}

function noMatchesMessage() {
  return emptyState('No matches in this view', 'No rated games left to kick off here. Switch to This week or All leagues.');
}

// Explains anything left out: fixtures with too little history, and leagues with no usable data.
function coverageNote(rows) {
  const unrated = rows.filter((row) => !row.forecast.covered);
  return h('p', { class: 'muted small' },
    unrated.length ? `Not rated, too few checked games: ${unrated.map(({ fixture }) => `${fixture.home} v ${fixture.away}`).join(', ')}. ` : '',
    `Not covered, because ESPN publishes no corner-by-corner commentary for them: ${CORNER_SHOT_UNAVAILABLE.join(', ')}.`);
}

// The full replay results, tucked behind a toggle.
function evidenceToggle({ study, matches }) {
  return h('details', { class: 'research-toggle' }, h('summary', {}, 'Show the research behind these numbers'),
    section('How each bet did on past matches', 'Each match was forecast only from earlier games in its league. "Better than average" compares the model with simply using the league\'s rate every time; a figure near zero means the model adds little.',
      table(['Bet', 'Past win rate', 'Matches', 'Replayed', 'Better than average'], study.bets.map(evidenceRow))),
    section('Data by league', 'Half-by-half figures use only matches whose commentary adds up exactly to the official totals. ESPN\'s commentary is incomplete before about July 2026, so earlier matches mostly drop out.',
      table(['League', 'Matches', 'Corners checked', 'SOT checked', MAIN_BETS[0].name], CORNER_SHOT_LEAGUES.map((league) => leagueRow(league, matches)))));
}

function evidenceRow(betStudy) {
  const improvement = 1 - betStudy.modelError / betStudy.averageError;
  return [betStudy.name, percent(betStudy.leagueWins / Math.max(betStudy.leagueMatches, 1)), String(betStudy.leagueMatches), String(betStudy.tested), Number.isFinite(improvement) ? percent(improvement) : 'n/a'];
}

function leagueRow(league, matches) {
  const games = matches.filter((match) => match.league === league.code);
  const record = betRecord(games, MAIN_BETS[0]);
  return [leagueName(league.code), String(games.length), String(games.filter((game) => game.cornersChecked).length), String(games.filter((game) => game.shotsChecked).length), `${record.wins} of ${record.matches}`];
}
