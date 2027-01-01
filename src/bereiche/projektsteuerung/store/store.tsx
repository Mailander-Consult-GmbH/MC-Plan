/**
 * Datenbestand des Bereichs „Projektsteuerung“. Alle Schreibzugriffe laufen
 * über `mutate()`; danach werden die Teilnehmenden der Protokolle mit der
 * Projektbeteiligtenliste abgeglichen (`teilnehmerNachziehen`) und der
 * Bestand lokal gespeichert. Der Aufbau entspricht dem des
 * Planlaufmanagements, ist davon aber getrennt – gemeinsam ist nur das
 * Projektregister (`src/gemeinsam/`): Projekte und Projektbeteiligte gleicht
 * der Store nach jeder Änderung mit ihm ab (`useRegisterAbgleich`,
 * domain/register.ts). Der Name unter „Angemeldet als“ spiegelt die
 * gemeinsame Anmeldung aller Bereiche (`useBenutzerAbgleich`,
 * src/gemeinsam/benutzer.ts).
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useRegisterAbgleich } from '../../../gemeinsam/useRegisterAbgleich';
import { useFremdeAenderung } from '../../../gemeinsam/useFremdeAenderung';
import { useBenutzerAbgleich } from '../../../gemeinsam/useBenutzerAbgleich';
import {
  folgeprotokoll,
  naechsteNr,
  protokollLoeschen,
  teilnehmerNachziehen,
  werMitziehen,
} from '../domain/protokoll';
import { registerPlanAnwenden, sichtFuerRegister } from '../domain/register';
import { seedDaten } from '../domain/seed';
import { neuesTodo, todoAusAufgabe, todoErledigt } from '../domain/todos';
import { today } from '../../../shared/dates';
import {
  newId,
  type Beteiligter,
  type Einstellungen,
  type Funktion,
  type ID,
  type Logo,
  type Projekt,
  type ProjektsteuerungDaten,
  type Protokoll,
  type Todo,
} from '../domain/types';
import type { Punkt } from '../domain/punkte';
import { SPEICHER_SCHLUESSEL, ladeDaten, speichereDaten, type LadeZustand, type SpeicherZustand } from './storage';

export { newId };

/** Gewerkliste samt `gewerk`, wenn es noch fehlt – alphabetisch; sonst dieselbe Liste. */
function mitGewerk(gewerke: string[], gewerk: string | null | undefined): string[] {
  if (!gewerk || gewerke.some((g) => g.toLowerCase() === gewerk.toLowerCase())) return gewerke;
  return [...gewerke, gewerk].sort((a, b) => a.localeCompare(b, 'de'));
}

/** Lässt Logos von Protokollreihen fallen, die es nicht mehr gibt. */
function reihenLogosBereinigen(d: ProjektsteuerungDaten): ProjektsteuerungDaten {
  const reihen = new Set(d.protokolle.map((p) => p.reiheId));
  const ids = Object.keys(d.reihenLogos);
  if (ids.every((id) => reihen.has(id))) return d;
  return { ...d, reihenLogos: Object.fromEntries(ids.filter((id) => reihen.has(id)).map((id) => [id, d.reihenLogos[id]])) };
}

