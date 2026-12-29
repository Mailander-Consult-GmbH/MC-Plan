/**
 * Minimaler Hash-Router des Bereichs – erlaubt Lesezeichen und Vor/Zurück im
 * Browser. Alle Adressen liegen unter dem Bereichspräfix #/planlauf; die Wahl
 * des Bereichs selbst trifft die Shell. Die Adresse eines Planlaufs merkt
 * sich, woher er geöffnet wurde (`LaufHerkunft`).
 */
import { useEffect, useRef, useState } from 'react';
import type { ID } from '../domain/types';

/** Reiter im Projekt; „uebersicht“ ist der Reiter „Planläufe“. */
export type ProjektTab = 'uebersicht' | 'plaene' | 'rollen' | 'ketten' | 'pflichtenheft' | 'einstellungen';

/**
 * Statusfilter der Fristenliste („Fristen & Erinnerungen“) – über die Adresse
 * vorwählbar (`#/planlauf/fristen/ueberfaellig`), so öffnen die Kacheln der
 * Übersicht die Liste mit genau der Menge, die sie zählen.
 */
export type FristFilter = 'alle' | 'ueberfaellig' | 'faellig' | 'geplant';
const FRIST_FILTER: FristFilter[] = ['alle', 'ueberfaellig', 'faellig', 'geplant'];

/**
 * Woher ein Planlauf geöffnet wurde – dorthin führt „Zurück“ im Planlauf:
 * Planliste, Fristenliste oder Übersicht; ohne Angabe der Reiter „Planläufe“
 * des Projekts (so auch frühere Adressen). In der Adresse als
 * `/von/<Herkunft>` hinter dem Planlauf. Die drei Listen stehen nach der
 * Rückkehr so da, wie sie verlassen wurden (`Wechsel`, lib/listenZustand.ts).
 */
export type LaufHerkunft = 'plaene' | 'fristen' | 'dashboard';
const HERKUNFT: LaufHerkunft[] = ['plaene', 'fristen', 'dashboard'];

export type Route =
  | { view: 'dashboard' }
  | { view: 'fristen'; filter?: FristFilter }
  | { view: 'projekte' }
  | { view: 'ketten' }
  | { view: 'rollen' }
  | { view: 'vorlagen' }
  | { view: 'terminrechner' }
  | { view: 'projekt'; projectId: ID; tab: ProjektTab }
  | { view: 'planlauf'; projectId: ID; runId: ID; von?: LaufHerkunft };

const TABS: ProjektTab[] = ['uebersicht', 'plaene', 'rollen', 'ketten', 'pflichtenheft', 'einstellungen'];

/**
 * Frühere Adressen bleiben gültig: „adressbuch“ führt auf „rollen“, die
 * frühere Seite „pakete“ auf die Planliste, in der die Planpakete jetzt stehen.
 */
const ALTE_TABS: Record<string, ProjektTab> = { adressbuch: 'rollen', pakete: 'plaene' };

/** Präfix aller Adressen dieses Bereichs. */
export const PREFIX = 'planlauf';

export function routeToHash(r: Route): string {
  switch (r.view) {
    // Die Übersicht steht unter der Adresse des Bereichs, unter der die Shell ihn öffnet – sonst
    // legte der Klick auf „Übersicht“ einen zweiten Verlaufseintrag für dieselbe Seite an.
    // `#/planlauf/dashboard` bleibt gültig.
    case 'dashboard':
      return `#/${PREFIX}`;
    case 'projekt':
      return `#/${PREFIX}/projekt/${r.projectId}/${r.tab}`;
    case 'planlauf':
      return `#/${PREFIX}/projekt/${r.projectId}/planlauf/${r.runId}${r.von ? `/von/${r.von}` : ''}`;
    // Ohne Filter (bzw. „alle“) bleibt es bei der bisherigen Adresse `#/planlauf/fristen`
    case 'fristen':
      return r.filter && r.filter !== 'alle' ? `#/${PREFIX}/fristen/${r.filter}` : `#/${PREFIX}/fristen`;
    default:
      return `#/${PREFIX}/${r.view}`;
  }
}

