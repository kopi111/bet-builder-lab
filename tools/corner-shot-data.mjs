// Downloads finished matches from ESPN for every Corners & SOT league, reads corners and shots on target per half from each,
// and writes the two files the page uses. Matches already in the file are not downloaded again, so re-runs are quick.
// Usage: node tools/corner-shot-data.mjs
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CORNER_SHOT_LEAGUES } from '../js/config.js';
import { readMatchStats } from '../js/data/espnMatchStats.js';
import { walkForwardStudy } from '../js/model/cornerShot.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MATCHES_FILE = path.join(ROOT, 'data/corner-shot-matches.json');
const STUDY_FILE = path.join(ROOT, 'data/corner-shot-study.json');
const ESPN_SOCCER = 'https://site.api.espn.com/apis/site/v2/sports/soccer';
const DAY_MS = 86400000;
// Look back a few days from where the last scan ended, to catch matches that finished late or were rescheduled.
const OVERLAP_DAYS = 4;
// ESPN's feed is free and it refused us at 8 requests at a time, so go one at a time with a pause between requests.
const PAUSE_BETWEEN_REQUESTS_MS = 400;
const RETRIES = 3;
const REFUSED_STATUSES = new Set([403, 429]);
// A league needs this many checked matches before its forecasts are scored.
const FIRST_TESTED_AFTER = 30;

// Raised when ESPN refuses a request, so the run stops at once instead of pushing on.
class FeedRefusedError extends Error {}

// Bring each league up to date in turn. Whatever was finished is saved even if ESPN stops the run part-way.
const { matches: savedMatches, scannedTo } = await readSavedFile();
const matches = [...savedMatches];
let refused = false;
for (const league of CORNER_SHOT_LEAGUES) {
  try {
    const fresh = await updateLeague(league, matches, scannedTo);
    console.log(`${league.country} ${league.name}: ${fresh} new`);
  } catch (error) {
    if (!(error instanceof FeedRefusedError)) throw error;
    console.warn(`ESPN refused a request during ${league.name} (${error.message}). Stopping; run again later to carry on from here.`);
    refused = true;
    break;
  }
}
await writeFiles(matches.sort((a, b) => a.date.localeCompare(b.date)), scannedTo);
console.log(`${matches.length} matches saved.${refused ? ' Not finished: ESPN refused requests.' : ''}`);
// Tell the caller the data is incomplete, without losing what was saved.
if (refused) process.exitCode = 2;

// Reads what is already saved. An absent file just means this is the first run.
async function readSavedFile() {
  try {
    const saved = JSON.parse(await fs.readFile(MATCHES_FILE, 'utf8'));
    return { matches: saved.matches, scannedTo: saved.scannedTo || {} };
  } catch (error) {
    if (error.code === 'ENOENT') return { matches: [], scannedTo: {} };
    throw error;
  }
}

// Scans one league's days in order, adding unseen finished matches. "scannedTo" moves forward only after a whole day is safely read,
// so a refused or failed request can never leave a gap that later runs skip over.
async function updateLeague(league, matches, scannedTo) {
  const known = new Set(matches.map((match) => match.id));
  let added = 0;
  for (const day of daysToScan(league, scannedTo)) {
    const scoreboard = await fetchJson(`${ESPN_SOCCER}/${league.espnSlug}/scoreboard?dates=${compactDate(day)}`);
    const finished = (scoreboard.events || []).filter((event) => event.status?.type?.completed && !known.has(event.id));
    for (const event of finished) {
      const record = readMatchStats(await fetchJson(`${ESPN_SOCCER}/${league.espnSlug}/summary?event=${event.id}`), fixtureOf(league, event));
      known.add(event.id);
      if (!record) continue;
      matches.push(record);
      added += 1;
    }
    scannedTo[league.code] = day;
  }
  return added;
}

// The days still to read: from just before the last scan's end (or the season start) up to today.
function daysToScan(league, scannedTo) {
  const lastScan = scannedTo[league.code];
  const start = lastScan ? new Date(lastScan).getTime() - OVERLAP_DAYS * DAY_MS : new Date(league.seasonStart).getTime();
  const days = [];
  for (let time = start; time <= Date.now(); time += DAY_MS) days.push(new Date(time).toISOString().slice(0, 10));
  return days;
}

// ESPN wants dates as YYYYMMDD.
function compactDate(day) {
  return day.replaceAll('-', '');
}

// The basic facts of a match, with team names as the fixture feed spells them so the page can join the two.
function fixtureOf(league, event) {
  const teamOn = (side) => event.competitions[0].competitors.find((team) => team.homeAway === side).team.displayName;
  return { id: event.id, league: league.code, date: event.date, home: teamOn('home'), away: teamOn('away') };
}

// Fetches JSON after a short pause, trying again if the network fails. A refusal is never retried: it stops the run.
async function fetchJson(url) {
  let lastError;
  for (let attempt = 1; attempt <= RETRIES; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, PAUSE_BETWEEN_REQUESTS_MS * attempt));
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(30000) });
      if (REFUSED_STATUSES.has(response.status)) throw new FeedRefusedError(`HTTP ${response.status}`);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return await response.json();
    } catch (error) {
      if (error instanceof FeedRefusedError) throw error;
      lastError = error;
    }
  }
  throw lastError;
}

// Saves the matches, then replays them to produce the evidence shown on the page.
async function writeFiles(matches, scannedTo) {
  const generatedAt = new Date().toISOString();
  await fs.writeFile(MATCHES_FILE, `${JSON.stringify({ generatedAt, scannedTo, matches })}\n`);
  await fs.writeFile(STUDY_FILE, `${JSON.stringify({ generatedAt, bets: walkForwardStudy(matches, FIRST_TESTED_AFTER) }, null, 1)}\n`);
}
