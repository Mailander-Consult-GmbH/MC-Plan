/**
 * Abgleich der Einträge mit ihren Planläufen – der Teil von `domain/abgleich.ts`, der entscheidet,
 * welche Seite gilt. Grundsatz: Niemand verliert ohne Warnung, was er eingetragen hat.
 *
 * `eintraegeVergleichen` führt die Sicherung vor dem Vergleich um das weiter, was nur der Bestand
 * weiß – je Eintrag, auch innerhalb eines Verzeichnisses:
 *  - Planläufe: Es gilt die Seite, die daran gearbeitet hat (abgelesen am Änderungsprotokoll,
 *    `arbeitAmLauf` in domain/protokoll.ts); haben beide, gilt die Sicherung – mit der Warnung, was
 *    sie zurücknimmt. Kennen beide dieselben Eintragungen und führen den Lauf doch verschieden (nach einem
 *    gleichzeitigen Tausch der Sicherungen), gilt der zuletzt übernommene Stand – ebenso mit Warnung.
 *  - Angaben des Eintrags: der jüngere Stand (`geaendertAm`). Index und Codierung, nach denen der
 *    Planlauf heißt, kommen von der Seite, deren Läufe gelten.
 *  - Ergäbe das keinen stimmigen Stand (etwa hier gebündelt, dort einzeln weitergeführt), folgt auch
 *    die Lage im Verzeichnis den Läufen, notfalls gilt das Verzeichnis samt Plänen wie in der
 *    Sicherung – ebenfalls mit Warnung.
 * Bringt die Sicherung danach nichts Neues, vergleicht die Zeile mit ihr, wie sie ist, und heißt „im
 * Bestand weiter“ (`zurueck`) – „im Bestand später geändert“, wenn sie in Angaben des Eintrags doch etwas
 * anderes hat: So lässt sich ein Stand aus einer älteren eigenen Sicherung weiter zurückholen. Was der
 * Bestand gelöscht hat, kommt nicht mit dem Verzeichnis zurück: Gelöschte Pläne und Planläufe bilden
 * eigene Zeilen.
 *
 * Grenze: Haben beide Seiten Angaben desselben Eintrags geändert (Titel, Bemerkung …), gilt der
 * jüngere Stand ohne Warnung – der gemeinsame Ausgangsstand, an dem das zu erkennen wäre, ist nicht
 * gespeichert. Die Zeile nennt die Felder, kurze mit beiden Werten (`klartextAus`). Ebenso ohne Warnung:
 * Haben drei Personen dieselbe Angabe eines Schritts geändert und hat eine zwischen den beiden anderen
 * entschieden, gilt die neue Zeile der dritten als Erklärung (`erklaert` in `ohneNeueEintragung`).
 *
 * Alle Funktionen sind rein.
 */
import { artInfo } from '../../../gemeinsam/funktionskatalog';
import { formatDate } from '../../../shared/dates';
import { istErledigt } from './ablauf';
import { regelnVon } from './mailRegeln';
import { pruefsumme } from './pflichtenheft';
import { arbeitAmLauf, FUNKTIONEN_ZEILE, protokollText, RUECKSPRUNG_ZEILE, schrittEntfernt, STATUS_ZEILE } from './protokoll';
import {
  DOCUMENT_KIND_LABEL,
  funktionsName,
  hatEigenenPlanlauf,
  istAktuellerLauf,
  RUN_STATUS_LABEL,
  SEITE_LABEL,
  STEP_STATUS_LABEL,
  type AppData,
  type ID,
  type ISODate,
  type PlanDocument,
  type PlanRun,
  type ProtokollEintrag,
  type RunStep,
  type SchrittDurchlauf,
  type Seite,
  type Zuordnung,
} from './types';

/* ------------------------------------------------------------------ */
/* Hilfen für den Vergleich                                            */
/* ------------------------------------------------------------------ */

/** JSON mit sortierten Schlüsseln, ohne undefinierte Felder – für Vergleiche. */
export function stabil(x: unknown): string {
  if (x === null || typeof x !== 'object') return JSON.stringify(x) ?? 'null';
  if (Array.isArray(x)) return `[${x.map(stabil).join(',')}]`;
  const o = x as Record<string, unknown>;
  return `{${Object.keys(o)
    .filter((k) => o[k] !== undefined)
    .sort()
    .map((k) => `${JSON.stringify(k)}:${stabil(o[k])}`)
    .join(',')}}`;
}

export function ohne(o: object, ...felder: string[]): Record<string, unknown> {
  return Object.fromEntries(Object.entries(o).filter(([k, v]) => v !== undefined && !felder.includes(k)));
}

const FELDNAMEN: Record<string, string> = {
  nummer: 'Nummer',
  name: 'Name',
  titel: 'Titel',
  index: 'Index',
  status: 'Status',
  beschreibung: 'Beschreibung',
  gNummer: 'G-Nummer',
  stammdaten: 'Stammdaten',
  settings: 'Einstellungen',
  kuerzel: 'Kürzel',
  farbe: 'Farbe',
  // Art der Funktion (StandardRolle.art, Role.art) – „Art“ allein meint hier die Art des Eintrags (`kind`)
  art: 'Art der Funktion',
  gewerk: 'Gewerk',
  seite: 'Seite',
  anrede: 'Anrede',
  vorname: 'Vorname',
  nachname: 'Nachname',
  firma: 'Firma',
  email: 'E-Mail',
  telefon: 'Telefon',
  mobil: 'Mobil',
  oe: 'Organisationseinheit',
  anschrift: 'Anschrift',
  sharepointEingang: 'SharePoint-Link Eingang',
  sharepointAusgang: 'SharePoint-Link Ausgang',
  zuordnungen: 'Funktionen',
  notiz: 'Notiz',
  herkunft: 'Herkunft',
  steps: 'Schritte',
  anlass: 'Anlass',
  betreff: 'Betreff',
  text: 'Text',
  kind: 'Art',
  parentId: 'Verzeichnis',
  planlaufModus: 'Planlauf',
  eigenerLauf: 'eigener Planlauf',
  paketId: 'Planpaket',
  planungsphase: 'Planungsphase',
  eingangSoll: 'Eingang Soll',
  datum: 'Datum',
  bemerkung: 'Bemerkung',
  templateId: 'Workflow',
  templateName: 'Workflow',
  start: 'Start',
  abbruchGrund: 'Abbruch',
  abbruchDatum: 'Abbruch',
  abbruchArt: 'Abbruch',
  abbruchNeuerIndex: 'Abbruch',
  ersetztDurch: 'Ersetzt durch',
  eingangSollFest: 'Eingang Soll',
  basis: 'Basisplan',
  projectId: 'Projekt',
  documentId: 'Eintrag',
  // Pflichtenheft (eigene Zeile im Abgleich)
  deckblatt: 'Deckblatt',
  abschnitte: 'Abschnitte',
  aufgestellt: 'Aufgestellt',
  freigegeben: 'Freigegeben',
  titelbild: 'Bild auf dem Deckblatt',
  gewerkNamen: 'Bezeichnungen der Gewerke',
  zeilenNamen: 'Bezeichnungen der Ansprechpartner',
  workflows: 'Planläufe',
  workflowHinweis: 'Hinweis zu den Planläufen',
  plancodierung: 'Plancodierung',
  ausgaben: 'Ausgaben',
  stand: 'Stand der letzten Ausgabe',
};

/** Eine Angabe in Worten; null: lässt sich nicht kurz sagen. */
export type Klartext = (feld: string, wert: unknown) => string | null;

/** Längster Wert, den der Abgleich neben dem Feldnamen nennt. */
const WERT_LAENGE = 40;

