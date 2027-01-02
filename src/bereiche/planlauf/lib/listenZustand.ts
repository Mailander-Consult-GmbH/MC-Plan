/**
 * Zustand der Listen, aus denen man einen Planlauf öffnet – Planliste und
 * Reiter „Planläufe“ eines Projekts, „Fristen & Erinnerungen“: Suche, Filter,
 * Gliederung, Sortierung, Auf- und Zugeklapptes, Auswahl und die Stelle der
 * Liste bleiben für die Dauer der Sitzung gemerkt und stehen wieder da, wenn
 * man aus dem Planlauf zurückkommt („Zurück“ im Planlauf, Zurück des Browsers).
 *
 * Wiederhergestellt wird **nur bei dieser Rückkehr** (`rueckkehrIn`). Jeder
 * andere Einstieg – Menü, Reiter, Kachel der Übersicht – beginnt mit der
 * Vorgabe: Die Kacheln öffnen die Fristenliste mit genau der gezählten Menge,
 * ein gemerkter Filter verfälschte sie. Eine Ausnahme gibt es: Findet die Suche
 * unter „Projekte“ einen Plan, öffnet die Kachel die Planliste mit derselben
 * Suche (`planlisteMitSuche`).
 *
 * Der Zustand bleibt Zustand der Ansicht: Er steht nicht in der Adresse, nicht
 * im Bestand und nicht im localStorage, sondern in einer Modulvariablen – ein
 * Neuladen der Seite leert ihn.
 *
 * Der Terminrechner merkt sich seine Eingaben auf demselben Weg (`TERMINRECHNER`,
 * `useImmerGemerkt`), ohne die Bedingung der Rückkehr: Ihn öffnet nur sein
 * Menüpunkt, keine Kachel verspricht dort eine bestimmte Menge.
 */
import { createContext, useContext, useEffect, useState, type Dispatch, type SetStateAction } from 'react';
import type { ID } from '../domain/types';
import type { Route, Wechsel } from './router';

/** Schlüssel der drei Listen – die beiden im Projekt je Projekt. */
export const LISTE = {
  fristen: 'fristen',
  plaene: (projectId: ID) => `plaene/${projectId}`,
  planlaeufe: (projectId: ID) => `planlaeufe/${projectId}`,
};

/** Schlüssel der Eingaben des Terminrechners – keine Liste, die Rückkehr aus einem Planlauf spielt keine Rolle. */
export const TERMINRECHNER = 'terminrechner';

/** Die Liste, die eine Adresse zeigt – `null`, wenn es keine der drei ist. */
export function listeVon(route: Route): string | null {
  if (route.view === 'fristen') return LISTE.fristen;
  if (route.view === 'projekt' && route.tab === 'plaene') return LISTE.plaene(route.projectId);
  if (route.view === 'projekt' && route.tab === 'uebersicht') return LISTE.planlaeufe(route.projectId);
  return null;
}

/** Die Liste, aus der ein Planlauf geöffnet wurde (`LaufHerkunft`) – die Übersicht ist keine. */
export function herkunftsListe(route: Route): string | null {
  if (route.view !== 'planlauf' || route.von === 'dashboard') return null;
  if (route.von === 'fristen') return LISTE.fristen;
  return route.von === 'plaene' ? LISTE.plaene(route.projectId) : LISTE.planlaeufe(route.projectId);
}

/**
 * Rückkehr aus einem Planlauf in die Liste, aus der er geöffnet wurde – über
 * „Zurück“ im Planlauf oder über den Browser: der Schlüssel dieser Liste,
 * sonst `null` (dann beginnt die Liste mit der Vorgabe). Ebenso die Planliste,
 * die die Projektliste mit ihrer Suche vorbelegt hat (`planlisteMitSuche`).
 */
export function rueckkehrIn(route: Route, wechsel: Wechsel): string | null {
  // Ohne Treffer der Suche führt aus der Projektliste nichts unmittelbar in die Planliste
  if (wechsel.art === 'oberflaeche' && wechsel.vorher?.view === 'projekte' && route.view === 'projekt' && route.tab === 'plaene') {
    return listeVon(route);
  }
  if (wechsel.art !== 'zurueck' && wechsel.art !== 'browser') return null;
  const liste = listeVon(route);
  return liste !== null && wechsel.vorher !== null && herkunftsListe(wechsel.vorher) === liste ? liste : null;
}

/**
 * Die Liste, in die gerade aus einem Planlauf zurückgekehrt wurde (`rueckkehrIn`)
 * – setzt `App.tsx` um die Ansichten; gelesen wird sie beim Aufbau der Liste.
 */
export const ListenRueckkehr = createContext<string | null>(null);

/** Ob die Liste mit dem gemerkten Zustand aufgebaut wird (Rückkehr aus einem Planlauf). */
export function useWiederhergestellt(liste: string): boolean {
  return useContext(ListenRueckkehr) === liste;
}

/** Je Liste ihr zuletzt gezeigter Zustand: Feld → Wert. */
const gemerkt = new Map<string, Map<string, unknown>>();

