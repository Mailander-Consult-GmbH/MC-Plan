/**
 * Änderungen am Bestand als reine Funktionen – der Store (store/store.tsx)
 * ruft sie innerhalb von `mutate` mit dem jeweils aktuellen Stand auf. So
 * rechnen auch Sammelaktionen und mehrere Aufrufe hintereinander nie mit einer
 * veralteten Kopie.
 */
import { addDays, formatDate, today } from '../../../shared/dates';
import { aktuelleSchritte, istErledigt } from './ablauf';
import { laufStand } from './abgleichEintraege';
import { aenderungenAufLauf, schrittStatusSetzen, type Abschluss, type Aenderung } from './abschluss';
import {
  eigeneKontakteSichern,
  ersterSchrittOffen,
  kontaktName,
  laufUebernehmen,
  planlaufName,
  recalcRun,
  rolleFuerSchritt,
  zustaendigeRolle,
  zustaendigkeitenNachziehen,
  type AbschlussKontext,
} from './engine';
import type { EingangSollAenderung } from './planlisteAktionen';
import { protokollNachziehen } from './protokoll';
import { basisVerlegen, eingangSollDesBasisplans } from './simulation';
import { ablaufStandNachziehen } from './workflowVergleich';
import {
  funktionsName,
  hatEigenenPlanlauf,
  istAktuellerLauf,
  type Antwort,
  type AppData,
  type ID,
  type ISODate,
  type Loeschvermerk,
  type MailRegel,
  type PlanDocument,
  type PlanRun,
  type ProcessTemplate,
  type Role,
  type RunStep,
  type StandardRolle,
  type Zuordnung,
} from './types';

/** Wer wann eine Änderung vornimmt. */
export interface Vorgang {
  /** ISO-Zeitstempel. */
  zeitpunkt: string;
  bearbeiter: string;
  heute?: ISODate;
}

/** Funktionen, Kontakte, Gewerk und Bearbeiter für die Momentaufnahme beim Abschluss eines Schritts. */
export function kontextFuer(daten: AppData, run: Pick<PlanRun, 'projectId' | 'documentId'>): AbschlussKontext {
  return {
    rollen: daten.roles.filter((r) => r.projectId === run.projectId),
    kontakte: daten.contacts.filter((c) => c.projectId === run.projectId),
    gewerk: daten.documents.find((d) => d.id === run.documentId)?.gewerk ?? '',
    bearbeiter: daten.bearbeiter?.name ?? '',
  };
}

/** Rechnet einen Lauf mit den Einstellungen seines Projekts und seinem Eintrag neu. */
export function laufRechnen(daten: AppData, run: PlanRun, heute?: ISODate): PlanRun {
  return recalcRun(
    run,
    daten.projects.find((p) => p.id === run.projectId),
    daten.documents.find((d) => d.id === run.documentId),
    heute ?? today(),
  );
}

/** Der Tag, für den die Termine eines Bestands gerechnet sind – gemerkt am Bestand selbst, nie gespeichert. */
const rechentag = new WeakMap<AppData, ISODate>();

/** Merkt, dass alle Läufe dieses Bestands eben für `heute` gerechnet wurden (`termineAb`). */
export function gerechnetFuer(daten: AppData, heute: ISODate): AppData {
  rechentag.set(daten, heute);
  return daten;
}

/**
 * Der Bestand mit den Terminen ab `heute`, nur für die Anzeige: Das Soll
 * künftiger Schritte zählt frühestens ab heute, steht aber so am Schritt, wie
 * es beim Laden bzw. mit der letzten Änderung gerechnet wurde. Blieb das
 * Fenster seither über Mitternacht offen, zeigten Planlauf, Langfassung und
 * Terminmatrix sonst andere Termine als nach dem Neuladen. Gerechnet wird nur,
 * wenn der Bestand nicht schon für diesen Tag gerechnet ist; ändert sich kein
 * Lauf, kommt derselbe Bestand zurück.
 */
export function termineAb(daten: AppData, heute: ISODate): AppData {
  if (rechentag.get(daten) === heute) return daten;
  const runs = daten.runs.map((r) => laufRechnen(daten, r, heute));
  return runs.some((r, i) => r !== daten.runs[i]) ? { ...daten, runs } : daten;
}

/** Ersetzt einen Lauf (Rückgabe von `fn`); unbekannte Läufe bleiben, wie sie sind. */
export function laufAendern(daten: AppData, runId: ID, fn: (run: PlanRun) => PlanRun): AppData {
  let geaendert = false;
  const runs = daten.runs.map((r) => {
    if (r.id !== runId) return r;
    const neu = fn(r);
    if (neu !== r) geaendert = true;
    return neu;
  });
  return geaendert ? { ...daten, runs } : daten;
}

/* ------------------------------------------------------------------ */
/* Eine Änderung anwenden (Kern von mutate im Store)                   */
/* ------------------------------------------------------------------ */

/**
 * Wendet eine Aktion an und zieht alles Abgeleitete nach: die eigene Person
 * in ihren markierten Projekten, Zuständigkeiten aus der Besetzung, den
 * Basisplan bei einem erstmals nachgetragenen Eingang Soll (`basisNachtragen`),
 * Termine aller Läufe, das Änderungsprotokoll der Läufe, den
 * Änderungszeitpunkt geänderter Objekte und zuletzt das Kennzeichen
 * „eigener Planlauf“ (`eigeneLaeufeNachziehen`) – danach, weil es niemand
 * geändert hat: Ein Eintrag, den die Aktion nicht berührt, behält seinen
 * Änderungszeitpunkt. `protokoll: false` (Ersetzen, Zurücksetzen, Abgleich)
 * lässt Protokoll und Änderungszeitpunkte aus. Liefert `alt`, wenn die Aktion
 * nichts ändert.
 */
export function bestandAendern(
  alt: AppData,
  fn: (d: AppData, vorgang: Vorgang) => AppData,
  optionen: { zeitpunkt: string; heute: ISODate; protokoll?: boolean },
  neueId: (prefix: string) => ID,
): AppData {
  const { zeitpunkt, heute } = optionen;
  const roh = fn(alt, { zeitpunkt, heute, bearbeiter: alt.bearbeiter?.name ?? '' });
  if (roh === alt) return alt;
  const neu = zustaendigkeitenNachziehen(eigeneKontakteSichern(roh, neueId));
  const gerechnet: AppData = { ...neu, runs: neu.runs.map((r) => laufRechnen(neu, basisNachtragen(neu, r), heute)) };
  if (optionen.protokoll === false) return gerechnetFuer(eigeneLaeufeNachziehen(gerechnet), heute);
  const mitProtokoll = protokollNachziehen(alt, gerechnet, gerechnet.bearbeiter?.name ?? '', zeitpunkt);
  return gerechnetFuer(eigeneLaeufeNachziehen(geaendertAmSetzen(alt, mitProtokoll, zeitpunkt)), heute);
}

