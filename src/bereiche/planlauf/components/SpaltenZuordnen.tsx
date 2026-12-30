/**
 * „Spalten zuordnen“ – Schritt der Excel-Importe (Planliste, Funktionen), der
 * die Spalten einer Datei von Hand den Feldern zuordnet, wo die Überschriften
 * nicht erkannt werden (etwa „Zeichnungsinhalt“ statt „Titel“).
 *
 * Gemerkt wird die Zuordnung je Projekt (`Project.importSpalten`) unter dem
 * Schlüssel der Überschrift (`ueberschriftSchluessel`), und zwar nur, wo sie
 * von der erkannten abweicht – so gilt sie für die nächste Datei mit denselben
 * Überschriften, ohne die erkannten Schreibweisen festzuschreiben. Dieser
 * Dialog liefert sie dem Import nur; das Projekt merkt sie sich erst, wenn der
 * Import übernommen wird (`spaltenMerken` in `domain/importTabelle.ts`). Die
 * Zeile mit den Überschriften findet der Import selbst (`kopfzeileFinden`);
 * hier lässt sie sich für diese Datei ändern – solange das Pflichtfeld fehlt,
 * weist der Hinweis darauf hin. Wer eine andere Zeile wählt, verwirft, was den
 * Zellen der bisherigen von Hand zugeordnet war (`ausgangsZuordnung`).
 * „Zuordnung übernehmen“ bestätigt dem Import zugleich die gewählte Zeile –
 * eine nur vermutete Kopfzeile liest er erst danach (`ImportTabelle.vermutet`),
 * auch wenn hier nichts von Hand zugeordnet wurde. Dass sie nur vermutet ist,
 * sagt der Dialog, solange sie gewählt ist (Prop `vermutet`) – auch wenn das
 * Pflichtfeld zugeordnet ist: Wer unverändert bestätigte, läse sonst die
 * Zeilen eines Deckblatts oder Kopfblocks als Liste.
 *
 * Dazu `BlattAuswahl`, das Feld „Tabellenblatt“ beider Importe.
 */
import { useState } from 'react';
import {
  KOPFZEILE_SUCHTIEFE,
  spaltenZuordnen,
  ueberschriftSchluessel,
  type GeleseneTabelle,
  type GemerkteSpalten,
} from '../../../shared/xlsxLesen';
import { Callout, Field, Modal, Select } from '../../../shared/ui';

/** Eine Spalte der Kopfzeile, die sich zuordnen lässt – je Überschrift die erste. */
interface Spalte {
  index: number;
  ueberschrift: string;
  schluessel: string;
  /** Weitere Spalten mit derselben Überschrift – sie bleiben unberücksichtigt. */
  gleichnamige: number;
  beispiel: string;
}

function spaltenDerKopfzeile(zeilen: string[][], kopfIndex: number): Spalte[] {
  const kopf = zeilen[kopfIndex] ?? [];
  const daten = zeilen.slice(kopfIndex + 1);
  const spalten: Spalte[] = [];
  kopf.forEach((roh, index) => {
    const ueberschrift = roh.trim();
    const schluessel = ueberschriftSchluessel(ueberschrift);
    if (!schluessel) return;
    const frueher = spalten.find((s) => s.schluessel === schluessel);
    if (frueher) {
      frueher.gleichnamige += 1;
      return;
    }
    const beispiel = daten.map((z) => (z[index] ?? '').trim()).find(Boolean) ?? '';
    spalten.push({ index, ueberschrift, schluessel, gleichnamige: 0, beispiel });
  });
  return spalten;
}

/** Wahl je Spalte (Stelle in der Kopfzeile → Feld, leer = nicht übernehmen) aus der Zuordnung des Imports. */
function wahlAus(zeilen: string[][], kopfIndex: number, felder: Record<string, string[]>, gemerkt: GemerkteSpalten) {
  const zuordnung = spaltenZuordnen(zeilen[kopfIndex] ?? [], felder, gemerkt);
  const wahl: Record<number, string> = {};
  for (const [feld, index] of Object.entries(zuordnung)) wahl[index] = feld;
  return wahl;
}

/**
 * Feld „Tabellenblatt“ der Excel-Importe: zu sehen, wenn die Mappe mehrere
 * Blätter hat, die eine Liste enthalten können (`blaetterMitListe`). Ein
 * Wechsel liest das gewählte Blatt wie eine neue Datei.
 */
