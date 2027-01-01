/**
 * Bindet den Store eines Bereichs an das Projektregister. Nach jeder Änderung
 * des Bestands (und wenn sich das Register ändert) gilt:
 *
 * 1. Was sich im Bereich geändert hat, geht ins Register (`uebertragen`) –
 *    außer nach „Sicherung einspielen“, „Zurücksetzen“ und im
 *    Planlaufmanagement „Gespeicherten Stand übernehmen …“ (`ersetzt()`): Ein
 *    so gewählter Stand ist keine Änderung, die andere Bereiche nachziehen
 *    sollen; dort gilt das Register. Ausnahme ist die Sicherung
 *    (`ersetzt({ archiviert })`, `einspielen`): Für Projekte, die nur dieser
 *    Bereich führt, gilt sie auch im Register, samt dem Archivstand aus der Datei.
 * 2. Unbekanntes trägt der Bereich ins Register ein, und was das Register
 *    Neues kennt, übernimmt er über sein eigenes `mutate()` (`abgleichen`,
 *    Plan → `anwenden`). Als maßgeblich (`vollstaendig`: nicht mehr geführte
 *    Projekte lösen) gilt der Bestand nur beim ersten Abgleich
 *    nach dem Laden und nach `ersetzt()` – so nimmt ein zweites Fenster mit
 *    älterem Bestand nicht zurück, was das erste eben eingetragen hat.
 *
 * Damit ein Fenster seinen Bestand gar nicht erst veraltet hält, lädt der Store
 * ihn nach, wenn ein anderes Fenster ihn speichert (`useFremdeAenderung`), und
 * meldet den nachgeladenen Stand vorher mit `nachgeladen(daten)`. Diesen Stand
 * überträgt und gleicht der Hook nicht ab, er merkt ihn sich nur als
 * Ausgangspunkt für die nächste eigene Änderung: Das andere Fenster hat ihn
 * schon übertragen und abgeglichen. Sein Register-Ereignis kommt als eigenes
 * `storage`-Ereignis, oft erst nach dem Nachladen – bis dahin sieht dieses
 * Fenster den neuen Bestand neben dem alten Register, und ein Abgleich würde
 * Umbenennungen zurücknehmen und gelöschte Personen wieder anlegen. Ändert
 * sich danach das Register, gleicht der Hook mit beiden aktuellen Ständen ab
 * (nicht `vollstaendig`). Folgt kein Register-Ereignis, hat das andere Fenster
 * das Register nicht geändert: Sein Abgleich desselben Bestands mit demselben
 * Register ergab nichts, hier ergäbe er dasselbe; hätte er etwas ergeben, käme
 * der danach gespeicherte Bestand wieder hier an.
 *
 * Der Abgleich ruht, solange der Bereich seinen gespeicherten Stand nicht lesen
 * konnte (`aktiv` = false) oder das Register nicht lesbar ist – im
 * Planlaufmanagement auch, solange hier etwas ungespeichert ist und ein anderes
 * Fenster gespeichert hat (`speicherZustand` `ueberholt`, ebenfalls `aktiv` =
 * false). Der Store lädt dann nicht nach; übernimmt jemand danach den
 * gespeicherten Stand, gleicht der Hook ihn wie nach dem Laden ab.
 *
 * Eine eingespielte Sicherung geht erst ins Register, wenn der Bestand
 * gespeichert ist (`speicherVoll`): Passt sie nicht in den Speicher, gilt nach
 * dem Neuladen wieder der vorige Bestand – stünden ihre Namen und Personen dann
 * schon im Register, überschriebe der Abgleich ihn damit. Solange sie nur im
 * Fenster steht, ruht der Abgleich (`wartend`).
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { abgleichen, einspielen, planLeer, uebertragen, type Plan, type Sicht } from './abgleich';
import { registerAendern, useRegister, useRegisterZustand, type ID, type ProjektBereich } from './register';

export interface AbgleichOptionen<D> {
  bereich: ProjektBereich;
  daten: D;
  /** Nur bei true wird abgeglichen (etwa: Ladezustand des Bereichs „ok“). */
  aktiv: boolean;
  /** Der Bestand passt nicht in den Speicher und steht nur in diesem Fenster (`speicherZustand` des Bereichs `voll`). */
  speicherVoll: boolean;
  sicht: (d: D) => Sicht;
  /** Übernimmt den Plan über das `mutate()` des Bereichs; ändert der Plan nichts, bleibt der Bestand derselbe. */
  anwenden: (plan: Plan) => void;
}