/** Angaben, die als Text gespeichert sind und für sich verständlich bleiben. */
const TEXTFELDER: ReadonlySet<string> = new Set([
  ...['nummer', 'name', 'titel', 'index', 'gNummer', 'kuerzel', 'gewerk', 'planungsphase', 'betreff'],
  ...['anrede', 'vorname', 'nachname', 'firma', 'email', 'telefon', 'mobil', 'oe', 'anschrift'],
  ...['bemerkung', 'notiz', 'beschreibung', 'text'],
]);

/** Liest Angaben im Klartext, `staende`: wo Einträge und Funktionen nachgeschlagen werden. */
export function klartextAus(...staende: Pick<AppData, 'documents' | 'roles'>[]): Klartext {
  const eintraege = new Map(staende.flatMap((d) => d.documents.map((x) => [x.id, x.nummer || x.titel] as const)));
  const funktionen = new Map(staende.flatMap((d) => d.roles.map((r) => [r.id, funktionsName(r)] as const)));
  const text = (feld: string, wert: unknown): string | null => {
    if (feld === 'zuordnungen') {
      const namen = (wert as Zuordnung[]).map((z) => funktionen.get(z.roleId));
      return namen.includes(undefined) ? null : namen.sort().join(', ');
    }
    if (feld === 'gewerk' && wert === null) return 'übergreifend';
    if (wert === null || wert === undefined) return '';
    if (feld === 'parentId' || feld === 'paketId') return eintraege.get(wert as ID) || null;
    if (feld === 'eingangSoll' || feld === 'datum') return formatDate(wert as ISODate);
    if (feld === 'kind') return DOCUMENT_KIND_LABEL[wert as PlanDocument['kind']];
    if (feld === 'seite') return SEITE_LABEL[wert as Seite];
    if (feld === 'art') return artInfo(wert as string).name;
    return TEXTFELDER.has(feld) ? (wert as string) : null;
  };
  return (feld, wert) => {
    const t = text(feld, wert)?.trim();
    return t === undefined || t.length > WERT_LAENGE || t.includes('\n') ? null : t || 'leer';
  };
}

/** Die Felder, in denen sich zwei Stände unterscheiden – mit `klartext`, wo er kurz ist, „Telefon: 040 1 → 040 2“. */
export function feldUnterschiede(a: Record<string, unknown>, b: Record<string, unknown>, klartext?: Klartext): string[] {
  const felder = new Set([...Object.keys(a), ...Object.keys(b)]);
  const angaben = [...felder]
    .filter((k) => stabil(a[k]) !== stabil(b[k]))
    .map((k) => {
      const name = FELDNAMEN[k] ?? k;
      const [alt, neu] = [klartext?.(k, a[k]), klartext?.(k, b[k])];
      return alt && neu && alt !== neu ? `${name}: ${alt} → ${neu}` : name;
    });
  return [...new Set(angaben)];
}

export const juengster = (werte: (string | null | undefined)[]): string | null =>
  werte.reduce<string | null>((m, w) => (w && (!m || w > m) ? w : m), null);

/** Zuletzt geändert: Änderungszeitpunkt bzw. jüngster Protokolleintrag, der nicht aus einem Abgleich stammt. */
export const laufZuletzt = (r: PlanRun): string | null =>
  juengster(r.protokoll.filter((p) => p.quelle !== 'import').map((p) => p.zeitpunkt));

export const eintragName = (d: Pick<PlanDocument, 'kind' | 'nummer' | 'titel'>) =>
  `${DOCUMENT_KIND_LABEL[d.kind]} ${[d.nummer, d.titel].filter(Boolean).join(' – ')}`.trim();

export const anzahl = (n: number, eins: string, mehr: string) => `${n} ${n === 1 ? eins : mehr}`;

/** Ersetzt Objekte gleicher Kennung an ihrer Stelle und hängt neue an. */
export function einsetzen<T extends { id: ID }>(liste: T[], neue: T[]): T[] {
  if (neue.length === 0) return liste;
  const nachId = new Map(neue.map((x) => [x.id, x]));
  const ersetzt = liste.map((x) => nachId.get(x.id) ?? x);
  const vorhanden = new Set(liste.map((x) => x.id));
  return [...ersetzt, ...neue.filter((x) => !vorhanden.has(x.id))];
}

/* ------------------------------------------------------------------ */
/* Vergleich                                                           */
/* ------------------------------------------------------------------ */

const formEintrag = (d: PlanDocument) => ({
  ...ohne(d, 'geaendertAm', 'planlaufModus', 'eigenerLauf'),
  planlaufModus: d.kind === 'verzeichnis' ? (d.planlaufModus ?? 'gebuendelt') : undefined,
  eigenerLauf: d.eigenerLauf ? true : undefined,
});
/** Eingabefelder eines Schritts – siehe `formLauf`. */
const formSchritt = (s: RunStep) => ({
  ...ohne(s, 'eingangDatum', 'historie', 'erinnerungen', 'letzteErinnerung', 'sollDatum', 'sollFest', 'contactId', 'eingangIst', 'eingangGeschaetzt'),
  sollDatum: s.sollManuell ? s.sollDatum : null,
  contactId: s.contactManuell ? s.contactId : null,
  eingangIst: s.eingangGeschaetzt ? null : s.eingangIst,
});
/**
 * Eingabefelder eines Laufs: ohne Protokoll, berechnete (auch festgehaltene) Termine samt dem
 * Kennzeichen ihrer Zählweise (`kalendertageVorFassung20` – bei einer Übernahme kommen beide aus
 * der Sicherung, `laufVereinigen`), automatische
 * Zuständigkeit und geschätzten Wiedereingang. Beim Basisplan zählt der Inhalt,
 * nicht der Zeitpunkt – die Umstellung auf Fassung 13 legt ihn mit dem Zeitpunkt
 * der Umstellung fest, Bestand und ältere Sicherung unterscheiden sich sonst stets.
 */
const formLauf = (r: PlanRun) => ({
  ...ohne(r, 'protokoll', 'basis', 'kalendertageVorFassung20'),
  basis: r.basis ? ohne(r.basis, 'festgelegtAm') : r.basis,
  steps: r.steps.map(formSchritt),
});

/** Der Stand eines Laufs als Prüfsumme – gleich heißt: Beide Seiten stehen gleich da, auch wenn jede auf eigenem Weg dorthin kam. */
export const laufStand = (r: PlanRun): string => pruefsumme(stabil(formLauf(r)));

/** Ein früherer Durchlauf im Vergleich – auch, wer die erneute Bearbeitung verursacht hat: Das lässt sich nachträglich ändern. */
const historieSchluessel = (h: Pick<SchrittDurchlauf, 'durchlauf' | 'blockDurchgang' | 'beendetAm' | 'oeffnungSeite'>) =>
  `${h.durchlauf}|${h.blockDurchgang}|${h.beendetAm}|${h.oeffnungSeite ?? ''}`;
const erinnerungSchluessel = (e: { zeitpunkt: string; an: string; betreff: string }) => `${e.zeitpunkt}|${e.an}|${e.betreff}`;

/** Ein Lauf ist unveränderlich – was zwei Stände unterscheidet, gilt, solange es dieselben Objekte sind. */
const gemerkt = new WeakMap<PlanRun, { b: PlanRun; unterschiede: string[] }>();

/** Was die Sicherung an einem Lauf gegenüber dem Bestand ändern würde. */
function laufUnterschiede(b: PlanRun, s: PlanRun): string[] {
  if (b === s) return [];
  const schon = gemerkt.get(s);
  if (schon?.b === b) return schon.unterschiede;
  const u = feldUnterschiede(formLauf(b), formLauf(s));
  const bSchritte = new Map(b.steps.map((x) => [x.id, x]));
  let historie = false;
  let erinnerungen = false;
  for (const st of s.steps) {
    const bt = bSchritte.get(st.id);
    const bh = new Set((bt?.historie ?? []).map(historieSchluessel));
    if (st.historie.some((h) => !bh.has(historieSchluessel(h)))) historie = true;
    const be = new Set((bt?.erinnerungen ?? []).map(erinnerungSchluessel));
    if (st.erinnerungen.some((e) => !be.has(erinnerungSchluessel(e)))) erinnerungen = true;
  }
  if (historie) u.push('frühere Durchläufe');
  if (erinnerungen) u.push('Erinnerungen');
  gemerkt.set(s, { b, unterschiede: u });
  return u;
}

