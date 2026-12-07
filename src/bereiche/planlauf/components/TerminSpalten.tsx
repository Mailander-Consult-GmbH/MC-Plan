/**
 * Wählbare Spalten der Planlaufliste zum Terminrisiko: „Freigabe
 * voraussichtlich“, „Ende voraussichtlich“ und „Verzug ggü. Basis“.
 *
 * Die Werte kommen allein aus dem Terminnachweis des Laufs
 * (domain/nachweis.ts: `laufTermineImProjekt`, zwischengespeichert je Lauf;
 * den Freigabeschritt bestimmt `freigabeVon`), die Tage zählt und beschriftet
 * domain/zaehlweise.ts. Welche Spalten zu sehen sind, gehört zum Gerät – wie
 * die eingeklappte Seitenleiste – und liegt unter einem eigenen Schlüssel im
 * Browser, nicht im Bestand und nicht in einer Sicherung.
 */
import { useRef, useState } from 'react';
import { formatDate } from '../../../shared/dates';
import { Icon } from '../../../shared/icons';
import { AufklappMenue } from '../../../shared/menue';
import type { LaufTermine } from '../domain/nachweis';
import { basisVerzugText } from '../domain/zaehlweise';
import type { ISODate } from '../domain/types';

export type TerminSpalte = 'freigabe' | 'ende' | 'verzug';

/**
 * Die Spalten: `kopf` ist die Überschrift in der Tabelle – mit weichem
 * Trennstrich, damit „voraussichtlich“ die Spalte nicht unnötig verbreitert.
 */
export const TERMIN_SPALTEN: { id: TerminSpalte; label: string; kopf: string; titel: string }[] = [
  {
    id: 'freigabe',
    label: 'Freigabe voraussichtlich',
    kopf: 'Freigabe voraus\u00ADsichtlich',
    titel: 'Abschluss des Schritts mit Freigabe-Nr. – erteilt oder laut Prognose',
  },
  {
    id: 'ende',
    label: 'Ende voraussichtlich',
    kopf: 'Ende voraus\u00ADsichtlich',
    titel: 'Ende des Planlaufs laut Prognose, einschließlich Genehmigung und Versand',
  },
  {
    id: 'verzug',
    label: 'Verzug ggü. Basis',
    kopf: 'Verzug ggü. Basis',
    titel: 'Voraussichtliches Ende gegenüber dem geplanten Ende des Basisplans',
  },
];

const SCHLUESSEL = 'kaplan-planlaufliste-spalten.v1';

function gespeichert(): TerminSpalte[] {
  try {
    const roh = JSON.parse(localStorage.getItem(SCHLUESSEL) ?? '[]');
    return Array.isArray(roh) ? TERMIN_SPALTEN.map((s) => s.id).filter((id) => roh.includes(id)) : [];
  } catch {
    return [];
  }
}

/** Gewählte Spalten (in fester Reihenfolge) – Zustand des Geräts. */
export function useTerminSpalten(): [TerminSpalte[], (spalte: TerminSpalte, an: boolean) => void] {
  const [spalten, setSpalten] = useState<TerminSpalte[]>(gespeichert);
  const setzen = (spalte: TerminSpalte, an: boolean) =>
    setSpalten((alt) => {
      const neu = TERMIN_SPALTEN.map((s) => s.id).filter((id) => (id === spalte ? an : alt.includes(id)));
      try {
        localStorage.setItem(SCHLUESSEL, JSON.stringify(neu));
      } catch {
        // Ohne Speicher gilt die Wahl bis zum Neuladen
      }
      return neu;
    });
  return [spalten, setzen];
}

