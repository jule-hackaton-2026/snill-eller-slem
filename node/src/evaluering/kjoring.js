// Ett svar fra verksmesteren målt mot fasiten for den PR-en.
import { hentJson } from './parse.js';
import { matchFunn } from './match.js';
import { metrikkerForKjøring } from './metrikk.js';
import { dømUtenLinjetreff } from './dommer.js';

// dommer er valgfri: { klient, modell, bruk }. Uten den er alt deterministisk.
export async function vurderSvar({ tekst, fasit, dommer }) {
  const { data, feil } = hentJson(tekst);
  const fasitFunn = fasit.funn ?? [];
  let { treff, ubrukteFunn, ubrukteFasit } = matchFunn(data?.funn ?? [], fasitFunn);

  if (dommer && data && ubrukteFunn.length > 0 && ubrukteFasit.length > 0) {
    try {
      const ekstra = await dømUtenLinjetreff({ ...dommer, ubrukteFunn, ubrukteFasit });
      treff = [...treff, ...ekstra].sort((a, b) => fasitFunn.indexOf(a.fasit) - fasitFunn.indexOf(b.fasit));
      ubrukteFunn = ubrukteFunn.filter((f) => !ekstra.some((t) => t.funn === f));
      ubrukteFasit = ubrukteFasit.filter((f) => !ekstra.some((t) => t.fasit === f));
    } catch (e) {
      // Feiler dommeren, står linjematchingen alene. Evalueringen skal ikke stoppe for det.
      console.warn(`Dommeren feilet: ${e.message}`);
    }
  }

  return {
    ...metrikkerForKjøring({ data, fasit, treff }),
    feil,
    treffliste: treff,
    fasitTruffet: treff.map((t) => t.fasit),
    mangler: ubrukteFasit,
    overskudd: ubrukteFunn,
  };
}
