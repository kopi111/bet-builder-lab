// Upcoming fixtures for the Corners & SOT page, taken from the same ESPN scoreboard as the Fixtures page.
import { CORNER_SHOT_LEAGUES } from '../config.js';
import { fetchUpcomingEvents } from './espnFixtures.js';

const LEAGUE_CODE_BY_ESPN_ID = new Map(CORNER_SHOT_LEAGUES.map((league) => [String(league.espnId), league.code]));

// These leagues' matches over the next week that have not kicked off yet, soonest first, each tagged with its league code.
export async function loadCornerShotFixtures() {
  const events = await fetchUpcomingEvents();
  return events
    .filter((event) => LEAGUE_CODE_BY_ESPN_ID.has(event.espnLeagueId) && event.state === 'pre')
    .map((event) => ({ ...event, league: LEAGUE_CODE_BY_ESPN_ID.get(event.espnLeagueId) }))
    .sort((a, b) => a.kickoff - b.kickoff);
}
