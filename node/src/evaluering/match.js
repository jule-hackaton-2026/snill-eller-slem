// Deterministisk matching av verkstedets funn mot fasiten.

const TOLERANSE = 3;

const rens = (sti) => String(sti ?? '').trim().replaceAll('\\', '/').replace(/^\.?\//, '');

// Sammenligner slutten av stien, så «src/api/x.js» og «api/x.js» er samme fil.
export function sammeFil(a, b) {
  const x = rens(a);
  const y = rens(b);
  if (!x || !y) return false;
  return x === y || `/${x}`.endsWith(`/${y}`) || `/${y}`.endsWith(`/${x}`);
}

// Avstanden til fasitens linjeområde, eller null hvis funnet ligger utenfor.
// Mangler fasitfunnet linje, holder det at fila stemmer.
export function linjeAvstand(funn, fasitFunn) {
  const fra = Number(fasitFunn.linje);
  if (!Number.isFinite(fra)) return 0;
  const linje = Number(funn.linje);
  if (!Number.isFinite(linje)) return null;
  const til = Number.isFinite(Number(fasitFunn.til)) ? Number(fasitFunn.til) : fra;
  if (linje < fra - TOLERANSE || linje > til + TOLERANSE) return null;
  return linje < fra ? fra - linje : linje > til ? linje - til : 0;
}

export function treffer(funn, fasitFunn) {
  return sammeFil(funn.fil, fasitFunn.fil) && linjeAvstand(funn, fasitFunn) !== null;
}

// Alle mulige par sorteres på avstand (så rekkefølge og indeks), og tas ett og ett
// så lenge begge er ledige. Da blir resultatet det samme hver gang, og et funn tett
// på et fasitfunn mister det ikke til et funn som bare så vidt er innenfor.
export function matchFunn(funn, fasitFunn) {
  const par = [];
  funn.forEach((f, i) => {
    fasitFunn.forEach((fa, j) => {
      if (!sammeFil(f.fil, fa.fil)) return;
      const avstand = linjeAvstand(f, fa);
      if (avstand !== null) par.push({ i, j, avstand });
    });
  });
  par.sort((a, b) => a.avstand - b.avstand || a.i - b.i || a.j - b.j);

  const brukteFunn = new Set();
  const brukteFasit = new Set();
  const treff = [];
  for (const { i, j } of par) {
    if (brukteFunn.has(i) || brukteFasit.has(j)) continue;
    brukteFunn.add(i);
    brukteFasit.add(j);
    treff.push({ funn: funn[i], fasit: fasitFunn[j], metode: 'linje' });
  }
  treff.sort((a, b) => fasitFunn.indexOf(a.fasit) - fasitFunn.indexOf(b.fasit));
  return {
    treff,
    ubrukteFunn: funn.filter((_, i) => !brukteFunn.has(i)),
    ubrukteFasit: fasitFunn.filter((_, j) => !brukteFasit.has(j)),
  };
}
