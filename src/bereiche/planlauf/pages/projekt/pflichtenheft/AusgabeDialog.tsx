/**
 * „Als PDF ausgeben“: Vor dem Druck vermerkt KaPlan die Ausgabe. Die erste
 * gilt als Aufstellung; danach vergleicht es den Inhalt mit dem Stand der
 * letzten Ausgabe (`offeneAenderungen`) und schlägt die Einträge für den
 * Änderungsindex vor – änderbar und abwählbar; abgewählte Änderungen gelten
 * mit der Ausgabe als ausgegeben. Eine neue Ausgabe braucht mindestens einen
 * Eintrag: Ohne Änderungen druckt es sofort die bisherige Ausgabe (Deckblatt
 * und Seitenfuß unverändert, vermerkt wird nichts); sind Änderungen da, aber
 * alle Einträge abgewählt, ist der Hauptknopf gesperrt – ein grauer Hinweis
 * darunter verweist auf die Wahl einer Änderung oder den Vorabzug. „Als Vorabzug
 * drucken“ druckt den aktuellen Stand, als Vorabzug gekennzeichnet (Deckblatt
 * und Fuß jeder Seite), ohne eine Ausgabe oder Änderungen festzuhalten – etwa
 * zur Abstimmung.
 *
 * Angepasste Texte und Haken gehen nicht still verloren: Schließen und der
 * Sprung aus der Prüfliste fragen nach (useVerwerfenFrage), und nach einem
 * Vorabzug bleibt der Dialog dann offen – die Ausgabe folgt ja noch.
 *
 * Oben steht dieselbe Liste „Vor der Ausgabe prüfen“ wie im Reiter
 * (`PruefListe`); eine Zeile schließt den Dialog und springt zur Stelle.
 * Ausgeben bleibt trotzdem möglich.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  PFLICHTENHEFT_LOGO,
  PFLICHTENHEFT_STIL,
  offeneAenderungen,
  pflichtenheftDateiname,
  pflichtenheftHtml,
  type PruefPunkt,
  type PruefZiel,
} from '../../../domain/pflichtenheft';
import type { AppData, Pflichtenheft, Project } from '../../../domain/types';
import { useStore } from '../../../store/store';
import { bildAlsDatenUrl, druckeHtml } from '../../../../../shared/print';
import { formatDate, today } from '../../../../../shared/dates';
import { useToast } from '../../../../../shared/toast';
import { Modal } from '../../../../../shared/ui';
import { useAusgangsstand, useVerwerfenFrage } from '../../../components/Verwerfen';
import { SatzFeld } from './bausteine';
import { PruefListe } from './Pruefliste';

/**
 * Druckt mit dem Logo (geladen, sobald die Seite des Pflichtenhefts offen ist) und schlägt als Dateinamen
 * „Pflichtenheft_<Projektname>_Ausgabe_<Nummer>“ bzw. „…_Vorabzug“ vor – so überschreibt eine neue Ausgabe die vorige nicht.
 */
async function drucken(data: AppData, project: Project, ph: Pflichtenheft, vorabzug = false): Promise<void> {
  const logo = await bildAlsDatenUrl(PFLICHTENHEFT_LOGO);
  druckeHtml(
    pflichtenheftDateiname(project, ph, vorabzug),
    pflichtenheftHtml(data, project, ph, { logo, ...(vorabzug ? { vorabzug: today() } : {}) }),
    PFLICHTENHEFT_STIL,
    { titelAlsDateiname: true },
  );
}

