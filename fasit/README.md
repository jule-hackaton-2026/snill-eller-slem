# Fasit

Det vi mener er riktig svar for hver PR, laget ved å lese diffene selv. Brukes av `npm run mal` i `node/`.

- `pakrevd`: reelle funn verkstedet skal finne. Teller for dekning.
- `valgfri`: funn som er rimelige, men ikke krav. Teller verken for eller mot.
- `feller`: kode som ser mistenkelig ut, men er i orden. Et funn her er en feilalarm.
- `linjer` er linjene i filen etter endringen (som i `les_diff`). `hvorSomHelst` betyr at funnet godkjennes på regelen alene.

| PR | Dom | Hovedfunn |
|---|---|---|
| #212 | slem | hemmelig nøkkel i koden, SQL-injeksjon i søk, deling uten sjekkEier, e.message til klienten, manglende tester |
| #213 | snill | følger §9; ingen brudd. Mulige merknader om sikkerhetskopier |
| #214 | slem | ønsket kan flyttes til en liste brukeren ikke eier |