/* ------------------------------------------------------------------ */
/* Laufender Planlauf eines Plans im Planverzeichnis                   */
/* ------------------------------------------------------------------ */

/**
 * Ein Plan, zu dem ein Planlauf läuft, hat ihn als eigenen: Steht er in einem
 * gebündelten Planverzeichnis ohne `eigenerLauf`, bekommt er das Kennzeichen.
 * Sonst führten ihn Fristen, Übersicht, Planläufe und Export nicht
 * (`hatEigenenPlanlauf`), und niemand verfolgte den Lauf. Zustandsbasiert –
 * nach jeder Änderung (`bestandAendern`) und beim Laden wie beim Einspielen
 * einer Sicherung (`aufbereiten` in store/storage.ts) –, damit es für jeden Weg
 * gilt, auf dem Planlauf und Verzeichnis zusammenkommen.
 *
 * Nur ein laufender Planlauf zählt, nicht jeder aktuelle: Ein Plan mit
 * abgeschlossenem Lauf kann im Planlauf seines Verzeichnisses mitlaufen (ältere
 * Bestände, ein Plan, der beim Abgleich ohne sein Verzeichnis kam) – er bliebe
 * sonst nicht darin. Dieselbe Grenze zieht der Abgleich (`konsistenzVerstoesse`).
 */
export function eigeneLaeufeNachziehen(daten: AppData): AppData {
  const laeuft = new Set(daten.runs.filter((r) => r.status === 'laufend').map((r) => r.documentId));
  const nachId = new Map(daten.documents.map((d) => [d.id, d]));
  let geaendert = false;
  const documents = daten.documents.map((d) => {
    if (d.kind !== 'plan' || !d.parentId || d.eigenerLauf || !laeuft.has(d.id)) return d;
    const eltern = nachId.get(d.parentId);
    if (hatEigenenPlanlauf(d, eltern ? [eltern] : [])) return d;
    geaendert = true;
    return { ...d, eigenerLauf: true };
  });
  return geaendert ? { ...daten, documents } : daten;
}

/* ------------------------------------------------------------------ */
/* Basisplan und Eingang Soll                                          */
/* ------------------------------------------------------------------ */

/**
 * Erstmals nachgetragenes Eingang Soll: Hat ein aktueller Lauf einen Basisplan
 * ohne Eingang Soll (Beginn am Start) und hat sein Eintrag jetzt eines,
 * während der erste Schritt im ersten Durchlauf noch offen ist, wird der
 * Basisplan auf dieses Datum gelegt (`basisVerlegen` – Fristen, Festlegung und
 * Grund bleiben). Das ist keine Verschiebung und erzeugt keinen Posten. Jede
 * weitere Änderung eines vorhandenen Eingang Soll verschiebt den Basisplan
 * nicht – sie steht im Terminnachweis als „Eingang Soll gegenüber dem
 * Basisplan verschoben“; neu festgelegt wird er nur mit „Basis neu
 * festlegen …“. Zustandsbasiert (in jedem `bestandAendern`), damit
 * Eintragsdialog, Import und Sammelaktion gleich wirken.
 */
export function basisNachtragen(daten: AppData, run: PlanRun): PlanRun {
  if (!run.basis || !istAktuellerLauf(run) || eingangSollDesBasisplans(run.basis, run) !== null) return run;
  const doc = daten.documents.find((d) => d.id === run.documentId);
  if (!doc?.eingangSoll || !ersterSchrittOffen(run)) return run;
  const feiertage = daten.projects.find((p) => p.id === run.projectId)?.settings.feiertage ?? [];
  const basis = basisVerlegen(run.basis, run, doc.eingangSoll, feiertage);
  return basis === run.basis ? run : { ...run, basis };
}

/**
 * Eingang Soll und Basisplan eines Plans, der den Lauf seines Verzeichnisses
 * übernimmt (`laufUebernehmen` – „Aus dem Verzeichnislauf herauslösen …“,
 * „Alle Pläne einzeln weiterführen …“, Verzeichnis löschen):
 * * Hat der Plan ein eigenes Eingang Soll und ist der erste Schritt des
 *   übernommenen Laufs im ersten Durchlauf noch offen, beginnt sein Basisplan
 *   an diesem Datum (`basisVerlegen`) – kein Posten „Eingang Soll gegenüber
 *   dem Basisplan verschoben“.
 * * Sonst (kein eigenes Eingang Soll oder Eingang schon erledigt) erhält der
 *   Plan das Eingang Soll des Verzeichnisses; der Basisplan läuft unverändert
 *   weiter.
 */
export function herausgeloesterPlan<L extends Pick<PlanRun, 'start' | 'steps' | 'basis'>>(
  plan: PlanDocument,
  verzeichnis: Pick<PlanDocument, 'eingangSoll'> | undefined,
  lauf: L,
  feiertage: ISODate[],
): { plan: PlanDocument; lauf: L } {
  if (plan.eingangSoll && ersterSchrittOffen(lauf)) {
    return lauf.basis ? { plan, lauf: { ...lauf, basis: basisVerlegen(lauf.basis, lauf, plan.eingangSoll, feiertage) } } : { plan, lauf };
  }
  const eingangSoll = verzeichnis?.eingangSoll ?? null;
  return { plan: plan.eingangSoll === eingangSoll ? plan : { ...plan, eingangSoll }, lauf };
}

/**
 * Text der Rückfrage „Plan herauslösen?“ – im Eintragsdialog, in der
 * Planlaufliste und (mit `hier`) im Planlauf des Verzeichnisses selbst. Solange
 * der erste Schritt offen ist, nennt er das Eingang Soll, mit dem der eigene
 * Planlauf beginnt (`herausgeloesterPlan`), und wenn es nicht das des
 * Verzeichnisses ist, auch dieses.
 */
export function herausloesenText(
  plan: PlanDocument,
  verzeichnis: Pick<PlanDocument, 'eingangSoll'> | undefined,
  lauf: PlanRun,
  hier = false,
): string {
  const datum = (d: ISODate | null | undefined) => (d ? formatDate(d) : 'keines');
  const eingangSoll = ersterSchrittOffen(lauf)
    ? herausgeloesterPlan(plan, verzeichnis, { ...lauf, basis: null }, []).plan.eingangSoll
    : null;
  const abweichend = eingangSoll !== (verzeichnis?.eingangSoll ?? null);
  const beginn = eingangSoll
    ? ` Sein Planlauf beginnt mit dem Eingang Soll ${datum(eingangSoll)}${
        abweichend ? ` aus dem Plan (im Verzeichnis: ${datum(verzeichnis?.eingangSoll)})` : ''
      }.`
    : '';
  return `„${plan.titel}“ erhält einen eigenen Planlauf und übernimmt dazu den Stand ${
    hier ? 'dieses Laufs' : `von „${lauf.name}“`
  } – erledigte Schritte bleiben erledigt.${beginn} ${
    hier ? 'Dieser Lauf' : 'Der Lauf des Verzeichnisses'
  } geht für die übrigen Pläne weiter.`;
}

