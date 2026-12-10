// Valgfri LLM-dommer (--dommer): funn som ikke traff på linje, men kan gjelde
// samme sak som et fasitfunn i samme fil. Av som standard, fordi den koster
// tokens og gjør tallene mindre strenge.
import { sammeFil } from './match.js';

const SYSTEM = `Du er en streng dommer som sammenligner funn fra en kodeanmeldelse med en fasit.
Et funn og et fasitfunn er «samme sak» bare hvis de peker på samme konkrete problem i koden
(samme brudd på samme regel, samme sted), selv om linjenummeret er litt feil eller ordlyden er annerledes.
Funn som bare gjelder samme tema, men et annet sted eller et annet problem, er ikke samme sak.
Hvert funn og hvert fasitfunn kan brukes høyst én gang.
Svar bare med JSON: {"par": [{"funn": <nummer>, "fasit": "<id>"}]}. Ingen treff gir {"par": []}.`;

// klient og modell sendes inn, så den kan testes uten API.
export async function dømUtenLinjetreff({ klient, modell, ubrukteFunn, ubrukteFasit, bruk }) {
  // Samme fil er et krav, ellers kan dommeren bare gjette seg til treff.
  const kandidater = ubrukteFunn.map((f, i) => ({ f, i })).filter(({ f }) => ubrukteFasit.some((fa) => sammeFil(f.fil, fa.fil)));
  if (kandidater.length === 0 || ubrukteFasit.length === 0) return [];

  const fasitId = (fa, j) => String(fa.id ?? `#${j + 1}`);
  const tekst = [
    'FUNN:',
    ...kandidater.map(({ f, i }) => `${i}: ${f.fil}:${f.linje} [${f.regel ?? ''}] ${f.tekst ?? ''}`),
    '',
    'FASIT:',
    ...ubrukteFasit.map((fa, j) => `${fasitId(fa, j)}: ${fa.fil}:${fa.linje}${fa.til ? `-${fa.til}` : ''} [${fa.regel ?? ''}] ${fa.tekst ?? ''}`),
  ].join('\n');

  const svar = await klient.messages.create({
    model: modell,
    max_tokens: 2000,
    system: SYSTEM,
    messages: [{ role: 'user', content: tekst }],
  });
  bruk?.({ inn: svar.usage?.input_tokens ?? 0, ut: svar.usage?.output_tokens ?? 0 });

  const svarTekst = svar.content.filter((b) => b.type === 'text').map((b) => b.text).join('\n');
  const rå = svarTekst.match(/\{[\s\S]*\}/)?.[0];
  let par;
  try {
    par = JSON.parse(rå).par;
  } catch {
    return [];
  }
  if (!Array.isArray(par)) return [];

  // Modellens svar kontrolleres: kjente nummer, samme fil, og ingen brukes to ganger.
  const treff = [];
  const brukteFunn = new Set();
  const brukteFasit = new Set();
  for (const p of par) {
    const funn = kandidater.find(({ i }) => i === Number(p?.funn))?.f;
    const j = ubrukteFasit.findIndex((fa, k) => fasitId(fa, k) === String(p?.fasit));
    if (!funn || j < 0 || brukteFunn.has(funn) || brukteFasit.has(j)) continue;
    if (!sammeFil(funn.fil, ubrukteFasit[j].fil)) continue;
    brukteFunn.add(funn);
    brukteFasit.add(j);
    treff.push({ funn, fasit: ubrukteFasit[j], metode: 'dommer' });
  }
  return treff;
}
