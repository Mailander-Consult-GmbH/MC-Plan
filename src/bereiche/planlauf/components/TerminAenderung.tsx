/**
 * Bausteine der Dialoge, die einen Termin für mehrere gewählte Einträge oder
 * Schritte setzen oder um Arbeitstage verschieben – „Eingang Soll …“ der
 * Planliste (components/PlanlisteAktionen.tsx) und „Soll vorgeben …“ der
 * Fristenliste (pages/Fristen.tsx) sehen so gleich aus und bedienen sich gleich:
 * die Wahl „Datum setzen | Verschieben“ (`AenderungsartWahl`), das Feld
 * „Verschieben um Arbeitstage“ (`VERSCHIEBEN_FELD`, `VERSCHIEBEN_EINGABE`, gelesen
 * mit `tageLesen`; was daran nicht geht, sagt `tageFehler`) und
 * die Aufzählung darunter (`DialogListe` – auch in den übrigen Sammelaktionen der
 * Planliste). Die Verschiebung in Worten liefert `verschiebungText`
 * (domain/zaehlweise.ts).
 */
import type { ReactNode } from 'react';
import { Segmented } from '../../../shared/ui';
import type { EingangSollAenderung } from '../domain/planlisteAktionen';
import './planliste.css';

/** Ein Datum für alle oder je Termin um Arbeitstage verschieben. */
export type Aenderungsart = EingangSollAenderung['art'];

export function AenderungsartWahl({ value, onChange }: { value: Aenderungsart; onChange: (art: Aenderungsart) => void }) {
  return (
    <Segmented
      value={value}
      onChange={onChange}
      options={[
        { value: 'datum', label: 'Datum setzen' },
        { value: 'verschieben', label: 'Verschieben' },
      ]}
    />
  );
}

/** Weiter verschiebt niemand – eine größere Zahl ist ein Tippfehler, und das Zählen dauerte. */
const TAGE_HOECHSTENS = 999;

/** Zahl der Arbeitstage aus dem Feld – 0, solange keine ganze Zahl bis `TAGE_HOECHSTENS` dasteht. */
export const tageLesen = (text: string): number => {
  const tage = /^[+-]?\d+$/.test(text.trim()) ? Number(text.trim()) : 0;
  return Math.abs(tage) <= TAGE_HOECHSTENS ? tage : 0;
};

/** Warum sich mit der Angabe nicht verschieben lässt – null, solange es geht oder das Feld leer ist. */
export const tageFehler = (text: string): string | null =>
  !text || tageLesen(text) !== 0
    ? null
    : /^[+-]?0+$/.test(text.trim())
      ? 'Mit 0 Arbeitstagen bleibt jeder Termin, wie er ist.'
      : `Bitte eine ganze Zahl bis ${TAGE_HOECHSTENS} angeben.`;

/**
 * Beschriftung und Eingabe des Felds „Verschieben um Arbeitstage“ (gelesen mit `tageLesen`) – Eigenschaften
 * für `Field` und `TextInput`, kein eigener Baustein: Ein solcher würde beim Umschalten neu eingesetzt und
 * zöge den Tastaturfokus von „Datum setzen | Verschieben“ weg.
 */
export const VERSCHIEBEN_FELD = {
  label: 'Verschieben um Arbeitstage',
  hint: 'Positiv: später, negativ: früher – gezählt mit den freien Tagen des Projekts.',
};
export const VERSCHIEBEN_EINGABE = { type: 'number', inputMode: 'numeric', placeholder: 'z.B. 5 oder -3' } as const;

/** Höchstens so viele Einträge nennen die Listen der Dialoge einzeln. */
export const LISTE_GRENZE = 6;

/** Aufzählung in einem Dialog: die ersten Einträge einzeln (`LISTE_GRENZE`), danach „… mehr“ mit der Zahl der übrigen. */
export function DialogListe<T>({
  eintraege,
  schluessel,
  zeile,
  anzahlText,
}: {
  eintraege: T[];
  schluessel: (eintrag: T) => string;
  zeile: (eintrag: T) => ReactNode;
  /** Zahl der übrigen mit ihrem Namen: „3 Einträge“. */
  anzahlText: (anzahl: number) => string;
}) {
  return (
    <ul className="pli-liste">
      {eintraege.slice(0, LISTE_GRENZE).map((e) => (
        <li key={schluessel(e)}>{zeile(e)}</li>
      ))}
      {eintraege.length > LISTE_GRENZE ? <li>{anzahlText(eintraege.length - LISTE_GRENZE)} mehr</li> : null}
    </ul>
  );
}