/* ------------------------------------------------------------------ */
/* Änderungszeitpunkt                                                  */
/* ------------------------------------------------------------------ */

function stempeln<T extends { id: ID; geaendertAm?: string }>(alt: T[], neu: T[], zeitpunkt: string): T[] {
  if (alt === neu) return neu;
  const vorher = new Map(alt.map((x) => [x.id, x]));
  let geaendert = false;
  const liste = neu.map((x) => {
    if (vorher.get(x.id) === x || x.geaendertAm === zeitpunkt) return x;
    geaendert = true;
    return { ...x, geaendertAm: zeitpunkt };
  });
  return geaendert ? liste : neu;
}

/**
 * Setzt `geaendertAm` an Projekten, Einträgen, Kontakten, Funktionen und
 * Workflows, deren Objekt sich gegenüber `alt` geändert hat (Vergleich der
 * Referenz – unveränderte Objekte behalten ihre Referenz); an Workflows dazu,
 * wann sich ihr Ablauf zuletzt geändert hat (`ablaufStandNachziehen`).
 */
export function geaendertAmSetzen(alt: AppData, neu: AppData, zeitpunkt: string): AppData {
  if (alt === neu) return neu;
  const projects = stempeln(alt.projects, neu.projects, zeitpunkt);
  const documents = stempeln(alt.documents, neu.documents, zeitpunkt);
  const contacts = stempeln(alt.contacts, neu.contacts, zeitpunkt);
  const roles = stempeln(alt.roles, neu.roles, zeitpunkt);
  const templates = ablaufStandNachziehen(alt, { ...neu, templates: stempeln(alt.templates, neu.templates, zeitpunkt) }, zeitpunkt);
  if (
    projects === neu.projects &&
    documents === neu.documents &&
    contacts === neu.contacts &&
    roles === neu.roles &&
    templates === neu.templates
  ) {
    return neu;
  }
  return { ...neu, projects, documents, contacts, roles, templates };
}

/* ------------------------------------------------------------------ */
/* Löschen mit Vermerk                                                 */
/* ------------------------------------------------------------------ */

/** Ein Löschvermerk (für den Abgleich mit Sicherungen). */
export function loeschvermerk(
  art: Loeschvermerk['art'],
  was: { id: ID; geaendertAm?: string },
  projectId: ID | null,
  bezeichnung: string,
  vorgang: Vorgang,
  bekannt: Loeschvermerk['bekannt'] = was.geaendertAm ? [Date.parse(was.geaendertAm)] : [],
): Loeschvermerk {
  return { id: was.id, art, projectId, bezeichnung, am: vorgang.zeitpunkt, bearbeiter: vorgang.bearbeiter, bekannt };
}

const eintragName = (d: Pick<PlanDocument, 'nummer' | 'titel'>) => [d.nummer, d.titel].filter(Boolean).join(' – ');

/** Vermerke für gelöschte Läufe – mit ihren Protokollzeilen und ihrem Stand. */
function laufVermerke(runs: PlanRun[], vorgang: Vorgang): Loeschvermerk[] {
  return runs.map((r) =>
    loeschvermerk('lauf', r, r.projectId, r.name, vorgang, [...new Set(r.protokoll.map((p) => Date.parse(p.zeitpunkt))), laufStand(r)]),
  );
}

/**
 * Löscht ein Projekt samt Funktionen, Kontakten, Einträgen, Planläufen und
 * Projekt-Workflows – mit einem Löschvermerk für jedes Element.
 */
export function projektLoeschen(daten: AppData, id: ID, vorgang: Vorgang): AppData {
  const projekt = daten.projects.find((p) => p.id === id);
  if (!projekt) return daten;
  const imProjekt = <T extends { projectId: ID | null }>(x: T) => x.projectId === id;
  const vermerke: Loeschvermerk[] = [
    loeschvermerk('projekt', projekt, id, [projekt.nummer, projekt.name].filter(Boolean).join(' '), vorgang),
    ...daten.roles.filter(imProjekt).map((r) => loeschvermerk('funktion', r, id, funktionsName(r), vorgang)),
    ...daten.contacts.filter(imProjekt).map((c) => loeschvermerk('kontakt', c, id, kontaktName(c), vorgang)),
    ...daten.documents.filter(imProjekt).map((d) => loeschvermerk('eintrag', d, id, eintragName(d), vorgang)),
    ...laufVermerke(daten.runs.filter(imProjekt), vorgang),
    ...daten.templates.filter(imProjekt).map((t) => loeschvermerk('workflow', t, id, t.name, vorgang)),
  ];
  return {
    ...daten,
    projects: daten.projects.filter((p) => p.id !== id),
    roles: daten.roles.filter((r) => !imProjekt(r)),
    contacts: daten.contacts.filter((c) => !imProjekt(c)),
    documents: daten.documents.filter((d) => !imProjekt(d)),
    runs: daten.runs.filter((r) => !imProjekt(r)),
    templates: daten.templates.filter((t) => !imProjekt(t)),
    geloescht: [...(daten.geloescht ?? []), ...vermerke],
  };
}

/** Löscht ein Gewerk samt seiner Funktionen (Stammdaten und Projekte) und deren Besetzung. */
export function gewerkLoeschen(daten: AppData, name: string, vorgang: Vorgang): AppData {
  const gleich = (g: string | null) => (g ?? '').trim().toLowerCase() === name.trim().toLowerCase();
  const rollen = daten.roles.filter((r) => gleich(r.gewerk));
  const rollenIds = new Set(rollen.map((r) => r.id));
  const standard = daten.standardRollen.filter((r) => gleich(r.gewerk));
  const gewerk = daten.gewerke.find((g) => gleich(g));
  return {
    ...daten,
    gewerke: daten.gewerke.filter((g) => !gleich(g)),
    standardRollen: daten.standardRollen.filter((r) => !gleich(r.gewerk)),
    roles: daten.roles.filter((r) => !rollenIds.has(r.id)),
    contacts: daten.contacts.map((c) =>
      c.zuordnungen.some((z) => rollenIds.has(z.roleId))
        ? { ...c, zuordnungen: c.zuordnungen.filter((z) => !rollenIds.has(z.roleId)) }
        : c,
    ),
    geloescht: [
      ...(daten.geloescht ?? []),
      ...(gewerk ? [loeschvermerk('gewerk', { id: gewerk }, null, gewerk, vorgang)] : []),
      ...standard.map((r) => loeschvermerk('funktion', r, null, funktionsName(r), vorgang)),
      ...rollen.map((r) => loeschvermerk('funktion', r, r.projectId, funktionsName(r), vorgang)),
    ],
  };
}