const laufGleich = (b: PlanRun, s: PlanRun) => laufUnterschiede(b, s).length === 0;

/* ------------------------------------------------------------------ */
/* Eintragseinheiten                                                   */
/* ------------------------------------------------------------------ */

/** Ein Eintrag, wie er abgeglichen wird: Einzelplan oder Planpaket, Verzeichnis samt Plänen – jeweils mit den Planläufen. */
export interface Einheit {
  oben: PlanDocument;
  docs: PlanDocument[];
  runs: PlanRun[];
}

/** Oberster Eintrag einer Eintragseinheit: das Verzeichnis eines Plans, sonst der Eintrag selbst. */
export function obersterEintrag(d: PlanDocument, nachId: Map<ID, PlanDocument>): ID {
  if (d.kind === 'plan' && d.parentId) {
    const eltern = nachId.get(d.parentId);
    if (eltern && eltern.kind === 'verzeichnis') return eltern.id;
  }
  return d.id;
}

/** Die Einheiten eines Bestands nach der Kennung ihres obersten Eintrags. `fuerSich`: Pläne, die nicht mit ihrem Verzeichnis gehen. */
export function einheitenVon(daten: AppData, fuerSich: (d: PlanDocument) => boolean = () => false): Map<ID, Einheit> {
  const nachId = new Map(daten.documents.map((d) => [d.id, d]));
  const einheiten = new Map<ID, Einheit>();
  const obenVon = new Map<ID, ID>();
  for (const d of daten.documents) {
    const oben = fuerSich(d) ? d.id : obersterEintrag(d, nachId);
    obenVon.set(d.id, oben);
    if (!einheiten.has(oben)) einheiten.set(oben, { oben: nachId.get(oben)!, docs: [], runs: [] });
    einheiten.get(oben)!.docs.push(d);
  }
  for (const r of daten.runs) {
    const oben = obenVon.get(r.documentId);
    if (oben) einheiten.get(oben)!.runs.push(r);
  }
  return einheiten;
}

export function einheitZusatz(e: Einheit, mitLaufenden = true): string {
  const teile: string[] = [];
  const plaene = e.docs.filter((d) => d.id !== e.oben.id).length;
  if (e.oben.kind === 'verzeichnis') teile.push(anzahl(plaene, 'Plan', 'Pläne'));
  if (e.oben.kind !== 'paket') {
    const laufend = mitLaufenden ? e.runs.filter((r) => r.status === 'laufend').length : 0;
    teile.push(`${anzahl(e.runs.length, 'Planlauf', 'Planläufe')}${laufend ? ` (${laufend} laufend)` : ''}`);
  }
  return teile.join(', ');
}

export const einheitZuletzt = (e: Einheit | undefined): string | null =>
  e ? juengster([...e.docs.map((d) => d.geaendertAm), ...e.runs.map(laufZuletzt)]) : null;

/** „Planlauf …“ – ohne doppeltes „Planlauf“, wenn der Name schon damit beginnt. */
export const laufName = (r: PlanRun) =>
  `${/^Planlauf\s/.test(r.name) ? r.name : `Planlauf „${r.name}“`}${r.index ? ` (Index ${r.index})` : ''}`;

/** Läufe des Bestands, die bei Übernahme der Einheit als „durch Sicherung ersetzt“ enden. */
function endendeLaeufe(b: Einheit, s: Einheit): PlanRun[] {
  const sDocs = new Set(s.docs.map((d) => d.id));
  const sRuns = new Set(s.runs.map((r) => r.id));
  const nurHier = new Map(b.docs.filter((d) => !sDocs.has(d.id)).map((d) => [d.id, d]));
  return b.runs.filter((r) => {
    if (!istAktuellerLauf(r) || sRuns.has(r.id)) return false;
    if (sDocs.has(r.documentId)) return true;
    // Plan nur im Bestand: Sein Lauf endet, wenn die Sicherung die Pläne des Verzeichnisses gebündelt führt
    const doc = nurHier.get(r.documentId);
    return doc?.parentId === s.oben.id && !hatEigenenPlanlauf(doc, [s.oben]);
  });
}

/** Was die Übernahme der Einheit am Bestand ändern würde – die Angaben des obersten Eintrags zuerst, ohne seinen Namen. */
function einheitUnterschiede(b: Einheit, s: Einheit, klartext: Klartext): string[] {
  const u: string[] = [];
  const bDocs = new Map(b.docs.map((d) => [d.id, d]));
  for (const d of s.docs) {
    const alt = bDocs.get(d.id);
    if (alt === d) continue;
    if (!alt) u.push(`${eintragName(d)} nur in der Sicherung`);
    else {
      const felder = feldUnterschiede(formEintrag(alt), formEintrag(d), klartext);
      if (d.id === s.oben.id) u.unshift(...felder);
      else if (felder.length) u.push(`${eintragName(d)} (${felder.join(', ')})`);
    }
  }
  const bRuns = new Map(b.runs.map((r) => [r.id, r]));
  for (const r of s.runs) {
    const alt = bRuns.get(r.id);
    if (!alt) u.push(`${laufName(r)} nur in der Sicherung`);
    else {
      const felder = laufUnterschiede(alt, r);
      if (felder.length) u.push(`${laufName(r)}: ${felder.join(', ')}`);
    }
  }
  for (const r of endendeLaeufe(b, s)) u.push(`${laufName(r)} nur im Bestand – endet als „durch Sicherung ersetzt“`);
  return u;
}

/* ------------------------------------------------------------------ */
/* Wer hat weitergearbeitet?                                           */
/* ------------------------------------------------------------------ */

const zeilenSchluessel = (p: ProtokollEintrag) => `${p.zeitpunkt}|${p.stepId ?? ''}|${p.text}`;

/** Zeilen des Änderungsprotokolls, in denen jemand an diesem Planlauf gearbeitet hat und die `anders` – derselbe Lauf der anderen Seite – nicht kennt. */
function arbeitOhne(r: PlanRun, anders: PlanRun | undefined): ProtokollEintrag[] {
  if (r === anders) return [];
  const bekannt = new Set((anders?.protokoll ?? []).map(zeilenSchluessel));
  return r.protokoll.filter((p) => !bekannt.has(zeilenSchluessel(p)) && arbeitAmLauf(p, r));
}

/** Ein Eintrag, den beide Seiten führen. */
interface Paar {
  /** Der Eintrag im Bestand und in der Sicherung, dazu der zuletzt geänderte von beiden. */
  b: PlanDocument;
  s: PlanDocument;
  juenger: PlanDocument;
  bLaeufe: PlanRun[];
  sLaeufe: PlanRun[];
  /** Was nur der Bestand über seine Planläufe weiß – je Lauf; ohne Zeilen: ein Lauf, den die Sicherung nicht führt. */
  arbeit: { lauf: PlanRun; zeilen: ProtokollEintrag[] }[];
  /** Wer an den Planläufen gearbeitet hat – sonst, wer ihren Stand zuletzt übernommen hat; null: niemand. */
  seite: 'hier' | 'dort' | 'beide' | null;
}

/** Wann jemand diesen Lauf zuletzt aus einer Sicherung übernommen hat – leer: noch nie. */
const uebernommenAm = (r: PlanRun): string => juengster(r.protokoll.filter((p) => p.quelle === 'import').map((p) => p.zeitpunkt)) ?? '';

/**
 * Beide Seiten kennen dieselben Eintragungen und führen einen Lauf doch verschieden: Sie haben ihre Sicherungen
 * am selben Tag getauscht, und jede nahm den Stand der anderen – oder eine hat einen älteren zurückgeholt. Dann
 * gilt der zuletzt übernommene Stand, auf beiden Seiten derselbe; sonst wechselte er bei jedem Abgleich. null:
 * kein solcher Lauf, oder es lässt sich nicht sagen.
 */