/** Knopf „Spalten“ mit Auswahl der Terminspalten. */
export function SpaltenWahl({
  spalten,
  setzen,
}: {
  spalten: TerminSpalte[];
  setzen: (spalte: TerminSpalte, an: boolean) => void;
}) {
  const [offen, setOffen] = useState(false);
  const knopf = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button
        ref={knopf}
        type="button"
        className="btn btn-sm btn-outline"
        aria-haspopup="menu"
        aria-expanded={offen}
        title="Spalten zum Terminrisiko ein- oder ausblenden"
        onClick={() => setOffen((o) => !o)}
      >
        <Icon name="vorschau" size={13} /> Spalten{spalten.length > 0 ? ` (${spalten.length})` : ''}
      </button>
      {offen ? (
        <AufklappMenue
          anker={knopf}
          titel="Spalten zum Terminrisiko"
          eintraege={TERMIN_SPALTEN.map((s) => {
            const an = spalten.includes(s.id);
            return {
              key: s.id,
              aktiv: an,
              inhalt: (
                <span className="flex items-center gap-2">
                  <span className={`inline-flex w-[14px] ${an ? 'text-marke-text' : 'opacity-0'}`}>
                    <Icon name="check" size={14} />
                  </span>
                  {s.label}
                </span>
              ),
              onWaehle: () => {
                setzen(s.id, !an);
                setOffen(false);
              },
            };
          })}
          onSchliessen={(fokusZurueck) => {
            setOffen(false);
            if (fokusZurueck) knopf.current?.focus();
          }}
        />
      ) : null}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Werte, Sortierung, Filter                                           */
/* ------------------------------------------------------------------ */

const MONATE = [
  'Januar',
  'Februar',
  'März',
  'April',
  'Mai',
  'Juni',
  'Juli',
  'August',
  'September',
  'Oktober',
  'November',
  'Dezember',
];

/** „Dezember 2026“ zu „2026-12“. */
export function monatLabel(monat: string): string {
  const [jahr, m] = monat.split('-');
  return `${MONATE[Number(m) - 1] ?? m} ${jahr}`;
}

/** Datum einer Terminspalte (Freigabe bzw. Ende) – null ohne Wert. */
export function terminDatum(t: LaufTermine | null, spalte: 'freigabe' | 'ende'): ISODate | null {
  if (!t) return null;
  return spalte === 'freigabe' ? (t.freigabe?.datum ?? null) : t.ende;
}

/** Filterwert „ohne Angabe“ der Terminspalten. */
export const OHNE_ANGABE = 'ohne';

/** Filter der Spalte „Verzug ggü. Basis“. */
export const VERZUG_FILTER = [
  { value: 'verzug', label: 'Mit Verzug' },
  { value: 'plan', label: 'Im Plan oder früher' },
  { value: OHNE_ANGABE, label: 'Nicht bestimmbar' },
];

/** Passt der Verzug eines Laufs zum Filterwert? */
export function verzugPasst(verzug: number | null, filter: string): boolean {
  if (!filter) return true;
  if (filter === 'verzug') return verzug !== null && verzug > 0;
  if (filter === 'plan') return verzug !== null && verzug <= 0;
  return verzug === null;
}

/** Passt ein Datum zum Monatsfilter („2026-12“ bzw. „ohne“)? */
export function monatPasst(datum: ISODate | null, filter: string): boolean {
  if (!filter) return true;
  if (filter === OHNE_ANGABE) return datum === null;
  return datum !== null && datum.slice(0, 7) === filter;
}

/** Monatsauswahl aus den vorkommenden Daten – chronologisch, dazu „Ohne Angabe“, wenn ein Wert fehlt. */
export function monatsOptionen(daten: (ISODate | null)[]): { value: string; label: string }[] {
  const monate = [...new Set(daten.filter((d): d is ISODate => Boolean(d)).map((d) => d.slice(0, 7)))].sort();
  return [
    ...monate.map((m) => ({ value: m, label: monatLabel(m) })),
    ...(daten.some((d) => !d) ? [{ value: OHNE_ANGABE, label: 'Ohne Angabe' }] : []),
  ];
}

/** Sortierwert einer Terminspalte; Läufe ohne Wert stehen in beiden Richtungen hinten. */
export function terminSortWert(t: LaufTermine | null, spalte: TerminSpalte, absteigend: boolean): string | number {
  if (spalte === 'verzug') {
    const v = t?.verzug ?? null;
    return v === null ? (absteigend ? -1e9 : 1e9) : v;
  }
  return terminDatum(t, spalte) ?? (absteigend ? '' : '9999-99-99');
}

/**
 * Warum keine Freigabe steht: Der Workflow hat keinen Schritt mit
 * Freigabe-Nr., die Prognose eines laufenden Laufs erreicht ihn nicht, oder
 * der Lauf endete, ohne ihn zu erledigen (übersprungen).
 */
function ohneFreigabeTitel(t: Pick<LaufTermine, 'freigabeschritt' | 'endeIstPrognose'>): string {
  if (!t.freigabeschritt) return 'Der Workflow hat keinen Schritt mit Freigabe-Nr.';
  return t.endeIstPrognose ? 'Die Prognose erreicht keinen Schritt mit Freigabe-Nr.' : 'Ohne erteilte Freigabe beendet';
}

/** Zelleninhalt einer Terminspalte. */
export function TerminZelle({ t, spalte }: { t: LaufTermine | null; spalte: TerminSpalte }) {
  if (!t) return <span className="tertiary">–</span>;
  if (spalte === 'verzug') {
    const v = t.verzug;
    const klasse = v === null ? 'tertiary' : v > 0 ? 'text-rot-text font-semibold' : v < 0 ? 'text-gruen-text' : '';
    return (
      <span
        className={klasse}
        title={t.basisEnde ? `Geplantes Ende (Basis) ${formatDate(t.basisEnde)}` : 'Ohne Basisplan'}
      >
        {basisVerzugText(v, t.arbeitstage)}
      </span>
    );
  }
  if (spalte === 'freigabe') {
    const f = t.freigabe;
    if (!f) return <span className="tertiary" title={ohneFreigabeTitel(t)}>–</span>;
    return (
      <span title={`„${f.name}“ – ${f.erteilt ? 'erteilt' : 'voraussichtlich'}`}>
        <div>{formatDate(f.datum)}</div>
        {f.erteilt ? <span className="tertiary small">erteilt</span> : null}
      </span>
    );
  }
  if (!t.ende) return <span className="tertiary">–</span>;
  return (
    <span title={t.basisEnde ? `Geplantes Ende (Basis) ${formatDate(t.basisEnde)}` : undefined}>
      <div>{formatDate(t.ende)}</div>
      {!t.endeIstPrognose ? <span className="tertiary small">abgeschlossen</span> : null}
    </span>
  );
}

/**
 * Termine mehrerer Läufe zusammengefasst – für Planpaket und
 * Verzeichnisklammer: späteste Freigabe (erteilt, wenn alle erteilt sind),
 * spätestes Ende und größter Verzug gegenüber der Basis.
 */
export function termineZusammenfassen(liste: (LaufTermine | null)[]): LaufTermine | null {
  const da = liste.filter((t): t is LaufTermine => t !== null);
  if (da.length === 0) return null;
  const spaetestes = <T,>(werte: T[], wert: (x: T) => string) =>
    werte.reduce<T | null>((best, x) => (best === null || wert(x) > wert(best) ? x : best), null);
  const freigaben = da.map((t) => t.freigabe).filter((f): f is NonNullable<LaufTermine['freigabe']> => f !== null);
  const letzte = spaetestes(freigaben, (f) => f.datum);
  const enden = da.filter((t) => t.ende !== null);
  const letztesEnde = spaetestes(enden, (t) => t.ende!);
  const verzuege = da.map((t) => t.verzug).filter((v): v is number => v !== null);
  return {
    freigabe: letzte ? { ...letzte, erteilt: freigaben.every((f) => f.erteilt) } : null,
    freigabeschritt: da.some((t) => t.freigabeschritt),
    ende: letztesEnde?.ende ?? null,
    endeIstPrognose: da.some((t) => t.endeIstPrognose),
    basisEnde: letztesEnde?.basisEnde ?? null,
    verzug: verzuege.length > 0 ? Math.max(...verzuege) : null,
    arbeitstage: da[0].arbeitstage,
  };
}
