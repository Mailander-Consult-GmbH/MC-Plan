/**
 * Zentraler Anwendungsstatus. Alle Schreibzugriffe laufen über diesen Store,
 * der den Bestand nach jeder Änderung lokal persistiert, die Termine aller
 * Planläufe neu berechnet und das Änderungsprotokoll der Läufe nachzieht.
 *
 * Jede Benutzeraktion ist genau ein `mutate`; gerechnet wird darin mit dem
 * übergebenen Stand, nie mit der Render-Kopie `data` (die Fachlogik dazu steht
 * in domain/bestand.ts). IDs, die die Oberfläche braucht, entstehen vor
 * `mutate` – im StrictMode läuft die Änderungsfunktion doppelt. Ruft ein Vorgang
 * viele Methoden nacheinander auf (Excel-Importe, Sammelaktionen), fasst
 * `inEinerAenderung` sie zusammen.
 *
 * Projekte und Kontakte gleicht der Store nach jeder Änderung mit dem
 * Projektregister ab (`useRegisterAbgleich`, domain/register.ts) – solange der
 * gespeicherte Stand gelesen werden konnte. Name und Kontaktdaten unter
 * „Angemeldet als“ kommen aus der gemeinsamen Anmeldung aller Bereiche
 * (`useBenutzerAbgleich`, src/gemeinsam/benutzer.ts); `bearbeiter` spiegelt sie.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { flushSync } from 'react-dom';
import {
  abgeschlossenerVerzeichnislauf,
  ersatzlosAbgebrochenerLauf,
  laufUebernehmen,
  planlaufName,
  schritteFuerNeuenLauf,
  vorgaengerLauf,
  zustaendigkeitenNachziehen,
} from '../domain/engine';
import {
  aenderungenAufLauf,
  schrittErgaenzen,
  wiederOeffnen as laufWiederOeffnen,
  type Abschluss,
  type Aenderung,
  type WiederOeffnenArt,
} from '../domain/abschluss';
import type { EinfuegePosition } from '../domain/ablauf';
import {
  abschluesseAnwenden,
  bestandAendern,
  eintraegeAendern,
  eintraegeLoeschen,
  emailVorlageLoeschen,
  funktionAendern,
  funktionLoeschen,
  gewerkLoeschen,
  herausgeloesterPlan,
  kontaktLoeschen,
  kontextFuer,
  laufAendern,
  laufLoeschen,
  paketAnlegen,
  paketZuweisen,
  projektLoeschen,
  sollVorgeben,
  sollZuruecknehmen,
  standardFunktionAendern,
  standardFunktionLoeschen,
  termineAb,
  type AbschlussErgebnis,
  type EintragsPatch,
  type SchrittAbschluss,
  type Vorgang,
  workflowLoeschen,
  workflowsMitAlterBezeichnung,
} from '../domain/bestand';
import { anstehendeBehalten, besetzungAufheben, funktionBesetzen, personErsetzen, type Aufhebung, type Besetzung, type Ersetzung } from '../domain/besetzung';
import { eingangSollAendern, eingangSollSetzen, verzeichnisZuordnen, type EingangSollAenderung } from '../domain/planlisteAktionen';
import { laufVergleiche, neueZustaendigkeiten, zustaendigkeitsText } from '../domain/zustaendigkeitsMeldung';
import { basisplanFestlegen } from '../domain/simulation';
import { laeufeMitAnderenRegeln, mailRegelnUebernehmen } from '../domain/mailRegeln';
import { seedData, standardVorlagen } from '../domain/seed';
import {
  neuesPflichtenheft,
  pflichtenheftAufbereiten,
  pflichtenheftStand,
  type PflichtenheftAngaben,
} from '../domain/pflichtenheft';
import { registerPlanAnwenden, sichtFuerRegister } from '../domain/register';
import { archivierteIds, registerLesen } from '../../../gemeinsam/register';
import { useRegisterAbgleich } from '../../../gemeinsam/useRegisterAbgleich';
import { useFremdeAenderung } from '../../../gemeinsam/useFremdeAenderung';
import { useBenutzerAbgleich } from '../../../gemeinsam/useBenutzerAbgleich';
import type { Benutzer } from '../../../gemeinsam/benutzer';
import { ungespeichertVergessen, ungespeicherterStand } from '../../../shared/speicher';
import {
  SPEICHER_SCHLUESSEL,
  ladeDaten,
  speicherZustandBeimLaden,
  speichereDaten,
  type LadeZustand,
  type SpeicherZustand,
} from './storage';
import { knapperSpeicher, type KnapperSpeicher } from './speicherplatz';
import { formatDate, today } from '../../../shared/dates';
import { useHeute } from '../../../shared/tag';
import { hatEigenenPlanlauf, istAktuellerLauf, laufAbgeloest, neuerIndexVon } from '../domain/types';
import { ausgabeVermerk, laufAenderungenProtokollieren } from '../domain/protokoll';
import type {
  AbbruchArt,
  AppData,
  Bearbeiter,
  Contact,
  EmailTemplate,
  Erinnerung,
  ID,
  ISODate,
  PlanDocument,
  Pflichtenheft,
  PlanRun,
  ProcessTemplate,
  Project,
  Role,
  RunStep,
  Seite,
  StandardRolle,
  VerzugAnteil,
} from '../domain/types';

export function newId(prefix = 'id'): ID {
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
}

/** `protokoll: false` – ohne Änderungsprotokoll und ohne Änderungszeitpunkte (Ersetzen, Zurücksetzen, Abgleich). */
export interface MutateOptionen {
  protokoll?: boolean;
}

/** Zu vermerkende Erinnerung; Zeitpunkt (Vorgabe: jetzt) und Durchlauf (Vorgabe: der laufende) ergänzt der Store. */
export type NeueErinnerung = Omit<Erinnerung, 'zeitpunkt' | 'durchlauf'> & Partial<Pick<Erinnerung, 'zeitpunkt' | 'durchlauf'>>;

