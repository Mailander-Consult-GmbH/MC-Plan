/**
 * Lokale Persistenz im Browser (localStorage). Die Schnittstelle ist absichtlich
 * schmal gehalten, damit sie später gegen eine echte Datenbank-API getauscht
 * werden kann, ohne die Oberfläche anzufassen.
 */
import {
  DATEN_VERSION,
  EIGENE_ROLLE,
  GEWERKE,
  leereStammdaten,
  STAMMDATEN_VERSION,
  STANDARD_BEARBEITER,
  seiteAusFunktion,
  versandAnliegenNachName,
  type AppData,
  type EmailTemplate,
  type PflichtenheftStandEintrag,
  type Loeschvermerk,
  type Erinnerung,
  type ID,
  type MailRegel,
  type PlanRun,
  type ProcessTemplate,
  type ProcessTemplateStep,
  type Project,
  type ProtokollEintrag,
  type RunStep,
  type StandardRolle,
  type StepType,
} from '../domain/types';
import {
  STANDARD_FASSUNG4_FINGERABDRUCK,
  STANDARD_FASSUNG5_FINGERABDRUCK,
  STANDARD_FASSUNG7_FINGERABDRUCK,
  STANDARD_ROLLEN,
  STANDARD_TEMPLATES,
  rueckmeldungVorlage,
  sammelMahnungVorlage,
  sammelVorlage,
  seedData,
  standardVorlagen,
  versandVorlage,
  workflowFingerabdruck,
} from '../domain/seed';
import { eigeneKontakteSichern, zustaendigkeitenNachziehen } from '../domain/engine';
import { anstehendeSchritte, istErledigt, statusAbgleichen, verfolgen } from '../domain/ablauf';
import { basisplanFestlegen, basisVerlegen, eingangSollDesBasisplans } from '../domain/simulation';
import { basisNachtragen, eigeneLaeufeNachziehen, gerechnetFuer, laufRechnen } from '../domain/bestand';
import { pflichtenheftFassung20 } from '../domain/pflichtenheft';
import { UMSTELLUNG_FASSUNG13 } from '../domain/protokoll';
import { gliedern } from '../domain/workflowGraph';
import { regelAnNaechste, uebergabeRegeln } from '../domain/mailRegeln';
import { workflowStandWert } from '../domain/pflichtenheft';
import { artAus, umbenannt } from '../../../gemeinsam/funktionskatalog';
import { archivAusSicherung, archivFuerSicherung } from '../../../gemeinsam/register';
import { eintraegeLesen } from '../domain/plancodierung';
import { GEWERKE_BIS_FASSUNG6, UEBERGREIFEND_BIS_FASSUNG6, funktionenAufKatalogUmstellen } from './katalogUmstellung';
import { formatDate, today } from '../../../shared/dates';
import {
  nachRaeumenSpeichern,
  rohkopieVorEinspielen as rohkopieAnlegen,
  speicherVoll,
  ungespeichertHalten,
  ungespeichertVergessen,
  ungespeicherterStand,
  type RohkopieErgebnis,
} from '../../../shared/speicher';

/** Frühere Bezeichnung der eigenen Rolle. */
const ALTE_EIGENE_ROLLE = 'PLM';

/** Name der angemeldeten Person; frühere Kürzel werden ersetzt. */
const eigenerName = (b?: { name?: string }) => {
  const name = (b?.name ?? '').trim();
  return !name || name === 'PLM' ? STANDARD_BEARBEITER : name;
};

/** Kontaktdaten der angemeldeten Person (Spiegel von „Angemeldet als“) – nur, was als Text vorliegt. */
const kontaktDesBearbeiters = (b?: { email?: unknown; telefon?: unknown; anschrift?: unknown }) =>
  Object.fromEntries(
    (['email', 'telefon', 'anschrift'] as const).flatMap((k) => (typeof b?.[k] === 'string' ? [[k, b[k] as string]] : [])),
  ) as Pick<AppData['bearbeiter'], 'email' | 'telefon' | 'anschrift'>;

/** Hebt einen Rollennamen auf die aktuelle Bezeichnung. */
const rollenName = (name: string) => (name === ALTE_EIGENE_ROLLE ? EIGENE_ROLLE : name);

/**
 * Frühere Fassungen führten je Funktion eine Liste von Gewerken bzw. nur
 * „individuell“/„übergreifend“. Daraus wird die Liste der Gewerke, aus der
 * anschließend je Gewerk eine eigene Funktion entsteht. Ohne Angabe gilt, was
 * damals mitgeliefert war: Planlaufmanagement und Projektleitung übergreifend,
 * alles andere in den damaligen sieben Gewerken – der Funktionskatalog kam
 * erst später und stellt solche Bestände anschließend um (katalogUmstellung.ts).
 */
function gewerkeVon(rolle: { gewerke?: string[]; gewerk?: string | null; gewerkBezug?: string; name: string }): string[] {
  if (rolle.gewerk !== undefined) return rolle.gewerk === null ? [] : [rolle.gewerk];
  if (Array.isArray(rolle.gewerke)) return rolle.gewerke;
  if (rolle.gewerkBezug === 'uebergreifend') return [];
  if (rolle.gewerkBezug === 'individuell') return [...GEWERKE_BIS_FASSUNG6];
  return UEBERGREIFEND_BIS_FASSUNG6.includes(rollenName(rolle.name)) ? [] : [...GEWERKE_BIS_FASSUNG6];
}

/** Kennung der aus einer früheren Funktion je Gewerk entstehenden Funktion. */
const gewerkId = (id: string, gewerk: string | null) => (gewerk ? `${id}~${gewerk}` : id);

/**
 * Ob eine Funktion schon je Gewerk geführt wird (aktuelles Modell: Feld
 * `gewerk`, auch `null`). Nur Funktionen des früheren Modells (Liste `gewerke`
 * bzw. `gewerkBezug`) werden aufgeteilt und erhalten dabei neue Kennungen.
 */
const jeGewerkGefuehrt = (rolle: object): boolean => (rolle as { gewerk?: string | null }).gewerk !== undefined;

/**
 * Teilt eine Funktion mit mehreren Gewerken in je eine Funktion pro Gewerk auf
 * („Fachplaner OLA“ und „Fachplaner KIB“ sind verschiedene Funktionen).
 * Funktionen, die schon je Gewerk geführt werden, behalten ihre Kennung: Die
 * Umstellung läuft bei jeder neuen Fassung, und mit jedem Mal hinge sonst
 * „~Gewerk“ an – Löschvermerke und Besetzungen träfen die Funktion nicht mehr.
 */
function rollenAufteilen<T extends { id: string; name: string }>(rollen: T[]): (Omit<T, 'gewerke'> & { gewerk: string | null })[] {
  return rollen.flatMap((r) => {
    const { gewerke: _alt, ...rest } = r as T & { gewerke?: string[] };
    if (jeGewerkGefuehrt(r)) return [{ ...rest, name: rollenName(r.name) } as never];
    const gewerke = gewerkeVon(r as never);
    if (gewerke.length === 0) return [{ ...rest, name: rollenName(r.name), gewerk: null } as never];
    return gewerke.map(
      (g) => ({ ...rest, id: gewerkId(r.id, g), name: rollenName(r.name), gewerk: g }) as never,
    );
  });
}

/** Schlüssel des Bestands im localStorage (auch für `storage`-Ereignisse anderer Fenster). */
export const SPEICHER_SCHLUESSEL = 'planlauf-management.data.v1';
const KEY = SPEICHER_SCHLUESSEL;

/** Präfix der Rohkopien vor einer Umstellung: `<KEY>.vor-fassung-<n>`. */
const VOR_FASSUNG = `${KEY}.vor-fassung-`;

/**
 * Zustand nach dem Laden: `ladefehler` – der gespeicherte Stand ließ sich nicht
 * lesen; `neuere_fassung` – er stammt aus einer neueren Fassung von KaPlan. In
 * beiden Fällen zeigt die Anwendung Demodaten und speichert nicht, damit der
 * gespeicherte Stand erhalten bleibt (siehe rohdatenHerunterladen).
 */
export type LadeZustand = 'ok' | 'ladefehler' | 'neuere_fassung';

/**
 * Ergebnis des Ladens. Eine Umstellung meldet sich nicht mit einem Hinweis –
 * KaPlan ist nicht offiziell im Einsatz; gespeichert wird der umgestellte
 * Stand gleich nach dem Laden.
 */
export interface Geladen {
  daten: AppData;
  zustand: LadeZustand;
}

/**
 * Lädt den Bestand. Was sich in diesem Fenster nicht speichern ließ
 * (`speichereDaten`), gilt vor dem gespeicherten, älteren Stand: So ist es nach
 * einem Wechsel des Bereichs noch da, und der Store versucht das Speichern
 * erneut.
 */
export function ladeDaten(): Geladen {
  const gehalten = ungespeicherterStand<AppData>(KEY);
  if (gehalten) return { daten: gehalten.stand, zustand: 'ok' };
  const demo = (zustand: LadeZustand): Geladen => ({
    daten: durchrechnen(seedData()),
    zustand,
  });
  let roh: string | null;
  try {
    roh = localStorage.getItem(KEY);
  } catch {
    return demo('ladefehler');
  }
  if (!roh) return demo('ok');
  let daten: AppData;
  try {
    daten = JSON.parse(roh) as AppData;
  } catch {
    return demo('ladefehler');
  }
  if (!daten || typeof daten !== 'object' || !Array.isArray(daten.projects)) return demo('ladefehler');
  if (typeof daten.version === 'number' && daten.version > DATEN_VERSION) return demo('neuere_fassung');
  // Vor einer Umstellung den gespeicherten Text einmalig sichern – scheitert das, wird trotzdem umgestellt
  if ((daten.version ?? 0) < DATEN_VERSION || (daten.stammdatenVersion ?? 0) < STAMMDATEN_VERSION) {
    try {
      const schluessel = `${VOR_FASSUNG}${daten.version ?? 0}`;
      if (localStorage.getItem(schluessel) === null) localStorage.setItem(schluessel, roh);
    } catch {
      /* kein Platz für die Kopie – der Stand lässt sich weiterhin herunterladen */
    }
  }
  try {
    return { daten: aufbereiten(daten), zustand: 'ok' };
  } catch {
    return demo('ladefehler');
  }
}

/**
 * Hebt einen gelesenen Bestand auf die aktuelle Fassung – beim Laden wie beim
 * Einspielen einer Sicherung. Das Feld `hinweiseNachUmstellung` (Hinweisleisten
 * nach einer Umstellung, entfallen auf Wunsch) eines zwischenzeitlichen Stands
 * fällt dabei weg, ebenso der Archivstand einer Sicherung (`archiviert`): Er
 * gehört ins Projektregister, nicht in den Bestand (`sicherungLesen`).
 * Führt ein Stand einen laufenden Planlauf, den keine Liste zeigte, hat sein
 * Plan ihn danach als eigenen (`eigeneLaeufeNachziehen`) – an jedem Stand, ohne
 * neue Fassung und ohne Änderungszeitpunkt: Bestand und Sicherung tragen das
 * Kennzeichen dann beide, und der Abgleich sieht keinen Unterschied.
 */
