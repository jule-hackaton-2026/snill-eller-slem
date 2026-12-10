# Snill eller slem: arbeidsplan

> Laget ut fra README, koden og dataene i repoet. Hele oppgaveteksten med de tre nivåene står på infosiden
> til arrangørene. Sjekk den, og rett nivåinndelingen under hvis den avviker.

## Hva vi skal lage

Et «verksted» av AI-agenter som går gjennom en pull request og gir én samlet anmeldelse med en dom:
**snill** (kan godkjennes), **slem** (må fikses først) eller **sjekkes to ganger** (et menneske må se på den).

- **Verksmesteren** 🎅 leser PR-en, gir hver nisse et oppdrag og setter sammen svarene til én anmeldelse.
- **Nissene** er spesialister. Hver av dem ser bare etter sitt eget, og de vet bare det som står i oppdraget de får.
- Dataene ligger i `data/`. PR #212 er eksempelet, og #213 og #214 skal vise at verkstedet virker på noe annet.
  Kodebasen er i `data/repo/`, og regelverket er i `data/retningslinjer.md`.

## Status nå

| | Ferdig | Mangler |
|---|---|---|
| Nisser | 🎅 verksmesteren, 🔐 sikkerhetsnissen | 🔍 lesbarhetsnissen (mangler system-prompt), 🧪 testnissen, ✅ kontrollnissen |
| Verktøy | `les_pr`, `les_diff`, `les_retningslinjer` | `les_fil`, `finn_bruk` (begge `kjør: null`) |

## Nivåer

| Nivå | Hva som kreves | Spor |
|---|---|---|
| **1** | Minst to nisser med hver sin jobb. Lesbarhetsnissen og `les_fil` virker. | A, B |
| **2** | Testnissen og kontrollnissen. `finn_bruk`. Verkstedet gir fornuftige dommer på alle tre PR-ene. | A, C, D, E |
| **3** | Anmeldelsen postes som PR-kommentarer via GitHub. Vi måler hvor mange av funnene som holder. | E, F |

---

## Felles oppsett (alle, ca. 10 min)

1. `cp .env.example .env` og lim inn API-nøkkelen. `.env` skal aldri committes.
2. **Velg ett språk for teamet.** Vi foreslår Node, fordi eksemplene i README tar utgangspunkt i det.
   Alle fem implementasjonene er like, men alt blir enklere hvis alle jobber i samme.
3. Kjør `npm run sjekk` og `npm start` (eller tilsvarende i språket dere valgte), og se at sikkerhetsnissen svarer på #212.
4. **Unngå merge-konflikter.** Alle nissene ligger nå i `verksted.js`. Gi hver nisse sin egen fil, for eksempel
   `node/src/nisser/testnissen.js`. Da trenger `verksted.js` bare én import og én `nisse(...)`-linje per nisse.
5. Én branch per spor (`spor-a-verktoy`, `spor-b-lesbarhet` og så videre). Lag PR mot `main`, og flett ofte.

---

## Sporene (kan gjøres parallelt)

### Spor A: verktøy (1 person, start her)
`node/src/verktoy.js`. Kort og konkret jobb som de andre har nytte av, så den bør flettes først.

- [ ] **`les_fil`**: les fra `data/repo/` og returner filen med linjenummer på samme form som `les_diff`
      (`  12 | kode`). Avvis `../` og absolutte stier, slik at ingen kan lese utenfor `data/repo/`.
      Finnes ikke filen, skal feilmeldingen liste filene som finnes.
- [ ] **`finn_bruk`**: søk rekursivt i `data/repo/` og returner `{ fil, linje, tekst }` for hver linje som inneholder navnet.
      Ingen treff er et gyldig svar, ikke en feil.
- [ ] Test begge for hånd: `src/app.js`, `app.js`, `../../.env`, en fil som ikke finnes, et navn uten treff.
- [ ] Gi `finn_bruk` til de nissene som trenger den: sikkerhetsnissen (hvor brukes `sjekkEier`?) og testnissen.

