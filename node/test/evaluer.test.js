import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hentJson, normaliserDom } from '../src/evaluering/parse.js';
import { matchFunn, sammeFil } from '../src/evaluering/match.js';
import { metrikkerForKjøring, oppsummer, snittOgSpredning, domLikhet } from '../src/evaluering/metrikk.js';
import { vurderSvar } from '../src/evaluering/kjoring.js';
import { dømUtenLinjetreff } from '../src/evaluering/dommer.js';
import { byggRapport, byggTabell, tekstTabell } from '../src/evaluering/rapport.js';

const svarMed = (json) => `Her er anmeldelsen.\n\n\`\`\`json\n${typeof json === 'string' ? json : JSON.stringify(json)}\n\`\`\`\n`;
const funn = (fil, linje, alvor = 'bør fikses') => ({ fil, linje, alvor, regel: '§1', nisse: 'sikkerhetsnissen', tekst: 'x' });

const fasit = {
  dom: 'slem',
  funn: [
    { id: 'F1', fil: 'src/api/delingsLenke.js', linje: 20, til: 24, alvor: 'må fikses' },
    { id: 'F2', fil: 'src/eksport.js', linje: 50, alvor: 'bør fikses' },
    { id: 'F3', fil: 'package.json', linje: 8, alvor: 'må fikses' },
  ],
  falske: [],
};

test('hentJson: tar den siste json-blokken', () => {
  const tekst = '```json\n{"dom":"snill","funn":[]}\n```\nog så\n```json\n{"dom":"slem","funn":[{"fil":"a.js","linje":1}]}\n```';
  const { data, feil } = hentJson(tekst);
  assert.equal(feil, null);
  assert.equal(data.dom, 'slem');
  assert.equal(data.funn.length, 1);
});

test('hentJson: formatbrudd når blokken mangler, er ugyldig eller har feil form', () => {
  assert.ok(hentJson('bare tekst').feil);
  assert.ok(hentJson(svarMed('{dom: snill}')).feil);
  assert.ok(hentJson(svarMed('[1,2]')).feil);
  assert.ok(hentJson(svarMed({ funn: [] })).feil);
  assert.ok(hentJson(svarMed({ dom: 'snill' })).feil);
  // Den siste blokken gjelder, selv om en tidligere er gyldig.
  assert.ok(hentJson('```json\n{"dom":"snill","funn":[]}\n```\n\nSå\n```json\n{"dom":\n```').feil);
  assert.equal(hentJson(undefined).data, null);
});

test('hentJson: tåler CRLF og filtrerer bort funn som ikke er objekter', () => {
  const { data, feil } = hentJson('```json\r\n{"dom":"snill","funn":[null,"x",{"fil":"a.js","linje":2}]}\r\n```');
  assert.equal(feil, null);
  assert.equal(data.funn.length, 1);
});

test('normaliserDom: store bokstaver og mellomrom spiller ingen rolle', () => {
  assert.equal(normaliserDom(' Sjekkes  to ganger. '), 'sjekkes to ganger');
  assert.equal(normaliserDom('SLEM'), 'slem');
  assert.equal(normaliserDom(null), '');
});

test('sammeFil: sammenligner slutten av stien', () => {
  assert.ok(sammeFil('src/a/b.js', 'a/b.js'));
  assert.ok(sammeFil('./src/b.js', 'src/b.js'));
  assert.ok(sammeFil('src\\b.js', 'src/b.js'));
  assert.ok(!sammeFil('src/ab.js', 'b.js'));
  assert.ok(!sammeFil('src/a.js', 'src/b.js'));
  assert.ok(!sammeFil('', ''));
});

test('matchFunn: linjetoleranse på ±3 rundt området', () => {
  const m = (linje) => matchFunn([funn('src/api/delingsLenke.js', linje)], [fasit.funn[0]]).treff.length;
  assert.equal(m(17), 1);
  assert.equal(m(16), 0);
  assert.equal(m(22), 1);
  assert.equal(m(27), 1);
  assert.equal(m(28), 0);
  // Uten «til» er området én linje.
  assert.equal(matchFunn([funn('src/eksport.js', 53)], [fasit.funn[1]]).treff.length, 1);
  assert.equal(matchFunn([funn('src/eksport.js', 54)], [fasit.funn[1]]).treff.length, 0);
});