function aufbereiten(roh: AppData): AppData {
  const {
    hinweiseNachUmstellung: _entfallen,
    archiviert: _imRegister,
    ...daten
  } = roh as AppData & { hinweiseNachUmstellung?: unknown; archiviert?: unknown };
  const gehoben = migriere(daten);
  const stamm = stammdatenAktualisieren({ ...gehoben, geloescht: gehoben.geloescht ?? [] });
  return durchrechnen(zustaendigkeitenNachziehen(eigenerKontakt(eigeneLaeufeNachziehen(stamm))));
}

/** Listen, die ein Bestand der aktuellen Fassung immer führt. */
const LISTEN = [
  'gewerke',
  'standardRollen',
  'emailVorlagen',
  'projects',
  'roles',
  'contacts',
  'documents',
  'templates',
  'runs',
] as const satisfies readonly (keyof AppData)[];

/**
 * Liest eine Sicherung (die JSON-Datei aus „Sicherung“) und hebt sie wie beim
 * Laden auf die aktuelle Fassung. Ist die Datei keine verwendbare Sicherung,
 * entsteht ein Fehler mit einer Meldung für die Oberfläche. Der Archivstand der
 * Projekte kommt getrennt vom Bestand (`archiviert`, fehlt bei älteren Sicherungen).
 */
export function sicherungLesen(text: string): { daten: AppData; archiviert?: ID[] } {
  let daten: (Partial<AppData> & { bereich?: unknown; archiviert?: unknown }) | null;
  try {
    daten = JSON.parse(text) as typeof daten;
  } catch {
    throw new Error('Die Datei ist keine gültige JSON-Datei.');
  }
  // Sicherungen der anderen Bereiche tragen ihr Kennzeichen – dorthin verweisen
  if (daten && typeof daten === 'object' && daten.bereich === 'baubetrieb') {
    throw new Error('Die Datei ist eine Sicherung der Baubetriebsplanung – bitte dort einspielen.');
  }
  if (daten && typeof daten === 'object' && daten.bereich === 'projektsteuerung') {
    throw new Error('Die Datei ist eine Sicherung der Projektsteuerung – bitte dort einspielen.');
  }
  if (!daten || typeof daten !== 'object' || !Array.isArray(daten.projects)) {
    throw new Error('Die Datei ist keine Sicherung des Planlaufmanagements.');
  }
  if (typeof daten.version === 'number' && daten.version > DATEN_VERSION) {
    throw new Error(
      'Die Sicherung stammt aus einer neueren Fassung von KaPlan. Bitte die Seite neu laden (Strg+Umschalt+R) und erneut einspielen.',
    );
  }
  if (
    daten.version === DATEN_VERSION &&
    (LISTEN.some((liste) => !Array.isArray(daten[liste])) || typeof daten.bearbeiter?.name !== 'string')
  ) {
    throw new Error('Die Sicherung ist unvollständig.');
  }
  try {
    return { daten: aufbereiten(daten as AppData), archiviert: archivAusSicherung(daten.archiviert) };
  } catch {
    throw new Error('Die Sicherung konnte nicht gelesen werden.');
  }
}

/**
 * Rechnet alle Planläufe einmal mit den aktuellen Projekteinstellungen und
 * dem Eingangstermin des Eintrags durch, damit die Soll-Termine schon beim
 * Laden stimmen und nicht erst nach der ersten Änderung. Ebenso legt
 * `basisNachtragen` einen Basisplan ohne Eingang Soll schon hier auf ein
 * inzwischen eingetragenes – wie nach jeder Änderung in `bestandAendern`;
 * sonst verlegte ihn erst die nächste, beliebige Änderung.
 */
function durchrechnen(daten: AppData): AppData {
  const heute = today();
  return gerechnetFuer({ ...daten, runs: daten.runs.map((r) => laufRechnen(daten, basisNachtragen(daten, r), heute)) }, heute);
}

const neueId = (prefix: string) => `${prefix}-${Math.random().toString(36).slice(2, 10)}`;

/** Führt die angemeldete Person in den Rollen ihrer markierten Projekte. */
const eigenerKontakt = (daten: AppData): AppData => eigeneKontakteSichern(daten, neueId);

/**
 * Fingerabdrücke der mitgelieferten Standard-Workflows je früherer
 * Stammdaten-Fassung (siehe workflowFingerabdruck); ab Fassung 5 mit Blöcken,
 * ab Fassung 7 mit E-Mail-Regeln und Anliegen der Versandmail – je Workflow
 * ein Wert oder mehrere zulässige. Für Fassung 6 gibt es keinen: Mit Fassung 7
 * änderten sich an den Standard-Workflows nur die Bezeichnungen der
 * Funktionen, sie werden deshalb umbenannt statt ersetzt (siehe
 * stammdatenAktualisieren). Eine Fassung, die die Standard-Workflows wieder
 * ändert, braucht hier einen Eintrag für die Fassung, die sie ablöst.
 */
const FINGERABDRUECKE: Record<
  number,
  { werte: Record<ID, string | readonly string[]>; mitBloecken: boolean; mitRegeln?: boolean }
> = {
  4: { werte: STANDARD_FASSUNG4_FINGERABDRUCK, mitBloecken: false },
  5: { werte: STANDARD_FASSUNG5_FINGERABDRUCK, mitBloecken: true },
  7: { werte: STANDARD_FASSUNG7_FINGERABDRUCK, mitBloecken: true, mitRegeln: true },
};

/**
 * Übernimmt neue mitgelieferte Stammdaten in einen bestehenden Bestand.
 *
 * **Standard-Workflows.** Stammt der Bestand aus einer Fassung vor 6 oder aus
 * einer mit Fingerabdruck (4, 5, 7), werden die mitgelieferten
 * Standard-Workflows ersetzt; ein selbst geänderter bleibt als eigene Kopie
 * „<Name> (eigene Fassung)“ mit fester neuer Kennung erhalten
 * (`<Kennung>-eigen-f<abgelöste Fassung>`, siehe `eigeneFassung`) – erkannt am
 * Fingerabdruck der damals mitgelieferten Fassung (ab Fassung 7 samt
 * E-Mail-Regeln). Der Vergleich läuft vor jeder Umbenennung: Der Fingerabdruck
 * zählt die früheren Bezeichnungen der Funktionen. Ein Pflichtenheft, das auf
 * einen so ersetzten Workflow verweist, zeigt danach auf die Kopie
 * (`pflichtenheftAufKopien`) – seine Anlage bleibt gleich. Der ersetzte
 * Workflow behält seine Kennung: Projektvarianten und laufende Planläufe
 * bleiben, wie sie sind, neue Planläufe nehmen die neue Fassung. Eine Regel,
 * deren Vorlage es im Bestand nicht (mehr) gibt, wählt die Vorlage
 * automatisch (`nurVorhandeneVorlagen`). Aus Fassung 6 werden die
 * Standard-Workflows **nicht** ersetzt – für sie gibt es keinen Fingerabdruck,
 * und geändert hat sich an ihnen nur, wie die Funktionen heißen: Das trägt die
 * Umstellung auf den Funktionskatalog nach, Änderungen der Anwender bleiben.
 *
 * **Funktionen** (Fassung 7): `funktionenAufKatalogUmstellen` gibt früheren
 * Bezeichnungen die des Katalogs (Funktionen, Workflows, Planläufe,
 * Pflichtenhefte), setzt die Art, ersetzt die mitgelieferten Vorlagen durch
 * die des Katalogs, ergänzt sie in jedem Projekt, entfernt dort nicht mehr
 * Gelistetes ohne Person und führt die Gewerke nach. Eigene und besetzte
 * Funktionen, eigene Workflows, Projektvarianten und laufende Planläufe
 * bleiben erhalten.
 *
 * Zuletzt ist jeder mitgelieferte Standard-Workflow vorhanden – ein gelöschter
 * kommt zurück, wie bisher bei jeder neuen Fassung.
 */
function stammdatenAktualisieren(daten: AppData): AppData {
  const bisher = daten.stammdatenVersion ?? 0;
  if (bisher >= STAMMDATEN_VERSION) return daten;

  // 1. Standard-Workflows – vor der Umbenennung der Funktionen (Fingerabdruck)
  let templates: ProcessTemplate[] = daten.templates ?? [];
  let kopien: ProcessTemplate[] = [];
  let projects = daten.projects ?? [];
  const vergleich = FINGERABDRUECKE[bisher];
  const mitgeliefert = () => STANDARD_TEMPLATES.map((t) => nurVorhandeneVorlagen(t, daten.emailVorlagen ?? []));
  if (bisher < 6 || vergleich) {
    const eigeneKetten = templates.filter((t) => t.projectId !== null || t.herkunft !== 'standard');
    const namen = new Set(templates.map((t) => t.name));
    const belegt = new Set(templates.flatMap((t) => [t.id, ...t.steps.flatMap((x) => [x.id, ...x.antworten.map((a) => a.id)])]));
    const ersetzt = new Map<ID, ProcessTemplate>();
    kopien = vergleich
      ? templates
          .filter((t) => t.projectId === null && t.herkunft === 'standard')
          .filter((t) => {
            const soll = vergleich.werte[t.id];
            if (soll === undefined) return false;
            const ist = workflowFingerabdruck(t, vergleich.mitBloecken, vergleich.mitRegeln);
            return !(typeof soll === 'string' ? [soll] : soll).includes(ist);
          })
          .map((t) => {
            const kopie = eigeneFassung(t, namen, bisher, belegt);
            namen.add(kopie.name);
            ersetzt.set(t.id, t);
            return kopie;
          })
      : [];
    projects = pflichtenheftAufKopien(projects, ersetzt, kopien, daten.emailVorlagen ?? []);
    templates = [...mitgeliefert(), ...kopien, ...eigeneKetten];
  }

  // 2. Funktionen, Namensverweise und Gewerke auf den Funktionskatalog
  const umgestellt = funktionenAufKatalogUmstellen({ ...daten, projects, templates }, neueId, bisher < 7);

  // 3. Fehlt ein mitgelieferter Standard-Workflow, kommt er hinzu
  const fehlende = mitgeliefert().filter((t) => !umgestellt.templates.some((x) => x.id === t.id));

  return {
    ...umgestellt,
    stammdatenVersion: STAMMDATEN_VERSION,
    templates: fehlende.length > 0 ? [...fehlende, ...umgestellt.templates] : umgestellt.templates,
  };
}

/**
 * Kopie eines Standard-Workflows als eigener Workflow – feste neue Kennungen
 * aus Kennung und abgelöster Stammdatenfassung (`bisher`): Workflow
 * `<Kennung>-eigen-f<bisher>`, Schritte und Antworten `<Kennung>-e<bisher>`.
 * So vergeben Bestand, Sicherung desselben Stands und ein zweites Gerät
 * dieselben, und der Abgleich erkennt die Kopie wieder (wie die ergänzten
 * Funktionen der Katalogumstellung); nur eine schon vergebene Kennung
 * (`belegt`) weicht auf eine zufällige aus. Ziele umgebogen. Heißt schon ein
 * Workflow „<Name> (eigene Fassung)“ (etwa aus einer früheren Fassung),
 * bekommt die Kopie eine Nummer dazu.
 */
