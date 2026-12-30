/**
 * Ein Gewerk im freien Text einer Liste – für die Vorschläge des
 * Funktionen-Imports („Planer LST“, „LST-Planer“, „Planer Oberleitung“;
 * `aehnlicheFunktionen` in `domain/funktionErkennen.ts`). Gesucht wird nur nach
 * den Gewerken, die das Projekt führt: nach ihrem Kürzel als ganzem Wort und
 * nach den ausgeschriebenen Namen der mitgelieferten.
 */

/** Ausgeschriebene Namen der mitgelieferten Gewerke, wie Listen sie nennen. */
const LANGNAMEN: Record<string, string[]> = {
  EEA: ['Elektrische Energieanlagen', '50 Hz'],
  KIB: ['Konstruktiver Ingenieurbau', 'Ingenieurbau'],
  LST: ['Leit- und Sicherungstechnik'],
  OB: ['Oberbau'],
  OLA: ['Oberleitungsanlagen', 'Oberleitungsanlage', 'Oberleitung'],
  PT1: ['Leit- und Sicherungstechnik PT1'],
  PT2: ['Leit- und Sicherungstechnik PT2'],
  TK: ['Telekommunikationsanlagen', 'Telekommunikation'],
  VA: ['Verkehrsanlagen', 'Verkehrsanlage'],
};

/** Der Name als ganzes Wort – ohne Groß-/Kleinschreibung, Leerzeichen und Zeilenumbruch gleich. */
const alsWort = (name: string) =>
  new RegExp(
    `(?<![\\p{L}\\p{N}])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+')}(?![\\p{L}\\p{N}])`,
    'giu',
  );

/**
 * Das im Text genannte Gewerk und der übrige Text („Planer LST“ → LST, „Planer“;
 * `rest` ist leer, wenn nur das Gewerk dasteht). `null` ohne Gewerk und bei
 * mehreren („Planer KIB / OLA“) – dann ist keines sicher gemeint.
 */
export function gewerkImText(text: string, gewerke: readonly string[]): { gewerk: string; rest: string } | null {
  // Der längste Name zuerst: „Leit- und Sicherungstechnik PT1“ ist PT1, nicht LST
  const namen = gewerke
    .flatMap((gewerk) => [gewerk, ...(LANGNAMEN[gewerk.toUpperCase()] ?? [])].map((name) => ({ gewerk, name: name.trim() })))
    .filter(({ name }) => name)
    .sort((a, b) => b.name.length - a.name.length);
  const gefunden = new Set<string>();
  let rest = text;
  for (const { gewerk, name } of namen) {
    const ohne = rest.replace(alsWort(name), ' ');
    if (ohne === rest) continue;
    gefunden.add(gewerk);
    rest = ohne;
  }
  if (gefunden.size !== 1) return null;
  // Was am Gewerk hing, geht mit: „LST-Planer“, „Planer (LST)“, „Planer, LST“
  rest = rest
    .replace(/\(\s*\)/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s,;:/–-]+|[\s,;:/–-]+$/g, '');
  return { gewerk: [...gefunden][0], rest };
}
