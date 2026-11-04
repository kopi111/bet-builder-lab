// Accumulator page: one ticket mixing matches from different leagues. The best-of-the-best three legs are picked for you
// (strongest historical record, one per match, different leagues first); any other priced pick this week can be added.
import { h, replaceContent, table } from '../util/dom.js';
import { decimalOdds, kickoffText, percent } from '../util/format.js';
import { leagueByCode } from '../config.js';
import { STRONG_HIT_RATE, similarPicks, leagueRating } from '../model/threeMarkets.js';
import { localDateKey } from '../util/time.js';
import { button, emptyState, errorPanel, kpi, loadingPanel, section } from './components.js';
import { STAKING_URL, STUDY_URL, bestPrice, leagueBadge, loadStudyFile, weekPicks } from './threeMarketsView.js';

const MARKETS = ['result', 'btts', 'goals'];
const BOOKMAKER_MARGIN = 1.06;
const MINIMUM_LEGS = 3;
const LARGE_DISAGREEMENT = 0.1;
const ticket = { keys: [], prices: {}, stake: '20', scope: 'week', day: 'all', league: 'all', touched: false };

export async function renderAccumulator(view, parameter, isCurrent) {
  replaceContent(view, loadingPanel('Fitting the model for every league this week…'));
  try {
    const [study, staking, week] = await Promise.all([loadStudyFile(STUDY_URL, 'node tools/three-markets-study.mjs'),
      loadStudyFile(STAKING_URL, 'node tools/strategy-backtest.mjs then python3 tools/staking_study.py'), weekPicks()]);
    if (!isCurrent()) return;
    const legs = rankedLegs(week.rows, study, staking);
    if (!ticket.touched || ticket.keys.some((key) => !inScope(legs).some((leg) => leg.key === key))) ticket.keys = bestOfTheBest(inScope(legs)).map((leg) => leg.key);
    drawPage(view, legs, staking);
  } catch (error) {
    if (isCurrent()) replaceContent(view, errorPanel(error, 'Accumulator unavailable'));
  }
}

// Every 1X2, both-teams-to-score and over/under 2.5 pick this week, with how the same kind of pick did over five seasons.
// Picks without a published price (weekend fixtures early in the week, BTTS always) carry an estimate: fair odds less a typical margin.
function rankedLegs(rows, study, staking) {
  return rows.filter((row) => row.picks && row.covered).flatMap((row) => MARKETS
    .map((market) => ({ market, pick: row.picks[market] }))
    .map(({ market, pick }) => ({
      priced: bestPrice(pick) > 1,
      price: bestPrice(pick) > 1 ? bestPrice(pick) : Math.max(1.01, pick.fairOdds / BOOKMAKER_MARGIN),
      key: `${row.fixture.id}|${market}`,
      row, market, pick,
      history: similarPicks(study, market, pick.probability),
      rating: leagueRating(staking, row.fixture.league).rating,
      bookmakerAgrees: !Number.isFinite(pick.bookmakerFair) || Math.abs(pick.probability - pick.bookmakerFair) <= LARGE_DISAGREEMENT
    })))
    .sort((a, b) => b.history.hitRate - a.history.hitRate || b.pick.probability - a.pick.probability);
}

// Strong picks only, bookmaker roughly agreeing, one per match, a new league each time while there is one.
// Weak leagues are used only when the ticket cannot reach its minimum without them.
function bestOfTheBest(legs) {
  const strong = legs.filter((leg) => leg.history.hitRate >= STRONG_HIT_RATE && leg.bookmakerAgrees);
  const chosen = [];
  const take = (allowRepeatLeague, allowWeakLeague) => strong.forEach((leg) => {
    if (!allowWeakLeague && leg.rating === 'avoid') return;
    if (chosen.length >= MINIMUM_LEGS || chosen.includes(leg) || chosen.some((c) => c.row.fixture.id === leg.row.fixture.id)) return;
    if (!allowRepeatLeague && chosen.some((c) => c.row.fixture.league === leg.row.fixture.league)) return;
    chosen.push(leg);
  });
  take(false, false);
  take(true, false);
  take(false, true);
  take(true, true);
  return chosen;
}

function inScope(legs) {
  const today = localDateKey(new Date());
  return ticket.scope === 'today' ? legs.filter((leg) => localDateKey(leg.row.fixture.kickoff) === today) : legs;
}

function drawPage(view, allLegs, staking) {
  const legs = inScope(allLegs);
  const chosen = ticket.keys.map((key) => legs.find((leg) => leg.key === key)).filter(Boolean);
  const redraw = () => drawPage(view, allLegs, staking);
  replaceContent(view,
    scopeSwitch(allLegs, redraw),
    ticketPanel(chosen, staking, redraw, legs),
    addMorePanel(legs, chosen, staking, redraw));
}