function eigeneFassung(
  t: ProcessTemplate,
  vergeben: ReadonlySet<string>,
  bisher: number,
  belegt: Set<string>,
): ProcessTemplate {
  const fest = (kennung: string, prefix: string) => {
    const id = belegt.has(kennung) ? neueId(prefix) : kennung;
    belegt.add(id);
    return id;
  };
  const ids = new Map(t.steps.map((s) => [s.id, fest(`${s.id}-e${bisher}`, 'ts')]));
  const umbiegen = (z: ID | 'ende' | null) => (z === null || z === 'ende' ? z : (ids.get(z) ?? null));
  let name = `${t.name} (eigene Fassung)`;
  for (let n = 2; vergeben.has(name); n++) name = `${t.name} (eigene Fassung ${n})`;
  return {
    ...t,
    id: fest(`${t.id}-eigen-f${bisher}`, 'tpl'),
    name,
    herkunft: 'manuell',
    steps: t.steps.map((s) => ({
      ...s,
      id: ids.get(s.id)!,
      naechster: umbiegen(s.naechster),
      antworten: s.antworten.map((a) => ({ ...a, id: fest(`${a.id}-e${bisher}`, 'ant'), ziel: umbiegen(a.ziel) })),
    })),
  };
}

/**
 * Mitgelieferter Workflow für einen Bestand: Eine Regel, deren Vorlage es dort
 * nicht gibt (gelöscht, Löschvermerk `emailVorlage`), wählt die Vorlage
 * automatisch – wie R-41 eine gelöschte Vorlage nicht wieder einträgt.
 */
function nurVorhandeneVorlagen(t: ProcessTemplate, vorlagen: readonly EmailTemplate[]): ProcessTemplate {
  const da = new Set(vorlagen.map((v) => v.id));
  const pruefen = (mails: MailRegel[]) =>
    mails.some((r) => r.vorlageId && !da.has(r.vorlageId))
      ? mails.map((r) => (r.vorlageId && !da.has(r.vorlageId) ? { ...r, vorlageId: null } : r))
      : mails;
  return {
    ...t,
    steps: t.steps.map((s) => ({
      ...s,
      mails: pruefen(s.mails),
      antworten: s.antworten.map((a) => ({ ...a, mails: pruefen(a.mails) })),
    })),
  };
}

/**
 * Pflichtenhefte, deren Anlage „Planläufe“ einen ersetzten Standard-Workflow
 * zeigt, verweisen danach auf seine eigene Fassung (gleiche Reihenfolge wie
 * `ersetzt`/`kopien`). Galt die Anlage bei der letzten Ausgabe als
 * unverändert, gilt das auch mit der Kopie (Stand unter der neuen Kennung,
 * `workflowStandWert`); sonst wandert der Stand nur mit – ebenso im Stand vor
 * der letzten Ausgabe (`standVorher`), damit „Letzte Ausgabe zurücknehmen“
 * danach keine Scheinänderungen vorschlägt.
 */
function pflichtenheftAufKopien(
  projects: AppData['projects'],
  ersetzt: ReadonlyMap<ID, ProcessTemplate>,
  kopien: readonly ProcessTemplate[],
  vorlagen: AppData['emailVorlagen'],
): AppData['projects'] {
  if (ersetzt.size === 0) return projects;
  const kopieVon = new Map([...ersetzt.values()].map((t, i) => [t.id, kopien[i]]));
  return projects.map((p) => {
    const ph = p.pflichtenheft;
    if (!ph || !ph.workflows.some((w) => kopieVon.has(w.workflowId))) return p;
    // Einen Stand umschlüsseln: `wf:<alt>` → `wf:<Kopie>`, der Wert folgt, wenn er dem ersetzten Workflow entsprach
    const umschluesseln = <S extends Record<string, PflichtenheftStandEintrag> | null | undefined>(
      stand: S,
      titel: string,
      alt: ProcessTemplate,
      kopie: ProcessTemplate,
    ): S => {
      const eintrag = stand?.[`wf:${alt.id}`];
      if (!stand || !eintrag) return stand;
      const { [`wf:${alt.id}`]: _alt, ...rest } = stand;
      const gleich = eintrag.wert === workflowStandWert(titel, alt, vorlagen);
      return { ...rest, [`wf:${kopie.id}`]: gleich ? { ...eintrag, wert: workflowStandWert(titel, kopie, vorlagen) } : eintrag } as S;
    };
    let stand = ph.stand;
    // Ein beschädigter Stand ohne Liste der Ausgaben soll die Umstellung nicht abbrechen
    const letzte = Array.isArray(ph.ausgaben) ? ph.ausgaben.at(-1) : undefined;
    let standVorher = letzte?.standVorher;
    const workflows = ph.workflows.map((w) => {
      const kopie = kopieVon.get(w.workflowId);
      const alt = ersetzt.get(w.workflowId);
      if (!kopie || !alt) return w;
      stand = umschluesseln(stand, w.titel, alt, kopie);
      standVorher = umschluesseln(standVorher, w.titel, alt, kopie);
      return { ...w, workflowId: kopie.id };
    });
    const ausgaben =
      letzte && standVorher !== letzte.standVorher ? [...ph.ausgaben.slice(0, -1), { ...letzte, standVorher }] : ph.ausgaben;
    return { ...p, pflichtenheft: { ...ph, workflows, stand, ausgaben } };
  });
}

/**
 * Ordnet die früheren Schrittarten den beiden aktuellen zu: Entscheidungen
 * bleiben Entscheidungen, alles andere – auch „Sonstiges“ und „Versand“ –
 * wird zur Aufgabe.
 */
function migriereTyp(alt: string): StepType {
  if (alt === 'gateway' || alt === 'entscheidung') return 'entscheidung';
  return 'aufgabe';
}

/**
 * Ziele, die auf keinen Schritt (mehr) zeigen – der frühere Editor entfernte
 * Schritte, ohne Verweise umzubiegen –, werden zu „nächster Schritt“. So
 * verhielten sich daraus gestartete Planläufe schon bisher.
 */
function zieleBereinigen<T extends ProcessTemplateStep | RunStep>(steps: T[]): T[] {
  const ids = new Set(steps.map((s) => s.id));
  const pruefe = (z: string | null) => (z === null || z === 'ende' || ids.has(z) ? z : null);
  return steps.map((s) => ({ ...s, naechster: pruefe(s.naechster), antworten: s.antworten.map((a) => ({ ...a, ziel: pruefe(a.ziel) })) }));
}

/**
 * Der frühere Farbmodus (Farben für eine Rot-Grün-Sehschwäche) ist entfernt.
 * Stände der aktuellen Fassung führen ihn noch unter `bearbeiter`; er entfällt
 * beim Laden – ohne neue Fassung, weil sich sonst nichts ändert. Ohne das Feld
 * kommt derselbe Bestand zurück.
 */
function ohneFarbmodus(daten: AppData): AppData {
  if (!daten.bearbeiter || !('farbmodus' in daten.bearbeiter)) return daten;
  const { farbmodus: _entfaellt, ...bearbeiter } = daten.bearbeiter as AppData['bearbeiter'] & { farbmodus?: unknown };
  return { ...daten, bearbeiter };
}

/**
 * Bis Fassung 11 fehlte in den mitgelieferten Workflows der Übergang von
 * „Rückmeldung an Planer“ zu „Erneute Vorlage von Planer“: Die Rückmeldung
 * führte zum nächsten Schritt der Liste – einer Entscheidung, deren „Nein“
 * selbst zur Rückmeldung führt –, die erneute Vorlage wurde nie erreicht.
 * Genau dieses Muster erhält den Übergang, auch in Kopien und in laufenden
 * Planläufen, solange die Rückmeldung dort noch nicht erledigt ist.
 */
/** Nur laufende Planläufe erhalten den Übergang der Rückmeldung. */
function laufVerbinden(status: string | undefined, steps: RunStep[]): RunStep[] {
  return status === 'laufend' || status === undefined ? rueckmeldungVerbinden(steps) : steps;
}

function rueckmeldungVerbinden<T extends ProcessTemplateStep | RunStep>(steps: T[]): T[] {
  const i = steps.findIndex((s) => s.name === 'Rückmeldung an Planer');
  const vorlage = steps.find((s) => s.name === 'Erneute Vorlage von Planer');
  const rueckmeldung = steps[i];
  if (!rueckmeldung || !vorlage || rueckmeldung.typ === 'entscheidung' || rueckmeldung.naechster !== null) return steps;
  if ('status' in rueckmeldung && (rueckmeldung.status === 'erledigt' || rueckmeldung.status === 'uebersprungen')) return steps;
  const folge = steps[i + 1];
  const altesMuster =
    folge?.typ === 'entscheidung' && folge.antworten.some((a) => a.ziel === rueckmeldung.id);
  const vorher = gliedern(steps as ProcessTemplateStep[]).unerreichbar;
  if (!altesMuster || !vorher.includes(vorlage.id)) return steps;
  const neu = steps.map((s) => (s === rueckmeldung ? { ...s, naechster: vorlage.id } : s));
  const nachher = gliedern(neu as ProcessTemplateStep[]).unerreichbar;
  // Kein anderer Schritt darf dadurch unerreichbar werden
  return nachher.every((id) => vorher.includes(id)) ? neu : steps;
}

/** Seite einer Funktion; ältere Bestände kennen sie nicht – Vorbelegung aus der Bezeichnung. */
function mitSeite<T extends { name: string; seite?: StandardRolle['seite'] }>(rolle: T): T & { seite: StandardRolle['seite'] } {
  return { ...rolle, seite: rolle.seite !== undefined ? rolle.seite : seiteAusFunktion(rolle.name) };
}

/**
 * Art einer Funktion; Bestände vor Fassung 18 kennen sie nicht – sie kommt aus
 * dem Funktionskatalog. Der kennt die heutigen Bezeichnungen: Eine frühere
 * („Fachtechnischer Prüfer“) zählt deshalb mit der, die sie mit der
 * Stammdaten-Fassung 7 bekommt (`umbenannt`). Eine gültige Art bleibt.
 */
function mitArt<T extends { name: string; gewerk: string | null; art?: unknown }>(rolle: T): T & { art: string } {
  return { ...rolle, art: artAus(rolle.art, umbenannt(rolle.name, rolle.gewerk), rolle.gewerk) };
}

/**
 * E-Mail-Regeln ab Fassung 15 (`mails` an Schritten und Antworten, siehe
 * domain/mailRegeln.ts) statt „Nach einer E-Mail fragen“ mit Vorlage. Bisher
 * bot „E-Mail senden“ nach jedem Abschluss die danach Zuständigen an; daraus
 * wird je Schritt bzw. Antwort eine Regel „nach dem Erledigen an die
 * Zuständigen der nächsten Schritte“ – dort, wo die Arbeit an eine andere
 * Funktion als das Planlaufmanagement übergeht (`uebergabeRegeln`). War an
 * einem Schritt „Nach einer E-Mail fragen“ gesetzt, erhält er die Regel in
 * jedem Fall, mit der hinterlegten Vorlage. Die Kennungen entstehen aus denen
 * der Schritte und Antworten: Bestand und Sicherung desselben Stands ergeben
 * dieselben Regeln.
 */
