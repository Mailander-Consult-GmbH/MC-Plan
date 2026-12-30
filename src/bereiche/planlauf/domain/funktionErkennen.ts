/**
 * Erkennen einer Funktion des Projekts aus dem Text einer Liste – für den
 * Funktionen-Import (`pages/projekt/RollenImport.tsx`).
 *
 * Listen der Anwender nennen Funktionen nicht immer so, wie das Projekt sie
 * führt: mit dem Gewerk im Namen („Planprüfer TK“ ohne Spalte „Gewerk“), als
 * Kürzel („PSV KIB“) oder unter einer gleichbedeutenden Bezeichnung
 * („Prüfsachverständiger“, „BVB“ – `FUNKTIONS_SYNONYME` im Funktionskatalog).
 * Sonst entstünde je Zeile eine neue Funktion, die kein Workflow nennt, und die
 * Funktionen, die die Schritte meinen, blieben unbesetzt. Geraten wird nicht:
 * Trägt ein Kürzel mehrere Funktionen, gilt keine davon (`kuerzelMehrdeutig`).
 * Für eine neue Funktion, die kein Workflow nennt, schlägt `aehnlicheFunktionen`
 * vorhandene vor („meinten Sie …?“) – gewählt wird in der Vorschau je Zeile.
 * Nur dort zählt auch ein Gewerk, das irgendwo im Text steht („Planer LST“).
 */
import { funktionenVergleich, kuerzelOhneGewerk, synonymVon, umbenannt } from '../../../gemeinsam/funktionskatalog';
import { gewerkImText } from './gewerkNamen';
import { funktionsName, type Role } from './types';

/** Wie eine Funktion erkannt wurde. */
export type ErkanntWeg = 'genau' | 'frueher' | 'synonym' | 'voll' | 'kuerzel';

export interface Erkannt {
  /** Die gefundene Funktion des Projekts. */
  rolle?: Role;
  /** Bezeichnung der gefundenen Funktion bzw. die, unter der eine neue entstünde (heutige bzw. die des Katalogs). */
  name: string;
  /** Gewerk – das der gefundenen Funktion, sonst das der Zeile. */
  gewerk: string | null;
  weg: ErkanntWeg | null;
  /** Der Text ist das Kürzel mehrerer Funktionen; keine davon wird geraten. */
  kuerzelMehrdeutig: boolean;
  /** Erklärung für die Vorschau (leer bei genauer Übereinstimmung und ohne Fund). */
  hinweis: string;
}