// Today only or the whole week; switching starts a fresh best-of-the-best ticket from those matches.
function scopeSwitch(allLegs, redraw) {
  const choose = (scope) => () => {
    ticket.scope = scope;
    ticket.day = 'all';
    ticket.touched = false;
    ticket.keys = bestOfTheBest(inScope(allLegs)).map((leg) => leg.key);
    redraw();
  };
  const option = (scope, label) => button(label, choose(scope), ticket.scope === scope ? 'primary' : 'ghost', { 'aria-pressed': String(ticket.scope === scope) });
  return h('div', { class: 'scope-switch', role: 'group', 'aria-label': 'Matches from' },
    h('span', { class: 'muted' }, 'Matches from'), option('today', 'Today only'), option('week', 'This week'));
}

function ticketPanel(chosen, staking, redraw, legs) {
  const actions = ticketActions(legs, redraw);
  if (!chosen.length && ticket.touched) return section('Your accumulator', '', emptyState('Ticket is empty', `Add at least ${MINIMUM_LEGS} legs from the list below.`), actions);
  if (!chosen.length) return section('Your accumulator', '', ticket.scope === 'today'
    ? emptyState('No strong picks left today', 'No match still to kick off today has a pick that historically won 60%+. Switch to “This week”.')
    : emptyState('No strong picks this week', 'No pick this week historically won 60%+. Check back mid-week when new fixtures arrive.'));
  const odds = chosen.reduce((total, leg) => total * legPrice(leg), 1);
  const chance = chosen.reduce((total, leg) => total * leg.history.hitRate, 1);
  const stakeInput = h('input', { type: 'number', min: '0', step: '1', inputmode: 'decimal', value: ticket.stake, 'aria-label': 'Stake' });
  const payout = h('strong', { class: 'positive mono acca-payout' });
  const showPayout = () => { payout.textContent = `$${((Number(stakeInput.value) || 0) * odds).toFixed(2)}`; };
  stakeInput.addEventListener('input', () => { ticket.stake = stakeInput.value; showPayout(); });
  showPayout();
  const missing = MINIMUM_LEGS - chosen.length;
  const shortNote = ticket.scope === 'today' && !ticket.touched
    ? `Only ${chosen.length} strong ${chosen.length === 1 ? 'pick' : 'picks'} left today. Add more from the list below, or switch to “This week”.`
    : `Add ${missing} more ${missing === 1 ? 'leg' : 'legs'}: a ticket needs at least ${MINIMUM_LEGS}.`;
  return section('Your accumulator', `Best of the best: the ${MINIMUM_LEGS} strongest picks ${ticket.scope === 'today' ? 'today' : 'this week'}, one per match, from different leagues where possible. Add more below or clear it and build your own; a ticket needs at least ${MINIMUM_LEGS} legs.`,
    missing > 0 ? h('p', { class: 'callout callout-warn' }, shortNote) : '',
    h('div', { class: 'kpi-row' },
      kpi('Legs', String(chosen.length), leagueCount(chosen)),
      kpi('Combined odds', decimalOdds(odds), chosen.every((leg) => leg.priced || ticket.prices[leg.key]) ? 'from the prices below' : '≈ some prices are estimates'),
      kpi('Chance all win', percent(chance, 0), chance < 0.5 ? `about 1 in ${Math.round(1 / chance)}` : 'from past picks like these')),
    h('div', { class: 'acca-stake' },
      h('label', {}, 'Stake ($) ', stakeInput),
      h('span', {}, 'If every leg wins you get back ', payout)),
    table(['Kick-off', 'Selection', 'League', 'Similar picks won', 'Best price', 'Your price', ''], chosen.map((leg) => [
      kickoffText(leg.row.fixture.kickoff),
      h('div', {}, h('strong', {}, leg.pick.label), h('br'), h('a', { class: 'small', href: `#/match/${encodeURIComponent(leg.row.fixture.id)}` }, `${leg.row.fixture.home} v ${leg.row.fixture.away}`)),
      h('div', { class: 'small' }, leagueName(leg), ' ', leagueBadge(staking, leg.row.fixture.league)),
      percent(leg.history.hitRate, 0),
      leg.priced ? h('strong', {}, decimalOdds(leg.price)) : h('span', { class: 'muted', title: 'No bookmaker price published yet: fair odds less a typical margin' }, `≈ ${decimalOdds(leg.price)}`),
      priceInput(leg, redraw),
      button('Remove', () => { removeLeg(leg); redraw(); }, 'ghost')
    ])),
    actions,
    h('p', { class: 'muted small' }, 'Type the price your bookmaker shows in “Your price” and the payout updates. Each extra leg raises the payout but lowers the chance that everything wins. Over five seasons, 3-match tickets of strong picks at the best price came out about even; 5+ match tickets lost about 5%. Check team news before kick-off.'));
}