function mailRegelnFassung15<T extends ProcessTemplateStep | RunStep>(steps: T[]): T[] {
  type Frueher = { mailFrage?: boolean; mailVorlageId?: ID | null; mails?: MailRegel[] };
  const vorbelegt = uebergabeRegeln(steps);
  return steps.map((roh, i) => {
    const { mailFrage, mailVorlageId, ...s } = roh as T & Frueher;
    const ohne = (antworten: T['antworten']) => antworten.map((a) => ({ ...a, mails: a.mails ?? [] }));
    // Schon mit Regeln (nur zur Sicherheit): bleiben, wie sie sind
    if (Array.isArray(s.mails)) return { ...s, antworten: ohne(s.antworten) } as unknown as T;
    if (mailFrage) {
      const regel: MailRegel = { ...regelAnNaechste(`${s.id}-mail`), vorlageId: mailVorlageId ?? null };
      return { ...s, mails: [regel], antworten: s.antworten.map((a) => ({ ...a, mails: [] })) } as unknown as T;
    }
    return { ...s, mails: vorbelegt[i].mails, antworten: vorbelegt[i].antworten } as unknown as T;
  });
}

/** Antworten ab Fassung 13: jede Antwort außer der ersten führt (ohne Angabe) in Nacharbeit. */
function mitNacharbeit(antworten: { nacharbeit?: boolean }[]): never {
  return antworten.map((a, i) => ({ ...a, nacharbeit: a.nacharbeit ?? i > 0 })) as never;
}

/**
 * Erinnerungen ab Fassung 13: Aus der früheren „letzten Erinnerung“ wird ein
 * Eintrag – ohne Person und Durchlauf, weil beides seitdem gewechselt haben
 * kann. Zeitpunkte vor dem Start des Laufs stammen aus einem Vorgänger und
 * entfallen.
 */
function erinnerungenAus(s: RunStep, start: string | undefined): Erinnerung[] {
  if (Array.isArray(s.erinnerungen)) return s.erinnerungen;
  if (!s.letzteErinnerung || (start && s.letzteErinnerung.slice(0, 10) < start)) return [];
  return [
    { zeitpunkt: s.letzteErinnerung, contactId: null, kontaktName: '', an: '', betreff: '', anlass: null, weg: 'outlook', durchlauf: null },
  ];
}

/**
 * Wiedereingang nach einem Rücksprung vor Fassung 13: Damals wurde das Ist des
 * Auslösers gelöscht, der Eingang des neuen Durchlaufs ist unbekannt. Ein
 * anstehender Schritt in einem weiteren Durchlauf, dessen Vorgänger einen
 * früheren Durchlauf haben (bzw. der keinen Vorgänger hat), erhält das Datum
 * der Umstellung als geschätzten Eingang und einen Protokolleintrag; ein
 * erledigter solcher Schritt den Abschluss seiner Vorgänger (geschätzt).
 */
function wiedereingangSchaetzen(run: PlanRun, heute: string, zeitpunkt: string): PlanRun {
  if (run.steps.every((s) => (s.durchlauf ?? 1) <= 1)) return run;
  const verlauf = verfolgen(run.steps);
  const anstehend = new Set(anstehendeSchritte(verlauf).map((s) => s.id));
  const imVerlauf = new Set(verlauf.schritte.map((s) => s.id));
  const nachId = new Map(run.steps.map((s) => [s.id, s]));
  const protokoll: ProtokollEintrag[] = [];
  const steps = run.steps.map((s) => {
    if ((s.durchlauf ?? 1) <= 1 || s.eingangIst || !imVerlauf.has(s.id)) return s;
    const vor = (verlauf.vorgaenger.get(s.id) ?? []).map((id) => nachId.get(id)).filter((v): v is RunStep => Boolean(v));
    if (vor.length > 0 && vor.every((v) => (v.durchlauf ?? 1) >= s.durchlauf)) return s;
    if (istErledigt(s)) {
      const ist = vor.map((v) => v.istDatum).filter((d): d is string => Boolean(d)).sort().pop() ?? s.istDatum;
      return { ...s, eingangIst: ist, eingangGeschaetzt: true };
    }
    if (run.status !== 'laufend' || !anstehend.has(s.id)) return s;
    protokoll.push({
      zeitpunkt,
      bearbeiter: UMSTELLUNG_FASSUNG13,
      stepId: s.id,
      text: `Wiedereingang von „${s.name}“ war nicht gespeichert – auf ${formatDate(heute)} gesetzt, bitte prüfen`,
    });
    return { ...s, eingangIst: heute, eingangGeschaetzt: true, status: s.status === 'offen' ? ('laufend' as const) : s.status };
  });
  return protokoll.length > 0 || steps.some((s, k) => s !== run.steps[k])
    ? { ...run, steps, protokoll: [...run.protokoll, ...protokoll] }
    : run;
}

/**
 * E-Mail-Vorlagen ab Fassung 13: {{verzug}} nennt die Einheit („5 Arbeitstage“).
 * Wo eine Vorlage die Einheit selbst schreibt („seit {{verzug}} Tagen“), steht
 * fortan die reine Zahl {{verzug.zahl}}; die Sammelerinnerung kommt hinzu,
 * ab Fassung 14 die Vorlage „Versand“, ab Fassung 19 „Rückmeldung mit
 * Prüfvermerken“, ab Fassung 23 die „Sammelmahnung“. Ergänzt wird eine
 * mitgelieferte Vorlage nur, wenn sie fehlt und kein Löschvermerk sagt, dass
 * sie gelöscht wurde – am Ende der Liste, vorhandene Vorlagen (auch eine
 * eigene gleichen Namens) bleiben, wie sie sind. Die Workflows bleiben
 * unberührt – wer die neue Vorlage an einer Regel nutzen will, wählt sie im
 * Workflow-Editor.
 */
function vorlagenFassung13(vorlagen: EmailTemplate[], geloescht: Loeschvermerk[]): EmailTemplate[] {
  const zahl = (text: string) => text.replace(/\{\{\s*verzug\s*\}\}(\s+(?:Kalender|Arbeits)?[Tt]ag)/g, '{{verzug.zahl}}$1');
  const liste = vorlagen.map((v) => {
    const betreff = zahl(v.betreff);
    const text = zahl(v.text);
    return betreff === v.betreff && text === v.text ? v : { ...v, betreff, text };
  });
  const entfernt = new Set(geloescht.filter((g) => g.art === 'emailVorlage').map((g) => g.id));
  // Mitgelieferte Vorlagen, die später hinzukamen, werden ergänzt
  return [sammelVorlage(), versandVorlage(), rueckmeldungVorlage(), sammelMahnungVorlage()].reduce(
    (alle, neu) => (alle.some((v) => v.id === neu.id) || entfernt.has(neu.id) ? alle : [...alle, neu]),
    liste,
  );
}

/** Grußformeln der mitgelieferten Vorlagen bis Fassung 19. */
const GRUSS_DANK = '\n\nVielen Dank und freundliche Grüße\n{{absender}}';
const GRUSS = '\n\nMit freundlichen Grüßen\n{{absender}}';
const SAMMEL_LISTE_BIS_FASSUNG19 =
  ' stehen bei Ihnen folgende Prozessschritte aus:\n\n{{liste}}\n\nBitte geben Sie uns bis zu den genannten Terminen eine kurze Rückmeldung, damit der weitere Planlauf eingehalten werden kann.';

/**
 * Texte der mitgelieferten E-Mail-Vorlagen bis Daten-Fassung 19 – mit
 * Grußformel und {{absender}}; die Sammelerinnerung in beiden Fassungen ihres
 * ersten Satzes („im Projekt …“ und seit der Fristenliste „{{projekte}}“).
 * Nicht aus `standardVorlagen` ableiten: Die Tabelle hält fest, was früher
 * mitgeliefert war, auch wenn sich die Texte dort wieder ändern.
 */
const VORLAGENTEXTE_BIS_FASSUNG19: Record<ID, string[]> = {
  'mail-erinnerung': [
    `{{anrede}}

im Projekt „{{projekt}}“ ({{projekt.nummer}}) steht der Prozessschritt „{{schritt}}“ für den Planlauf „{{planlauf}}“ aus.

  Plan:        {{plan.nummer}} – {{plan}}
  Gewerk:      {{plan.gewerk}}
  Ihre Rolle:  {{rolle}}
  Soll-Termin: {{soll}} ({{frist}})

Bitte geben Sie uns bis zum genannten Termin eine kurze Rückmeldung, damit der weitere Planlauf eingehalten werden kann.${GRUSS_DANK}`,
  ],
  'mail-ueberfaellig': [
    `{{anrede}}

der Prozessschritt „{{schritt}}“ im Projekt „{{projekt}}“ ({{projekt.nummer}}) ist überfällig – Verzug: {{verzug}}.

  Plan:        {{plan.nummer}} – {{plan}}
  Gewerk:      {{plan.gewerk}}
  Ihre Rolle:  {{rolle}}
  Soll-Termin: {{soll}}

Da der weitere Planlauf hiervon abhängt, bitten wir um Erledigung bis spätestens Ende dieser Woche oder um eine kurze Information, bis wann mit der Rückmeldung zu rechnen ist.${GRUSS}`,
  ],
  'mail-freigabe': [
    `{{anrede}}

der Plan {{plan.nummer}} – {{plan}} wurde am {{heute}} freigegeben und kann der Bauausführung zugrunde gelegt werden.${GRUSS}`,
  ],
  'mail-uebergabe': [
    `{{anrede}}

anbei erhalten Sie den Plan {{plan.nummer}} – {{plan}} aus dem Planlauf „{{planlauf}}“ zur weiteren Bearbeitung.

Wir bitten um Rückmeldung bis zum {{soll}}.${GRUSS}`,
  ],
  'mail-sammel': [
    `{{anrede}}

im Projekt „{{projekt}}“ ({{projekt.nummer}})${SAMMEL_LISTE_BIS_FASSUNG19}${GRUSS_DANK}`,
    `{{anrede}}

{{projekte}}${SAMMEL_LISTE_BIS_FASSUNG19}${GRUSS_DANK}`,
  ],
  'mail-rueckmeldung': [
    `{{anrede}}

im Projekt „{{projekt}}“ ({{projekt.nummer}}) hat der Prozessschritt „{{ausloeser.schritt}}“ für den Plan {{plan.nummer}} – {{plan}} das Ergebnis „{{ausloeser.antwort}}“ ergeben ({{ausloeser.person}}, {{ausloeser.datum}}).

Die Prüfvermerke stellen wir Ihnen mit den geprüften Unterlagen bereit. Bitte arbeiten Sie die Vermerke ein und legen Sie den überarbeiteten Plan bis zum {{soll}} erneut vor.${GRUSS}`,
  ],
};

/**
 * Texte der mitgelieferten E-Mail-Vorlagen in Daten-Fassung 20, soweit sie
 * sich mit Fassung 21 geändert haben: „Freigabe erteilt“ nannte {{heute}}
 * statt des Tags der Freigabe. Wie VORLAGENTEXTE_BIS_FASSUNG19 nicht aus
 * `standardVorlagen` ableiten.
 */
const VORLAGENTEXTE_FASSUNG20: Record<ID, string[]> = {
  'mail-freigabe': [
    `{{anrede}}

der Plan {{plan.nummer}} – {{plan}} wurde am {{heute}} mit der Freigabe-Nr. {{freigabe.nr}} freigegeben und kann der Bauausführung zugrunde gelegt werden.`,
  ],
};