interface StoreValue {
  data: AppData;
  /** Außer bei `ok` ließ sich der letzte Stand nicht speichern (Speicher voll bzw. gesperrt, anderes Fenster) – Hinweisleiste. */
  speicherZustand: SpeicherZustand;
  /** Der Speicher des Browsers wird knapp: Füllstand und geschätzter Platz – `null`, solange genug frei ist. */
  speicherKnapp: KnapperSpeicher | null;
  /**
   * Ruft `melden` auf, sobald die Änderungen davor gespeichert sind bzw. feststeht, dass sie es nicht sind
   * (`gespeichert`) – für Erfolgsmeldungen großer Änderungen (components/useErfolgsmeldung.ts).
   */
  nachDemSpeichern: (melden: (gespeichert: boolean) => void) => void;
  /** Versucht es noch einmal – etwa, nachdem in einem anderen Bereich Platz frei geworden ist. */
  erneutSpeichern: () => SpeicherZustand;
  /** Verwirft den hier nicht gespeicherten Stand und lädt den, den ein anderes Fenster gespeichert hat. */
  gespeichertenStandUebernehmen: () => void;
  /** Ergebnis des Ladens; außer bei `ok` wird nicht gespeichert (siehe store/storage.ts). */
  ladeZustand: LadeZustand;
  /* Bearbeiter */
  setBearbeiter: (b: Partial<Bearbeiter>) => void;
  /* Gewerke */
  addGewerk: (name: string) => void;
  /** Löscht ein Gewerk samt seiner Funktionen (Stammdaten und Projekte). */
  deleteGewerk: (name: string) => void;
  /* Projekte */
  addProject: (p: Omit<Project, 'id'>) => ID;
  toggleMarkiert: (id: ID) => void;
  updateProject: (id: ID, patch: Partial<Project>) => void;
  deleteProject: (id: ID) => void;
  /* Pflichtenheft */
  /**
   * Legt das Pflichtenheft des Projekts aus der Vorlage seines
   * Geschäftsbereichs an (nur, wenn es noch keines gibt). `projekt` übernimmt
   * zugleich G-Nummer und Stammdaten (Assistent).
   */
  pflichtenheftAnlegen: (
    projectId: ID,
    angaben?: PflichtenheftAngaben,
    projekt?: Partial<Pick<Project, 'gNummer' | 'stammdaten'>>,
  ) => void;
  /**
   * Vermerkt eine Ausgabe („Als PDF ausgeben“): heute, von der angemeldeten
   * Person, mit den Einträgen für den Änderungsindex; der Stand des
   * Pflichtenhefts gilt danach als ausgegeben. Die erste Ausgabe hat keine
   * Einträge, jede weitere mindestens einen – ohne entsteht keine.
   */
  pflichtenheftAusgeben: (projectId: ID, aenderungen: { stelle: string; text: string }[]) => void;
  /**
   * Nimmt die jüngste Ausgabe zurück (abgebrochener Druck, Fehlklick): Sie
   * entfällt samt ihren Einträgen im Änderungsindex, und der Stand davor gilt
   * wieder – Zählung, „Zuletzt geändert“ und Änderungsindex sind wie vorher.
   * Nur, wenn die Ausgabe ihren vorigen Stand trägt (`standVorher`).
   */
  pflichtenheftAusgabeZuruecknehmen: (projectId: ID) => void;
  /** Ändert das Pflichtenheft auf dem jeweils aktuellen Stand (auch bei verzögertem Speichern). */
  pflichtenheftAendern: (projectId: ID, fn: (ph: Pflichtenheft) => Pflichtenheft) => void;
  /**
   * Löscht das Pflichtenheft des Projekts samt Ausgaben und Änderungsindex;
   * G-Nummer und Stammdaten bleiben am Projekt. Danach lässt sich ein neues erstellen.
   */
  pflichtenheftLoeschen: (projectId: ID) => void;
  /* Funktionen (projektübergreifend) */
  addStandardRolle: (r: Omit<StandardRolle, 'id'>) => ID;
  /**
   * Liefert, was eine Umbenennung mitgezogen hat (siehe standardFunktionAendern): die Zahl der
   * übergreifenden Workflows und die der Projekte, deren Kopie der Funktion jetzt ebenso heißt –
   * dazu die Zahl der Workflows, die weiter die alte Bezeichnung nennen (`workflowsMitAlterBezeichnung`).
   */
  updateStandardRolle: (
    id: ID,
    patch: Partial<StandardRolle>,
  ) => { workflows: number; projekte: number; workflowsMitAlterBezeichnung: number };
  deleteStandardRolle: (id: ID) => void;
  /* Projektfunktionen */
  addRole: (r: Omit<Role, 'id'>) => ID;
  /**
   * Legt mehrere Projektfunktionen in einem Schritt an (ein `mutate`, einmal
   * durchgerechnet) – etwa alle projektübergreifenden beim Anlegen eines
   * Projekts. Liefert die Kennungen in der Reihenfolge von `rollen`.
   */
  addRoles: (rollen: Omit<Role, 'id'>[]) => ID[];
  /**
   * Ändert eine Projektfunktion. Liefert die Zahl der Workflows, die nach einer Umbenennung weiter
   * die alte Bezeichnung nennen, ohne dass das Projekt dafür noch eine Funktion hat (siehe
   * `workflowsMitAlterBezeichnung`) – neue Planläufe daraus hätten für diese Schritte keine Person.
   */
  updateRole: (id: ID, patch: Partial<Role>) => { workflowsMitAlterBezeichnung: number };
  deleteRole: (id: ID) => void;
  /* Kontakte */
  addContact: (c: Omit<Contact, 'id'>) => ID;
  updateContact: (id: ID, patch: Partial<Contact>) => void;
  /** Löscht einen Kontakt; nur offene Schritte verlieren die Person. */
  deleteContact: (id: ID) => void;
  /**
   * Speichert eine Person und gibt ihr wahlweise eine Funktion – in einem Schritt: Wer die Funktion
   * bisher ausfüllte, verliert sie; mit `anstehendeBehalten` bleiben die anstehenden Schritte, die
   * dadurch wechselten, bei der bisherigen Person (siehe domain/besetzung.ts). Liefert die Kennung
   * der Person (bei einer neuen die vergebene).
   */
  funktionBesetzen: (b: Omit<Besetzung, 'neueId'>) => ID;
  /**
   * „Besetzung aufheben“: Die Person verliert die Funktion und bleibt im Projekt; mit
   * `anstehendeBehalten` bleiben die anstehenden Schritte, die sie dadurch verlöre, bei ihr.
   */
  besetzungAufheben: (a: Aufhebung) => void;
  /**
   * „Person ersetzen“: Alle Funktionen einer ausscheidenden Person gehen an eine vorhandene oder
   * neue; die ausscheidende bleibt ohne Funktion im Projekt. Liefert die Kennung der übernehmenden.
   */
  personErsetzen: (e: Omit<Ersetzung, 'neueId'>) => ID;
  /**
   * Lässt die anstehenden Schritte des Projekts, die die Aktionen davor an eine andere Person gäben, bei der
   * bisherigen (`anstehendeBehalten` in domain/besetzung.ts, gegen den Stand vor der Sammlung) – nur als letzte
   * Aktion in `inEinerAenderung`: Allein aufgerufen, gibt es nichts zu behalten.
   */
  anstehendeSchritteBehalten: (projectId: ID) => void;
  /* Dokumente */
  addDocument: (d: Omit<PlanDocument, 'id'>) => ID;
  /**
   * Ändert einen Eintrag. Heißt sein aktueller Planlauf (istAktuellerLauf) danach
   * anders – andere Codierung, ohne Codierung anderer Titel (planlaufName) –,
   * geht dessen Name mit; frühere Läufe behalten ihren. Ein neues Eingang Soll
   * eines Verzeichnisses übernehmen seine mitlaufenden Pläne (eingangSollSetzen),
   * außer denen in `bleiben`. Liefert, wer danach offene Schritte seines Laufs
   * hat, wenn sich das ändert – etwa mit einem anderen Gewerk („2 offene Schritte
   * jetzt bei …“, zustaendigkeitsText); sonst einen leeren Text.
   */
  updateDocument: (id: ID, patch: Partial<PlanDocument>, bleiben?: ReadonlySet<ID>) => string;
  /**
   * Ändert einen Eintrag und berichtigt Name und Index seines aktuellen Planlaufs
   * (istAktuellerLauf) – „Nur berichtigen“ nach einem geänderten Index; der Lauf
   * selbst bleibt, wie er ist. Trat er an die Stelle eines Vorgängers (neuer
   * Index), geht dessen Vermerk „ersetzt durch …“ mit. Ein Schritt im Store.
   * So kommt auch der erste Index an einen Plan, der noch nicht eingegangen ist
   * (`indexNachtragbar` in domain/planlisteImport.ts). `bleiben` und Ergebnis wie
   * bei updateDocument.
   */
  eintragBerichtigen: (id: ID, patch: Partial<PlanDocument>, bleiben?: ReadonlySet<ID>) => string;
  deleteDocument: (id: ID) => void;
  /**
   * Ordnet Einträge einem Planpaket zu (null = keinem). Pläne eines
   * Verzeichnisses folgen ihrem Verzeichnis. Liefert die Zahl der zugeordneten
   * gewählten Einträge (ohne Pläne, deren Verzeichnis nicht gewählt ist).
   */
  dokumentePaketZuweisen: (ids: ID[], paketId: ID | null) => number;
  /** Ändert Gewerk, Planungsphase u. a. mehrerer Einträge zugleich; liefert den Wechsel der Zuständigkeit (wie updateDocument). */
  dokumenteAendern: (ids: ID[], patch: EintragsPatch) => string;
  /**
   * Setzt bzw. verschiebt das Eingang Soll gewählter Einträge, solange der erste
   * Schritt ihres Laufs offen ist (eingangSollAendern). Liefert die Zahl der geänderten.
   */
  dokumenteEingangSoll: (ids: ID[], aenderung: EingangSollAenderung) => number;
  /**
   * Ordnet gewählte Pläne einem Planverzeichnis unter (null = Einzelpläne,
   * verzeichnisZuordnen). Liefert die Zahl der geänderten Pläne und den Wechsel
   * der Zuständigkeit.
   */
  dokumenteVerzeichnis: (ids: ID[], verzeichnisId: ID | null) => { geaendert: number; zustaendigkeit: string };
  /** Löscht mehrere Einträge samt Planläufen (siehe eintraegeLoeschen in domain/bestand.ts). */
  dokumenteLoeschen: (ids: ID[]) => void;
  /** Legt ein Planpaket an und ordnet ihm die gewählten Einträge zu (paketAnlegen). Liefert seine Kennung bzw. null, wenn die Auswahl nichts zuzuordnen enthält. */
  paketAusAuswahl: (name: string, ids: ID[]) => ID | null;
  /* E-Mail-Vorlagen (projektübergreifend) */
  setEmailVorlage: (t: EmailTemplate) => void;
  deleteEmailVorlage: (id: ID) => void;
  /** Holt eine gelöschte mitgelieferte Vorlage zurück (Text wie mitgeliefert) und nimmt ihren Löschvermerk weg. */
  mitgelieferteVorlageWiederherstellen: (id: ID) => void;
  /* Vorlagen */
  addTemplate: (t: Omit<ProcessTemplate, 'id'> & { id?: ID }) => ID;
  updateTemplate: (id: ID, patch: Partial<ProcessTemplate>) => void;
  deleteTemplate: (id: ID) => void;
  /**
   * Trägt die E-Mail-Regeln eines Workflows in seine laufenden Planläufe nach
   * (Schritte gleicher Bezeichnung, Art und Funktion); liefert deren Zahl.
   */
  mailRegelnInLaeufeUebernehmen: (templateId: ID) => number;
  /* Planläufe */
  /** Legt einen Lauf an; ohne Basisplan wird er beim Start festgelegt. */
  addRun: (r: Omit<PlanRun, 'id'>) => ID;
  updateRun: (id: ID, patch: Partial<PlanRun>) => void;
  deleteRun: (id: ID) => void;
  updateStep: (runId: ID, stepId: ID, patch: Partial<RunStep>) => void;
  /** Wendet Änderungen (etwa aus schrittStatusSetzen oder dem Schrittdialog) in einem Schritt an. */
  aenderungenAnwenden: (runId: ID, aenderungen: Aenderung[]) => void;
  /**
   * Schließt einen oder mehrere Schritte ab (Sammel-Erledigen), nacheinander
   * auf dem jeweils aktuellen Stand. Liefert je Eintrag das Ergebnis (gerechnet
   * auf dem angezeigten Stand – Grundlage für Meldung und „E-Mail senden“).
   */
  schritteAbschliessen: (eintraege: SchrittAbschluss[]) => AbschlussErgebnis[];
  /**
   * „Soll vorgeben …“ der Fristenliste: ein Soll von Hand (freiwillig mit Grund)
   * für mehrere offene Schritte in einem Schritt – ein Datum für alle oder je
   * Schritt um Arbeitstage verschoben (`sollVorgeben`). Liefert die Zahl der
   * geänderten Schritte.
   */
  schritteSollVorgeben: (schritte: { runId: ID; stepId: ID }[], aenderung: EingangSollAenderung, grund: string) => number;
  /**
   * „Soll vorgeben …“ der Fristenliste, zweite Möglichkeit: nimmt an den gewählten
   * offenen Schritten das Soll von Hand zurück (`sollZuruecknehmen`) – es wird
   * wieder aus Eingang und Frist gerechnet. Liefert die Zahl der geänderten Schritte.
   */
  schritteSollZuruecknehmen: (schritte: { runId: ID; stepId: ID }[]) => number;
  /** Öffnet einen erledigten Schritt wieder (Korrektur bzw. erneute Bearbeitung ab `eingang`, verursacht durch `oeffnungSeite`). */
  wiederOeffnen: (
    runId: ID,
    stepId: ID,
    modus?: WiederOeffnenArt,
    eingang?: ISODate,
    oeffnungSeite?: Seite,
  ) => Abschluss | null;
  /** Fügt einen Schritt in den laufenden Lauf ein (ID des neuen Schritts vorher erzeugen). */
  schrittImLaufEinfuegen: (runId: ID, nachId: ID | null, neu: RunStep, position?: EinfuegePosition) => Abschluss | null;
  /**
   * Vermerkt am Schritt den heutigen Tag als Tag des Prüfberichts
   * (`RunStep.pruefberichtErstellt`) – der Bericht selbst wird nicht gespeichert.
   */
  pruefberichtVermerken: (runId: ID, stepId: ID) => void;
  /** Vermerkt eine vorbereitete E-Mail am Schritt (Liste der Erinnerungen, letzte Erinnerung). */
  erinnerungVermerken: (runId: ID, stepId: ID, erinnerung: NeueErinnerung) => void;
  /** Wie erinnerungVermerken für mehrere Schritte (Sammel-Erinnern) in einem Schritt. */
  erinnerungenVermerken: (liste: { runId: ID; stepId: ID; erinnerung: NeueErinnerung }[]) => void;
  /** Ordnet den Verzug einer Ausführung (Schritt + Durchlauf, auch früherer Durchläufe) von Hand Seiten zu. */
  verzugZuordnen: (runId: ID, stepId: ID, durchlauf: number, anteile: Pick<VerzugAnteil, 'seite' | 'tage' | 'grund'>[]) => void;
  /** Ursache der Nacharbeit einer Entscheidung (Schritt + Durchlauf). */
  nacharbeitSeiteSetzen: (runId: ID, stepId: ID, durchlauf: number, seite: Seite | null) => void;
  /** Wer eine erneute Bearbeitung verursacht hat (der wieder geöffnete Schritt und der Durchlauf, den das Öffnen beendete). */
  oeffnungSeiteSetzen: (runId: ID, stepId: ID, durchlauf: number, seite: Seite) => void;
  /** Legt den Basisplan neu fest (protokolliert, mit Grund). */
  basisNeuFestlegen: (runId: ID, grund: string) => void;
  /** Bricht einen Lauf mit Begründung ab; er bleibt im Projekt sichtbar. */
  abbrechenRun: (runId: ID, grund: string, art: AbbruchArt, neuerIndex: string | null) => void;
  /**
   * Bricht mehrere laufende aktuelle Planläufe in einem Schritt ersatzlos ab –
   * wie `abbrechenRun` mit der Art „ersatzlos“, mit demselben Grund für alle
   * („Planläufe abbrechen …“ in der Planliste). Andere Läufe bleiben, wie sie
   * sind. Liefert die Zahl der abgebrochenen Läufe.
   */
  laeufeAbbrechen: (runIds: ID[], grund: string) => number;
  /**
   * Neuer Index bzw. neue Ausgabe für den aktuellen Lauf eines Eintrags – in
   * einem Schritt: Ein laufender Lauf endet als „abgebrochen“ (neuer Index), ein
   * abgeschlossener bleibt abgeschlossen mit seinem Ist und erhält den Vermerk
   * „ersetzt durch …“ (Planänderung, `ersetztDurch`); ein ersatzlos
   * abgebrochener Lauf eines Eintrags ohne aktuellen Lauf
   * (`ersatzlosAbgebrochenerLauf`) bleibt, wie er ist. Alle behalten das
   * bisherige Eingang Soll (`eingangSollFest`). Der Eintrag erhält den neuen
   * Index samt dessen Eingang Soll (null: Termine ab dem Start) und – mit
   * `eintrag` – weitere Stammdaten aus dem Eintragsdialog. Der neue Lauf beginnt
   * mit `ablauf` (einem gewählten Workflow), ohne Angabe mit derselben Kette
   * (alle Lauffelder zurückgesetzt); sein Basisplan rechnet schon mit dem neuen
   * Eingang Soll. Bei der neuen Ausgabe eines gebündelten Planverzeichnisses
   * übernehmen seine mitlaufenden Pläne das neue Eingang Soll (außer denen in
   * `eigenesEingangSoll`) und mit `plaene` einen neuen Index; das Protokoll des bisherigen Laufs nennt die Pläne der
   * Ausgabe mit ihrem Index (`ausgabeVermerk`). Liefert die Kennung des neuen Laufs.
   */
  neuerIndexStarten: (runId: ID, neu: NeuerIndex) => ID | null;
  /**
   * Beginnt einen laufenden Planlauf mit einem (anderen) Workflow von vorn:
   * Der bisherige Lauf endet als „neu gestartet“ und bleibt zum Nachschlagen
   * erhalten, ein neuer Lauf mit den übergebenen Schritten tritt an seine
   * Stelle – stets mit dem Start des bisherigen, sein Basisplan mit dem Eingang
   * Soll des Eintrags und den neuen Schritten (`mitBasis`). Das Eingang Soll des
   * Eintrags bleibt; nur ein übergebenes gilt fortan für den Eintrag (es
   * bestimmt den Termin des ersten Schritts) und – bei einem Verzeichnis – für
   * seine mitlaufenden Pläne (eingangSollSetzen). Liefert die Kennung des neuen Laufs.
   */
  planlaufNeuStarten: (
    runId: ID,
    neu: {
      templateId: ID | null;
      templateName: string;
      steps: RunStep[];
      grund: string;
      eingangSoll?: string | null;
    },
  ) => ID | null;
  /* Planverzeichnisse: gebündelt oder Pläne einzeln */
  /**
   * Löst einen Plan aus dem laufenden Lauf seines gebündelten Verzeichnisses
   * heraus. Der Plan übernimmt dessen Stand. Liefert die Kennung des neuen Laufs.
   */
  planHerausloesen: (planId: ID) => ID | null;
  /**
   * Stellt ein Planverzeichnis auf Einzelläufe um. Läuft es bereits, übernimmt
   * jeder Plan ohne eigenen Lauf dessen Stand, und der gebündelte Lauf endet
   * als „aufgeteilt“. Liefert die Zahl der neu entstandenen Läufe.
   */
  verzeichnisAufteilen: (verzeichnisId: ID) => number;
  /**
   * Führt Pläne mit eigenem Lauf wieder im gebündelten Lauf ihres Verzeichnisses
   * zusammen. Läuft das Verzeichnis noch, kehren die Pläne in dessen Lauf
   * zurück; sonst entsteht ein neuer Verzeichnislauf mit Stand und Status von
   * `quelleRunId` – abgeschlossen, wenn es die Quelle ist. Die eigenen Läufe der
   * Pläne enden als „gebündelt“, nicht gewählte Pläne behalten ihren Lauf. Ist
   * der Lauf des Verzeichnisses abgeschlossen (`abgeschlossenerVerzeichnislauf`),
   * ändert sich nichts. Liefert die Kennung des Verzeichnislaufs (sonst null).
   */
  planeBuendeln: (verzeichnisId: ID, planIds: ID[], quelleRunId: ID | null) => ID | null;
  /* Mehrere Aktionen zusammen */
  /**
   * Fasst viele Aktionen eines Vorgangs (Excel-Import, Sammelaktion) zusammen: `tun` ruft die Methoden wie
   * sonst auf, gerechnet, protokolliert und gestempelt wird danach einmal statt je Aufruf – siehe
   * `gesammeltAusfuehren`. Liefert, was `tun` zurückgibt.
   */
  inEinerAenderung: <T>(tun: Sammlung<T>) => T;
  /* Verwaltung */
  /**
   * Ersetzt den ganzen Bestand (Sicherung einspielen) – ohne Protokoll. `archiviert`: Projekte, die
   * laut Sicherung archiviert sind (ohne Angabe bleibt der Archivstand, wie er ist).
   */
  ersetzeDaten: (d: AppData, archiviert?: ID[]) => void;
  /** Übernimmt das Ergebnis eines Abgleichs mit einer Sicherung – ohne Vergleichsprotokoll. */
  datenAbgleichen: (neu: AppData | ((d: AppData) => AppData)) => void;
  zuruecksetzen: () => void;
}

