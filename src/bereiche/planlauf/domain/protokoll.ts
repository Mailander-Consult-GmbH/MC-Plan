/**
 * Änderungsprotokoll der Planläufe: Nach jeder Änderung im Store vergleicht
 * `protokollNachziehen` den alten mit dem neuen Bestand und schreibt je Lauf,
 * was jemand getan hat – nicht, was das Programm daraus berechnet hat.
 *
 * Regeln:
 * * Ein Rücksprung bzw. „Wieder öffnen“ ergibt genau einen Eintrag je Lauf; die
 *   Feldänderungen der dabei zurückgesetzten Schritte erscheinen nicht einzeln.
 * * Wechselt die zuständige Person, weil sich die Besetzung einer Funktion
 *   geändert hat, zählen nur anstehende Schritte – zusammengefasst in einem
 *   Eintrag je Lauf. Von Hand gesetzte Personen erscheinen einzeln.
 * * Berechnete Felder (Soll-, Eingangsprognose, fester Eingang beim Anstehen,
 *   Eingang des offenen ersten Schritts) und der automatische Wechsel
 *   „offen → laufend“ erscheinen nie.
 * * Läufe, deren Protokoll die Aktion selbst geschrieben hat (das Protokoll-
 *   Array wurde ersetzt, z. B. beim Übernehmen eines Laufs), werden nicht
 *   verglichen.
 * * Heißt ein Lauf neu, weil die Codierung seines Eintrags (ohne Codierung der
 *   Titel) berichtigt wurde, steht das in einer Zeile; ist zugleich der Index
 *   berichtigt, nennt dessen Zeile beides.
 * * Änderungen an Arbeitstagen und Feiertagen eines Projekts bzw. am Eingang
 *   Soll eines Eintrags erscheinen an allen laufenden Läufen des Projekts bzw.
 *   des Eintrags – sie verschieben deren Termine. Ergänzte bzw. entfernte freie
 *   Tage stehen in einer Zeile je Speichern (Zahl und Tage), nie die daraus
 *   verschobenen Soll-Termine. Ein Lauf, der mit derselben
 *   Änderung erst entsteht (neuer Index mit neuem Eingang Soll, „Workflow
 *   ändern …“), bekommt den Vermerk nicht: Seine Termine rechnen von Anfang an
 *   mit dem neuen Stand, und sein Protokoll enthielte sonst schon beim Start
 *   mehr als den Start (siehe hatNachweisdaten in components/PlanlisteAktionen.tsx).
 */
import { formatDate } from '../../../shared/dates';
import { aktuelleSchritte, istErledigt, verfolgen } from './ablauf';
import { istErsterSchritt, kontaktName } from './engine';
import { eintragBeginn, freieTageGliedern, jahrVon } from './feiertage';
import { tageText } from './zaehlweise';
import {
  ABBRUCH_ART_LABEL,
  antwortAngabe,
  INDEX_LABEL,
  NACHWEIS_LABEL,
  nachweisText,
  SEITE_LABEL,
  type AppData,
  type Contact,
  type ID,
  type PlanDocument,
  type PlanRun,
  type Project,
  type ProtokollArt,
  type ProtokollEintrag,
  type RunStep,
  type VerzugAnteil,
} from './types';

/**
 * Grund und Seite eines Solls von Hand, wie das Protokoll sie nennt – leer ohne
 * Angaben. Eine Seite („auf Wunsch von …“) tragen nur Schritte aus früheren
 * Fassungen.
 */
function sollAngaben(s: Pick<RunStep, 'sollGrund' | 'sollSeite'>): string {
  return [
    s.sollGrund?.trim() ? `Grund: ${s.sollGrund.trim()}` : '',
    s.sollSeite ? `auf Wunsch von ${SEITE_LABEL[s.sollSeite]}` : '',
  ]
    .filter(Boolean)
    .join(', ');
}

/** Rahmen eines Protokolleintrags. */
export interface ProtokollRahmen {
  bearbeiter: string;
  /** ISO-Zeitstempel. */
  zeitpunkt: string;
  /** Kontakte (für Namen in Zuständigkeitswechseln). */
  kontakte: Contact[];
  /** Einträge (für „Index“ bzw. „Ausgabe“ und die Bezeichnung eines umbenannten Laufs); ohne Angabe heißt es „Index“. */
  dokumente?: Pick<PlanDocument, 'id' | 'kind' | 'nummer' | 'titel'>[];
  /** Die Einträge vor der Änderung – für die bisherige Bezeichnung eines umbenannten Laufs. */
  dokumenteVorher?: Pick<PlanDocument, 'id' | 'nummer' | 'titel'>[];
}

const datum = (d: string | null | undefined) => (d ? formatDate(d) : '–');

/**
 * Anfänge der Protokollzeilen, die nichts am Lauf selbst sagen: Freie Tage gehören dem Projekt, das
 * Eingang Soll dem Eintrag, die Besetzung den Kontakten, und E-Mails führt der Abgleich ohnehin
 * zusammen. Geschrieben werden sie mit denselben Konstanten, mit denen `arbeitAmLauf` sie erkennt.
 */
const PROJEKT_ZEILE = 'Projekt: ';
const EINGANG_SOLL_ZEILE = 'Eingang Soll des Eintrags geändert: ';
const BESETZUNG_ZEILE = 'Zuständigkeit nach der Besetzung geändert: ';
const EMAIL_ZEILE = 'E-Mail zu „';
const NICHT_AM_LAUF = [PROJEKT_ZEILE, EINGANG_SOLL_ZEILE, BESETZUNG_ZEILE, EMAIL_ZEILE];

