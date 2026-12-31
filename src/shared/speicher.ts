/**
 * Rohkopien im `localStorage` – fachfrei, für jeden Speicherschlüssel.
 *
 * Eine Rohkopie ist der gespeicherte Text eines Schlüssels, unverändert unter
 * einem Nebenschlüssel abgelegt: `<Schlüssel>.vor-fassung-<n>` vor einer
 * Umstellung auf eine neue Fassung, `<Schlüssel>.vor-einspielen-<Zeitpunkt>`
 * vor dem Einspielen einer Sicherung über einen unlesbaren Stand. Sie bleibt,
 * solange der Speicher reicht: Wird er knapp, gibt sie Platz für den Bestand –
 * gleich, wer sie angelegt hat, denn ein Bereich, der nicht speichern kann,
 * wiegt schwerer als eine fehlende Kopie.
 *
 * Dazu, freiwillig je Schlüssel, zwei Hilfen für den vollen Speicher: wie viel
 * noch hineinpasst (`speicherBelegt`, `speicherFrei`), und ein Merker für den
 * Stand, der sich nicht speichern ließ (`ungespeichertHalten`).
 */

/** Der Speicher des Browsers ist voll. */
export function speicherVoll(err: unknown): boolean {
  if (!(err instanceof DOMException)) return false;
  return err.name === 'QuotaExceededError' || err.name === 'NS_ERROR_DOM_QUOTA_REACHED' || err.code === 22 || err.code === 1014;
}

/** `<Schlüssel>.vor-fassung-<n>` bzw. `<Schlüssel>.vor-einspielen-<ISO-Zeitpunkt>`. */
const ROHKOPIE = /^(.+)\.vor-(?:fassung-(\d+)|einspielen-(\d{4}-\d{2}-\d{2}T[\d:.]+Z))$/;

/**
 * Die Rohkopien in der Reihenfolge, in der sie Platz machen: zuerst die vor
 * einer Umstellung – der umgestellte Stand steht ja im Schlüssel selbst –, die
 * von `schluessel` vor denen anderer; dann die vor dem Einspielen, die älteste
 * zuerst.
 */
export function rohkopienZumRaeumen(schluessel: string): string[] {
  const kopien: { k: string; rang: number; zeit: string }[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    const m = k === null ? null : ROHKOPIE.exec(k);
    if (!k || !m) continue;
    if (m[3] !== undefined) kopien.push({ k, rang: 2, zeit: m[3] });
    else kopien.push({ k, rang: m[1] === schluessel ? 0 : 1, zeit: '' });
  }
  return kopien.sort((a, b) => a.rang - b.rang || a.zeit.localeCompare(b.zeit)).map((x) => x.k);
}

/**
 * Speichert `text` unter `schluessel`, nachdem das am vollen Speicher
 * gescheitert ist: entfernt die Rohkopien einzeln (`rohkopienZumRaeumen`) und
 * versucht es nach jeder erneut – es fallen also nur so viele, wie nötig.
 * Passt der Text auch ohne alle Rohkopien nicht, kommen sie zurück: Dann hilft
 * das Räumen nicht, und die Kopien sollen nicht umsonst verloren sein.
 * Liefert, ob der Text gespeichert ist; wirft, wenn der Speicher aus einem
 * anderen Grund nicht nutzbar ist.
 */
export function nachRaeumenSpeichern(schluessel: string, text: string): boolean {
  const entfernt: [string, string][] = [];
  let gespeichert = false;
  try {
    for (const kopie of rohkopienZumRaeumen(schluessel)) {
      const wert = localStorage.getItem(kopie);
      localStorage.removeItem(kopie);
      if (wert !== null) entfernt.push([kopie, wert]);
      try {
        localStorage.setItem(schluessel, text);
        gespeichert = true;
        return true;
      } catch (err) {
        if (!speicherVoll(err)) throw err;
      }
    }
    return false;
  } finally {
    // Nicht gespeichert: Die geräumten Kopien passen wieder hinein, der Bestand ist ja unverändert
    if (!gespeichert) zurueckstellen(entfernt);
  }
}

function zurueckstellen(kopien: [string, string][]) {
  for (const [k, v] of kopien) {
    try {
      localStorage.setItem(k, v);
    } catch {
      /* passt nicht mehr – dann bleibt sie entfernt */
    }
  }
}

/**
 * Ergebnis von `rohkopieVorEinspielen`: Kopie angelegt, kein lesbarer Stand
 * vorhanden (nichts zu kopieren) oder gescheitert – meist, weil der Speicher
 * nicht reicht.
 */
export type RohkopieErgebnis = 'angelegt' | 'kein-stand' | 'gescheitert';

/**
 * Legt den unter `schluessel` gespeicherten Text unverändert als
 * `<Schlüssel>.vor-einspielen-<Zeitpunkt>` ab (ISO-Zeitpunkt, UTC) – bevor eine
 * Sicherung einen Stand ersetzt, der sich nicht laden ließ.
 */
export function rohkopieVorEinspielen(schluessel: string): RohkopieErgebnis {
  let roh: string | null;
  try {
    roh = localStorage.getItem(schluessel);
  } catch {
    return 'kein-stand';
  }
  if (roh === null) return 'kein-stand';
  try {
    localStorage.setItem(`${schluessel}.vor-einspielen-${new Date().toISOString()}`, roh);
    return 'angelegt';
  } catch {
    return 'gescheitert';
  }
}