/**
 * Stellt mitgelieferte Vorlagen auf ihren heutigen Text um (`standardVorlagen`),
 * wenn ihr Text noch genau einem früher mitgelieferten aus `frueher` entspricht
 * (Zeilenenden und Leerraum am Ende zählen nicht); Name, Anlass und Betreff
 * bleiben. Selbst angelegte und geänderte Vorlagen bleiben, wie sie sind.
 * Idempotent: Ein umgestellter Text steht nicht in der Tabelle, ohne Treffer
 * kommt derselbe Bestand zurück.
 */
function mitgelieferteTexteUmstellen(daten: AppData, frueher: Record<ID, string[]>): AppData {
  const aktuell = new Map(standardVorlagen().map((v) => [v.id, v.text]));
  const normal = (text: string) => text.replace(/\r\n/g, '\n').trimEnd();
  let geaendert = false;
  const emailVorlagen = daten.emailVorlagen.map((v) => {
    const neu = aktuell.get(v.id);
    if (neu === undefined || v.text === neu || !(frueher[v.id] ?? []).includes(normal(v.text))) return v;
    geaendert = true;
    return { ...v, text: neu };
  });
  return geaendert ? { ...daten, emailVorlagen } : daten;
}

/**
 * Fassung 20 (G-2e, A-53, R-26): Die mitgelieferten Vorlagen enden ohne
 * Grußformel und ohne {{absender}} – Outlook hängt die Signatur selbst an;
 * „Freigabe erteilt“ nennt die Freigabe-Nr. ({{freigabe.nr}}), die
 * Sammelerinnerung wieder ein Projekt. Umgestellt wird eine Vorlage nur, wenn
 * ihr Text noch genau einem früher mitgelieferten entspricht
 * (VORLAGENTEXTE_BIS_FASSUNG19, `mitgelieferteTexteUmstellen`) – auf den
 * heutigen Text, also gleich mit den Änderungen späterer Fassungen.
 */
function vorlagenOhneGruss(daten: AppData): AppData {
  return mitgelieferteTexteUmstellen(daten, VORLAGENTEXTE_BIS_FASSUNG19);
}

/**
 * Fassung 21 (FE-12): „Freigabe erteilt“ nennt den Tag der Freigabe
 * ({{freigabe.datum}}) statt des Versandtags ({{heute}}) – nur, wo die Vorlage
 * noch den Text der Fassung 20 hat (VORLAGENTEXTE_FASSUNG20); selbst geänderte
 * bleiben. Idempotent wie `mitgelieferteTexteUmstellen`.
 */
function vorlageFreigabeFassung21(daten: AppData): AppData {
  return mitgelieferteTexteUmstellen(daten, VORLAGENTEXTE_FASSUNG20);
}

/** Schrittname, an dessen E-Mail-Regeln R-41 die Vorlage „Rückmeldung mit Prüfvermerken“ hinterlegt. */
const RUECKMELDUNG_SCHRITT = 'Rückmeldung an Planer';

/**
 * Fassung 20 (R-41): An allen E-Mail-Regeln der Schritte „Rückmeldung an
 * Planer“ in den Workflows – projektübergreifend und Projektvarianten –, die
 * noch keine eigene Vorlage haben („Vorlage automatisch wählen“), steht danach
 * die Vorlage „Rückmeldung mit Prüfvermerken“ – so wie in den mitgelieferten
 * Workflows (VORLAGE_NACH_SCHRITT in domain/seed.ts). Nicht, wenn es die
 * Vorlage nicht gibt (gelöscht, Löschvermerk `emailVorlage`). Schritte ohne
 * E-Mail-Regel bekommen keine, laufende Planläufe bleiben unverändert.
 * Idempotent: Regeln mit Vorlage bleiben, ohne Änderung kommt derselbe Bestand
 * zurück.
 */
function rueckmeldungsVorlageInWorkflows(daten: AppData): AppData {
  const vorlageId = rueckmeldungVorlage().id;
  const entfernt = (daten.geloescht ?? []).some((g) => g.art === 'emailVorlage' && g.id === vorlageId);
  if (entfernt || !daten.emailVorlagen.some((v) => v.id === vorlageId)) return daten;
  const mitVorlage = (mails: MailRegel[] | undefined): MailRegel[] | undefined =>
    mails && mails.some((r) => !r.vorlageId) ? mails.map((r) => (r.vorlageId ? r : { ...r, vorlageId })) : mails;
  let geaendert = false;
  const templates = daten.templates.map((t) => {
    let workflowGeaendert = false;
    const steps = t.steps.map((s) => {
      if (s.name.trim() !== RUECKMELDUNG_SCHRITT) return s;
      const mails = mitVorlage(s.mails);
      const antworten = s.antworten.map((a) => {
        const am = mitVorlage(a.mails);
        return am === a.mails ? a : { ...a, mails: am ?? [] };
      });
      if (mails === s.mails && antworten.every((a, k) => a === s.antworten[k])) return s;
      workflowGeaendert = true;
      return { ...s, mails: mails ?? [], antworten };
    });
    if (!workflowGeaendert) return t;
    geaendert = true;
    return { ...t, steps };
  });
  return geaendert ? { ...daten, templates } : daten;
}

/**
 * Hebt einen älteren Bestand auf die aktuelle Fassung. Fehlende Felder werden
 * nur ergänzt (vorhandene bleiben), damit Eingaben erhalten bleiben. Ab
 * Fassung 13: Antworten mit Nacharbeit (alle außer der ersten), Funktionen mit
 * Seite, Erinnerungen aus der letzten Erinnerung, geschätzter Wiedereingang
 * laufender Rücksprünge (siehe wiedereingangSchaetzen) und ein Basisplan für
 * jeden Lauf. Ab Fassung 14: SharePoint-Links an Kontakten (leer) und das
 * Anliegen der Versandmail an Workflow- und Laufschritten – nach dem
 * Schrittnamen der mitgelieferten Versandschritte, sonst keins. Ab Fassung 15:
 * E-Mail-Regeln an Schritten und Antworten (siehe mailRegelnFassung15). Ab
 * Fassung 16: G-Nummer und Stammdaten an Projekten, Mobil und
 * Organisationseinheit an Kontakten (leer). Ab Fassung 17: Region in den
 * Stammdaten (leer) und die Vorlagen des Pflichtenhefts je Geschäftsbereich.
 * Ab Fassung 18: Art der Funktion an den projektübergreifenden Funktionen und
 * denen der Projekte (`mitArt`) – sonst nichts Fachliches; Bezeichnungen und
 * Bestand der Funktionen stellt `stammdatenAktualisieren` um (Stammdaten-Fassung 7).
 * Ab Fassung 19: die mitgelieferte Vorlage „Rückmeldung mit Prüfvermerken“
 * (siehe vorlagenFassung13) – die E-Mail-Regeln der Workflows bleiben, wie sie sind.
 * Ab Fassung 20: ohne Vermerke, Wiedervorlagen und Gründe einer
 * Nacharbeit-Antwort (siehe ohneVermerkeUndGruende); erledigte Schritte halten
 * ihr bisheriges Soll fest (sollFesthaltenFassung20); Fristen in Arbeitstagen
 * für alle Projekte (arbeitstageFassung20); Gewerke in der Schreibweise der
 * Gewerkeliste (gewerkeWieInListeFassung20) und „PLV“ für Planverzeichnisse im
 * Katalog „Planart“ der Pflichtenhefte (planverzeichnisPlvFassung20);
 * mitgelieferte Vorlagen mit unverändertem Text ohne Grußformel und
 * {{absender}} (`vorlagenOhneGruss`) und „Rückmeldung mit Prüfvermerken“ an
 * den Regeln der Schritte „Rückmeldung an Planer“ ohne eigene Vorlage
 * (`rueckmeldungsVorlageInWorkflows`); im Pflichtenheft feste Schlüssel der
 * Abschnitte, die Kapitelverweise der Vorlagen als Platzhalter und die
 * berichtigten Sätze – nur, wo sie noch unverändert stehen
 * (`pflichtenheftFassung20`).
 * Ab Fassung 21: „Freigabe erteilt“ mit dem Tag der Freigabe statt {{heute}},
 * wo der Text der Fassung 20 unverändert steht (`vorlageFreigabeFassung21`).
 * Ab Fassung 23: die mitgelieferte Vorlage „Sammelmahnung“ (siehe
 * vorlagenFassung13) – sonst ändert die Fassung nichts, auch nicht an der
 * „Sammelerinnerung“ und an den E-Mail-Regeln der Workflows.
 */
