// Poster en anmeldelse som review på en GitHub-PR, med en kommentar på riktig fil og linje per funn.
//
//   npm run github -- --fra resultater/<mappe>/212-1.json --repo eier/repo --pr 7 [--torr]
//
// --torr viser hva som ville blitt sendt, uten å sende. Trenger GITHUB_TOKEN i .env eller miljøet.
// Dommen blir review-status: slem → REQUEST_CHANGES, snill → APPROVE, sjekkes to ganger → COMMENT.
// Funn på linjer som ikke er med i diffen, kan ikke kommenteres på linjen og havner i hovedteksten.
// Bruk en test-PR i vårt eget repo, aldri en ekte (se LOSNING.md for hvordan den lages).
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { lesDiff } from './verktoy.js';
import { somMarkdown } from './anmeldelse.js';

try {
  process.loadEnvFile(path.join(import.meta.dirname, '..', '..', '.env'));
} catch {
  // Ingen .env.
}

const { values } = parseArgs({
  options: { fra: { type: 'string' }, repo: { type: 'string' }, pr: { type: 'string' }, torr: { type: 'boolean', default: false } },
});
if (!values.fra || !values.repo || !values.pr) {
  console.error('Bruk: npm run github -- --fra resultater/<mappe>/212-1.json --repo eier/repo --pr <nr på GitHub> [--torr]');
  process.exit(1);
}

const anmeldelse = JSON.parse(fs.readFileSync(values.fra, 'utf8'));

// Linjene GitHub godtar kommentarer på: lagt til eller uendret i diffen, per fil.
const iDiff = new Map();
for (const linje of (await lesDiff.kjør({ pr: anmeldelse.pr })).split('\n')) {
  const fil = linje.match(/^diff --git a\/.* b\/(.*)$/)?.[1];
  if (fil) iDiff.set(fil, new Set());
  const nr = linje.match(/^[ +]\s*(\d+) \|/)?.[1];
  if (nr) [...iDiff.values()].at(-1).add(Number(nr));
}

const ikon = { 'må fikses': '🔴', 'bør fikses': '🟡', forslag: '💡' };
const kommentarer = [];
const utenforDiff = [];
for (const f of anmeldelse.funn) {
  const tekst = `${ikon[f.alvor] ?? ''} **${f.alvor}** · ${f.regel} · ${f.nisse} (sikkerhet ${f.sikkerhet})\n\n${f.tekst}`;
  if (iDiff.get(f.fil)?.has(f.linje)) kommentarer.push({ path: f.fil, line: f.linje, side: 'RIGHT', body: tekst });
  else utenforDiff.push(f);
}

let body = `🎅 **Nisseverkstedet**\n\n${somMarkdown(anmeldelse).replace(/^# .*\n/, `### Dom: ${anmeldelse.dom}\n`)}`;
if (utenforDiff.length) body += `\n_${utenforDiff.length} funn gjelder linjer utenfor diffen og står bare her._\n`;
const event = { slem: 'REQUEST_CHANGES', snill: 'APPROVE' }[anmeldelse.dom] ?? 'COMMENT';
const nyttelast = { body, event, comments: kommentarer };

if (values.torr) {
  console.log(JSON.stringify(nyttelast, null, 2));
  process.exit(0);
}

const token = process.env.GITHUB_TOKEN;
if (!token) {
  console.error('Mangler GITHUB_TOKEN i .env eller miljøet.');
  process.exit(1);
}

async function send(last) {
  return fetch(`https://api.github.com/repos/${values.repo}/pulls/${values.pr}/reviews`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28' },
    body: JSON.stringify(last),
  });
}

let svar = await send(nyttelast);
// Man kan ikke godkjenne eller avvise sin egen PR. Da poster vi som kommentar.
if (svar.status === 422 && event !== 'COMMENT') {
  console.warn(`GitHub avviste ${event} (${(await svar.text()).slice(0, 200)}). Prøver som COMMENT.`);
  svar = await send({ ...nyttelast, event: 'COMMENT' });
}
if (!svar.ok) {
  console.error(`GitHub svarte ${svar.status}: ${await svar.text()}`);
  process.exit(1);
}
const review = await svar.json();
console.log(`✓ Review postet med ${kommentarer.length} linjekommentarer: ${review.html_url}`);