export function BlattAuswahl({
  blaetter,
  index,
  onWahl,
}: {
  blaetter: readonly GeleseneTabelle[];
  index: number;
  onWahl: (index: number) => void;
}) {
  if (blaetter.length < 2) return null;
  return (
    <Field
      label="Tabellenblatt"
      hint="Vorgewählt ist das erste Blatt, auf dem KaPlan die Spaltenüberschriften erkennt – sonst das erste."
    >
      <Select
        aria-label="Tabellenblatt"
        value={String(index)}
        onChange={(v) => onWahl(Number(v))}
        options={blaetter.map((b, i) => ({ value: String(i), label: `${b.name} (${b.zeilen.length} Zeilen)` }))}
      />
    </Field>
  );
}

export function SpaltenZuordnen({
  zeilen,
  zeilenNummern,
  kopfIndex: gefunden,
  vermutet = false,
  blatt = '',
  felder,
  feldNamen = {},
  gemerkt,
  pflicht,
  onUebernehmen,
  onClose,
}: {
  /** Alle Zeilen der Tabelle, wie gelesen. */
  zeilen: string[][];
  /** Nummer jeder Zeile in der Datei (siehe `GeleseneTabelle.zeilenNummern`). */
  zeilenNummern?: number[];
  /** Stelle der Kopfzeile, wie der Import sie gefunden bzw. zuletzt gewählt hat. */
  kopfIndex: number;
  /** Diese Kopfzeile ist nur vermutet und noch nicht bestätigt (`ImportTabelle.vermutet`). */
  vermutet?: boolean;
  /** Name des gelesenen Blatts, wenn die Mappe mehrere zur Wahl stellt – sonst leer. */
  blatt?: string;
  /** Felder des Imports mit ihren erkannten Schreibweisen – die erste ist der Name in der Auswahl. */
  felder: Record<string, string[]>;
  /** Abweichende Namen einzelner Felder in der Auswahl. */
  feldNamen?: Record<string, string>;
  /** Die Zuordnung von Hand, die im Import gerade gilt: die des Projekts samt dem, was dieser Dialog schon geändert hat. */
  gemerkt: GemerkteSpalten;
  /** Mindestens eines dieser Felder braucht eine Spalte; `text` sagt, welche. */
  pflicht: { felder: string[]; text: string };
  onUebernehmen: (ergebnis: { kopfIndex: number; gemerkt: GemerkteSpalten }) => void;
  onClose: () => void;
}) {
  const [kopfIndex, setKopfIndex] = useState(gefunden);
  const [wahl, setWahl] = useState(() => wahlAus(zeilen, gefunden, felder, gemerkt));

  /**
   * Die Zuordnung von Hand, von der die Wahl für eine Zeile ausgeht. Ist eine andere Zeile gewählt, als der
   * Import gefunden hat, war die gefundene nicht die Kopfzeile: Was ihren Zellen von Hand zugeordnet ist,
   * entfällt – sonst hielte der Import sie beim nächsten Lesen wieder für die Kopfzeile (etwa „Hofmann &
   * Partner“ → Plancodierung aus einem Kopfblock), und eine gleichnamige Spalte der richtigen Zeile bekäme
   * deren Feld („Datum:“ → Titel).
   */
  const ausgangsZuordnung = (index: number): GemerkteSpalten => {
    if (index === gefunden) return gemerkt;
    const ohne = { ...gemerkt };
    for (const zelle of zeilen[gefunden] ?? []) delete ohne[ueberschriftSchluessel(zelle)];
    return ohne;
  };

  const nummer = (i: number) => zeilenNummern?.[i] ?? i + 1;
  const spalten = spaltenDerKopfzeile(zeilen, kopfIndex);
  const name = (feld: string) => feldNamen[feld] ?? felder[feld]?.[0] ?? feld;
  const feldOptionen = [
    { value: '', label: '– nicht übernehmen –' },
    ...Object.keys(felder).map((feld) => ({ value: feld, label: name(feld) })),
  ];
  const zeilenOptionen = zeilen.slice(0, KOPFZEILE_SUCHTIEFE).map((z, i) => {
    const text = z.map((zelle) => zelle.trim()).filter(Boolean).join(' · ');
    return { value: String(i), label: `Zeile ${nummer(i)}: ${text.length > 70 ? `${text.slice(0, 70)} …` : text || '(leer)'}` };
  });

  // Je Feld höchstens eine Spalte; ein Pflichtfeld braucht eine
  const gewaehlt = spalten.map((s) => wahl[s.index] ?? '').filter(Boolean);
  const doppelt = [...new Set(gewaehlt.filter((feld, i) => gewaehlt.indexOf(feld) !== i))];
  const pflichtFehlt = !pflicht.felder.some((feld) => gewaehlt.includes(feld));
  // Nur an der gefundenen Zeile – wer eine andere wählt, hat selbst entschieden
  const nurVermutet = vermutet && kopfIndex === gefunden;

  const uebernehmen = () => {
    // Gemerkt wird nur, was von der erkannten Zuordnung abweicht; eine Spalte wie erkannt löscht eine frühere Wahl
    const kopf = zeilen[kopfIndex] ?? [];
    const erkannt = new Map<string, string>();
    for (const [feld, index] of Object.entries(spaltenZuordnen(kopf, felder))) {
      erkannt.set(ueberschriftSchluessel(kopf[index] ?? ''), feld);
    }
    const neu: GemerkteSpalten = { ...ausgangsZuordnung(kopfIndex) };
    for (const s of spalten) {
      const feld = wahl[s.index] ?? '';
      if (feld === (erkannt.get(s.schluessel) ?? '')) delete neu[s.schluessel];
      else neu[s.schluessel] = feld;
    }
    onUebernehmen({ kopfIndex, gemerkt: neu });
  };

  return (
    <Modal
      titel="Spalten zuordnen"
      sub="KaPlan merkt sich die Zuordnung für dieses Projekt, sobald Sie den Import übernehmen"
      wide
      onClose={onClose}
      // Wie die Vorschau des Imports darunter: Ein Klick daneben verwirft die Zuordnung nicht
      klickDanebenSchliesst={false}
      footer={
        <>
          <span className="spacer" />
          <button type="button" className="btn" onClick={onClose}>
            Abbrechen
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={uebernehmen}
            disabled={doppelt.length > 0 || pflichtFehlt}
          >
            Zuordnung übernehmen
          </button>
        </>
      }
    >
      <div className="stack" style={{ gap: 14 }}>
        <Field
          label="Überschriften in"
          hint={`${
            blatt ? `Blatt „${blatt}“ – ein anderes wählen Sie im Import unter „Tabellenblatt“. ` : ''
          }Vorgewählt ist die Zeile, ${
            vermutet ? 'in der KaPlan die Überschriften vermutet' : 'aus der KaPlan die Überschriften liest'
          }. Stehen unten nicht Ihre Spaltenüberschriften, wählen Sie hier die richtige der ersten ${KOPFZEILE_SUCHTIEFE} Zeilen.`}
        >
          <Select
            aria-label="Überschriften in"
            value={String(kopfIndex)}
            onChange={(v) => {
              const index = Number(v);
              setKopfIndex(index);
              setWahl(wahlAus(zeilen, index, felder, ausgangsZuordnung(index)));
            }}
            options={zeilenOptionen}
          />
        </Field>
        {doppelt.length > 0 ? (
          <Callout ton="error" icon="!" role="alert">
            {doppelt.map((feld) => `„${name(feld)}“`).join(', ')}{' '}
            {doppelt.length === 1 ? 'ist' : 'sind'} mehreren Spalten zugeordnet – je Feld nur eine Spalte.
          </Callout>
        ) : pflichtFehlt || nurVermutet ? (
          <Callout ton="warn" icon="!" role="status">
            {nurVermutet ? 'KaPlan hat diese Zeile nur vermutet. ' : ''}
            {pflichtFehlt ? `${pflicht.text} ` : ''}
            Stehen unter „Spalte der Datei“ nicht Ihre Spaltenüberschriften? Dann wählen Sie zuerst oben unter „Überschriften in“ die Zeile, in der sie stehen.
          </Callout>
        ) : null}
        {spalten.length === 0 ? (
          <Callout icon="i">Diese Zeile enthält keine Überschriften.</Callout>
        ) : (
          <div className="card" style={{ maxHeight: 360, overflow: 'auto' }}>
            <table className="table">
              <thead>
                <tr>
                  <th>Spalte der Datei</th>
                  <th>Beispiel</th>
                  <th className="min-w-[180px]">Feld in KaPlan</th>
                </tr>
              </thead>
              <tbody>
                {spalten.map((s) => (
                  <tr key={s.index}>
                    <td>
                      <strong>{s.ueberschrift}</strong>
                      {s.gleichnamige > 0 ? (
                        <div className="tertiary small">
                          {s.gleichnamige === 1 ? 'eine weitere Spalte' : `${s.gleichnamige} weitere Spalten`} gleichen
                          Namens – es gilt die erste
                        </div>
                      ) : null}
                    </td>
                    <td className="small muted">{s.beispiel || '–'}</td>
                    <td>
                      <Select
                        value={wahl[s.index] ?? ''}
                        onChange={(feld) => setWahl((alt) => ({ ...alt, [s.index]: feld }))}
                        options={feldOptionen}
                        aria-label={`Feld für die Spalte „${s.ueberschrift}“`}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </Modal>
  );
}
