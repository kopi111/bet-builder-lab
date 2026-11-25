// Builds data/international-matches.json for the Nations League page: every senior men's international since 2016 from the free
// martj42 results file, topped up from ESPN with matches played after that file was last updated.
// Usage: node tools/international-data.mjs
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { internationalName } from '../js/data/nationsLeague.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUTPUT_FILE = path.join(ROOT, 'data/international-matches.json');
const RESULTS_CSV = 'https://raw.githubusercontent.com/martj42/international_results/master/results.csv';
const ESPN_SOCCER = 'https://site.api.espn.com/apis/site/v2/sports/soccer';
// ESPN competitions that European national teams play in between results-file updates.
const ESPN_COMPETITIONS = ['uefa.nations', 'fifa.friendly', 'uefa.euroq', 'fifa.worldq.uefa'];
const FIRST_DATE = '2016-01-01';
const DAY_MS = 86400000;
const PAUSE_BETWEEN_REQUESTS_MS = 300;

const fileMatches = await loadResultsFile();
const fileEnd = fileMatches[fileMatches.length - 1].date;
const known = new Set(fileMatches.flatMap((match) => [match.home, match.away]));
const espnMatches = await loadEspnMatchesAfter(fileEnd);
const unknownNames = [...new Set(espnMatches.flatMap((match) => [match.home, match.away]))].filter((name) => !known.has(name));
const matches = [...fileMatches, ...espnMatches].sort((a, b) => a.date.localeCompare(b.date));

await fs.writeFile(OUTPUT_FILE, JSON.stringify({ builtAt: new Date().toISOString(), resultsFileTo: fileEnd, matches }));
console.log(`${fileMatches.length} matches from the results file (to ${fileEnd}), ${espnMatches.length} added from ESPN.`);
if (unknownNames.length) console.warn(`ESPN names not in the results file (add to ESPN_NAME_ALIASES in js/data/nationsLeague.js if they are real teams): ${unknownNames.join(', ')}`);

// This function downloads the results file and keeps finished matches from FIRST_DATE on.
async function loadResultsFile() {
  const response = await fetch(RESULTS_CSV, { signal: AbortSignal.timeout(60000) });
  if (!response.ok) throw new Error(`Results file: HTTP ${response.status}`);
  const lines = (await response.text()).trim().split('\n').slice(1);
  return lines.map(readCsvLine).filter((match) => match && match.date >= FIRST_DATE);
}

// This function turns one results-file line into a match, or nothing when the score is missing.
function readCsvLine(line) {
  const [date, home, away, homeGoals, awayGoals, tournament, , , neutral] = line.split(',');
  if (homeGoals === 'NA' || awayGoals === 'NA') return undefined;
  return { date, home, away, homeGoals: Number(homeGoals), awayGoals: Number(awayGoals), tournament, neutral: neutral.trim() === 'TRUE' };
}

// This function reads finished matches from ESPN for every day after the results file ends, up to yesterday.
async function loadEspnMatchesAfter(lastDate) {
  const found = new Map();
  for (const day of daysAfter(lastDate)) {
    for (const competition of ESPN_COMPETITIONS) {
      (await fetchEspnDay(competition, day)).forEach((match) => found.set(`${match.date}|${match.home}|${match.away}`, match));
      await new Promise((resolve) => setTimeout(resolve, PAUSE_BETWEEN_REQUESTS_MS));
    }
  }
  return [...found.values()];
}

// This function lists each day from the one after lastDate to yesterday, as YYYYMMDD.
function daysAfter(lastDate) {
  const days = [];
  const yesterday = new Date(Date.now() - DAY_MS).toISOString().slice(0, 10);
  for (let time = Date.parse(lastDate) + DAY_MS; new Date(time).toISOString().slice(0, 10) <= yesterday; time += DAY_MS) {
    days.push(new Date(time).toISOString().slice(0, 10).replaceAll('-', ''));
  }
  return days;
}

// This function fetches one competition's scoreboard for one day and keeps the finished matches.
async function fetchEspnDay(competition, day) {
  const response = await fetch(`${ESPN_SOCCER}/${competition}/scoreboard?dates=${day}`, { signal: AbortSignal.timeout(30000) });
  if (response.status === 403 || response.status === 429) throw new Error(`ESPN refused the request (HTTP ${response.status}); run again later`);
  if (!response.ok) return [];
  const data = await response.json();
  return (data.events || []).map((event) => readEspnEvent(event, data.leagues?.[0]?.name || competition)).filter(Boolean);
}

// This function turns an ESPN event into a match in the results-file shape, or nothing when it is not finished.
function readEspnEvent(event, tournament) {
  const competition = event.competitions?.[0];
  if (competition?.status?.type?.state !== 'post') return undefined;
  const side = (homeAway) => competition.competitors.find((team) => team.homeAway === homeAway);
  const home = side('home');
  const away = side('away');
  return {
    date: event.date.slice(0, 10),
    home: internationalName(home.team.displayName),
    away: internationalName(away.team.displayName),
    homeGoals: Number(home.score),
    awayGoals: Number(away.score),
    tournament,
    neutral: Boolean(competition.neutralSite)
  };
}

