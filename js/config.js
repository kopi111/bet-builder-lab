export const LEAGUES = [
  { code: 'E0', name: 'Premier League', country: 'England', apiFootballId: 39, espnId: 700 },
  { code: 'E1', name: 'Championship', country: 'England', apiFootballId: 40, espnId: 3914 },
  { code: 'E2', name: 'League One', country: 'England', apiFootballId: 41, espnId: 3915 },
  { code: 'E3', name: 'League Two', country: 'England', apiFootballId: 42, espnId: 3916 },
  { code: 'SP1', name: 'La Liga', country: 'Spain', apiFootballId: 140, espnId: 740 },
  { code: 'SP2', name: 'La Liga 2', country: 'Spain', apiFootballId: 141, espnId: 3921 },
  { code: 'I1', name: 'Serie A', country: 'Italy', apiFootballId: 135, espnId: 730 },
  { code: 'I2', name: 'Serie B', country: 'Italy', apiFootballId: 136, espnId: 3931 },
  { code: 'D1', name: 'Bundesliga', country: 'Germany', apiFootballId: 78, espnId: 720 },
  { code: 'D2', name: '2. Bundesliga', country: 'Germany', apiFootballId: 79, espnId: 3927 },
  { code: 'F1', name: 'Ligue 1', country: 'France', apiFootballId: 61, espnId: 710 },
  { code: 'F2', name: 'Ligue 2', country: 'France', apiFootballId: 62, espnId: 3926 },
  { code: 'N1', name: 'Eredivisie', country: 'Netherlands', apiFootballId: 88, espnId: 725 },
  { code: 'P1', name: 'Primeira Liga', country: 'Portugal', apiFootballId: 94, espnId: 715 },
  { code: 'B1', name: 'Pro League', country: 'Belgium', apiFootballId: 144, espnId: 3901 },
  { code: 'T1', name: 'Süper Lig', country: 'Turkey', apiFootballId: 203, espnId: 3946 },
  { code: 'G1', name: 'Super League', country: 'Greece', apiFootballId: 197, espnId: 3955 },
  { code: 'SC0', name: 'Premiership', country: 'Scotland', apiFootballId: 179, espnId: 735 },
  { code: 'SC1', name: 'Championship', country: 'Scotland', apiFootballId: 180, espnId: 3940 },
  { code: 'SC2', name: 'League One', country: 'Scotland', apiFootballId: 183, espnId: 3941 },
  { code: 'SC3', name: 'League Two', country: 'Scotland', apiFootballId: 184, espnId: 3942 },
  { code: 'CL', name: 'Champions League', country: 'Europe', apiFootballId: 2, pooled: true,
    poolNote: 'Champions League ratings pool the covered top divisions with European results. How strong each league is comes only from the European matches in the data, so cross-league estimates are rough.' },
  { code: 'ECUP', name: 'Carabao Cup & FA Cup', country: 'England', pooled: true, members: ['E0', 'E1', 'E2', 'E3'], espnIds: [3920, 3918],
    poolNote: 'Cup ratings pool the four English divisions. The gap between divisions is learned only from clubs that moved up or down between seasons, so estimates across divisions are rough, and cup rotation (weakened line-ups) is not known to the model.' },
  { code: 'UNL', name: 'Nations League', country: 'Europe', pooled: true, espnId: 2395, modelSettings: { halfLifeDays: 540 },
    poolNote: 'Nations League ratings pool every senior international since 2016 (about 10,500 matches, all countries), with goals only: the free data has no shots, corners, cards or bookmaker prices. Countries play about ten times a year and squads change between camps, so these ratings move slowly and miss call-ups and injuries.' }
];

export const ENGLISH_CUPS = LEAGUES.find((league) => league.code === 'ECUP');
export const NATIONS_LEAGUE = LEAGUES.find((league) => league.code === 'UNL');

