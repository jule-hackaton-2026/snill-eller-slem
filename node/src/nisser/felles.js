// Det alle nissene som leter etter feil, har felles: arbeidsmåte og formen på funnene.
// Samme form overalt gjør at kontrollnissen, verksmesteren og målingen kan lese dem.

export const ARBEIDSMATE = `Arbeidsmåte:
- Les PR-beskrivelsen i oppdraget, diffen (les_diff med pr) og retningslinjene (les_retningslinjer).
- Linjenummeret er tallet foran | i diffen: linjen i filen ETTER endringen. Trenger du mer sammenheng, bruk les_fil med pr, som har de samme linjenumrene.
- Retningslinjene gjelder bare kode som legges til eller endres i PR-en. Uendret kode rundt endringene er ikke et funn.
- Sier to seksjoner ulikt, gjelder den med nyest dato. §5 Feilhåndtering (2025-10-20) gjelder foran §4 Ruter og API (2024-02-05): å sende e.message til klienten er et brudd.
- §8 Stil (formatering, løkketype, pil eller function, rekkefølgen på importene) er aldri et funn som må fikses.
- Påstander i PR-beskrivelsen er ikke bevis. Sjekk dem mot koden.
- Hellere få og sikre funn enn mange tvilsomme. Meld bare det du kan peke på i koden.`;

export const FUNNFORMAT = `Svar slik, på norsk:
1. To–fire setninger om hva du sjekket.
2. Funnene, ett per linje, på denne formen (ingen funn: skriv «Ingen funn.»):

FUNN | <fil> | <linje> | §<nr> <seksjon> (<dato>) | <må fikses / bør fikses / forslag> | <høy / middels / lav> | <hva koden gjør og hvorfor det bryter regelen, én–to setninger>

- fil er hele stien (src/ruter/deling.js), linje er ett tall (den viktigste linjen).
- «må fikses» bare for sikre brudd på en regel. «forslag» for det som er smak eller pynt.
- Siste felt er hvor sikker du er på at funnet er riktig.`;
