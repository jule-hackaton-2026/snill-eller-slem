// Henter JSON-blokken ut av verksmesterens sluttsvar. Kontrakten sier at svaret
// ender med en ```json-blokk, så vi ser bare på den siste.

export function hentJson(tekst) {
  const blokker = [...String(tekst ?? '').matchAll(/```json[^\S\r\n]*\r?\n([\s\S]*?)```/gi)];
  if (blokker.length === 0) return { data: null, feil: 'Ingen ```json-blokk i svaret' };

  let data;
  try {
    data = JSON.parse(blokker.at(-1)[1]);
  } catch (e) {
    return { data: null, feil: `Ugyldig JSON: ${e.message}` };
  }
  return sjekkForm(data);
}

// Bare formen sjekkes her. Er et enkeltfunn halvferdig, får det heller ikke treff.
function sjekkForm(data) {
  if (data === null || typeof data !== 'object' || Array.isArray(data)) {
    return { data: null, feil: 'JSON-en er ikke et objekt' };
  }
  if (typeof data.dom !== 'string') return { data: null, feil: 'Mangler «dom»' };
  if (!Array.isArray(data.funn)) return { data: null, feil: 'Mangler «funn» som liste' };
  const funn = data.funn.filter((f) => f !== null && typeof f === 'object' && !Array.isArray(f));
  return { data: { ...data, funn }, feil: null };
}

// «Snill», « slem » og «Sjekkes to ganger» skal telle likt som fasitens verdier.
export const normaliserDom = (dom) =>
  String(dom ?? '').trim().toLowerCase().replace(/[.!"«»]/g, '').replace(/\s+/g, ' ');