/** Der gemerkte Wert eines Felds – etwa der Statusfilter der Fristenliste für „Zurück“ im Planlauf. */
export function gemerkterWert<T>(liste: string, feld: string): T | undefined {
  return gemerkt.get(liste)?.get(feld) as T | undefined;
}

/**
 * Belegt die Planliste eines Projekts mit dieser Suche vor, alles Übrige steht auf
 * der Vorgabe – unmittelbar bevor die Projektliste sie zu einem gefundenen Plan öffnet.
 */
export function planlisteMitSuche(projectId: ID, suche: string): void {
  gemerkt.set(LISTE.plaene(projectId), new Map([['suche', suche]]));
  stelleVergessen(LISTE.plaene(projectId));
}

/**
 * Wie `useState`, für ein Feld im Zustand einer der drei Listen: Jeder Wert
 * wird gemerkt; aufgebaut wird mit dem gemerkten nur nach der Rückkehr aus
 * einem Planlauf, sonst mit `vorgabe`. Was es nach der Rückkehr nicht mehr
 * gibt (Person ohne Schritt, gelöschter Eintrag), prüft die Liste selbst.
 */
export function useGemerkt<T>(liste: string, feld: string, vorgabe: T | (() => T)): [T, Dispatch<SetStateAction<T>>] {
  return useFeld(liste, feld, vorgabe, useWiederhergestellt(liste));
}

/**
 * Wie `useGemerkt`, aufgebaut aber bei jedem Einstieg mit dem gemerkten Wert –
 * für den Terminrechner (`TERMINRECHNER`).
 */
export function useImmerGemerkt<T>(ansicht: string, feld: string, vorgabe: T | (() => T)): [T, Dispatch<SetStateAction<T>>] {
  return useFeld(ansicht, feld, vorgabe, true);
}

function useFeld<T>(
  liste: string,
  feld: string,
  vorgabe: T | (() => T),
  wiederhergestellt: boolean,
): [T, Dispatch<SetStateAction<T>>] {
  const [wert, setWert] = useState<T>(() => {
    const felder = wiederhergestellt ? gemerkt.get(liste) : undefined;
    if (felder?.has(feld)) return felder.get(feld) as T;
    return typeof vorgabe === 'function' ? (vorgabe as () => T)() : vorgabe;
  });
  useEffect(() => {
    let felder = gemerkt.get(liste);
    if (!felder) {
      felder = new Map();
      gemerkt.set(liste, felder);
    }
    felder.set(feld, wert);
  }, [liste, feld, wert]);
  return [wert, setWert];
}

/** Kennzeichen des Elements, das den Planlauf einer Zeile öffnet – Wert: Schlüssel der Zeile. */
const OEFFNER = 'data-lauf-oeffner';

/** Je Liste die Stelle, an der sie für einen Planlauf verlassen wurde. */
const stellen = new Map<string, { oben: number; oeffner: string | null }>();

/**
 * Beim Öffnen eines Planlaufs aus einer Liste: Rollposition des Inhalts
 * (`.content`) und die Zeile festhalten, deren Öffner den Fokus hat.
 */
export function stelleMerken(liste: string, inhalt: HTMLElement | null): void {
  if (!inhalt) return;
  const aktiv = document.activeElement;
  const oeffner = aktiv instanceof HTMLElement && inhalt.contains(aktiv) ? aktiv.closest(`[${OEFFNER}]`) : null;
  stellen.set(liste, { oben: inhalt.scrollTop, oeffner: oeffner?.getAttribute(OEFFNER) ?? null });
}

/**
 * Bei jedem anderen Einstieg in die Liste gilt die gemerkte Stelle nicht mehr –
 * sie gehört zu dem Zustand, mit dem die Liste verlassen wurde.
 */
export function stelleVergessen(liste: string): void {
  stellen.delete(liste);
}

/**
 * Nach der Rückkehr: an die gemerkte Stelle rollen und der Zeile, die geöffnet
 * wurde, den Fokus geben – so geht es mit der Tastatur dort weiter. Steht sie
 * nicht mehr im Bild (die Liste hat sich geändert), rollt sie hinein.
 */
export function stelleWiederherstellen(liste: string, inhalt: HTMLElement | null): void {
  const stelle = stellen.get(liste);
  if (!inhalt || !stelle) return;
  inhalt.scrollTop = stelle.oben;
  if (!stelle.oeffner) return;
  const oeffner = [...inhalt.querySelectorAll<HTMLElement>(`[${OEFFNER}]`)].find(
    (el) => el.getAttribute(OEFFNER) === stelle.oeffner,
  );
  if (!oeffner) return;
  oeffner.focus({ preventScroll: true });
  const zeile = oeffner.getBoundingClientRect();
  const rahmen = inhalt.getBoundingClientRect();
  if (zeile.bottom <= rahmen.top || zeile.top >= rahmen.bottom) oeffner.scrollIntoView({ block: 'center' });
}
