import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  hentJson, byggPayload, lagSti, flyttTilBody, gyldigeLinjer, ugyldigeKommentarer, nisseikon,
} from '../src/github.js';

const JSON_SVAR = {
  pr: 212,
  dom: 'slem',
  begrunnelse: 'Passord i klartekst.',
  funn: [
    { fil: 'src/auth.js', linje: 12, alvor: 'må fikses', regel: 'S1', nisse: 'sikkerhetsnissen', tekst: 'Hemmelighet i koden.' },
    { fil: 'src/liste.js', linje: 40, alvor: 'forslag', regel: 'L3', nisse: 'lesbarhetsnissen', tekst: 'Lang funksjon.' },
    { fil: 'test/liste.test.js', linje: null, alvor: 'bør fikses', regel: 'T1', nisse: 'testnissen', tekst: 'Mangler test.' },
  ],
};
const svarTekst = (obj) => `Her er anmeldelsen.\n\n\`\`\`json\n${JSON.stringify(obj, null, 2)}\n\`\`\`\n`;

test('hentJson leser den siste json-blokken', () => {
  const tekst = `\`\`\`json\n{"dom":"snill"}\n\`\`\`\nIgjen:\n${svarTekst(JSON_SVAR)}`;
  const svar = hentJson(tekst);
  assert.equal(svar.dom, 'slem');
  assert.equal(svar.pr, 212);
  assert.equal(svar.funn.length, 3);
});

test('hentJson tåler blokk uten json-merke og rent JSON-objekt', () => {
  assert.equal(hentJson('```\n{"dom":"snill","funn":[]}\n```').dom, 'snill');
  assert.equal(hentJson('Dom: {"dom":"Sjekkes to ganger","funn":[]} slutt').dom, 'sjekkes to ganger');
});

test('hentJson gir tydelig feil uten blokk, med ødelagt JSON og ukjent dom', () => {
  assert.throws(() => hentJson('bare tekst'), /Fant ingen/);
  assert.throws(() => hentJson('```json\n{dom: slem,}\n```'), /lot seg ikke lese/);
  assert.throws(() => hentJson('```json\n{"dom":"kanskje"}\n```'), /Ukjent dom/);
});

test('hentJson gjør ugyldig linje til null', () => {
  const svar = hentJson(svarTekst({ dom: 'snill', funn: [{ fil: 'a.js', linje: 'x', tekst: 't' }, { fil: 'b.js', linje: 0, tekst: 't' }] }));
  assert.deepEqual(svar.funn.map((f) => f.linje), [null, null]);
});

test('lagSti setter prefiks foran uten doble skråstreker', () => {
  assert.equal(lagSti('src/a.js'), 'src/a.js');
  assert.equal(lagSti('src/a.js', 'node/'), 'node/src/a.js');
  assert.equal(lagSti('./src/a.js', './node'), 'node/src/a.js');
  assert.equal(lagSti('src\\a.js', 'ønskeliste'), 'ønskeliste/src/a.js');
});

test('byggPayload: event etter dom', () => {
  const event = (dom) => byggPayload(hentJson(svarTekst({ ...JSON_SVAR, dom }))).event;
  assert.equal(event('slem'), 'REQUEST_CHANGES');
  assert.equal(event('sjekkes to ganger'), 'COMMENT');
  assert.equal(event('snill'), 'APPROVE');
});

test('byggPayload: én kommentar per funn med linje, resten i body', () => {
  const payload = byggPayload(hentJson(svarTekst(JSON_SVAR)), { prefiks: 'onskeliste' });
  assert.equal(payload.comments.length, 2);
  assert.deepEqual(payload.comments.map((c) => [c.path, c.line, c.side]), [
    ['onskeliste/src/auth.js', 12, 'RIGHT'],
    ['onskeliste/src/liste.js', 40, 'RIGHT'],
  ]);
  const [c] = payload.comments;
  assert.match(c.body, /Må fikses/);
  assert.match(c.body, /regel S1/);
  assert.match(c.body, /🔐 sikkerhetsnissen/);
  assert.match(c.body, /Hemmelighet i koden\./);

  assert.match(payload.body, /🎅/);
  assert.match(payload.body, /slem/);
  assert.match(payload.body, /Passord i klartekst\./);
  assert.match(payload.body, /🧪 testnissen/);
  assert.match(payload.body, /onskeliste\/test\/liste\.test\.js/);
  assert.doesNotMatch(payload.body, /Hemmelighet i koden/);
});

test('byggPayload: JSON-en har bare feltene GitHub kjenner', () => {
  const payload = JSON.parse(JSON.stringify(byggPayload(hentJson(svarTekst(JSON_SVAR)))));
  assert.deepEqual(Object.keys(payload).sort(), ['body', 'comments', 'event']);
  assert.deepEqual(Object.keys(payload.comments[0]).sort(), ['body', 'line', 'path', 'side']);
});

test('nisseikon matcher på deler av navnet', () => {
  assert.equal(nisseikon('spor_testnissen'), '🧪');
  assert.equal(nisseikon('Lesbarhetsnissen'), '🔍');
});

const PATCH = '@@ -1,3 +10,4 @@\n a\n-b\n+c\n+d\n e\n@@ -20,2 +30,2 @@\n x\n+y\n\\ No newline at end of file';

test('gyldigeLinjer leser høyre side av diffen', () => {
  const kart = gyldigeLinjer([{ filename: 'src/a.js', patch: PATCH }, { filename: 'bilde.png' }]);
  assert.deepEqual([...kart.get('src/a.js')], [10, 11, 12, 13, 30, 31]);
  assert.equal(kart.get('bilde.png').size, 0);
});

test('flyttTilBody tar de ugyldige kommentarene inn i body og beholder resten', () => {
  const svar = hentJson(svarTekst(JSON_SVAR));
  const payload = byggPayload(svar);
  const gyldige = gyldigeLinjer([{ filename: 'src/auth.js', patch: '@@ -1,1 +12,1 @@\n+x' }]);
  const ugyldige = ugyldigeKommentarer(payload.comments, gyldige);
  assert.deepEqual(ugyldige, [1]);

  const ny = flyttTilBody(svar, payload, ugyldige);
  assert.equal(ny.comments.length, 1);
  assert.equal(ny.comments[0].path, 'src/auth.js');
  assert.match(ny.body, /ikke er med i diffen/);
  assert.match(ny.body, /src\/liste\.js:40/);
  assert.match(ny.body, /Lang funksjon\./);
  assert.equal(ny.event, payload.event);
});
