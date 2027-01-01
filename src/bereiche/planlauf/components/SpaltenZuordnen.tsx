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
 * Welche Spalten der Import von selbst erkennt, sagt seine Regel (Prop
 * `zuordnen`: `planSpalten` bzw. `funktionsSpalten`) – dieselbe, mit der er
 * liest: Hier steht immer, was der Import übernimmt.
 *
 * Dazu `BlattAuswahl`, das Feld „Tabellenblatt“ beider Importe.
 */
import { useState } from 'react';
import {
  KOPFZEILE_SUCHTIEFE,
  ueberschriftSchluessel,
  type GeleseneTabelle,
  type GemerkteSpalten,
  type spaltenZuordnen,
} from '../../../shared/xlsxLesen';
import { Callout, Field, Modal, Select } from '../../../shared/ui';

/** Eine Spalte der Kopfzeile, die sich zuordnen lässt – je Überschrift eine: die, die der Import liest, sonst die erste. */
interface Spalte {
  ueberschrift: string;
  schluessel: string;
  /** Weitere Spalten mit derselben Überschrift – sie bleiben unberücksichtigt. */
  gleichnamige: number;
  /** Die wievielte Spalte dieser Überschrift es ist (0 = die erste). */
  stelle: number;
  beispiel: string;
}

/** `gelesen`: Stellen der Spalten, die der Import einem Feld zuordnet. Die Überschriften stehen in der Reihenfolge der Kopfzeile. */
function spaltenDerKopfzeile(zeilen: string[][], kopfIndex: number, gelesen: readonly number[]): Spalte[] {
  const kopf = zeilen[kopfIndex] ?? [];
  const daten = zeilen.slice(kopfIndex + 1);
  const gleichnamig = new Map<string, number[]>();
  kopf.forEach((ueberschrift, index) => {
    const schluessel = ueberschriftSchluessel(ueberschrift);
    if (schluessel) gleichnamig.set(schluessel, [...(gleichnamig.get(schluessel) ?? []), index]);
  });
  return [...gleichnamig].map(([schluessel, stellen]) => {
    const index = stellen.find((i) => gelesen.includes(i)) ?? stellen[0];
    return {
      ueberschrift: kopf[index].trim(),
      schluessel,
      gleichnamige: stellen.length - 1,
      stelle: stellen.indexOf(index),
      beispiel: daten.map((z) => (z[index] ?? '').trim()).find(Boolean) ?? '',
    };
  });
}

const ORDNUNG = ['erste', 'zweite', 'dritte'];