export function hashToRoute(hash: string): Route {
  const teile = hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  // Das Bereichspräfix gehört der Shell und wird hier übersprungen.
  if (teile[0] === PREFIX) teile.shift();
  if (teile[0] === 'projekt' && teile[1]) {
    if (teile[2] === 'planlauf' && teile[3]) {
      // Eine unbekannte Herkunft führt zurück in den Reiter „Planläufe“
      const von = teile[4] === 'von' ? HERKUNFT.find((h) => h === teile[5]) : undefined;
      return von ? { view: 'planlauf', projectId: teile[1], runId: teile[3], von } : { view: 'planlauf', projectId: teile[1], runId: teile[3] };
    }
    // Frühere Adressen mit eigenem Planlauf-Reiter führen auf die Planliste
    const gewaehlt = teile[2] === 'planlaeufe' ? 'plaene' : teile[2];
    const tab = (TABS as string[]).includes(gewaehlt ?? '')
      ? (gewaehlt as ProjektTab)
      : (ALTE_TABS[gewaehlt ?? ''] ?? 'uebersicht');
    return { view: 'projekt', projectId: teile[1], tab };
  }
  if (teile[0] === 'fristen') {
    // Ein unbekannter Filter fällt auf die ganze Liste zurück – auch das frühere
    // `wiedervorlage` (Kachel „Heute wiedervorlegen“, entfallen)
    const filter = FRIST_FILTER.find((f) => f === teile[1]);
    return filter && filter !== 'alle' ? { view: 'fristen', filter } : { view: 'fristen' };
  }
  if (teile[0] === 'projekte') return { view: 'projekte' };
  if (teile[0] === 'ketten') return { view: 'ketten' };
  if (teile[0] === 'rollen') return { view: 'rollen' };
  if (teile[0] === 'vorlagen') return { view: 'vorlagen' };
  if (teile[0] === 'terminrechner') return { view: 'terminrechner' };
  return { view: 'dashboard' };
}

/**
 * Wie die aktuelle Seite erreicht wurde, mit der Seite davor: über die
 * Oberfläche (`navigate`), über „Zurück“ im Planlauf (`navigate` mit `zurueck`)
 * oder über den Browser (Zurück, Vor, Adresse von Hand). Danach richtet sich,
 * ob eine Liste wieder so dasteht, wie sie verlassen wurde – nur bei der
 * Rückkehr aus einem Planlauf (lib/listenZustand.ts, `rueckkehrIn`).
 */
export interface Wechsel {
  art: 'start' | 'oberflaeche' | 'zurueck' | 'browser';
  vorher: Route | null;
}

export function useRoute(): [Route, (r: Route, zurueck?: boolean) => void, Wechsel] {
  const [stand, setStand] = useState<{ route: Route; wechsel: Wechsel }>(() => ({
    route: hashToRoute(window.location.hash),
    wechsel: { art: 'start', vorher: null },
  }));
  /** Art des Wechsels, den `navigate` gerade über die Adresse auslöst – der folgende `hashchange` nimmt sie mit. */
  const ausgeloest = useRef<'oberflaeche' | 'zurueck' | null>(null);
  /** Die Adresse, die zuletzt verarbeitet wurde. */
  const adresse = useRef(window.location.hash);

  useEffect(() => {
    const onHash = () => {
      const hash = window.location.hash;
      // Zwei Wechsel unmittelbar nacheinander melden sich beide erst mit der letzten Adresse – der
      // zweite ändert nichts mehr und zählt nicht als eigener Wechsel (sonst wäre `vorher` die Seite selbst)
      if (hash === adresse.current) return;
      adresse.current = hash;
      // Ohne `navigate` davor kam der Wechsel vom Browser
      const art = ausgeloest.current ?? 'browser';
      ausgeloest.current = null;
      const route = hashToRoute(hash);
      setStand((alt) => ({ route, wechsel: { art, vorher: alt.route } }));
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const navigate = (r: Route, zurueck = false) => {
    const art = zurueck ? 'zurueck' : 'oberflaeche';
    const hash = routeToHash(r);
    if (window.location.hash === hash) setStand((alt) => ({ route: r, wechsel: { art, vorher: alt.route } }));
    else {
      ausgeloest.current = art;
      window.location.hash = hash;
    }
  };

  return [stand.route, navigate, stand.wechsel];
}
