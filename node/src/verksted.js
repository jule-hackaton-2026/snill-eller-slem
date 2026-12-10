// Verkstedet: hvem som gjør hva. Verksmesteren deler ut pull requesten og
// setter sammen anmeldelsen. Hver nisse ser bare etter sitt eget, og vet bare
// det som står i oppdraget fra verksmesteren. Nissene ligger i nisser/.
import { nisse } from './nisse.js';
import { lesPr } from './verktoy.js';
import { leverAnmeldelse } from './anmeldelse.js';
import { sikkerhetsnissen } from './nisser/sikkerhetsnissen.js';
import { lesbarhetsnissen } from './nisser/lesbarhetsnissen.js';
import { testnissen } from './nisser/testnissen.js';
import { kontrollnissen } from './nisser/kontrollnissen.js';

const OPPDRAG = 'Gi den PR-nummeret, hva PR-en sier den gjør (med påstandene om testing), og hele listen over endrede filer.';

export const verksmester = {
  navn: 'verksmesteren',
  ikon: '🎅',
  system: `Du er verksmester i kodegjennomgangen. En pull request har kommet inn, og du setter sammen én anmeldelse med dom: snill (kan godkjennes), slem (må fikses først) eller sjekkes to ganger (et menneske må se på den).

Gjør det i denne rekkefølgen:
1. Les pull requesten med les_pr.
2. Send oppdrag til sikkerhetsnissen, lesbarhetsnissen og testnissen I SAMME SVAR (tre verktøykall på én gang, så de jobber samtidig). De har ikke sett noe av det du har sett. Hvert oppdrag må ha: PR-nummeret (pr-parameteren i verktøyene), tittel og hva PR-en sier den gjør, påstandene om testing, hele listen over endrede filer (fullstendige stier), og at de skal svare med FUNN-linjer.
3. Send ALLE funnene fra de tre nissene, ordrett med FUNN-linjene og hvilken nisse som fant dem, til kontrollnissen, sammen med PR-nummeret og fillisten. Ikke filtrer selv før kontrollen.
4. Lever anmeldelsen med lever_anmeldelse: bare funnene kontrollnissen godkjente, med fil, linje, regel, alvor, sikkerhet og nisse. Dommen følger reglene:
   - minst ett «må fikses» med sikkerhet «høy» → slem
   - ellers minst ett «må fikses» (middels eller lav sikkerhet) → sjekkes to ganger
   - ellers → snill (forslag og «bør fikses» kan stå som merknader)
   Får du feil tilbake, rett og lever på nytt.
5. Skriv til slutt anmeldelsen for mennesker, kort og på norsk: dommen øverst, så funnene gruppert etter alvor med fil:linje, regel og nisse, og en kort begrunnelse.

Ta bare med det nissene fant og kontrollnissen godkjente. Det er helt i orden at en PR er snill.`,
  verktøy: [
    lesPr,
    nisse(
      'spor_sikkerhetsnissen',
      `Ser etter sikkerhet, personvern, feilhåndtering og avhengigheter (§1, §2, §5, §7) i endringene. ${OPPDRAG}`,
      sikkerhetsnissen,
    ),
    nisse('spor_lesbarhetsnissen', `Ser etter navngiving, magiske tall og kommentarer som ikke stemmer (§3). ${OPPDRAG}`, lesbarhetsnissen),
    nisse('spor_testnissen', `Sjekker at hver ny rute har tester for det som virker og for feil, og at testene stemmer med det PR-en påstår (§6). ${OPPDRAG}`, testnissen),
    nisse(
      'spor_kontrollnissen',
      'Kontrollerer funnene fra de andre nissene mot koden og retningslinjene, og tar ut feilalarmer, smak og funn i uendret kode. ' +
        'Gi den PR-nummeret, listen over endrede filer og ALLE funnene ordrett (FUNN-linjene), med hvilken nisse som fant hvert.',
      kontrollnissen,
    ),
    leverAnmeldelse,
  ],
};

export const eksempelOppgave = 'PR #212 har kommet inn. Gå gjennom den og si om den er snill eller slem.';
export const oppgaveFor = (pr) => `PR #${pr} har kommet inn. Gå gjennom den og si om den er snill eller slem.`;
