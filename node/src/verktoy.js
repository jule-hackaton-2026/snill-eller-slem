// Verktøyene nissene i kodegjennomgangen har. Et verktøy er en definisjon (det
// modellen ser) og en kjør-funksjon (det som faktisk skjer).
// kjør: null betyr stub, og da sendes verktøyet ikke til modellen.
import fs from 'node:fs';
import path from 'node:path';

const DATA = path.join(import.meta.dirname, '..', '..', 'data');
// Kodeprosjektet slik det var før pull requesten. les_fil og finn_bruk leser herfra.
const REPO = path.join(DATA, 'repo');
// Uten \r, så filene leses likt uansett om git har sjekket dem ut med CRLF (Windows).
const lesRepoFil = (full) => fs.readFileSync(full, 'utf8').replace(/\r\n/g, '\n');
const lesTekst = (...deler) => lesRepoFil(path.join(DATA, ...deler));

// Hver pull request ligger i data/pr/<nummer>/. Uten nummer gjelder det #212.
const STANDARD_PR = '212';

function finnPr(pr) {
  if (pr === undefined || pr === null || pr === '') return STANDARD_PR;
  const alle = fs
    .readdirSync(path.join(DATA, 'pr'))
    .filter((n) => /^\d+$/.test(n))
    .sort((a, b) => Number(a) - Number(b));
  const s = String(pr).trim().replace(/^#/, '');
  if (alle.includes(s)) return s;
  throw new Error(`Fant ikke PR «${pr}». Pull requestene er: ${alle.map((n) => `#${n}`).join(', ')}`);
}

// Deler diffen opp per fil og setter linjenummeret i filen etter endringen foran
// hver linje, så nissene kan oppgi funn med fil og linje uten å regne selv.
//   +  16 | const d = ...     lagt til, linje 16 etter endringen
//   -     | const x = ...     fjernet, finnes ikke etter endringen
//      17 | ...               uendret
function lesDiffen(nr) {
  let tekst = lesTekst('pr', nr, 'endring.diff');
  if (tekst.endsWith('\n')) tekst = tekst.slice(0, -1);
  const filer = [];
  let fil = null;
  let ny = 0;
  const vis = (merke, nr, resten) => `${merke}${nr} |${resten ? ` ${resten}` : ''}`;
  for (const linje of tekst.split('\n')) {
    if (linje.startsWith('diff --git ')) {
      const navn = linje.slice(linje.lastIndexOf(' b/') + 3);
      fil = { fil: navn, status: 'endret', lagt_til: 0, fjernet: 0, linjer: [linje], iHunk: false };
      filer.push(fil);
      continue;
    }
    if (!fil) continue;
    const hode = linje.match(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/);
    if (hode) {
      ny = Number(hode[1]);
      fil.iHunk = true;
      fil.linjer.push(linje);
      continue;
    }
    if (!fil.iHunk) {
      if (linje.startsWith('new file mode')) fil.status = 'ny';
      if (linje.startsWith('deleted file mode')) fil.status = 'slettet';
      fil.linjer.push(linje);
      continue;
    }
    const tegn = linje.slice(0, 1);
    const resten = linje.slice(1);
    if (tegn === '+') {
      fil.lagt_til += 1;
      fil.linjer.push(vis('+', String(ny++).padStart(4), resten));
    } else if (tegn === '-') {
      fil.fjernet += 1;
      fil.linjer.push(vis('-', '    ', resten));
    } else if (tegn === ' ' || tegn === '') {
      fil.linjer.push(vis(' ', String(ny++).padStart(4), resten));
    } else {
      fil.linjer.push(linje); // «\ No newline at end of file»
    }
  }
  return filer;
}

// Godtar hele stien (src/ruter/onsker.js) eller slutten av den (onsker.js).
function finnDiffFil(filer, sok) {
  const s = String(sok).trim().replace(/^\.\//, '');
  const eksakt = filer.filter((f) => f.fil === s);
  const treff = eksakt.length ? eksakt : filer.filter((f) => f.fil.endsWith(`/${s}`));
  if (treff.length === 1) return treff[0];
  if (!treff.length) {
    throw new Error(`Filen «${sok}» er ikke endret i pull requesten. Endrede filer: ${filer.map((f) => f.fil).join(', ')}`);
  }
  throw new Error(`«${sok}» matcher flere filer: ${treff.map((f) => f.fil).join(', ')}. Bruk hele stien.`);
}

// ── Hjelpere for les_fil og finn_bruk ──

// Stien kommer fra modellen. Bare relative stier inne i data/repo/ godtas.
function tryggSti(fil) {
  const s = String(fil ?? '').trim().replace(/\\/g, '/').replace(/^\.\//, '');
  if (!s) throw new Error('Oppgi en fil, f.eks. src/app.js.');
  if (path.isAbsolute(s) || /^[a-zA-Z]:/.test(s) || s.split('/').includes('..')) {
    throw new Error(`Ugyldig sti «${fil}». Bruk en sti inne i prosjektet, f.eks. src/app.js.`);
  }
  if (!path.resolve(REPO, s).startsWith(REPO + path.sep)) throw new Error(`Ugyldig sti «${fil}».`);
  // Godta også bare slutten av stien (app.js) når den er entydig.
  if (!fs.existsSync(path.join(REPO, s))) {
    const treff = alleFiler().filter((f) => f.endsWith(`/${s}`));
    if (treff.length === 1) return treff[0];
  }
  return s;
}

function alleFiler(mappe = REPO) {
  return fs
    .readdirSync(mappe, { withFileTypes: true })
    .flatMap((d) =>
      d.isDirectory() ? alleFiler(path.join(mappe, d.name)) : [path.relative(REPO, path.join(mappe, d.name)).split(path.sep).join('/')],
    )
    .sort();
}

// Diffen som hunker, så les_fil kan vise filen slik den blir etter endringen.
function lesRaDiff(nr) {
  const filer = [];
  let fil = null;
  let hunk = null;
  for (const linje of lesTekst('pr', nr, 'endring.diff').split('\n')) {
    if (linje.startsWith('diff --git ')) {
      fil = { fil: linje.slice(linje.lastIndexOf(' b/') + 3), hunker: [], slettet: false };
      filer.push(fil);
      hunk = null;
      continue;
    }
    if (!fil) continue;
    const hode = linje.match(/^@@ -(\d+)(?:,\d+)? \+\d+(?:,\d+)? @@/);
    if (hode) {
      hunk = { start: Number(hode[1]), linjer: [] };
      fil.hunker.push(hunk);
    } else if (!hunk) {
      if (linje.startsWith('deleted file mode')) fil.slettet = true;
    } else if (/^[ +-]/.test(linje)) {
      hunk.linjer.push(linje);
    }
  }
  return filer;
}

function brukHunker(gamle, hunker) {
  const ut = [];
  let i = 0;
  for (const h of hunker) {
    while (i < h.start - 1) ut.push(gamle[i++]);
    for (const l of h.linjer) {
      if (l.startsWith('+')) ut.push(l.slice(1));
      else if (l.startsWith('-')) i++;
      else ut.push(gamle[i++] ?? l.slice(1));
    }
  }
  while (i < gamle.length) ut.push(gamle[i++]);
  return ut;
}

export const lesPr = {
  definisjon: {
    name: 'les_pr',
    description:
      'Leser en pull request: tittel, forfatter og beskrivelsen av hva den gjør, pluss listen over endrede filer ' +
      '(status ny eller endret, og antall linjer lagt til og fjernet). Beskrivelsen er det forfatteren sier, ikke nødvendigvis det koden gjør. Uten pr: #212. Et nummer som ikke finnes, gir listen over pull requestene.',
    input_schema: {
      type: 'object',
      properties: {
        pr: { type: 'number', description: 'Nummeret på pull requesten, f.eks. 213. Utelat for #212.' },
      },
    },
  },
  kjør: async ({ pr } = {}) => ({
    beskrivelse: lesTekst('pr', finnPr(pr), 'beskrivelse.md'),
    filer: lesDiffen(finnPr(pr)).map(({ fil, status, lagt_til, fjernet }) => ({ fil, status, lagt_til, fjernet })),
  }),
};

export const lesDiff = {
  definisjon: {
    name: 'les_diff',
    description:
      'Leser endringene i en pull request som unified diff. Uten fil: hele diffen. Med fil (hele stien eller filnavnet): bare den filen. ' +
      'Foran hver linje står linjenummeret i filen etter endringen, så funn kan oppgis med fil og linje. ' +
      'Linjer med + er lagt til, linjer med - er fjernet og har ikke nummer. Diffen viser bare de endrede linjene og noen linjer rundt. Uten pr: #212.',
    input_schema: {
      type: 'object',
      properties: {
        fil: { type: 'string', description: 'Filen du vil se, f.eks. src/app.js eller app.js. Utelat for hele diffen.' },
        pr: { type: 'number', description: 'Nummeret på pull requesten, f.eks. 213. Utelat for #212.' },
      },
    },
  },
  kjør: async ({ fil, pr } = {}) => {
    const filer = lesDiffen(finnPr(pr));
    if (fil) return finnDiffFil(filer, fil).linjer.join('\n');
    return filer.map((f) => f.linjer.join('\n')).join('\n');
  },
};

function lesSeksjoner() {
  const [innledning, ...deler] = lesTekst('retningslinjer.md').split(/\n(?=## )/);
  return { innledning, seksjoner: deler.map((d) => ({ tittel: d.split('\n')[0].slice(3), tekst: d.trimEnd() })) };
}

export const lesRetningslinjer = {
  definisjon: {
    name: 'les_retningslinjer',
    description:
      'Leser avdelingens retningslinjer for kode. Hver seksjon har en dato for når den sist ble oppdatert. ' +
      'Uten seksjon: hele dokumentet. Med seksjon (nummer eller en del av navnet, f.eks. 1 eller sikkerhet): bare den seksjonen.',
    input_schema: {
      type: 'object',
      properties: {
        seksjon: { type: 'string', description: 'Nummer (1) eller navn (sikkerhet). Utelat for hele dokumentet.' },
      },
    },
  },
  kjør: async ({ seksjon } = {}) => {
    const { innledning, seksjoner } = lesSeksjoner();
    if (!seksjon) return [innledning.trimEnd(), ...seksjoner.map((s) => s.tekst)].join('\n\n');
    const s = String(seksjon).trim().toLowerCase();
    const treff = /^\d+\.?$/.test(s)
      ? seksjoner.filter((x) => x.tittel.startsWith(`${s.replace('.', '')}.`))
      : seksjoner.filter((x) => x.tittel.toLowerCase().includes(s));
    if (treff.length === 1) return treff[0].tekst;
    const titler = (liste) => liste.map((x) => x.tittel).join('; ');
    if (!treff.length) throw new Error(`Fant ingen seksjon som matcher «${seksjon}». Seksjonene er: ${titler(seksjoner)}`);
    throw new Error(`«${seksjon}» matcher flere seksjoner: ${titler(treff)}. Bruk nummeret.`);
  },
};

export const lesFil = {
  definisjon: {
    name: 'les_fil',
    description:
      'Leser en hel fil fra kodeprosjektet slik den var før pull requesten, med linjenummer foran hver linje. ' +
      'Bruk den for å se sammenhengen rundt en endring: det som står over og under, og resten av filen. ' +
      'Uten pr: filen før endringen (linjenumrene kan avvike fra diffen). Med pr: filen slik den blir ETTER pull requesten, ' +
      'med de samme linjenumrene som les_diff, også for nye filer. Bruk pr når du sjekker fil og linje i et funn.',
    input_schema: {
      type: 'object',
      properties: {
        fil: { type: 'string', description: 'Stien i prosjektet, f.eks. src/app.js.' },
        pr: { type: 'number', description: 'Nummeret på pull requesten. Med det får du filen etter endringen.' },
      },
      required: ['fil'],
    },
  },
  kjør: async ({ fil, pr } = {}) => {
    const rel = tryggSti(fil);
    const full = path.join(REPO, rel);
    let linjer = fs.existsSync(full) && fs.statSync(full).isFile() ? lesRepoFil(full).split('\n') : null;
    if (pr !== undefined && pr !== null && pr !== '') {
      const iPr = lesRaDiff(finnPr(pr));
      const endret = iPr.find((f) => f.fil === rel) ?? (linjer ? null : iPr.find((f) => f.fil.endsWith(`/${rel}`)));
      if (endret) linjer = endret.slettet ? null : brukHunker(linjer ?? [], endret.hunker);
    }
    if (!linjer) throw new Error(`Fant ikke «${fil}». Filene som finnes: ${alleFiler().join(', ')}`);
    if (linjer.at(-1) === '') linjer.pop();
    return linjer.map((l, i) => `${String(i + 1).padStart(4)} |${l ? ` ${l}` : ''}`).join('\n');
  },
};

export const finnBruk = {
  definisjon: {
    name: 'finn_bruk',
    description:
      'Søker etter et navn (funksjon, variabel, tabell, rute) i hele kodeprosjektet slik det var før pull requesten. ' +
      'Gir fil, linje og selve linjen for hvert treff. Nyttig for å se hvordan noe brukes andre steder, eller om det brukes i det hele tatt.',
    input_schema: {
      type: 'object',
      properties: { navn: { type: 'string', description: 'Teksten det søkes etter, f.eks. validerOnske.' } },
      required: ['navn'],
    },
  },
  kjør: async ({ navn } = {}) => {
    const sok = String(navn ?? '');
    if (!sok.trim()) throw new Error('Oppgi et navn å søke etter.');
    const treff = [];
    for (const fil of alleFiler()) {
      lesRepoFil(path.join(REPO, fil))
        .split('\n')
        .forEach((tekst, i) => {
          if (tekst.includes(sok)) treff.push({ fil, linje: i + 1, tekst: tekst.trim() });
        });
    }
    return treff.length ? treff : `Ingen treff på «${sok}» i prosjektet (før pull requesten).`;
  },
};
