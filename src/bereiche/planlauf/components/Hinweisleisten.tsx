/**
 * Dauerhafte Hinweisleisten über dem Inhalt (eingebunden in App.tsx):
 *  - Ladefehler: der gespeicherte Stand ließ sich nicht lesen. Angezeigt werden
 *    Demodaten, gespeichert wird nichts (store/storage.ts ladeDaten), bis man
 *    ausdrücklich mit Demodaten neu beginnt oder eine Sicherung einspielt.
 *  - Neuere Fassung: die gespeicherten Daten stammen aus einer neueren Fassung;
 *    nur „Seite neu laden“ – alles andere könnte den neueren Stand überschreiben.
 *  - Nicht gespeichert: der letzte Stand ließ sich nicht speichern (Speicher
 *    voll oder gesperrt). Er steht nur noch in diesem Fenster – auch nach einem
 *    Wechsel des Bereichs (`ungespeichertHalten`) –, und der Browser fragt vor
 *    dem Neuladen und Schließen nach. Hat inzwischen ein anderes Fenster
 *    gespeichert, schreibt KaPlan den eigenen Stand nicht mehr darüber: Die
 *    Leiste führt über die Sicherung zum gespeicherten Stand und zum Abgleich.
 *    Ist wieder gespeichert, sagt es eine Kurzmeldung.
 *  - Speicher wird knapp (ab 80 %, store/speicherplatz.ts): Schätzung, wie viele
 *    Planläufe noch passen, und wie man Platz schafft – nur, solange gespeichert
 *    ist (nie zwei Leisten zum selben Thema). „Später“ blendet sie bis zum
 *    nächsten Füllstand aus, höchstens bis die Seite neu geladen wird.
 *  Eine Umstellung beim Laden (neue Fassung, neue Stammdaten) meldet sich hier
 *  nicht – auf Wunsch, KaPlan ist nicht offiziell im Einsatz.
 */
import { useEffect, useRef, useState } from 'react';
import { platzText } from '../store/speicherplatz';
import { exportiereDaten, rohdatenHerunterladen } from '../store/storage';
import { useStore } from '../store/store';
import { useToast } from '../../../shared/toast';
import { ConfirmDialog } from '../../../shared/ui';
import './abgleich.css';

/** Füllstand, für den „Später“ gewählt wurde – gilt für dieses Fenster, auch nach einem Wechsel des Bereichs. */
let spaeterBis = 0;