// Leagues on the "Corners & SOT" page. ESPN is its only source, so they are kept apart from the football-data leagues above.
// Only leagues whose ESPN commentary was sampled and adds up to the official totals are listed. Commentary before about July 2026 is
// incomplete everywhere, so European seasons start there; Brazil keeps its earlier matches because their full-match SOT still counts.
const EUROPE_SEASON_START = '2026-07-15';
const CALENDAR_YEAR_SEASON_START = '2026-01-15';
export const CORNER_SHOT_LEAGUES = Object.freeze([
  { code: 'E0', name: 'Premier League', country: 'England', espnId: 700, espnSlug: 'eng.1', seasonStart: EUROPE_SEASON_START },
  { code: 'E1', name: 'Championship', country: 'England', espnId: 3914, espnSlug: 'eng.2', seasonStart: EUROPE_SEASON_START },
  { code: 'SP1', name: 'La Liga', country: 'Spain', espnId: 740, espnSlug: 'esp.1', seasonStart: EUROPE_SEASON_START },
  { code: 'I1', name: 'Serie A', country: 'Italy', espnId: 730, espnSlug: 'ita.1', seasonStart: EUROPE_SEASON_START },
  { code: 'D1', name: 'Bundesliga', country: 'Germany', espnId: 720, espnSlug: 'ger.1', seasonStart: EUROPE_SEASON_START },
  { code: 'F1', name: 'Ligue 1', country: 'France', espnId: 710, espnSlug: 'fra.1', seasonStart: EUROPE_SEASON_START },
  { code: 'N1', name: 'Eredivisie', country: 'Netherlands', espnId: 725, espnSlug: 'ned.1', seasonStart: EUROPE_SEASON_START },
  { code: 'P1', name: 'Primeira Liga', country: 'Portugal', espnId: 715, espnSlug: 'por.1', seasonStart: EUROPE_SEASON_START },
  { code: 'BRA', name: 'Série A', country: 'Brazil', espnId: 630, espnSlug: 'bra.1', seasonStart: CALENDAR_YEAR_SEASON_START },
  { code: 'ARG', name: 'Liga Profesional', country: 'Argentina', espnId: 745, espnSlug: 'arg.1', seasonStart: CALENDAR_YEAR_SEASON_START },
  { code: 'COL', name: 'Primera A', country: 'Colombia', espnId: 650, espnSlug: 'col.1', seasonStart: CALENDAR_YEAR_SEASON_START },
  { code: 'CHI', name: 'Primera División', country: 'Chile', espnId: 640, espnSlug: 'chi.1', seasonStart: CALENDAR_YEAR_SEASON_START },
  { code: 'MEX', name: 'Liga MX', country: 'Mexico', espnId: 760, espnSlug: 'mex.1', seasonStart: EUROPE_SEASON_START },
  { code: 'MLS', name: 'MLS', country: 'USA', espnId: 770, espnSlug: 'usa.1', seasonStart: CALENDAR_YEAR_SEASON_START },
  { code: 'AUS', name: 'A-League Men', country: 'Australia', espnId: 3906, espnSlug: 'aus.1', seasonStart: EUROPE_SEASON_START }
]);
// Sampled and rejected: ESPN publishes no corner-by-corner commentary for these, so a half split cannot be worked out.
export const CORNER_SHOT_UNAVAILABLE = Object.freeze(['League One', 'League Two', 'La Liga 2', 'Serie B (Italy)', '2. Bundesliga', 'Ligue 2', 'Belgian Pro League', 'Turkish Süper Lig', 'Greek Super League', 'all Scottish leagues']);

export const CHAMPIONS_LEAGUE = Object.freeze({
  code: 'CL',
  pastSeasonFiles: ['2024-25'],
  footballDataOrgSeasons: [2025, null],
  countryLeagues: {
    ENG: 'E0', ESP: 'SP1', ITA: 'I1', GER: 'D1', DEU: 'D1', FRA: 'F1', MCO: 'F1', MON: 'F1', NED: 'N1', NLD: 'N1',
    POR: 'P1', PRT: 'P1', BEL: 'B1', TUR: 'T1', GRE: 'G1', GRC: 'G1', SCO: 'SC0'
  }
});

export const CUP_COMPETITIONS = [
  { code: 'UEL', name: 'Europa League', apiFootballId: 3 },
  { code: 'UECL', name: 'Conference League', apiFootballId: 848 }
];

export const FEATURED_LEAGUES = ['E0', 'E1', 'SP1', 'I1', 'D1', 'F1', 'CL'];

export const SEASONS_TO_LOAD = 3;

export const DEFAULT_SETTINGS = Object.freeze({
  halfLifeDays: 180,
  shrinkageMatches: 4,
  shotsOnTargetBlend: 0.35,
  dixonColesRho: -0.06,
  simulations: 40000,
  valueThreshold: 0.03,
  minimumTeamMatches: 6
});

export function leagueByCode(code) {
  const league = LEAGUES.find((candidate) => candidate.code === code);
  if (!league) throw new Error(`Unknown league code ${code}`);
  return league;
}

// This function gives the model settings for one league: the user's settings with any league-specific values on top.
// Countries play about ten times a year, so the Nations League keeps older matches longer (540 days won the replay in tools/check-nations-league.mjs).
export function settingsForLeague(code, settings) {
  return { ...settings, ...(leagueByCode(code).modelSettings || {}) };
}

export function seasonCodes(today = new Date(), count = SEASONS_TO_LOAD) {
  const startYear = today.getMonth() >= 6 ? today.getFullYear() : today.getFullYear() - 1;
  return Array.from({ length: count }, (_, index) => seasonCode(startYear - index));
}

function seasonCode(startYear) {
  const twoDigits = (year) => String(year % 100).padStart(2, '0');
  return twoDigits(startYear) + twoDigits(startYear + 1);
}