/** Löscht eine Projektfunktion samt ihrer Besetzung. */
export function funktionLoeschen(daten: AppData, id: ID, vorgang: Vorgang): AppData {
  const rolle = daten.roles.find((r) => r.id === id);
  if (!rolle) return daten;
  return {
    ...daten,
    roles: daten.roles.filter((r) => r.id !== id),
    contacts: daten.contacts.map((c) =>
      c.zuordnungen.some((z) => z.roleId === id) ? { ...c, zuordnungen: c.zuordnungen.filter((z) => z.roleId !== id) } : c,
    ),
    geloescht: [...(daten.geloescht ?? []), loeschvermerk('funktion', rolle, rolle.projectId, funktionsName(rolle), vorgang)],
  };
}

/* ------------------------------------------------------------------ */
/* Funktionen ändern – Umbenennen zieht die Namensverweise mit         */
/* ------------------------------------------------------------------ */

const gleicherName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Wurde die Funktion umbenannt (nicht nur anders geschrieben)? Dann müssen ihre Namensverweise mit. */
const umbenannt = (alt: string, neu: string) => alt.trim() !== '' && neu.trim() !== '' && !gleicherName(alt, neu);

/**
 * Setzt in Schritten (Workflow wie Planlauf) die neue Bezeichnung einer
 * Funktion ein: am Schritt (`roleName`) und in seinen E-Mail-Regeln „an
 * Funktion“ – beide nennen die Funktion nur beim Namen. Ohne Treffer kommt
 * dieselbe Liste zurück (unveränderte Workflows behalten ihren Änderungszeitpunkt).
 */
function funktionInSchrittenUmbenennen<T extends { roleName: string; mails: MailRegel[]; antworten: Antwort[] }>(
  steps: T[],
  alt: string,
  neu: string,
): T[] {
  const trifft = (regeln: MailRegel[] | undefined) => (regeln ?? []).some((r) => gleicherName(r.roleName, alt));
  const regelnNeu = (regeln: MailRegel[]) =>
    trifft(regeln) ? regeln.map((r) => (gleicherName(r.roleName, alt) ? { ...r, roleName: neu } : r)) : regeln;
  let geaendert = false;
  const liste = steps.map((s) => {
    const amSchritt = gleicherName(s.roleName, alt);
    if (!amSchritt && !trifft(s.mails) && !s.antworten.some((a) => trifft(a.mails))) return s;
    geaendert = true;
    return {
      ...s,
      roleName: amSchritt ? neu : s.roleName,
      ...(trifft(s.mails) ? { mails: regelnNeu(s.mails) } : {}),
      antworten: s.antworten.map((a) => (trifft(a.mails) ? { ...a, mails: regelnNeu(a.mails) } : a)),
    };
  });
  return geaendert ? liste : steps;
}

/**
 * Ändert eine Projektfunktion.
 *
 * * Wechselt ihr Gewerk, folgt das Gewerk an den Zuordnungen der Personen, die
 *   sie besetzen: Es spiegelt dort nur die Funktion, und ein stehengebliebenes
 *   Gewerk zöge beim Abgleich mit einer Sicherung ein Gewerk mit, das die
 *   Funktion nicht mehr führt.
 * * Wird sie umbenannt, ziehen die Schritte der Planläufe des Projekts mit, für
 *   die bisher genau diese Funktion galt (die besetzte des Gewerks ihres
 *   Eintrags, sonst die besetzte übergreifende – siehe zustaendigeRolle), samt
 *   ihren E-Mail-Regeln „an Funktion“: Schritte nennen die Funktion nur beim Namen
 *   und stünden sonst ohne zuständige Person da. Führt das Projekt die neue
 *   Bezeichnung im Gewerk eines Laufs schon, gilt dort danach die Funktion des
 *   Gewerks – die Schritte ziehen trotzdem mit und gehen an deren Person, wie
 *   die Schritte neuer Planläufe (die alte Bezeichnung gilt für sie nicht mehr).
 *   Wechselt die Funktion zugleich in ein anderes Gewerk, gilt sie für diese
 *   Läufe nicht mehr – ihre Schritte behalten die alte Bezeichnung. Die
 *   Workflows des Projekts ziehen mit, wenn im Projekt keine Funktion mehr die
 *   alte Bezeichnung trägt; führt sie ein anderes Gewerk weiter, bleibt sie
 *   dort stehen (Workflows unterscheiden keine Gewerke). Übergreifende
 *   Workflows bleiben unberührt.
 */
export function funktionAendern(daten: AppData, id: ID, patch: Partial<Role>): AppData {
  const alt = daten.roles.find((r) => r.id === id);
  if (!alt) return daten;
  const neu: Role = { ...alt, ...patch };
  let d: AppData = { ...daten, roles: daten.roles.map((r) => (r.id === id ? neu : r)) };

  const gewerkGewechselt = (neu.gewerk ?? null) !== (alt.gewerk ?? null);
  if (gewerkGewechselt) {
    const veraltet = (z: Zuordnung) => z.roleId === id && (z.gewerk ?? null) !== (neu.gewerk ?? null);
    d = {
      ...d,
      contacts: d.contacts.map((c) =>
        c.zuordnungen.some(veraltet)
          ? { ...c, zuordnungen: c.zuordnungen.map((z) => (veraltet(z) ? { ...z, gewerk: neu.gewerk } : z)) }
          : c,
      ),
    };
  }

  if (umbenannt(alt.name, neu.name)) {
    const vorher = daten.roles.filter((r) => r.projectId === alt.projectId);
    const nachher = d.roles.filter((r) => r.projectId === alt.projectId);
    const gewerkVon = new Map(daten.documents.map((x) => [x.id, x.gewerk]));
    // Die Besetzung ändert sich hier nicht – ein Gewerkwechsel zieht oben nur das Gewerk an den Zuordnungen mit
    const kontakte = daten.contacts.filter((c) => c.projectId === alt.projectId);
    const runs = d.runs.map((r) => {
      if (r.projectId !== alt.projectId) return r;
      const gewerk = gewerkVon.get(r.documentId) ?? '';
      // Nur wo die Funktion galt und unter dem neuen Namen weiter eine gilt: sie selbst oder – führt das
      // Projekt die Bezeichnung im Gewerk des Laufs schon – die des Gewerks. Wechselt sie zugleich das
      // Gewerk, verlässt sie diese Läufe.
      const danach = zustaendigeRolle(kontakte, nachher, neu.name, gewerk);
      if (zustaendigeRolle(kontakte, vorher, alt.name, gewerk)?.id !== id || !danach || (danach.id !== id && gewerkGewechselt)) return r;
      const steps = funktionInSchrittenUmbenennen(r.steps, alt.name, neu.name.trim());
      return steps === r.steps ? r : { ...r, steps };
    });
    const nochSoGenannt = d.roles.some((r) => r.projectId === alt.projectId && gleicherName(r.name, alt.name));
    const templates = nochSoGenannt
      ? d.templates
      : d.templates.map((t) => {
          if (t.projectId !== alt.projectId) return t;
          const steps = funktionInSchrittenUmbenennen(t.steps, alt.name, neu.name.trim());
          return steps === t.steps ? t : { ...t, steps };
        });
    if (runs.some((r, i) => r !== d.runs[i])) d = { ...d, runs };
    if (templates.some((t, i) => t !== d.templates[i])) d = { ...d, templates };
  }
  return d;
}