function zuletztUebernommen(bLaeufe: PlanRun[], sNach: Map<ID, PlanRun>): 'hier' | 'dort' | null {
  const verschieden = bLaeufe.flatMap((b) => {
    const s = sNach.get(b.id);
    return s && !laufGleich(b, s) && !nurAbgeleitet(b, s) ? [[uebernommenAm(b), uebernommenAm(s)]] : [];
  });
  const hier = juengster(verschieden.map(([b]) => b)) ?? '';
  const dort = juengster(verschieden.map(([, s]) => s)) ?? '';
  return hier === dort ? null : hier > dort ? 'hier' : 'dort';
}

function paarBilden(b: PlanDocument, s: PlanDocument, bLaeufe: PlanRun[], sLaeufe: PlanRun[]): Paar {
  const bNach = new Map(bLaeufe.map((r) => [r.id, r]));
  const sNach = new Map(sLaeufe.map((r) => [r.id, r]));
  const arbeit: Paar['arbeit'] = [];
  for (const lauf of bLaeufe) {
    const anders = sNach.get(lauf.id);
    // Ein früherer Lauf, den nur der Bestand führt, bleibt bei jeder Übernahme stehen
    if (!anders && !istAktuellerLauf(lauf)) continue;
    // Stehen beide Seiten gleich da, ist nichts zu entscheiden – auch wenn jede auf eigenem Weg dorthin kam
    if (anders && laufGleich(lauf, anders)) continue;
    const zeilen = arbeitOhne(lauf, anders);
    if (zeilen.length > 0 || !anders) arbeit.push({ lauf, zeilen });
  }
  const dort = sLaeufe.some((r) => {
    const hier = bNach.get(r.id);
    return !hier || (!laufGleich(hier, r) && arbeitOhne(r, hier).length > 0);
  });
  return {
    b,
    s,
    juenger: (b.geaendertAm ?? '') > (s.geaendertAm ?? '') ? b : s,
    bLaeufe,
    sLaeufe,
    arbeit,
    seite: arbeit.length > 0 ? (dort ? 'beide' : 'hier') : dort ? 'dort' : zuletztUebernommen(bLaeufe, sNach),
  };
}

/** Der Eintrag der Seite, deren Planläufe gelten – gilt keine, der jüngere Stand. */
const seiteDerLaeufe = (p: Paar): PlanDocument => (p.seite === 'hier' ? p.b : p.seite ? p.s : p.juenger);

/** Unterscheiden sich zwei Stände eines Laufs nur in dem, was aus dem Eingang Soll seines Eintrags folgt (Basisplan, Eingang des offenen ersten Schritts im ersten Durchlauf)? */
function nurAbgeleitet(b: PlanRun, s: PlanRun): boolean {
  const form = (r: PlanRun) => ({
    ...formLauf(r),
    basis: null,
    steps: r.steps.map((x) => ({
      ...formSchritt(x),
      ...(x.istDatum || x.durchlauf > 1 ? {} : { eingangIst: null }),
      historie: x.historie.map(historieSchluessel),
    })),
  });
  return stabil(form(b)) === stabil(form(s));
}

/** Die Planläufe, die für den Eintrag gelten. */
function laeufeVon(p: Paar): PlanRun[] {
  const bNach = new Map(p.bLaeufe.map((r) => [r.id, r]));
  if (p.seite === 'hier') {
    const sNach = new Map(p.sLaeufe.map((r) => [r.id, r]));
    return p.bLaeufe.map((r) => (sNach.has(r.id) ? laufVereinigen(sNach.get(r.id)!, r) : r));
  }
  if (p.seite !== null || p.juenger !== p.b) return p.sLaeufe;
  return p.sLaeufe.map((r) => {
    const b = bNach.get(r.id);
    return b && nurAbgeleitet(b, r) ? laufVereinigen(r, b) : r;
  });
}

/**
 * Die Angaben, die für den Eintrag gelten: der jüngere Stand; Index und Codierung (ohne sie der Titel), nach
 * denen sein Planlauf heißt, von der Seite, deren Läufe gelten. Ein mitlaufender Plan folgt beim Index seinem
 * Verzeichnis, wenn eine Seite dort eine neue Ausgabe begonnen hat. `mitLage`: auch Verzeichnis und
 * „eigener Planlauf“ folgen den Läufen.
 */
function angabenVon(p: Paar, verzeichnis: Paar | undefined, mitLage: boolean): PlanDocument {
  const lauf = seiteDerLaeufe(p);
  const mitVerzeichnis = p.seite === null && verzeichnis?.seite && verzeichnis.b.index !== verzeichnis.s.index;
  const index = mitVerzeichnis ? (verzeichnis.seite === 'hier' ? p.b : p.s) : lauf;
  if (lauf === p.juenger && index === p.juenger) return p.juenger;
  return {
    ...p.juenger,
    index: index.index,
    eingangSoll: p.b.index === p.s.index ? p.juenger.eingangSoll : index.eingangSoll,
    nummer: lauf.nummer,
    titel: lauf.nummer ? p.juenger.titel : lauf.titel,
    ...(mitLage ? { parentId: lauf.parentId, planlaufModus: lauf.planlaufModus, eigenerLauf: lauf.eigenerLauf } : {}),
  };
}

/** Angaben, die den Planläufen folgen, wenn hier an ihnen gearbeitet wurde. */
const MIT_DEN_LAEUFEN: (keyof PlanDocument)[] = ['index', 'nummer', 'eingangSoll', 'parentId', 'planlaufModus', 'eigenerLauf'];

/** Hat die Sicherung eigene Angaben zu einem Eintrag, dessen jüngerer Stand hier gilt? Dann bringt sie womöglich doch etwas Neues. */
function andereAngaben(p: Paar | undefined, paare: Map<ID, Paar>): boolean {
  if (!p) return false;
  const gearbeitet = p.seite === 'hier' || (p.b.parentId !== null && paare.get(p.b.parentId)?.seite === 'hier');
  const form = (d: PlanDocument) => ohne(formEintrag(d), ...(gearbeitet ? MIT_DEN_LAEUFEN : []));
  return stabil(form(p.b)) !== stabil(form(p.s));
}

const jeEintrag = (runs: PlanRun[]) => {
  const m = new Map<ID, PlanRun[]>();
  for (const r of runs) {
    const schon = m.get(r.documentId);
    if (schon) schon.push(r);
    else m.set(r.documentId, [r]);
  }
  return m;
};

/**
 * Die Sicherung, weitergeführt um das, was nur der Bestand weiß. Stufe 0: je Eintrag nach den Regeln oben;
 * ist das Ergebnis für ein Verzeichnis nicht stimmig, folgt auch die Lage seiner Pläne den Läufen (Stufe 1),
 * sonst gilt es samt Plänen wie in der Sicherung (Stufe 2). `fuerSich`: Pläne mit eigener Zeile – ob sie zu
 * ihrem Verzeichnis passen, zählt erst, wenn jemand sie zurückholt (`einheitUebernehmen`).
 */
