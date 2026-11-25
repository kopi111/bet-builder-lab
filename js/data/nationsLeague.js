// Nations League history: every senior international since 2016 (built by tools/international-data.mjs) in one model, so any two
// countries can be rated against each other. Fixtures come from ESPN via espnFixtures.js.
import { NATIONS_LEAGUE } from '../config.js';
import { matchId, ODDS_FIELDS, STAT_FIELDS } from './matchRecord.js';

const DATA_FILE = 'data/international-matches.json';
// A neutral-venue match is entered twice, once each way round, at half weight each, so it adds no home advantage.
const NEUTRAL_HALF_WEIGHT = 0.5;

// ESPN spellings that differ from the results file.
const ESPN_NAME_ALIASES = {
  'Bosnia-Herzegovina': 'Bosnia and Herzegovina', Czechia: 'Czech Republic', 'Türkiye': 'Turkey', USA: 'United States',
  'Korea Republic': 'South Korea', 'South Korea': 'South Korea', 'Ivory Coast': 'Ivory Coast', "Côte d'Ivoire": 'Ivory Coast',
  'Cape Verde Islands': 'Cape Verde', 'DR Congo': 'DR Congo', 'Congo DR': 'DR Congo', 'Republic of Ireland': 'Republic of Ireland',
  'Chinese Taipei': 'Taiwan', 'China PR': 'China PR', 'IR Iran': 'Iran', 'St. Kitts and Nevis': 'Saint Kitts and Nevis',
  'St. Lucia': 'Saint Lucia', 'St. Vincent and the Grenadines': 'Saint Vincent and the Grenadines', 'Curacao': 'Curaçao', 'Kyrgyz Republic': 'Kyrgyzstan'
};

let historyPromise;

// This function gives the results-file spelling of an ESPN country name.
export function internationalName(espnName) {
  return ESPN_NAME_ALIASES[espnName] || espnName;
}

// This function loads the international history once per session; a failed load is forgotten so a reload can retry.
export function loadNationsLeagueHistory() {
  if (!historyPromise) {
    historyPromise = fetchHistory();
    historyPromise.catch(() => { historyPromise = undefined; });
  }
  return historyPromise;
}

export function forgetNationsLeagueData() {
  historyPromise = undefined;
}

async function fetchHistory() {
  const response = await fetch(DATA_FILE);
  if (!response.ok) throw new Error(`${DATA_FILE} not found. Run: node tools/international-data.mjs`);
  return toNationsLeagueHistory(await response.json());
}

// This function turns the saved international file into the history shape every league model reads.
export function toNationsLeagueHistory(file) {
  return {
    leagueCode: NATIONS_LEAGUE.code,
    matches: file.matches.flatMap(toMatchRecords),
    fetchedAt: new Date(file.builtAt),
    seasons: []
  };
}

// This function gives one match record, or two half-weight mirrored records for a neutral venue.
function toMatchRecords(match) {
  if (!match.neutral) return [record(match, match.home, match.away, match.homeGoals, match.awayGoals, 1)];
  return [
    record(match, match.home, match.away, match.homeGoals, match.awayGoals, NEUTRAL_HALF_WEIGHT),
    record(match, match.away, match.home, match.awayGoals, match.homeGoals, NEUTRAL_HALF_WEIGHT)
  ];
}

// This function builds a match record with goals only; the free international data has no shots, corners, cards or prices.
function record(match, home, away, homeGoals, awayGoals, weight) {
  const kickoff = new Date(`${match.date}T18:00:00Z`);
  const stats = Object.fromEntries(STAT_FIELDS.map((field) => [field, NaN]));
  const noOdds = () => Object.fromEntries(ODDS_FIELDS.map((field) => [field, NaN]));
  return {
    id: matchId(NATIONS_LEAGUE.code, kickoff, home, away),
    league: NATIONS_LEAGUE.code,
    kickoff,
    home,
    away,
    referee: '',
    played: true,
    weight,
    tournament: match.tournament,
    stats: { ...stats, homeGoals, awayGoals },
    odds: { opening: noOdds(), best: noOdds(), closing: noOdds() }
  };
}