function migriere(daten: AppData): AppData {
  if (daten.version === DATEN_VERSION) return ohneFarbmodus(daten);

  const alsAntworten = (typ: StepType, vorhanden: unknown) => {
    if (Array.isArray(vorhanden) && vorhanden.length > 0) return vorhanden as never;
    if (typ !== 'entscheidung') return [];
    return [
      { id: `ant-${Math.random().toString(36).slice(2, 9)}`, text: 'Ja', ziel: null },
      { id: `ant-${Math.random().toString(36).slice(2, 9)}`, text: 'Nein', ziel: null },
    ] as never;
  };

  // Gewerke sind gepflegte Stammdaten. Ein vorhandener Bestand bleibt
  // maßgeblich – gelöschte Gewerke kommen also nicht zurück; ergänzt wird nur,
  // was Funktionen tatsächlich führen. Beim ersten Mal entsteht die Liste aus
  // den mitgelieferten Gewerken und allem, was im Bestand vorkommt.
  const ausFunktionen = [...(daten.standardRollen ?? []), ...(daten.roles ?? [])].map((r) => r.gewerk);
  const quellen =
    daten.gewerke && daten.gewerke.length > 0
      ? [...daten.gewerke, ...ausFunktionen]
      : [...GEWERKE, ...ausFunktionen, ...(daten.documents ?? []).map((d) => d.gewerk)];
  const gewerkeBestand = [
    ...new Set(quellen.filter((g): g is string => Boolean(g && g.trim()))),
  ].sort((a, b) => a.localeCompare(b, 'de'));

  let gehoben = laeufeFassung13({
    version: DATEN_VERSION,
    stammdatenVersion: daten.stammdatenVersion ?? 0,
    gewerke: gewerkeBestand,
    // Die Rolle der angemeldeten Person entfällt: die Funktion ist immer das
    // Planlaufmanagement. Kontaktdaten spiegeln „Angemeldet als“ (ab Fassung 21;
    // der Store zieht sie nach dem Laden nach).
    bearbeiter: {
      name: eigenerName(daten.bearbeiter),
      mailNachfrage: daten.bearbeiter?.mailNachfrage ?? true,
      ...kontaktDesBearbeiters(daten.bearbeiter),
    },
    standardRollen:
      daten.standardRollen && daten.standardRollen.length > 0
        ? rollenAufteilen(daten.standardRollen).map(mitSeite).map(mitArt)
        : STANDARD_ROLLEN.map((r) => ({ ...r })),
    // E-Mail-Vorlagen werden projektübergreifend gepflegt; frühere
    // Projektvorlagen wandern beim ersten Laden in die gemeinsame Liste.
    emailVorlagen:
      daten.emailVorlagen && daten.emailVorlagen.length > 0
        ? vorlagenFassung13(daten.emailVorlagen, daten.geloescht ?? [])
        : ((daten.projects ?? []).flatMap(
            (p) => (p.settings as { emailTemplates?: EmailTemplate[] }).emailTemplates ?? [],
          ).length > 0
            ? vorlagenFassung13(
                [
                  ...new Map(
                    (daten.projects ?? [])
                      .flatMap((p) => (p.settings as { emailTemplates?: EmailTemplate[] }).emailTemplates ?? [])
                      .map((t) => [t.name, t]),
                  ).values(),
                ],
                daten.geloescht ?? [],
              )
            : standardVorlagen()),
    projects: (daten.projects ?? []).map((p) => {
      const { emailTemplates: _alt, ...settings } = p.settings as typeof p.settings & {
        emailTemplates?: EmailTemplate[];
      };
      return {
        ...p,
        markiert: p.markiert ?? true,
        // Fassung 16: G-Nummer und Stammdaten (leer)
        gNummer: p.gNummer ?? '',
        stammdaten: { ...leereStammdaten(), ...(p.stammdaten ?? {}) },
        settings,
      };
    }),
    // Fassung 18: Art der Funktion
    roles: rollenAufteilen(daten.roles ?? []).map(mitSeite).map(mitArt),
    contacts: (daten.contacts ?? []).map((c) => {
      const alt = c as unknown as { roleIds?: string[] };
      const alteRollen = daten.roles ?? [];
      const zuordnungen = c.zuordnungen ?? (alt.roleIds ?? []).map((roleId) => ({ roleId, gewerk: null }));
      return {
        ...c,
        anschrift: c.anschrift ?? '',
        // Fassung 16: Mobil und Organisationseinheit
        mobil: c.mobil ?? '',
        oe: c.oe ?? '',
        sharepointEingang: c.sharepointEingang ?? '',
        sharepointAusgang: c.sharepointAusgang ?? '',
        eigen: c.eigen ?? false,
        // Zuordnungen zeigen jetzt auf die Funktion des jeweiligen Gewerks
        zuordnungen: zuordnungen.flatMap((z) => {
          const alteRolle = alteRollen.find((r) => r.id === z.roleId);
          if (!alteRolle) return [z];
          // Funktion schon je Gewerk geführt: Die Kennung bleibt (siehe
          // rollenAufteilen), und das Gewerk der Zuordnung folgt der Funktion –
          // auch wenn es an der Zuordnung noch anders steht, bleibt die Besetzung.
          if (jeGewerkGefuehrt(alteRolle)) return [{ roleId: z.roleId, gewerk: alteRolle.gewerk ?? null }];
          const gewerke = gewerkeVon(alteRolle as never);
          if (gewerke.length === 0) return [{ roleId: z.roleId, gewerk: null }];
          // Ohne angegebenes Gewerk galt die Besetzung für alle Gewerke der Funktion
          const ziele = z.gewerk ? [z.gewerk] : gewerke;
          return ziele
            .filter((g) => gewerke.includes(g))
            .map((g) => ({ roleId: gewerkId(z.roleId, g), gewerk: g }));
        }),
      };
    }),
    documents: (daten.documents ?? []).map((d) => {
      const alt = d as unknown as Record<string, unknown>;
      // Planpakete haben keinen eigenen Planlauf mehr. Pakete, an denen ein
      // Lauf hängt, werden daher zu Planverzeichnissen – der Lauf und die
      // untergeordneten Pläne bleiben so erhalten.
      const mitLauf = (x: { id: string; kind: string }) =>
        x.kind === 'paket' && (daten.runs ?? []).some((r) => r.documentId === x.id);
      const eltern = (daten.documents ?? []).find((x) => x.id === d.parentId);
      // Ein übergeordnetes Paket ohne Lauf wird zum reinen Ordnungsmerkmal.
      const paketEltern = Boolean(eltern && eltern.kind === 'paket' && !mitLauf(eltern));
      return {
        id: d.id,
        projectId: d.projectId,
        kind: mitLauf(d) ? ('verzeichnis' as const) : d.kind,
        parentId: paketEltern ? null : (d.parentId ?? null),
        paketId: (alt.paketId as string) ?? (paketEltern ? eltern!.id : null),
        nummer: d.nummer,
        titel: d.titel,
        index: d.index ?? '',
        gewerk: d.gewerk ?? '',
        planungsphase: (alt.planungsphase as string) ?? '',
        eingangSoll: (alt.eingangSoll as string) ?? null,
        datum: (alt.datum as string) ?? null,
        bemerkung: d.bemerkung ?? '',
        // Ohne Angabe gilt gebündelt – ältere Bestände bleiben unverändert.
        planlaufModus: d.planlaufModus,
        eigenerLauf: d.eigenerLauf,
        ...(d.geaendertAm ? { geaendertAm: d.geaendertAm } : {}),
      };
    }),
    templates: (daten.templates ?? []).map((t) => ({
      ...t,
      herkunft: t.herkunft === 'standard' ? 'standard' : 'manuell',
      steps: mailRegelnFassung15(rueckmeldungVerbinden(zieleBereinigen(
        (t.steps ?? []).map((s) => {
        const typ = migriereTyp(s.typ as unknown as string);
        return {
          ...s,
          typ,
          roleName: rollenName(s.roleName),
          antworten: mitNacharbeit(alsAntworten(typ, s.antworten)),
          naechster: s.naechster ?? null,
          nachweis: s.nachweis ?? 'keine',
          // Fassung 14: Anliegen der Versandmail nach dem Schrittnamen
          versandAnliegen: s.versandAnliegen !== undefined ? s.versandAnliegen : versandAnliegenNachName(s.name),
          parallel: s.parallel ?? null,
        };
      })))),
    })),
    runs: (daten.runs ?? []).map((r) => ({
      ...r,
      index: r.index ?? (daten.documents ?? []).find((d) => d.id === r.documentId)?.index ?? '',
      status: r.status === 'abgeschlossen' || r.status === 'abgebrochen' ? r.status : 'laufend',
      abbruchGrund: r.abbruchGrund ?? null,
      abbruchDatum: r.abbruchDatum ?? null,
      abbruchArt: r.abbruchArt ?? (r.status === 'abgebrochen' ? 'ersatzlos' : null),
      abbruchNeuerIndex: r.abbruchNeuerIndex ?? null,
      protokoll: r.protokoll ?? [],
      basis: r.basis ?? null,
      steps: mailRegelnFassung15(laufVerbinden(r.status, zieleBereinigen((r.steps ?? []).map((s) => {
        const typ = migriereTyp(s.typ as unknown as string);
        return {
          ...s,
          typ,
          roleName: rollenName(s.roleName),
          antworten: mitNacharbeit(alsAntworten(typ, s.antworten)),
          parallel: s.parallel ?? null,
          eingangIst: s.eingangIst ?? null,
          eingangGeschaetzt: s.eingangGeschaetzt ?? false,
          eingangDatum: s.eingangDatum ?? null,
          abschlussInfo: s.abschlussInfo ?? null,
          historie: s.historie ?? [],
          erinnerungen: erinnerungenAus(s, r.start),
          verzugZuordnung: s.verzugZuordnung ?? [],
          nacharbeitSeite: s.nacharbeitSeite ?? null,
          blockDurchgang: s.blockDurchgang ?? 1,
          naechster: s.naechster ?? null,
          gewaehlteAntwortId: s.gewaehlteAntwortId ?? null,
          durchlauf: s.durchlauf ?? 1,
          nachweis: s.nachweis ?? 'keine',
          nachweisNummer: s.nachweisNummer ?? null,
          // Bisher fest vergebene Zuständigkeiten folgen künftig der Besetzung
          contactManuell: s.contactManuell ?? false,
          versandAnliegen: s.versandAnliegen !== undefined ? s.versandAnliegen : versandAnliegenNachName(s.name),
        };
      })))),
    })),
    geloescht: daten.geloescht ?? [],
  });
  // Fassung 20 – N-5: Vermerke, Wiedervorlagen und Gründe einer Nacharbeit-Antwort entfallen
  gehoben = ohneVermerkeUndGruende(gehoben);
  // Fassung 20 – R-43: erledigte Schritte halten ihr bisheriges Soll fest
  gehoben = sollFesthaltenFassung20(gehoben);
  // Fassung 20 – G-4c: Fristen zählen fest in Arbeitstagen, Projekte in Kalendertagen werden umgestellt
  gehoben = arbeitstageFassung20(gehoben);
  // Fassung 20 – R-5: Gewerke, die sich von der Gewerkeliste nur in der Schreibweise unterscheiden, folgen ihr
  gehoben = gewerkeWieInListeFassung20(gehoben, daten.gewerke ?? []);
  // Fassung 20 – R-13: „PLV – Planverzeichnis“ statt „PV“ im Katalog „Planart“ der Pflichtenhefte
  gehoben = planverzeichnisPlvFassung20(gehoben);
  // Fassung 20 – R-8, R-9, A-46, A-54: Kapitelschlüssel, Kapitelverweise und berichtigte Sätze im Pflichtenheft
  gehoben = pflichtenheftFassung20Bestand(gehoben, (daten.version ?? 0) < 20);
  // Fassung 20 – G-2e, A-53, R-26: mitgelieferte Vorlagen ohne Grußformel, mit Freigabe-Nr., ein Projekt je Sammel-E-Mail
  gehoben = vorlagenOhneGruss(gehoben);
  // Fassung 20 – R-41: „Rückmeldung mit Prüfvermerken“ an den E-Mail-Regeln der Schritte „Rückmeldung an Planer“
  gehoben = rueckmeldungsVorlageInWorkflows(gehoben);
  // Fassung 21 – A1: Basisplan ab Eingang Soll – Basispläne mit Eingang Soll vor dem Start ab dort nachgerechnet
  gehoben = basisplanAbEingangSollFassung21(gehoben, (daten.version ?? 0) < 21);
  // Fassung 21 – C: Vorlage Freigabe erteilt – nennt den Tag der Freigabe ({{freigabe.datum}}) statt {{heute}},
  // nur bei unverändertem Text der Fassung 20 (FE-12)
  gehoben = vorlageFreigabeFassung21(gehoben);
  // Fassung 21 – D2: Projektstatus entfällt (GF-5)
  gehoben = ohneProjektstatus(gehoben);
  // Fassung 22: Prüfberichte werden nicht gespeichert, nur als PDF erzeugt
  gehoben = ohnePruefberichte(gehoben);
  return gehoben;
}

/**
 * Fassung 21 – A1 (FE-20): Der Basisplan rechnet immer ab dem Eingang Soll,
 * auch wenn es vor dem Start des Laufs liegt (`basisplanFestlegen`); bisher
 * rechnete er dann ab dem Start. Das geplante Ende solcher Basispläne wird
 * einmal mit ihren eigenen Fristen ab dem Eingang Soll nachgerechnet
 * (`basisVerlegen`) – sonst stünden die Tage zwischen Eingang Soll und Start
 * im Terminnachweis beim Planer und im Minus unter „Kalender geändert“. Alle
 * Läufe, auch abgeschlossene und abgebrochene; Fristen, Festlegung und Grund
 * bleiben. Nur für Bestände vor Fassung 21 (`einmal`): Ab dann festgelegte
 * Basispläne rechnen schon so, und eine spätere Fassung rechnet nicht noch
 * einmal nach (sonst gingen seither geänderte freie Tage im Basisplan auf).
 */