/**
 * Workflows, die nach dem Umbenennen einer Funktion weiter ihre alte Bezeichnung
 * nennen, obwohl es dafür keine Funktion mehr gibt: Der nächste Planlauf
 * daraus stünde für diese Schritte ohne zuständige Person da, E-Mail-Regeln „an
 * Funktion“ ohne Empfänger. Im Projekt sind das die Workflows, aus denen es
 * Planläufe startet (übergreifende und eigene): `funktionAendern` lässt die
 * übergreifenden bewusst stehen (sie gelten für alle Projekte) und die des
 * Projekts, solange ein anderes Gewerk die Bezeichnung weiterführt. In den
 * Einstellungen sind es die übergreifenden: Sie ziehen in `standardFunktionAendern`
 * erst mit, wenn kein Gewerk mehr die Bezeichnung führt – bis dahin trifft es jedes
 * neue Projekt. Die Oberfläche nennt beides beim Speichern.
 *
 * `nachher` ist der Bestand nach `funktionAendern` bzw. `standardFunktionAendern`,
 * `alt` die Funktion davor. Leer, wenn die Funktion nicht umbenannt wurde oder für
 * ihr Gewerk weiter eine Funktion der alten Bezeichnung gilt (etwa die übergreifende
 * gleichen Namens).
 */
export function workflowsMitAlterBezeichnung(nachher: AppData, alt: Role | StandardRolle): ProcessTemplate[] {
  const projectId = 'projectId' in alt ? alt.projectId : null;
  const rollen = projectId === null ? nachher.standardRollen : nachher.roles.filter((r) => r.projectId === projectId);
  const neu = rollen.find((r) => r.id === alt.id);
  if (!neu || !umbenannt(alt.name, neu.name) || rolleFuerSchritt(rollen, alt.name, alt.gewerk ?? '')) return [];
  return nachher.templates.filter(
    (t) => (t.projectId === null || t.projectId === projectId) && t.steps.some((s) => gleicherName(s.roleName, alt.name)),
  );
}

/**
 * Ändert eine projektübergreifende Funktion. Wird sie umbenannt und trägt
 * danach keine übergreifende Funktion mehr die alte Bezeichnung, ziehen die
 * übergreifenden Workflows mit (Schritte und E-Mail-Regeln „an Funktion“) –
 * sonst fänden Planläufe neuer Projekte, die die Funktion unter dem neuen Namen
 * übernehmen, für diese Schritte keine Funktion. Führt ein anderes Gewerk die
 * Bezeichnung weiter, bleibt sie in den Workflows stehen – und dann auch in den
 * Projekten.
 *
 * Mit den Workflows ziehen die Funktionen dieser Bezeichnung in den Projekten
 * mit – in jedem Gewerk (über `funktionAendern`, also samt den Schritten ihrer
 * Planläufe und Projekt-Workflows): Projekte starten Planläufe auch aus den
 * übergreifenden Workflows, und Workflows unterscheiden keine Gewerke – hieße
 * die Funktion dort anders als im Projekt, fänden die Schritte neuer Planläufe
 * keine zuständige Person, oder (bliebe nur die Fassung eines Gewerks beim
 * alten Namen) eine andere als die laufenden. Führt ein Projekt die neue
 * Bezeichnung im selben Gewerk schon, bleibt seine Funktion, wie sie ist.
 */
export function standardFunktionAendern(daten: AppData, id: ID, patch: Partial<StandardRolle>): AppData {
  const alt = daten.standardRollen.find((r) => r.id === id);
  if (!alt) return daten;
  const neu: StandardRolle = { ...alt, ...patch };
  const standardRollen = daten.standardRollen.map((r) => (r.id === id ? neu : r));
  if (!umbenannt(alt.name, neu.name) || standardRollen.some((r) => gleicherName(r.name, alt.name))) {
    return { ...daten, standardRollen };
  }
  const templates = daten.templates.map((t) => {
    if (t.projectId !== null) return t;
    const steps = funktionInSchrittenUmbenennen(t.steps, alt.name, neu.name.trim());
    return steps === t.steps ? t : { ...t, steps };
  });
  let d: AppData = templates.some((t, i) => t !== daten.templates[i])
    ? { ...daten, standardRollen, templates }
    : { ...daten, standardRollen };
  const gleichesGewerk = (a: { gewerk?: string | null }, b: { gewerk?: string | null }) =>
    (a.gewerk ?? null) === (b.gewerk ?? null);
  for (const r of daten.roles) {
    if (!gleicherName(r.name, alt.name)) continue;
    const belegt = daten.roles.some(
      (x) => x.projectId === r.projectId && gleicherName(x.name, neu.name) && gleichesGewerk(x, r),
    );
    if (!belegt) d = funktionAendern(d, r.id, { name: neu.name.trim() });
  }
  return d;
}

/**
 * Löscht einen Kontakt. Offene Schritte verlieren die Person (die Besetzung
 * zieht danach nach) – auch dort, wo sie von Hand eingetragen war: „von Hand“
 * ohne Person bliebe sonst stehen, und der Schritt hätte auf Dauer niemanden,
 * obwohl die Funktion besetzt ist. Erledigte Schritte, frühere Durchläufe und
 * Erinnerungen behalten den Verweis – sie belegen, wer den Schritt bearbeitet hat.
 */
export function kontaktLoeschen(daten: AppData, id: ID, vorgang: Vorgang): AppData {
  const kontakt = daten.contacts.find((c) => c.id === id);
  if (!kontakt) return daten;
  return {
    ...daten,
    contacts: daten.contacts.filter((c) => c.id !== id),
    runs: daten.runs.map((r) =>
      r.steps.some((s) => s.contactId === id && !istErledigt(s))
        ? {
            ...r,
            steps: r.steps.map((s) => (s.contactId === id && !istErledigt(s) ? { ...s, contactId: null, contactManuell: false } : s)),
          }
        : r,
    ),
    geloescht: [...(daten.geloescht ?? []), loeschvermerk('kontakt', kontakt, kontakt.projectId, kontaktName(kontakt), vorgang)],
  };
}

/** Löscht eine projektübergreifende Funktion mit Vermerk – die Funktionen der Projekte bleiben. */
export function standardFunktionLoeschen(daten: AppData, id: ID, vorgang: Vorgang): AppData {
  const rolle = daten.standardRollen.find((r) => r.id === id);
  if (!rolle) return daten;
  return {
    ...daten,
    standardRollen: daten.standardRollen.filter((r) => r.id !== id),
    geloescht: [...(daten.geloescht ?? []), loeschvermerk('funktion', rolle, null, funktionsName(rolle), vorgang)],
  };
}