/** Angaben für einen neuen Index bzw. eine neue Ausgabe (siehe neuerIndexStarten). */
export interface NeuerIndex {
  index: string;
  /** Pflicht bei einem laufenden Lauf (Abbruch), sonst Anlass der Änderung – leer = ohne Angabe. */
  grund: string;
  eingangSoll: ISODate | null;
  /** Workflow des neuen Laufs; ohne Angabe dieselben Schritte wie im bisherigen Lauf. */
  ablauf?: { templateId: ID | null; templateName: string; steps: RunStep[] };
  /** Weitere Stammdaten des Eintrags, die mit dem neuen Index gelten (Eintragsdialog). */
  eintrag?: Partial<PlanDocument>;
  /**
   * Neue Ausgabe eines gebündelten Planverzeichnisses: neuer Index je
   * mitlaufendem Plan (Kennung → Index; fehlt oder leer = Index bleibt).
   */
  plaene?: Record<ID, string>;
  /**
   * Mitlaufende Pläne, die bei der neuen Ausgabe ihr Eingang Soll behalten, statt das der Ausgabe zu
   * übernehmen – der Planlisten-Import nennt so die, deren Datum in der Datei steht (wie `bleiben` an
   * updateDocument).
   */
  eigenesEingangSoll?: ReadonlySet<ID>;
}

const StoreContext = createContext<StoreValue | null>(null);

/** Eine Aktion auf dem aktuellen Stand; `vorgang` nennt Zeitpunkt, Bearbeiter und heute. */
export type Aenderer = (d: AppData, vorgang: Vorgang) => AppData;
export type Mutate = (fn: Aenderer, optionen?: MutateOptionen) => void;

/** Die Methoden des Stores ohne Zustände (für Prüfungen auch außerhalb von React nutzbar). */
export type StoreAktionen = Omit<
  StoreValue,
  | 'data'
  | 'speicherZustand'
  | 'speicherKnapp'
  | 'nachDemSpeichern'
  | 'erneutSpeichern'
  | 'gespeichertenStandUebernehmen'
  | 'ladeZustand'
  | 'inEinerAenderung'
  | 'ersetzeDaten'
  | 'zuruecksetzen'
>;

/**
 * Was `inEinerAenderung` ausführt: ruft nur die übergebenen Aktionen auf, nicht die aus `useStore()`, und
 * alles im selben Zug (kein `await`). `zwischenstand()` schließt ab, was bis dahin gesammelt ist: Es wird für
 * sich gerechnet und protokolliert, wie mit einem eigenen `mutate`. Der Abgleich mit einer Sicherung fehlt –
 * er ersetzt den Bestand ohne Protokoll.
 */
export type Sammlung<T> = (aktionen: Omit<StoreAktionen, 'datenAbgleichen'>, zwischenstand: () => void) => T;

/** Vorgang für Vorschauen auf dem angezeigten Stand. */
const vorgangJetzt = (d: AppData): Vorgang => ({ zeitpunkt: new Date().toISOString(), bearbeiter: d.bearbeiter?.name ?? '', heute: today() });