function weiterfuehren(bestand: AppData, s: AppData, paare: Map<ID, Paar>, fuerSich: (d: PlanDocument) => boolean): AppData {
  const bDocs = new Map(bestand.documents.map((d) => [d.id, d]));
  const sDocs = new Map(s.documents.map((d) => [d.id, d]));
  const sRuns = jeEintrag(s.runs);
  const geltend = new Map([...paare].map(([id, p]) => [id, laeufeVon(p)]));
  const stufe = new Map<ID, number>();
  const bauen = () => {
    const docs = new Map<ID, PlanDocument>();
    const runs = new Map<ID, PlanRun[]>();
    for (const d of s.documents) {
      const p = paare.get(d.id);
      const n = stufe.get(d.id) ?? 0;
      const roh = !p || n === 2;
      docs.set(d.id, roh ? d : angabenVon(p, p.b.parentId && p.b.parentId === p.s.parentId ? paare.get(p.b.parentId) : undefined, n === 1));
      runs.set(d.id, (roh ? sRuns.get(d.id) : geltend.get(d.id)) ?? []);
    }
    return { docs, runs };
  };
  const aktuelle = (runs: PlanRun[] | undefined) => (runs ?? []).filter(istAktuellerLauf);
  const allein = (d: PlanDocument, docs: Map<ID, PlanDocument>) => {
    const eltern = d.parentId ? (docs.get(d.parentId) ?? bDocs.get(d.parentId)) : undefined;
    return hatEigenenPlanlauf(d, eltern ? [eltern] : []);
  };
  /** Ohne aktuellen Lauf, obwohl er einen eigenen hätte – auf einer der beiden Seiten ebenso? */
  const schonOhneLauf = (p: Paar) =>
    (allein(p.b, bDocs) && aktuelle(p.bLaeufe).length === 0) || (allein(p.s, sDocs) && aktuelle(p.sLaeufe).length === 0);

  const einheitVon = (daten: Iterable<PlanDocument>, nach: Map<ID, PlanDocument>) => {
    const glieder = new Map<ID, ID[]>();
    for (const d of daten) {
      const oben = obersterEintrag(d, nach);
      glieder.set(oben, [...(glieder.get(oben) ?? []), d.id]);
    }
    return (id: ID) => (nach.has(id) ? (glieder.get(obersterEintrag(nach.get(id)!, nach)) ?? []) : []);
  };
  const einheiten = [einheitVon(s.documents, sDocs), einheitVon(bestand.documents, bDocs)];

  let stand = bauen();
  for (;;) {
    const unstimmig: ID[] = [];
    for (const d of stand.docs.values()) {
      if (fuerSich(d)) continue;
      const laeufe = aktuelle(stand.runs.get(d.id));
      const eigen = allein(d, stand.docs);
      const p = paare.get(d.id);
      if (
        (eigen ? laeufe.length > 1 : laeufe.some((r) => r.status === 'laufend')) ||
        (d.parentId !== null && (stand.docs.get(d.parentId) ?? bDocs.get(d.parentId))?.kind !== 'verzeichnis') ||
        (p && eigen && laeufe.length === 0 && !schonOhneLauf(p))
      )
        unstimmig.push(d.id);
    }
    let gehoben = false;
    for (const id of unstimmig) {
      const glieder = [...new Set([id, ...einheiten.flatMap((e) => e(id))])].filter((x) => paare.has(x));
      const naechste = Math.min(2, Math.max(...glieder.map((x) => stufe.get(x) ?? 0), 0) + 1);
      for (const x of glieder) {
        if ((stufe.get(x) ?? 0) >= naechste) continue;
        stufe.set(x, naechste);
        gehoben = true;
      }
    }
    if (!gehoben) break;
    stand = bauen();
  }
  return { ...s, documents: [...stand.docs.values()], runs: [...stand.runs.values()].flat() };
}

/** Felder eines Schritts, deren Änderung das Protokoll nicht festhält – dort lässt sich nicht ablesen, wer sie geändert hat. */
const OHNE_PROTOKOLL: [keyof RunStep, string][] = [
  ['typ', 'Art'],
  ['antworten', 'Antworten'],
  ['naechster', 'Nachfolger'],
  ['parallel', 'paralleler Block'],
  ['nachweis', 'Nachweis'],
  ['versandAnliegen', 'Versandmail'],
  ['mails', 'E-Mail-Regeln'],
];
/** Davon ändern sich diese auch mit einem eingefügten oder entfernten Schritt – und den nennt das Protokoll. */
const MIT_DEN_SCHRITTEN: ReadonlySet<keyof RunStep> = new Set<keyof RunStep>(['antworten', 'naechster', 'parallel']);

/** Ein Feld eines Schritts neben dem Status, dessen Änderung das Protokoll festhält. */
interface ProtokollFeld {
  felder: (keyof RunStep)[];
  /** Name in der Warnung. */
  name: string;
  /** Anfang der Zeilen, die es festhalten (`laufAenderungenProtokollieren` in domain/protokoll.ts). */
  zeile: RegExp;
  /** Steht auch in der Zeile, die den Schritt erledigt, öffnet oder zurücksetzt. */
  mitStatus?: boolean;
}
const MIT_PROTOKOLL: ProtokollFeld[] = [
  { felder: ['durchlauf'], name: 'Durchlauf', zeile: RUECKSPRUNG_ZEILE, mitStatus: true },
  { felder: ['istDatum'], name: 'Ist', zeile: /^Ist von /, mitStatus: true },
  { felder: ['gewaehlteAntwortId'], name: 'Antwort', zeile: /^Antwort /, mitStatus: true },
  { felder: ['nachweisNummer'], name: 'Nummer', zeile: /^\S+-Nr\. von /, mitStatus: true },
  { felder: ['freigabeDatum'], name: 'Freigabedatum', zeile: /^Freigabedatum von /, mitStatus: true },
  { felder: ['fristTage'], name: 'Frist', zeile: /^Frist von / },
  { felder: ['sollDatum', 'sollManuell', 'sollGrund'], name: 'Soll', zeile: /^(?:Soll von|Angaben zum Soll von) / },
  { felder: ['contactId', 'contactManuell'], name: 'zuständige Person', zeile: /^Zuständig(?:keit)? für / },
  { felder: ['roleName'], name: 'Funktion', zeile: /^Funktion von / },
  { felder: ['name'], name: 'Bezeichnung', zeile: /^Bezeichnung geändert: / },
  { felder: ['bemerkung'], name: 'Bemerkung', zeile: /^Bemerkung zu / },
  { felder: ['verzugZuordnung', 'nacharbeitSeite'], name: 'Verzug', zeile: /^(?:Verzug von|Ursache der Nacharbeit bei) / },
];
/** Mit dieser Zeile kommt ein eingefügter Schritt samt allen Feldern. */
const SCHRITT_ERGAENZT = /^Schritt „.*“ ergänzt /;

/**
 * Was hier gilt und an `nach` anders ist, ohne dass neue Eintragungen es erklären: Dort gilt der Stand einer
 * anderen Übernahme (siehe `zuletztUebernommen`). Je Schritt mit dem hiesigen Status: „„Freigabe“ (erledigt, Nummer)“.
 */