interface StoreValue {
  data: ProjektsteuerungDaten;
  /** Ergebnis des Ladens; außer bei 'ok' werden Demodaten gezeigt und nichts gespeichert. */
  ladeZustand: LadeZustand;
  /** Ergebnis des letzten Speicherns: 'voll' bzw. 'gesperrt' – nicht gespeichert (Hinweis: components/Hinweisleisten.tsx). */
  speicherZustand: SpeicherZustand;
  /* Einstellungen */
  setEinstellungen: (e: Partial<Einstellungen>) => void;
  /* Gewerke */
  addGewerk: (name: string) => void;
  /** Löscht ein Gewerk samt seiner Funktionen; ob diese noch Personen tragen, prüft die Oberfläche vorher. */
  deleteGewerk: (name: string) => void;
  /* Funktionen (projektübergreifend) */
  /** Legt eine Funktion an – mit ihrer Art (`Funktion.art`); ein Gewerk, das es noch nicht gibt, kommt mit ihr hinzu. */
  addFunktion: (f: Omit<Funktion, 'id'>) => ID;
  /** Ändert eine Funktion; wechselt sie in ein Gewerk, das es noch nicht gibt, kommt es wie bei `addFunktion` hinzu. */
  updateFunktion: (id: ID, patch: Partial<Omit<Funktion, 'id'>>) => void;
  /** Löscht eine Funktion; ob sie noch Projektbeteiligten zugeordnet ist, prüft die Oberfläche vorher. */
  deleteFunktion: (id: ID) => void;
  /* Projekte */
  addProjekt: (p: Omit<Projekt, 'id'>) => ID;
  updateProjekt: (id: ID, patch: Partial<Omit<Projekt, 'id'>>) => void;
  /** Löscht das Projekt mit Beteiligten und Protokollen; Aufgaben der To-Do-Liste bleiben ohne Projekt. */
  deleteProjekt: (id: ID) => void;
  toggleMarkiert: (id: ID) => void;
  /* Projektbeteiligte */
  addBeteiligter: (b: Omit<Beteiligter, 'id'>) => ID;
  updateBeteiligter: (id: ID, patch: Partial<Omit<Beteiligter, 'id' | 'projektId'>>) => void;
  /** Entfernt die Person; in Protokollen bleiben ihre Angaben als Text stehen. */
  deleteBeteiligter: (id: ID) => void;
  /* Protokolle */
  addProtokoll: (p: Protokoll) => void;
  /** Ändert ein Protokoll über eine reine Funktion und vermerkt den Zeitpunkt. */
  updateProtokoll: (id: ID, fn: (p: Protokoll) => Protokoll) => void;
  /**
   * Löscht ein Protokoll; Aufgaben, die es weitergeführt hat, gelten im Vorprotokoll wieder als
   * offen – oder laufen im späteren Protokoll weiter, das sie schon übernommen hat (`protokollLoeschen`).
   */
  deleteProtokoll: (id: ID) => void;
  /** Legt das Folgeprotokoll an (Nummer: höchste der Reihe + 1) und liefert seine Kennung. */
  folgeprotokollAnlegen: (id: ID) => ID | null;
  /** Übernimmt Protokolle (etwa aus dem Protokoll-Tool); gleiche Kennungen werden ersetzt. */
  protokolleUebernehmen: (liste: Protokoll[]) => void;
  /** Eigene Logos einer Protokollreihe; null = wieder die Logos des Projekts. */
  setReihenLogos: (reiheId: ID, logos: Logo[] | null) => void;
  /* Aufgaben aus den Protokollen */
  /** Setzt „erledigt“ an einer Aufgabe – Eintrag oder Ergänzung mit eigener Art. */
  /* Eigene To-Do-Liste */
  /** Nimmt eine Aufgabe auf und liefert ihre Kennung. */
  addTodo: (werte: Pick<Todo, 'text' | 'projektId' | 'termin'> & Partial<Pick<Todo, 'wichtig'>>) => ID;
  updateTodo: (id: ID, patch: Partial<Omit<Todo, 'id' | 'status' | 'erledigtAm'>>) => void;
  /** „Erledigt“ setzen bzw. zurücknehmen; hält den Tag fest. */
  todoErledigen: (id: ID, erledigt: boolean) => void;
  deleteTodo: (id: ID) => void;
  /** Löscht mehrere Aufgaben auf einmal (etwa alle erledigten der Ansicht). */
  todosLoeschen: (ids: ID[]) => void;
  /** Reihenfolge der Karten der To-Do-Liste (Projektkennungen und „ohne“), ganz. */
  todoKartenOrdnen: (reihenfolge: string[]) => void;
  /**
   * Entfernt eine leere Karte der To-Do-Liste bzw. holt sie zurück (`todoKarten.ausgeblendet`) –
   * eine Karte mit Aufgaben in der Ansicht erscheint ohnehin.
   */
  todoKarteEntfernen: (schluessel: string, entfernt: boolean) => void;
  /** Tauscht zwei Aufgaben in der Reihenfolge der Liste (nach oben bzw. unten). */
  todosTauschen: (a: ID, b: ID) => void;
  /** Übernimmt Aufgaben aus einem Protokoll in die To-Do-Liste (ans Ende); liefert ihre Zahl. */
  todosAusProtokoll: (aufgaben: Punkt[]) => number;
  /* Verwaltung */
  /** Sicherung einspielen; `archiviert`: Projekte, die laut Sicherung archiviert sind (ohne Angabe bleibt der Archivstand). */
  ersetzeDaten: (d: ProjektsteuerungDaten, archiviert?: ID[]) => void;
  zuruecksetzen: () => void;
}