export function Hinweisleisten() {
  const {
    data,
    ladeZustand,
    speicherZustand,
    speicherKnapp,
    zuruecksetzen,
    erneutSpeichern,
    gespeichertenStandUebernehmen,
  } = useStore();
  const toast = useToast();
  const [neuBeginnen, setNeuBeginnen] = useState(false);
  const [uebernehmen, setUebernehmen] = useState(false);
  const [spaeter, setSpaeter] = useState(spaeterBis);
  const anker = useRef<HTMLDivElement>(null);

  const ladefehler = ladeZustand === 'ladefehler';
  const neuereFassung = ladeZustand === 'neuere_fassung';
  const speicherfehler = ladeZustand === 'ok' && speicherZustand !== 'ok';
  const ueberholt = speicherfehler && speicherZustand === 'ueberholt';
  const knapp = ladeZustand === 'ok' && !speicherfehler && speicherKnapp && speicherKnapp.stufe > spaeter ? speicherKnapp : null;
  /** Welche Leiste steht – immer nur eine; leer, wenn keine. */
  const leiste = ladefehler || neuereFassung ? ladeZustand : speicherfehler ? speicherZustand : knapp ? 'knapp' : '';

  // Wieder gespeichert (bzw. den gespeicherten Stand übernommen): eine Kurzmeldung
  const vorher = useRef(speicherZustand);
  const verworfen = useRef(false);
  useEffect(() => {
    const war = vorher.current;
    vorher.current = speicherZustand;
    if (war === 'ok' || speicherZustand !== 'ok') return;
    // Ließ sich der übernommene Stand nicht laden, sagt das schon seine Leiste
    if (ladeZustand === 'ok') toast(verworfen.current ? 'Gespeicherten Stand übernommen.' : 'Wieder gespeichert.');
    verworfen.current = false;
  }, [speicherZustand, ladeZustand, toast]);
  // Verschwindet eine Leiste oder löst eine andere sie ab, fiele der Fokus ihres Knopfs auf `body` – er bleibt an ihrer Stelle
  const vorige = useRef(leiste);
  useEffect(() => {
    const war = vorige.current;
    vorige.current = leiste;
    if (war && war !== leiste && (!document.activeElement || document.activeElement === document.body)) {
      anker.current?.focus({ preventScroll: true });
    }
  }, [leiste]);

  const gespeichertHerunterladen = () => {
    if (!rohdatenHerunterladen()) toast('Es ist kein gespeicherter Stand vorhanden, der sich herunterladen ließe.');
  };

  return (
    <>
      <div ref={anker} tabIndex={-1} className="ab-leisten-anker" />
      {leiste ? (
        <div className="ab-leisten">
          {ladefehler ? (
            <div className="ab-leiste fehler" role="alert">
              <span className="ab-leiste-text">
                <strong>Der gespeicherte Stand ließ sich nicht laden.</strong> Angezeigt werden Demodaten. Damit der gespeicherte
                Stand erhalten bleibt, wird nichts gespeichert – bitte herunterladen und aufbewahren.
              </span>
              <span className="ab-leiste-knoepfe">
                <button type="button" className="btn btn-sm btn-outline" onClick={gespeichertHerunterladen}>
                  Gespeicherten Stand herunterladen
                </button>
                <button type="button" className="btn btn-sm btn-outline" onClick={() => setNeuBeginnen(true)}>
                  Mit Demodaten neu beginnen
                </button>
              </span>
            </div>
          ) : null}
          {neuereFassung ? (
            <div className="ab-leiste warnung" role="alert">
              <span className="ab-leiste-text">
                <strong>Die gespeicherten Daten stammen aus einer neueren Fassung von KaPlan.</strong> Diese Seite zeigt Demodaten
                und speichert nichts, damit der neuere Stand erhalten bleibt. Bitte die Seite neu laden.
              </span>
              <span className="ab-leiste-knoepfe">
                <button type="button" className="btn btn-sm btn-outline" onClick={() => window.location.reload()}>
                  Seite neu laden
                </button>
              </span>
            </div>
          ) : null}
          {speicherfehler ? (
            <div className="ab-leiste fehler" role="alert">
              <span className="ab-leiste-text">
                {ueberholt ? (
                  <>
                    <strong>Nicht gespeichert – ein anderes Fenster hat inzwischen gespeichert.</strong> Ihr Stand steht nur
                    noch in diesem Fenster; KaPlan überschreibt den anderen nicht. Laden Sie zuerst die Sicherung herunter,
                    übernehmen Sie dann den gespeicherten Stand und holen Sie Ihre Änderungen über „Einspielen“ mit
                    „Abgleichen und auswählen“ dazu.
                  </>
                ) : (
                  <>
                    <strong>Nicht gespeichert – bitte Sicherung herunterladen.</strong>{' '}
                    {speicherZustand === 'voll'
                      ? 'Der Speicher des Browsers ist voll'
                      : 'Der Browser lässt das Speichern nicht zu (etwa durch Datenschutzeinstellungen)'}
                    . Der letzte Stand steht nur noch in diesem Fenster und geht verloren, wenn Sie es schließen oder neu
                    laden.
                    {speicherZustand === 'voll'
                      ? ' Platz schafft nur Löschen, etwa eines abgeschlossenen Projekts – danach speichert KaPlan von selbst.'
                      : null}
                  </>
                )}
              </span>
              <span className="ab-leiste-knoepfe">
                <button type="button" className="btn btn-sm btn-outline" onClick={() => exportiereDaten(data)}>
                  Sicherung herunterladen
                </button>
                {ueberholt ? (
                  <button type="button" className="btn btn-sm btn-outline" onClick={() => setUebernehmen(true)}>
                    Gespeicherten Stand übernehmen …
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn-sm btn-outline"
                    onClick={() => {
                      if (erneutSpeichern() !== 'ok') toast('Der Stand lässt sich weiterhin nicht speichern.');
                    }}
                  >
                    Erneut speichern
                  </button>
                )}
              </span>
            </div>
          ) : null}
          {knapp ? (
            <div className="ab-leiste warnung" role="alert">
              <span className="ab-leiste-text">
                <strong>Der Speicher des Browsers wird knapp.</strong> Geschätzt ist {platzText(knapp.planlaeufe)}; auch
                laufende brauchen mit jedem Schritt mehr. Platz schaffen Sie, indem Sie die Sicherung herunterladen und
                aufbewahren und danach abgeschlossene Projekte löschen (im Projekt unter „Einstellungen“) – Archivieren
                genügt nicht.
              </span>
              <span className="ab-leiste-knoepfe">
                <button type="button" className="btn btn-sm btn-outline" onClick={() => exportiereDaten(data)}>
                  Sicherung herunterladen
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-ghost"
                  onClick={() => {
                    spaeterBis = knapp.stufe;
                    setSpaeter(knapp.stufe);
                  }}
                >
                  Später
                </button>
              </span>
            </div>
          ) : null}
        </div>
      ) : null}
      {neuBeginnen ? (
        <ConfirmDialog
          titel="Mit Demodaten neu beginnen?"
          text="Der gespeicherte, nicht lesbare Stand wird durch die Demodaten ersetzt. Wer ihn noch braucht, lädt ihn vorher herunter."
          bestaetigenLabel="Neu beginnen"
          onConfirm={() => {
            zuruecksetzen();
            toast('Mit Demodaten neu begonnen.');
          }}
          onClose={() => setNeuBeginnen(false)}
        />
      ) : null}
      {uebernehmen && ueberholt ? (
        <ConfirmDialog
          titel="Gespeicherten Stand übernehmen?"
          text="Dieses Fenster zeigt danach den Stand, den ein anderes Fenster gespeichert hat. Was hier nicht gespeichert ist, geht dabei verloren – wer es noch braucht, lädt vorher die Sicherung herunter."
          bestaetigenLabel="Übernehmen"
          onConfirm={() => {
            verworfen.current = true;
            gespeichertenStandUebernehmen();
          }}
          onClose={() => setUebernehmen(false)}
        />
      ) : null}
    </>
  );
}