/** Angaben einer Sicherung, die „Alles ersetzen“ einspielt – `archiviert` fehlt, wenn die Datei den Archivstand nicht nennt. */
export interface Eingespielt {
  archiviert?: ID[];
}

export interface RegisterAbgleich<D> {
  /**
   * Vor dem Einspielen, dem Zurücksetzen bzw. „Gespeicherten Stand übernehmen …“ (Planlaufmanagement)
   * melden: Der neue Stand gilt als maßgeblich und wird nicht übertragen. Nur „Alles ersetzen“ mit
   * einer Sicherung nennt dazu `sicherung` (auch leer) – dann gleicht `einspielen` ab.
   */
  ersetzt: (sicherung?: Eingespielt) => void;
  /**
   * Vor dem Nachladen eines Stands melden, den ein anderes Fenster gespeichert
   * hat – mit genau dem Objekt, das danach der Bestand wird.
   */
  nachgeladen: (daten: D) => void;
}

/**
 * Eingespielte Stände, die noch nicht im Register sind. Am Bestand selbst
 * vermerkt: So übersteht der Vermerk einen Wechsel des Bereichs genau dann, wenn
 * auch der Bestand ihn übersteht (`ungespeichertHalten` im Planlaufmanagement).
 */
const wartend = new WeakMap<object, Eingespielt>();

export function useRegisterAbgleich<D extends object>(optionen: AbgleichOptionen<D>): RegisterAbgleich<D> {
  const register = useRegister();
  const zustand = useRegisterZustand();
  const vorher = useRef<D | null>(null);
  // Gemeldet, aber noch nicht als Bestand angekommen
  const ersetzt = useRef<{ sicherung?: Eingespielt } | null>(null);
  const [runde, setRunde] = useState(0);
  // Stand aus einem anderen Fenster, der noch nicht als Bestand angekommen ist
  const fremd = useRef<D | null>(null);
  const erstmals = useRef(true);
  const aktuell = useRef(optionen);
  aktuell.current = optionen;

  useEffect(() => {
    const { bereich, daten, aktiv, speicherVoll, sicht, anwenden } = aktuell.current;
    // Nachgeladen: nur als Ausgangspunkt vermerken (siehe oben). Ein noch
    // offenes `ersetzt()` gilt nicht mehr – der eingespielte Stand ist ersetzt.
    if (fremd.current !== null && daten === fremd.current) {
      fremd.current = null;
      ersetzt.current = null;
      vorher.current = daten;
      return;
    }
    const alt = vorher.current;
    vorher.current = daten;
    const geaendert = alt !== null && alt !== daten;
    const gemeldet = geaendert ? ersetzt.current : null;
    // Eine Sicherung wartet, bis ihr Bestand gespeichert ist; was bis dahin geändert wird, wartet mit. Ob er es
    // ist, sagt `speicherVoll` erst nach diesem Durchgang der Effekte – deshalb in jedem Fall eine Runde.
    const sicherung = gemeldet ? gemeldet.sicherung : (wartend.get(daten) ?? (alt ? wartend.get(alt) : undefined));
    if (sicherung && (gemeldet || speicherVoll || !aktiv || zustand !== 'ok')) {
      wartend.set(daten, sicherung);
      if (gemeldet) {
        ersetzt.current = null;
        setRunde((n) => n + 1);
      }
      return;
    }
    if (!aktiv || zustand !== 'ok') return;
    wartend.delete(daten);
    const eingespielt = !!gemeldet || !!sicherung;
    if (geaendert) ersetzt.current = null;

    const vollstaendig = erstmals.current || eingespielt;
    erstmals.current = false;

    const jetzt = new Date().toISOString();
    const neueSicht = sicht(daten);
    let plan: Plan | null = null;
    registerAendern((r) => {
      const stand = geaendert && !eingespielt ? uebertragen(bereich, sicht(alt as D), neueSicht, r, jetzt) : r;
      const ergebnis = sicherung
        ? einspielen(bereich, neueSicht, r, jetzt, sicherung.archiviert)
        : abgleichen(bereich, neueSicht, stand, jetzt, vollstaendig);
      plan = ergebnis.plan;
      return ergebnis.register;
    });
    const zuTun = plan as Plan | null;
    if (zuTun && !planLeer(zuTun)) anwenden(zuTun);
  }, [optionen.daten, optionen.aktiv, optionen.speicherVoll, register, zustand, runde]);

  const ersetztMelden = useCallback((sicherung?: Eingespielt) => {
    ersetzt.current = { sicherung };
  }, []);
  const nachgeladenMelden = useCallback((daten: D) => {
    fremd.current = daten;
  }, []);
  return { ersetzt: ersetztMelden, nachgeladen: nachgeladenMelden };
}