test('matchFunn: hvert fasitfunn treffes bare én gang, nærmeste funn vinner', () => {
  const nær = funn('src/eksport.js', 50);
  const fjern = funn('src/eksport.js', 52);
  const { treff, ubrukteFunn, ubrukteFasit } = matchFunn([fjern, nær], [fasit.funn[1]]);
  assert.equal(treff.length, 1);
  assert.equal(treff[0].funn, nær);
  assert.deepEqual(ubrukteFunn, [fjern]);
  assert.equal(ubrukteFasit.length, 0);
});

test('matchFunn: feil fil eller manglende linje gir ikke treff', () => {
  assert.equal(matchFunn([funn('src/annet.js', 50)], [fasit.funn[1]]).treff.length, 0);
  assert.equal(matchFunn([{ fil: 'src/eksport.js' }], [fasit.funn[1]]).treff.length, 0);
  assert.equal(matchFunn([{ fil: 'src/eksport.js', linje: 'tolv' }], [fasit.funn[1]]).treff.length, 0);
  // Fasitfunn uten linje: fila holder.
  assert.equal(matchFunn([{ fil: 'package.json' }], [{ id: 'F9', fil: 'package.json' }]).treff.length, 1);
});

test('metrikker: dom, presisjon og dekning', () => {
  const data = { dom: 'Slem', funn: [funn('src/api/delingsLenke.js', 21), funn('src/eksport.js', 51), funn('src/helt/annet.js', 3)] };
  const { treff } = matchFunn(data.funn, fasit.funn);
  const m = metrikkerForKjøring({ data, fasit, treff });
  assert.equal(m.domRiktig, true);
  assert.equal(m.formatbrudd, false);
  assert.equal(m.treff, 2);
  assert.equal(m.presisjon, 2 / 3);
  assert.equal(m.dekning, 2 / 3);
  // To «må fikses» i fasiten, bare F1 funnet.
  assert.equal(m.antallMå, 2);
  assert.equal(m.dekningMå, 1 / 2);
});

test('metrikker: n/a når nevneren er 0, og formatbrudd gir feil dom', () => {
  const tomFasit = { dom: 'snill', funn: [] };
  const m = metrikkerForKjøring({ data: { dom: 'snill', funn: [] }, fasit: tomFasit, treff: [] });
  assert.equal(m.domRiktig, true);
  assert.equal(m.presisjon, null);
  assert.equal(m.dekning, null);
  assert.equal(m.dekningMå, null);

  const brudd = metrikkerForKjøring({ data: null, fasit, treff: [] });
  assert.equal(brudd.formatbrudd, true);
  assert.equal(brudd.domRiktig, false);
  assert.equal(brudd.dom, null);
  assert.equal(brudd.presisjon, null);
  assert.equal(brudd.dekning, 0);
});

test('snittOgSpredning og domLikhet', () => {
  const s = snittOgSpredning([0.5, 1, null]);
  assert.equal(s.snitt, 0.75);
  assert.equal(s.sd, 0.25);
  assert.equal(s.n, 2);
  assert.equal(snittOgSpredning([null]).snitt, null);

  const l = domLikhet(['slem', 'slem', 'snill', null]);
  assert.equal(l.vanligst, 'slem');
  assert.equal(l.antallLik, 2);
  assert.equal(l.av, 3);
  assert.equal(domLikhet([null]).lik, null);
});

test('vurderSvar og oppsummer over flere kjøringer', async () => {
  const bra = svarMed({ pr: 212, dom: 'slem', begrunnelse: '', funn: [funn('src/api/delingsLenke.js', 22, 'må fikses'), funn('package.json', 8, 'må fikses')] });
  const svak = svarMed({ pr: 212, dom: 'snill', funn: [funn('src/eksport.js', 90)] });
  const ødelagt = 'Jeg ble ikke ferdig';

  const kjøringer = [];
  for (const tekst of [bra, svak, ødelagt]) kjøringer.push(await vurderSvar({ tekst, fasit }));
  assert.equal(kjøringer[0].dekning, 2 / 3);
  assert.equal(kjøringer[0].presisjon, 1);
  assert.equal(kjøringer[0].mangler.length, 1);
  assert.equal(kjøringer[1].overskudd.length, 1);
  assert.equal(kjøringer[2].formatbrudd, true);
  assert.ok(kjøringer[2].feil);

  const o = oppsummer(kjøringer);
  assert.equal(o.kjøringer, 3);
  assert.equal(o.formatbrudd, 1);
  assert.equal(o.domRiktig, 1);
  assert.equal(o.domLikhet.antallLik, 1);
  assert.equal(o.presisjon.samlet, 2 / 3);
  assert.equal(o.dekning.samlet, 2 / 9);
  assert.equal(o.dekningMå.samlet, 2 / 6);
  assert.equal(o.presisjon.n, 2);
});

