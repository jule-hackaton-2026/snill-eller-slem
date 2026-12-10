// Tallene: dom, presisjon og dekning per kjøring, og snitt og spredning over flere.
import { normaliserDom } from './parse.js';

const erMå = (f) => normaliserDom(f.alvor) === 'må fikses';
const forhold = (teller, nevner) => (nevner > 0 ? teller / nevner : null);

// resultat er fra matchFunn (evt. utvidet av dommeren). data er null ved formatbrudd.
export function metrikkerForKjøring({ data, fasit, treff }) {
  const fasitFunn = fasit.funn ?? [];
  const funn = data?.funn ?? [];
  const må = fasitFunn.filter(erMå);
  const måTruffet = treff.filter((t) => erMå(t.fasit)).length;
  const dom = data ? normaliserDom(data.dom) : null;
  return {
    formatbrudd: data === null,
    dom,
    domRiktig: dom !== null && dom === normaliserDom(fasit.dom),
    antallFunn: funn.length,
    treff: treff.length,
    antallFasit: fasitFunn.length,
    antallMå: må.length,
    treffMå: måTruffet,
    // Uten funn finnes det ingenting å ha rett i, og uten fasitfunn ingenting å dekke.
    presisjon: forhold(treff.length, funn.length),
    dekning: forhold(treff.length, fasitFunn.length),
    dekningMå: forhold(måTruffet, må.length),
  };
}

export function snittOgSpredning(verdier) {
  const v = verdier.filter((x) => x !== null && x !== undefined);
  if (v.length === 0) return { snitt: null, sd: null, n: 0 };
  const snitt = v.reduce((s, x) => s + x, 0) / v.length;
  const varians = v.reduce((s, x) => s + (x - snitt) ** 2, 0) / v.length;
  return { snitt, sd: Math.sqrt(varians), n: v.length };
}

// Andelen kjøringer som endte på den vanligste dommen. Formatbrudd teller ikke.
export function domLikhet(doms) {
  const gyldige = doms.filter((d) => d !== null);
  if (gyldige.length === 0) return { lik: null, vanligst: null };
  const antall = new Map();
  for (const d of gyldige) antall.set(d, (antall.get(d) ?? 0) + 1);
  const [vanligst, n] = [...antall].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0];
  return { lik: n / gyldige.length, vanligst, antallLik: n, av: gyldige.length };
}

// Samler kjøringer (for én PR, eller alle) til tallene som havner i rapporten.
// Dom og andeler er summert over kjøringene. Spredningen er mellom kjøringene.
export function oppsummer(kjøringer) {
  const sum = (felt) => kjøringer.reduce((s, k) => s + k[felt], 0);
  const doms = kjøringer.map((k) => k.dom);
  return {
    kjøringer: kjøringer.length,
    formatbrudd: kjøringer.filter((k) => k.formatbrudd).length,
    domRiktig: kjøringer.filter((k) => k.domRiktig).length,
    domLikhet: domLikhet(doms),
    presisjon: { ...snittOgSpredning(kjøringer.map((k) => k.presisjon)), samlet: forhold(sum('treff'), sum('antallFunn')) },
    dekning: { ...snittOgSpredning(kjøringer.map((k) => k.dekning)), samlet: forhold(sum('treff'), sum('antallFasit')) },
    dekningMå: { ...snittOgSpredning(kjøringer.map((k) => k.dekningMå)), samlet: forhold(sum('treffMå'), sum('antallMå')) },
    funnPerKjøring: snittOgSpredning(kjøringer.map((k) => k.antallFunn)).snitt,
  };
}