function basisplanAbEingangSollFassung21(daten: AppData, einmal: boolean): AppData {
  if (!einmal) return daten;
  let geaendert = false;
  const runs = daten.runs.map((r) => {
    if (!r.basis) return r;
    const eingangSoll = eingangSollDesBasisplans(r.basis, r);
    if (!eingangSoll || eingangSoll >= r.start) return r;
    const feiertage = daten.projects.find((p) => p.id === r.projectId)?.settings.feiertage ?? [];
    const basis = basisVerlegen(r.basis, r, eingangSoll, feiertage);
    if (basis === r.basis) return r;
    geaendert = true;
    return { ...r, basis };
  });
  return geaendert ? { ...daten, runs } : daten;
}

/**
 * Fassung 21: Einen Projektstatus („Aktiv“, „Pausiert“, „Abgeschlossen“) gibt
 * es im Planlaufmanagement nicht mehr – das Feld `status` entfällt an den
 * Projekten, auch in eingespielten Sicherungen früherer Fassungen (sie laufen
 * über `aufbereiten` hierher). Ein abgeschlossenes Projekt wird archiviert;
 * umgestellt wird dabei nichts. Idempotent: Ohne das Feld bleibt der Bestand
 * unverändert (dieselben Objekte).
 */
function ohneProjektstatus(daten: AppData): AppData {
  if (!daten.projects.some((p) => 'status' in p)) return daten;
  return {
    ...daten,
    projects: daten.projects.map((p) => {
      if (!('status' in p)) return p;
      const { status: _entfaellt, ...rest } = p as Project & { status?: unknown };
      return rest;
    }),
  };
}

/**
 * Fassung 22: Prüfberichte zur formalen Prüfung speichert KaPlan nicht mehr –
 * der Dialog erzeugt nur die PDF (domain/pruefbericht.ts). Fassung 21 legte
 * sie kurzzeitig am Planlauf ab (`pruefberichte`); das Feld entfällt, auch in
 * eingespielten Sicherungen. Die Zeilen „Prüfbericht zur formalen Prüfung
 * erstellt …“ im Änderungsprotokoll bleiben als Verlauf. Idempotent: Ohne das
 * Feld bleibt der Bestand unverändert (dieselben Objekte).
 */
function ohnePruefberichte(daten: AppData): AppData {
  if (!daten.runs.some((r) => 'pruefberichte' in r)) return daten;
  return {
    ...daten,
    runs: daten.runs.map((r) => {
      if (!('pruefberichte' in r)) return r;
      const { pruefberichte: _entfaellt, ...rest } = r as PlanRun & { pruefberichte?: unknown };
      return rest;
    }),
  };
}

/** Wege einer vorbereiteten E-Mail – andere Einträge in `erinnerungen` waren Vermerke (Fassung 19). */
const EMAIL_WEGE: readonly string[] = ['outlook', 'web', 'kopie', 'sammel'];

/**
 * Fassung 20: Vermerke am Schritt gibt es nicht mehr. Einträge in
 * `erinnerungen`, die keine E-Mail sind (Telefonat, Besprechung, Notiz),
 * entfallen samt ihren Feldern `text`, `datum` und `wiedervorlage`; Grund und
 * Nr. des ablehnenden Berichts einer Nacharbeit-Antwort (`nacharbeitGrund`,
 * `nacharbeitBericht`) entfallen am Schritt und in seinen früheren
 * Durchläufen. `letzteErinnerung` bleibt – Vermerke setzten sie nie. Die
 * Zeilen des Änderungsprotokolls bleiben, wie sie geschrieben wurden.
 * Idempotent: Ein Bestand ohne diese Angaben bleibt unverändert (dieselben
 * Objekte).
 */
function ohneVermerkeUndGruende(daten: AppData): AppData {
  const ohneGrund = <T extends object>(x: T): T => {
    if (!('nacharbeitGrund' in x) && !('nacharbeitBericht' in x)) return x;
    const { nacharbeitGrund: _grund, nacharbeitBericht: _bericht, ...rest } = x as T & {
      nacharbeitGrund?: unknown;
      nacharbeitBericht?: unknown;
    };
    return rest as T;
  };
  const nurEmails = (liste: Erinnerung[]): Erinnerung[] => {
    const alt = liste as (Erinnerung & { text?: unknown; datum?: unknown; wiedervorlage?: unknown })[];
    if (alt.every((e) => EMAIL_WEGE.includes(e.weg) && !('text' in e) && !('datum' in e) && !('wiedervorlage' in e))) return liste;
    return alt
      .filter((e) => EMAIL_WEGE.includes(e.weg))
      .map(({ text: _text, datum: _datum, wiedervorlage: _wv, ...e }) => e);
  };
  let geaendert = false;
  const runs = daten.runs.map((r) => {
    let laufGeaendert = false;
    const steps = r.steps.map((s) => {
      const bisher = s.erinnerungen ?? [];
      const erinnerungen = nurEmails(bisher);
      const historie = (s.historie ?? []).map(ohneGrund);
      const schritt = ohneGrund(s);
      if (erinnerungen === bisher && historie.every((h, k) => h === s.historie[k]) && schritt === s) return s;
      laufGeaendert = true;
      return { ...schritt, erinnerungen, historie };
    });
    if (!laufGeaendert) return r;
    geaendert = true;
    return { ...r, steps };
  });
  return geaendert ? { ...daten, runs } : daten;
}

/**
 * Fassung 20 – R-43: Erledigte und übersprungene Schritte behalten ihr Soll,
 * wenn sich später die freien Tage ändern (`RunStep.sollFest`). Für Schritte,
 * die vor der Umstellung erledigt wurden, wird das gespeicherte Soll einmalig
 * festgehalten – bevor `durchrechnen` mit den heutigen freien Tagen (und nach
 * `arbeitstageFassung20` in Arbeitstagen) neu rechnet. Ohne Soll von Hand;
 * schon Festgehaltenes bleibt.
 */
function sollFesthaltenFassung20(daten: AppData): AppData {
  return {
    ...daten,
    runs: daten.runs.map((r) => {
      const steps = r.steps.map((s) =>
        (s.status === 'erledigt' || s.status === 'uebersprungen') && !s.sollManuell && s.sollDatum && !s.sollFest
          ? { ...s, sollFest: s.sollDatum }
          : s,
      );
      return steps.some((s, k) => s !== r.steps[k]) ? { ...r, steps } : r;
    }),
  };
}

/**
 * Fassung 20 – G-4c: Fristen zählen fest in Arbeitstagen; die Wahl in den
 * Projekteinstellungen entfällt. Projekte, die in Kalendertagen rechneten,
 * stehen danach auf Arbeitstagen – ohne Hinweis und ohne Zeile im
 * Änderungsprotokoll (auf Wunsch, KaPlan ist nicht offiziell im Einsatz). Die
 * Soll-Termine offener Schritte rechnet danach `durchrechnen` neu (das Soll
 * erledigter Schritte hält `sollFest`), der Basisplan bleibt – den Unterschied
 * zeigt der Terminnachweis unter „Kalender geändert“; alle Läufe dieser
 * Projekte tragen das unsichtbare Kennzeichen `kalendertageVorFassung20`. Läuft über schon Umgestelltes ohne Änderung.
 */
function arbeitstageFassung20(daten: AppData): AppData {
  // Nur `false` hieß Kalendertage – ein fehlender Wert galt schon vorher als Arbeitstage
  const umgestellt = new Set(daten.projects.filter((p) => p.settings.fristenInArbeitstagen === false).map((p) => p.id));
  return {
    ...daten,
    projects: daten.projects.map((p) =>
      p.settings.fristenInArbeitstagen === true ? p : { ...p, settings: { ...p.settings, fristenInArbeitstagen: true } },
    ),
    runs: umgestellt.size === 0 ? daten.runs : daten.runs.map((r) => (umgestellt.has(r.projectId) ? { ...r, kalendertageVorFassung20: true } : r)),
  };
}

/**
 * Fassung 20 – R-5: Gewerke, die sich von der Gewerkeliste nur in der Groß- und
 * Kleinschreibung unterscheiden („lst“ neben „LST“), erhalten einmalig die
 * Schreibweise der Liste – an den Einträgen der Planliste, den Funktionen
 * (projektübergreifend und in den Projekten), den Zuordnungen der Kontakte und
 * den Bezeichnungen der Gewerke in den Pflichtenheften (Schlüssel von
 * `gewerkNamen`; ein Klartext unter der Schreibweise der Liste geht vor).
 * Entstünde dabei eine zweite Funktion gleicher Bezeichnung und gleichen
 * Gewerks, bleibt die Funktion unverändert – zusammengeführt wird nichts; die
 * Zuordnungen auf sie und ihr Klartext im Pflichtenheft behalten ihre
 * Schreibweise. Maßgeblich ist die gepflegte Liste vor der Umstellung
 * (`liste`, ohne eine die mitgelieferten Gewerke); führt sie eine Schreibweise
 * mehrfach, gilt die mitgelieferte, sonst die mit den meisten Großbuchstaben.
 * Gewerke, die die Liste nicht kennt, bleiben. Die Liste führt danach nur die
 * Schreibweise der Liste – auch für eine Funktion, die ihre Schreibweise
 * behält (sonst übernähme die Umstellung auf den Funktionskatalog sie für
 * Vorlagen und ergänzte Funktionen). Ein zweiter Durchlauf ändert nichts mehr.
 */
