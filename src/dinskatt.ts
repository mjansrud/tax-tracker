// «Hva betyr dette for deg?»: omtrentlig skatt på lønn for 2026, delt på staten og kommunen/fylket.
// Forenklet: bare lønn, 17–69 år, bosatt utenfor tiltakssonen, ingen andre fradrag og ingen formue.
// Satsene står på Skatteetatens sider (skatteetaten.no/satser) og i Stortingets skattevedtak for 2026.
import { esc } from './format.ts';

export const SATSER = {
  aar: 2026,
  minstefradrag: { sats: 0.46, maks: 95_700 },
  personfradrag: 114_540,
  alminnelig: { stat: 0.0825, kommune: 0.1135, fylke: 0.024 },
  trygdeavgift: { sats: 0.076, nedre: 99_650, opptrapping: 0.25 },
  trinn: [[226_100, 0.017], [318_300, 0.04], [725_050, 0.137], [980_100, 0.168], [1_467_200, 0.178]] as [number, number][],
};
export const KILDER = [
  { tittel: 'Skatteetaten: satser for 2026 (minstefradrag, personfradrag, trygdeavgift, trinnskatt, skatt på alminnelig inntekt)', url: 'https://www.skatteetaten.no/satser/' },
  { tittel: 'Stortinget: Innst. 3 S (2025–2026), Stortingets skattevedtak for 2026, § 3-2 fellesskatt og § 3-8 skattøre', url: 'https://stortinget.no/no/Saker-og-publikasjoner/Publikasjoner/Innstillinger/Stortinget/2025-2026/inns-202526-003s/?all=true' },
];

export interface Skatt { lonn: number; minstefradrag: number; alminnelig: number; fellesskatt: number; kommune: number; fylke: number; trygdeavgift: number; trinnskatt: number; staten: number; total: number }

export function beregnSkatt(lonn: number): Skatt {
  const S = SATSER;
  const minstefradrag = Math.min(lonn * S.minstefradrag.sats, S.minstefradrag.maks);
  const alminnelig = Math.max(0, lonn - minstefradrag - S.personfradrag);
  const fellesskatt = alminnelig * S.alminnelig.stat, kommune = alminnelig * S.alminnelig.kommune, fylke = alminnelig * S.alminnelig.fylke;
  const trygdeavgift = lonn <= S.trygdeavgift.nedre ? 0 : Math.min(lonn * S.trygdeavgift.sats, (lonn - S.trygdeavgift.nedre) * S.trygdeavgift.opptrapping);
  let trinnskatt = 0;
  S.trinn.forEach(([fra, sats], i) => { const til = S.trinn[i + 1]?.[0] ?? Infinity; if (lonn > fra) trinnskatt += (Math.min(lonn, til) - fra) * sats; });
  const staten = fellesskatt + trygdeavgift + trinnskatt;
  return { lonn, minstefradrag, alminnelig, fellesskatt, kommune, fylke, trygdeavgift, trinnskatt, staten, total: staten + kommune + fylke };
}

const kr = (x: number) => Math.round(x).toLocaleString('nb-NO') + ' kr';
const p = (x: number) => (x * 100).toLocaleString('nb-NO', { maximumFractionDigits: 2 }) + ' %';

/** Kort svar og utregning, til boksen på forsiden. */
export function dinSkattHtml(s: Skatt): string {
  const S = SATSER;
  const trinn = S.trinn.filter(([fra]) => s.lonn > fra).map(([fra, sats], i) => { const til = Math.min(s.lonn, S.trinn[i + 1]?.[0] ?? Infinity); return `${kr(til - fra)} × ${p(sats)}`; }).join(' + ');
  return `<p class="dsres">Du betaler om lag <b>${kr(s.total)}</b> i skatt på lønna. <b>${kr(s.staten)}</b> går til staten, og det er den delen du ser fordelt i fet skrift i <button class="lnk" data-tilflyt>pengestrømmen ↑</button>. ${kr(s.kommune + s.fylke)} går rett til kommunen og fylket ditt. <a href="tabeller#kommune">Se hva kommunen din bruker sin del på ›</a></p>
    <details class="dsreg"><summary>Slik er det regnet</summary><ul>
      <li>Minstefradrag: ${p(S.minstefradrag.sats)} av lønna, høyst ${kr(S.minstefradrag.maks)} = ${kr(s.minstefradrag)}</li>
      <li>Alminnelig inntekt: ${kr(s.lonn)} − ${kr(s.minstefradrag)} − personfradrag ${kr(S.personfradrag)} = ${kr(s.alminnelig)}</li>
      <li>22 % skatt på alminnelig inntekt: ${p(S.alminnelig.stat)} til staten (fellesskatt) = ${kr(s.fellesskatt)}, ${p(S.alminnelig.kommune)} til kommunen = ${kr(s.kommune)}, ${p(S.alminnelig.fylke)} til fylket = ${kr(s.fylke)}</li>
      <li>Trygdeavgift: ${p(S.trygdeavgift.sats)} av lønna${s.lonn <= S.trygdeavgift.nedre ? `, men ingenting under ${kr(S.trygdeavgift.nedre)}` : ''} = ${kr(s.trygdeavgift)}</li>
      <li>Trinnskatt: ${trinn || `ingenting under ${kr(S.trinn[0][0])}`} = ${kr(s.trinnskatt)}</li>
      <li>Til staten: ${kr(s.fellesskatt)} + ${kr(s.trygdeavgift)} + ${kr(s.trinnskatt)} = ${kr(s.staten)}</li></ul>
      <p class="sub">Forenklet: bare lønn, alder 17–69 år, bosatt utenfor Finnmark og Nord-Troms, ingen andre fradrag (som renter) og ingen formue. Kommunene og fylkene kan ha lavere skattøre enn maksimum, men nesten alle bruker maksimum. Moms og avgifter du betaler når du handler, er ikke med. Kilder: ${KILDER.map((k) => `<a href="${esc(k.url)}" rel="noopener">${esc(k.tittel)}</a>`).join('; ')}.</p></details>`;
}
