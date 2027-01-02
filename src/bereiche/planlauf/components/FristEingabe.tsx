/**
 * Feld für eine Zahl von Tagen: die Frist eines Schritts (Workflow-Editor,
 * „Schritt anpassen“ und „Schritt einfügen“, Terminrechner) und die Vorlaufzeit
 * „Demnächst fällig“ (Einstellungen des Projekts).
 */
import { useState } from 'react';

/** Die Ziffern vor einem Komma oder Punkt – „2,5“ sind 2 Tage, nicht 25. Leer, wo keine stehen. */
export const ganzeTage = (text: string): string => text.split(/[.,]/)[0].replace(/\D/g, '');

/**
 * Gezählt werden ganze Tage (`ganzeTage`) mit höchstens `stellen` Ziffern.
 * Beim Tippen bleibt stehen, was hinter dem Komma kommt – verschwände es, hinge
 * die nächste Ziffer an der Zahl davor; beim Verlassen steht die gelesene Zahl
 * im Feld. Es darf beim Tippen leer sein, ohne auf „0“ zu springen: Leer heißt 0
 * – mit `leerBeimVerlassen` erst, wenn man das Feld verlässt (für ein Feld, das
 * jede Eingabe gleich speichert). Ändert sich der Wert von außen (Rückgängig, das
 * andere Feld derselben Frist), zeigt das Feld ihn.
 */
export function FristEingabe({
  wert,
  onWert,
  label,
  stellen = 3,
  leerBeimVerlassen = false,
}: {
  wert: number;
  onWert: (tage: number) => void;
  label?: string;
  stellen?: number;
  leerBeimVerlassen?: boolean;
}) {
  const [text, setText] = useState(String(wert));
  const wartet = leerBeimVerlassen && ganzeTage(text) === '';
  if (Number(ganzeTage(text)) !== wert && !wartet) setText(String(wert));
  return (
    <input
      className="input"
      inputMode="numeric"
      aria-label={label}
      value={text}
      onChange={(e) => {
        const eingabe = e.target.value;
        // Führende Nullen entfallen („07“ → „7“), leer bleibt leer
        const ziffern = ganzeTage(eingabe).slice(0, stellen).replace(/^0+(?=\d)/, '');
        setText(ziffern + (/[.,]\d*/.exec(eingabe)?.[0] ?? ''));
        if (Number(ziffern) !== wert && !(leerBeimVerlassen && ziffern === '')) onWert(Number(ziffern));
      }}
      onBlur={() => {
        const tage = wartet ? 0 : wert;
        setText(String(tage));
        if (tage !== wert) onWert(tage);
      }}
    />
  );
}
