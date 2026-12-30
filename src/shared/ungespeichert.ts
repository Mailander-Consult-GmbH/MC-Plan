/**
 * Ungespeichertes geht nicht still verloren: Solange eine Ansicht Änderungen
 * hält, die noch nirgends gespeichert sind (`aktiv`), verlässt der Browser die
 * Seite nicht ohne Rückfrage.
 *
 * Neuladen, Schließen des Fensters und der Weg auf eine fremde Seite halten an
 * `beforeunload` an – es fragt der Browser. „Zurück“, „Vorwärts“ und eine von
 * Hand geänderte Adresse wechseln innerhalb von KaPlan nur den Hash: Dann steht
 * sofort wieder die bisherige Adresse da, und es fragt die Ansicht selbst
 * (`fragen`, etwa „Änderungen verwerfen?“). Dafür hört der Haken auf
 * `popstate`: Es kommt vor `hashchange`, an dem die Router hängen – sie lesen
 * danach dieselbe Adresse und bleiben, wo sie sind. Ein eigener Hörer auf
 * `hashchange` käme zu spät, die Router sind früher angemeldet.
 *
 * Für Ansichten, die ihren Bearbeitungsstand selbst halten und über „Schließen“
 * schon nachfragen (Workflow-Editor des Planlaufmanagements).
 */
import { useEffect, useRef } from 'react';

/** Stelle im Verlauf des Fensters, soweit der Browser sie nennt (Navigation API – TypeScript kennt sie noch nicht). */
const stelleImVerlauf = (): number | null =>
  (window as { navigation?: { currentEntry?: { index: number } | null } }).navigation?.currentEntry?.index ?? null;

export function useUngespeichert(aktiv: boolean, fragen: () => void): void {
  const frage = useRef(fragen);
  frage.current = fragen;

  useEffect(() => {
    if (!aktiv) return;
    const adresse = window.location.href;
    let stelle = stelleImVerlauf();

    const verlassen = (e: BeforeUnloadEvent) => e.preventDefault();
    const gewechselt = () => {
      const verlaesst = window.location.href !== adresse;
      const neu = stelleImVerlauf();
      if (stelle !== null && neu !== null && neu > stelle) {
        // Weiter vorn im Verlauf („Vorwärts“, neue Adresse): an die bisherige Stelle zurück – sonst
        // läge die angehaltene Seite dazwischen, und das nächste „Zurück“ führte auf sie
        if (verlaesst) window.history.replaceState(null, '', adresse);
        window.history.go(stelle - neu);
      } else if (verlaesst) {
        // „Zurück“: hinter der Seite davor wieder anlegen – das nächste „Zurück“ führt wie bisher auf sie
        window.history.pushState(null, '', adresse);
        stelle = stelleImVerlauf();
      }
      if (verlaesst) frage.current();
    };

    window.addEventListener('beforeunload', verlassen);
    window.addEventListener('popstate', gewechselt);
    return () => {
      window.removeEventListener('beforeunload', verlassen);
      window.removeEventListener('popstate', gewechselt);
    };
  }, [aktiv]);
}
