/**
 * Kurze Bestätigungsmeldungen am unteren Bildschirmrand – steht beim Erscheinen
 * ein Dialog offen, am oberen: Unten lägen sie auf seinen Knöpfen. Klicks gehen
 * durch sie hindurch (`.toast-wrap` in global.css), sie verdecken also nie etwas
 * Bedienbares. Bildschirmleser lesen sie vor (`role="status"`), jede neue für
 * sich (`aria-atomic="false"` – sonst läse er bei zwei gleichzeitigen Meldungen
 * die ältere noch einmal).
 *
 * Die Anzeigezeit beginnt erst, wenn die Meldung zu sehen ist (`Kurzmeldung`:
 * nach dem Zeichnen) – nach einer blockierenden Aktion, etwa einem großen
 * Import, wäre sie sonst schon abgelaufen, bevor die Meldung erscheint. Lange
 * Meldungen stehen länger (`anzeigeDauer`).
 */
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useState } from 'react';
import type { ReactNode } from 'react';

const ToastContext = createContext<(text: string) => void>(() => {});

/** Grundzeit einer kurzen Meldung (ms). */
const GRUNDZEIT = 2600;
/** Bis zu dieser Länge (Zeichen) gilt die Grundzeit. */
const ZEICHEN_OHNE_ZUSCHLAG = 40;
/** Zuschlag je weiteres Zeichen (ms) – etwa die Zeit zum Lesen. */
const ZUSCHLAG_JE_ZEICHEN = 60;
/** Längste Anzeigezeit (ms). */
const HOECHSTZEIT = 10000;

/** Anzeigezeit einer Meldung: Grundzeit plus Zuschlag je Länge, höchstens `HOECHSTZEIT`. */
export function anzeigeDauer(text: string): number {
  return Math.min(GRUNDZEIT + ZUSCHLAG_JE_ZEICHEN * Math.max(0, text.length - ZEICHEN_OHNE_ZUSCHLAG), HOECHSTZEIT);
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<{ id: number; text: string }[]>([]);

  const zeige = useCallback((text: string) => {
    const id = Date.now() + Math.random();
    setItems((alt) => [...alt, { id, text }]);
  }, []);
  // Der Ort steht mit der ersten Meldung fest und gilt, solange eine dasteht: Öffnet oder schließt
  // danach ein Dialog, springt keine. Gefragt wird nach dem Einfügen – ein Dialog, den dieselbe
  // Aktion geschlossen hat, ist dann schon weg
  const [oben, setOben] = useState(false);
  const steht = items.length > 0;
  useLayoutEffect(() => {
    if (steht) setOben(document.querySelector('.overlay [role="dialog"]') !== null);
  }, [steht]);
  const entfernen = useCallback((id: number) => setItems((alt) => alt.filter((i) => i.id !== id)), []);

  return (
    <ToastContext.Provider value={zeige}>
      {children}
      {/* Bildschirmleser lesen neue Meldungen vor, ohne den Fokus zu verschieben */}
      <div className={oben ? 'toast-wrap oben' : 'toast-wrap'} role="status" aria-atomic="false">
        {items.map((i) => (
          <Kurzmeldung key={i.id} id={i.id} text={i.text} onEnde={entfernen} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

/**
 * Eine Meldung. Ihre Zeit läuft ab dem nächsten Bild nach dem Einfügen
 * (`requestAnimationFrame`) – also erst, wenn eine blockierende Aktion vorbei
 * ist und die Meldung gezeichnet wird.
 */
function Kurzmeldung({ id, text, onEnde }: { id: number; text: string; onEnde: (id: number) => void }) {
  useEffect(() => {
    let zeit: number | undefined;
    const bild = window.requestAnimationFrame(() => {
      zeit = window.setTimeout(() => onEnde(id), anzeigeDauer(text));
    });
    return () => {
      window.cancelAnimationFrame(bild);
      if (zeit !== undefined) window.clearTimeout(zeit);
    };
  }, [id, text, onEnde]);
  return <div className="toast">{text}</div>;
}

export function useToast() {
  return useContext(ToastContext);
}
