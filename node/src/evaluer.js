// npm run evaluer -- [--pr 212,213,214] [--ganger N] [--fra resultater/<mappe>] [--dommer] [--fasit <fil>]
// Kjører verksmesteren på PR-ene, lagrer svarene i resultater/<tidsstempel>/ og
// måler dem mot fasit/fasit.json: dom, presisjon og dekning.
import fs from 'node:fs';
import path from 'node:path';
import { vurderSvar } from './evaluering/kjoring.js';
import { oppsummer } from './evaluering/metrikk.js';
import { byggRapport, byggTabell, tekstTabell } from './evaluering/rapport.js';

const ROT = path.join(import.meta.dirname, '..', '..');
const STANDARD_PR = [212, 213, 214];
const oppgaveFor = (pr) => `PR #${pr} har kommet inn. Gå gjennom den og si om den er snill eller slem.`;

function lesArgumenter(argv) {
  const a = { pr: null, ganger: 1, fra: null, dommer: false, fasit: null };
  for (let i = 0; i < argv.length; i++) {
    const verdi = () => {
      if (i + 1 >= argv.length) throw new Error(`${argv[i]} mangler verdi`);
      return argv[++i];
    };
    if (argv[i] === '--pr') {
      a.pr = verdi().split(',').map((s) => Number(s.trim().replace(/^#/, ''))).filter(Boolean);
      if (a.pr.length === 0) throw new Error('--pr må være tall, for eksempel 212,213');
    } else if (argv[i] === '--ganger') {
      a.ganger = Number(verdi());
      if (!Number.isInteger(a.ganger) || a.ganger < 1) throw new Error('--ganger må være et heltall fra 1');
    } else if (argv[i] === '--fra') a.fra = verdi();
    else if (argv[i] === '--fasit') a.fasit = verdi();
    else if (argv[i] === '--dommer') a.dommer = true;
    else throw new Error(`Ukjent argument «${argv[i]}»`);
  }
  return a;
}

function lesFasit(valgt) {
  const sti = valgt ? path.resolve(valgt) : path.join(ROT, 'fasit', 'fasit.json');
  if (!fs.existsSync(sti)) throw new Error(`Fant ikke ${sti}. Fasiten lages i spor E.`);
  return JSON.parse(fs.readFileSync(sti, 'utf8'));
}

const tidsstempel = () => new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
const tomtForbruk = () => ({ kall: 0, inn: 0, ut: 0, dommerInn: 0, dommerUt: 0 });

// Lagrer hvert svar med en gang, så en feil midtveis ikke tar med seg det som er gjort.
async function kjørVerkstedet({ prListe, ganger, mappe }) {
  const { kjørAgent, forbruk } = await import('./agent.js');
  const { verksmester } = await import('./verksted.js');
  if (!process.env.ANTHROPIC_API_KEY) {
    throw new Error('Mangler ANTHROPIC_API_KEY. Kopier .env.example til .env i roten av repoet og lim inn nøkkelen.');
  }
  const meta = {};
  for (const pr of prListe) {
    for (let n = 1; n <= ganger; n++) {
      console.log(`\n=== PR #${pr}, kjøring ${n}/${ganger} ===`);
      const før = { ...forbruk };
      let svar;
      try {
        svar = await kjørAgent({ ...verksmester, oppgave: oppgaveFor(pr) });
      } catch (e) {
        svar = { tekst: `FEIL: ${e.message}`, stoppet: 'feil', runder: 0 };
      }
      fs.writeFileSync(path.join(mappe, `${pr}-${n}.md`), svar.tekst ?? '');
      meta[`${pr}-${n}`] = {
        stoppet: svar.stoppet,
        runder: svar.runder,
        kall: forbruk.kall - før.kall,
        inn: forbruk.inn - før.inn,
        ut: forbruk.ut - før.ut,
      };
      fs.writeFileSync(path.join(mappe, 'forbruk.json'), JSON.stringify(meta, null, 2));
    }
  }
}

// Lagrede svar heter <pr>-<n>.md. Sorteres, så --fra gir samme rekkefølge som en ny kjøring.
function finnSvar(mappe, prFilter) {
  const svar = [];
  for (const fil of fs.readdirSync(mappe)) {
    const m = fil.match(/^(\d+)-(\d+)\.md$/);
    if (m && (!prFilter || prFilter.includes(Number(m[1])))) svar.push({ pr: Number(m[1]), n: Number(m[2]), fil });
  }
  return svar.sort((a, b) => a.pr - b.pr || a.n - b.n);
}

async function hovedprogram() {
  const args = lesArgumenter(process.argv.slice(2));
  const fasit = lesFasit(args.fasit);

  let mappe;
  if (args.fra) {
    mappe = path.resolve(args.fra);
    if (!fs.existsSync(mappe)) throw new Error(`Fant ikke mappa ${mappe}`);
  } else {
    mappe = path.join(ROT, 'resultater', tidsstempel());
    fs.mkdirSync(mappe, { recursive: true });
    await kjørVerkstedet({ prListe: args.pr ?? STANDARD_PR, ganger: args.ganger, mappe });
  }

  const svar = finnSvar(mappe, args.fra ? args.pr : null);
  if (svar.length === 0) throw new Error(`Ingen svar (<pr>-<n>.md) i ${mappe}`);

  let forbrukPerSvar = {};
  try {
    forbrukPerSvar = JSON.parse(fs.readFileSync(path.join(mappe, 'forbruk.json'), 'utf8'));
  } catch {
    // Håndlagde mapper har ikke forbruk.
  }

  // Modellen hentes bare hvis dommeren er bedt om, så --fra virker uten nøkkel.
  let dommer = null;
  let modell = process.env.MODELL ?? null;
  const dommerForbruk = { inn: 0, ut: 0 };
  if (args.dommer) {
    const agent = await import('./agent.js');
    modell = agent.MODELL;
    dommer = {
      klient: agent.hentKlient(),
      modell,
      bruk: ({ inn, ut }) => {
        dommerForbruk.inn += inn;
        dommerForbruk.ut += ut;
      },
    };
  }

  const pr = [];
  for (const nr of [...new Set(svar.map((s) => s.pr))]) {
    const fasitPr = fasit[nr];
    if (!fasitPr) {
      console.warn(`Ingen fasit for PR #${nr}, hoppes over.`);
      continue;
    }
    const kjøringer = [];
    const forbruk = tomtForbruk();
    for (const s of svar.filter((x) => x.pr === nr)) {
      const tekst = fs.readFileSync(path.join(mappe, s.fil), 'utf8');
      kjøringer.push({ n: s.n, ...(await vurderSvar({ tekst, fasit: fasitPr, dommer })) });
      const f = forbrukPerSvar[`${nr}-${s.n}`];
      if (f) {
        forbruk.kall += f.kall;
        forbruk.inn += f.inn;
        forbruk.ut += f.ut;
      }
    }
    pr.push({ pr: nr, fasitDom: fasitPr.dom, kjøringer, oppsummering: oppsummer(kjøringer), forbruk });
  }
  if (pr.length === 0) throw new Error('Ingen PR-er å evaluere.');

  const alle = pr.flatMap((p) => p.kjøringer);
  const totalForbruk = tomtForbruk();
  for (const p of pr) for (const felt of ['kall', 'inn', 'ut']) totalForbruk[felt] += p.forbruk[felt];
  totalForbruk.dommerInn = dommerForbruk.inn;
  totalForbruk.dommerUt = dommerForbruk.ut;
  const totalt = { oppsummering: oppsummer(alle), forbruk: totalForbruk };

  console.log(`\n${tekstTabell(byggTabell({ pr, totalt }))}\n`);
  const brudd = alle.filter((k) => k.formatbrudd).length;
  if (brudd > 0) console.log(`${brudd} av ${alle.length} svar hadde formatbrudd (mangler eller ugyldig json-blokk).`);
  console.log(`Tokens: ${totalForbruk.inn} inn, ${totalForbruk.ut} ut, ${totalForbruk.kall} kall.`);

  const rapport = byggRapport({ tidsstempel: path.basename(mappe), modell, pr, totalt, dommer: args.dommer });
  fs.writeFileSync(path.join(mappe, 'rapport.md'), rapport);
  console.log(`Rapport: ${path.join(mappe, 'rapport.md')}`);
}

try {
  await hovedprogram();
} catch (e) {
  console.error(`✖ ${e.message}`);
  process.exit(1);
}
