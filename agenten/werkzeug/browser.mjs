/**
 * Browser-Helfer der Agenten (Tester, Prüfer, Gutachter).
 *
 * Öffnet KaPlan im mitgelieferten Chromium, in einer der vier Darstellungen,
 * die jede Änderung an der Oberfläche bestehen muss (hell, dunkel, 400 px,
 * eingeklappte Seitenleiste), sammelt Fehler der Konsole und legt Belegbilder
 * klein genug für den Tagesbericht ab.
 *
 * Verwendung in einem eigenen Skript (liegt im Arbeitsordner agenten/.arbeit/):
 *
 *   import { oeffnen, beleg } from '/home/user/MC-Plan/agenten/werkzeug/browser.mjs';
 *   const k = await oeffnen({ hash: '#/planlauf' });
 *   await k.seite.getByRole('button', { name: /^Fristen & Erinnerungen/ }).click();   // Menüpunkte sind Knöpfe
 *   await beleg(k.seite, 'agenten/.arbeit/001/fristen.jpg');
 *   console.log(k.fehler);          // Fehler der Konsole und nicht gefangene Ausnahmen
 *   await k.schliessen();
 *
 * Jeder Aufruf von `oeffnen` hat seinen eigenen, leeren `localStorage` – KaPlan
 * zeigt dann die Demodaten. Mehrere Agenten stören sich so nicht.
 */
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

/** Wurzel des Repositorys – Pfade von Belegen dürfen relativ dazu sein. */
export const WURZEL = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

/** Adresse des Entwicklungsservers (`agenten/werkzeug/server.sh start`). */
export const ADRESSE = process.env.KAPLAN_ADRESSE ?? 'http://localhost:5173/';

/** Die vier Darstellungen aus den Designregeln (CLAUDE.md, „Neues bauen“). */
export const DARSTELLUNGEN = {
  hell: {},
  dunkel: { dunkel: true },
  schmal: { breite: 400, hoehe: 860 },
  eingeklappt: { leisteZu: true },
};

/**
 * Öffnet KaPlan.
 *
 * @param {object} o
 * @param {string}  [o.hash]      Adresse in der Anwendung, etwa '#/planlauf/fristen'
 * @param {boolean} [o.dunkel]    dunkles Farbschema
 * @param {number}  [o.breite]    Fensterbreite (Vorgabe 1440; 400 = schmale Ansicht)
 * @param {number}  [o.hoehe]     Fensterhöhe (Vorgabe 900)
 * @param {boolean} [o.leisteZu]  Seitenleiste eingeklappt
 * @param {object}  [o.benutzer]  „Angemeldet als“: { name, email, telefon, anschrift }
 * @param {object}  [o.speicher]  weitere Einträge für den localStorage (Schlüssel → Text),
 *                                gesetzt nur, solange der Schlüssel noch fehlt
 */
export async function oeffnen(o = {}) {
  const { hash = '#/planlauf', dunkel = false, breite = 1440, hoehe = 900, leisteZu = false, benutzer = null, speicher = {} } = o;
  const browser = await chromium.launch();
  const kontext = await browser.newContext({
    viewport: { width: breite, height: hoehe },
    colorScheme: dunkel ? 'dark' : 'light',
    locale: 'de-DE',
    timezoneId: 'Europe/Berlin',
    acceptDownloads: true,
  });

  const vorbelegung = { ...speicher };
  if (leisteZu) vorbelegung['kaplan-seitenleiste.v1'] = 'eingeklappt';
  if (benutzer) {
    vorbelegung['kaplan-benutzer.v1'] = JSON.stringify({ email: '', telefon: '', anschrift: '', farbschema: 'geraet', ...benutzer });
  }
  // Nur setzen, was fehlt – ein Neuladen im Test darf Geändertes nicht zurückstellen.
  await kontext.addInitScript((eintraege) => {
    for (const [schluessel, wert] of Object.entries(eintraege)) {
      if (localStorage.getItem(schluessel) === null) localStorage.setItem(schluessel, wert);
    }
  }, vorbelegung);

  const seite = await kontext.newPage();
  const fehler = [];
  seite.on('pageerror', (e) => fehler.push({ art: 'ausnahme', text: String(e.message ?? e) }));
  seite.on('console', (m) => {
    if (m.type() === 'error') fehler.push({ art: 'konsole', text: m.text() });
  });

  await gehe(seite, hash);
  return { browser, kontext, seite, fehler, schliessen: () => browser.close() };
}

/**
 * Ruft eine Adresse der Anwendung auf und wartet, bis sie gestartet ist.
 * Bereitet Vite beim ersten Aufruf noch Abhängigkeiten auf, wechselt der
 * Notausgang der index.html auf den eingecheckten Build unter app/ (Stand von
 * main!) – dann wird die Adresse noch einmal aufgerufen.
 */
export async function gehe(seite, hash = '#/planlauf') {
  for (let versuch = 0; versuch < 4; versuch++) {
    await seite.goto(ADRESSE + hash, { waitUntil: 'load' });
    // Dieselbe Adresse mit anderem Hash lädt nicht neu – deshalb ausdrücklich neu laden.
    if (versuch === 0) await seite.reload({ waitUntil: 'load' });
    try {
      await seite.waitForSelector('.app, .start', { timeout: 8000 });
    } catch {
      continue;
    }
    if (!new URL(seite.url()).pathname.includes('/app')) return;
  }
  throw new Error(`KaPlan ist unter ${ADRESSE} nicht gestartet (läuft der Server? agenten/werkzeug/server.sh start)`);
}

/**
 * Legt ein Belegbild als JPEG ab – für den Tagesbericht bewusst klein.
 *
 * @param {import('playwright').Page} seite
 * @param {string} datei   Zielpfad (relativ zur Wurzel des Repositorys oder absolut), Endung .jpg
 * @param {object} [o]
 * @param {import('playwright').Locator} [o.ausschnitt]  nur dieses Element (empfohlen: zeigt, worum es geht)
 * @param {boolean} [o.ganzeSeite]  die ganze Seite statt des sichtbaren Fensters
 * @param {number}  [o.qualitaet]   JPEG-Qualität (Vorgabe 60)
 */
export async function beleg(seite, datei, o = {}) {
  const ziel = resolve(WURZEL, datei);
  mkdirSync(dirname(ziel), { recursive: true });
  const optionen = { path: ziel, type: 'jpeg', quality: o.qualitaet ?? 60, scale: 'css', animations: 'disabled' };
  if (o.ausschnitt) await o.ausschnitt.screenshot(optionen);
  else await seite.screenshot({ ...optionen, fullPage: Boolean(o.ganzeSeite) });
  return ziel;
}

/** Liest einen Bestand aus dem localStorage der Seite (als Objekt, `null` wenn leer oder unlesbar). */
export async function bestand(seite, schluessel = 'planlauf-management.data.v1') {
  return seite.evaluate((k) => {
    try {
      return JSON.parse(localStorage.getItem(k) ?? 'null');
    } catch {
      return null;
    }
  }, schluessel);
}

/**
 * Schreibt einen Bestand in den localStorage und lädt neu – ein Wechsel nur im
 * Hash lädt nicht neu, und der laufende Store überschriebe die Änderung.
 */
export async function bestandSetzen(seite, daten, schluessel = 'planlauf-management.data.v1') {
  await seite.evaluate(([k, text]) => localStorage.setItem(k, text), [schluessel, JSON.stringify(daten)]);
  await seite.reload({ waitUntil: 'load' });
  await seite.waitForSelector('.app, .start', { timeout: 8000 });
}