function ohneNeueEintragung(lauf: PlanRun, nach: PlanRun): string[] {
  const [hier, dort] = [arbeitOhne(lauf, nach), arbeitOhne(nach, lauf)];
  const neu = [...hier, ...dort];
  // Ob ein Schritt offen oder laufend ist, folgt dem Verlauf
  const stand = (x: RunStep) => (istErledigt(x) ? x.status : 'offen');
  /**
   * Neues von dort zu einem Schritt erklärt den Unterschied, wenn seine Zeile das Feld nennt – einen anderen Status
   * nur eine Zeile darüber –, und nicht, wenn hier Jüngeres dazu gilt, das dort nicht gilt. Eigenes dazu nennt schon
   * die Warnung „Nimmt zurück …“.
   */
  const erklaert = (s: RunStep, n: RunStep | undefined, feld?: ProtokollFeld) => {
    const nurStatus = n !== undefined && stand(s) !== stand(n);
    const zum = (p: ProtokollEintrag) =>
      p.stepId === s.id &&
      (!feld ||
        feld.zeile.test(p.text) ||
        SCHRITT_ERGAENZT.test(p.text) ||
        (feld.mitStatus === true && (STATUS_ZEILE.test(p.text) || RUECKSPRUNG_ZEILE.test(p.text))));
    if (hier.some(zum)) return true;
    const zuletzt = juengster(dort.filter((p) => zum(p) && (!nurStatus || STATUS_ZEILE.test(p.text))).map((p) => p.zeitpunkt));
    return zuletzt !== null && !lauf.protokoll.some((p) => zum(p) && p.zeitpunkt > zuletzt && arbeitAmLauf(p, lauf) && !arbeitAmLauf(p, nach));
  };
  const ruecksprung = neu.some((p) => RUECKSPRUNG_ZEILE.test(p.text));
  // Eine umbenannte Funktion schreibt eine Zeile für mehrere Schritte
  const funktionen = neu.some((p) => FUNKTIONEN_ZEILE.test(p.text));
  const danach = new Map(nach.steps.map((s) => [s.id, s]));
  const ende = (r: PlanRun) => `${r.status === 'abgebrochen'}|${Boolean(r.ersetztDurch)}`;
  const status = ende(lauf) !== ende(nach) && !neu.some((p) => p.art === 'planlauf') ? [`${laufName(lauf)} (${RUN_STATUS_LABEL[lauf.status].toLowerCase()})`] : [];
  const schritte = lauf.steps.flatMap((s) => {
    const n = danach.get(s.id);
    const andererStatus = n !== undefined && stand(s) !== stand(n);
    if ((!n || andererStatus) && erklaert(s, n)) return [];
    if (!n) return dort.some((p) => p.text === schrittEntfernt(s.name)) ? [] : [`„${s.name}“ (eingefügt)`];
    if (ruecksprung && s.durchlauf !== n.durchlauf) return [];
    const [alt, anders] = [formSchritt(s), formSchritt(n)] as Record<string, unknown>[];
    // „Erledigt“ und „offen“ sagen schon, dass es ein Ist bzw. keine Nummer gibt
    const genannt = (f: (keyof RunStep)[]) => andererStatus && (f.includes('istDatum') || f.every((k) => !alt[k]));
    const felder = [
      ...(andererStatus ? [STEP_STATUS_LABEL[stand(s)].toLowerCase()] : []),
      ...MIT_PROTOKOLL.filter(({ felder: f }) => f.some((k) => stabil(alt[k]) !== stabil(anders[k])))
        .filter((x) => !genannt(x.felder) && !(funktionen && x.felder.includes('roleName')) && (andererStatus || !erklaert(s, n, x)))
        .map((x) => x.name),
    ];
    if (neu.length === 0) {
      // Beides folgt sonst aus einer neuen Eintragung an anderer Stelle
      if (alt.eingangIst && alt.eingangIst !== anders.eingangIst && s.durchlauf > 1) felder.push('Eingang');
      const frueher = new Set(n.historie.map(historieSchluessel));
      if (s.historie.some((h) => !frueher.has(historieSchluessel(h)))) felder.push('frühere Durchläufe');
    }
    return felder.length ? [`„${s.name}“ (${felder.join(', ')})`] : [];
  });
  return [...status, ...schritte];
}

/** Die jüngsten Eintragungen des Änderungsprotokolls in Worten: „…; …; … und 4 weitere Einträge“. */
export function eintragungenText(zeilen: Pick<ProtokollEintrag, 'zeitpunkt' | 'text'>[]): string {
  const sortiert = [...zeilen].sort((a, b) => (a.zeitpunkt < b.zeitpunkt ? -1 : a.zeitpunkt > b.zeitpunkt ? 1 : 0));
  // Läufe zweier Indizes tragen dieselbe Zeile, wenn beide betroffen waren
  const texte = [...new Map(sortiert.map((z) => [`${z.zeitpunkt}|${z.text}`, protokollText(z)])).values()];
  const mehr = texte.length - 3;
  return `${texte.slice(-3).join('; ')}${mehr > 0 ? ` und ${anzahl(mehr, 'weiterer Eintrag', 'weitere Einträge')}` : ''}`;
}

/** Warnungen zu einem Eintrag: was die Übernahme von `ziel` (Eintrag und Planläufe) hier zurücknimmt. */
function warnungenZu(p: Paar, ziel: PlanDocument, zielLaeufe: Map<ID, PlanRun>, vorlagen: ReadonlySet<ID>, istOben: boolean): string[] {
  const wo = istOben ? '' : ` – ${eintragName(p.b)}`;
  const warnungen: string[] = [];
  const verschieden = (a: unknown, b: unknown) => stabil(a) !== stabil(b);

  const zurueck = p.arbeit.flatMap(({ lauf, zeilen }) => {
    const nach = zielLaeufe.get(lauf.id);
    if (!nach) return zeilen.length ? zeilen : [{ zeitpunkt: '', text: laufName(lauf) }];
    if (laufGleich(lauf, nach)) return [];
    // Zeilen zu einem Schritt zählen nur, wenn die Übernahme ihn ändert – die zum Ende des Laufs ebenso
    const ersatzlos = (r: PlanRun) => r.status === 'abgebrochen' && r.abbruchArt === 'ersatzlos';
    const gleichesEnde =
      lauf.status === nach.status && Boolean(lauf.ersetztDurch) === Boolean(nach.ersetztDurch) && ersatzlos(lauf) === ersatzlos(nach);
    const davor = new Map(lauf.steps.map((s) => [s.id, s]));
    const danach = new Map(nach.steps.map((s) => [s.id, s]));
    return zeilen.filter((z) => {
      if (z.art === 'planlauf' && gleichesEnde) return false;
      const alt = z.stepId ? davor.get(z.stepId) : undefined;
      const neu = z.stepId ? danach.get(z.stepId) : undefined;
      return !alt || !neu || verschieden(formSchritt(alt), formSchritt(neu));
    });
  });
  if (zurueck.length) warnungen.push(`Nimmt zurück, was hier eingetragen wurde${wo}: ${eintragungenText(zurueck)}.`);

  const stand = p.bLaeufe.flatMap((lauf) => {
    const nach = zielLaeufe.get(lauf.id);
    return nach && !laufGleich(lauf, nach) ? ohneNeueEintragung(lauf, nach) : [];
  });
  if (stand.length) {
    const mehr = stand.length - 3;
    warnungen.push(
      `Ersetzt, was hier gilt${wo}: ${stand.slice(0, 3).join('; ')}${mehr > 0 ? ` und ${anzahl(mehr, 'weiterer Schritt', 'weitere Schritte')}` : ''}.`,
    );
  }

  if (p.juenger === p.b && p.b.geaendertAm) {
    const felder = feldUnterschiede(formEintrag(p.b), formEintrag(ziel));
    if (felder.length) warnungen.push(`Ersetzt, was hier später geändert wurde${wo}: ${felder.join(', ')}.`);
  }

  // Regeln, deren Vorlage es hier nicht (mehr) gibt, unterscheiden sich nicht durch die leere Vorlage
  const ohneLeere = (s: RunStep): RunStep =>
    regelnVon(s).some((o) => o.regel.vorlageId && !vorlagen.has(o.regel.vorlageId))
      ? JSON.parse(JSON.stringify(s, (k, v) => (k === 'vorlageId' && v && !vorlagen.has(v) ? null : v)))
      : s;
  for (const lauf of p.bLaeufe) {
    const nach = zielLaeufe.get(lauf.id);
    if (!nach || laufGleich(lauf, nach)) continue;
    const danach = new Map(nach.steps.map((s) => [s.id, s]));
    const andereSchritte = lauf.steps.length !== nach.steps.length || lauf.steps.some((s) => !danach.has(s.id));
    const zuPruefen = OHNE_PROTOKOLL.filter(([feld]) => !andereSchritte || !MIT_DEN_SCHRITTEN.has(feld));
    const felder = new Set<string>();
    for (const s of lauf.steps) {
      const n = danach.get(s.id);
      if (!n) continue;
      const [alt, neu] = [ohneLeere(s), ohneLeere(n)];
      for (const [feld, name] of zuPruefen) if (verschieden(alt[feld], neu[feld])) felder.add(name);
    }
    if (felder.size) {
      warnungen.push(`${laufName(lauf)}: ${[...felder].join(', ')} anders als hier – wer das geändert hat, hält das Änderungsprotokoll nicht fest.`);
    }
  }
  return warnungen;
}

