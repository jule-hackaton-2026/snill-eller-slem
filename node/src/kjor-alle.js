// Kjører verkstedet på flere PR-er, flere ganger, lagrer anmeldelsene og måler dem mot fasiten.
//
//   npm run alle                       #212, #213 og #214, én gang hver
//   npm run alle -- --ganger 3         tre ganger hver (svarene varierer)
//   npm run alle -- --pr 214           bare én PR
//
// Resultatet havner i resultater/<tidspunkt>/: <pr>-<n>.json, <pr>-<n>.md og rapport.md.
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { kjørAgent, forbruk } from './agent.js';
import { verksmester, oppgaveFor } from './verksted.js';
import { nullstillAnmeldelse, hentAnmeldelse, somMarkdown } from './anmeldelse.js';
import { mal, rapport } from './mal.js';

const { values } = parseArgs({ options: { ganger: { type: 'string', default: '1' }, pr: { type: 'string', default: '212,213,214' } } });
const prer = values.pr.split(',').map((s) => Number(s.trim().replace('#', '')));
const ganger = Number(values.ganger);

const mappe = path.join(import.meta.dirname, '..', '..', 'resultater', new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19));
fs.mkdirSync(mappe, { recursive: true });

const malinger = [];
for (let n = 1; n <= ganger; n++) {
  for (const pr of prer) {
    console.log(`\n━━━━━━━━ PR #${pr}, kjøring ${n} av ${ganger} ━━━━━━━━\n`);
    nullstillAnmeldelse();
    const svar = await kjørAgent({ ...verksmester, oppgave: oppgaveFor(pr) });
    const anmeldelse = hentAnmeldelse() ?? { pr, dom: 'ikke levert', begrunnelse: svar.tekst, funn: [] };
    anmeldelse.pr = pr;
    anmeldelse.tekst = svar.tekst;
    fs.writeFileSync(path.join(mappe, `${pr}-${n}.json`), JSON.stringify(anmeldelse, null, 2));
    fs.writeFileSync(path.join(mappe, `${pr}-${n}.md`), `${somMarkdown(anmeldelse)}\n---\n\n${svar.tekst}\n`);
    const m = mal(anmeldelse);
    malinger.push(m);
    console.log(`\n📏 #${pr}: dom ${m.dom} (${m.riktigDom ? 'riktig' : 'FEIL'}), presisjon ${Math.round(m.presisjon * 100)} %, dekning ${m.dekning === null ? '–' : `${Math.round(m.dekning * 100)} %`}`);
  }
}

const tekst = `# Måling ${path.basename(mappe)}\n\n${rapport(malinger)}\n\nTokens: ${forbruk.inn} inn, ${forbruk.ut} ut, ${forbruk.kall} kall.\n`;
fs.writeFileSync(path.join(mappe, 'rapport.md'), tekst);
console.log(`\n${tekst}\nLagret i ${mappe}`);