const norm = (s: string | null | undefined) => (s ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
const gleich = (a: string | null | undefined, b: string | null | undefined) => norm(a) === norm(b);

/** Text mit Gewerk in Klammern oder hinter einem Bindestrich („Planprüfer (TK)“, „Planprüfer – TK“) wie „Planprüfer TK“. */
const ohneZeichen = (s: string) =>
  s
    .replace(/[()]/g, ' ')
    .replace(/\s[-–]\s/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/**
 * Die Funktion zu Text und Gewerk einer Zeile – in dieser Reihenfolge:
 *
 * 1. genau: Bezeichnung in genau diesem Gewerk;
 * 2. eine frühere Bezeichnung (`umbenannt`) in diesem Gewerk – führt das
 *    Projekt die frühere selbst noch, gilt sie wörtlich (Schritt 1);
 * 3. eine gleichbedeutende Bezeichnung (`synonymVon`) in diesem Gewerk;
 * 4. die volle Bezeichnung mit dem Gewerk im Text („Planprüfer TK“, auch mit
 *    früherer oder gleichbedeutender Bezeichnung) – nennt die Zeile ein
 *    Gewerk, muss es dasselbe sein; nicht, wenn der Text selbst das Kürzel
 *    mehrerer Funktionen ist („PSV OLA“ – dann gilt Schritt 5);
 * 5. ein eindeutiges Kürzel („PSV KIB“; mit Gewerk der Zeile auch ohne den
 *    Gewerkzusatz, „PSt“ im Gewerk KIB). Tragen es mehrere Funktionen, gilt
 *    ohne Gewerk der Zeile die eine übergreifende darunter, sonst keine.
 *
 * Ohne Fund ist `name` die Bezeichnung einer neuen Funktion: die heutige bzw.
 * die des Katalogs, sonst der Text.
 */
export function funktionErkennen(rollen: readonly Role[], text: string, gewerk: string | null): Erkannt {
  const t = text.trim();
  const keine = (name: string, hinweis = ''): Erkannt => ({ name, gewerk, weg: null, kuerzelMehrdeutig: false, hinweis });
  if (!t) return keine('');
  const finde = (name: string, g: string | null) => rollen.find((r) => gleich(r.name, name) && (r.gewerk ?? '') === (g ?? ''));
  const gefunden = (rolle: Role, weg: ErkanntWeg, hinweis: string): Erkannt => ({
    rolle,
    name: rolle.name,
    gewerk: rolle.gewerk,
    weg,
    kuerzelMehrdeutig: false,
    hinweis,
  });

  const genau = finde(t, gewerk);
  if (genau) return gefunden(genau, 'genau', '');
  const heutige = umbenannt(t, gewerk);
  const frueher = heutige !== t ? finde(heutige, gewerk) : undefined;
  if (frueher) return gefunden(frueher, 'frueher', `„${t}“ heißt jetzt „${heutige}“`);
  const synonym = synonymVon(t);
  const gleichbedeutend = synonym ? finde(synonym, gewerk) : undefined;
  if (gleichbedeutend) return gefunden(gleichbedeutend, 'synonym', `„${t}“ gilt als „${funktionsName(gleichbedeutend)}“`);

  // Die volle Bezeichnung: Text endet auf das Gewerk einer Funktion, davor steht ihre Bezeichnung
  const voll = ohneZeichen(t);
  const mitGewerk = rollen.filter((r) => {
    if (!r.gewerk || (gewerk !== null && !gleich(r.gewerk, gewerk))) return false;
    const ende = ` ${r.gewerk}`.toLowerCase();
    if (!voll.toLowerCase().endsWith(ende)) return false;
    const vorn = voll.slice(0, -ende.length).trim();
    return gleich(r.name, vorn) || gleich(r.name, umbenannt(vorn, r.gewerk)) || gleich(r.name, synonymVon(vorn));
  });
  // Ist der Text selbst das Kürzel mehrerer Funktionen („PSV OLA“: Planprüfer und Planprüfer Erdung), gilt er nicht
  // als volle Bezeichnung – über die gleichbedeutende Bezeichnung („PSV“ = Planprüfer) würde sonst doch geraten
  const kuerzelVieler =
    rollen.filter((r) => r.kuerzel.trim() && gleich(r.kuerzel, t) && (gewerk === null || (r.gewerk ?? '') === gewerk)).length > 1;
  if (mitGewerk.length === 1 && !kuerzelVieler) {
    const r = mitGewerk[0];
    return gefunden(r, 'voll', gewerk ? '' : `„${t}“ erkannt als „${r.name}“ im Gewerk ${r.gewerk}`);
  }

  // Das Kürzel – mit Gewerk der Zeile nur Funktionen dieses Gewerks, dort auch ohne den Gewerkzusatz
  const mitKuerzel = rollen.filter((r) => {
    if (!r.kuerzel.trim()) return false;
    if (gewerk === null) return gleich(r.kuerzel, t);
    return (r.gewerk ?? '') === gewerk && (gleich(r.kuerzel, t) || gleich(kuerzelOhneGewerk(r.kuerzel, r.gewerk), t));
  });
  const uebergreifend = gewerk === null ? mitKuerzel.filter((r) => r.gewerk === null) : [];
  const perKuerzel = mitKuerzel.length === 1 ? mitKuerzel[0] : uebergreifend.length === 1 ? uebergreifend[0] : undefined;
  if (perKuerzel) return gefunden(perKuerzel, 'kuerzel', `Kürzel „${t}“ erkannt als „${funktionsName(perKuerzel)}“`);

  // Keine Funktion: Eine neue entsteht unter der heutigen bzw. der Bezeichnung des Katalogs
  const neu = heutige !== t ? heutige : (synonym ?? t);
  const hinweis =
    heutige !== t
      ? `„${t}“ heißt jetzt „${heutige}“`
      : synonym
        ? `„${t}“ gilt als „${synonym}“`
        : '';
  return { ...keine(neu, hinweis), kuerzelMehrdeutig: mitKuerzel.length > 1 };
}

/* ------------------------------------------------------------------ */

/** Für den Vergleich ähnlicher Bezeichnungen: klein, Umlaute ausgeschrieben, nur Buchstaben, Ziffern und Leerzeichen. */
function vergleichstext(s: string): string {
  return s
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Zahl der Einfüge-, Lösch- und Tauschschritte zwischen zwei Texten (Tippfehler). */
function abstand(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 3) return 99;
  let vorige = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const zeile = [i];
    for (let j = 1; j <= b.length; j++) {
      zeile[j] = Math.min(vorige[j] + 1, zeile[j - 1] + 1, vorige[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    vorige = zeile;
  }
  return vorige[b.length];
}

/**
 * Was für die Vorschläge zählt: Nennt die Zeile kein Gewerk, das im Text
 * genannte („Planer LST“ → „Planer“ im Gewerk LST) – sonst schlüge der Import
 * dieselbe Bezeichnung im alphabetisch ersten Gewerk vor. Steht in der Zelle
 * „Gewerk“ der ausgeschriebene Name („Oberleitung“), ist dieses Gewerk gemeint.
 */
function gemeint(rollen: readonly Role[], text: string, gewerk: string | null): { text: string; gewerk: string | null } {
  const gewerke = [...new Set(rollen.flatMap((r) => (r.gewerk ? [r.gewerk] : [])))];
  if (gewerk === null) {
    const imText = gewerkImText(text, gewerke);
    return imText?.rest ? { text: imText.rest, gewerk: imText.gewerk } : { text, gewerk };
  }
  if (gewerke.includes(gewerk)) return { text, gewerk };
  const inZelle = gewerkImText(gewerk, gewerke);
  return { text, gewerk: inZelle && !inZelle.rest ? inZelle.gewerk : gewerk };
}

/** Die Funktionen mit ihren Punkten, beste zuerst – siehe `aehnlicheFunktionen`; `text` und `gewerk` aus `gemeint`. */
function bewerten(
  rollen: readonly Role[],
  text: string,
  gewerk: string | null,
  kuerzel: string,
  genannt: ReadonlySet<string>,
): { r: Role; punkte: number }[] {
  const t = vergleichstext(ohneZeichen(text));
  if (!t) return [];
  const woerter = t.split(' ').filter((w) => w.length >= 5);
  const synonym = synonymVon(text);
  const bewertet = rollen.map((r) => {
    const name = vergleichstext(r.name);
    let punkte = 0;
    if (kuerzel.trim() && gleich(r.kuerzel, kuerzel)) punkte += 5;
    if (r.kuerzel.trim() && (vergleichstext(r.kuerzel) === t || vergleichstext(kuerzelOhneGewerk(r.kuerzel, r.gewerk)) === t)) punkte += 4;
    if (synonym && gleich(r.name, synonym)) punkte += 4;
    if (name === t || vergleichstext(funktionsName(r)) === t) punkte += 4;
    else if (Math.min(name.length, t.length) >= 4 && (t.includes(name) || name.includes(t))) punkte += 3;
    else if (t.length >= 5 && abstand(name, t) <= 2) punkte += 3;
    else {
      // Enthaltene Wörter – bei langen nur ihr Anfang, so trifft „Erdungsanlagen“ auch „Erdungsprüfer“
      const treffer = woerter.filter((w) => name.includes(w.length > 6 ? w.slice(0, 5) : w)).length;
      punkte += 2 * treffer;
    }
    if (punkte === 0) return { r, punkte };
    // Nennt die Zeile kein Gewerk, steht die übergreifende Funktion vorn
    if (gewerk !== null) punkte += r.gewerk === gewerk ? 2 : r.gewerk === null ? 1 : -2;
    else if (r.gewerk === null) punkte += 2;
    if (genannt.has(norm(r.name))) punkte += 1;
    return { r, punkte };
  });
  const vergleich = funktionenVergleich();
  return bewertet
    .filter((b) => b.punkte >= 3)
    .sort((a, b) => b.punkte - a.punkte || vergleich(a.r, b.r));
}

/**
 * Vorhandene Funktionen, die ein Text vermutlich meint – Vorschläge für eine
 * Zeile, die sonst eine neue Funktion anlegte („meinten Sie …?“). Gewertet
 * werden das Kürzel (auch das der Spalte „Kürzel“), eine gleichbedeutende
 * Bezeichnung, enthaltene Wörter und Tippfehler; Funktionen im Gewerk der
 * Zeile – ohne Gewerk der Zeile in dem, das der Text nennt (`gemeint`), sonst
 * übergreifende – und solche, die ein Workflow nennt (`genannt`, klein
 * geschrieben), stehen vorn. Höchstens `anzahl`, die besten zuerst.
 */
export function aehnlicheFunktionen(
  rollen: readonly Role[],
  text: string,
  gewerk: string | null,
  kuerzel: string,
  genannt: ReadonlySet<string>,
  anzahl = 5,
): Role[] {
  const m = gemeint(rollen, text, gewerk);
  return bewerten(rollen, m.text, m.gewerk, kuerzel, genannt)
    .slice(0, anzahl)
    .map((b) => b.r);
}

/**
 * „meinten Sie …?“ für den Hinweis der Zeile: der beste Vorschlag. Sind die
 * besten dieselbe Bezeichnung in mehreren Gewerken, weil weder Zeile noch Text
 * ein Gewerk nennen („Planer“), nur die Bezeichnung – das Gewerk weiß der
 * Import nicht, und das alphabetisch erste zu nennen führte in die Irre.
 * Leer ohne Vorschlag.
 */
export function vorschlagText(
  rollen: readonly Role[],
  text: string,
  gewerk: string | null,
  kuerzel: string,
  genannt: ReadonlySet<string>,
): string {
  const m = gemeint(rollen, text, gewerk);
  const bewertet = bewerten(rollen, m.text, m.gewerk, kuerzel, genannt);
  if (bewertet.length === 0) return '';
  const beste = bewertet.filter((b) => b.punkte === bewertet[0].punkte).map((b) => b.r);
  const [erste] = beste;
  if (beste.length > 1 && beste.every((r) => gleich(r.name, erste.name)) && !rollen.some((r) => r.gewerk && r.gewerk === m.gewerk)) {
    return `meinten Sie „${erste.name}“? Bitte das Gewerk in der Spalte „Funktion“ wählen`;
  }
  return `meinten Sie „${funktionsName(erste)}“?`;
}