function ticketActions(legs, redraw) {
  return h('div', { class: 'hero-actions' },
    button('Clear ticket', () => { ticket.keys = []; ticket.prices = {}; ticket.touched = true; redraw(); }, 'ghost'),
    button('Reset to best of the best', () => { ticket.keys = bestOfTheBest(legs).map((leg) => leg.key); ticket.prices = {}; ticket.touched = false; redraw(); }, 'ghost'));
}

function addMorePanel(legs, chosen, staking, redraw) {
  const days = [...new Set(legs.map((leg) => localDateKey(leg.row.fixture.kickoff)))].sort();
  const leagues = [...new Set(legs.map((leg) => leg.row.fixture.league))];
  const daySelect = h('select', { 'aria-label': 'Day' }, h('option', { value: 'all' }, 'All this week'),
    days.map((day) => h('option', { value: day, selected: ticket.day === day }, new Date(`${day}T12:00:00`).toDateString())));
  const leagueSelect = h('select', { 'aria-label': 'Competition' }, h('option', { value: 'all' }, 'All competitions'),
    leagues.map((code) => h('option', { value: code, selected: ticket.league === code }, `${leagueByCode(code).country} · ${leagueByCode(code).name}`)));
  daySelect.addEventListener('change', () => { ticket.day = daySelect.value; redraw(); });
  leagueSelect.addEventListener('change', () => { ticket.league = leagueSelect.value; redraw(); });
  const usedMatches = new Set(chosen.map((leg) => leg.row.fixture.id));
  const options = legs.filter((leg) => !usedMatches.has(leg.row.fixture.id) &&
    (ticket.day === 'all' || localDateKey(leg.row.fixture.kickoff) === ticket.day) &&
    (ticket.league === 'all' || leg.row.fixture.league === ticket.league));
  return section('Add more legs', `Every pick ${ticket.scope === 'today' ? 'today' : 'this week'}, best record first. ★ = the kind of pick that historically won 60%+. ≈ = no bookmaker price yet, estimated. One leg per match.`,
    h('div', { class: 'filter-controls' }, ticket.scope === 'today' ? '' : daySelect, leagueSelect),
    options.length ? table(['Kick-off', 'Selection', 'League', 'Similar picks won', 'Best price', ''], options.map((leg) => [
      kickoffText(leg.row.fixture.kickoff),
      h('div', {}, h('strong', { class: leg.history.hitRate >= STRONG_HIT_RATE ? 'positive' : '' }, `${leg.history.hitRate >= STRONG_HIT_RATE ? '★ ' : ''}${leg.pick.label}`), h('br'), h('small', { class: 'muted' }, `${leg.row.fixture.home} v ${leg.row.fixture.away}`)),
      h('div', { class: 'small' }, leagueName(leg), ' ', leagueBadge(staking, leg.row.fixture.league)),
      percent(leg.history.hitRate, 0),
      leg.priced ? decimalOdds(leg.price) : h('span', { class: 'muted' }, `≈ ${decimalOdds(leg.price)}`),
      button('Add', () => { ticket.keys.push(leg.key); ticket.touched = true; redraw(); }, 'secondary')
    ])) : emptyState('Nothing else to add', 'Try another day or competition.'));
}

function legPrice(leg) {
  const typed = Number(ticket.prices[leg.key]);
  return typed > 1 ? typed : leg.price;
}

// The price the bookmaker app shows for this leg; the payout uses it instead of the listed one.
function priceInput(leg, redraw) {
  const input = h('input', { type: 'number', min: '1.01', step: '0.01', inputmode: 'decimal', class: 'acca-price', value: ticket.prices[leg.key] || '', placeholder: decimalOdds(leg.price), 'aria-label': `Your price for ${leg.pick.label}` });
  input.addEventListener('change', () => { ticket.prices[leg.key] = input.value; redraw(); });
  return input;
}

function removeLeg(leg) {
  ticket.keys = ticket.keys.filter((key) => key !== leg.key);
  ticket.touched = true;
}

function leagueCount(chosen) {
  const count = new Set(chosen.map((leg) => leg.row.fixture.league)).size;
  return `${count} ${count === 1 ? 'league' : 'leagues'}`;
}

function leagueName(leg) {
  const league = leagueByCode(leg.row.fixture.league);
  return `${league.country} · ${league.name}`;
}
