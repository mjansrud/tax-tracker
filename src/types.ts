// Datamodellen for public/data/graph.json. Delt mellom pipeline og nettapp.

export type NodeType =
  | 'statskasse' | 'inntektsgruppe' | 'inntekt' | 'omrade' | 'kapittel'
  | 'programkategori' | 'post' | 'mottaker' | 'prosjekt' | 'gruppe';

export interface Kilde { tittel: string; url: string; type?: string; hentet?: string;
  /** Lenke direkte til rådatafilen (Excel/CSV/PDF), når den finnes */ data?: string;
  /** Side, tabell eller kolonner i kilden */ tabell?: string; side?: string;
  /** Hvordan tallet er regnet ut fra kilden */ beregning?: string }

export interface GNode {
  id: string;
  type: NodeType;
  navn: string;
  orgnr?: string;
  kort?: string;
  /** Beløp i kroner for budsjettåret. Avledes av flyten om det mangler. */
  belop?: number;
  forklaring?: string;
  kilde?: string;
  kap?: number;
  post?: number;
  /** drift, investering, statlige-fond, kommuner, private eller utlan (fra postnummeret) */
  postgruppe?: string;
  beregnet?: boolean;
  /** Kommune/fylkeskommune: faktiske tall fra siste KOSTRA-år (kroner) */
  /** Driftsutgifter (post 01–29) per år og utgiftstype, fra DFØ rådata (kroner) */
  arter?: Record<string, Record<string, number>>;
  /** Helseforetak: regnskap per år (SSB 14022-koder, kroner) og kostnader per tjenesteområde */
  helse?: { orgnr: string; aar: Record<string, Record<string, number>>; tjenester: Record<string, number> };
  kommune?: { kode: string; ramme: number; skatt: number | null; innbyggere: number | null };
  /** Sant for utlån og sparing i oljefondet, som ikke er forbruk. */
  ikkeForbruk?: boolean;
  side?: 'inn' | 'ut' | 'midt';
  orgType?: string;
  merknad?: string;
  /** Saldert budsjett tidligere år, kroner */
  historikk?: Record<string, number>;
  /** Statsregnskapet per år: samlet bevilgning, regnskap og overført fra året før (kroner). mnd < 12 betyr hittil i år. */
  regnskap?: Record<string, { mnd: number; bevilget: number; regnskap: number; overfort: number }>;
  tidligereNavn?: Record<string, string>;
  /** Forklaring når penger er flyttet mellom kapitler (data/seed/historikk/flyttet.csv) */
  flytting?: string;
}

/** Penger som flyter i budsjettåret. Summerbar. */
export interface Flyt { fra: string; til: string; belop: number; kilde: string }

/** Kobling som ikke er en årlig pengestrøm (f.eks. et flerårig prosjekt). Ikke summerbar. */
export interface Relasjon { fra: string; til: string; tekst: string; kilde?: string }

export type SignalType =
  | 'revisjon' | 'overskridelse' | 'konsulenter' | 'forsinkelse' | 'konkurranse' | 'kontrakt' | 'annet';

export interface Signal {
  id: string;
  noder: string[];
  type: SignalType;
  styrke: 'hoy' | 'middels' | 'lav' | 'ukjent';
  tittel: string;
  sammendrag: string;
  tall?: { etikett: string; verdi: string }[];
  mulige_forklaringer?: string;
  kilder: Kilde[];
  sikkerhet?: string;
}

export interface Graph {
  meta: { aar: number; generert: string; budsjett: string; total: number; forbruk: number; versjon: string; detaljer?: string; /** Git-commit dataene ble bygget fra */ commit?: string };
  kilder: Record<string, Kilde>;
  noder: Record<string, GNode>;
  flyt: Flyt[];
  relasjoner: Relasjon[];
  signaler: Signal[];
  prosjekter: Record<string, any>;
  lederlonn: Leder[];
  /** node-id → indekser i lederlonn */
  ledere: Record<string, number[]>;
  kostra: Kostra | null;
  direktorer: Direktorer[];
  virksomheter: Virksomhet[];
  stotte: Stotte | null;
  ytelser?: Ytelser | null;
  ytelseDimensjoner?: YtelseDimensjoner | null;
  veikostnad?: { etat: string; navn: string; url: string; km: number; mill: number; tekst: string; type: string; prisnivaa: string | null; finansiering: string | null; hentet: string }[] | null;
  kjopere?: Kjoper[];
  landbruk?: Landbruk | null;
  fylker?: { aar: number; kilde: string; omrader: { kode: string; navn: string }[]; fylker: Record<string, { navn: string; belop: Record<string, number | null>; perInnbygger: Record<string, number | null> }> } | null;
  uh?: { aar: number; kilde: string; institusjoner: { orgnr: string; navn: string; bevilgning: number }[] } | null;
  leverandorer?: Leverandorer | null;
  leverandorerKommunal?: Leverandorer | null;
  tilskudd?: { aar: number; kilde: string; poster: { post: string; node: string; ordninger: string[]; sum: number; antallMottakere: number }[]; ordninger: { dt: string; tittel: string; forvalter: string; poster: string[]; tildelt: number; url: string }[] } | null;
  kontroll?: { antall: number; bygget: string };
  dekning?: Record<string, number>;
  ufulgt?: { id: string; belop: number }[];
}