const StoreContext = createContext<StoreValue | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [geladen] = useState(ladeDaten);
  const [data, setData] = useState<ProjektsteuerungDaten>(geladen.daten);
  const [ladeZustand, setLadeZustand] = useState<LadeZustand>(geladen.zustand);
  const [speicherZustand, setSpeicherZustand] = useState<SpeicherZustand>('ok');

  // Nach einem Ladefehler bzw. bei einer neueren Fassung bleibt der gespeicherte Stand unberührt
  // Ein aus einem anderen Fenster nachgeladener Stand steht schon im Speicher – nicht zurückschreiben
  const uebernommen = useRef<ProjektsteuerungDaten | null>(null);
  useEffect(() => {
    if (ladeZustand !== 'ok' || data === uebernommen.current) return;
    setSpeicherZustand(speichereDaten(data));
  }, [data, ladeZustand]);

  /** Jede Änderung läuft hierüber – die Funktion muss rein sein. */
  const mutate = useCallback((fn: (d: ProjektsteuerungDaten) => ProjektsteuerungDaten) => {
    setData((alt) => {
      const neu = fn(alt);
      return neu === alt ? alt : teilnehmerNachziehen(neu);
    });
  }, []);

  // Name aus der gemeinsamen Anmeldung aller Bereiche (src/gemeinsam/benutzer.ts)
  useBenutzerAbgleich(
    data,
    (d, b) => d.einstellungen.bearbeiter !== b.name,
    (b) =>
      mutate((d) =>
        d.einstellungen.bearbeiter === b.name ? d : { ...d, einstellungen: { ...d.einstellungen, bearbeiter: b.name } },
      ),
  );

  // Projekte und Beteiligte mit dem Projektregister abgleichen – solange der gespeicherte Stand gelesen werden konnte.
  // Muss nach dem Speichern stehen: Ein anderes Fenster soll erst den Bestand, dann das Register erhalten.
  const { ersetzt, nachgeladen } = useRegisterAbgleich({
    bereich: 'projektsteuerung',
    daten: data,
    aktiv: ladeZustand === 'ok',
    speicherVoll: speicherZustand === 'voll',
    sicht: sichtFuerRegister,
    anwenden: (plan) => mutate((d) => registerPlanAnwenden(d, plan)),
  });

  // Hat ein anderes Fenster den Bestand gespeichert, gilt sein Stand: nachladen,
  // statt ihn mit dem nächsten Speichern zu überschreiben. Das andere Fenster hat
  // ihn schon ins Register übertragen und abgeglichen (`nachgeladen`: hier weder
  // übertragen noch abgleichen, bis sich das Register ändert); er wird nicht
  // zurückgeschrieben (`uebernommen`). Stammt er aus einer neueren Fassung, ruht das Speichern.
  useFremdeAenderung(SPEICHER_SCHLUESSEL, ladeZustand === 'ok', () => {
    const neu = ladeDaten();
    uebernommen.current = neu.daten;
    nachgeladen(neu.daten);
    setLadeZustand(neu.zustand);
    setData(neu.daten);
  });

  // Ändern sich dabei die Teilnehmenden – jemand kommt mit einem schon geführten Kürzel hinzu oder
  // geht –, folgt „Verantwortlich“ den übrigen Personen (`werMitziehen`).
  const protokollAendern = useCallback(
    (id: ID, fn: (p: Protokoll) => Protokoll) =>
      mutate((d) => ({
        ...d,
        protokolle: d.protokolle.map((p) =>
          p.id === id ? { ...werMitziehen(p.teilnehmer, fn(p)), id, geaendert: new Date().toISOString() } : p,
        ),
      })),
    [mutate],
  );

  const value = useMemo<StoreValue>(
    () => ({
      data,
      ladeZustand,
      speicherZustand,
      setEinstellungen: (e) => mutate((d) => ({ ...d, einstellungen: { ...d.einstellungen, ...e } })),

      addGewerk: (name) =>
        mutate((d) =>
          d.gewerke.some((g) => g.toLowerCase() === name.trim().toLowerCase())
            ? d
            : { ...d, gewerke: [...d.gewerke, name.trim()].sort((a, b) => a.localeCompare(b, 'de')) },
        ),
      deleteGewerk: (name) =>
        mutate((d) => {
          const gleich = (g: string | null) => (g ?? '').toLowerCase() === name.toLowerCase();
          const weg = new Set(d.funktionen.filter((f) => gleich(f.gewerk)).map((f) => f.id));
          return {
            ...d,
            gewerke: d.gewerke.filter((g) => !gleich(g)),
            funktionen: d.funktionen.filter((f) => !weg.has(f.id)),
            beteiligte: d.beteiligte.map((b) => (b.funktionId && weg.has(b.funktionId) ? { ...b, funktionId: null } : b)),
          };
        }),

      addFunktion: (f) => {
        const id = newId('fn');
        // Ein Gewerk, das es noch nicht gibt, kommt mit der Funktion hinzu.
        mutate((d) => ({ ...d, gewerke: mitGewerk(d.gewerke, f.gewerk), funktionen: [...d.funktionen, { ...f, id }] }));
        return id;
      },
      updateFunktion: (id, patch) =>
        mutate((d) => {
          if (!d.funktionen.some((f) => f.id === id)) return d;
          return {
            ...d,
            // Ebenso beim Wechsel in ein Gewerk, das es noch nicht gibt – sonst fehlte es bis zum nächsten Laden in der Auswahl
            gewerke: mitGewerk(d.gewerke, patch.gewerk),
            funktionen: d.funktionen.map((f) => (f.id === id ? { ...f, ...patch, id } : f)),
          };
        }),
      deleteFunktion: (id) =>
        mutate((d) => ({
          ...d,
          funktionen: d.funktionen.filter((f) => f.id !== id),
          beteiligte: d.beteiligte.map((b) => (b.funktionId === id ? { ...b, funktionId: null } : b)),
        })),

      addProjekt: (p) => {
        const id = newId('pr');
        mutate((d) => ({ ...d, projekte: [...d.projekte, { ...p, id }] }));
        return id;
      },
      updateProjekt: (id, patch) =>
        mutate((d) => ({ ...d, projekte: d.projekte.map((p) => (p.id === id ? { ...p, ...patch, id } : p)) })),
      deleteProjekt: (id) =>
        mutate((d) =>
          reihenLogosBereinigen({
            ...d,
            projekte: d.projekte.filter((p) => p.id !== id),
            beteiligte: d.beteiligte.filter((b) => b.projektId !== id),
            protokolle: d.protokolle.filter((p) => p.projektId !== id),
            todos: d.todos.map((t) => (t.projektId === id ? { ...t, projektId: null } : t)),
            todoKarten: {
              reihenfolge: d.todoKarten.reihenfolge.filter((k) => k !== id),
              ausgeblendet: d.todoKarten.ausgeblendet.filter((k) => k !== id),
            },
          }),
        ),
      toggleMarkiert: (id) =>
        mutate((d) => ({
          ...d,
          projekte: d.projekte.map((p) => (p.id === id ? { ...p, markiert: !p.markiert } : p)),
        })),

      addBeteiligter: (b) => {
        const id = newId('bt');
        mutate((d) => ({ ...d, beteiligte: [...d.beteiligte, { ...b, id }] }));
        return id;
      },
      updateBeteiligter: (id, patch) =>
        mutate((d) => ({
          ...d,
          beteiligte: d.beteiligte.map((b) => (b.id === id ? { ...b, ...patch, id, projektId: b.projektId } : b)),
        })),
      deleteBeteiligter: (id) => mutate((d) => ({ ...d, beteiligte: d.beteiligte.filter((b) => b.id !== id) })),

      addProtokoll: (p) => mutate((d) => ({ ...d, protokolle: [...d.protokolle, p] })),
      updateProtokoll: protokollAendern,
      deleteProtokoll: (id) =>
        mutate((d) => reihenLogosBereinigen({ ...d, protokolle: protokollLoeschen(d.protokolle, id) })),
      folgeprotokollAnlegen: (id) => {
        if (!data.protokolle.some((p) => p.id === id)) return null;
        // Die Kennung entsteht außerhalb von mutate, damit sie beim doppelten
        // Aufruf im StrictMode dieselbe bleibt.
        const neueId = newId('pt');
        mutate((d) => {
          const quelle = d.protokolle.find((p) => p.id === id);
          if (!quelle) return d;
          const { neu, vorher } = folgeprotokoll(quelle, neueId, naechsteNr(d.protokolle, quelle.reiheId));
          return { ...d, protokolle: [...d.protokolle.map((p) => (p.id === id ? vorher : p)), neu] };
        });
        return neueId;
      },
      protokolleUebernehmen: (liste) =>
        mutate((d) => {
          const ids = new Set(liste.map((p) => p.id));
          return { ...d, protokolle: [...d.protokolle.filter((p) => !ids.has(p.id)), ...liste] };
        }),
      setReihenLogos: (reiheId, logos) =>
        mutate((d) => {
          const { [reiheId]: _alt, ...andere } = d.reihenLogos;
          return { ...d, reihenLogos: logos ? { ...andere, [reiheId]: logos } : andere };
        }),

      addTodo: (werte) => {
        // Kennung und Tag vorab, damit die Änderung im StrictMode rein bleibt.
        const id = newId('td');
        const heute = today();
        mutate((d) => ({ ...d, todos: [...d.todos, neuesTodo(id, werte, heute)] }));
        return id;
      },
      updateTodo: (id, patch) =>
        mutate((d) => ({ ...d, todos: d.todos.map((t) => (t.id === id ? { ...t, ...patch, id } : t)) })),
      todoErledigen: (id, erledigt) => {
        const heute = today();
        mutate((d) => ({ ...d, todos: d.todos.map((t) => (t.id === id ? todoErledigt(t, erledigt, heute) : t)) }));
      },
      deleteTodo: (id) => mutate((d) => ({ ...d, todos: d.todos.filter((t) => t.id !== id) })),
      todoKartenOrdnen: (reihenfolge) =>
        mutate((d) => ({ ...d, todoKarten: { ...d.todoKarten, reihenfolge: [...new Set(reihenfolge)] } })),
      todoKarteEntfernen: (schluessel, entfernt) =>
        mutate((d) => {
          const ohne = d.todoKarten.ausgeblendet.filter((k) => k !== schluessel);
          return { ...d, todoKarten: { ...d.todoKarten, ausgeblendet: entfernt ? [...ohne, schluessel] : ohne } };
        }),
      todosLoeschen: (ids) => {
        const weg = new Set(ids);
        if (weg.size > 0) mutate((d) => ({ ...d, todos: d.todos.filter((t) => !weg.has(t.id)) }));
      },
      todosTauschen: (a, b) =>
        mutate((d) => {
          const i = d.todos.findIndex((t) => t.id === a);
          const j = d.todos.findIndex((t) => t.id === b);
          if (i < 0 || j < 0) return d;
          const todos = [...d.todos];
          [todos[i], todos[j]] = [todos[j], todos[i]];
          return { ...d, todos };
        }),
      todosAusProtokoll: (aufgaben) => {
        // Kennungen und Tag vorab, damit die Änderung im StrictMode rein bleibt.
        const neu = aufgaben.map((a) => todoAusAufgabe(newId('td'), a, today()));
        if (neu.length > 0) mutate((d) => ({ ...d, todos: [...d.todos, ...neu] }));
        return neu.length;
      },

      ersetzeDaten: (d, archiviert) => {
        // Ein Stand aus einer neueren Fassung darf nicht überschrieben werden
        if (ladeZustand === 'neuere_fassung') return;
        ersetzt({ archiviert });
        mutate(() => d);
        setLadeZustand('ok');
      },
      zuruecksetzen: () => {
        if (ladeZustand === 'neuere_fassung') return;
        ersetzt();
        mutate(() => seedDaten());
        setLadeZustand('ok');
      },
    }),
    [data, ladeZustand, speicherZustand, mutate, protokollAendern, ersetzt],
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): StoreValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore außerhalb von StoreProvider');
  return ctx;
}
