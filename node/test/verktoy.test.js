import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { lesFil, finnBruk } from '../src/verktoy.js';

const REPO = path.join(import.meta.dirname, '..', '..', 'data', 'repo');
const linjerIFil = (sti) => fs.readFileSync(path.join(REPO, sti), 'utf8').split(/\r?\n/).filter((_, i, a) => i < a.length - 1 || a[i] !== '');

test('les_fil: hele stien gir linjenummer foran hver linje', async () => {
  const ut = await lesFil.kjør({ fil: 'src/tilgang.js' });
  const linjer = ut.split('\n');
  const orig = linjerIFil('src/tilgang.js');
  assert.equal(linjer.length, orig.length);
  assert.equal(linjer[0], `   1 |${orig[0] ? ` ${orig[0]}` : ''}`);
  assert.match(linjer[47], /^  48 \| export function sjekkEier/);
});

test('les_fil: entydig filnavn gir samme resultat som hele stien', async () => {
  assert.equal(await lesFil.kjør({ fil: 'tilgang.js' }), await lesFil.kjør({ fil: 'src/tilgang.js' }));
  assert.equal(await lesFil.kjør({ fil: './src/tilgang.js' }), await lesFil.kjør({ fil: 'src/tilgang.js' }));
});

test('les_fil: slutten av stien virker, men et løsrevet navnestykke gjør ikke', async () => {
  assert.equal(await lesFil.kjør({ fil: 'ruter/onsker.js' }), await lesFil.kjør({ fil: 'src/ruter/onsker.js' }));
  await assert.rejects(lesFil.kjør({ fil: 'onsker' }), /finnes ikke/);
});

test('les_fil: ../ og absolutte stier avvises', async () => {
  await assert.rejects(lesFil.kjør({ fil: '../../.env' }), /Ugyldig sti/);
  await assert.rejects(lesFil.kjør({ fil: 'src/../../pr/212/endring.diff' }), /Ugyldig sti/);
  await assert.rejects(lesFil.kjør({ fil: path.join(REPO, 'src', 'app.js') }), /Ugyldig sti/);
  await assert.rejects(lesFil.kjør({ fil: '/etc/passwd' }), /Ugyldig sti/);
  await assert.rejects(lesFil.kjør({ fil: 'C:\\Windows\\win.ini' }), /Ugyldig sti/);
});

test('les_fil: fil som ikke finnes lister filene som finnes', async () => {
  await assert.rejects(lesFil.kjør({ fil: 'src/finnes-ikke.js' }), (e) => {
    assert.match(e.message, /finnes ikke/);
    assert.match(e.message, /src\/app\.js/);
    assert.match(e.message, /src\/ruter\/onsker\.js/);
    return true;
  });
});

test('les_fil: manglende fil-argument gir feil', async () => {
  await assert.rejects(lesFil.kjør({}), /Oppgi en fil/);
});

test('finn_bruk: treff har fil, linje og tekst, og fil er relativ med /', async () => {
  const treff = await finnBruk.kjør({ navn: 'sjekkEier' });
  assert.ok(Array.isArray(treff));
  const def = treff.find((t) => t.fil === 'src/tilgang.js' && t.tekst.includes('export function sjekkEier'));
  assert.ok(def, 'fant definisjonen');
  assert.equal(def.linje, 48);
  assert.ok(treff.some((t) => t.fil === 'src/ruter/onsker.js'), 'fant bruk i undermappe');
  for (const t of treff) {
    assert.ok(t.tekst.includes('sjekkEier'));
    assert.ok(!t.fil.includes('\\'));
  }
});

test('finn_bruk: ingen treff er et svar, ikke en feil', async () => {
  const ut = await finnBruk.kjør({ navn: 'detteNavnetFinnesIkkeNoeSted' });
  assert.match(ut, /Ingen treff/);
});

test('finn_bruk: tomt navn gir feil', async () => {
  await assert.rejects(finnBruk.kjør({ navn: '  ' }), /Oppgi et navn/);
});

test('finn_bruk: for mange treff kuttes og det sies fra', async () => {
  // Bokstaven e står på mange linjer i mange filer, så det blir over 100 treff.
  const ut = await finnBruk.kjør({ navn: 'e' });
  assert.equal(ut.treff.length, 100);
  assert.match(ut.merknad, /100/);
});
