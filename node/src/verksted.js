// Verkstedet: hvem som gjør hva. Verksmesteren deler ut pull requesten og
// setter sammen anmeldelsen. Hver nisse ser bare etter sitt eget, og vet bare
// det som står i oppdraget fra verksmesteren. Nissene ligger i nisser/.
import { nisse } from './nisse.js';
import { lesPr } from './verktoy.js';
import { sikkerhetsnissen } from './nisser/sikkerhetsnissen.js';
import { lesbarhetsnissen } from './nisser/lesbarhetsnissen.js';
import { testnissen } from './nisser/testnissen.js';
import { kontrollnissen } from './nisser/kontrollnissen.js';
import { verksmesterSystem } from './nisser/verksmesteren.js';

export const verksmester = {
  navn: 'verksmesteren',
  ikon: '🎅',
  system: verksmesterSystem,
  verktøy: [
    lesPr,
    nisse(
      'spor_sikkerhetsnissen',
      'Ser etter sikkerhet og personvern i endringene. Gi den hva PR-en gjør og hvilke filer den skal se på.',
      sikkerhetsnissen,
    ),
    nisse(
      'spor_lesbarhetsnissen',
      'Ser etter det som gjør koden vanskelig å lese og endre. Gi den hva PR-en gjør og hvilke filer den skal se på.',
      lesbarhetsnissen,
    ),
    nisse(
      'spor_testnissen',
      'Ser om endringene er testet slik retningslinjene krever, og om testene faktisk tester det PR-en sier. Gi den PR-nummeret, hva PR-en gjør, hvilke filer som er endret og hvilke testfiler som er med.',
      testnissen,
    ),
    nisse(
      'spor_kontrollnissen',
      'Etterprøver funnene fra de andre nissene mot koden og retningslinjene, og sier hvilke som holder. Gi den PR-nummeret og alle funnene ordrett, med fil, linje, regel og hvilken nisse som fant dem.',
      kontrollnissen,
    ),
  ],
};

export const eksempelOppgave = 'PR #212 har kommet inn. Gå gjennom den og si om den er snill eller slem.';
