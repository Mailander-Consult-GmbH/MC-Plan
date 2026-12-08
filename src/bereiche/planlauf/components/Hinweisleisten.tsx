/**
 * Dauerhafte Hinweisleisten über dem Inhalt (eingebunden in App.tsx):
 *  - Ladefehler: der gespeicherte Stand ließ sich nicht lesen. Angezeigt werden
 *    Demodaten, gespeichert wird nichts (store/storage.ts ladeDaten), bis man
 *    ausdrücklich mit Demodaten neu beginnt oder eine Sicherung einspielt.
 *  - Neuere Fassung: die gespeicherten Daten stammen aus einer neueren Fassung;
 *    nur „Seite neu laden“ – alles andere könnte den neueren Stand überschreiben.
 *  - Speicherfehler: der letzte Stand ließ sich nicht speichern (Speicher voll).
 *  - Stammdaten-Kopien: beim Laden als „… (eigene Fassung)“ behaltene, selbst
 *    geänderte Standard-Workflows – bis zum Quittieren.
 *  - Zählweise umgestellt: Projekte, die bis Fassung 19 in Kalendertagen
 *    rechneten und jetzt in Arbeitstagen zählen – nach der Umstellung, bis zum
 *    Quittieren (der umgestellte Stand ist da schon gespeichert).
 *  Beide Hinweise stehen im Bestand (`AppData.hinweiseNachUmstellung`) und
 *  bleiben so auch über ein Neuladen hinweg, bis jemand „Verstanden“ wählt.
 *  Danach geht der Tastaturfokus an das „Verstanden“ des anderen Hinweises,
 *  sonst an die Stelle der Leisten (`.ab-anker`) – nicht verloren an die Seite.
 */
import { useRef, useState, type RefObject } from 'react';
import { exportiereDaten, rohdatenHerunterladen } from '../store/storage';
import { useStore } from '../store/store';
import { useToast } from '../../../shared/toast';
import { ConfirmDialog } from '../../../shared/ui';
import './abgleich.css';

export function Hinweisleisten() {
  const {
    data,
    ladeZustand,
    speicherZustand,
    stammdatenKopien,
    stammdatenHinweisQuittieren,
    zaehlweiseUmgestellt,
    zaehlweiseHinweisQuittieren,
    zuruecksetzen,
  } = useStore();
  const toast = useToast();
  const [neuBeginnen, setNeuBeginnen] = useState(false);
  const anker = useRef<HTMLDivElement>(null);
  const kopienKnopf = useRef<HTMLButtonElement>(null);
  const umgestelltKnopf = useRef<HTMLButtonElement>(null);
  // Der gedrückte Knopf verschwindet mit seinem Hinweis – der Fokus geht weiter, statt auf die Seite zu fallen
  const quittieren = (aktion: () => void, weiter: RefObject<HTMLButtonElement | null>) => () => {
    aktion();
    requestAnimationFrame(() => {
      const aktiv = document.activeElement;
      if (aktiv && aktiv !== document.body) return;
      (weiter.current ?? anker.current)?.focus({ preventScroll: true });
    });
  };

  const ladefehler = ladeZustand === 'ladefehler';
  const neuereFassung = ladeZustand === 'neuere_fassung';
  const speicherfehler = ladeZustand === 'ok' && speicherZustand !== 'ok';
  const kopien = stammdatenKopien.length > 0;
  const umgestellt = zaehlweiseUmgestellt.length > 0;
  const leisten = ladefehler || neuereFassung || speicherfehler || kopien || umgestellt;
  const ankerElement = <div ref={anker} tabIndex={-1} className="ab-anker" />;
  if (!leisten && !neuBeginnen) return ankerElement;

  const gespeichertHerunterladen = () => {
    if (!rohdatenHerunterladen()) toast('Es ist kein gespeicherter Stand vorhanden, der sich herunterladen ließe.');
  };

  return (
    <>
      {ankerElement}
      {leisten ? (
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
                <strong>Nicht gespeichert – bitte Sicherung herunterladen.</strong>{' '}
                {speicherZustand === 'voll'
                  ? 'Der Speicher des Browsers ist voll'
                  : 'Der Browser lässt das Speichern nicht zu (etwa durch Datenschutzeinstellungen)'}
                ; Änderungen gehen beim Schließen der Seite verloren.
              </span>
              <span className="ab-leiste-knoepfe">
                <button type="button" className="btn btn-sm btn-outline" onClick={() => exportiereDaten(data)}>
                  Sicherung herunterladen
                </button>
              </span>
            </div>
          ) : null}
          {kopien ? (
            <div className="ab-leiste info" role="status">
              <span className="ab-leiste-text">
                <strong>Standard-Workflows aktualisiert.</strong>{' '}
                {stammdatenKopien.length === 1
                  ? 'Ein selbst geänderter Standard-Workflow wurde als Kopie behalten: '
                  : `${stammdatenKopien.length} selbst geänderte Standard-Workflows wurden als Kopie behalten: `}
                {stammdatenKopien.map((name) => `„${name}“`).join(', ')}. Neue Planläufe nehmen die mitgelieferte
                Fassung; Projektvarianten und laufende Planläufe bleiben unverändert.
              </span>
              <span className="ab-leiste-knoepfe">
                <button
                  type="button"
                  ref={kopienKnopf}
                  className="btn btn-sm btn-outline"
                  onClick={quittieren(stammdatenHinweisQuittieren, umgestelltKnopf)}
                >
                  Verstanden
                </button>
              </span>
            </div>
          ) : null}
          {umgestellt ? (
            <div className="ab-leiste info" role="status">
              <span className="ab-leiste-text">
                <strong>Fristen jetzt in Arbeitstagen.</strong>{' '}
                {zaehlweiseUmgestellt.length === 1 ? 'Dieses Projekt rechnete bisher' : 'Diese Projekte rechneten bisher'} in
                Kalendertagen: {zaehlweiseUmgestellt.map((name) => `„${name}“`).join(', ')}. Die Soll-Termine offener Schritte
                laufender Planläufe sind in Arbeitstagen neu gerechnet; der Basisplan bleibt, den Unterschied zeigt der
                Terminnachweis.
              </span>
              <span className="ab-leiste-knoepfe">
                <button
                  type="button"
                  ref={umgestelltKnopf}
                  className="btn btn-sm btn-outline"
                  onClick={quittieren(zaehlweiseHinweisQuittieren, kopienKnopf)}
                >
                  Verstanden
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
    </>
  );
}
