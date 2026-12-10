# Løsningen vår

## Verkstedet (node/)

```
🎅 verksmesteren ── les_pr
   ├─ 🔐 sikkerhetsnissen  §1 §2 §5 §7   ┐
   ├─ 🔍 lesbarhetsnissen  §3            ├ jobber samtidig
   ├─ 🧪 testnissen        §6            ┘
   ├─ ✅ kontrollnissen    sjekker hvert funn mot koden og retningslinjene, tar ut feilalarmer
   └─ lever_anmeldelse     dom + funn som data; dommen følger faste regler og avvises hvis den ikke stemmer
```

- Nissene ligger i `node/src/nisser/`, én fil hver, med felles arbeidsmåte og funnformat i `felles.js`.
- Alle funn har fil, linje (etter endringen), regel med dato, alvor (må/bør fikses, forslag) og sikkerhet.
- Dommen regnes ut fra funnene (`anmeldelse.js`): ett sikkert «må fikses» → slem, usikre «må fikses» → sjekkes to ganger, ellers snill.
- `les_fil` med `pr` viser filen etter endringen med de samme linjenumrene som `les_diff`, også nye filer. Det gjør kontrollen presis.
- Verktøyene leser filene uten CRLF, så `les_diff` virker også på Windows.

## Kjør

```bash
cd node && npm install
npm start -- "PR #214 har kommet inn. Er den snill eller slem?"
npm run alle                     # alle tre PR-ene, lagrer og måler mot fasit/
npm run alle -- --ganger 3       # flere kjøringer, fordi svarene varierer
npm run mal -- ../resultater/<mappe>
```

## Måling (nivå 3)

`fasit/<pr>.json` har påkrevde funn, valgfrie funn og feller (kode som ser feil ut, men er i orden).
`npm run alle` skriver `resultater/<tid>/rapport.md` med riktig dom, presisjon og dekning per PR.

## GitHub-kommentarer (nivå 3)

Lag en test-PR i vårt eget repo (aldri mot noe ekte):

```bash
git switch --orphan demo/base && git rm -rf --quiet . && cp -r data/repo/. . && git add . && git commit -m "Ønskelisten før #212"
git push -u origin demo/base
git switch -c demo/pr-212 && git apply data/pr/212/endring.diff   # kjør fra en kopi av data/ hvis den er borte
git add . && git commit -m "PR #212" && git push -u origin demo/pr-212
# Lag PR demo/pr-212 → demo/base på GitHub, og noter nummeret
```

```bash
npm run github -- --fra ../resultater/<mappe>/212-1.json --repo <eier>/<repo> --pr <nr> --torr   # se først
npm run github -- --fra ../resultater/<mappe>/212-1.json --repo <eier>/<repo> --pr <nr>
```
