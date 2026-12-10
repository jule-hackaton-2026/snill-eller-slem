// Måler anmeldelsene mot fasiten i fasit/<pr>.json:
//   presisjon: hvor mange av funnene (unntatt forslag) som holder
//   dekning:   hvor mange av de påkrevde fasitfunnene som ble funnet
//   dom:       om dommen er riktig
//
//   npm run mal -- resultater/<mappe>      måler alle <pr>-<n>.json i mappen
import fs from 'node:fs';
import path from 'node:path';

const ROT = path.join(import.meta.dirname, '..', '..');
const SLINGRING = 2; // linjer

export const lesFasit = (pr) => JSON.parse(fs.readFileSync(path.join(ROT, 'fasit', `${pr}.json`), 'utf8'));

const seksjon = (regel) => String(regel ?? '').match(/§\s*(\d+)/)?.[1] ?? String(regel ?? '').match(/^(\d+)/)?.[1] ?? null;
const sammeFil = (a, b) => a === b || a.endsWith(`/${b}`) || b.endsWith(`/${a}`);

function passer(funn, punkt) {
  const s = seksjon(funn.regel);
  if (punkt.hvorSomHelst) return punkt.regler.includes(s);
  if (!punkt.fil || !sammeFil(funn.fil, punkt.fil)) return false;
  return funn.linje >= punkt.linjer[0] - SLINGRING && funn.linje <= punkt.linjer[1] + SLINGRING;
}

// Velger det fasitpunktet som passer best: riktig seksjon først, så nærmest linje.
function finnPunkt(funn, punkter) {
  const kandidater = punkter.filter((p) => passer(funn, p.punkt));
  if (!kandidater.length) return null;
  const s = seksjon(funn.regel);
  const avstand = (p) => (p.punkt.linjer ? Math.max(0, p.punkt.linjer[0] - funn.linje, funn.linje - p.punkt.linjer[1]) : 0);
  kandidater.sort((a, b) => Number(b.punkt.regler.includes(s)) - Number(a.punkt.regler.includes(s)) || avstand(a) - avstand(b));
  return kandidater[0];
}

export function mal(anmeldelse, fasit = lesFasit(anmeldelse.pr)) {
  const punkter = [
    ...fasit.pakrevd.map((punkt) => ({ type: 'pakrevd', punkt })),
    ...fasit.valgfri.map((punkt) => ({ type: 'valgfri', punkt })),
    ...fasit.feller.map((punkt) => ({ type: 'felle', punkt })),
  ];
  const funnet = new Set();
  const vurdert = [];
  let riktige = 0;
  let feil = 0;
  for (const f of anmeldelse.funn ?? []) {
    if (f.alvor === 'forslag') continue;
    const treff = finnPunkt(f, punkter);
    let vurdering;
    if (!treff || treff.type === 'felle') {
      feil += 1;
      vurdering = treff ? `feilalarm (${treff.punkt.id})` : 'ikke i fasit';
    } else if (treff.type === 'pakrevd') {
      riktige += 1;
      funnet.add(treff.punkt.id);
      vurdering = `riktig (${treff.punkt.id})`;
    } else {
      vurdering = `valgfritt (${treff.punkt.id})`;
    }
    vurdert.push({ ...f, vurdering });
  }
  return {
    pr: fasit.pr,
    dom: anmeldelse.dom,
    riktigDom: anmeldelse.dom === fasit.dom,
    presisjon: riktige + feil ? riktige / (riktige + feil) : 1,
    dekning: fasit.pakrevd.length ? funnet.size / fasit.pakrevd.length : null,
    feilalarmer: feil,
    mangler: fasit.pakrevd.filter((p) => !funnet.has(p.id)).map((p) => p.id),
    vurdert,
  };
}

const prosent = (x) => (x === null ? '–' : `${Math.round(x * 100)} %`);

// Tabell over flere kjøringer, gruppert per PR.
export function rapport(malinger) {
  const linjer = ['| PR | Kjøringer | Riktig dom | Presisjon | Dekning | Feilalarmer (snitt) | Dommer |', '|---|---|---|---|---|---|---|'];
  const perPr = Map.groupBy(malinger, (m) => m.pr);
  for (const [pr, liste] of [...perPr].sort((a, b) => a[0] - b[0])) {
    const snitt = (felt) => {
      const tall = liste.map((m) => m[felt]).filter((x) => x !== null);
      return tall.length ? tall.reduce((a, b) => a + b, 0) / tall.length : null;
    };
    const fasit = lesFasit(pr);
    linjer.push(
      `| #${pr} (fasit: ${fasit.dom}) | ${liste.length} | ${liste.filter((m) => m.riktigDom).length}/${liste.length} | ` +
        `${prosent(snitt('presisjon'))} | ${prosent(snitt('dekning'))} | ${snitt('feilalarmer').toFixed(1)} | ${liste.map((m) => m.dom).join(', ')} |`,
    );
  }
  const mangler = malinger.flatMap((m) => m.mangler.map((id) => `#${m.pr} ${id}`));
  const tellet = Object.entries(Object.groupBy(mangler, (x) => x)).map(([id, l]) => `${id} (${l.length}×)`);
  if (tellet.length) linjer.push('', `Ikke funnet: ${tellet.join(', ')}`);
  const alarmer = malinger.flatMap((m) => m.vurdert.filter((v) => /feilalarm|ikke i fasit/.test(v.vurdering)).map((v) => `#${m.pr} ${v.fil}:${v.linje} ${v.regel} – ${v.vurdering}`));
  if (alarmer.length) linjer.push('', 'Funn som ikke holder (eller mangler i fasiten):', ...alarmer.map((a) => `- ${a}`));
  return linjer.join('\n');
}

if (process.argv[1] === import.meta.filename) {
  const mappe = process.argv[2];
  if (!mappe) {
    console.error('Bruk: npm run mal -- resultater/<mappe>');
    process.exit(1);
  }
  const malinger = fs
    .readdirSync(mappe)
    .filter((f) => /^\d+-\d+\.json$/.test(f))
    .map((f) => mal(JSON.parse(fs.readFileSync(path.join(mappe, f), 'utf8'))));
  console.log(rapport(malinger));
}
