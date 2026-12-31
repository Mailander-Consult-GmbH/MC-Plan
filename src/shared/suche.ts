/**
 * Textsuche der Listen – ohne fachlichen Bezug. Die Liste gibt je Zeile die
 * Texte an, in denen gesucht wird; mehrere Wörter grenzen ein: Eine Zeile
 * trifft, wenn jedes Wort irgendwo in ihren Texten steht, gleich in welcher
 * Reihenfolge und ohne Groß-/Kleinschreibung („LST Signallageplan“ wie
 * „Signallageplan LST“).
 *
 * Eine Zahl oder ein einzelnes Zeichen steht als Wort für sich fast überall –
 * „1“ aus „Bauabschnitt 1“ auch in jeder Plannummer mit einer 1. Es gehört
 * deshalb zum Wort davor, wenn beides so nebeneinander in der Liste steht:
 * „Bauabschnitt 1“ trifft weiter genau diesen, „LST 102“ aber auch
 * „NK-LST-SP-102“, weil „LST 102“ so nirgends steht.
 */

/** Leerraum aller Art (auch geschützte Leerzeichen aus Excel) als ein Leerzeichen, alles klein. */
const vereinheitlichen = (text: string) => text.replace(/\s+/g, ' ').trim().toLowerCase();

/** Ein Wort, das für sich wenig sagt: ein einzelnes Zeichen oder etwas, das mit einer Ziffer beginnt. */
const brauchtWortDavor = (wort: string) => wort.length === 1 || /^\d/.test(wort);

/**
 * Die Einträge der Liste, die zur Eingabe passen – stets eine neue Liste in
 * der bisherigen Reihenfolge, ohne Eingabe (auch nur Leerzeichen) alle.
 * `texte` nennt, worin je Eintrag gesucht wird; leere Angaben sind erlaubt.
 */
export function nachSuche<T>(
  liste: readonly T[],
  eingabe: string,
  texte: (eintrag: T) => readonly (string | null | undefined)[],
): T[] {
  const woerter = vereinheitlichen(eingabe).split(' ').filter(Boolean);
  if (woerter.length === 0) return [...liste];
  const zeilen = liste.map((eintrag) => ({ eintrag, text: vereinheitlichen(texte(eintrag).join(' ')) }));
  const gesucht: string[] = [];
  for (const wort of woerter) {
    const mitDavor = `${gesucht[gesucht.length - 1]} ${wort}`;
    if (gesucht.length > 0 && brauchtWortDavor(wort) && zeilen.some((z) => z.text.includes(mitDavor))) {
      gesucht[gesucht.length - 1] = mitDavor;
    } else {
      gesucht.push(wort);
    }
  }
  return zeilen.filter((z) => gesucht.every((g) => z.text.includes(g))).map((z) => z.eintrag);
}