Ferdig med A? Hjelp til med E.

### Spor B: lesbarhetsnissen 🔍 (1 person)
`lesbarhetsnissen` i `verksted.js`, eller i sin egen fil.

- [ ] Skriv system-prompten etter samme mønster som sikkerhetsnissen. Den skal bare se på lesbarhet:
      §3 Navngiving og lesbarhet (norske navn uten æøå, navn med verb, navngitte konstanter i stedet for «magiske tall»,
      kommentarer som stemmer med koden).
- [ ] Den skal **ikke** melde ting som er smak. Ifølge §8 Stil er formatering, løkketype og importrekkefølge aldri noe som *må* fikses.
- [ ] Hvert funn skal ha fil, linje, regel (seksjon og dato) og hvor sikker nissen er.
- [ ] Kjør på #212, #213 og #214, og les hele svaret fra nissen i `logg/verksted.js`.

### Spor C: testnissen 🧪 (1 person)
Ny nisse. Se «Lag en nisse» i README.

- [ ] Jobben er §6 Tester: hver ny rute skal ha minst én test for det som skal virke og én for en feil (ugyldig input eller manglende tilgang).
- [ ] Sjekk om testene i diffen faktisk tester det PR-en påstår. Står det «tester lagt til for alt nytt», må nissen se om det stemmer.
- [ ] Verktøy: `les_diff`, `les_fil`, `les_retningslinjer` og gjerne `finn_bruk`.
- [ ] Legg den til i verksmesterens verktøy med en beskrivelse som sier hva verksmesteren må ha med i oppdraget.

### Spor D: kontrollnissen ✅ og verksmesteren 🎅 (1 person)
Kontrollnissen tar ikke selv del i gjennomgangen. Den sjekker funnene til de andre nissene før verksmesteren feller dommen.

- [ ] Kontrollnissen får funnene i oppdraget og sjekker hvert enkelt mot koden (`les_fil`, `les_diff`) og retningslinjene.
      Er funnet riktig? Peker fil og linje på det funnet sier? Gjelder regelen?
- [ ] **Retningslinjene motsier hverandre.** §4 (2024) sier at feil sendes til klienten med `e.message`. §5 (2025) sier det motsatte.
      Den nyeste regelen gjelder, og kontrollnissen må vite det.
- [ ] Ta ut funn som bare er smak (§8), eller som gjelder eldre kode som PR-en ikke rører.
- [ ] Juster verksmesterens prompt: send funnene gjennom kontrollnissen, og legg tydelige kriterier for dommen
      (for eksempel: ett sikkert brudd på §1 eller §2 gir *slem*, uenighet eller lav sikkerhet gir *sjekkes to ganger*).

### Spor E: fasit og evaluering (1 person, starter med en gang)
Denne kan begynne før koden er klar. Uten fasit vet vi ikke om verkstedet virker.

- [ ] Les de tre diffene selv, og skriv en fasit i `fasit/<pr>.md`: de reelle funnene med fil, linje og regel, og hva dommen burde være.
- [ ] Hypoteser å sjekke (ikke bekreftet ennå):
  - **#212**: Sendes fødselsdato til Sledeposten (§2, bare det tredjeparten trenger)? Lages delingstokenet med `crypto.randomBytes` (§1)?
    Hvilken lisens har `csv-skriver`, og hvordan er versjonen låst (§7)? Er 30 dager en navngitt konstant (§3)? Logges navn noe sted (§2)?
  - **#213**: §9 er nyest (2026-11-18). Logger ryddejobben bare antall? Ligger alt i én transaksjon? Kanskje den faktisk er *snill*.
  - **#214**: Sjekkes det at foresatte eier både listen ønsket kommer fra og den det flyttes til (`sjekkEier`, §1)?
- [ ] Lag et enkelt skript som kjører verkstedet på alle tre PR-ene og lagrer anmeldelsene, slik at vi kan sammenligne med fasiten etter hver endring.
- [ ] Varselsignal: finner verkstedet like mye galt i alle tre, leser det ikke koden.