export function AusgabeDialog({
  project,
  ph,
  punkte,
  onSpringen,
  onClose,
}: {
  project: Project;
  ph: Pflichtenheft;
  /** „Vor der Ausgabe prüfen“ (`pflichtenheftPruefen`). */
  punkte: PruefPunkt[];
  onSpringen: (ziel: PruefZiel) => void;
  onClose: () => void;
}) {
  const { data, pflichtenheftAusgeben } = useStore();
  const toast = useToast();
  const erst = ph.ausgaben.length === 0;
  const vorschlag = useMemo(
    () => offeneAenderungen(data, project, ph),
    // Nur beim Öffnen ermitteln – sonst ersetzte jede Eingabe die bearbeiteten Einträge
    [],
  );
  const [eintraege, setEintraege] = useState(vorschlag.map((x) => ({ ...x, an: true })));
  const { geaendert } = useAusgangsstand(eintraege);
  const verwerfen = useVerwerfenFrage({ geaendert, text: 'Die angepassten Einträge für den Änderungsindex gehen verloren.', onClose });
  const sofort = !erst && ph.stand !== null && vorschlag.length === 0;
  const erledigt = useRef(false);

  // Nichts zu vermerken: gleich drucken (bei einem Pflichtenheft ohne früheren Stand den Stand festhalten)
  useEffect(() => {
    if (erledigt.current) return;
    if (sofort) {
      erledigt.current = true;
      void drucken(data, project, ph);
      onClose();
    } else if (!erst && ph.stand === null) {
      erledigt.current = true;
      pflichtenheftAusgeben(project.id, []);
      void drucken(data, project, ph);
      onClose();
    }
  }, [sofort, erst, ph, data, project, onClose, pflichtenheftAusgeben]);
  if (sofort || (!erst && ph.stand === null)) return null;

  const gewaehlt = eintraege.filter((x) => x.an && x.text.trim()).map(({ stelle, text }) => ({ stelle, text: text.trim() }));
  const letzte = ph.ausgaben[ph.ausgaben.length - 1];
  // Ohne gewählten Eintrag keine neue Ausgabe – und die bisherige nicht mit geändertem Inhalt: nur ein Vorabzug
  const ohneEintrag = !erst && gewaehlt.length === 0;
  const vermerken = () => {
    if (ohneEintrag) return;
    pflichtenheftAusgeben(project.id, gewaehlt);
    // Gedruckt wird der Stand mit der neuen Ausgabe – wie ihn der Store gleich speichert
    const neu: Pflichtenheft = {
      ...ph,
      ausgaben: [
        ...ph.ausgaben,
        { id: 'neu', datum: today(), von: data.bearbeiter.name, aenderungen: erst ? [] : gewaehlt.map((x, i) => ({ id: `neu-${i}`, ...x })) },
      ],
    };
    void drucken(data, project, neu);
    toast(erst ? 'Erste Ausgabe vermerkt.' : `Ausgabe mit ${gewaehlt.length} ${gewaehlt.length === 1 ? 'Änderung' : 'Änderungen'} vermerkt.`);
    onClose();
  };
  const pruefliste = (
    <PruefListe
      punkte={punkte}
      klasse="phe-pruef-dialog"
      onSpringen={(ziel) =>
        verwerfen.verwerfen(() => {
          onClose();
          onSpringen(ziel);
        })
      }
    />
  );

  return (
    <Modal
      titel={erst ? 'Pflichtenheft ausgeben' : 'Änderungen vermerken'}
      sub={erst ? 'Erste Ausgabe' : `Seit der Ausgabe vom ${formatDate(letzte.datum)}`}
      onClose={verwerfen.schliessen}
      // „Änderungen vermerken“: Ein Klick daneben verwirft Auswahl und angepasste Texte nicht; die
      // erste Ausgabe ist eine Rückfrage ohne Eingabe
      klickDanebenSchliesst={erst}
      wide={!erst}
      footer={
        <>
          <button type="button" className="btn" onClick={verwerfen.schliessen}>
            Abbrechen
          </button>
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => {
              void drucken(data, project, ph, true);
              toast('Vorabzug – nichts vermerkt.');
              if (!geaendert) onClose();
            }}
            title="Druckt den aktuellen Stand als Vorabzug (so gekennzeichnet), ohne eine Ausgabe oder Änderungen zu vermerken – etwa zur Abstimmung"
          >
            Als Vorabzug drucken
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={vermerken}
            disabled={ohneEintrag}
            aria-describedby={ohneEintrag ? 'phe-ausgabe-hinweis' : undefined}
          >
            {erst ? 'Ausgeben' : 'Vermerken und ausgeben'}
          </button>
          {ohneEintrag ? (
            <span id="phe-ausgabe-hinweis" className="small muted basis-full text-right">
              Wählen Sie für eine neue Ausgabe mindestens eine Änderung – oder drucken Sie einen Vorabzug.
            </span>
          ) : null}
        </>
      }
    >
      {pruefliste}
      {erst ? (
        <p>
          Die erste Ausgabe gilt als Aufstellung: Ihr Datum ({formatDate(today())}) steht auf dem Deckblatt unter „Aufgestellt“, sofern
          dort keines eingetragen ist. Ab jetzt erkennt KaPlan Änderungen und vermerkt sie bei der nächsten Ausgabe im Änderungsindex.
          „Als Vorabzug drucken“ druckt dagegen nur – als Vorabzug gekennzeichnet, ohne etwas zu vermerken.
        </p>
      ) : (
        <div className="stack" style={{ gap: 10 }}>
          <p className="small muted">
            Die gewählten Einträge erscheinen im Änderungsindex; „Zuletzt geändert“ auf dem Deckblatt erhält das heutige Datum. Die
            Texte lassen sich anpassen. Abgewählte Änderungen gelten mit der Ausgabe als vermerkt und werden nicht wieder
            vorgeschlagen.
          </p>
          <div className="phe-aenderungen">
            {eintraege.map((x, i) => (
              <div key={i} className="phe-aenderung-wahl">
                <input
                  type="checkbox"
                  checked={x.an}
                  onChange={(e) => setEintraege((l) => l.map((y, j) => (j === i ? { ...y, an: e.target.checked } : y)))}
                  aria-label={`„${x.text}“ vermerken`}
                />
                <span className="phe-stelle">{x.stelle}</span>
                <SatzFeld
                  value={x.text}
                  onChange={(v) => setEintraege((l) => l.map((y, j) => (j === i ? { ...y, text: v } : y)))}
                  aria-label={`Eintrag ${x.stelle}`}
                  aria-describedby={x.textGeaendert ? `phe-aenderung-hinweis-${i}` : undefined}
                />
                {x.textGeaendert ? (
                  <span id={`phe-aenderung-hinweis-${i}`} className="phe-aenderung-hinweis">
                    Bitte kurz nennen, was sich geändert hat – der Empfänger sieht nur diesen Satz.
                  </span>
                ) : null}
              </div>
            ))}
          </div>
        </div>
      )}
      {verwerfen.frage}
    </Modal>
  );
}