/** Bearbeiter der Protokolleinträge, die die Umstellung auf Fassung 13 selbst schrieb (store/storage.ts). */
export const UMSTELLUNG_FASSUNG13 = 'KaPlan (Umstellung auf Fassung 13)';

/**
 * Text eines Eintrags für die Anzeige (Karte „Protokoll“, Terminnachweis, Chronik). Früher gespeicherte
 * Einträge zu einem Schritt ohne Funktion heißen „Schritt „X“ ergänzt (, Frist …)“ – hier ohne das
 * Komma, der gespeicherte Eintrag bleibt.
 */
export const protokollText = (p: Pick<ProtokollEintrag, 'text'>): string =>
  p.text.replace(/^(Schritt „.*“ ergänzt \(), /, '$1');

export const schrittEntfernt = (name: string): string => `Schritt „${name}“ entfernt`;

function antwortText(s: RunStep): string | null {
  if (s.typ !== 'entscheidung' || s.antworten.length === 0) return null;
  return (s.antworten.find((a) => a.id === s.gewaehlteAntwortId) ?? s.antworten[0])?.text ?? null;
}

function anteileText(anteile: VerzugAnteil[]): string {
  if (anteile.length === 0) return 'Zuordnung aufgehoben';
  return anteile.map((a) => `${SEITE_LABEL[a.seite]} ${a.tage}${a.grund ? ` (${a.grund})` : ''}`).join(', ');
}

/** Welche Angabe des Eintrags den Lauf neu benannt hat (`planlaufName`): die Codierung, ohne Codierung der Titel. */
function bezeichnungBerichtigt(
  alt: Pick<PlanDocument, 'nummer' | 'titel'> | undefined,
  neu: Pick<PlanDocument, 'nummer' | 'titel'> | undefined,
): string | null {
  if (!alt || !neu) return null;
  if (alt.nummer !== neu.nummer) return `Plancodierung berichtigt: ${alt.nummer || '–'} → ${neu.nummer || '–'}`;
  return !neu.nummer && alt.titel !== neu.titel ? `Titel berichtigt: ${alt.titel || '–'} → ${neu.titel || '–'}` : null;
}

/**
 * Text zum Abschluss eines Schritts: „„X“ erledigt (Ist …, Antwort „…“, Freigabe-Nr. … vom …)“,
 * übersprungen ohne Antwort, die niemand gegeben hat (`antwortAngabe`).
 * Aus dieser Zeile, der einer Ist-Änderung und denen von Rücksprung und „wieder geöffnet“ liest
 * die Chronik, wann ein früherer Durchlauf erledigt wurde (`erfasstLautProtokoll`,
 * domain/chronik.ts) – wer ihren Wortlaut ändert, zieht ihn dort nach.
 */
export function abschlussText(s: RunStep): string {
  const teile = [`Ist ${datum(s.istDatum)}`];
  const antwort = antwortAngabe(s.status === 'uebersprungen', antwortText(s), s.antworten);
  if (antwort) teile.push(antwort);
  const nachweis = nachweisText(s.nachweis, s.nachweisNummer, s.freigabeDatum);
  if (nachweis) teile.push(nachweis);
  return `„${s.name}“ ${s.status === 'uebersprungen' ? 'übersprungen' : 'erledigt'} (${teile.join(', ')})`;
}

/**
 * Zeile zu einer Nachweis-Nr. am Schritt (`a`), die nicht mehr gilt – nach „Wieder öffnen“ als Korrektur ist
 * sie nur noch Vorbelegung, mit dem nächsten Abschluss gilt `danach` (null: keine). Null, wenn sie bleibt oder
 * wenn das Protokoll des Laufs sie an diesem Schritt schon nennt (`bisher`: im Abschluss bzw. als geänderte
 * Nummer) – dort fehlt sie etwa, wenn der Lauf den erledigten Schritt von einem anderen übernommen hat.
 */
function entfalleneNummer(a: RunStep, danach: string | null, bisher: ProtokollEintrag[]): string | null {
  const nummer = a.nachweisNummer?.trim();
  if (!nummer || nummer === danach?.trim()) return null;
  const genannt = (text: string) =>
    [`-Nr. ${nummer})`, `-Nr. ${nummer} vom `, ` geändert: ${nummer} → `, ` geändert: ${nummer} vom `].some((x) => text.includes(x)) ||
    text.endsWith(` → ${nummer}`);
  if (bisher.some((e) => e.stepId === a.id && genannt(e.text))) return null;
  const vom = a.nachweis === 'freigabe' && a.freigabeDatum ? ` vom ${datum(a.freigabeDatum)}` : '';
  return `${a.nachweis === 'keine' ? 'Nachweis-Nr.' : NACHWEIS_LABEL[a.nachweis]} von „${a.name}“ geändert: ${nummer}${vom} → ${danach || '–'}`;
}

/**
 * Protokolleinträge zu den Änderungen an einem Lauf (`alt` fehlt bei einem
 * neuen Lauf). Liefert eine leere Liste, wenn nichts zu protokollieren ist.
 */
export function laufAenderungenProtokollieren(
  alt: PlanRun | undefined,
  neu: PlanRun,
  rahmen: ProtokollRahmen,
): ProtokollEintrag[] {
  const eintraege: ProtokollEintrag[] = [];
  // `art`: nur Terminänderungen – auch ergänzte und entfernte Schritte – und Start/Ende des Laufs (für die Chronik, domain/chronik.ts)
  const schreibe = (text: string, stepId: ID | null = null, art?: ProtokollArt) =>
    eintraege.push({ zeitpunkt: rahmen.zeitpunkt, bearbeiter: rahmen.bearbeiter, stepId, text, ...(art ? { art } : {}) });
  const person = (id: ID | null) => (id ? kontaktName(rahmen.kontakte.find((c) => c.id === id)) || 'unbekannt' : '–');
  // Fristen in Arbeitstagen: „Frist 5 Arbeitstage“
  const frist = (n: number) => tageText(n);

  if (!alt) {
    if ((neu.protokoll ?? []).length > 0) return [];
    schreibe(`Planlauf gestartet – Workflow „${neu.templateName}“, Start ${datum(neu.start)}`, null, 'planlauf');
    return eintraege;
  }
  if (alt === neu || alt.protokoll !== neu.protokoll) return [];

  const altSchritte = new Map(alt.steps.map((s) => [s.id, s]));
  const neuIds = new Set(neu.steps.map((s) => s.id));

  // Rücksprung bzw. erneute Bearbeitung: die Historie ist gewachsen
  const zurueckgesetzt = neu.steps.filter((s) => {
    const a = altSchritte.get(s.id);
    return a && (s.historie ?? []).length > (a.historie ?? []).length;
  });
  const unterdrueckt = new Set(zurueckgesetzt.map((s) => s.id));
  const letzter = (s: RunStep) => s.historie[s.historie.length - 1];

  // Eine Nummer, die nicht mehr gilt, steht danach an keiner anderen Stelle mehr
  for (const s of neu.steps) {
    const a = altSchritte.get(s.id);
    const zurueck = unterdrueckt.has(s.id);
    if (!a || (!zurueck && istErledigt(a) === istErledigt(s))) continue;
    const danach = zurueck ? letzter(s).nachweisNummer : istErledigt(s) ? s.nachweisNummer : null;
    const entfallen = entfalleneNummer(a, danach, alt.protokoll ?? []);
    if (entfallen) schreibe(entfallen, s.id);
  }

  if (zurueckgesetzt.length > 0) {
    const wieder = zurueckgesetzt.some((s) => letzter(s).grund === 'wieder_geoeffnet');
    // Beim Wieder öffnen trägt der geöffnete Schritt den Verursacher (rueckSprungAnwenden)
    const geoeffnet = wieder ? zurueckgesetzt.find((s) => letzter(s).oeffnungSeite) : undefined;
    const laufend = zurueckgesetzt.find((s) => s.status === 'laufend');
    const ziel = geoeffnet ?? laufend ?? zurueckgesetzt[0];
    const ausloeser = zurueckgesetzt.find((s) => {
      const a = altSchritte.get(s.id)!;
      const h = letzter(s);
      return !istErledigt(a) && (h.status === 'erledigt' || h.status === 'uebersprungen');
    });
    const n = zurueckgesetzt.length;
    const umfang = `${n} ${n === 1 ? 'Schritt' : 'Schritte'} zurückgesetzt`;
    if (wieder) {
      const seite = letzter(ziel).oeffnungSeite;
      const verursacht = seite ? `, verursacht durch ${SEITE_LABEL[seite]}` : '';
      // Der Umfang bleibt am Ende – daran erkennt die Chronik die Zeile (ZURUECKGESETZT_ZEILE in chronik.ts)
      schreibe(
        `„${ziel.name}“ wieder geöffnet – erneute Bearbeitung, Durchlauf ${ziel.durchlauf}, Eingang ${datum(ziel.eingangIst ?? laufend?.eingangIst)}${verursacht} (${umfang})`,
        ziel.id,
      );
    } else {
      const h = ausloeser ? letzter(ausloeser) : null;
      const antwort = ausloeser && h ? antwortAngabe(h.status === 'uebersprungen', h.antwort, ausloeser.antworten) : '';
      const vorher = ausloeser && h
        ? `„${ausloeser.name}“ ${h.status === 'uebersprungen' ? 'übersprungen' : 'erledigt'} (Ist ${datum(h.ist)}${antwort ? `, ${antwort}` : ''}) – `
        : '';
      schreibe(`${vorher}Rücksprung zu „${ziel.name}“, Durchlauf ${ziel.durchlauf}, Wiedereingang ${datum(ziel.eingangIst)} (${umfang})`, ziel.id);
    }
  }

  // Zuständigkeitswechsel nach der Besetzung: nur anstehende Schritte, zusammengefasst
  const anstehend = new Set(aktuelleSchritte(neu).map((s) => s.id));
  const verlaufNeu = verfolgen(neu.steps);
  const besetzung: string[] = [];

  // Derselbe Funktionswechsel an mehreren Schritten (eine Funktion wurde
  // umbenannt): ein Eintrag je Lauf statt eines je Schritt
  const funktionswechsel = (a: RunStep, s: RunStep) => `${a.roleName || '–'} → ${s.roleName || '–'}`;
  const wechselZahl = new Map<string, number>();
  for (const s of neu.steps) {
    const a = altSchritte.get(s.id);
    if (a && a.roleName !== s.roleName) wechselZahl.set(funktionswechsel(a, s), (wechselZahl.get(funktionswechsel(a, s)) ?? 0) + 1);
  }

  // Was ein eingefügter Schritt unterbricht – nur Neues: Angaben eines verdrängten eingefügten Schritts
  // übernimmt er unverändert (unterbrechungFesthalten in abschluss.ts), sie stehen schon bei jenem
  const schonVermerkt = new Set(alt.steps.flatMap((s) => s.unterbrochen ?? []));
  const unterbrechungText = (s: RunStep) => {
    const neue = (s.unterbrochen ?? []).filter((u) => !schonVermerkt.has(u));
    return neue.length === 0
      ? ''
      : ` – ${neue.map((u) => `„${u.name}“ unterbrochen, lag seit ${datum(u.eingang)}${u.kontaktName ? ` bei ${u.kontaktName}` : ''}`).join('; ')}`;
  };

  for (const s of neu.steps) {
    const a = altSchritte.get(s.id);
    if (!a) {
      schreibe(`Schritt „${s.name}“ ergänzt (${s.roleName ? `${s.roleName}, ` : ''}Frist ${frist(s.fristTage)})${unterbrechungText(s)}`, s.id, 'termin');
      continue;
    }
    if (unterdrueckt.has(s.id) || a === s) continue;
    const erledigtNeu = istErledigt(s);
    const erledigtAlt = istErledigt(a);
    if (erledigtNeu && !erledigtAlt) schreibe(abschlussText(s), s.id);
    else if (!erledigtNeu && erledigtAlt) schreibe(`„${s.name}“ wieder geöffnet (Korrektur)`, s.id);
    else if (erledigtNeu && erledigtAlt) {
      if (a.status !== s.status) schreibe(`„${s.name}“ jetzt ${s.status === 'uebersprungen' ? 'übersprungen' : 'erledigt'}`, s.id);
      if (a.istDatum !== s.istDatum) schreibe(`Ist von „${s.name}“ geändert: ${datum(a.istDatum)} → ${datum(s.istDatum)}`, s.id);
      if (antwortText(a) !== antwortText(s)) schreibe(`Antwort von „${s.name}“ geändert: „${antwortText(a)}“ → „${antwortText(s)}“`, s.id);
      if ((a.nachweisNummer ?? null) !== (s.nachweisNummer ?? null)) {
        schreibe(`${NACHWEIS_LABEL[s.nachweis]} von „${s.name}“ geändert: ${a.nachweisNummer ?? '–'} → ${s.nachweisNummer ?? '–'}`, s.id);
      }
      // Freigabedatum von Hand – ohne Angabe gilt das Ist
      if ((a.freigabeDatum ?? null) !== (s.freigabeDatum ?? null)) {
        schreibe(
          `Freigabedatum von „${s.name}“ geändert: ${a.freigabeDatum ? datum(a.freigabeDatum) : 'wie Ist'} → ${
            s.freigabeDatum ? datum(s.freigabeDatum) : 'wie Ist'
          }`,
          s.id,
        );
      }
    }
    if (!erledigtNeu && !erledigtAlt && a.gewaehlteAntwortId !== s.gewaehlteAntwortId && s.gewaehlteAntwortId) {
      schreibe(`Antwort für „${s.name}“ vorgemerkt: „${antwortText(s)}“`, s.id);
    }
    // Ein fester Eingang entsteht bzw. entfällt beim Anstehen von selbst – nur eine Änderung zählt.
    // Der offene erste Schritt folgt Start und Eingang Soll (recalcSollDaten) – das ist berechnet.
    if (a.eingangIst && s.eingangIst && a.eingangIst !== s.eingangIst && (erledigtNeu || !istErsterSchritt(s, verlaufNeu))) {
      schreibe(`Eingang von „${s.name}“ geändert: ${datum(a.eingangIst)} → ${datum(s.eingangIst)}`, s.id, 'termin');
    }
    if (s.sollManuell && (!a.sollManuell || a.sollDatum !== s.sollDatum)) {
      const zusatz = sollAngaben(s);
      schreibe(`Soll von „${s.name}“ von Hand gesetzt: ${datum(s.sollDatum)}${zusatz ? ` (${zusatz})` : ''}`, s.id, 'termin');
    } else if (s.sollManuell && a.sollManuell && sollAngaben(a) !== sollAngaben(s)) {
      schreibe(`Angaben zum Soll von „${s.name}“ geändert: ${sollAngaben(s) || 'ohne Grund'}`, s.id, 'termin');
    } else if (!s.sollManuell && a.sollManuell) {
      schreibe(`Soll von „${s.name}“ wird wieder berechnet`, s.id, 'termin');
    }
    if (a.fristTage !== s.fristTage) schreibe(`Frist von „${s.name}“ geändert: ${a.fristTage} → ${frist(s.fristTage)}`, s.id, 'termin');
    if (a.name !== s.name) schreibe(`Bezeichnung geändert: „${a.name}“ → „${s.name}“`, s.id);
    if (a.roleName !== s.roleName) {
      const wechsel = funktionswechsel(a, s);
      const zahl = wechselZahl.get(wechsel) ?? 0;
      if (zahl === 1) schreibe(`Funktion von „${s.name}“ geändert: ${wechsel}`, s.id);
      else if (zahl > 1) schreibe(`Funktion von ${zahl} Schritten geändert: ${wechsel}`);
      // Der Sammeleintrag steht einmal – beim ersten betroffenen Schritt
      wechselZahl.set(wechsel, 0);
    }
    if (a.bemerkung !== s.bemerkung) schreibe(`Bemerkung zu „${s.name}“ geändert`, s.id);
    if (a.contactId !== s.contactId || a.contactManuell !== s.contactManuell) {
      // Bleibt die Person und wird nur „von Hand“ (beim Wechsel der Besetzung: anstehende Schritte bleiben bei der bisherigen)
      if (s.contactManuell && a.contactId === s.contactId) schreibe(`Zuständig für „${s.name}“ bleibt von Hand: ${person(s.contactId)}`, s.id);
      else if (s.contactManuell) schreibe(`Zuständig für „${s.name}“ von Hand: ${person(a.contactId)} → ${person(s.contactId)}`, s.id);
      else if (a.contactManuell) schreibe(`Zuständigkeit für „${s.name}“ folgt wieder der Besetzung: ${person(s.contactId)}`, s.id);
      else if (anstehend.has(s.id)) besetzung.push(`„${s.name}“ ${person(a.contactId)} → ${person(s.contactId)}`);
    }
    if ((s.erinnerungen ?? []).length > (a.erinnerungen ?? []).length) {
      for (const e of s.erinnerungen.slice((a.erinnerungen ?? []).length)) {
        const weg = { outlook: 'Outlook', web: 'Outlook im Web', kopie: 'Zwischenablage', sammel: 'Sammel-E-Mail' }[e.weg];
        schreibe(`${EMAIL_ZEILE}${s.name}“ vorbereitet an ${e.kontaktName || e.an || 'unbekannt'} (${weg})`, s.id);
      }
    }
    if (JSON.stringify(a.verzugZuordnung ?? []) !== JSON.stringify(s.verzugZuordnung ?? [])) {
      schreibe(`Verzug von „${s.name}“ zugeordnet: ${anteileText(s.verzugZuordnung ?? [])}`, s.id);
    }
    if ((a.nacharbeitSeite ?? null) !== (s.nacharbeitSeite ?? null) && erledigtNeu && erledigtAlt) {
      schreibe(`Ursache der Nacharbeit bei „${s.name}“: ${s.nacharbeitSeite ? SEITE_LABEL[s.nacharbeitSeite] : 'nicht festgelegt'}`, s.id);
    }
    // Zuordnungen früherer Durchläufe
    if ((a.historie ?? []).length === (s.historie ?? []).length) {
      s.historie.forEach((h, k) => {
        const ah = a.historie[k];
        if (!ah || ah === h) return;
        if (JSON.stringify(ah.verzugZuordnung) !== JSON.stringify(h.verzugZuordnung)) {
          schreibe(`Verzug von „${s.name}“ (Durchlauf ${h.durchlauf}) zugeordnet: ${anteileText(h.verzugZuordnung)}`, s.id);
        }
        if (ah.nacharbeitSeite !== h.nacharbeitSeite) {
          schreibe(`Ursache der Nacharbeit bei „${s.name}“ (Durchlauf ${h.durchlauf}): ${h.nacharbeitSeite ? SEITE_LABEL[h.nacharbeitSeite] : 'nicht festgelegt'}`, s.id);
        }
        if (h.oeffnungSeite && ah.oeffnungSeite !== h.oeffnungSeite) {
          // Der Durchlauf, der mit dem Öffnen begann – wie in der Zeile „wieder geöffnet – erneute Bearbeitung, Durchlauf …“
          schreibe(`Ursache der erneuten Bearbeitung von „${s.name}“ (Durchlauf ${h.durchlauf + 1}): ${SEITE_LABEL[h.oeffnungSeite]}`, s.id);
        }
      });
    }
  }
  for (const a of alt.steps) if (!neuIds.has(a.id)) schreibe(schrittEntfernt(a.name), null, 'termin');
  if (besetzung.length > 0) schreibe(`${BESETZUNG_ZEILE}${besetzung.join('; ')}`);

  // Lauf
  if (alt.basis !== neu.basis && alt.basis && neu.basis && alt.basis.festgelegtAm !== neu.basis.festgelegtAm) {
    schreibe(
      `Basis neu festgelegt${neu.basis.grund ? ` (${neu.basis.grund})` : ''} – geplantes Ende ${datum(alt.basis.planEnde)} → ${datum(neu.basis.planEnde)}`,
      null,
      'termin',
    );
  }
  if (alt.start !== neu.start) schreibe(`Start des Planlaufs geändert: ${datum(alt.start)} → ${datum(neu.start)}`, null, 'termin');
  const eintrag = rahmen.dokumente?.find((x) => x.id === neu.documentId);
  const indexLabel = INDEX_LABEL[eintrag?.kind ?? 'plan'];
  const berichtigt = [
    (alt.index ?? '') !== (neu.index ?? '')
      ? `${indexLabel} des Planlaufs berichtigt: ${alt.index || '–'} → ${neu.index || '–'}`
      : null,
    alt.name !== neu.name ? bezeichnungBerichtigt(rahmen.dokumenteVorher?.find((x) => x.id === neu.documentId), eintrag) : null,
  ].filter(Boolean);
  if (berichtigt.length > 0) schreibe(berichtigt.join(', '));
  if (!alt.ersetztDurch && neu.ersetztDurch) {
    const grund = neu.ersetztDurch.grund ? ` – ${neu.ersetztDurch.grund}` : '';
    schreibe(`Planlauf ersetzt durch ${indexLabel} ${neu.ersetztDurch.index || '–'} (Planänderung)${grund}`, null, 'planlauf');
  }
  if (alt.status !== neu.status) {
    if (neu.status === 'abgeschlossen') schreibe('Planlauf abgeschlossen', null, 'planlauf');
    else if (neu.status === 'laufend') schreibe('Planlauf läuft wieder', null, 'planlauf');
    else {
      const art = neu.abbruchArt ? ABBRUCH_ART_LABEL[neu.abbruchArt] : 'abgebrochen';
      const grund =
        neu.abbruchGrund && neu.abbruchGrund.trim().toLowerCase() !== art.toLowerCase() ? ` – ${neu.abbruchGrund}` : '';
      schreibe(
        neu.abbruchArt === 'ersatzlos' || !neu.abbruchArt
          ? `Planlauf abgebrochen${grund}`
          : `Planlauf beendet: ${art}${neu.abbruchNeuerIndex ? ` ${neu.abbruchNeuerIndex}` : ''}${grund}`,
        null,
        'planlauf',
      );
    }
  }
  return eintraege;
}

/** Geänderte freie Tage zweier Stände eines Projekts: „1 freier Tag entfernt (10.11.2026)“ – leer, wenn sie gleich sind. */
export function freieTageAenderung(alt: Project, neu: Project): string {
  const vorher = new Set(alt.settings.feiertage ?? []);
  const nachher = new Set(neu.settings.feiertage ?? []);
  const dazu = [...nachher].filter((d) => !vorher.has(d)).sort();
  const weg = [...vorher].filter((d) => !nachher.has(d)).sort();
  // Eine Zeile je Speichern, auch wenn ein Dialog viele Tage auf einmal einträgt
  return [
    freieTageText(dazu, 'ergänzt', [...nachher], neu.settings.freieTageNamen),
    freieTageText(weg, 'entfernt', [...vorher], alt.settings.freieTageNamen),
  ]
    .filter(Boolean)
    .join('; ');
}

/** Texte zu Projektänderungen, die die Termine laufender Läufe verschieben. */
export function projektAenderungen(alt: Project, neu: Project): string[] {
  const freieTage = freieTageAenderung(alt, neu);
  return freieTage ? [`${PROJEKT_ZEILE}${freieTage}`] : [];
}

/**
 * Anfang einer Protokollzeile zu freien Tagen, wie `projektAenderungen` sie
 * schreibt („Projekt: 5 freie Tage ergänzt: …“) – und wie frühere Fassungen sie
 * schrieben („Projekt: Feiertage ergänzt …“). Wer den Text dort ändert, zieht
 * das Muster mit.
 */
const FREIE_TAGE_ZEILE = /^Projekt: (?=(\d+ freier? Tage? |Feiertage )(ergänzt|entfernt))/;

/**
 * Änderungen der freien Tage des Projekts, die ein Lauf seit der Festlegung
 * seines Basisplans mitbekam – die Zeilen seines Änderungsprotokolls ohne den
 * Vorsatz „Projekt: “, für „Kalender geändert“ im Terminnachweis. Gerechnet
 * wird nichts: Was hier steht, ist eingetragen worden; wie viele Tage davon den
 * Lauf verschieben, sagt allein `terminnachweis`. Das Protokoll führt solche
 * Zeilen nur an laufenden Läufen – für spätere Änderungen (nach Abschluss oder
 * Abbruch) gibt es keine.
 *
 * Legte ein erstmals nachgetragenes Eingang Soll den Basisplan neu
 * (`basisNachtragen` in bestand.ts – das Datum der Festlegung bleibt), kennt er
 * die freien Tage von da an: Dann zählen nur die Zeilen danach.
 */
export function freieTageSeitBasis(run: Pick<PlanRun, 'basis' | 'protokoll'>): Pick<ProtokollEintrag, 'zeitpunkt' | 'text'>[] {
  const { basis } = run;
  if (!basis) return [];
  const seitFestlegung = (run.protokoll ?? []).filter((p) => p.zeitpunkt > basis.festgelegtAm);
  const eingangSoll = seitFestlegung.find((p) => p.text.startsWith(EINGANG_SOLL_ZEILE));
  const verlegt = basis.eingangSoll && eingangSoll?.text === eingangSollText(null, basis.eingangSoll) ? eingangSoll.zeitpunkt : '';
  return seitFestlegung
    .filter((p) => p.zeitpunkt > verlegt && FREIE_TAGE_ZEILE.test(p.text))
    .map((p) => ({ zeitpunkt: p.zeitpunkt, text: p.text.replace(FREIE_TAGE_ZEILE, '') }));
}

/**
 * Nennt das Protokoll des Laufs geänderte freie Tage vor der Festlegung seines
 * Basisplans? Dann können sie die Schritte betreffen, die bis dahin erledigt
 * waren (`kalenderVorBasis` in nachweis.ts).
 */
export function freieTageVorBasis({ basis, protokoll }: Pick<PlanRun, 'basis' | 'protokoll'>): boolean {
  return Boolean(basis && (protokoll ?? []).some((p) => p.zeitpunkt < basis.festgelegtAm && FREIE_TAGE_ZEILE.test(p.text)));
}

/** Eine umbenannte oder ersetzte Funktion – eine Zeile für mehrere Schritte. */
export const FUNKTIONEN_ZEILE = /^Funktion von \d+ Schritten geändert: /;
/** Ein Schritt ist erledigt, übersprungen oder wieder offen – nur solche Zeilen ändern seinen Status. */
export const STATUS_ZEILE = /^„.*“ (?:erledigt|übersprungen|jetzt (?:erledigt|übersprungen)|wieder geöffnet)/;
/** Ein Rücksprung oder eine erneute Bearbeitung – eine Zeile, die auch andere Schritte zurücksetzt. */
export const RUECKSPRUNG_ZEILE = /(?:Rücksprung zu „.*?“|erneute Bearbeitung), Durchlauf (\d+), /;

/**
 * Was eine Zeile über den Stand ihres Schritts sagt – und ob er noch so ist. Nach einem Abgleich, der
 * den Stand der Sicherung nahm, stehen die eigenen Zeilen weiter im Protokoll, gelten aber nicht mehr:
 * Wer an ihnen abliest, wer weiter ist, hielte Zurückgenommenes sonst für Arbeit. Die Wortlaute stehen
 * in `laufAenderungenProtokollieren` und `abschlussText`; wer sie ändert, zieht die Muster mit. Passt
 * keines, gilt die Zeile – schlimmstenfalls warnt der Abgleich einmal zu viel.
 */
const STAND_ZEILEN: [RegExp, (s: RunStep, wert: string) => boolean][] = [
  [RUECKSPRUNG_ZEILE, (s, durchlauf) => s.durchlauf >= Number(durchlauf)],
  [
    /^„.*?“ (?:erledigt|übersprungen) \(Ist (\d\d\.\d\d\.\d{4})[,)]/,
    (s, ist) => (istErledigt(s) && datum(s.istDatum) === ist) || s.historie.some((h) => datum(h.ist) === ist),
  ],
  [/^Soll von „.*?“ von Hand gesetzt: (\d\d\.\d\d\.\d{4})/, (s, soll) => s.sollManuell && datum(s.sollDatum) === soll],
  [/^Frist von „.*?“ geändert: .* → (.*)$/, (s, frist) => tageText(s.fristTage) === frist],
];
/** Ebenso für das Ende des Laufs selbst. */
const LAUF_ENDE = /^Planlauf (?:abgebrochen|beendet: )/;

/**
 * Hat jemand mit dieser Zeile am Planlauf gearbeitet, und steht das im Lauf noch so? Daran liest der
 * Abgleich mit einer Sicherung ab, welche Seite einen Lauf weitergeführt hat (domain/abgleichEintraege.ts).
 * Nicht dazu zählen Zeilen eines früheren Abgleichs, einer Umstellung und solche, die nichts am Lauf
 * selbst sagen (`NICHT_AM_LAUF`).
 */
export function arbeitAmLauf(p: ProtokollEintrag, run: Pick<PlanRun, 'steps' | 'status'>): boolean {
  if (p.quelle === 'import' || p.bearbeiter === UMSTELLUNG_FASSUNG13 || NICHT_AM_LAUF.some((z) => p.text.startsWith(z))) return false;
  if (LAUF_ENDE.test(p.text)) return run.status === 'abgebrochen';
  const schritt = p.stepId ? run.steps.find((s) => s.id === p.stepId) : undefined;
  if (!schritt) return true;
  for (const [muster, gilt] of STAND_ZEILEN) {
    const wert = muster.exec(p.text)?.[1];
    if (wert !== undefined) return gilt(schritt, wert);
  }
  return true;
}

/** „2026“, „2026 und 2027“, „2026, 2027 und 2028“. */
function aufzaehlen(teile: string[]): string {
  return teile.length <= 1 ? (teile[0] ?? '') : `${teile.slice(0, -1).join(', ')} und ${teile[teile.length - 1]}`;
}

/**
 * „2 freie Tage ergänzt (01.01.2027, 06.01.2027)“ – ab vier Tagen gegliedert
 * wie die Liste der Einstellungen (`freieTageGliedern`), damit es sich nicht
 * wie ein durchgehender Zeitraum liest: „17 freie Tage ergänzt: Feiertage 2026
 * und 2027“, „12 freie Tage ergänzt: 2 Feiertage 2026, Zeitraum 23.12.2026 bis
 * 08.01.2027“. Gegliedert wird in der Liste, in der die Tage stehen bzw.
 * standen (`kontext`) – ein Zeitraum über eingetragene Feiertage hinweg bleibt
 * so einer; genannt werden nur die geänderten Tage. Die Bezeichnung eines
 * Zeitraums (`namen`, aus „Zeitraum hinzufügen“) steht dabei: „Zeitraum
 * „Sperrpause“ 23.12.2026 bis 08.01.2027“, bei bis zu drei Tagen „3 freie
 * Tage ergänzt („Sperrpause“: …)“. Leer ohne Tage.
 */
function freieTageText(tage: string[], was: 'ergänzt' | 'entfernt', kontext: string[], namen?: Record<string, string>): string {
  if (tage.length === 0) return '';
  const zahl = tage.length === 1 ? '1 freier Tag' : `${tage.length} freie Tage`;
  if (tage.length <= 3) {
    const bezeichnungen = [...new Set(tage.map((d) => namen?.[d]?.trim()).filter((n): n is string => Boolean(n)))];
    const vorn = bezeichnungen.length > 0 ? `${bezeichnungen.map((n) => `„${n}“`).join(', ')}: ` : '';
    return `${zahl} ${was} (${vorn}${tage.map(datum).join(', ')})`;
  }
  const geaendert = new Set(tage);
  const eintraege = freieTageGliedern(kontext, namen)
    .map((e) => ({ ...e, tage: e.tage.filter((d) => geaendert.has(d)) }))
    .filter((e) => e.tage.length > 0);
  const feiertage = eintraege.filter((e) => e.art === 'feiertag');
  // Von einem Zeitraum nur die geänderten Tage – etwa wenn er nur verlängert wurde
  const zeitraeume = eintraege.flatMap((e) =>
    e.art !== 'zeitraum' || e.tage.length === 1 ? [] : [{ von: e.tage[0], bis: e.tage[e.tage.length - 1], bezeichnung: e.bezeichnung }],
  );
  const einzeln = eintraege.flatMap((e) => (e.art === 'tag' || (e.art === 'zeitraum' && e.tage.length === 1) ? e.tage : []));
  const teile: string[] = [];
  if (feiertage.length > 0) {
    const jahre = aufzaehlen([...new Set(feiertage.map((e) => String(jahrVon(eintragBeginn(e)))))]);
    // Die Zahl nur, wenn noch anderes folgt – sonst stünde sie zweimal da
    const anzahl = feiertage.length === tage.length ? '' : feiertage.length === 1 ? '1 ' : `${feiertage.length} `;
    teile.push(`${anzahl}${feiertage.length === 1 ? 'Feiertag' : 'Feiertage'} ${jahre}`);
  }
  if (zeitraeume.length > 3) teile.push(`${zeitraeume.length} Zeiträume`);
  else teile.push(...zeitraeume.map((z) => `Zeitraum ${z.bezeichnung ? `„${z.bezeichnung}“ ` : ''}${datum(z.von)} bis ${datum(z.bis)}`));
  if (einzeln.length > 3) teile.push(`${einzeln.length} einzelne Tage`);
  else if (einzeln.length > 0) teile.push(einzeln.map(datum).join(', '));
  return `${zahl} ${was}: ${teile.join(', ')}`;
}

const eingangSollText = (alt: string | null | undefined, neu: string | null | undefined) =>
  `${EINGANG_SOLL_ZEILE}${datum(alt)} → ${datum(neu)}`;

/** Texte zu Änderungen an einem Eintrag, die die Termine seines Laufs verschieben. */
export function eintragAenderungen(alt: PlanDocument, neu: PlanDocument): string[] {
  return (alt.eingangSoll ?? null) !== (neu.eingangSoll ?? null) ? [eingangSollText(alt.eingangSoll, neu.eingangSoll)] : [];
}

/** Ein Plan eines Planverzeichnisses beim Wechsel der Ausgabe (siehe ausgabeVermerk). */
export interface AusgabePlan {
  /** Codierung, sonst Titel. */
  name: string;
  /** Index des Plans in der bisherigen Ausgabe – leer = ohne Index. */
  bisher: string;
  /** Index mit der neuen Ausgabe (gleich `bisher`, wenn er bleibt). */
  neu: string;
  /** Herausgelöst mit eigenem Planlauf – läuft nicht im Verzeichnis mit. */
  eigenerLauf: boolean;
}

/**
 * Vermerk im bisherigen Planlauf eines gebündelten Planverzeichnisses, wenn
 * es eine neue Ausgabe erhält (`neuerIndexStarten`): welche Pläne mit welchem
 * Index zur bisherigen Ausgabe gehörten und welche mit der neuen einen anderen
 * Index tragen. Null, wenn das Verzeichnis keine Pläne hat.
 */
export function ausgabeVermerk(bisherAusgabe: string, neueAusgabe: string, plaene: readonly AusgabePlan[]): string | null {
  if (plaene.length === 0) return null;
  const index = (i: string) => (i.trim() ? `Index ${i.trim()}` : 'ohne Index');
  const liste = plaene
    .map((p) => `${p.name} (${index(p.bisher)}${p.eigenerLauf ? ', eigener Planlauf' : ''})`)
    .join(', ');
  const geaendert = plaene.filter((p) => p.neu.trim() !== p.bisher.trim());
  const danach =
    geaendert.length > 0
      ? `mit Ausgabe ${neueAusgabe || '–'} neuer Index: ${geaendert
          .map((p) => `${p.name} ${p.bisher.trim() || 'ohne'} → ${p.neu.trim() || 'ohne'}`)
          .join(', ')}`
      : `mit Ausgabe ${neueAusgabe || '–'} behalten die Pläne ihren Index`;
  return `Zur Ausgabe ${bisherAusgabe.trim() || '–'} gehörten: ${liste} – ${danach}`;
}

/**
 * Schreibt das Protokoll aller Läufe nach einer Änderung des Bestands
 * (`alt` → `neu`, siehe Regeln oben). Liefert `neu` unverändert, wenn es
 * nichts zu protokollieren gibt.
 */
export function protokollNachziehen(alt: AppData, neu: AppData, bearbeiter: string, zeitpunkt: string): AppData {
  if (alt === neu) return neu;
  const rahmen: ProtokollRahmen = {
    bearbeiter,
    zeitpunkt,
    kontakte: [...neu.contacts, ...alt.contacts],
    dokumente: neu.documents,
    dokumenteVorher: alt.documents,
  };
  const altLaeufe = new Map(alt.runs.map((r) => [r.id, r]));
  const extra = new Map<ID, string[]>();
  const vermerke = (runs: PlanRun[], texte: string[]) => {
    if (texte.length === 0) return;
    // Nur Läufe, die es vorher schon gab – ein eben gestarteter hat nichts verschoben
    for (const r of runs) {
      if (r.status === 'laufend' && altLaeufe.has(r.id)) extra.set(r.id, [...(extra.get(r.id) ?? []), ...texte]);
    }
  };

  if (alt.projects !== neu.projects) {
    const altProjekte = new Map(alt.projects.map((p) => [p.id, p]));
    for (const p of neu.projects) {
      const a = altProjekte.get(p.id);
      if (a && a !== p) vermerke(neu.runs.filter((r) => r.projectId === p.id), projektAenderungen(a, p));
    }
  }
  if (alt.documents !== neu.documents) {
    const altDokumente = new Map(alt.documents.map((d) => [d.id, d]));
    for (const d of neu.documents) {
      const a = altDokumente.get(d.id);
      if (a && a !== d) vermerke(neu.runs.filter((r) => r.documentId === d.id), eintragAenderungen(a, d));
    }
  }

  let geaendert = false;
  const runs = neu.runs.map((r) => {
    const a = altLaeufe.get(r.id);
    const eintraege = a === r ? [] : laufAenderungenProtokollieren(a, r, rahmen);
    // Freie Tage des Projekts und Eingang Soll des Eintrags verschieben Termine
    for (const text of extra.get(r.id) ?? []) eintraege.push({ zeitpunkt, bearbeiter, stepId: null, text, art: 'termin' });
    if (eintraege.length === 0) return r;
    geaendert = true;
    return { ...r, protokoll: [...(r.protokoll ?? []), ...eintraege] };
  });
  return geaendert ? { ...neu, runs } : neu;
}