/** Löscht eine E-Mail-Vorlage mit Vermerk. Regeln, die sie nennen, behalten den Verweis (`vorlageFehlt`). */
export function emailVorlageLoeschen(daten: AppData, id: ID, vorgang: Vorgang): AppData {
  const vorlage = daten.emailVorlagen.find((x) => x.id === id);
  if (!vorlage) return daten;
  return {
    ...daten,
    emailVorlagen: daten.emailVorlagen.filter((x) => x.id !== id),
    geloescht: [...(daten.geloescht ?? []), loeschvermerk('emailVorlage', vorlage, null, vorlage.name, vorgang)],
  };
}

/** Löscht einen Workflow mit Vermerk – gestartete Planläufe bleiben unverändert. */
export function workflowLoeschen(daten: AppData, id: ID, vorgang: Vorgang): AppData {
  const workflow = daten.templates.find((t) => t.id === id);
  if (!workflow) return daten;
  return {
    ...daten,
    templates: daten.templates.filter((t) => t.id !== id),
    geloescht: [...(daten.geloescht ?? []), loeschvermerk('workflow', workflow, workflow.projectId, workflow.name, vorgang)],
  };
}

/** Löscht einen Planlauf mit Vermerk. */
export function laufLoeschen(daten: AppData, id: ID, vorgang: Vorgang): AppData {
  const lauf = daten.runs.find((r) => r.id === id);
  if (!lauf) return daten;
  return {
    ...daten,
    runs: daten.runs.filter((r) => r.id !== id),
    geloescht: [...(daten.geloescht ?? []), ...laufVermerke([lauf], vorgang)],
  };
}

/**
 * Löscht Einträge (Pläne, Planverzeichnisse, Planpakete) samt ihrer Planläufe.
 *
 * * Pläne eines gelöschten Verzeichnisses, die nicht selbst gelöscht werden,
 *   werden Einzelpläne im Paket des Verzeichnisses. Lief ein solcher Plan im
 *   Lauf des Verzeichnisses mit, führt er dessen Stand in einem eigenen Lauf
 *   weiter – kein Plan bleibt ohne Planlauf; Eingang Soll und Basisplan wie
 *   beim Herauslösen (`herausgeloesterPlan`).
 * * Einträge eines gelöschten Planpakets sind keinem Paket mehr zugeordnet.
 * * Jeder gelöschte Eintrag und Lauf erhält einen Löschvermerk.
 */
export function eintraegeLoeschen(
  daten: AppData,
  ids: ID[],
  neueId: (prefix: string) => ID,
  vorgang: Vorgang,
): AppData {
  const weg = new Set(ids.filter((id) => daten.documents.some((d) => d.id === id)));
  if (weg.size === 0) return daten;
  const nachId = new Map(daten.documents.map((d) => [d.id, d]));
  const uebernommen: PlanRun[] = [];
  // Pläne, die den Lauf ihres Verzeichnisses weiterführen – mit Eingang Soll wie beim Herauslösen
  const weitergefuehrt = new Map<ID, PlanDocument>();
  for (const id of weg) {
    const verzeichnis = nachId.get(id)!;
    if (verzeichnis.kind !== 'verzeichnis') continue;
    const quelle = daten.runs
      .filter((r) => r.documentId === id && istAktuellerLauf(r))
      .sort((a, b) => (a.status === 'laufend' ? 0 : 1) - (b.status === 'laufend' ? 0 : 1))[0];
    if (!quelle) continue;
    for (const plan of daten.documents) {
      if (plan.kind !== 'plan' || plan.parentId !== id || weg.has(plan.id)) continue;
      if (hatEigenenPlanlauf(plan, daten.documents)) continue;
      if (daten.runs.some((r) => r.documentId === plan.id && istAktuellerLauf(r))) continue;
      const feiertage = daten.projects.find((p) => p.id === quelle.projectId)?.settings.feiertage ?? [];
      const angepasst = herausgeloesterPlan(
        plan,
        verzeichnis,
        laufUebernehmen(
          quelle,
          {
            documentId: plan.id,
            name: planlaufName(plan),
            index: plan.index,
            bemerkung: `Stand von „${quelle.name}“ übernommen – Planverzeichnis gelöscht`,
          },
          neueId,
          { bearbeiter: vorgang.bearbeiter, zeitpunkt: vorgang.zeitpunkt },
        ),
        feiertage,
      );
      if (angepasst.plan !== plan) weitergefuehrt.set(plan.id, angepasst.plan);
      uebernommen.push({ ...angepasst.lauf, status: quelle.status, id: neueId('run') });
    }
  }
  const paketNach = (x: PlanDocument): ID | null => {
    const eltern = x.parentId ? nachId.get(x.parentId) : undefined;
    const paket = eltern && weg.has(eltern.id) ? eltern.paketId : x.paketId;
    return paket && weg.has(paket) ? null : paket;
  };
  const documents = daten.documents
    .filter((x) => !weg.has(x.id))
    .map((x) => weitergefuehrt.get(x.id) ?? x)
    .map((x) => {
      const elternWeg = x.parentId !== null && weg.has(x.parentId);
      const paketWeg = x.paketId !== null && weg.has(x.paketId);
      if (!elternWeg && !paketWeg) return x;
      return elternWeg
        ? { ...x, parentId: null, eigenerLauf: undefined, paketId: paketNach(x) }
        : { ...x, paketId: null };
    });
  const geloeschteLaeufe = daten.runs.filter((r) => weg.has(r.documentId));
  return {
    ...daten,
    documents,
    runs: [...daten.runs.filter((r) => !weg.has(r.documentId)), ...uebernommen],
    geloescht: [
      ...(daten.geloescht ?? []),
      ...[...weg].map((id) => {
        const d = nachId.get(id)!;
        return loeschvermerk('eintrag', d, d.projectId, eintragName(d), vorgang);
      }),
      ...laufVermerke(geloeschteLaeufe, vorgang),
    ],
  };
}

/* ------------------------------------------------------------------ */
/* Mehrfachauswahl in der Planliste                                    */
/* ------------------------------------------------------------------ */

/**
 * Einträge, die eine Paketzuordnung der Auswahl `ids` betrifft: gewählte
 * Einträge außer Planpaketen und Plänen eines Verzeichnisses, dazu die Pläne
 * gewählter Verzeichnisse (Pläne eines Verzeichnisses gehören zum Paket ihres
 * Verzeichnisses). Mit `projectId` nur Einträge dieses Projekts.
 */
export function paketBetroffene(daten: AppData, ids: ID[], projectId?: ID): PlanDocument[] {
  const gewaehlt = new Set(ids);
  const vorhanden = new Set(daten.documents.map((d) => d.id));
  return daten.documents.filter((d) => {
    if (d.kind === 'paket' || (projectId !== undefined && d.projectId !== projectId)) return false;
    const imVerzeichnis = d.kind === 'plan' && d.parentId !== null && vorhanden.has(d.parentId);
    return imVerzeichnis ? gewaehlt.has(d.parentId!) : gewaehlt.has(d.id);
  });
}

