// Anmeldelsen som data. Verksmesteren leverer den med verktøyet lever_anmeldelse,
// så målingen (mal.js) og GitHub-kommentarene (github.js) slipper å tolke fritekst.
// Dommen følger faste regler, og verktøyet avviser en dom som ikke stemmer med funnene.

export const DOMMER = ['snill', 'slem', 'sjekkes to ganger'];
const ALVOR = ['må fikses', 'bør fikses', 'forslag'];
const SIKKERHET = ['høy', 'middels', 'lav'];

// Ett sikkert brudd gir slem. Brudd det er tvil om gir sjekkes to ganger. Ellers snill.
export function regnUtDom(funn) {
  const maFikses = funn.filter((f) => f.alvor === 'må fikses');
  if (maFikses.some((f) => f.sikkerhet === 'høy')) return 'slem';
  if (maFikses.length) return 'sjekkes to ganger';
  return 'snill';
}

let levert = null;
export const nullstillAnmeldelse = () => (levert = null);
export const hentAnmeldelse = () => levert;

export const leverAnmeldelse = {
  definisjon: {
    name: 'lever_anmeldelse',
    description:
      'Leverer den ferdige anmeldelsen: dommen og funnene kontrollnissen godkjente. Kalles én gang, til slutt. ' +
      'Dommen må følge reglene: minst ett funn «må fikses» med sikkerhet «høy» gir slem; ellers gir minst ett «må fikses» sjekkes to ganger; ellers snill. ' +
      'Stemmer ikke dommen med funnene, får du en feil tilbake og må rette.',
    input_schema: {
      type: 'object',
      properties: {
        pr: { type: 'number', description: 'Nummeret på pull requesten.' },
        dom: { type: 'string', enum: DOMMER },
        begrunnelse: { type: 'string', description: 'To–tre setninger om hvorfor dommen ble som den ble.' },
        funn: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              fil: { type: 'string', description: 'Hele stien, f.eks. src/ruter/deling.js' },
              linje: { type: 'integer', description: 'Linjen i filen etter endringen (tallet foran | i diffen).' },
              regel: { type: 'string', description: 'Seksjon og dato, f.eks. «§1 Sikkerhet (2025-03-04)».' },
              alvor: { type: 'string', enum: ALVOR },
              sikkerhet: { type: 'string', enum: SIKKERHET },
              nisse: { type: 'string', description: 'Hvilken nisse som fant det.' },
              tekst: { type: 'string', description: 'Hva som er galt og hva som bør gjøres, én–to setninger.' },
            },
            required: ['fil', 'linje', 'regel', 'alvor', 'sikkerhet', 'nisse', 'tekst'],
          },
        },
      },
      required: ['pr', 'dom', 'begrunnelse', 'funn'],
    },
  },
  kjør: async (anmeldelse) => {
    const funn = anmeldelse.funn ?? [];
    const forventet = regnUtDom(funn);
    if (anmeldelse.dom !== forventet) {
      throw new Error(
        `Dommen «${anmeldelse.dom}» stemmer ikke med funnene: etter reglene blir det «${forventet}». ` +
          'Rett dommen, eller rett alvor og sikkerhet på funnene hvis de er feil, og lever på nytt.',
      );
    }
    levert = { ...anmeldelse, funn };
    return `Anmeldelsen er levert med dommen «${anmeldelse.dom}» og ${funn.length} funn. Skriv nå anmeldelsen for mennesker.`;
  },
};

const MERKE = { snill: '🟢 SNILL', slem: '🔴 SLEM', 'sjekkes to ganger': '🟡 SJEKKES TO GANGER' };
const REKKEFOLGE = { 'må fikses': 0, 'bør fikses': 1, forslag: 2 };

export function somMarkdown(a) {
  const funn = [...a.funn].sort((x, y) => REKKEFOLGE[x.alvor] - REKKEFOLGE[y.alvor]);
  const linjer = [`# PR #${a.pr}: ${MERKE[a.dom] ?? a.dom}`, '', a.begrunnelse, ''];
  for (const alvor of ALVOR) {
    const gruppe = funn.filter((f) => f.alvor === alvor);
    if (!gruppe.length) continue;
    linjer.push(`## ${alvor[0].toUpperCase()}${alvor.slice(1)}`, '');
    for (const f of gruppe) linjer.push(`- \`${f.fil}:${f.linje}\` ${f.tekst} _${f.regel}, ${f.nisse}, sikkerhet ${f.sikkerhet}_`);
    linjer.push('');
  }
  if (!funn.length) linjer.push('Ingen funn.', '');
  return linjer.join('\n');
}