### Spor F: nivå 3 (1 person, når nivå 2 nærmer seg)
- [ ] **Måling:** skriv om sammenligningen fra spor E til tall: hvor mange funn er riktige (presisjon), og hvor mange av fasitfunnene ble funnet (dekning). Kjør hver PR flere ganger, fordi svarene varierer.
- [ ] **GitHub-kommentarer:** post anmeldelsen som review-kommentarer på riktig fil og linje (`gh api` eller Octokit).
      Test mot en egen test-PR i vårt eget repo, ikke mot noe ekte.
- [ ] Ekstra: en visning av `logg/verksted.js` (hvem tenker, hvem gir hvem oppdrag) til presentasjonen.

---

## Fordeling på agenter (Sonnet 5.5)

Vi valgte Node. Hver nisse har fått sin egen fil i `node/src/nisser/`, og `verksted.js` kobler dem sammen.
Hver agent har egne filer, så de kan jobbe samtidig uten konflikter.

| Agent | Spor | Filer |
|---|---|---|
| 1 Verktøy | A | `node/src/verktoy.js` (`les_fil`, `finn_bruk`), `node/test/verktoy.test.js` |
| 2 Fasit | E | `fasit/212.md`, `fasit/213.md`, `fasit/214.md`, `fasit/fasit.json` |
| 3 Lesbarhet | B | `node/src/nisser/lesbarhetsnissen.js` |
| 4 Test | C | `node/src/nisser/testnissen.js` |
| 5 Kontroll og verksmester | D | `node/src/nisser/kontrollnissen.js`, `node/src/nisser/verksmesteren.js` |
| 6 Evaluering | E/F | `node/src/evaluer.js`, `node/src/evaluering/`, `node/test/evaluer.test.js` |
| 7 GitHub | F | `node/src/github.js`, `node/test/github.test.js` |

**Kontrakt mellom sporene.** Verksmesterens svar slutter med en ```json-blokk:
`{"pr", "dom", "begrunnelse", "funn": [{"fil", "linje", "alvor", "regel", "nisse", "tekst"}]}`.
Evalueringen og GitHub-posteren leser denne blokken.

**Kommandoer** (fra `node/`): `npm test` kjører testene offline. `npm start -- "PR #213 ..."` kjører verkstedet. `npm run evaluer` måler mot fasiten.
`npm run github -- --svar <fil> --repo eier/navn --pr <nr>` viser hva som ville blitt postet, og poster bare med `--post`.

## Rekkefølge og avhengigheter

```
Felles oppsett ─┬─ A verktøy ───────┐
                ├─ B lesbarhet ─────┤
                ├─ C testnissen ────┼─► D kontrollnissen og verksmester ─► kjør alle tre PR-er ─► F nivå 3
                └─ E fasit ─────────┘
```

- B, C og E kan starte samtidig med A. Nissene virker uten `les_fil`, bare dårligere.
- D trenger funn fra minst to nisser for å ha noe å kontrollere, men kan begynne på prompten tidlig.
- **Synkroniser hver time:** kjør hele verkstedet på #212, #213 og #214, og sammenlign med fasiten.

## Er dere færre enn seks?
- **3 personer:** A+B, C+D, E+F
- **4 personer:** A+B, C, D, E+F
- **5 personer:** A+B, C, D, E, F

## Tips fra README
- Gi nissene ulike jobber, ikke bare ulike navn.
- Et funn uten fil og linje er synsing. Be om begge i oppdraget.
- Nissen ser bare oppdraget. Skal den se på tre filer, må alle tre stå i oppdraget.
- Les hele svaret fra hver nisse i loggen før dere skylder på verksmesteren. Ofte var oppdraget for tynt.
- `MAX_ITERASJONER` (standard 10) stopper hver agent. Øk den hvis nisser stopper midt i arbeidet.
