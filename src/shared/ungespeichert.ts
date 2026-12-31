/**
 * Ungespeichertes geht nicht still verloren: Solange eine offene Ansicht
 * (Dialog, Editor) Änderungen hält, die noch nirgends gespeichert sind
 * (`aktiv`), verlässt der Browser die Seite nicht ohne Rückfrage.
 *
 * Neuladen, Schließen des Fensters und der Weg auf eine fremde Seite halten an
 * `beforeunload` an – es fragt der Browser. Eine Adresse, die ein anderes
 * Programm übernimmt (`programmOeffnen` in `speicher.ts`, etwa Outlook),
 * verlässt die Seite nicht und fragt nicht. „Zurück“, „Vorwärts“ und eine von
 * Hand geänderte Adresse wechseln innerhalb von KaPlan nur den Hash: Dann steht
 * sofort wieder die bisherige Adresse da, und es fragt die Ansicht selbst
 * (`fragen`, etwa „Änderungen verwerfen?“). Dafür hören die Schichten auf
 * `popstate`: Es kommt vor `hashchange`, an dem die Router hängen – sie lesen
 * danach dieselbe Adresse und bleiben, wo sie sind. Ein eigener Hörer auf
 * `hashchange` käme zu spät, die Router sind früher angemeldet.
 *
 * Mehrere Ansichten liegen als **Schichten** übereinander (ein Editor über dem
 * Dialog, aus dem er geöffnet wurde), die zuletzt geöffnete oben. Angehalten
 * wird, solange eine von ihnen Änderungen hält – gefragt wird aber nur einmal:
 * von oben nach unten schließt jede unveränderte Schicht (auch sie bekommt
 * `fragen` und schließt darin ohne Rückfrage), und die erste mit Änderungen
 * fragt. Zwei Rückfragen lägen sonst übereinander, und die untere stünde
 * unerreichbar hinter dem Editor.
 *
 * KaPlan selbst wechselt die Adresse ebenfalls über den Hash (etwa in den
 * Planlauf, den das Speichern gestartet hat). Wer speichert oder verwirft, ruft
 * deshalb vorher die zurückgegebene Funktion auf (`loslassen`) – sonst hielte
 * der Haken auch diesen Wechsel an.
 */
import { useCallback, useEffect, useRef } from 'react';
import { oeffnetProgramm } from './speicher';

/** Stelle im Verlauf des Fensters, soweit der Browser sie nennt (Navigation API – TypeScript kennt sie noch nicht). */
const stelleImVerlauf = (): number | null =>
  (window as { navigation?: { currentEntry?: { index: number } | null } }).navigation?.currentEntry?.index ?? null;

interface Schicht {
  /** Hält die Ansicht Änderungen? */
  aktiv: boolean;
  /** Ohne Änderungen schließen, sonst nachfragen. */
  fragen: () => void;
}

/** Die offenen Ansichten, die zuletzt geöffnete zuletzt. */
const schichten: Schicht[] = [];
/** Adresse und Stelle im Verlauf, an denen angehalten wird – `null`, solange keine Schicht Änderungen hält. */
let halt: { adresse: string; stelle: number | null } | null = null;

const verlassen = (e: BeforeUnloadEvent) => {
  if (!oeffnetProgramm()) e.preventDefault();
};

const gewechselt = () => {
  if (!halt) return;
  const verlaesst = window.location.href !== halt.adresse;
  const neu = stelleImVerlauf();
  if (halt.stelle !== null && neu !== null && neu > halt.stelle) {
    // Weiter vorn im Verlauf („Vorwärts“, neue Adresse): an die bisherige Stelle zurück – sonst
    // läge die angehaltene Seite dazwischen, und das nächste „Zurück“ führte auf sie
    if (verlaesst) window.history.replaceState(null, '', halt.adresse);
    window.history.go(halt.stelle - neu);
  } else if (verlaesst) {
    // „Zurück“: hinter der Seite davor wieder anlegen – das nächste „Zurück“ führt wie bisher auf sie
    window.history.pushState(null, '', halt.adresse);
    halt.stelle = stelleImVerlauf();
  }
  if (!verlaesst) return;
  for (const schicht of [...schichten].reverse()) {
    schicht.fragen();
    if (schicht.aktiv) return;
  }
};

/** Hört auf das Verlassen, solange eine Schicht Änderungen hält. */
function abgleichen() {
  const halten = schichten.some((s) => s.aktiv);
  if (halten && !halt) {
    halt = { adresse: window.location.href, stelle: stelleImVerlauf() };
    window.addEventListener('beforeunload', verlassen);
    window.addEventListener('popstate', gewechselt);
  } else if (!halten && halt) {
    halt = null;
    window.removeEventListener('beforeunload', verlassen);
    window.removeEventListener('popstate', gewechselt);
  }
}

/**
 * Meldet die Ansicht als Schicht an, solange sie offen ist. `aktiv`: Sie hält
 * Änderungen. `fragen`: Der Browser wollte weg – ohne Änderungen schließen,
 * sonst nachfragen. Liefert `loslassen`: Danach hält die Ansicht nichts mehr an
 * (vor dem Schließen und vor einem eigenen Wechsel der Adresse).
 */
export function useUngespeichert(aktiv: boolean, fragen: () => void): () => void {
  const frage = useRef(fragen);
  frage.current = fragen;
  const schicht = useRef<Schicht | null>(null);

  // Einmal je Ansicht – ihr Platz im Stapel hängt am Öffnen, nicht am ersten Tastendruck
  useEffect(() => {
    const eigene: Schicht = { aktiv: false, fragen: () => frage.current() };
    schicht.current = eigene;
    schichten.push(eigene);
    return () => {
      schicht.current = null;
      schichten.splice(schichten.indexOf(eigene), 1);
      abgleichen();
    };
  }, []);

  // Im Effekt, nicht beim Zeichnen: Ein `loslassen` gilt, bis sich `aktiv` wieder ändert
  useEffect(() => {
    if (schicht.current) schicht.current.aktiv = aktiv;
    abgleichen();
  }, [aktiv]);

  return useCallback(() => {
    if (schicht.current) schicht.current.aktiv = false;
    abgleichen();
  }, []);
}