/**
 * Ordnet Einträge einem Planpaket zu (`null` = keinem). Pläne eines
 * Verzeichnisses gehören zum Paket ihres Verzeichnisses: Sie folgen ihm, wenn
 * das Verzeichnis gewählt ist, und bleiben sonst unverändert. Planpakete
 * selbst lassen sich keinem Paket zuordnen. Ziel muss ein Planpaket sein;
 * zugeordnet werden nur Einträge seines Projekts – sonst bleibt der Stand
 * unverändert. Liefert den neuen Stand und die Zahl der zugeordneten gewählten
 * Einträge.
 */
export function paketZuweisen(daten: AppData, ids: ID[], paketId: ID | null): { daten: AppData; zugeordnet: number } {
  const gewaehlt = new Set(ids);
  let projectId: ID | undefined;
  if (paketId !== null) {
    const ziel = daten.documents.find((d) => d.id === paketId);
    if (!ziel || ziel.kind !== 'paket') return { daten, zugeordnet: 0 };
    projectId = ziel.projectId;
  }
  const betroffene = new Set(paketBetroffene(daten, ids, projectId).map((d) => d.id));
  let zugeordnet = 0;
  let geaendert = false;
  const documents = daten.documents.map((d) => {
    if (!betroffene.has(d.id)) return d;
    if (gewaehlt.has(d.id)) zugeordnet++;
    if (d.paketId === paketId) return d;
    geaendert = true;
    return { ...d, paketId };
  });
  return { daten: geaendert ? { ...daten, documents } : daten, zugeordnet };
}

/**
 * Legt ein Planpaket `id` für die Auswahl an und ordnet ihr die betroffenen
 * Einträge zu (siehe `paketBetroffene`; Projekt des ersten betroffenen
 * Eintrags, Gewerk und Leistungsphase, wenn allen gemeinsam). Betrifft die
 * Auswahl nichts – etwa nur Pläne eines nicht gewählten Verzeichnisses –,
 * entsteht kein Paket.
 */
export function paketAnlegen(daten: AppData, name: string, ids: ID[], id: ID): { daten: AppData; angelegt: boolean } {
  const alle = paketBetroffene(daten, ids);
  if (alle.length === 0) return { daten, angelegt: false };
  const projectId = alle[0].projectId;
  const gewaehlt = alle.filter((x) => x.projectId === projectId);
  const gemeinsam = (k: 'gewerk' | 'planungsphase') => (gewaehlt.every((x) => x[k] === gewaehlt[0][k]) ? gewaehlt[0][k] : '');
  const paket: PlanDocument = {
    id,
    projectId,
    kind: 'paket',
    parentId: null,
    paketId: null,
    nummer: '',
    titel: name.trim(),
    index: '',
    gewerk: gemeinsam('gewerk'),
    planungsphase: gemeinsam('planungsphase'),
    eingangSoll: null,
    datum: null,
    bemerkung: '',
  };
  return { daten: paketZuweisen({ ...daten, documents: [...daten.documents, paket] }, ids, id).daten, angelegt: true };
}

/** Felder, die sich für mehrere Einträge zugleich ändern lassen. */
export type EintragsPatch = Partial<Pick<PlanDocument, 'gewerk' | 'planungsphase' | 'eingangSoll' | 'bemerkung' | 'index'>>;

/** Ändert Felder mehrerer Einträge zugleich (unveränderte behalten ihre Referenz). */
export function eintraegeAendern(daten: AppData, ids: ID[], patch: EintragsPatch): AppData {
  const gewaehlt = new Set(ids);
  const schluessel = Object.keys(patch) as (keyof EintragsPatch)[];
  let geaendert = false;
  const documents = daten.documents.map((d) => {
    if (!gewaehlt.has(d.id) || schluessel.every((k) => d[k] === patch[k])) return d;
    geaendert = true;
    return { ...d, ...patch };
  });
  return geaendert ? { ...daten, documents } : daten;
}

/* ------------------------------------------------------------------ */
/* Schritte abschließen (auch mehrere zugleich)                        */
/* ------------------------------------------------------------------ */

export interface SchrittAbschluss {
  runId: ID;
  stepId: ID;
  status: 'erledigt' | 'uebersprungen';
  /** Ist-Datum; ohne Angabe ein schon erfasstes Ist bzw. heute. */
  istDatum?: ISODate;
  /** Freigabe- bzw. Prüfbericht-Nr. */
  nachweisNummer?: string;
  /** Antwort einer Entscheidung (ohne Angabe die gewählte bzw. erste). */
  antwortId?: ID | null;
  /** Freigabedatum von Hand (siehe StatusOptionen.freigabeDatum in domain/abschluss.ts). */
  freigabeDatum?: ISODate | null;
}

export interface AbschlussErgebnis {
  runId: ID;
  stepId: ID;
  /**
   * null: Lauf bzw. Schritt nicht (mehr) vorhanden, Lauf nicht laufend, Schritt
   * schon abgeschlossen oder (auf dem Stand vor dem Eintrag) nicht anstehend.
   */
  ergebnis: Abschluss | null;
}

/**
 * Schließt anstehende Schritte nacheinander ab (wie `schrittStatusSetzen`),
 * jeweils auf dem Stand nach dem vorigen – auch mehrere Schritte desselben
 * Laufs. Ein Schritt, der dort nicht ansteht (etwa nach dem Rücksprung eines
 * früheren Eintrags), bleibt unverändert; außer der Reihe abschließen lässt
 * sich ein Schritt nur einzeln (`schrittStatusSetzen`). Verlangt ein Schritt
 * eine Nachweis-Nr., die fehlt, bleibt er ebenfalls unverändert (Ergebnis
 * `art: 'nachweis'`).
 */