function gewerkeWieInListeFassung20(daten: AppData, liste: readonly string[]): AppData {
  const quelle = liste.some((g) => typeof g === 'string' && g.trim()) ? liste : GEWERKE;
  const schreibweisen = new Map<string, string[]>();
  for (const g of quelle) {
    if (typeof g !== 'string' || !g.trim()) continue;
    const k = g.trim().toLowerCase();
    schreibweisen.set(k, [...(schreibweisen.get(k) ?? []), g]);
  }
  const grossbuchstaben = (g: string) => [...g].filter((z) => z !== z.toLowerCase()).length;
  const kanon = new Map<string, string>();
  for (const [k, varianten] of schreibweisen) {
    const eigene = [...new Set(varianten)];
    kanon.set(k, eigene.find((g) => GEWERKE.includes(g)) ?? [...eigene].sort((a, b) => grossbuchstaben(b) - grossbuchstaben(a))[0]);
  }
  const wieListe = (g: string) => kanon.get(g.trim().toLowerCase()) ?? g;

  // Funktionen: Bezeichnung + Gewerk dürfen je Projekt (bzw. projektübergreifend) nicht doppelt entstehen
  const schluessel = (projekt: string, name: string, gewerk: string | null) =>
    `${projekt}|${name.trim().toLowerCase()}|${gewerk ?? ''}`;
  const umschreiben = <T extends { name: string; gewerk: string | null }>(rollen: T[], projektVon: (r: T) => string): T[] => {
    const belegt = new Set(rollen.map((r) => schluessel(projektVon(r), r.name, r.gewerk)));
    return rollen.map((r) => {
      if (!r.gewerk) return r;
      const gewerk = wieListe(r.gewerk);
      if (gewerk === r.gewerk) return r;
      const neu = schluessel(projektVon(r), r.name, gewerk);
      if (belegt.has(neu)) return r;
      belegt.add(neu);
      return { ...r, gewerk };
    });
  };
  const standardRollen = umschreiben(daten.standardRollen, () => '');
  const roles = umschreiben(daten.roles, (r) => r.projectId);
  const rolleVon = new Map(roles.map((r) => [r.id, r]));

  const documents = daten.documents.map((d) => {
    const gewerk = d.gewerk ? wieListe(d.gewerk) : d.gewerk;
    return gewerk === d.gewerk ? d : { ...d, gewerk };
  });
  const contacts = daten.contacts.map((c) => {
    let anders = false;
    const zuordnungen = c.zuordnungen.map((z) => {
      if (!z.gewerk) return z;
      // Die Zuordnung folgt ihrer Funktion – auch, wenn die ihre Schreibweise behält
      const rolle = rolleVon.get(z.roleId);
      const gewerk =
        rolle?.gewerk && rolle.gewerk.trim().toLowerCase() === z.gewerk.trim().toLowerCase() ? rolle.gewerk : wieListe(z.gewerk);
      if (gewerk === z.gewerk) return z;
      anders = true;
      return { ...z, gewerk };
    });
    return anders ? { ...c, zuordnungen } : c;
  });
  // Klartext der Gewerke im Pflichtenheft: Schlüssel in der Schreibweise der Liste; den alten Schlüssel
  // behält nur, wessen Funktion im Projekt die alte Schreibweise behalten hat
  const projects = daten.projects.map((p) => {
    const namen = p.pflichtenheft?.gewerkNamen;
    if (!p.pflichtenheft || !namen) return p;
    const behalten = new Set(roles.filter((r) => r.projectId === p.id && r.gewerk).map((r) => r.gewerk as string));
    const neu: Record<string, string> = { ...namen };
    let geaendert = false;
    for (const [k, wert] of Object.entries(namen)) {
      const ziel = wieListe(k);
      if (ziel === k) continue;
      if (typeof wert === 'string' && wert.trim() && !neu[ziel]?.trim()) {
        neu[ziel] = wert;
        geaendert = true;
      }
      if (!behalten.has(k)) {
        delete neu[k];
        geaendert = true;
      }
    }
    return geaendert ? { ...p, pflichtenheft: { ...p.pflichtenheft, gewerkNamen: neu } } : p;
  });
  // Die Liste nur in ihrer Schreibweise – auch die Gewerke der Funktionen laufen über `wieListe`
  const gewerke = [
    ...new Set(
      [...daten.gewerke, ...[...standardRollen, ...roles].map((r) => r.gewerk)]
        .filter((g): g is string => Boolean(g && g.trim()))
        .map(wieListe),
    ),
  ].sort((a, b) => a.localeCompare(b, 'de'));
  return { ...daten, gewerke, standardRollen, roles, documents, contacts, projects };
}

/**
 * Fassung 20 – R-13: Planverzeichnisse heißen in der Plancodierung „PLV“. Im
 * Katalog der Kategorie „Planart“ vorhandener Pflichtenhefte wird der Eintrag
 * „PV“ mit der Bezeichnung „Planverzeichnis“ zu „PLV“ – nur dieser Eintrag und
 * nur, solange der Katalog „PLV“ nicht schon führt; die übrigen Zeilen bleiben
 * Zeichen für Zeichen, wie sie sind. Codierungen vorhandener Pläne bleiben
 * unverändert. Ein zweiter Durchlauf ändert nichts mehr.
 */
function planverzeichnisPlvFassung20(daten: AppData): AppData {
  const istCode = (code: string, gesucht: string) => code.trim().toUpperCase() === gesucht;
  let geaendert = false;
  const projects = daten.projects.map((p) => {
    const pc = p.pflichtenheft?.plancodierung;
    if (!pc || !Array.isArray(pc.kategorien)) return p;
    let anders = false;
    const kategorien = pc.kategorien.map((k) => {
      if (!/\bplanart\b/i.test(k.name ?? '') || typeof k.eintraege !== 'string') return k;
      if (eintraegeLesen(k.eintraege).some((z) => z.art === 'eintrag' && istCode(z.code, 'PLV'))) return k;
      // Zeilenweise, damit Trennung und Schreibweise der übrigen Zeilen bleiben
      const eintraege = k.eintraege.replace(/^([ \t]*)PV(?=[ \t])(.*)$/gim, (ganz: string, vor: string, rest: string) => {
        const [z] = eintraegeLesen(`PV${rest}`);
        return z?.art === 'eintrag' && istCode(z.code, 'PV') && z.bezeichnung.trim().toLowerCase() === 'planverzeichnis'
          ? `${vor}PLV${rest}`
          : ganz;
      });
      if (eintraege === k.eintraege) return k;
      anders = true;
      return { ...k, eintraege };
    });
    if (!anders || !p.pflichtenheft) return p;
    geaendert = true;
    return { ...p, pflichtenheft: { ...p.pflichtenheft, plancodierung: { ...pc, kategorien } } };
  });
  return geaendert ? { ...daten, projects } : daten;
}

/**
 * Fassung 20 – R-8, R-9, A-46, A-54: jedes Pflichtenheft über
 * `pflichtenheftFassung20` (domain/pflichtenheft.ts) – feste Schlüssel der
 * Abschnitte, mit `berichtigen` (Umstieg von einer früheren Fassung) die
 * Kapitelverweise als Platzhalter und die berichtigten Sätze, wo sie noch
 * wörtlich stehen; stellt die gespeicherten Stände auf die Schlüssel der
 * Abschnitte um. Idempotent: Ohne Änderung kommt derselbe Bestand zurück.
 */
function pflichtenheftFassung20Bestand(daten: AppData, berichtigen: boolean): AppData {
  let geaendert = false;
  const projects = daten.projects.map((p) => {
    if (!p.pflichtenheft) return p;
    const pflichtenheft = pflichtenheftFassung20(p.pflichtenheft, berichtigen);
    if (pflichtenheft === p.pflichtenheft) return p;
    geaendert = true;
    return { ...p, pflichtenheft };
  });
  return geaendert ? { ...daten, projects } : daten;
}

/**
 * Nach dem Umbau der Felder: geschätzter Wiedereingang, Status passend zum Weg
 * (anstehend = „laufend“) und Basisplan für jeden Lauf, der noch keinen hat
 * (festgelegt mit dem Stand der Umstellung).
 */
function laeufeFassung13(daten: AppData): AppData {
  const heute = today();
  const zeitpunkt = new Date().toISOString();
  return {
    ...daten,
    runs: daten.runs.map((r) => {
      const geschaetzt = wiedereingangSchaetzen(r, heute, zeitpunkt);
      const steps = geschaetzt.status === 'laufend' ? statusAbgleichen(geschaetzt.steps) : geschaetzt.steps;
      const lauf = steps === geschaetzt.steps ? geschaetzt : { ...geschaetzt, steps };
      if (lauf.basis) return lauf;
      const project = daten.projects.find((p) => p.id === lauf.projectId);
      const doc = daten.documents.find((d) => d.id === lauf.documentId);
      return { ...lauf, basis: basisplanFestlegen(lauf, project, doc, 'bei Umstellung auf Fassung 13 festgelegt', zeitpunkt) };
    }),
  };
}

/**
 * Ergebnis des Speicherns: gespeichert, Speicher voll, Speicher nicht nutzbar
 * (gesperrt) – oder `ueberholt`: Der Stand dieses Fensters ließ sich nicht
 * speichern, und inzwischen hat ein anderes Fenster gespeichert. Dann schreibt
 * KaPlan ihn auch nicht mehr, wenn wieder Platz ist; er überschriebe jenes.
 */
export type SpeicherZustand = 'ok' | 'voll' | 'gesperrt' | 'ueberholt';

/** Zustand vor dem ersten Speichern – `ok`, außer das Fenster hält noch einen nicht gespeicherten Stand. */
export function speicherZustandBeimLaden(): SpeicherZustand {
  const gehalten = ungespeicherterStand(KEY);
  return !gehalten ? 'ok' : gehalten.ueberholt ? 'ueberholt' : 'voll';
}

/**
 * Speichert den Bestand. Ist der Speicher voll, werden Rohkopien
 * (`<Schlüssel>.vor-fassung-<n>`, `<Schlüssel>.vor-einspielen-…`) entfernt,
 * bis er passt – zuerst die vor einer Umstellung (die eigenen vor denen
 * anderer Bereiche und des Projektregisters), dann die vor dem Einspielen,
 * gleich welchen Bereichs, die älteste zuerst (`nachRaeumenSpeichern`).
 * Liefert, ob der Bestand gespeichert ist bzw. warum nicht – dann zeigt die
 * Anwendung einen dauerhaften Hinweis, und der Stand bleibt im Fenster
 * festgehalten (`ungespeichertHalten`), bis er gespeichert ist oder jemand
 * ausdrücklich den gespeicherten übernimmt.
 */
export function speichereDaten(daten: AppData): SpeicherZustand {
  const zustand = ungespeicherterStand(KEY)?.ueberholt ? 'ueberholt' : schreiben(daten);
  if (zustand === 'ok') ungespeichertVergessen(KEY);
  else ungespeichertHalten(KEY, daten);
  return zustand;
}

function schreiben(daten: AppData): Exclude<SpeicherZustand, 'ueberholt'> {
  const text = JSON.stringify(daten);
  try {
    localStorage.setItem(KEY, text);
    return 'ok';
  } catch (err) {
    if (!speicherVoll(err)) {
      console.warn('Daten konnten nicht lokal gespeichert werden:', err);
      return 'gesperrt';
    }
  }
  try {
    return nachRaeumenSpeichern(KEY, text) ? 'ok' : 'voll';
  } catch (err) {
    console.warn('Daten konnten nicht lokal gespeichert werden:', err);
    return speicherVoll(err) ? 'voll' : 'gesperrt';
  }
}

export function loescheDaten(): void {
  localStorage.removeItem(KEY);
}

/**
 * Legt den gespeicherten Text unverändert als
 * `<Schlüssel>.vor-einspielen-<Zeitpunkt>` ab – vor dem Einspielen einer
 * Sicherung, wenn er sich nicht laden ließ und sonst ohne Kopie überschrieben
 * würde. Wie die Rohkopien vor einer Umstellung räumt das Speichern sie, wenn
 * der Speicher voll ist (src/shared/speicher.ts). Liefert `gescheitert`, wenn
 * die Kopie nicht in den Speicher passt – dann fragt der Dialog nach.
 */
export function rohkopieVorEinspielen(): RohkopieErgebnis {
  return rohkopieAnlegen(KEY);
}

function herunterladen(text: string, dateiname: string): void {
  const blob = new Blob([text], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = dateiname;
  a.click();
  URL.revokeObjectURL(url);
}

/** Lädt den gesamten Bestand als JSON-Datei herunter – mit dem Archivstand seiner Projekte aus dem Projektregister. */
export function exportiereDaten(daten: AppData): void {
  const inhalt = { ...daten, ...archivFuerSicherung('planlauf', daten.projects.map((p) => p.id)) };
  herunterladen(JSON.stringify(inhalt, null, 2), `planlauf-export-${today()}.json`);
}

/**
 * Lädt den gespeicherten Rohtext herunter – unverändert, auch wenn er sich
 * nicht lesen lässt oder aus einer neueren Fassung stammt (Hinweisleiste nach
 * einem Ladefehler). Liefert false, wenn nichts gespeichert ist.
 */
export function rohdatenHerunterladen(): boolean {
  let roh: string | null = null;
  try {
    roh = localStorage.getItem(KEY);
  } catch {
    return false;
  }
  if (roh === null) return false;
  herunterladen(roh, `planlauf-gespeicherter-stand-${today()}.json`);
  return true;
}
