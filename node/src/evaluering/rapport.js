// Tabellen til konsollen og rapport.md.

const prosent = (x) => (x === null || x === undefined ? 'n/a' : `${Math.round(x * 100)} %`);
const tall = (n) => String(Math.round(n ?? 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

// Med flere kjøringer vises snitt og spredning (± standardavvik i prosentpoeng).
function mål(m, flere) {
  if (!flere) return prosent(m.snitt);
  if (m.snitt === null) return 'n/a';
  return `${prosent(m.snitt)} ±${Math.round(m.sd * 100)}`;
}

function domKolonne(o, flere) {
  const riktig = `${o.domRiktig}/${o.kjøringer}`;
  if (!flere) return riktig;
  const lik = o.domLikhet.vanligst === null ? 'n/a' : `${o.domLikhet.antallLik}/${o.domLikhet.av}`;
  return `${riktig} (lik: ${lik})`;
}

// pr: [{ pr, fasitDom, oppsummering, forbruk }], totalt: { oppsummering, forbruk }
export function byggTabell({ pr, totalt }) {
  const flere = pr.some((p) => p.oppsummering.kjøringer > 1) || totalt.oppsummering.kjøringer > 1;
  const overskrift = ['PR', 'Fasit', 'Dom riktig', 'Presisjon', 'Dekning', 'Dekning må fikses', 'Funn/kjøring', 'Formatbrudd'];
  const rad = (navn, fasitDom, o) => [
    navn,
    fasitDom ?? '',
    domKolonne(o, flere),
    mål(o.presisjon, flere),
    mål(o.dekning, flere),
    mål(o.dekningMå, flere),
    o.funnPerKjøring === null ? 'n/a' : o.funnPerKjøring.toFixed(1),
    String(o.formatbrudd),
  ];
  const rader = pr.map((p) => rad(`#${p.pr}`, p.fasitDom, p.oppsummering));
  // Totalt er samlet over alle kjøringer, så en PR med mange funn teller mer.
  const t = totalt.oppsummering;
  const samlet = {
    ...t,
    presisjon: { ...t.presisjon, snitt: t.presisjon.samlet },
    dekning: { ...t.dekning, snitt: t.dekning.samlet },
    dekningMå: { ...t.dekningMå, snitt: t.dekningMå.samlet },
  };
  rader.push(rad('Totalt', '', samlet));
  return { overskrift, rader };
}

export function tekstTabell({ overskrift, rader }) {
  const bredder = overskrift.map((h, i) => Math.max(h.length, ...rader.map((r) => r[i].length)));
  const linje = (r) => r.map((c, i) => c.padEnd(bredder[i])).join('  ').trimEnd();
  return [linje(overskrift), bredder.map((b) => '-'.repeat(b)).join('  '), ...rader.map(linje)].join('\n');
}

export function markdownTabell({ overskrift, rader }) {
  const linje = (r) => `| ${r.join(' | ')} |`;
  return [linje(overskrift), linje(overskrift.map(() => '---')), ...rader.map(linje)].join('\n');
}

export function byggRapport({ tidsstempel, modell, pr, totalt, dommer }) {
  const tabell = byggTabell({ pr, totalt });
  const f = totalt.forbruk;
  const deler = [
    `# Evaluering ${tidsstempel}`,
    '',
    `Modell: ${modell ?? 'ukjent'}. Dommer: ${dommer ? 'på (LLM-dommer for funn uten linjetreff)' : 'av (bare matching på fil og linje ±3)'}.`,
    '',
    markdownTabell(tabell),
    '',
    '- **Dom riktig**: kjøringer der dommen var lik fasitens. «lik» er andelen kjøringer som endte på den vanligste dommen.',
    '- **Presisjon**: funn som traff et fasitfunn / alle funn. **Dekning**: fasitfunn truffet / alle fasitfunn. n/a betyr at nevneren er 0.',
    '- Ved flere kjøringer er tallene snitt ± standardavvik mellom kjøringene. Totalt-raden er samlet over alle kjøringer.',
    '',
    '## Tokenforbruk',
    '',
    '| PR | Kall | Tokens inn | Tokens ut |',
    '| --- | --- | --- | --- |',
    ...pr.map((p) => `| #${p.pr} | ${tall(p.forbruk.kall)} | ${tall(p.forbruk.inn)} | ${tall(p.forbruk.ut)} |`),
    `| Totalt | ${tall(f.kall)} | ${tall(f.inn)} | ${tall(f.ut)} |`,
    '',
  ];
  if (f.dommerInn || f.dommerUt) deler.push(`Dommeren brukte i tillegg ${tall(f.dommerInn)} tokens inn og ${tall(f.dommerUt)} ut.`, '');

  deler.push('## Per kjøring', '');
  for (const p of pr) {
    deler.push(`### PR #${p.pr} (fasit: ${p.fasitDom ?? 'ukjent'})`, '');
    for (const k of p.kjøringer) {
      const status = k.formatbrudd ? `FORMATBRUDD (${k.feil ?? 'ukjent'})` : `dom «${k.dom}» ${k.domRiktig ? '(riktig)' : '(feil)'}`;
      deler.push(`- #${k.n}: ${status}. ${k.treff}/${k.antallFunn} funn traff, ${k.fasitTruffet.length}/${k.antallFasit} fasitfunn funnet.`);
      if (k.mangler.length) deler.push(`  - Ikke funnet: ${k.mangler.map((m) => `${m.id ?? '?'} ${m.fil}:${m.linje}`).join(', ')}`);
      if (k.overskudd.length) deler.push(`  - Uten treff: ${k.overskudd.map((m) => `${m.fil}:${m.linje}`).join(', ')}`);
    }
    deler.push('');
  }
  return deler.join('\n');
}