/* ------------------------------------------------------------------ */
/* Füllstand                                                           */
/* ------------------------------------------------------------------ */

/**
 * So viele Zeichen (UTF-16) fassen alle Einträge eines Ursprungs zusammen,
 * Schlüssel und Werte gezählt – gemessen in Chromium (Chrome, Edge). Andere
 * Browser können früher voll sein: Der Wert taugt zum Schätzen und Vorwarnen,
 * ob etwas gespeichert ist, sagt allein das Speichern.
 */
export const SPEICHER_GRENZE = 5 * 1024 * 1024;

/**
 * Belegte Zeichen aller Einträge – ohne die Rohkopien, die das Speichern bei
 * Bedarf selbst räumt (`nachRaeumenSpeichern`), und ohne den Eintrag `ohne`
 * (etwa den, der gleich ersetzt wird). 0, wenn der Speicher gesperrt ist.
 */
export function speicherBelegt(ohne?: string): number {
  let belegt = 0;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k === null || k === ohne || ROHKOPIE.test(k)) continue;
      belegt += k.length + (localStorage.getItem(k)?.length ?? 0);
    }
  } catch {
    return 0;
  }
  return belegt;
}

/** Zeichen, die bis zur (geschätzten) Grenze noch frei sind – `ohne` wie bei `speicherBelegt`. */
export function speicherFrei(ohne?: string): number {
  return Math.max(0, SPEICHER_GRENZE - speicherBelegt(ohne));
}

/* ------------------------------------------------------------------ */
/* Nicht gespeicherter Stand                                           */
/* ------------------------------------------------------------------ */

/** Ein Stand, der sich nicht speichern ließ; `ueberholt`: Ein anderes Fenster hat seither gespeichert. */
export interface Ungespeichert<T> {
  stand: T;
  ueberholt: boolean;
}

/**
 * Stände, die sich nicht speichern ließen, je Schlüssel. Sie stehen nur im
 * Arbeitsspeicher dieses Fensters – auch dann noch, wenn die Ansicht, die sie
 * hält, abgebaut ist (Wechsel in einen anderen Bereich). Solange einer hier
 * steht, fragt der Browser vor dem Neuladen und Schließen nach.
 */
const ungespeichert = new Map<string, Ungespeichert<unknown>>();
/** Bis dahin (`performance.now()`) fragt das Verlassen nicht nach – siehe `programmOeffnen`. */
let ohneFrageBis = 0;

const ohneFrage = () => {
  ohneFrageBis = performance.now() + 1000;
};

/** Öffnet sich gerade ein anderes Programm (`programmOeffnen`)? Die Seite bleibt dabei stehen – nichts nachfragen. */
export const oeffnetProgramm = (): boolean => performance.now() < ohneFrageBis;

function vorDemVerlassen(e: BeforeUnloadEvent) {
  if (!oeffnetProgramm()) e.preventDefault();
}

/** Eine E-Mail-Adresse auf der Seite öffnet das E-Mail-Programm, die Seite bleibt stehen – wie `programmOeffnen`. */
function mailAdresseAngeklickt(e: MouseEvent) {
  if (e.target instanceof Element && e.target.closest('a[href^="mailto:"]')) ohneFrage();
}

function anderesFensterSpeichert(e: StorageEvent) {
  const eintrag = e.key === null || e.storageArea !== window.localStorage ? undefined : ungespeichert.get(e.key);
  if (eintrag) eintrag.ueberholt = true;
}

/**
 * Hält den Stand fest, der sich unter `schluessel` nicht speichern ließ – bis
 * er gespeichert oder verworfen ist (`ungespeichertVergessen`). Speichert
 * inzwischen ein anderes Fenster unter dem Schlüssel, gilt der gehaltene Stand
 * als `ueberholt`: Wer ihn dann schriebe, überschriebe das andere Fenster.
 */
export function ungespeichertHalten(schluessel: string, stand: unknown): void {
  if (ungespeichert.size === 0) {
    window.addEventListener('beforeunload', vorDemVerlassen);
    window.addEventListener('storage', anderesFensterSpeichert);
    window.addEventListener('click', mailAdresseAngeklickt, true);
  }
  ungespeichert.set(schluessel, { stand, ueberholt: ungespeichert.get(schluessel)?.ueberholt ?? false });
}

/** Der Stand unter `schluessel` ist gespeichert oder verworfen – ist keiner mehr offen, fragt das Verlassen nicht mehr. */
export function ungespeichertVergessen(schluessel: string): void {
  if (!ungespeichert.delete(schluessel) || ungespeichert.size > 0) return;
  window.removeEventListener('beforeunload', vorDemVerlassen);
  window.removeEventListener('storage', anderesFensterSpeichert);
  window.removeEventListener('click', mailAdresseAngeklickt, true);
}

/** Der Stand, der sich unter `schluessel` nicht speichern ließ – `null`, wenn alles gespeichert ist. */
export function ungespeicherterStand<T>(schluessel: string): Ungespeichert<T> | null {
  return (ungespeichert.get(schluessel) as Ungespeichert<T> | undefined) ?? null;
}

/**
 * Öffnet eine Adresse, die ein anderes Programm übernimmt (`mailto:`). Die
 * Seite bleibt dabei stehen – der Browser fragte sonst trotzdem, ob man sie
 * verlassen will, solange etwas ungespeichert ist.
 */
export function programmOeffnen(adresse: string): void {
  ohneFrage();
  window.location.href = adresse;
}