/* ------------------------------------------------------------------ */
/* Zeilen des Abgleichs                                                */
/* ------------------------------------------------------------------ */

/** Eine Zeile „Einträge“ im Abgleich. */
export interface EintragsZeile {
  /** Oberster Eintrag der Zeile. */
  id: ID;
  /** Was der Bestand davon führt – auch Pläne, die er anderswo einordnet; undefined: nichts. */
  bestand: Einheit | undefined;
  /** Was eine Übernahme einsetzt; undefined: nur im Bestand. */
  sicherung: Einheit | undefined;
  /** Zuletzt geändert in der Sicherung selbst – nicht im weitergeführten Stand. */
  zuletztSicherung: string | null;
  unterschiede: string[];
  /** Was die Übernahme hier zurücknimmt. */
  warnungen: string[];
  /** Die Übernahme setzt nur zurück – siehe `AbgleichElement.zurueck`. */
  zurueck: 'weiter' | 'geaendert' | null;
  /** Planläufe des Bestands, die bei der Übernahme enden. */
  enden: number;
  /** Pläne, die der Bestand schon führt, obwohl ihm der oberste Eintrag fehlt. */
  schonHier: number;
}

/**
 * Vergleicht die Einträge samt Planläufen. `s` ist die Sicherung in den Kennungen des Bestands, `geloescht`
 * sagt, ob der Bestand einen Eintrag bzw. Planlauf gelöscht hat. Gelöschte Planläufe, deren Eintrag der
 * Bestand noch führt, stehen nicht in den Zeilen, sondern in `geloeschteLaeufe`. Umgekehrt sind `ohneLaeufe` die
 * Planläufe des Bestands, die die Sicherung gelöscht hat: Über sie entscheidet ihre eigene Zeile.
 */
export function eintraegeVergleichen(
  bestandRoh: AppData,
  sRoh: AppData,
  geloescht: (art: 'eintrag' | 'lauf', id: ID) => boolean,
  ohneLaeufe: ReadonlySet<ID>,
): { zeilen: EintragsZeile[]; geloeschteLaeufe: PlanRun[] } {
  const bestand = ohneLaeufe.size ? { ...bestandRoh, runs: bestandRoh.runs.filter((r) => !ohneLaeufe.has(r.id)) } : bestandRoh;
  const klartext = klartextAus(bestand, sRoh);
  const bDocs = new Map(bestand.documents.map((d) => [d.id, d]));
  const bLaeufe = new Map(bestand.runs.map((r) => [r.id, r]));
  const geloeschteLaeufe = sRoh.runs.filter((r) => bDocs.has(r.documentId) && !bLaeufe.has(r.id) && geloescht('lauf', r.id));
  const ohneGeloeschte = new Set(geloeschteLaeufe.map((r) => r.id));
  const s: AppData = {
    ...sRoh,
    runs: sRoh.runs
      .filter((r) => !ohneGeloeschte.has(r.id))
      .map((r) => (bLaeufe.has(r.id) ? mitJuengeremBericht(r, bLaeufe.get(r.id)!) : r)),
  };

  const bJe = jeEintrag(bestand.runs);
  const sJe = jeEintrag(s.runs);
  const paare = new Map<ID, Paar>();
  for (const d of s.documents) {
    const b = bDocs.get(d.id);
    if (b) paare.set(d.id, paarBilden(b, d, bJe.get(d.id) ?? [], sJe.get(d.id) ?? []));
  }
  // Ein hier gelöschter Plan geht nicht mit dem Verzeichnis, das der Bestand noch führt
  const fuerSich = (d: PlanDocument) => d.parentId !== null && bDocs.has(d.parentId) && !bDocs.has(d.id) && geloescht('eintrag', d.id);
  const stand = weiterfuehren(bestand, s, paare, fuerSich);
  const bEinheiten = einheitenVon(bestand);
  const rohEinheiten = einheitenVon(s, fuerSich);
  const standEinheiten = einheitenVon(stand, fuerSich);
  const imStand = new Set(stand.documents.map((d) => d.id));
  const vorlagen = new Set(bestand.emailVorlagen.map((x) => x.id));

  /** Was der Bestand von einer Einheit der Sicherung führt. */
  const gegenstueck = (id: ID, se: Einheit): Einheit | undefined => {
    const eigene = bEinheiten.get(id);
    const schon = new Set(eigene?.docs.map((d) => d.id));
    const fremde = se.docs.flatMap((d) => (!schon.has(d.id) && bDocs.has(d.id) ? [bDocs.get(d.id)!] : []));
    if (fremde.length === 0) return eigene;
    return {
      oben: bDocs.get(id) ?? se.oben,
      docs: [...(eigene?.docs ?? []), ...fremde],
      runs: [...(eigene?.runs ?? []), ...fremde.flatMap((d) => bJe.get(d.id) ?? [])],
    };
  };

  const zeile = (id: ID): EintragsZeile => {
    const weitergefuehrt = standEinheiten.get(id);
    const leer = { unterschiede: [], warnungen: [], zurueck: null, enden: 0, schonHier: 0 };
    if (!weitergefuehrt) return { id, bestand: bEinheiten.get(id), sicherung: undefined, zuletztSicherung: null, ...leer };
    const roh = rohEinheiten.get(id);
    const zuletztSicherung = einheitZuletzt(roh ?? weitergefuehrt);
    const b = gegenstueck(id, weitergefuehrt);
    if (!b) return { id, bestand: undefined, sicherung: weitergefuehrt, zuletztSicherung, ...leer };

    const vergleich = (se: Einheit): { be: Einheit; unterschiede: string[] } => {
      const be = gegenstueck(id, se) ?? b;
      // Fehlt dem Bestand der oberste Eintrag, zählt nur, was er davon führt
      const teil = bDocs.has(id) ? se : { ...se, docs: se.docs.filter((d) => bDocs.has(d.id)), runs: se.runs.filter((r) => bDocs.has(r.documentId)) };
      return { be, unterschiede: einheitUnterschiede(be, teil, klartext) };
    };
    let se = weitergefuehrt;
    let { be, unterschiede } = vergleich(se);
    let zurueck: EintragsZeile['zurueck'] = null;
    if (unterschiede.length === 0 && roh && bDocs.has(id)) {
      const ohneWeiteres = vergleich(roh);
      if (ohneWeiteres.unterschiede.length) {
        ({ be, unterschiede } = ohneWeiteres);
        se = roh;
        zurueck = roh.docs.some((d) => andereAngaben(paare.get(d.id), paare)) ? 'geaendert' : 'weiter';
      }
    }
    const enden = endendeLaeufe(be, se);
    const zielLaeufe = new Map(se.runs.map((r) => [r.id, r]));
    const imZiel = new Set(se.docs.map((d) => d.id));
    const warnungen = unterschiede.length
      ? [
          ...se.docs.flatMap((d) => {
            const p = paare.get(d.id);
            return p ? warnungenZu(p, d, zielLaeufe, vorlagen, d.id === se.oben.id) : [];
          }),
          ...enden.filter((r) => !imZiel.has(r.documentId)).map((r) => `Beendet ${laufName(r)} – sein Plan steht nur im Bestand.`),
        ]
      : [];
    return {
      id,
      bestand: be,
      sicherung: se,
      zuletztSicherung,
      unterschiede,
      warnungen,
      zurueck,
      enden: enden.length,
      schonHier: bDocs.has(id) ? 0 : be.docs.length,
    };
  };

  const ids = [...new Set([...bEinheiten.keys(), ...standEinheiten.keys()])]
    // Im Bestand ein eigener Eintrag, in der Sicherung Teil eines Verzeichnisses: steht in dessen Zeile
    .filter((id) => standEinheiten.has(id) || !imStand.has(id));
  return { zeilen: ids.map(zeile), geloeschteLaeufe };
}