const abbruch = (art: AbbruchArt, grund: string, heute: ISODate) => ({
  status: 'abgebrochen' as const,
  abbruchArt: art,
  abbruchGrund: grund,
  abbruchDatum: heute,
  abbruchNeuerIndex: null,
});

export function StoreProvider({ children }: { children: ReactNode }) {
  const [geladen] = useState(ladeDaten);
  const [data, setData] = useState<AppData>(geladen.daten);
  const [ladeZustand, setLadeZustand] = useState<LadeZustand>(geladen.zustand);
  const [speicherZustand, setSpeicherZustand] = useState<SpeicherZustand>(speicherZustandBeimLaden);
  const [speicherKnapp, setSpeicherKnapp] = useState<KnapperSpeicher | null>(null);

  // Nach einem Ladefehler bzw. bei einer neueren Fassung bleibt der gespeicherte Stand unberührt
  // Ein aus einem anderen Fenster nachgeladener Stand steht schon im Speicher – nicht zurückschreiben
  const uebernommen = useRef<AppData | null>(null);
  useEffect(() => {
    if (ladeZustand !== 'ok' || data === uebernommen.current) return;
    setSpeicherZustand(speichereDaten(data));
  }, [data, ladeZustand]);

  // Nach dem Speichern (auch dem erneuten): Wird der Platz knapp? Gleiches Ergebnis, gleiches Objekt – dann
  // zeichnet nichts neu
  useEffect(() => {
    const neu = ladeZustand === 'ok' ? knapperSpeicher(data) : null;
    setSpeicherKnapp((alt) => (alt && neu && alt.stufe === neu.stufe && alt.planlaeufe === neu.planlaeufe ? alt : neu));
  }, [data, ladeZustand, speicherZustand]);

  // Meldungen, die auf das Speichern warten. `meldungen` stößt den Effekt auch an, wenn die Änderung
  // davor den Bestand nicht berührt hat; er steht nach dem Speichern und sieht dessen Ergebnis.
  const wartend = useRef<((gespeichert: boolean) => void)[]>([]);
  const [meldungen, setMeldungen] = useState(0);
  useEffect(() => {
    const gespeichert = ungespeicherterStand(SPEICHER_SCHLUESSEL) === null;
    for (const melden of wartend.current.splice(0)) melden(gespeichert);
  }, [meldungen]);

  /**
   * Änderung anwenden: danach die eigene Person in ihren Projekten führen
   * (auch nach einem neuen Projekt, einer Markierung oder einer
   * Namensänderung), Zuständigkeiten aus der Besetzung nachziehen (neue oder
   * gewechselte Besetzungen greifen sofort auch in laufenden Planläufen), alle
   * Läufe durchrechnen, das Änderungsprotokoll der Läufe nachziehen und den
   * Änderungszeitpunkt geänderter Objekte setzen (bestandAendern).
   */
  const mutate = useCallback<Mutate>((fn, optionen = {}) => {
    const zeitpunkt = new Date().toISOString();
    const heute = today();
    setData((alt) => bestandAendern(alt, fn, { zeitpunkt, heute, protokoll: optionen.protokoll }, newId));
  }, []);

  // Name und Kontaktdaten aus der gemeinsamen Anmeldung – ohne Änderungsprotokoll
  const weichtVonAnmeldung = (d: AppData, b: Benutzer) =>
    d.bearbeiter.name !== b.name ||
    (d.bearbeiter.email ?? '') !== b.email ||
    (d.bearbeiter.telefon ?? '') !== b.telefon ||
    (d.bearbeiter.anschrift ?? '') !== b.anschrift;
  useBenutzerAbgleich(data, weichtVonAnmeldung, (b) =>
    mutate(
      (d) =>
        weichtVonAnmeldung(d, b)
          ? { ...d, bearbeiter: { ...d.bearbeiter, name: b.name, email: b.email, telefon: b.telefon, anschrift: b.anschrift } }
          : d,
      { protokoll: false },
    ),
  );

  // Projekte und Kontakte mit dem Projektregister abgleichen – solange der gespeicherte Stand gelesen werden konnte.
  // Muss nach dem Speichern stehen: Ein anderes Fenster soll erst den Bestand, dann das Register erhalten.
  // Hat ein anderes Fenster gespeichert, während hier etwas ungespeichert ist, ruht der Abgleich: Der
  // Stand hier ist überholt und trüge ins Register zurück, was dort inzwischen gelöscht oder geändert ist.
  const { ersetzt, nachgeladen } = useRegisterAbgleich({
    bereich: 'planlauf',
    daten: data,
    aktiv: ladeZustand === 'ok' && speicherZustand !== 'ueberholt',
    speicherVoll: speicherZustand === 'voll',
    sicht: sichtFuerRegister,
    anwenden: (plan) => {
      const archiviert = archivierteIds(registerLesen(), 'planlauf');
      mutate((d, v) => registerPlanAnwenden(d, plan, v, newId, archiviert));
    },
  });

  // Hat ein anderes Fenster den Bestand gespeichert, gilt sein Stand: nachladen,
  // statt ihn mit dem nächsten Speichern zu überschreiben. Das andere Fenster hat
  // ihn schon ins Register übertragen und abgeglichen (`nachgeladen`: hier weder
  // übertragen noch abgleichen, bis sich das Register ändert); er wird nicht
  // zurückgeschrieben (`uebernommen`). Stammt er aus einer neueren Fassung, ruht das Speichern.
  // Ausnahme: Hier steht etwas, das sich nicht speichern ließ. Dann bleiben beide Stände, wie sie sind –
  // der eigene im Fenster, der andere gespeichert –, und die Hinweisleiste lässt wählen.
  useFremdeAenderung(SPEICHER_SCHLUESSEL, ladeZustand === 'ok', () => {
    if (ungespeicherterStand(SPEICHER_SCHLUESSEL)) {
      setSpeicherZustand('ueberholt');
      return;
    }
    const neu = ladeDaten();
    uebernommen.current = neu.daten;
    nachgeladen(neu.daten);
    // Sofort zeichnen: Sonst träfe ein Klick im selben Augenblick noch die Ansicht des alten Stands – „übernehmen“ im
    // Excel-Import legte an, was das andere Fenster gerade angelegt hat
    flushSync(() => {
      setLadeZustand(neu.zustand);
      setData(neu.daten);
    });
  });

  // Was die Ansichten sehen: derselbe Bestand mit den Terminen ab heute, auch in einem Fenster, das über Nacht offen
  // blieb. Nur Anzeige – gespeichert, geändert und mit dem Register abgeglichen wird `data`
  const heute = useHeute();
  const anzeige = useMemo(() => termineAb(data, heute), [data, heute]);

  const value = useMemo<StoreValue>(
    () => ({
      data: anzeige,
      speicherZustand,
      speicherKnapp,
      ladeZustand,
      nachDemSpeichern: (melden) => {
        wartend.current.push(melden);
        setMeldungen((n) => n + 1);
      },
      erneutSpeichern: () => {
        const zustand = ladeZustand === 'ok' && speicherZustand !== 'ok' ? speichereDaten(data) : speicherZustand;
        setSpeicherZustand(zustand);
        return zustand;
      },
      gespeichertenStandUebernehmen: () => {
        ungespeichertVergessen(SPEICHER_SCHLUESSEL);
        const neu = ladeDaten();
        uebernommen.current = neu.daten;
        // Wie nach dem Neuladen der Seite: Der Stand gilt als maßgeblich und wird nicht übertragen. Das
        // Register-Ereignis des anderen Fensters ist längst da, und solange der Abgleich ruhte, kann sich
        // das Register auch aus einem anderen Bereich geändert haben (deshalb nicht `nachgeladen`).
        ersetzt();
        setLadeZustand(neu.zustand);
        setData(neu.daten);
        setSpeicherZustand('ok');
      },
      ...storeAktionen(data, mutate),
      inEinerAenderung: (tun) => gesammeltAusfuehren(data, mutate, tun),
      ersetzeDaten: (d, archiviert) => {
        // Ein Stand aus einer neueren Fassung oder aus einem anderen Fenster darf nicht überschrieben werden
        if (ladeZustand === 'neuere_fassung' || speicherZustand === 'ueberholt') return;
        ersetzt({ archiviert });
        mutate(() => d, { protokoll: false });
        setLadeZustand('ok');
      },
      zuruecksetzen: () => {
        if (ladeZustand === 'neuere_fassung' || speicherZustand === 'ueberholt') return;
        ersetzt();
        // Persönliche Einstellungen bleiben erhalten („Angemeldet als“ samt E-Mail-Nachfrage).
        mutate((alt) => ({ ...seedData(), bearbeiter: alt.bearbeiter }), { protokoll: false });
        setLadeZustand('ok');
      },
    }),
    [data, anzeige, mutate, speicherZustand, speicherKnapp, ladeZustand, ersetzt],
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

/**
 * Führt mehrere Aktionen als eine Änderung aus (`inEinerAenderung`). Einzeln aufgerufen, zieht jede das
 * Abgeleitete des ganzen Bestands nach (`bestandAendern`: Zuständigkeiten, Termine aller Läufe, Protokoll) –
 * bei einem Import mit Hunderten Zeilen blockierte das die Seite. Hier sammelt `mutate` die
 * Änderungsfunktionen nur; danach laufen sie in ihrer Reihenfolge, jede auf dem Ergebnis der vorigen, in
 * einem `mutate` – mit `zwischenstand()` in einem je Abschnitt, alle in einem Zug (ein Speichern).
 *
 * * **Aufeinander aufbauen:** Eine Änderungsfunktion sieht, was die früheren geändert haben, noch nicht aber
 *   das Nachgezogene (Termine, Personen aus der Besetzung). Was eine Methode schon beim Aufruf nachsieht oder
 *   zurückgibt, rechnet sie auf `data`, dem Stand vor der Sammlung – wie bei mehreren Aufrufen in einem
 *   Ereignis: `neuerIndexStarten` etwa kennt einen eben mit `addRun` angelegten Lauf nicht (null). Die Kennung
 *   eines neuen Objekts darf dagegen jede spätere Aktion nennen.
 * * **Protokoll:** Verglichen wird der Stand vor dem Abschnitt mit dem danach. Ändert eine Aktion etwas an
 *   einem Lauf oder seinem Eintrag, das eine frühere derselben Sammlung angelegt oder geändert hat, und soll
 *   das eigens im Änderungsprotokoll stehen, gehört `zwischenstand()` dazwischen.
 * * **Ganz oder gar nicht:** Wirft `tun` einen Fehler, ist nichts geändert – ausgeführt wird erst danach.
 * * **Nicht schachteln:** Die übergebenen Aktionen enthalten `inEinerAenderung` nicht.
 * * Eine Aktion ohne Protokoll (`protokoll: false`) lässt sich nicht sammeln – die Option gilt für das ganze
 *   `mutate` –, eine nach dem Ende von `tun` ginge verloren: Beides ist ein Fehler.
 * * Kennungen entstehen wie sonst vor der Änderungsfunktion (im StrictMode läuft sie doppelt).
 */
export function gesammeltAusfuehren<T>(data: AppData, mutate: Mutate, tun: Sammlung<T>): T {
  const abschnitte: Aenderer[][] = [[]];
  let offen = true;
  const sammeln: Mutate = (fn, optionen) => {
    if (!offen) throw new Error('Aktion nach dem Ende der gesammelten Änderung aufgerufen.');
    if (optionen?.protokoll === false) throw new Error('Eine Aktion ohne Änderungsprotokoll lässt sich nicht sammeln.');
    abschnitte[abschnitte.length - 1].push(fn);
  };
  let ergebnis: T;
  try {
    ergebnis = tun(storeAktionen(data, sammeln), () => {
      abschnitte.push([]);
    });
  } finally {
    offen = false;
  }
  for (const folge of abschnitte) {
    if (folge.length > 0) mutate((d, v) => folge.reduce((stand, fn) => fn(stand, v), d));
  }
  return ergebnis;
}

/**
 * Die Methoden des Stores auf dem Stand `data`. Jede Methode ist genau ein
 * `mutate`; Rückgabewerte für die Oberfläche (etwa das Ergebnis eines
 * Abschlusses) werden zusätzlich auf `data` gerechnet.
 */
export function storeAktionen(data: AppData, mutate: Mutate): StoreAktionen {
  const upd = <T extends { id: ID }>(list: T[], id: ID, patch: Partial<T>) =>
    list.map((x) => (x.id === id ? { ...x, ...patch } : x));

  /** Ändert einen Eintrag; sein Eingang Soll über eingangSollSetzen, damit mitlaufende Pläne eines Verzeichnisses mitgehen. */
  const eintragAendern = (eintraege: PlanDocument[], id: ID, patch: Partial<PlanDocument>, bleiben?: ReadonlySet<ID>) => {
    if (!('eingangSoll' in patch)) return upd(eintraege, id, patch);
    const { eingangSoll, ...rest } = patch;
    return eingangSollSetzen(upd(eintraege, id, rest), id, eingangSoll ?? null, bleiben);
  };

  /** Rechnet eine Aktion zuerst auf dem angezeigten Stand (Ergebnis für die Oberfläche), dann im Store. */
  const mitErgebnis = <E,>(aktion: (d: AppData, v: Vorgang) => { daten: AppData; ergebnis: E }): E => {
    const { ergebnis } = aktion(data, vorgangJetzt(data));
    mutate((d, v) => aktion(d, v).daten);
    return ergebnis;
  };

  /**
   * Führt eine Änderung aus und sagt, wer danach welche offenen Schritte hat
   * (zustaendigkeitsText) – gerechnet auf dem aktuellen Stand wie mitErgebnis.
   */
  const mitZustaendigkeit = (aktion: (d: AppData, v: Vorgang) => AppData): string => {
    const nachher = zustaendigkeitenNachziehen(aktion(data, vorgangJetzt(data)));
    mutate(aktion);
    return zustaendigkeitsText(neueZustaendigkeiten(laufVergleiche(data, nachher)), data.contacts);
  };

  /** Ändert einen Schritt des laufenden Durchlaufs bzw. einen früheren Durchlauf (Historie). */
  const durchlaufAendern = (
    runId: ID,
    stepId: ID,
    durchlauf: number,
    aktuell: (s: RunStep) => RunStep,
    frueher: (h: RunStep['historie'][number]) => RunStep['historie'][number],
  ) =>
    mutate((d) =>
      laufAendern(d, runId, (r) => ({
        ...r,
        steps: r.steps.map((s) => {
          if (s.id !== stepId) return s;
          if ((s.durchlauf ?? 1) === durchlauf) return aktuell(s);
          return { ...s, historie: s.historie.map((h) => (h.durchlauf === durchlauf ? frueher(h) : h)) };
        }),
      })),
    );

  /** Erinnerungen an Schritten vermerken. */
  const erinnerungenAnwenden = (d: AppData, v: Vorgang, liste: { runId: ID; stepId: ID; erinnerung: NeueErinnerung }[]) =>
    liste.reduce(
      (stand, { runId, stepId, erinnerung }) =>
        laufAendern(stand, runId, (r) => ({
          ...r,
          steps: r.steps.map((s) => {
            if (s.id !== stepId) return s;
            const e: Erinnerung = { ...erinnerung, zeitpunkt: erinnerung.zeitpunkt ?? v.zeitpunkt, durchlauf: erinnerung.durchlauf ?? s.durchlauf };
            return { ...s, erinnerungen: [...(s.erinnerungen ?? []), e], letzteErinnerung: e.zeitpunkt };
          }),
        })),
      d,
    );

  /** Basisplan eines neuen Laufs (Projekt und Eintrag aus dem aktuellen Stand). */
  const mitBasis = (d: AppData, run: PlanRun, v: Vorgang): PlanRun =>
    run.basis
      ? run
      : {
          ...run,
          basis: basisplanFestlegen(
            run,
            d.projects.find((p) => p.id === run.projectId),
            d.documents.find((x) => x.id === run.documentId),
            'beim Start festgelegt',
            v.zeitpunkt,
          ),
        };

  return {
    setBearbeiter: (b) =>
      mutate((d) => ({ ...d, bearbeiter: { ...d.bearbeiter, ...b } })),

    // Gewerke sind Stammdaten: einmal ergänzt, stehen sie überall zur Auswahl
    deleteGewerk: (name) => mutate((d, v) => gewerkLoeschen(d, name, v)),

    addGewerk: (name) =>
      mutate((d) =>
        d.gewerke.some((g) => g.trim().toLowerCase() === name.trim().toLowerCase())
          ? d
          : { ...d, gewerke: [...d.gewerke, name.trim()].sort((a, b) => a.localeCompare(b, 'de')) },
      ),

    toggleMarkiert: (id) =>
      mutate((d) => ({
        ...d,
        projects: d.projects.map((p) => (p.id === id ? { ...p, markiert: !p.markiert } : p)),
      })),

    addProject: (p) => {
      const id = newId('prj');
      mutate((d) => ({ ...d, projects: [...d.projects, { ...p, id }] }));
      return id;
    },
    updateProject: (id, patch) => mutate((d) => ({ ...d, projects: upd(d.projects, id, patch) })),
    deleteProject: (id) => mutate((d, v) => projektLoeschen(d, id, v)),

    pflichtenheftAnlegen: (projectId, angaben, projekt) =>
      mutate((d) => {
        const alt = d.projects.find((x) => x.id === projectId);
        if (!alt) return d;
        // Ein vorhandenes Pflichtenheft bleibt – angelegt wird nur einmal je Projekt
        if (alt.pflichtenheft) return d;
        const p = { ...alt, ...projekt };
        return { ...d, projects: upd(d.projects, projectId, { ...projekt, pflichtenheft: neuesPflichtenheft(d, p, newId, angaben) }) };
      }),
    pflichtenheftAusgeben: (projectId, aenderungen) =>
      mutate((d, v) => {
        const p = d.projects.find((x) => x.id === projectId);
        if (!p?.pflichtenheft) return d;
        const ph = pflichtenheftAufbereiten(p.pflichtenheft);
        // Nach der ersten braucht eine neue Ausgabe mindestens einen Eintrag im Änderungsindex – ohne
        // bleibt es bei der bisherigen Ausgabe, und nichts wird vermerkt (auch nicht der Stand: die
        // Änderungen werden wieder vorgeschlagen); ohne früheren Stand (ältere Pflichtenhefte) wird
        // nur der Stand festgehalten
        if (ph.ausgaben.length > 0 && ph.stand !== null && aenderungen.length === 0) return d;
        const stand = pflichtenheftStand(d, p, ph);
        const neueAusgabe = ph.ausgaben.length === 0 || ph.stand !== null;
        const ausgaben = neueAusgabe
          ? [
              // Den vorigen Stand trägt nur die jüngste Ausgabe – zurücknehmen lässt sich allein sie
              ...ph.ausgaben.map(({ standVorher: _frueher, ...a }) => a),
              {
                id: newId('phaus'),
                datum: v.heute ?? today(),
                von: v.bearbeiter,
                aenderungen: ph.ausgaben.length === 0 ? [] : aenderungen.map((a) => ({ id: newId('phaen'), ...a })),
                standVorher: ph.stand,
              },
            ]
          : ph.ausgaben;
        return { ...d, projects: upd(d.projects, projectId, { pflichtenheft: { ...ph, ausgaben, stand } }) };
      }),
    pflichtenheftAusgabeZuruecknehmen: (projectId) =>
      mutate((d) => {
        const p = d.projects.find((x) => x.id === projectId);
        if (!p?.pflichtenheft) return d;
        const ph = pflichtenheftAufbereiten(p.pflichtenheft);
        const letzte = ph.ausgaben[ph.ausgaben.length - 1];
        if (!letzte || letzte.standVorher === undefined) return d;
        return {
          ...d,
          projects: upd(d.projects, projectId, {
            pflichtenheft: { ...ph, ausgaben: ph.ausgaben.slice(0, -1), stand: letzte.standVorher },
          }),
        };
      }),
    pflichtenheftAendern: (projectId, fn) =>
      mutate((d) => {
        const p = d.projects.find((x) => x.id === projectId);
        if (!p?.pflichtenheft) return d;
        const neu = fn(pflichtenheftAufbereiten(p.pflichtenheft));
        return { ...d, projects: upd(d.projects, projectId, { pflichtenheft: neu }) };
      }),
    pflichtenheftLoeschen: (projectId) =>
      mutate((d) => {
        if (!d.projects.some((x) => x.id === projectId && x.pflichtenheft)) return d;
        return {
          ...d,
          projects: d.projects.map((x) => {
            if (x.id !== projectId) return x;
            const { pflichtenheft: _geloescht, ...rest } = x;
            return rest;
          }),
        };
      }),

    addStandardRolle: (r) => {
      const id = newId('srol');
      mutate((d) => ({ ...d, standardRollen: [...d.standardRollen, { ...r, id }] }));
      return id;
    },
    updateStandardRolle: (id, patch) =>
      mitErgebnis((d) => {
        const alt = d.standardRollen.find((r) => r.id === id);
        const daten = standardFunktionAendern(d, id, patch);
        return {
          daten,
          ergebnis: {
            workflows: daten.templates.filter((t, i) => t.projectId === null && t !== d.templates[i]).length,
            // Projekte, nicht Funktionen: Je Projekt können mehrere mitziehen (eine je Gewerk)
            projekte: new Set(daten.roles.filter((r, i) => r !== d.roles[i]).map((r) => r.projectId)).size,
            workflowsMitAlterBezeichnung: alt ? workflowsMitAlterBezeichnung(daten, alt).length : 0,
          },
        };
      }),
    deleteStandardRolle: (id) => mutate((d, v) => standardFunktionLoeschen(d, id, v)),

    addRole: (r) => {
      const id = newId('rol');
      mutate((d) => ({ ...d, roles: [...d.roles, { ...r, id }] }));
      return id;
    },
    addRoles: (rollen) => {
      // Kennungen vor `mutate` – im StrictMode läuft die Änderungsfunktion doppelt
      const neu: Role[] = rollen.map((r) => ({ ...r, id: newId('rol') }));
      if (neu.length > 0) mutate((d) => ({ ...d, roles: [...d.roles, ...neu] }));
      return neu.map((r) => r.id);
    },
    updateRole: (id, patch) =>
      mitErgebnis((d) => {
        const alt = d.roles.find((r) => r.id === id);
        const daten = funktionAendern(d, id, patch);
        return {
          daten,
          ergebnis: { workflowsMitAlterBezeichnung: alt ? workflowsMitAlterBezeichnung(daten, alt).length : 0 },
        };
      }),
    deleteRole: (id) => mutate((d, v) => funktionLoeschen(d, id, v)),

    addContact: (c) => {
      const id = newId('con');
      mutate((d) => ({ ...d, contacts: [...d.contacts, { ...c, id }] }));
      return id;
    },
    updateContact: (id, patch) => mutate((d) => ({ ...d, contacts: upd(d.contacts, id, patch) })),
    deleteContact: (id) => mutate((d, v) => kontaktLoeschen(d, id, v)),
    funktionBesetzen: (b) => {
      // Kennung vor `mutate` – im StrictMode läuft die Änderungsfunktion doppelt
      const neueId = newId('con');
      mutate((d) => funktionBesetzen(d, { ...b, neueId }));
      return b.kontaktId ?? neueId;
    },
    besetzungAufheben: (a) => mutate((d) => besetzungAufheben(d, a)),
    personErsetzen: (e) => {
      const neueId = newId('con');
      mutate((d) => personErsetzen(d, { ...e, neueId }));
      return e.kontaktId ?? neueId;
    },
    anstehendeSchritteBehalten: (projectId) => mutate((d) => anstehendeBehalten(data, d, projectId)),

    addDocument: (doc) => {
      const id = newId('doc');
      mutate((d) => ({ ...d, documents: [...d.documents, { ...doc, id }] }));
      return id;
    },
    updateDocument: (id, patch, bleiben) =>
      mitZustaendigkeit((d) => {
        const bisher = d.documents.find((x) => x.id === id);
        if (!bisher) return d;
        const eintrag = { ...bisher, ...patch };
        // Der Lauf behält seinen Index – einen anderen setzt nur eintragBerichtigen bzw. ein neuer Planlauf
        const heisstNeu = (r: PlanRun) =>
          r.documentId === id &&
          istAktuellerLauf(r) &&
          planlaufName({ ...bisher, index: r.index }) !== planlaufName({ ...eintrag, index: r.index });
        return {
          ...d,
          documents: eintragAendern(d.documents, id, patch, bleiben),
          runs: d.runs.some(heisstNeu)
            ? d.runs.map((r) => (heisstNeu(r) ? { ...r, name: planlaufName({ ...eintrag, index: r.index }) } : r))
            : d.runs,
        };
      }),
    eintragBerichtigen: (id, patch, bleiben) =>
      mitZustaendigkeit((d) => {
        const bisher = d.documents.find((x) => x.id === id);
        if (!bisher) return d;
        const eintrag = { ...bisher, ...patch };
        // Der direkte Vorgänger des aktuellen Laufs nennt dessen Index als „ersetzt durch …“ –
        // berichtigt wird er nur, wenn er genau diesen Index nennt.
        const aktuell = d.runs.find((r) => r.documentId === id && istAktuellerLauf(r));
        const vorgaenger = aktuell ? vorgaengerLauf(aktuell, d.runs) : undefined;
        const vorgaengerId =
          aktuell && vorgaenger && laufAbgeloest(vorgaenger) && (neuerIndexVon(vorgaenger) ?? '') === (aktuell.index ?? '')
            ? vorgaenger.id
            : null;
        return {
          ...d,
          documents: eintragAendern(d.documents, id, patch, bleiben),
          runs: d.runs.map((r) => {
            if (r.documentId !== id) return r;
            if (istAktuellerLauf(r)) return { ...r, index: eintrag.index, name: planlaufName(eintrag) };
            if (r.id !== vorgaengerId) return r;
            return r.ersetztDurch
              ? { ...r, ersetztDurch: { ...r.ersetztDurch, index: eintrag.index } }
              : { ...r, abbruchNeuerIndex: eintrag.index };
          }),
        };
      }),
    deleteDocument: (id) => mutate((d, v) => eintraegeLoeschen(d, [id], newId, v)),
    dokumenteLoeschen: (ids) => mutate((d, v) => eintraegeLoeschen(d, ids, newId, v)),
    dokumentePaketZuweisen: (ids, paketId) => mitErgebnis((d) => {
      const { daten, zugeordnet } = paketZuweisen(d, ids, paketId);
      return { daten, ergebnis: zugeordnet };
    }),
    dokumenteAendern: (ids, patch) => mitZustaendigkeit((d) => eintraegeAendern(d, ids, patch)),
    dokumenteEingangSoll: (ids, aenderung) =>
      mitErgebnis((d) => {
        const projekt = d.projects.find((p) => d.documents.some((x) => x.id === ids[0] && x.projectId === p.id));
        const { daten, geaendert } = eingangSollAendern(d, ids, aenderung, projekt?.settings.feiertage ?? []);
        return { daten, ergebnis: geaendert };
      }),
    dokumenteVerzeichnis: (ids, verzeichnisId) => {
      const geaendert = verzeichnisZuordnen(data, ids, verzeichnisId).geaendert;
      const zustaendigkeit = mitZustaendigkeit((d) => verzeichnisZuordnen(d, ids, verzeichnisId).daten);
      return { geaendert, zustaendigkeit };
    },
    paketAusAuswahl: (name, ids) => {
      const id = newId('doc');
      return mitErgebnis((d) => {
        const { daten, angelegt } = paketAnlegen(d, name, ids, id);
        return { daten, ergebnis: angelegt ? id : null };
      });
    },

    setEmailVorlage: (t) =>
      mutate((d) => ({
        ...d,
        emailVorlagen: d.emailVorlagen.some((x) => x.id === t.id)
          ? d.emailVorlagen.map((x) => (x.id === t.id ? t : x))
          : [...d.emailVorlagen, t],
      })),

    deleteEmailVorlage: (id) => mutate((d, v) => emailVorlageLoeschen(d, id, v)),

    // Der Löschvermerk entfällt – sonst gälte die Vorlage beim Abgleich mit einer
    // Sicherung weiter als gelöscht
    mitgelieferteVorlageWiederherstellen: (id) =>
      mutate((d) => {
        const vorlage = standardVorlagen().find((x) => x.id === id);
        if (!vorlage || d.emailVorlagen.some((x) => x.id === id)) return d;
        return {
          ...d,
          emailVorlagen: [...d.emailVorlagen, vorlage],
          geloescht: (d.geloescht ?? []).filter((g) => !(g.art === 'emailVorlage' && g.id === id)),
        };
      }),

    addTemplate: (t) => {
      const id = t.id ?? newId('tpl');
      mutate((d) => ({ ...d, templates: [...d.templates, { ...t, id } as ProcessTemplate] }));
      return id;
    },
    updateTemplate: (id, patch) => mutate((d) => ({ ...d, templates: upd(d.templates, id, patch) })),
    deleteTemplate: (id) => mutate((d, v) => workflowLoeschen(d, id, v)),

    mailRegelnInLaeufeUebernehmen: (templateId) =>
      mitErgebnis((d) => {
        const vorlage = d.templates.find((t) => t.id === templateId);
        const betroffen = new Set(vorlage ? laeufeMitAnderenRegeln(d.runs, vorlage).map((r) => r.id) : []);
        if (!vorlage || betroffen.size === 0) return { daten: d, ergebnis: 0 };
        return {
          daten: { ...d, runs: d.runs.map((r) => (betroffen.has(r.id) ? mailRegelnUebernehmen(r, vorlage) : r)) },
          ergebnis: betroffen.size,
        };
      }),

    addRun: (r) => {
      const id = newId('run');
      // Keinen Planlauf ohne Eintrag – geprüft am Stand der Änderung: Ein Import legt den Eintrag in derselben Sammlung an
      mutate((d, v) =>
        d.documents.some((x) => x.id === r.documentId) ? { ...d, runs: [...d.runs, mitBasis(d, { ...r, id }, v)] } : d,
      );
      return id;
    },
    updateRun: (id, patch) => mutate((d) => ({ ...d, runs: upd(d.runs, id, patch) })),
    deleteRun: (id) => mutate((d, v) => laufLoeschen(d, id, v)),

    updateStep: (runId, stepId, patch) =>
      mutate((d) =>
        laufAendern(d, runId, (r) => ({ ...r, steps: r.steps.map((s) => (s.id === stepId ? { ...s, ...patch } : s)) })),
      ),

    aenderungenAnwenden: (runId, aenderungen) =>
      mutate((d) => (aenderungen.length === 0 ? d : laufAendern(d, runId, (r) => aenderungenAufLauf(r, aenderungen)))),

    schritteAbschliessen: (eintraege) =>
      mitErgebnis((d, v) => {
        const { daten, ergebnisse } = abschluesseAnwenden(d, eintraege, v);
        return { daten, ergebnis: ergebnisse };
      }),

    schritteSollVorgeben: (schritte, aenderung, grund) =>
      mitErgebnis((d) => {
        const { daten, geaendert } = sollVorgeben(d, schritte, aenderung, grund);
        return { daten, ergebnis: geaendert };
      }),

    schritteSollZuruecknehmen: (schritte) =>
      mitErgebnis((d) => {
        const { daten, geaendert } = sollZuruecknehmen(d, schritte);
        return { daten, ergebnis: geaendert };
      }),

    wiederOeffnen: (runId, stepId, modus, eingang, oeffnungSeite) =>
      mitErgebnis((d, v) => {
        const run = d.runs.find((r) => r.id === runId);
        const step = run?.steps.find((s) => s.id === stepId);
        // Ein ersetzter Indexstand bleibt abgeschlossen – sonst hätte der Eintrag zwei aktuelle Läufe
        if (!run || !step || !istAktuellerLauf(run)) return { daten: d, ergebnis: null };
        const ergebnis = laufWiederOeffnen(run, step, modus, {
          eingang,
          oeffnungSeite,
          kontext: kontextFuer(d, run),
          zeitpunkt: v.zeitpunkt,
          heute: v.heute,
        });
        return {
          daten: ergebnis.art === 'aenderung' ? laufAendern(d, runId, (r) => aenderungenAufLauf(r, ergebnis.aenderungen)) : d,
          ergebnis,
        };
      }),

    schrittImLaufEinfuegen: (runId, nachId, neu, position = 'danach') =>
      mitErgebnis((d, v) => {
        const run = d.runs.find((r) => r.id === runId);
        if (!run) return { daten: d, ergebnis: null };
        const ergebnis = schrittErgaenzen(run, nachId, neu, position, {
          heute: v.heute,
          zeitpunkt: v.zeitpunkt,
          kontext: kontextFuer(d, run),
        });
        return {
          daten: ergebnis.art === 'aenderung' ? laufAendern(d, runId, (r) => aenderungenAufLauf(r, ergebnis.aenderungen)) : d,
          ergebnis,
        };
      }),

    pruefberichtVermerken: (runId, stepId) =>
      mutate((d, v) =>
        laufAendern(d, runId, (r) =>
          r.steps.some((s) => s.id === stepId && s.pruefberichtErstellt !== v.heute)
            ? { ...r, steps: r.steps.map((s) => (s.id === stepId ? { ...s, pruefberichtErstellt: v.heute } : s)) }
            : r,
        ),
      ),

    erinnerungVermerken: (runId, stepId, erinnerung) =>
      mutate((d, v) => erinnerungenAnwenden(d, v, [{ runId, stepId, erinnerung }])),
    erinnerungenVermerken: (liste) => mutate((d, v) => erinnerungenAnwenden(d, v, liste)),

    verzugZuordnen: (runId, stepId, durchlauf, anteile) => {
      const zeitpunkt = new Date().toISOString();
      const bearbeiter = data.bearbeiter?.name ?? '';
      const liste: VerzugAnteil[] = anteile
        .filter((a) => a.tage > 0)
        .map((a) => ({ seite: a.seite, tage: Math.round(a.tage), grund: a.grund.trim(), zeitpunkt, bearbeiter }));
      durchlaufAendern(
        runId,
        stepId,
        durchlauf,
        (s) => ({ ...s, verzugZuordnung: liste }),
        (h) => ({ ...h, verzugZuordnung: liste }),
      );
    },

    nacharbeitSeiteSetzen: (runId, stepId, durchlauf, seite) =>
      durchlaufAendern(
        runId,
        stepId,
        durchlauf,
        (s) => ({ ...s, nacharbeitSeite: seite }),
        (h) => ({ ...h, nacharbeitSeite: seite }),
      ),

    oeffnungSeiteSetzen: (runId, stepId, durchlauf, seite) =>
      durchlaufAendern(
        runId,
        stepId,
        durchlauf,
        (s) => s, // ein Durchlauf endet mit dem Öffnen – der laufende hat keines
        (h) => ({ ...h, oeffnungSeite: seite }),
      ),

    basisNeuFestlegen: (runId, grund) =>
      mutate((d, v) =>
        laufAendern(d, runId, (r) => ({
          ...r,
          basis: basisplanFestlegen(
            r,
            d.projects.find((p) => p.id === r.projectId),
            d.documents.find((x) => x.id === r.documentId),
            grund.trim(),
            v.zeitpunkt,
          ),
        })),
      ),

    abbrechenRun: (runId, grund, art, neuerIndex) =>
      mutate((d, v) =>
        laufAendern(d, runId, (r) => ({ ...r, ...abbruch(art, grund, v.heute ?? today()), abbruchNeuerIndex: neuerIndex })),
      ),

    laeufeAbbrechen: (runIds, grund) =>
      mitErgebnis((d, v) => {
        const ids = new Set(runIds);
        const abbrechen = (r: PlanRun) => ids.has(r.id) && r.status === 'laufend' && istAktuellerLauf(r);
        const anzahl = d.runs.filter(abbrechen).length;
        if (anzahl === 0) return { daten: d, ergebnis: 0 };
        const heute = v.heute ?? today();
        const runs = d.runs.map((r) => (abbrechen(r) ? { ...r, ...abbruch('ersatzlos', grund.trim(), heute) } : r));
        return { daten: { ...d, runs }, ergebnis: anzahl };
      }),

    neuerIndexStarten: (runId, neu) => {
      const index = neu.index.trim();
      const grund = neu.grund.trim();
      /**
       * Nur der aktuelle Lauf: laufend (wird abgebrochen) oder abgeschlossen und noch nicht ersetzt –
       * oder der ersatzlos abgebrochene eines Eintrags ohne aktuellen Lauf (ersatzlosAbgebrochenerLauf).
       */
      const ersetzbar = (r: PlanRun | undefined, runs: PlanRun[]): r is PlanRun =>
        Boolean(r && (istAktuellerLauf(r) || ersatzlosAbgebrochenerLauf(r.documentId, runs)?.id === r.id));
      const vorher = data.runs.find((r) => r.id === runId);
      if (!ersetzbar(vorher, data.runs) || !index || (vorher.status === 'laufend' && !grund)) return null;
      if (!data.documents.some((x) => x.id === vorher.documentId)) return null;
      const id = newId('run');
      // Kennungen der Schritte vor mutate – im StrictMode läuft die Änderung doppelt
      const schritte = neu.ablauf?.steps ?? schritteFuerNeuenLauf(vorher.steps, newId);
      mutate((d, v) => {
        const alt = d.runs.find((r) => r.id === runId);
        if (!ersetzbar(alt, d.runs)) return d;
        const heute = v.heute ?? today();
        const bisher = d.documents.find((x) => x.id === alt.documentId);
        if (!bisher) return d;
        // Das Eingang Soll gehört zum Index: Es gilt ab jetzt für den neuen Lauf und seinen Basisplan (mitBasis)
        const eintrag: PlanDocument = { ...bisher, ...neu.eintrag, index, eingangSoll: neu.eingangSoll || null };
        // Neue Ausgabe eines Verzeichnisses: Die mitlaufenden Pläne übernehmen sein neues Eingang Soll
        // (außer denen mit eigenem aus der Datei) und auf Wunsch einen neuen Index; herausgelöste Pläne mit
        // eigenem Planlauf bleiben unberührt
        const plaene = bisher.kind === 'verzeichnis' ? d.documents.filter((x) => x.kind === 'plan' && x.parentId === bisher.id) : [];
        const mitlaufend = new Set(plaene.filter((x) => !hatEigenenPlanlauf(x, d.documents)).map((x) => x.id));
        const planIndex = (x: PlanDocument) => (mitlaufend.has(x.id) && neu.plaene?.[x.id]?.trim()) || x.index;
        const documents = d.documents.map((x) => {
          if (x.id === eintrag.id) return eintrag;
          if (!mitlaufend.has(x.id)) return x;
          const planNeu = {
            eingangSoll: neu.eigenesEingangSoll?.has(x.id) ? x.eingangSoll : eintrag.eingangSoll,
            index: planIndex(x),
          };
          return planNeu.eingangSoll === x.eingangSoll && planNeu.index === x.index ? x : { ...x, ...planNeu };
        });
        const lauf: PlanRun = {
          id,
          projectId: alt.projectId,
          documentId: alt.documentId,
          templateId: neu.ablauf ? neu.ablauf.templateId : alt.templateId,
          templateName: neu.ablauf ? neu.ablauf.templateName : alt.templateName,
          name: planlaufName(eintrag),
          index,
          start: heute,
          status: 'laufend',
          abbruchGrund: null,
          abbruchDatum: null,
          abbruchArt: null,
          abbruchNeuerIndex: null,
          steps: schritte,
          bemerkung: `Nachfolger von „${alt.name}“${grund ? ` (${grund})` : ''}`,
          protokoll: [],
          basis: null,
        };
        // Der bisherige Lauf behält das Eingang Soll seines Index (Terminnachweis)
        const fest = { eingangSollFest: bisher.eingangSoll ?? null };
        // Ein ersatzlos abgebrochener bleibt, wie er ist – ein schon festgehaltenes Eingang Soll eingeschlossen
        const ersetzt: PlanRun =
          alt.status === 'laufend'
            ? { ...alt, ...abbruch('neuer_index', grund, heute), abbruchNeuerIndex: index, ...fest }
            : alt.status === 'abgebrochen'
              ? alt.eingangSollFest !== undefined
                ? alt
                : { ...alt, ...fest }
              : { ...alt, ersetztDurch: { index, datum: heute, grund }, ...fest };
        // Das Protokoll des bisherigen Laufs nennt die Pläne der Ausgabe. Weil die Aktion es damit
        // selbst schreibt, ergänzt sie auch den Eintrag zum Ende des Laufs (sonst Sache von protokollNachziehen).
        const vermerk = ausgabeVermerk(
          bisher.index,
          index,
          plaene.map((x) => ({
            name: x.nummer || x.titel,
            bisher: x.index,
            neu: planIndex(x),
            eigenerLauf: !mitlaufend.has(x.id),
          })),
        );
        const beendet: PlanRun = vermerk
          ? {
              ...ersetzt,
              protokoll: [
                ...(alt.protokoll ?? []),
                ...laufAenderungenProtokollieren(alt, ersetzt, {
                  bearbeiter: v.bearbeiter,
                  zeitpunkt: v.zeitpunkt,
                  kontakte: d.contacts,
                  dokumente: documents,
                }),
                { zeitpunkt: v.zeitpunkt, bearbeiter: v.bearbeiter, stepId: null, text: vermerk },
              ],
            }
          : ersetzt;
        const mitDoc = { ...d, documents };
        return {
          ...mitDoc,
          runs: [...d.runs.map((r) => (r.id === runId ? beendet : r)), mitBasis(mitDoc, lauf, v)],
        };
      });
      return id;
    },

    planlaufNeuStarten: (runId, neu) => {
      const vorher = data.runs.find((r) => r.id === runId);
      if (!vorher || vorher.status !== 'laufend') return null;
      const id = newId('run');
      const grund = neu.grund.trim();
      mutate((d, v) => {
        const alt = d.runs.find((r) => r.id === runId);
        if (!alt || alt.status !== 'laufend') return d;
        const heute = v.heute ?? today();
        const bisher = d.documents.find((x) => x.id === alt.documentId);
        const documents = neu.eingangSoll === undefined ? d.documents : eingangSollSetzen(d.documents, alt.documentId, neu.eingangSoll);
        const eintrag = documents.find((x) => x.id === alt.documentId);
        const lauf: PlanRun = {
          id,
          projectId: alt.projectId,
          documentId: alt.documentId,
          templateId: neu.templateId,
          templateName: neu.templateName,
          name: eintrag ? planlaufName(eintrag) : alt.name,
          index: eintrag ? eintrag.index : alt.index,
          // Der neue Lauf behält den Start des bisherigen – der Verzug zählt weiter ab demselben Tag
          start: alt.start,
          status: 'laufend',
          abbruchGrund: null,
          abbruchDatum: null,
          abbruchArt: null,
          abbruchNeuerIndex: null,
          steps: neu.steps,
          bemerkung: `Neu gestartet am ${formatDate(heute)} – vorher Workflow „${alt.templateName}“${grund ? ` (${grund})` : ''}`,
          protokoll: [],
          basis: null,
        };
        const mitDoc = { ...d, documents };
        return {
          ...mitDoc,
          runs: [
            ...d.runs.map((r) =>
              r.id === runId
                ? {
                    ...r,
                    ...abbruch('neu_gestartet', grund || `Mit Workflow „${neu.templateName}“ neu gestartet`, heute),
                    // Ein neues Eingang Soll gilt nur für den neuen Lauf – der bisherige behält seins
                    ...(bisher ? { eingangSollFest: bisher.eingangSoll ?? null } : {}),
                  }
                : r,
            ),
            mitBasis(mitDoc, lauf, v),
          ],
        };
      });
      return id;
    },

    planHerausloesen: (planId) => {
      const plan = data.documents.find((x) => x.id === planId);
      if (!plan || plan.kind !== 'plan' || !plan.parentId) return null;
      if (!data.runs.some((r) => r.documentId === plan.parentId && r.status === 'laufend')) return null;
      const id = newId('run');
      mutate((d, v) => {
        const p = d.documents.find((x) => x.id === planId);
        const quelle = p ? d.runs.find((r) => r.documentId === p.parentId && r.status === 'laufend') : undefined;
        if (!p || !quelle) return d;
        // Eingang Soll und Basisplan des Plans wie bei jedem Herauslösen (herausgeloesterPlan)
        const { plan, lauf } = herausgeloesterPlan(
          p,
          d.documents.find((x) => x.id === p.parentId),
          laufUebernehmen(
            quelle,
            { documentId: p.id, name: planlaufName(p), index: p.index, bemerkung: `Aus „${quelle.name}“ herausgelöst` },
            newId,
            { bearbeiter: v.bearbeiter, zeitpunkt: v.zeitpunkt },
          ),
          d.projects.find((x) => x.id === quelle.projectId)?.settings.feiertage ?? [],
        );
        return {
          ...d,
          documents: d.documents.map((x) => (x.id === planId ? { ...plan, eigenerLauf: true } : x)),
          runs: [...d.runs, { ...lauf, id }],
        };
      });
      return id;
    },

    verzeichnisAufteilen: (verzeichnisId) =>
      mitErgebnis((d, v) => {
        const verzeichnis = d.documents.find((x) => x.id === verzeichnisId);
        if (!verzeichnis || verzeichnis.kind !== 'verzeichnis') return { daten: d, ergebnis: 0 };
        const quelle = d.runs.find((r) => r.documentId === verzeichnisId && r.status === 'laufend');
        // Pläne, die noch keinen eigenen aktuellen Lauf haben
        const ohneLauf = d.documents.filter(
          (x) =>
            x.kind === 'plan' &&
            x.parentId === verzeichnisId &&
            !d.runs.some((r) => r.documentId === x.id && istAktuellerLauf(r)),
        );
        const feiertage = d.projects.find((x) => x.id === verzeichnis.projectId)?.settings.feiertage ?? [];
        // Eingang Soll und Basisplan je Plan wie beim Herauslösen (herausgeloesterPlan)
        const angepasst = quelle
          ? ohneLauf.map((plan) =>
              herausgeloesterPlan(
                plan,
                verzeichnis,
                laufUebernehmen(
                  quelle,
                  { documentId: plan.id, name: planlaufName(plan), index: plan.index, bemerkung: `Aus „${quelle.name}“ aufgeteilt` },
                  newId,
                  { bearbeiter: v.bearbeiter, zeitpunkt: v.zeitpunkt },
                ),
                feiertage,
              ),
            )
          : [];
        const neue = angepasst.map((a) => ({ ...a.lauf, id: newId('run') }));
        const plaene = new Map(angepasst.map((a) => [a.plan.id, a.plan]));
        return {
          daten: {
            ...d,
            documents: d.documents.map((x) =>
              x.id === verzeichnisId ? { ...x, planlaufModus: 'einzeln' as const } : (plaene.get(x.id) ?? x),
            ),
            runs: [
              ...d.runs.map((r) =>
                quelle && r.id === quelle.id ? { ...r, ...abbruch('aufgeteilt', 'In Einzelläufe der Pläne aufgeteilt', v.heute ?? today()) } : r,
              ),
              ...neue,
            ],
          },
          ergebnis: neue.length,
        };
      }),

    planeBuendeln: (verzeichnisId, planIds, quelleRunId) => {
      const neueId = newId('run');
      return mitErgebnis((d, v) => {
        const verzeichnis = d.documents.find((x) => x.id === verzeichnisId);
        if (!verzeichnis || verzeichnis.kind !== 'verzeichnis' || planIds.length === 0) return { daten: d, ergebnis: null };
        const aktiv = (docId: ID) => d.runs.find((r) => r.documentId === docId && istAktuellerLauf(r));
        const laufend = d.runs.find((r) => r.documentId === verzeichnisId && r.status === 'laufend');
        let neuerLauf: PlanRun | null = null;
        let eingangSoll = verzeichnis.eingangSoll;
        // Neben einem abgeschlossenen stünde ein neuer Lauf als zweiter aktueller Lauf des Verzeichnisses
        if (abgeschlossenerVerzeichnislauf(verzeichnisId, d.runs)) return { daten: d, ergebnis: null };
        if (!laufend) {
          const quelle = d.runs.find((r) => r.id === quelleRunId);
          if (!quelle) return { daten: d, ergebnis: null };
          // Der Lauf des Plans wird zum Verzeichnislauf: Sein Eingang Soll gilt jetzt für das Verzeichnis, der Basisplan
          // läuft weiter. Hat der Plan keines, behält das Verzeichnis seines (ob der Basisplan dorthin geht, regelt
          // allein basisNachtragen in bestandAendern)
          eingangSoll = d.documents.find((x) => x.id === quelle.documentId)?.eingangSoll ?? verzeichnis.eingangSoll;
          neuerLauf = {
            ...laufUebernehmen(
              quelle,
              {
                documentId: verzeichnisId,
                name: planlaufName(verzeichnis),
                index: verzeichnis.index,
                bemerkung: `Pläne wieder gebündelt – Stand von „${quelle.name}“ übernommen`,
              },
              newId,
              { bearbeiter: v.bearbeiter, zeitpunkt: v.zeitpunkt },
            ),
            // Ein fertiger Plan bleibt fertig – `laufUebernehmen` beginnt sonst stets „laufend“
            status: quelle.status,
            id: neueId,
          };
        }
        const beendete = new Set(planIds.map((id) => aktiv(id)?.id).filter((id): id is ID => Boolean(id)));
        return {
          daten: {
            ...d,
            documents: d.documents.map((x) => {
              if (x.id === verzeichnisId) return { ...x, planlaufModus: 'gebuendelt' as const, eingangSoll };
              if (x.kind !== 'plan' || x.parentId !== verzeichnisId) return x;
              if (planIds.includes(x.id)) return { ...x, eigenerLauf: undefined };
              // Nicht gewählte Pläne mit eigenem Lauf behalten ihn
              return aktiv(x.id) ? { ...x, eigenerLauf: true } : x;
            }),
            runs: [
              ...d.runs.map((r) =>
                beendete.has(r.id) ? { ...r, ...abbruch('gebuendelt', 'Wieder im Planlauf des Verzeichnisses gebündelt', v.heute ?? today()) } : r,
              ),
              ...(neuerLauf ? [neuerLauf] : []),
            ],
          },
          ergebnis: laufend?.id ?? neuerLauf!.id,
        };
      });
    },

    datenAbgleichen: (neu) => mutate((d) => (typeof neu === 'function' ? neu(d) : neu), { protokoll: false }),
  };
}

export function useStore(): StoreValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore muss innerhalb des StoreProvider verwendet werden.');
  return ctx;
}
