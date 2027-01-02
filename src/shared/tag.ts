/**
 * Der heutige Tag für die Anzeige: Bleibt ein Fenster über Mitternacht offen,
 * zeigten Ampeln, Zähler und Fristen sonst bis zum nächsten Klick den Stand des
 * Vortags – gezeichnet wird nur, wenn sich etwas ändert.
 *
 * `useHeute` liefert den Tag und lässt neu zeichnen, sobald er wechselt. Jede
 * App.tsx ruft ihn einmal auf; damit zeichnen auch alle Ansichten darunter neu,
 * und wer dort beim Zeichnen nach `today()` fragt, ist auf dem Stand. Wer das
 * Ergebnis merkt (`useMemo`, Zwischenspeicher), führt den Tag bei den
 * Abhängigkeiten auf – sonst bliebe dort der Vortag stehen.
 *
 * Es ändert sich nur die Anzeige: Gespeichert wird nichts, und was offen ist –
 * Dialoge, Eingaben, Auswahl –, bleibt stehen. Hängt schon am Bestand etwas vom
 * Tag ab, rechnet der Store des Bereichs es für die Anzeige nach (im
 * Planlaufmanagement das Soll künftiger Schritte).
 */
import { useSyncExternalStore } from 'react';
import { today, type ISODate } from './dates';

/** Abstand, in dem ein offenes Fenster nachsieht, ob ein neuer Tag begonnen hat. */
const PRUEFABSTAND = 60 * 1000;

/**
 * Sieht regelmäßig nach – und sofort, wenn das Fenster wieder in den
 * Vordergrund kommt: Im Ruhezustand des Rechners stehen die Zeitgeber, im
 * Hintergrund bremst sie der Browser – ein einzelner Zeitgeber bis
 * Mitternacht käme danach zu spät.
 */
function beiTageswechsel(nachsehen: () => void): () => void {
  const zeitgeber = window.setInterval(nachsehen, PRUEFABSTAND);
  document.addEventListener('visibilitychange', nachsehen);
  window.addEventListener('focus', nachsehen);
  return () => {
    window.clearInterval(zeitgeber);
    document.removeEventListener('visibilitychange', nachsehen);
    window.removeEventListener('focus', nachsehen);
  };
}

/** Der heutige Tag; wechselt er, zeichnet die Komponente neu. */
export function useHeute(): ISODate {
  return useSyncExternalStore(beiTageswechsel, today);
}