/* ------------------------------------------------------------------ */
/* Übernehmen                                                          */
/* ------------------------------------------------------------------ */

export interface Vermerk {
  zeitpunkt: string;
  bearbeiter: string;
  heute: ISODate;
  quelle: string;
}

export const protokollEintrag = (v: Vermerk, text: string): ProtokollEintrag => ({
  zeitpunkt: v.zeitpunkt,
  bearbeiter: v.bearbeiter,
  stepId: null,
  text,
  quelle: 'import',
});

function vereinigen<T>(vorne: T[], hinten: T[], schl: (x: T) => string): T[] {
  const da = new Set(vorne.map(schl));
  return [...vorne, ...hinten.filter((x) => !da.has(schl(x)))];
}

/** Der Lauf mit dem jeweils jüngeren Tag „Prüfbericht erstellt am …“ – der Vermerk schreibt kein Protokoll. */
function mitJuengeremBericht(r: PlanRun, anders: PlanRun): PlanRun {
  const berichte = new Map(anders.steps.filter((s) => s.pruefberichtErstellt).map((s) => [s.id, s]));
  if (berichte.size === 0) return r;
  const juenger = (s: RunStep) => {
    const a = berichte.get(s.id);
    return a && a.durchlauf === s.durchlauf && a.pruefberichtErstellt! > (s.pruefberichtErstellt ?? '') ? a.pruefberichtErstellt : undefined;
  };
  return r.steps.some(juenger) ? { ...r, steps: r.steps.map((s) => (juenger(s) ? { ...s, pruefberichtErstellt: juenger(s) } : s)) } : r;
}

/**
 * Lauf gleicher Kennung: Stand aus `stand`; Protokoll, frühere Durchläufe und
 * Erinnerungen beider Seiten vereinigt, „Prüfbericht erstellt am …“ der jüngere Tag.
 */
export function laufVereinigen(anders: PlanRun, stand: PlanRun): PlanRun {
  const protokoll = vereinigen(stand.protokoll, anders.protokoll, zeilenSchluessel).sort((a, b) =>
    a.zeitpunkt < b.zeitpunkt ? -1 : a.zeitpunkt > b.zeitpunkt ? 1 : 0,
  );
  const andere = new Map(anders.steps.map((s) => [s.id, s]));
  const steps = mitJuengeremBericht(stand, anders).steps.map((st) => {
    const bt = andere.get(st.id);
    if (!bt) return st;
    // Frühere Durchläufe nur ergänzen, wenn sie vor dem geltenden Durchlauf liegen
    const historie = vereinigen(
      st.historie,
      bt.historie.filter((h) => h.durchlauf < st.durchlauf),
      (h) => `${h.durchlauf}|${h.blockDurchgang}`,
    ).sort((a, b) => a.durchlauf - b.durchlauf || a.blockDurchgang - b.blockDurchgang);
    const erinnerungen = vereinigen(st.erinnerungen, bt.erinnerungen, erinnerungSchluessel).sort((a, b) =>
      a.zeitpunkt < b.zeitpunkt ? -1 : a.zeitpunkt > b.zeitpunkt ? 1 : 0,
    );
    const letzte = juengster([st.letzteErinnerung, bt.letzteErinnerung, ...erinnerungen.map((e) => e.zeitpunkt)]);
    return { ...st, historie, erinnerungen, letzteErinnerung: letzte };
  });
  return { ...stand, protokoll, steps };
}

function laufBeenden(r: PlanRun, v: Vermerk): PlanRun {
  return {
    ...r,
    status: 'abgebrochen',
    abbruchArt: 'aus_sicherung',
    abbruchGrund: `Durch den Stand der ${v.quelle} ersetzt`,
    abbruchDatum: v.heute,
    abbruchNeuerIndex: null,
    protokoll: [...r.protokoll, protokollEintrag(v, `Beendet – durch den Stand der ${v.quelle} ersetzt`)],
  };
}

/**
 * Übernimmt eine Eintragseinheit samt ihrer Läufe aus der (abgebildeten) Sicherung. `ohneLaeufe`: Planläufe, die
 * eine eigene Zeile haben (`eintraegeVergleichen`) – sie bleiben, solange sie neben dem Übernommenen Platz haben.
 */
export function einheitUebernehmen(
  d: AppData,
  b: Einheit | undefined,
  s: Einheit,
  v: Vermerk,
  ohneLaeufe: ReadonlySet<ID>,
): { daten: AppData; beendet: number } {
  const sDocIds = new Set(s.docs.map((x) => x.id));
  const laeuft = new Set(s.runs.filter((r) => r.status === 'laufend').map((r) => r.documentId));
  const verzeichnisse = new Map(d.documents.filter((x) => x.kind === 'verzeichnis').map((x) => [x.id, x]));
  // Ein Plan, der ohne sein Verzeichnis kommt (hier gelöscht), behält seinen Lauf, auch wenn das Verzeichnis hier gebündelt läuft
  const mitLauf = (x: PlanDocument) => {
    const eltern = x.parentId && !sDocIds.has(x.parentId) ? verzeichnisse.get(x.parentId) : undefined;
    return eltern && laeuft.has(x.id) && !hatEigenenPlanlauf(x, [eltern]) ? { ...x, eigenerLauf: true } : x;
  };
  const documents = einsetzen(d.documents, s.docs.map(mitLauf));
  const vorher = new Map(d.runs.map((r) => [r.id, r]));
  const neueLaeufe = s.runs.map((r) => {
    const alt = vorher.get(r.id);
    if (alt && laufGleich(alt, r)) return alt;
    const lauf = alt ? laufVereinigen(alt, r) : r;
    return { ...lauf, protokoll: [...lauf.protokoll, protokollEintrag(v, `Aus ${v.quelle} übernommen`)] };
  });
  let runs = einsetzen(d.runs, neueLaeufe);

  // Läufe der Einheit, die nur im Bestand stehen
  const sRunIds = new Set(s.runs.map((r) => r.id));
  const einheitDocs = new Set([...sDocIds, ...(b?.docs.map((x) => x.id) ?? [])]);
  let beendet = 0;
  runs = runs.map((r) => {
    if (sRunIds.has(r.id) || !einheitDocs.has(r.documentId) || !istAktuellerLauf(r)) return r;
    if (!sDocIds.has(r.documentId) || ohneLaeufe.has(r.id)) {
      // Eintrag nur im Bestand bzw. Lauf mit eigener Zeile: Er bleibt, solange er der einzige eigenständige ist
      const doc = documents.find((x) => x.id === r.documentId);
      const allein = !runs.some((x) => x.id !== r.id && x.documentId === r.documentId && istAktuellerLauf(x));
      if (doc && hatEigenenPlanlauf(doc, documents) && allein) return r;
    }
    beendet++;
    return laufBeenden(r, v);
  });
  return { daten: { ...d, documents, runs }, beendet };
}

/**
 * Holt einen im Bestand gelöschten Planlauf zurück. Hat sein Eintrag inzwischen einen anderen aktuellen Lauf
 * oder läuft er in dem seines Verzeichnisses mit, kommt er als beendeter zurück – je Eintrag gilt höchstens einer.
 */
export function laufZurueckholen(d: AppData, lauf: PlanRun, v: Vermerk): AppData {
  const doc = d.documents.find((x) => x.id === lauf.documentId);
  if (!doc || d.runs.some((r) => r.id === lauf.id)) return d;
  const r = { ...lauf, protokoll: [...lauf.protokoll, protokollEintrag(v, `Aus ${v.quelle} übernommen`)] };
  const belegt = !hatEigenenPlanlauf(doc, d.documents) || d.runs.some((x) => x.documentId === doc.id && istAktuellerLauf(x));
  return { ...d, runs: [...d.runs, belegt && istAktuellerLauf(r) ? laufBeenden(r, v) : r] };
}
