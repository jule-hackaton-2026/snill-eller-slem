// npm run github: gjør verksmesterens anmeldelse om til en GitHub pull request review.
//
//   npm run github -- --svar svar.md --repo eier/navn --pr 212 [--prefiks node/] [--post]
//   npm run github -- --kjor 212 --repo eier/navn --pr 5      (kjører verksmesteren først)
//
// Standard er tørrkjøring: payloaden og en forhåndsvisning skrives til konsollen,
// og ingenting sendes. Først med --post går det til GitHub.
import path from 'node:path';
import fs from 'node:fs';
import { parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';

const API = process.env.GITHUB_API ?? 'https://api.github.com';

// ── Rene funksjoner (testes i test/github.test.js) ──

const DOMMER = {
  snill: { event: 'APPROVE', ikon: '🎁' },
  slem: { event: 'REQUEST_CHANGES', ikon: '🚫' },
  'sjekkes to ganger': { event: 'COMMENT', ikon: '🔎' },
};

const ALVOR = {
  'må fikses': '🛑 Må fikses',
  'bør fikses': '⚠️ Bør fikses',
  forslag: '💡 Forslag',
};

// Hvilken emoji hver nisse får. Matcher på deler av navnet, så både
// «sikkerhetsnissen» og «spor_sikkerhetsnissen» virker.
const NISSEIKON = [
  ['sikkerhet', '🔐'],
  ['lesbarhet', '🔍'],
  ['test', '🧪'],
  ['kontroll', '✅'],
  ['verksmester', '🎅'],
];

export function nisseikon(navn) {
  const n = String(navn ?? '').toLowerCase();
  return NISSEIKON.find(([del]) => n.includes(del))?.[1] ?? '🎅';
}

// Henter JSON-en fra verksmesterens svar. Kontrakten er en ```json-blokk til
// slutt, så den siste blokken vinner. Modellen kan finne på å skrive en blokk
// uten «json», eller bare et JSON-objekt, så vi prøver i den rekkefølgen.
export function hentJson(tekst) {
  const kilde = String(tekst ?? '');
  const kandidater = [];
  for (const m of kilde.matchAll(/```json[ \t]*\r?\n([\s\S]*?)```/gi)) kandidater.push(m[1]);
  if (!kandidater.length) {
    for (const m of kilde.matchAll(/```[a-z]*[ \t]*\r?\n([\s\S]*?)```/gi)) kandidater.push(m[1]);
  }
  if (!kandidater.length) {
    const fra = kilde.indexOf('{');
    const til = kilde.lastIndexOf('}');
    if (fra >= 0 && til > fra) kandidater.push(kilde.slice(fra, til + 1));
  }

  let sisteFeil = null;
  for (const k of kandidater.reverse()) {
    try {
      const data = JSON.parse(k);
      if (data && typeof data === 'object' && !Array.isArray(data)) return normaliser(data);
    } catch (e) {
      sisteFeil = e;
    }
  }
  throw new Error(
    sisteFeil
      ? `Fant en JSON-blokk i svaret, men den lot seg ikke lese: ${sisteFeil.message}`
      : 'Fant ingen ```json-blokk i svaret. Verksmesteren skal avslutte med en.',
  );
}

// Rydder opp og sjekker at dommen er en vi kjenner. Funn uten gyldig linje beholdes
// (linje: null), for de skal i body i stedet for å bli kommentarer.
export function normaliser(data) {
  const dom = String(data.dom ?? '').trim().toLowerCase();
  if (!DOMMER[dom]) {
    throw new Error(`Ukjent dom «${data.dom}». Gyldige: ${Object.keys(DOMMER).join(', ')}.`);
  }
  const funn = (Array.isArray(data.funn) ? data.funn : []).map((f) => {
    const linje = Number(f.linje);
    return {
      fil: f.fil ? String(f.fil) : null,
      linje: Number.isInteger(linje) && linje > 0 ? linje : null,
      alvor: String(f.alvor ?? 'forslag').trim().toLowerCase(),
      regel: f.regel ? String(f.regel) : '',
      nisse: f.nisse ? String(f.nisse) : '',
      tekst: String(f.tekst ?? ''),
    };
  });
  return { pr: data.pr ?? null, dom, begrunnelse: String(data.begrunnelse ?? ''), funn };
}

// Setter prefikset foran stien. Data-PR-ene bruker stier relative til
// Ønskeliste-prosjektet, men i test-repoet kan det ligge i en undermappe.
export function lagSti(fil, prefiks = '') {
  const ren = String(fil).replace(/\\/g, '/').replace(/^\.?\//, '');
  const pre = String(prefiks ?? '').replace(/\\/g, '/').replace(/^\.?\//, '').replace(/\/+$/, '');
  return pre ? `${pre}/${ren}` : ren;
}

function alvorTekst(alvor) {
  return ALVOR[alvor] ?? alvor;
}

// Teksten til en enkelt kommentar på en linje.
export function kommentarTekst(f) {
  const hode = [alvorTekst(f.alvor), f.regel && `regel ${f.regel}`, f.nisse && `${nisseikon(f.nisse)} ${f.nisse}`]
    .filter(Boolean)
    .join(' · ');
  return `**${hode}**\n\n${f.tekst}`;
}

// Samme funn som punkt i body, for de som ikke kan bli kommentarer på en linje.
function funnSomPunkt(f, sti) {
  const sted = f.fil ? ` \`${sti ?? f.fil}${f.linje ? `:${f.linje}` : ''}\`` : '';
  const merke = [f.regel && `regel ${f.regel}`, f.nisse && `${nisseikon(f.nisse)} ${f.nisse}`].filter(Boolean).join(', ');
  return `- **${alvorTekst(f.alvor)}**${sted}${merke ? ` (${merke})` : ''}: ${f.tekst}`;
}

// Body: dommen, begrunnelsen og funnene som ikke har fil og linje.
// «ekstra» er kommentarer som ble flyttet hit fordi linjen ikke var i diffen.
export function byggBody(svar, { prefiks = '', ekstra = [] } = {}) {
  const dom = DOMMER[svar.dom];
  const uten = svar.funn.filter((f) => !f.fil || !f.linje);
  const deler = [`## 🎅 Verksmesterens dom: ${dom.ikon} ${svar.dom}`, svar.begrunnelse];
  if (uten.length) {
    deler.push('### Generelle funn', uten.map((f) => funnSomPunkt(f, f.fil ? lagSti(f.fil, prefiks) : null)).join('\n'));
  }
  if (ekstra.length) {
    deler.push(
      '### Funn på linjer som ikke er med i diffen',
      ekstra.map((c) => funnSomPunkt(c.funn, c.path)).join('\n'),
    );
  }
  deler.push('_Anmeldt av nissene i verkstedet 🎄_');
  return deler.filter(Boolean).join('\n\n');
}

// Bygger payloaden til POST /repos/{owner}/{repo}/pulls/{pull_number}/reviews.
// Kommentarene får med seg funnet (ikke-enumerable) så vi kan flytte dem til
// body igjen uten å gjette oss tilbake fra teksten. Det kommer ikke med i JSON-en.
export function byggPayload(svar, { prefiks = '' } = {}) {
  const comments = svar.funn
    .filter((f) => f.fil && f.linje)
    .map((f) => {
      const c = { path: lagSti(f.fil, prefiks), line: f.linje, side: 'RIGHT', body: kommentarTekst(f) };
      Object.defineProperty(c, 'funn', { value: f, enumerable: false });
      return c;
    });
  return { body: byggBody(svar, { prefiks }), event: DOMMER[svar.dom].event, comments };
}

// Flytter de angitte kommentarene (indekser) fra comments til body.
// Brukes når GitHub avviser en linje som ikke er i diffen.
export function flyttTilBody(svar, payload, indekser, { prefiks = '' } = {}) {
  const ut = new Set(indekser);
  const flyttet = payload.comments.filter((_, i) => ut.has(i));
  const igjen = payload.comments.filter((_, i) => !ut.has(i));
  const ekstra = flyttet.map((c) => ({ path: c.path, funn: c.funn }));
  return { ...payload, body: byggBody(svar, { prefiks, ekstra }), comments: igjen };
}

// Hvilke linjer på høyre side av diffen en kommentar kan sitte på, per fil.
// Leser patch-feltet fra GET /pulls/{n}/files. Tilføyde og uendrede linjer
// teller, slettede linjer finnes ikke på høyre side.
export function gyldigeLinjer(filer) {
  const kart = new Map();
  for (const fil of filer) {
    const linjer = new Set();
    let nr = 0;
    for (const l of String(fil.patch ?? '').split('\n')) {
      const hode = l.match(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/);
      if (hode) {
        nr = Number(hode[1]);
      } else if (l.startsWith('+') || l.startsWith(' ')) {
        linjer.add(nr++);
      }
      // «-» og «\ No newline» har ingen linje på høyre side.
    }
    kart.set(fil.filename, linjer);
  }
  return kart;
}

// Indeksene til kommentarene som ikke sitter på en linje i diffen.
export function ugyldigeKommentarer(comments, gyldige) {
  return comments.flatMap((c, i) => (gyldige.get(c.path)?.has(c.line) ? [] : [i]));
}

// ── Forhåndsvisning ──

export function forhåndsvisning(payload) {
  const strek = '─'.repeat(60);
  const ut = [strek, `Event: ${payload.event}`, strek, payload.body, strek];
  ut.push(`${payload.comments.length} kommentar${payload.comments.length === 1 ? '' : 'er'} på linjer:`);
  for (const c of payload.comments) {
    ut.push(`\n  ${c.path}:${c.line}`);
    for (const l of c.body.split('\n')) ut.push(`    ${l}`);
  }
  return ut.join('\n');
}

// ── GitHub ──

async function github(metode, sti, token, body) {
  const svar = await fetch(`${API}${sti}`, {
    method: metode,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'snill-eller-slem',
      ...(body && { 'Content-Type': 'application/json' }),
    },
    body: body && JSON.stringify(body),
  });
  const tekst = await svar.text();
  let data = tekst;
  try {
    data = JSON.parse(tekst);
  } catch {
    // Ikke JSON, behold teksten.
  }
  return { status: svar.status, ok: svar.ok, data };
}

async function hentFiler(repo, pr, token) {
  const filer = [];
  for (let side = 1; side <= 10; side++) {
    const r = await github('GET', `/repos/${repo}/pulls/${pr}/files?per_page=100&page=${side}`, token);
    if (!r.ok) throw new Error(`Kunne ikke hente filene i PR-en (${r.status}).`);
    filer.push(...r.data);
    if (r.data.length < 100) break;
  }
  return filer;
}

function feilmelding(r) {
  const d = r.data;
  const detaljer = typeof d === 'object' ? [d.message, ...(d.errors ?? []).map((e) => (typeof e === 'string' ? e : JSON.stringify(e)))] : [d];
  return detaljer.filter(Boolean).join(' / ');
}

// Sender review-en. Får vi 422 fordi en linje ikke er i diffen, flytter vi de
// ugyldige kommentarene inn i body og prøver på nytt. Kan ikke GitHub si hvilke,
// sjekker vi mot diffen selv. Finner vi ingen, flyttes alle, så dommen kommer fram.
export async function postReview({ svar, payload, repo, pr, token, prefiks = '', logg = console.log }) {
  const sti = `/repos/${repo}/pulls/${pr}/reviews`;
  let r = await github('POST', sti, token, payload);
  if (r.ok) return r.data;
  if (r.status !== 422) throw new Error(`GitHub svarte ${r.status}: ${feilmelding(r)}`);

  // Man kan ikke godkjenne sin egen PR. Da blir det en vanlig kommentar.
  if (/own pull request/i.test(feilmelding(r)) && payload.event !== 'COMMENT') {
    logg(`⚠ GitHub avviste ${payload.event} (egen PR?). Prøver igjen som COMMENT.`);
    payload = { ...payload, event: 'COMMENT' };
    r = await github('POST', sti, token, payload);
    if (r.ok) return r.data;
    if (r.status !== 422) throw new Error(`GitHub svarte ${r.status}: ${feilmelding(r)}`);
  }

  if (!payload.comments.length) throw new Error(`GitHub svarte 422: ${feilmelding(r)}`);

  let ugyldige = [];
  try {
    ugyldige = ugyldigeKommentarer(payload.comments, gyldigeLinjer(await hentFiler(repo, pr, token)));
  } catch (e) {
    logg(`⚠ ${e.message}`);
  }
  if (!ugyldige.length) ugyldige = payload.comments.map((_, i) => i);

  logg(`⚠ GitHub svarte 422 (${feilmelding(r)}).`);
  logg(`  ${ugyldige.length} av ${payload.comments.length} kommentarer ligger ikke i diffen og flyttes til body:`);
  for (const i of ugyldige) logg(`    ${payload.comments[i].path}:${payload.comments[i].line}`);

  r = await github('POST', sti, token, flyttTilBody(svar, payload, ugyldige, { prefiks }));
  if (!r.ok) throw new Error(`GitHub svarte ${r.status} også på nytt forsøk: ${feilmelding(r)}`);
  return r.data;
}

// ── Kommandolinje ──

async function hentSvarTekst(args) {
  if (args.svar) return fs.readFileSync(args.svar, 'utf8');
  // Dynamisk import, så tørrkjøring fra fil ikke krever nisser eller API-nøkkel.
  const { kjørAgent } = await import('./agent.js');
  const { verksmester } = await import('./verksted.js');
  if (!process.env.ANTHROPIC_API_KEY) {
    throw new Error('Mangler ANTHROPIC_API_KEY. Kopier .env.example til .env i roten av repoet og lim inn nøkkelen.');
  }
  const oppgave = `PR #${args.kjor} har kommet inn. Gå gjennom den og si om den er snill eller slem.`;
  const resultat = await kjørAgent({ ...verksmester, oppgave });
  return resultat.tekst;
}

async function main() {
  // .env ligger i roten av repoet, som i agent.js.
  try {
    process.loadEnvFile(path.join(import.meta.dirname, '..', '..', '.env'));
  } catch {
    // Ingen .env. Da må GITHUB_TOKEN være satt i miljøet hvis du bruker --post.
  }

  const { values: args } = parseArgs({
    options: {
      svar: { type: 'string' },
      kjor: { type: 'string' },
      repo: { type: 'string' },
      pr: { type: 'string' },
      prefiks: { type: 'string', default: '' },
      post: { type: 'boolean', default: false },
    },
  });
  if (!args.svar === !args.kjor) {
    throw new Error('Bruk enten --svar <fil.md> eller --kjor <datapr>.\n  npm run github -- --svar svar.md --repo eier/navn --pr 212 [--prefiks node/] [--post]');
  }

  const svar = hentJson(await hentSvarTekst(args));
  const prNummer = args.pr ?? svar.pr;
  const payload = byggPayload(svar, { prefiks: args.prefiks });

  console.log(`\nTørrkjøring av review for ${args.repo ?? '(ingen repo)'}#${prNummer ?? '?'}${args.post ? '' : ' (sendes ikke uten --post)'}\n`);
  console.log(JSON.stringify(payload, null, 2));
  console.log(`\n${forhåndsvisning(payload)}\n`);

  if (!args.post) {
    console.log('Ingenting er sendt. Legg til --post for å poste review-en.');
    return;
  }
  if (!args.repo?.includes('/') || !prNummer) throw new Error('--post krever --repo eier/navn og --pr <nummer>.');
  const token = process.env.GITHUB_TOKEN;
  if (!token) throw new Error('Mangler GITHUB_TOKEN. Sett den i miljøet eller i .env i roten av repoet.');

  const ut = await postReview({ svar, payload, repo: args.repo, pr: prNummer, token, prefiks: args.prefiks });
  console.log(`✓ Review postet: ${ut.html_url ?? ut.id}`);
}

// Kjør bare når filen startes direkte, ikke når testene importerer den.
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((e) => {
    console.error(`\n✖ ${e.message}`);
    process.exit(1);
  });
}
