// This script sends the next match day's picks (tickets + Spanish games) to the Strategy Desk Telegram bot.
// Run: node tools/telegram-picks.mjs        (add --dry-run to print the message instead of sending it)
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH || `${process.env.HOME}/projects/IdVerifyReset/tests/e2e/node_modules/playwright`);
const CREDENTIAL_NAMES = ['STRATEGY_DESK_TELEGRAM_BOT_TOKEN', 'STRATEGY_DESK_TELEGRAM_CHAT_ID'];

const PROJECT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE_URL = 'http://127.0.0.1:5350';
const CREDENTIALS_FILE = `${process.env.HOME}/.credentials/all-projects.env`;
const PAGE_WAIT_MS = 180000;
const TELEGRAM_LIMIT = 4000;
const DRY_RUN = process.argv.includes('--dry-run');

await main();

// This function runs the whole job: server up, read picks, send, server down.
async function main() {
  const server = await ensureServerRunning();
  try {
    const picks = await readPicksFromPage();
    const message = formatMessage(picks);
    if (DRY_RUN) console.log(message);
    else await sendToTelegram(message);
    console.log(`${new Date().toISOString()} ${DRY_RUN ? 'printed' : 'sent'} ${picks.tickets.length} tickets, ${picks.spain.length} Spanish games`);
  } finally {
    if (server) server.kill();
  }
}

// This function starts server.js only when nothing is answering on :5350.
async function ensureServerRunning() {
  if (await serverAnswers()) return null;
  const server = spawn(process.execPath, ['server.js'], { cwd: PROJECT_DIR, stdio: 'ignore' });
  for (let tries = 0; tries < 30; tries += 1) {
    await sleep(1000);
    if (await serverAnswers()) return server;
  }
  server.kill();
  throw new Error('server.js did not start on :5350');
}

// This function checks if the app server responds.
async function serverAnswers() {
  try {
    return (await fetch(BASE_URL)).ok;
  } catch {
    return false;
  }
}

// This function opens the 1X2 · BTTS · O2.5 page headless and pulls the tickets and Spanish games out of it.
async function readPicksFromPage() {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
    await page.goto(`${BASE_URL}/#/three`);
    await page.waitForSelector('.three-card', { timeout: PAGE_WAIT_MS });
    return await page.evaluate(collectPicksInBrowser);
  } finally {
    await browser.close();
  }
}

// This function runs inside the page and reads the picks from the screen.
function collectPicksInBrowser() {
  const text = (element, selector) => element.querySelector(selector)?.textContent.trim() || '';
  const ticketSection = document.querySelector('.written-ticket')?.closest('section');
  const heading = ticketSection ? text(ticketSection, 'h2') : 'No strong picks for the next match day';
  const tickets = [...document.querySelectorAll('.written-ticket')].map((ticket) => ({
    title: text(ticket, 'h3'),
    summary: [...ticket.querySelectorAll('.ticket-summary > *')].map((part) => part.textContent.trim()).join(' · '),
    legs: [...ticket.querySelectorAll('tbody tr')].map((row) => {
      const cells = row.querySelectorAll('td');
      return { kickoff: cells[0].textContent.trim(), pick: text(cells[1], 'strong'), match: text(cells[1], 'small'), why: cells[2].textContent.replace(/(Good|Average) league/, '').trim(), price: cells[4].textContent.trim() };
    })
  }));
  const ticketDay = tickets[0]?.legs[0]?.kickoff.split(',').slice(0, 2).join(',') || '';
  const seen = new Set();
  const spain = [...document.querySelectorAll('.three-card')].filter((card) => text(card, 'header small').includes('Spain')).map((card) => ({
    match: text(card, 'header strong'),
    league: text(card, 'header small').replace('Spain · ', ''),
    kickoff: text(card, 'header time'),
    picks: [...card.querySelectorAll('.pick-cell')].map((cell) => ({
      strong: cell.classList.contains('is-strong'),
      label: text(cell, 'strong'),
      probability: parseFloat(cell.textContent.match(/(\d+\.\d)%/)?.[1] || '0'),
      price: cell.textContent.match(/Best ([\d.]+|n\/a)/)?.[1] || 'n/a'
    }))
  })).filter((game) => !seen.has(game.match) && seen.add(game.match) && (!ticketDay || game.kickoff.startsWith(ticketDay)));
  return { heading, tickets, spain };
}

// This function turns the picks into one plain-text Telegram message.
function formatMessage({ heading, tickets, spain }) {
  const lines = [`⚽ Bet Builder Lab — ${heading}`, '', 'TICKETS ($20 each)'];
  tickets.forEach((ticket) => {
    lines.push(`${ticket.title} — ${ticket.summary}`);
    ticket.legs.forEach((leg) => lines.push(`  ${shortTime(leg.kickoff)} ${leg.match}: ${leg.pick} @${leg.price} (${leg.why})`));
  });
  if (!tickets.length) lines.push('No strong priced picks today.');
  lines.push('', '🇪🇸 SPAIN');
  spain.forEach((game) => lines.push(spanishLine(game)));
  if (!spain.length) lines.push('No Spanish games on this day.');
  lines.push('', '★ = that kind of pick won 60%+ before. Backtest: no long-term edge vs the bookmaker. Small stakes, check team news.');
  return lines.join('\n');
}

// This function writes one Spanish game as its most confident pick that has a price.
function spanishLine(game) {
  const priced = game.picks.filter((pick) => pick.price !== 'n/a');
  const best = (priced.length ? priced : game.picks).reduce((a, b) => (b.probability > a.probability ? b : a));
  const mark = best.strong ? '★' : best.probability < 55 ? '(skip)' : '';
  return `${shortTime(game.kickoff)} ${game.match} [${game.league}]: ${best.label} @${best.price} (${best.probability.toFixed(0)}%) ${mark}`.trim();
}

// This function keeps just the time part of a kick-off like "Sat, Nov 28, 03:00 PM".
function shortTime(kickoff) {
  return kickoff.split(',').pop().trim();
}

// This function sends the message to the bot, split into parts if it is too long.
async function sendToTelegram(message) {
  const { STRATEGY_DESK_TELEGRAM_BOT_TOKEN: token, STRATEGY_DESK_TELEGRAM_CHAT_ID: chatId } = readCredentials();
  for (const part of splitMessage(message)) {
    const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text: part })
    });
    const result = await response.json();
    if (!result.ok) throw new Error(`Telegram refused the message: ${result.description}`);
  }
}

// This function reads the bot token and chat id from the environment (GitHub secrets) or the shared credentials file.
function readCredentials() {
  if (CREDENTIAL_NAMES.every((name) => process.env[name])) return process.env;
  const values = Object.fromEntries(readFileSync(CREDENTIALS_FILE, 'utf8').split('\n')
    .filter((line) => line.startsWith('STRATEGY_DESK_TELEGRAM_'))
    .map((line) => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1).trim()]));
  if (!values.STRATEGY_DESK_TELEGRAM_BOT_TOKEN || !values.STRATEGY_DESK_TELEGRAM_CHAT_ID) throw new Error(`Telegram token or chat id missing in ${CREDENTIALS_FILE}`);
  return values;
}

// This function cuts a long message on line breaks so each part fits Telegram's limit.
function splitMessage(message) {
  const parts = [''];
  message.split('\n').forEach((line) => {
    if ((parts.at(-1) + line).length > TELEGRAM_LIMIT) parts.push('');
    parts[parts.length - 1] += `${line}\n`;
  });
  return parts;
}

// This function waits for the given number of milliseconds.
function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
