/**
 * Angemeldete Person – in allen Bereichen dieselbe („Angemeldet als“).
 *
 * Übergangslösung bis zur Anmeldung über SSO: Die Person gibt ihren Namen
 * ein, freiwillig ihre Kontaktdaten (E-Mail, Telefon, Anschrift), dazu das
 * Farbschema (hell, dunkel oder automatisch nach dem Gerät); ein Kennwort gibt
 * es nicht. Alles liegt unter einem eigenen Schlüssel im Browser und gilt für
 * jeden Bereich. Die Bereiche führen den Namen weiter in ihrem Bestand (etwa
 * für Änderungsprotokolle oder die eigene Funktion im Planlaufmanagement) –
 * als Spiegel: Ihr Store zieht ihn nach jeder Änderung hier nach, geändert
 * wird er nur hier. Ebenso die Kontaktdaten, die bisher allein das
 * Planlaufmanagement spiegelt (in den eigenen Kontakt der markierten Projekte,
 * etwa für das Pflichtenheft). Das Farbschema steht allein hier: Es
 * gehört zum Gerät, nicht zum Bestand, und kommt deshalb auch nicht mit einer
 * Sicherung.
 *
 * Gibt es noch keinen gemeinsamen Stand, übernimmt `laden` einmalig den
 * ersten selbst eingetragenen Namen der Bereiche (Planlaufmanagement,
 * Projektsteuerung, Baubetriebsplanung); ihre Vorgabenamen und die Namen aus
 * ihren Demodaten zählen nicht.
 */
import { useSyncExternalStore } from 'react';

/** Hell oder dunkel: fest gewählt oder – die Vorgabe „Automatisch“ – wie das Gerät eingestellt ist. */
export type Farbschema = 'geraet' | 'hell' | 'dunkel';

export interface Benutzer {
  /** Vor- und Nachname. */
  name: string;
  /** Kontaktdaten, freiwillig – leer, solange niemand sie einträgt (auch in Ständen vor ihrer Einführung). */
  email: string;
  telefon: string;
  /** Mehrzeilig: Straße, PLZ und Ort. */
  anschrift: string;
  /** Helle oder dunkle Darstellung; „geraet“ folgt der Einstellung des Betriebssystems. */
  farbschema: Farbschema;
}

/** Name, solange niemand einen eingetragen hat. */
export const STANDARD_NAME = 'Max Mustermann';

const KEY = 'kaplan-benutzer.v1';

/**
 * Vorname für die Anrede auf dem Startbildschirm: das erste Wort des Namens,
 * ohne vorangestellte Titel („Dr.“, „Dipl.-Ing.“); bei „Nachname, Vorname“
 * das Wort nach dem Komma. Leer, solange niemand einen Namen eingetragen hat
 * (Vorgabe) – dann grüßt der Startbildschirm ohne Namen.
 */
export function vornameVon(name: string): string {
  const n = name.trim();
  if (!n || n === STANDARD_NAME) return '';
  const komma = n.indexOf(',');
  const teil = komma >= 0 && n.slice(komma + 1).trim() ? n.slice(komma + 1) : n;
  const worte = teil.trim().split(/\s+/);
  return worte.find((w) => !w.endsWith('.')) ?? '';
}

type Roh = Record<string, unknown>;
const objekt = (w: unknown): Roh | null => (w && typeof w === 'object' ? (w as Roh) : null);
const text = (w: unknown) => (typeof w === 'string' ? w.trim() : '');
/** Ohne Kontaktdaten – Vorgabe und Stände vor ihrer Einführung. */
const OHNE_KONTAKT = { email: '', telefon: '', anschrift: '' } as const;
const farbschemaVon = (w: unknown): Farbschema => (w === 'hell' || w === 'dunkel' ? w : 'geraet');

/**
 * Frühere Angaben der Bereiche (je Bereich eigenes „Angemeldet als“) mit
 * ihren Vorgabenamen – nur für die einmalige Übernahme. Dazu zählt der Name,
 * den die Demodaten der Projektsteuerung eintragen („Lena Roth“): Ein
 * gespeicherter Demobestand soll niemanden als Demoperson anmelden.
 */
const FRUEHER: { key: string; lesen: (d: Roh) => unknown; vorgaben: string[] }[] = [
  {
    key: 'planlauf-management.data.v1',
    lesen: (d) => objekt(d.bearbeiter)?.name,
    vorgaben: ['Max Mustermann', 'PLM'],
  },
  {
    key: 'projektsteuerung.data.v1',
    lesen: (d) => objekt(d.einstellungen)?.bearbeiter,
    vorgaben: ['Projektsteuerung MIC', 'Lena Roth'],
  },
  {
    key: 'baubetrieb-planung.data.v1',
    lesen: (d) => objekt(d.einstellungen)?.bearbeiter,
    vorgaben: ['Bearbeitung MIC'],
  },
];