/** Wahl je Überschrift (`ueberschriftSchluessel` → Feld, fehlt oder leer = nicht übernehmen) aus der Zuordnung des Imports. */
const wahlAus = (kopf: string[], zuordnung: Record<string, number>): Map<string, string> =>
  new Map(Object.entries(zuordnung).map(([feld, index]) => [ueberschriftSchluessel(kopf[index] ?? ''), feld]));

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
  zuordnen,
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
  /** Wie der Import die Spalten einer Kopfzeile zuordnet. */
  zuordnen: typeof spaltenZuordnen;
  /** Mindestens eines dieser Felder braucht eine Spalte; `text` sagt, welche. */
  pflicht: { felder: string[]; text: string };
  onUebernehmen: (ergebnis: { kopfIndex: number; gemerkt: GemerkteSpalten }) => void;
  onClose: () => void;
}) {
  const [kopfIndex, setKopfIndex] = useState(gefunden);
  /** Womit die Wahl für eine Kopfzeile beginnt: wie der Import sie liest – samt dem, was von Hand nicht übernommen wird. */
  const ausgangsWahl = (kopf: string[], vonHand: GemerkteSpalten): Map<string, string> =>
    new Map([
      ...kopf.map(ueberschriftSchluessel).flatMap((k) => (Object.hasOwn(vonHand, k) && !vonHand[k] ? [[k, ''] as const] : [])),
      ...wahlAus(kopf, zuordnen(kopf, felder, vonHand)),
    ]);
  const [wahl, setWahl] = useState(() => ausgangsWahl(zeilen[gefunden] ?? [], gemerkt));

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
  const kopf = zeilen[kopfIndex] ?? [];
  // Was der Import ohne Zuordnung von Hand erkennt
  const erkannt = wahlAus(kopf, zuordnen(kopf, felder));
  /** Die Zuordnung von Hand zu einer Wahl: nur, was von der erkannten abweicht; eine Spalte wie erkannt löscht eine frühere Wahl. */
  const vonHand = (w: Map<string, string>): GemerkteSpalten => {
    const neu: GemerkteSpalten = { ...ausgangsZuordnung(kopfIndex) };
    for (const schluessel of kopf.map(ueberschriftSchluessel).filter(Boolean)) {
      const feld = w.get(schluessel) ?? '';
      if (feld === (erkannt.get(schluessel) ?? '')) delete neu[schluessel];
      else neu[schluessel] = feld;
    }
    return neu;
  };
  const gelesen = zuordnen(kopf, felder, vonHand(wahl));
  // Eine Spalte hängt an einer anderen: Wer „Plan-Nr.“ abwählt, bekommt „Codierung“ als Plancodierung, und „Nr.“
  // ist erst die Hausnummer, wenn eine Spalte von Hand die Straße ist. Das Feld steht dann gleich da – übernommen
  // wird, was hier zu sehen ist.
  const gezeigt = new Map(wahl);
  const vergeben = [...wahl.values()];
  for (const [k, feld] of wahlAus(kopf, gelesen)) if (!wahl.has(k) && !vergeben.includes(feld)) gezeigt.set(k, feld);
  const spalten = spaltenDerKopfzeile(zeilen, kopfIndex, Object.values(gelesen));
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
  const gewaehlt = spalten.map((s) => gezeigt.get(s.schluessel) ?? '').filter(Boolean);
  const doppelt = [...new Set(gewaehlt.filter((feld, i) => gewaehlt.indexOf(feld) !== i))];
  const pflichtFehlt = !pflicht.felder.some((feld) => gewaehlt.includes(feld));
  // Nur an der gefundenen Zeile – wer eine andere wählt, hat selbst entschieden
  const nurVermutet = vermutet && kopfIndex === gefunden;

  const uebernehmen = () => {
    const neu = vonHand(wahl);
    // Was von Hand festgehalten wird, kann die nächste Spalte nachrücken lassen – bis der Import genau das liest,
    // was hier steht. Jede Runde hält eine weitere Spalte fest, es endet also spätestens mit der letzten.
    for (;;) {
      const liest = wahlAus(kopf, zuordnen(kopf, felder, neu));
      const anders = spalten.find(({ schluessel: k }) => {
        const feld = gezeigt.get(k) ?? '';
        return feld !== (liest.get(k) ?? '') && feld !== neu[k];
      });
      if (!anders) break;
      neu[anders.schluessel] = gezeigt.get(anders.schluessel) ?? '';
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
              setWahl(ausgangsWahl(zeilen[index] ?? [], ausgangsZuordnung(index)));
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
                  <tr key={s.schluessel}>
                    <td>
                      <strong>{s.ueberschrift}</strong>
                      {s.gleichnamige > 0 ? (
                        <div className="tertiary small">
                          {s.gleichnamige === 1 ? 'eine weitere Spalte' : `${s.gleichnamige} weitere Spalten`} gleichen
                          Namens – es gilt die {ORDNUNG[s.stelle] ?? `${s.stelle + 1}.`}
                        </div>
                      ) : null}
                    </td>
                    <td className="small muted">{s.beispiel || '–'}</td>
                    <td>
                      <Select
                        value={gezeigt.get(s.schluessel) ?? ''}
                        onChange={(feld) => setWahl(new Map(wahl).set(s.schluessel, feld))}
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