export function abschluesseAnwenden(
  daten: AppData,
  eintraege: SchrittAbschluss[],
  vorgang: Vorgang,
): { daten: AppData; ergebnisse: AbschlussErgebnis[] } {
  const heute = vorgang.heute ?? today();
  const laeufe = new Map(daten.runs.map((r) => [r.id, r]));
  const ergebnisse: AbschlussErgebnis[] = [];
  for (const e of eintraege) {
    let run = laeufe.get(e.runId);
    const vorhanden = run?.steps.find((s) => s.id === e.stepId);
    if (
      !run ||
      run.status !== 'laufend' ||
      !vorhanden ||
      istErledigt(vorhanden) ||
      !aktuelleSchritte(run).some((s) => s.id === e.stepId)
    ) {
      ergebnisse.push({ runId: e.runId, stepId: e.stepId, ergebnis: null });
      continue;
    }
    let step = vorhanden;
    if (e.antwortId !== undefined && step.typ === 'entscheidung' && step.antworten.some((a) => a.id === e.antwortId)) {
      step = { ...step, gewaehlteAntwortId: e.antwortId };
      run = { ...run, steps: run.steps.map((s) => (s.id === step.id ? step : s)) };
    }
    const ergebnis = schrittStatusSetzen(run, step, e.status, e.nachweisNummer, {
      istDatum: e.istDatum,
      freigabeDatum: e.freigabeDatum,
      kontext: kontextFuer(daten, run),
      zeitpunkt: vorgang.zeitpunkt,
      heute,
    });
    ergebnisse.push({ runId: e.runId, stepId: e.stepId, ergebnis });
    if (ergebnis.art === 'aenderung') laeufe.set(run.id, laufRechnen(daten, aenderungenAufLauf(run, ergebnis.aenderungen), heute));
  }
  const runs = daten.runs.map((r) => laeufe.get(r.id) ?? r);
  return { daten: runs.some((r, k) => r !== daten.runs[k]) ? { ...daten, runs } : daten, ergebnisse };
}

/* ------------------------------------------------------------------ */
/* Soll von Hand für mehrere Schritte zugleich                         */
/* ------------------------------------------------------------------ */

/** Die gewählten Schritte, deren Soll sich ändern lässt: offene Schritte aktueller, laufender Planläufe (jeder einmal). */
function sollAenderbar(
  daten: AppData,
  schritte: { runId: ID; stepId: ID }[],
): { run: PlanRun; step: RunStep }[] {
  const laeufe = new Map(daten.runs.map((r) => [r.id, r]));
  const schonDabei = new Set<RunStep>();
  return schritte.flatMap(({ runId, stepId }) => {
    const run = laeufe.get(runId);
    const step = run?.steps.find((s) => s.id === stepId);
    if (!run || !step || !istAktuellerLauf(run) || run.status !== 'laufend' || istErledigt(step) || schonDabei.has(step)) return [];
    schonDabei.add(step);
    return [{ run, step }];
  });
}

/**
 * Schreibt die Änderungen am Soll in einem Zug. Liefert die Zahl der geänderten
 * Schritte (ohne Änderung derselbe Bestand).
 */
function sollDerSchritteAendern(
  daten: AppData,
  aenderungen: { run: PlanRun; step: RunStep; patch: Partial<RunStep> }[],
): { daten: AppData; geaendert: number } {
  if (aenderungen.length === 0) return { daten, geaendert: 0 };
  const jeLauf = new Map<ID, Aenderung[]>();
  for (const { run, step, patch } of aenderungen) {
    jeLauf.set(run.id, [...(jeLauf.get(run.id) ?? []), { art: 'step', stepId: step.id, patch }]);
  }
  return {
    daten: { ...daten, runs: daten.runs.map((r) => (jeLauf.has(r.id) ? aenderungenAufLauf(r, jeLauf.get(r.id)!) : r)) },
    geaendert: aenderungen.length,
  };
}

/**
 * „Soll vorgeben …“ der Fristenliste: je gewähltem Schritt das neue Soll – ein
 * Datum für alle oder um Arbeitstage verschoben, ab dem bisherigen Soll (auch
 * einem von Hand) und mit den freien Tagen des jeweiligen Projekts wie in
 * `eingangSollStand`. Ohne `aenderung` (noch nichts eingetragen) und an einem
 * Schritt ohne Soll, der sich nicht verschieben lässt, ist `neu` null. Nur offene
 * Schritte aktueller, laufender Planläufe. Alle neuen Termine gehen vom Stand vor
 * der Änderung aus: Stehen zwei gewählte Schritte im selben Planlauf
 * hintereinander, rückt der zweite nur einmal um diese Tage.
 */
export function sollStand(
  daten: AppData,
  schritte: { runId: ID; stepId: ID }[],
  aenderung: EingangSollAenderung | null,
): { run: PlanRun; step: RunStep; neu: ISODate | null }[] {
  const freieTage = new Map(daten.projects.map((p) => [p.id, p.settings.feiertage]));
  const neuesSoll = (run: PlanRun, step: RunStep): ISODate | null => {
    if (aenderung?.art === 'datum') return aenderung.datum;
    if (!aenderung || !step.sollDatum) return null;
    return addDays(step.sollDatum, aenderung.tage, true, freieTage.get(run.projectId) ?? []);
  };
  return sollAenderbar(daten, schritte).map(({ run, step }) => ({ run, step, neu: neuesSoll(run, step) }));
}

/**
 * Setzt für die gewählten Schritte das Soll aus `sollStand` von Hand, freiwillig
 * mit Grund – wie „Soll-Termin manuell vorgeben“ in „Schritt anpassen“
 * (`sollManuell`, `sollGrund`; keine Abweichung vom Workflow; eine Seite aus
 * früheren Fassungen bleibt nur, solange das Datum bleibt). Ein Schritt, der
 * schon genau dieses Soll mit diesem Grund trägt, zählt nicht. Liefert die Zahl
 * der geänderten Schritte (ohne Änderung derselbe Bestand).
 */
export function sollVorgeben(
  daten: AppData,
  schritte: { runId: ID; stepId: ID }[],
  aenderung: EingangSollAenderung,
  grund: string,
): { daten: AppData; geaendert: number } {
  const sollGrund = grund.trim() || undefined;
  return sollDerSchritteAendern(
    daten,
    sollStand(daten, schritte, aenderung).flatMap(({ run, step, neu }) => {
      const bleibt = step.sollManuell && step.sollDatum === neu;
      if (!neu || (bleibt && (step.sollGrund || undefined) === sollGrund)) return [];
      return [
        { run, step, patch: { sollManuell: true, sollDatum: neu, sollGrund, sollSeite: bleibt ? step.sollSeite : undefined } },
      ];
    }),
  );
}

/**
 * „Soll vorgeben …“ der Fristenliste, zweite Möglichkeit: nimmt an den gewählten
 * Schritten das Soll von Hand zurück – genau wie das Abwählen von „Soll-Termin
 * manuell vorgeben“ in „Schritt anpassen“ (`sollManuell` aus, Grund und Seite
 * entfallen). Das Soll rechnet danach `recalcRun` wieder aus Eingang und Frist;
 * das Änderungsprotokoll vermerkt „Soll von „…“ wird wieder berechnet“. Nur
 * offene Schritte aktueller, laufender Planläufe, die ein Soll von Hand tragen.
 * Liefert die Zahl der geänderten Schritte (ohne Änderung derselbe Bestand).
 */
export function sollZuruecknehmen(
  daten: AppData,
  schritte: { runId: ID; stepId: ID }[],
): { daten: AppData; geaendert: number } {
  return sollDerSchritteAendern(
    daten,
    sollAenderbar(daten, schritte)
      .filter(({ step }) => step.sollManuell)
      .map((s) => ({ ...s, patch: { sollManuell: false, sollGrund: undefined, sollSeite: undefined } })),
  );
}