/** Erster selbst eingetragener Name eines Bereichs, sonst die Vorgabe. */
function ausFrueherenAngaben(): Benutzer {
  for (const q of FRUEHER) {
    try {
      const roh = localStorage.getItem(q.key);
      const d = roh ? objekt(JSON.parse(roh)) : null;
      if (!d) continue;
      const n = text(q.lesen(d));
      if (n && !q.vorgaben.includes(n)) return { name: n, ...OHNE_KONTAKT, farbschema: 'geraet' };
    } catch {
      /* unlesbarer Bestand – nächster Bereich */
    }
  }
  return { name: STANDARD_NAME, ...OHNE_KONTAKT, farbschema: 'geraet' };
}

function speichern(b: Benutzer): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(b));
  } catch (err) {
    console.warn('„Angemeldet als“ konnte nicht gespeichert werden:', err);
  }
}

function laden(): Benutzer {
  try {
    const roh = localStorage.getItem(KEY);
    const d = roh ? objekt(JSON.parse(roh)) : null;
    // Stände ohne Farbschema (vor dessen Einführung) folgen dem Gerät, ohne Kontaktdaten bleiben diese leer;
    // der frühere Farbmodus entfällt
    if (d) {
      return {
        name: text(d.name) || STANDARD_NAME,
        email: text(d.email),
        telefon: text(d.telefon),
        anschrift: text(d.anschrift),
        farbschema: farbschemaVon(d.farbschema),
      };
    }
  } catch {
    /* unlesbar – wie ohne Stand */
  }
  const neu = ausFrueherenAngaben();
  speichern(neu);
  return neu;
}

/* ------------------------------------------------------------------ */
/* Gemeinsamer Zustand mit Abonnement                                  */
/* ------------------------------------------------------------------ */

let stand: Benutzer | null = null;
const hoerer = new Set<() => void>();

export function benutzerLesen(): Benutzer {
  if (!stand) stand = laden();
  return stand;
}

/**
 * Ändert Name, Kontaktdaten bzw. Farbschema – für alle Bereiche. Ein leerer
 * Name wird zur Vorgabe. Wechselt der Name und nennt der Auftrag keine
 * Kontaktdaten (eine Sicherung der Baubetriebsplanung oder Projektsteuerung
 * mit „Angemeldet als“, der Dialog dort ohne die Felder), gehen die der
 * bisherigen Person nicht mit – sie stünden sonst mit dem neuen Namen im
 * Pflichtenheft.
 */
export function benutzerAendern(patch: Partial<Benutzer>): void {
  const alt = benutzerLesen();
  const name = patch.name !== undefined ? patch.name.trim() || STANDARD_NAME : alt.name;
  const bisher = name === alt.name ? alt : OHNE_KONTAKT;
  const neu: Benutzer = {
    name,
    email: patch.email !== undefined ? patch.email.trim() : bisher.email,
    telefon: patch.telefon !== undefined ? patch.telefon.trim() : bisher.telefon,
    anschrift: patch.anschrift !== undefined ? patch.anschrift.trim() : bisher.anschrift,
    farbschema: patch.farbschema ?? alt.farbschema,
  };
  if ((Object.keys(neu) as (keyof Benutzer)[]).every((k) => neu[k] === alt[k])) return;
  stand = neu;
  speichern(neu);
  hoerer.forEach((h) => h());
}

function abonnieren(h: () => void): () => void {
  hoerer.add(h);
  return () => hoerer.delete(h);
}

// Ein anderes Fenster hat die Anmeldung geändert: neu laden.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key !== KEY || !stand) return;
    stand = null;
    hoerer.forEach((h) => h());
  });
}

/** Medienabfrage für die dunkle Einstellung des Geräts. */
export const GERAET_DUNKEL = '(prefers-color-scheme: dark)';

/** Seitengrund je Schema – für die Farbe der Fensterleiste (`theme-color`). */
export const SEITENGRUND = { hell: '#f2f2f4', dunkel: '#121316' } as const;

/**
 * Ob die Oberfläche dunkel erscheint: fest gewählt oder nach der Einstellung
 * des Geräts. Dieselbe Regel steht als kleines Skript im Kopf der
 * `index.html`, damit die Seite schon vor dem Start der Anwendung richtig
 * erscheint – beide Stellen gemeinsam ändern.
 */
export function istDunkel(farbschema: Farbschema): boolean {
  if (farbschema !== 'geraet') return farbschema === 'dunkel';
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(GERAET_DUNKEL).matches;
}

/** Die angemeldete Person – rendert neu, sobald sie sich ändert. */
export function useBenutzer(): Benutzer {
  return useSyncExternalStore(abonnieren, benutzerLesen, benutzerLesen);
}

/** Kürzel für das Namensfeld: Anfangsbuchstaben von Vor- und Nachname. */
export function initialen(name: string): string {
  const teile = name.trim().split(/\s+/).filter(Boolean);
  if (teile.length === 0) return '?';
  if (teile.length === 1) return teile[0].slice(0, 2).toUpperCase();
  return (teile[0][0] + teile[teile.length - 1][0]).toUpperCase();
}

/** Vor- und Nachname aus dem Namen: das letzte Wort ist der Nachname. */
export function namensTeile(name: string): { vorname: string; nachname: string } {
  const teile = name.trim().split(/\s+/).filter(Boolean);
  if (teile.length < 2) return { vorname: '', nachname: teile[0] ?? '' };
  return { vorname: teile.slice(0, -1).join(' '), nachname: teile[teile.length - 1] };
}