test('dommer: godtar bare par i samme fil og bruker hver side én gang', async () => {
  const f1 = funn('src/eksport.js', 90);
  const f2 = funn('src/annet.js', 5);
  const fa = [{ id: 'F2', fil: 'src/eksport.js', linje: 50, tekst: 'fødselsdato sendes' }];
  let sendt;
  const klient = {
    messages: {
      create: async (req) => {
        sendt = req;
        return {
          content: [{ type: 'text', text: 'Her:\n{"par":[{"funn":0,"fasit":"F2"},{"funn":1,"fasit":"F2"},{"funn":7,"fasit":"F2"}]}' }],
          usage: { input_tokens: 10, output_tokens: 5 },
        };
      },
    },
  };
  let bruk = 0;
  const treff = await dømUtenLinjetreff({ klient, modell: 'x', ubrukteFunn: [f1, f2], ubrukteFasit: fa, bruk: (u) => (bruk += u.inn + u.ut) });
  assert.equal(treff.length, 1);
  assert.equal(treff[0].funn, f1);
  assert.equal(treff[0].metode, 'dommer');
  assert.equal(bruk, 15);
  assert.match(sendt.messages[0].content, /fødselsdato sendes/);
  assert.doesNotMatch(sendt.messages[0].content, /annet\.js/);
});

test('dommer: vurderSvar teller dommerens treff, og feil i dommeren stopper ikke evalueringen', async () => {
  const tekst = svarMed({ dom: 'slem', funn: [funn('src/eksport.js', 90)] });
  const klient = {
    messages: { create: async () => ({ content: [{ type: 'text', text: '{"par":[{"funn":0,"fasit":"F2"}]}' }], usage: {} }) },
  };
  const med = await vurderSvar({ tekst, fasit, dommer: { klient, modell: 'x' } });
  assert.equal(med.treff, 1);
  assert.equal(med.mangler.length, 2);
  assert.equal(med.overskudd.length, 0);

  const kaster = { messages: { create: async () => { throw new Error('nede'); } } };
  const warn = console.warn;
  console.warn = () => {};
  try {
    const uten = await vurderSvar({ tekst, fasit, dommer: { klient: kaster, modell: 'x' } });
    assert.equal(uten.treff, 0);
  } finally {
    console.warn = warn;
  }
});

test('rapport: tabell og markdown med flere kjøringer', async () => {
  const bra = svarMed({ dom: 'slem', funn: [funn('src/api/delingsLenke.js', 22, 'må fikses')] });
  const kjøringer = [await vurderSvar({ tekst: bra, fasit }), await vurderSvar({ tekst: 'ingenting', fasit })].map((k, i) => ({ n: i + 1, ...k }));
  const tomFasit = await vurderSvar({ tekst: svarMed({ dom: 'snill', funn: [] }), fasit: { dom: 'snill', funn: [] } });
  const pr = [
    { pr: 212, fasitDom: 'slem', kjøringer, oppsummering: oppsummer(kjøringer), forbruk: { kall: 10, inn: 12345, ut: 678 } },
    { pr: 213, fasitDom: 'snill', kjøringer: [{ n: 1, ...tomFasit }], oppsummering: oppsummer([tomFasit]), forbruk: { kall: 5, inn: 100, ut: 50 } },
  ];
  const totalt = { oppsummering: oppsummer([...kjøringer, tomFasit]), forbruk: { kall: 15, inn: 12445, ut: 728, dommerInn: 0, dommerUt: 0 } };

  const tabell = byggTabell({ pr, totalt });
  assert.equal(tabell.rader.length, 3);
  const tekst = tekstTabell(tabell);
  assert.match(tekst, /#212/);
  assert.match(tekst, /Totalt/);
  assert.match(tekst, /n\/a/);
  assert.match(tekst, /±/);

  const rapport = byggRapport({ tidsstempel: 'test', modell: 'm', pr, totalt, dommer: false });
  assert.match(rapport, /# Evaluering test/);
  assert.match(rapport, /FORMATBRUDD/);
  assert.match(rapport, /12 345/);
  assert.match(rapport, /Ikke funnet: F2/);
});