export interface Leder { org: string; orgnr?: string; sektor?: string; rolle: string; navn: string; aar: number; helaar?: boolean;
  total: number | null; totalType?: string; fast: number | null; ansatte: number | null; driftsinntekter?: number | null; niva?: string | null; kilde: string; kontroll?: string }

export interface Kostra {
  aar: number; forrige: number; oppdatert: string; kilde: { tittel: string; url: string };
  omrader: { id: string; navn: string; netto1000: number | null; nettoForrige1000: number | null; perInnbygger: number | null }[];
  median: (number | null)[];
  /** Netto driftsutgifter per innbygger, alle tjenesteområdene til sammen, de siste årene (data/seed/kostra-historikk.json) */
  historikk?: { aar: number[]; landet: number[]; kommuner: Record<string, (number | null)[]>; grenseendring: Record<string, string>; kilde: { tittel: string; url: string };
    /** Frie inntekter (skatt og rammetilskudd) per innbygger, samme år */
    frie?: { landet: number[]; kommuner: Record<string, (number | null)[]>; kilde: { tittel: string; url: string } } };
  kommuner: Record<string, { navn: string; v: (number | null)[]; innbyggere?: number | null }>;
  /** Økonomisk sosialhjelp (SSB 14019): stønadstilfeller (husstander), barn i familiene og samlet stønadssum i 1000 kr */
  sosialhjelp?: { aar: number; kilde: { tittel: string; url: string }; landet: Sosialhjelp; kommuner: Record<string, Sosialhjelp> };
}
export interface Sosialhjelp { tilfeller: number | null; barn: number | null; sum1000: number | null }

export interface Direktorer { virksomhet: string; omrade?: string; tidspunkt?: string; antall: number; lonn: number | null; snitt: number | null;
  ansatte: number | null; andel: number | null; merknad: string | null; kilde: string; node: string | null }

export interface Virksomhet { orgnr: string; navn: string; node: string | null;
  aar: Record<string, { drift: number; lonn: number; konsulenter: number; ikt: number; vikarer: number }> }

export interface StotteGiver { orgnr: string; navn: string; sum: number; antall: number; antallMottakere: number; instrument: Record<string, number>;
  mottakere: { orgnr: string; navn: string; sum: number; antall: number; formaal: string | null; person?: boolean; fylke?: string }[]; resten: { antall: number; sum: number };
  node: string | null; merknad: string | null; skatt: boolean; kilde?: string; aar?: number }
export interface Stotte { aar: number; kilde: string; tildelinger: number; givere: StotteGiver[] }
export interface Ytelse { kode: string; navn: string; node: string | null; personer: number; sum: number; forrige: { personer: number; sum: number } | null; merknad: string | null }
export interface YtelseDim { id: string; navn: string; aar: string; kilde: { tittel: string; url: string; data?: string }; uttrekk: string;
  rader: { navn: string; antall: number; prosent?: number | null; snitt?: number | null }[]; snittKilde?: { tittel: string; url: string; data?: string }; snittAar?: string; snittLand?: number; rekkefolge: 'fast' | 'antall'; maal: string | null; total?: { antall: number; prosent?: number | null } | null; merknad?: string;
  kryss?: { dims: string[]; rader: { fylke: string; alder: string; kjonn: string; antall: number; prosent: number | null }[] }; kildeBef?: { tittel: string; url: string; data?: string } }
export interface YtelseDimensjoner { hentet: string; ytelser: { node: string; navn: string; hvem: string; dimensjoner: YtelseDim[]; fordel?: boolean; fordelGrunn?: string }[] }
export interface Ytelser { aar: number; kilde: string; befolkning: number | null; rader: Ytelse[] }
export interface Kjoper { id: string; navn: string; node: string | null; nivaa?: string; kilde: string; fra: string; sum: number; kunngjoringer: number; leverandorer: number; merknad: string | null;
  signaler: { type: string; tekst: string }[];
  topp: { orgnr: string; navn: string; land: string | null; sum: number; antall: number; delt: number; ettTilbud: number; utenKonk: number }[] }
export interface Leverandorer { kilde: string; antall: number; sum: number; andelTopp10: number; innkjopere: number; fra: string | null;
  topp: { orgnr: string; navn: string; land: string | null; sum: number; delt: number; antall: number; ettTilbud: number; utenKonk: number; status: string | null;
    kjopere: { id: string; navn: string; sum: number; antall: number; node: string | null }[] }[] }
export interface Foretak { orgnr: string; navn: string; kommune: string; sum: number }
export interface Landbruk { aar: number; kilde: string; total: number; antall: number; median: number; p90: number; topp10andel: number; ordninger: Record<string, number>;
  fylker: Record<string, { navn: string; sum: number; antall: number; topp: Foretak[] }>; topp: Foretak[]; kommuner: Record<string, { sum: number; antall: number }> }
