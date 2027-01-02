/**
 * Pflichtenheft eines Projekts: mitgelieferte Vorlage, Platzhalter, die
 * Tabellen der Ansprechpartner und das Druckdokument.
 *
 * Das Pflichtenheft besteht aus Abschnitten (Kapitel und Unterkapitel), deren
 * Nummern aus der Reihenfolge entstehen (`kapitelNummern`). Die Liste ist
 * flach: Zu einem Kapitel gehören die Unterkapitel, die ihm folgen – verschoben
 * und entfernt wird es mit ihnen (`abschnittVerschieben`, `mitUnterkapiteln`).
 * Textabschnitte enthalten Platzhalter wie `{{gNummer}}`, die beim Ausgeben aus den Projekt-
 * und Stammdaten gefüllt werden (`platzhalterWerte`). Verweise auf Kapitel
 * sind ebenfalls Platzhalter – `{{kapitel.<schluessel>}}` über den festen
 * Schlüssel des Abschnitts – und setzen dessen aktuelle Nummer ein; ein
 * Verweis auf ein entfallenes Kapitel druckt „?“ (`KAPITEL_ENTFALLEN`,
 * gemeldet von `entfalleneVerweise`). Ansprechpartner
 * entstehen aus den Funktionen des Projekts und den Kontakten, die sie
 * ausfüllen (`ansprechpartnerZeilen`) – sie sind also stets auf dem Stand der
 * Funktionsliste. Was vor einer Ausgabe noch fehlt (unbekannte Platzhalter,
 * Kapitel ohne Titel oder Text, leere Stammdaten im Text,
 * Abschnitte ohne Person, Funktionen der beigelegten Planläufe ohne Person,
 * Ansprechpartner ohne Telefon und E-Mail, entfallene Workflows, Code des
 * Projekts, besetzte Funktionen ohne Abschnitt), sagt
 * allein `pflichtenheftPruefen`. Was im Projekt nicht gepflegt wird (Texte, Unterschriften,
 * Änderungsindex, Plancodierung), steht im Pflichtenheft selbst.
 *
 * Die Druckfassung (`pflichtenheftHtml`) ist ein Dokument mit eigener, fester
 * Gestaltung – sie gehört nicht zum Koralle-Design und bleibt hell. Inhalts-
 * und Anlagenverzeichnis springen zu Kapiteln und Anlagen.
 */
import { funktionenVergleich } from '../../../gemeinsam/funktionskatalog';
import { funktionsSchluessel } from '../../../gemeinsam/register';
import { formatDate } from '../../../shared/dates';
import { DRUCK_LOGO, DRUCK_SCHRIFT, html, logoImSeitenrand } from '../../../shared/print';
import { MASSSTAB_MAX, ablaufDiagrammSvg } from './ablaufDiagramm';
import { vorhandenePerson } from './besetzung';
import { personMitFirma } from './nachweis';
import { MUSTER_PROJEKTCODE, plancodierungHtml, projektCodeFehlt } from './plancodierung';
import {
  VORLAGE_BERICHTIGUNGEN,
  standardVorlage,
  vorlageAbschnitt,
  vorlageAbschnitte,
  vorlageSchluesselFuer,
} from './pflichtenheftVorlagen';
import { ROLLE_PL } from './seed';
import { SCHRITT_TABELLE_STIL, SEITE, schrittTabelle, type WorkflowDruckOptionen } from './workflowDruck';
import {
  EIGENE_ROLLE,
  GESCHAEFTSBEREICHE,
  geschaeftsbereichVon,
  leereStammdaten,
  type AppData,
  type GeschaeftsbereichId,
  type Contact,
  type ID,
  type ISODate,
  type Pflichtenheft,
  type PflichtenheftAbschnitt,
  type PflichtenheftAusgabe,
  type PflichtenheftStandEintrag,
  type ProcessTemplate,
  type Project,
  type Role,
  type Unterschrift,
} from './types';

export type NeueId = (prefix: string) => ID;

/* ------------------------------------------------------------------ */
/* Platzhalter                                                         */
/* ------------------------------------------------------------------ */

export type PflichtenheftPlatzhalterGruppe = 'projekt' | 'station' | 'auftraggeber' | 'anlagen';

export const PFLICHTENHEFT_GRUPPEN: { id: PflichtenheftPlatzhalterGruppe; label: string }[] = [
  { id: 'projekt', label: 'Projekt' },
  { id: 'station', label: 'Station und Strecke' },
  { id: 'auftraggeber', label: 'Auftraggeber' },
  { id: 'anlagen', label: 'Anlagen' },
];

export interface PflichtenheftPlatzhalter {
  schluessel: string;
  label: string;
  gruppe: PflichtenheftPlatzhalterGruppe;
  beschreibung: string;
}

export const PFLICHTENHEFT_PLATZHALTER: PflichtenheftPlatzhalter[] = [
  { schluessel: 'gNummer', label: 'Projektnummer DB', gruppe: 'projekt', beschreibung: 'Projektnummer der DB (G- bzw. E-Nummer)' },
  { schluessel: 'projektnummer', label: 'Projektnummer', gruppe: 'projekt', beschreibung: 'Projektnummer von Mailänder Consult' },
  { schluessel: 'projektname', label: 'Projektname', gruppe: 'projekt', beschreibung: 'Bezeichnung des Projekts' },
  { schluessel: 'planungsphase', label: 'Planungsphase', gruppe: 'projekt', beschreibung: 'Stammdaten: Planungsphase' },
  { schluessel: 'station', label: 'Station', gruppe: 'station', beschreibung: 'Bahnhof bzw. Haltepunkt' },
  { schluessel: 'stationKuerzel', label: 'Kürzel', gruppe: 'station', beschreibung: 'Kürzel der Betriebsstelle (Ril 100)' },
  { schluessel: 'bahnhofsNummer', label: 'Bahnhofsnummer', gruppe: 'station', beschreibung: 'Bahnhofsnummer' },
  { schluessel: 'stationsKm', label: 'Stations-km', gruppe: 'station', beschreibung: 'Stations-Kilometrierung' },
  { schluessel: 'streckenNummern', label: 'Streckennummern', gruppe: 'station', beschreibung: 'Nummern der betroffenen Strecken, mit Komma' },
  { schluessel: 'strecken', label: 'Streckenliste', gruppe: 'station', beschreibung: 'Je Zeile „Strecke Nummer  Bezeichnung“' },
  {
    schluessel: 'streckenabschnitte',
    label: 'Streckenabschnitte',
    gruppe: 'station',
    beschreibung: 'Je Zeile „Strecke Nummer von km … bis km …“',
  },
  { schluessel: 'auftraggeber', label: 'Auftraggeber', gruppe: 'auftraggeber', beschreibung: 'Stammdaten: Auftraggeber' },
  { schluessel: 'geschaeftsbereich', label: 'Geschäftsbereich', gruppe: 'auftraggeber', beschreibung: 'Stammdaten: Geschäftsbereich' },
  { schluessel: 'region', label: 'Region', gruppe: 'auftraggeber', beschreibung: 'Region der DB InfraGO, etwa „Südwest“' },
  { schluessel: 'projektleitung', label: 'Projektleitung', gruppe: 'auftraggeber', beschreibung: 'Name der Person mit der Funktion Projektleitung' },
  { schluessel: 'sharepointZentral', label: 'SharePoint zentral', gruppe: 'auftraggeber', beschreibung: 'Zentraler SharePoint-Ordner' },
  { schluessel: 'anlagePlanlaeufe', label: 'Anlage Planläufe', gruppe: 'anlagen', beschreibung: 'Nummer der Anlage „Planläufe und Ablaufdiagramme“' },
  { schluessel: 'anlagePlancodierung', label: 'Anlage Plancodierung', gruppe: 'anlagen', beschreibung: 'Nummer der Anlage „Plancodierung“' },
  { schluessel: 'anlageAenderungsindex', label: 'Anlage Änderungsindex', gruppe: 'anlagen', beschreibung: 'Nummer der Anlage „Änderungsindex“' },
];

const leereUnterschrift = (): Unterschrift => ({ ort: '', datum: null, funktion: '', name: '' });

/** Workflows, die das Projekt verwendet: seine Varianten und die Workflows seiner Planläufe. */
export function verwendeteWorkflows(data: AppData, project: Project): ProcessTemplate[] {
  const ausLaeufen = new Set(data.runs.filter((r) => r.projectId === project.id).map((r) => r.templateId));
  return data.templates.filter((t) => t.projectId === project.id || ausLaeufen.has(t.id));
}

/** Workflows zur Auswahl: die des Projekts zuerst, dann die projektübergreifenden. */
export function waehlbareWorkflows(data: AppData, project: Project): ProcessTemplate[] {
  return data.templates
    .filter((t) => t.projectId === null || t.projectId === project.id)
    .sort((a, b) => Number(a.projectId === null) - Number(b.projectId === null) || a.name.localeCompare(b.name, 'de'));
}

/** Was der Assistent beim Erstellen festlegt; ohne Angabe gelten die Vorgaben. */
export interface PflichtenheftAngaben {
  /** Workflows der Anlage „Planläufe“; ohne Angabe die im Projekt verwendeten (ohne solche: alle wählbaren). */
  workflowIds?: ID[];
  /** Weitere Personen im Abschnitt „Planlaufmanagement“ (etwa die Vertretung). */
  kontaktIds?: ID[];
  titelbild?: string;
  aufgestellt?: Partial<Unterschrift>;
  freigegeben?: Partial<Unterschrift>;
  /**
   * Code des Projekts in der Plancodierung – nur, wie ihn der Anwender nennt
   * (keine Vorbelegung, auch nicht mit dem Kürzel der Betriebsstelle). Ohne
   * Angabe bleibt die Kategorie „Projekt“ leer.
   */
  projektKuerzel?: string;
}

/**
 * Neues Pflichtenheft aus der Vorlage des Geschäftsbereichs (die gespeicherte,
 * sonst die mitgelieferte): Abschnitte und Kategorien erhalten neue Kennungen.
 * Ist die Kategorie „Projekt“ der Plancodierung leer, trägt der Code des
 * Projekts sie (samt Station bzw. Projektname) ein.
 */
export function neuesPflichtenheft(data: AppData, project: Project, neueId: NeueId, angaben: PflichtenheftAngaben = {}): Pflichtenheft {
  const s = { ...leereStammdaten(), ...project.stammdaten };
  const gb = geschaeftsbereichVon(s.geschaeftsbereich);
  const mitStation = GESCHAEFTSBEREICHE.find((g) => g.id === gb)?.station ?? true;
  const kuerzel = (angaben.projektKuerzel ?? '').trim();
  const bezeichnung = (mitStation && s.station.trim()) || project.name;
  const vorlage = standardVorlage(gb, neueId, kuerzel);
  const verwendet = verwendeteWorkflows(data, project);
  const ids = angaben.workflowIds ?? (verwendet.length > 0 ? verwendet : waehlbareWorkflows(data, project)).map((t) => t.id);
  const workflows = waehlbareWorkflows(data, project)
    .filter((t) => ids.includes(t.id))
    .map((t) => ({ workflowId: t.id, titel: t.name }));
  return {
    titel: vorlage.titel,
    deckblatt: vorlage.deckblatt,
    abschnitte: vorlage.abschnitte.map((a) => ({
      ...a,
      id: neueId('phab'),
      funktionen: [...a.funktionen],
      kontaktIds: a.art === 'plm' ? [...(angaben.kontaktIds ?? [])] : [],
    })),
    aufgestellt: { ...leereUnterschrift(), ...angaben.aufgestellt },
    freigegeben: { ...leereUnterschrift(), ...angaben.freigegeben },
    titelbild: angaben.titelbild ?? '',
    gewerkNamen: { ...vorlage.gewerkNamen },
    zeilenNamen: {},
    workflows,
    workflowHinweis: vorlage.workflowHinweis,
    plancodierung: {
      hinweis: vorlage.plancodierung.hinweis,
      kategorien: vorlage.plancodierung.kategorien.map((k) =>
        kuerzel && norm(k.name) === 'projekt' && !k.eintraege.trim()
          ? { ...k, id: neueId('phkat'), beispiel: kuerzel, eintraege: `${kuerzel}\t${bezeichnung}` }
          : { ...k, id: neueId('phkat') },
      ),
    },
    ausgaben: [],
    stand: null,
  };
}

/**
 * Ergänzt fehlende Felder – etwa in einer Sicherung, die von Hand bearbeitet
 * wurde. Pflichtenhefte vor den Ausgaben führten einen von Hand gepflegten
 * Änderungsindex (`aenderungen` mit Datum) und die Zeile „Zuletzt geändert“
 * als Eingabe: Die Einträge werden je Datum zu Ausgaben.
 */
export function pflichtenheftAufbereiten(roh: Partial<Pflichtenheft>): Pflichtenheft {
  const ph = roh as Partial<Pflichtenheft> & { aenderungen?: { id: ID; datum: string; stelle: string; text: string }[] };
  const u = (x?: Partial<Unterschrift>): Unterschrift => ({ ...leereUnterschrift(), ...(x ?? {}) });
  let ausgaben: PflichtenheftAusgabe[] = ph.ausgaben ?? [];
  if (!ph.ausgaben && ph.aenderungen?.length) {
    const daten = [...new Set(ph.aenderungen.map((a) => a.datum))].sort();
    ausgaben = daten.map((datum) => ({
      id: `phaus-${datum}`,
      datum,
      von: '',
      aenderungen: ph.aenderungen!.filter((a) => a.datum === datum).map(({ id, stelle, text }) => ({ id, stelle, text })),
    }));
  }
  // Ohne (oder mit doppeltem) Schlüssel – etwa in einer von Hand bearbeiteten Sicherung – gilt der aus der Kennung
  const vergeben = new Set<string>();
  const schluesselVon = (a: PflichtenheftAbschnitt) => {
    const k = a.schluessel && !vergeben.has(a.schluessel) ? a.schluessel : eindeutig(eigenerSchluessel(a.id), vergeben);
    vergeben.add(k);
    return k;
  };
  return {
    titel: ph.titel ?? '',
    deckblatt: ph.deckblatt ?? 'Projekt {{gNummer}}\n\n**{{projektname}}**',
    abschnitte: (ph.abschnitte ?? []).map((a) => ({
      ...a,
      schluessel: schluesselVon(a),
      text: a.text ?? '',
      funktionen: a.funktionen ?? [],
      kontaktIds: a.kontaktIds ?? [],
      ebene: a.ebene === 2 ? 2 : 1,
    })),
    aufgestellt: u(ph.aufgestellt),
    freigegeben: u(ph.freigegeben),
    titelbild: ph.titelbild ?? '',
    gewerkNamen: ph.gewerkNamen ?? {},
    zeilenNamen: ph.zeilenNamen ?? {},
    workflows: ph.workflows ?? [],
    workflowHinweis: ph.workflowHinweis ?? '',
    plancodierung: { kategorien: ph.plancodierung?.kategorien ?? [], hinweis: ph.plancodierung?.hinweis ?? '' },
    ausgaben,
    stand: ph.stand ?? null,
  };
}

/** Titel, mit dem „+ Kapitel“ ein Kapitel anlegt – bleibt er stehen, nennt ihn die Prüfliste (`pflichtenheftPruefen`). */
export const NEUES_KAPITEL = 'Neues Kapitel';

/** Schlüssel eines selbst angelegten Abschnitts: aus seiner Kennung, nur mit Zeichen, die ein Platzhalter erlaubt. */
export function eigenerSchluessel(id: ID): string {
  return id.replace(/\W/g, '_');
}

/** Hängt „_“ an, bis der Schlüssel noch nicht vergeben ist. */
function eindeutig(schluessel: string, vergeben: Set<string>): string {
  let k = schluessel;
  while (vergeben.has(k)) k += '_';
  return k;
}

/**
 * Umstellung auf Fassung 20 (in `migriere`, store/storage.ts): Abschnitte ohne
 * Schlüssel erhalten den der Vorlage, wenn Art und Titel passen
 * (`vorlageSchluesselFuer`), sonst einen aus ihrer Kennung. Mit `berichtigen`
 * (nur beim Umstieg von einer früheren Fassung) ersetzt sie in den Texten die
 * Sätze aus `VORLAGE_BERICHTIGUNGEN` – nur, wo sie noch wörtlich stehen, und
 * Kapitelverweise nur, wenn es das Kapitel gibt: R-8 (Personenbahnhöfe ohne
 * „Kapitel 8“), R-9 (feste Kapitelverweise der Vorlagen als Platzhalter) und
 * A-46 (keine „Anzahl der benötigten Fertigungen“). Was sich dadurch im
 * gedruckten Text ändert, schlägt die nächste Ausgabe für den Änderungsindex
 * vor; ein umgestellter Verweis mit derselben Nummer ändert nichts. Zuletzt
 * stellt sie die gespeicherten Stände (`stand` und `standVorher` der letzten
 * Ausgabe) auf die Schlüssel der Abschnitte um (`pflichtenheftStand`):
 * `ab:<Kennung>` → `ab:<Schlüssel>`, `ap:<Kennung>|…` → `ap:<Schlüssel>|…`;
 * Einträge ohne vorhandenen Abschnitt bleiben (sie melden weiter „entfallen“).
 * Mehrfach angewandt, ändert sie nichts mehr – Kennungen tragen einen
 * Bindestrich, Schlüssel nur Wortzeichen, und ein Eintrag, der schon einen
 * Schlüssel nennt, bleibt.
 */
export function pflichtenheftFassung20(ph: Pflichtenheft, berichtigen: boolean): Pflichtenheft {
  if (!Array.isArray(ph.abschnitte)) return ph;
  const vergeben = new Set(ph.abschnitte.map((a) => a.schluessel).filter((k): k is string => !!k));
  let geaendert = false;
  const mitSchluessel = ph.abschnitte.map((a) => {
    if (a.schluessel) return a;
    const ausVorlage = vorlageSchluesselFuer(a.art, a.titel ?? '');
    const schluessel = ausVorlage && !vergeben.has(ausVorlage) ? ausVorlage : eindeutig(eigenerSchluessel(a.id), vergeben);
    vergeben.add(schluessel);
    geaendert = true;
    return { ...a, schluessel };
  });
  const abschnitte = mitSchluessel.map((a) => {
    if (!berichtigen || !a.text) return a;
    let text = a.text;
    for (const b of VORLAGE_BERICHTIGUNGEN) {
      if ((!b.ziel || vergeben.has(b.ziel)) && text.includes(b.alt)) text = text.split(b.alt).join(b.neu);
    }
    if (text === a.text) return a;
    geaendert = true;
    return { ...a, text };
  });
  // Stände über den festen Schlüssel der Abschnitte statt über die Kennung
  const schluessel = new Set(abschnitte.map((a) => a.schluessel));
  const schluesselZurKennung = new Map(abschnitte.filter((a) => a.id !== a.schluessel).map((a) => [a.id, a.schluessel]));
  const umschluesseln = <S extends Record<string, PflichtenheftStandEintrag> | null | undefined>(stand: S): S => {
    if (!stand) return stand;
    let anders = false;
    const neu: Record<string, PflichtenheftStandEintrag> = {};
    for (const [k, eintrag] of Object.entries(stand)) {
      const m = /^(ab|ap):([^|]*)(.*)$/.exec(k);
      const ziel = m && !schluessel.has(m[2]) ? schluesselZurKennung.get(m[2]) : undefined;
      const nk = m && ziel !== undefined ? `${m[1]}:${ziel}${m[3]}` : k;
      if (nk !== k) anders = true;
      if (nk === k || !(nk in neu)) neu[nk] = eintrag;
    }
    return anders ? (neu as S) : stand;
  };
  const stand = umschluesseln(ph.stand);
  const ausgaben = Array.isArray(ph.ausgaben) ? ph.ausgaben : [];
  const letzte = ausgaben.at(-1);
  const standVorher = letzte ? umschluesseln(letzte.standVorher) : undefined;
  const ausgabenNeu = letzte && standVorher !== letzte.standVorher ? [...ausgaben.slice(0, -1), { ...letzte, standVorher }] : ph.ausgaben;
  if (stand !== ph.stand || ausgabenNeu !== ph.ausgaben) geaendert = true;
  return geaendert ? { ...ph, abschnitte, stand, ausgaben: ausgabenNeu } : ph;
}

/* ------------------------------------------------------------------ */
/* Kapitel mit ihren Unterkapiteln                                     */
/* ------------------------------------------------------------------ */

/** Ende (ausschließlich) des Kapitels, in dem Stelle `i` liegt: das nächste Kapitel, sonst das Ende der Liste. */
function kapitelEnde(abschnitte: readonly Pick<PflichtenheftAbschnitt, 'ebene'>[], i: number): number {
  const naechstes = abschnitte.findIndex((a, j) => j > i && a.ebene === 1);
  return naechstes < 0 ? abschnitte.length : naechstes;
}

/** Was miteinander verschoben und entfernt wird: ein Kapitel mit seinen Unterkapiteln, ein Unterkapitel allein. */
export function mitUnterkapiteln(abschnitte: PflichtenheftAbschnitt[], id: ID): PflichtenheftAbschnitt[] {
  const i = abschnitte.findIndex((a) => a.id === id);
  return i < 0 ? [] : abschnitte.slice(i, abschnitte[i].ebene === 1 ? kapitelEnde(abschnitte, i) : i + 1);
}

/**
 * Verschiebt einen Abschnitt um eine Stelle: ein Kapitel mit seinen
 * Unterkapiteln über das ganze Nachbarkapitel hinweg, ein Unterkapitel um eine
 * Zeile – am Rand seines Kapitels in das benachbarte, aber nicht vor das erste
 * Kapitel. Geht es nicht weiter, kommt dieselbe Liste zurück (der Knopf ist
 * dann gesperrt).
 */
export function abschnittVerschieben(abschnitte: PflichtenheftAbschnitt[], id: ID, richtung: -1 | 1): PflichtenheftAbschnitt[] {
  const block = mitUnterkapiteln(abschnitte, id);
  if (block.length === 0) return abschnitte;
  const i = abschnitte.indexOf(block[0]);
  const uebrige = abschnitte.filter((a) => !block.includes(a));
  let ziel = i + richtung;
  if (ziel < 0 || ziel > uebrige.length) return abschnitte;
  if (block[0].ebene === 1) {
    if (richtung > 0) ziel = kapitelEnde(uebrige, i);
    else while (ziel > 0 && uebrige[ziel].ebene === 2) ziel--;
  } else if (richtung < 0 && uebrige[ziel].ebene === 1 && !uebrige.slice(0, ziel).some((a) => a.ebene === 1)) {
    return abschnitte;
  }
  return [...uebrige.slice(0, ziel), ...block, ...uebrige.slice(ziel)];
}

/** Stelle des Anlagenverzeichnisses, das am Ende bleibt: Neue Kapitel kommen davor. Ohne dieses das Ende der Liste. */
function stelleVorAnlagen(abschnitte: PflichtenheftAbschnitt[]): number {
  const anlagen = abschnitte.findIndex((a) => a.art === 'anlagen' && a.ebene === 1);
  return anlagen < 0 ? abschnitte.length : anlagen;
}

/**
 * Fügt einen neuen Abschnitt ein: einen Abschnitt „Ansprechpartner“ als
 * Unterkapitel hinter den übrigen (ohne solche im Kapitel „Ansprechpartner“ der
 * Vorlage, ohne auch dieses als eigenes Kapitel), ein Kapitel vor dem
 * Anlagenverzeichnis.
 */
export function abschnittEinfuegen(ph: Pflichtenheft, neu: Omit<PflichtenheftAbschnitt, 'ebene'>): Pflichtenheft {
  const liste = [...ph.abschnitte];
  let davor = -1;
  if (neu.art === 'ansprechpartner') {
    davor = liste.reduce((l, a, i) => (a.art === 'ansprechpartner' || a.art === 'plm' ? i : l), -1);
    if (davor < 0) davor = liste.findIndex((a) => a.schluessel === 'ansprechpartner');
  }
  liste.splice(davor < 0 ? stelleVorAnlagen(liste) : davor + 1, 0, { ...neu, ebene: davor < 0 ? 1 : 2 });
  return { ...ph, abschnitte: liste };
}

/* ------------------------------------------------------------------ */
/* Aus der Vorlage                                                     */
/* ------------------------------------------------------------------ */

/** Abschnitte der mitgelieferten Vorlage des Geschäftsbereichs, die im Pflichtenheft fehlen – „Aus der Vorlage einfügen …“. */
export function fehlendeVorlageAbschnitte(ph: Pflichtenheft, gb: GeschaeftsbereichId) {
  const vorhanden = new Set(ph.abschnitte.map((a) => a.schluessel));
  return vorlageAbschnitte(gb).filter((a) => !vorhanden.has(a.schluessel));
}

/**
 * Fügt einen Abschnitt der Vorlage mit Kennung `id` wieder ein, an seiner
 * Stelle: ein Kapitel mit seinen fehlenden Unterkapiteln hinter dem nächsten
 * vorhandenen Kapitel, das in der Vorlage davor steht, sonst vor dem nächsten,
 * das danach steht, sonst vor dem Anlagenverzeichnis; ein Unterkapitel in sein
 * Kapitel – fehlt es, kommt es mit. Stehen dort Unterkapitel der Vorlage ohne
 * ihr Kapitel am Ende eines fremden (früher blieben sie beim Verschieben und
 * Entfernen zurück), setzt es sich vor das erste von ihnen – selbst angelegte
 * Ansprechpartner dazwischen und dahinter kommen mit. Mit dem Schlüssel der
 * Vorlage – Verweise auf das entfernte Kapitel gelten damit wieder. Steht der
 * Abschnitt schon im Pflichtenheft, bleibt es unverändert.
 */
export function ausVorlageEinfuegen(ph: Pflichtenheft, gb: GeschaeftsbereichId, schluessel: string, id: ID): Pflichtenheft {
  const vorlage = vorlageAbschnitte(gb);
  const i = vorlage.findIndex((a) => a.schluessel === schluessel);
  if (i < 0 || ph.abschnitte.some((a) => a.schluessel === schluessel)) return ph;
  const neu = (v: (typeof vorlage)[number]): PflichtenheftAbschnitt => ({
    ...v,
    id: v === vorlage[i] ? id : `${id}-${v.schluessel}`,
    text: v.text ?? '',
    funktionen: [...(v.funktionen ?? [])],
    kontaktIds: [],
  });
  let k = i;
  while (vorlage[k].ebene === 2) k--;
  const unter = vorlage.slice(k + 1, kapitelEnde(vorlage, k));
  const liste = [...ph.abschnitte];
  const stelleVon = (s: string) => liste.findIndex((a) => a.schluessel === s);

  if (stelleVon(vorlage[k].schluessel) < 0) {
    const stellen = (teil: typeof vorlage) => teil.filter((v) => v.ebene === 1).map((v) => stelleVon(v.schluessel)).filter((s) => s >= 0);
    const davor = stellen(vorlage.slice(0, k)).at(-1);
    const danach = stellen(vorlage.slice(k + 1))[0] ?? stelleVorAnlagen(liste);
    // Immer zwischen zwei Kapiteln – ein Nachfolger, der jetzt Unterkapitel ist, behält sein Kapitel
    const stelle = davor !== undefined ? kapitelEnde(liste, davor) : liste[danach]?.ebene === 2 ? kapitelEnde(liste, danach) : danach;
    // Erstes zurückgebliebenes Unterkapitel der Vorlage am Ende eines Kapitels – ab dort auch selbst angelegte Ansprechpartner
    const verwaistAb = (ende: number) => {
      let ab = -1;
      for (let p = ende - 1; p >= 0 && liste[p].ebene === 2; p--) {
        if (unter.some((u) => u.schluessel === liste[p].schluessel)) ab = p;
        else if (liste[p].art !== 'ansprechpartner') break;
      }
      return ab;
    };
    const ab = [stelle, kapitelEnde(liste, stelle)].map(verwaistAb).find((p) => p >= 0);
    liste.splice(ab ?? stelle, 0, neu(vorlage[k]));
  }
  for (const u of i === k ? unter : [vorlage[i]]) {
    if (stelleVon(u.schluessel) >= 0) continue;
    const kapitel = stelleVon(vorlage[k].schluessel);
    const ende = kapitelEnde(liste, kapitel);
    const davor = unter.slice(0, unter.indexOf(u)).map((v) => stelleVon(v.schluessel)).filter((s) => s > kapitel && s < ende);
    liste.splice((davor.at(-1) ?? kapitel) + 1, 0, neu(u));
  }
  return { ...ph, abschnitte: liste };
}

/** Text des Abschnitts in der mitgelieferten Vorlage; null, wenn er nicht aus ihr stammt – „Text der Vorlage wiederherstellen“. */
export function vorlageText(gb: GeschaeftsbereichId, abschnitt: PflichtenheftAbschnitt): string | null {
  const v = vorlageAbschnitt(gb, abschnitt.schluessel);
  return v && v.art === abschnitt.art ? (v.text ?? '') : null;
}

/**
 * Ob ein Abschnitt aus der Vorlage etwas trägt, das „Aus der Vorlage einfügen
 * …“ nach dem Entfernen nicht zurückbrächte: anderer Titel oder Text, andere
 * Gliederung oder Funktionen, gewählte Personen, benannte Zeilen der
 * Ansprechpartner. Die Rückfrage „Abschnitt entfernen?“ sagt es dann. Auch ein
 * unberührter Text aus einer früheren Fassung der Vorlage weicht ab.
 */
export function weichtVonVorlageAb(ph: Pflichtenheft, gb: GeschaeftsbereichId, abschnitt: PflichtenheftAbschnitt): boolean {
  const v = vorlageAbschnitt(gb, abschnitt.schluessel);
  const text = vorlageText(gb, abschnitt);
  if (!v || text === null) return false;
  return (
    abschnitt.text !== text ||
    abschnitt.titel !== v.titel ||
    abschnitt.ebene !== v.ebene ||
    abschnitt.funktionen.join('\n') !== (v.funktionen ?? []).join('\n') ||
    abschnitt.kontaktIds.length > 0 ||
    Object.keys(ph.zeilenNamen).some((k) => k.startsWith(`${abschnitt.id}|`))
  );
}

/* ------------------------------------------------------------------ */
/* Nummern, Werte, Ansprechpartner                                     */
/* ------------------------------------------------------------------ */

/** Nummern der Abschnitte: „1“, „5.1“ … aus Ebene und Reihenfolge. */
export function kapitelNummern(abschnitte: PflichtenheftAbschnitt[]): Map<ID, string> {
  const nummern = new Map<ID, string>();
  let kapitel = 0;
  let unter = 0;
  for (const a of abschnitte) {
    if (a.ebene === 1) {
      kapitel += 1;
      unter = 0;
      nummern.set(a.id, String(kapitel));
    } else {
      unter += 1;
      nummern.set(a.id, `${kapitel}.${unter}`);
    }
  }
  return nummern;
}

/** Nummer des Anlagenverzeichnisses – ohne eigenen Abschnitt das Kapitel nach dem letzten. */
export function anlagenNummer(abschnitte: PflichtenheftAbschnitt[]): string {
  const nummern = kapitelNummern(abschnitte);
  const a = abschnitte.find((x) => x.art === 'anlagen');
  if (a) return nummern.get(a.id)!;
  return String(abschnitte.filter((x) => x.ebene === 1).length + 1);
}

const personName = (c: Pick<Contact, 'vorname' | 'nachname' | 'firma'>) => `${c.vorname} ${c.nachname}`.trim() || c.firma.trim();
const norm = (s: string) => s.trim().toLowerCase();

/**
 * Ort aus einer Anschrift: was in der letzten Zeile hinter der Postleitzahl
 * steht – auch bei einzeiliger Anschrift („Presselstraße 17, 70191
 * Stuttgart“). Ohne eine solche Stelle die letzte Zeile ohne Länderkennung und
 * Postleitzahl.
 */
export function ortAus(anschrift: string): string {
  const zeilen = anschrift.split('\n').map((z) => z.trim()).filter(Boolean);
  const letzte = zeilen[zeilen.length - 1] ?? '';
  const hinterPlz = /(?:^|[\s,;])(?:[A-Z]{1,2}-)?\d{4,5}\s+([^\d\s,;][^,;]+)$/.exec(letzte)?.[1];
  return (hinterPlz ?? letzte.replace(/^(?:[A-Z]{1,2}-)?\d{4,5}\s+/, '')).trim();
}

/** Kontakte eines Projekts, die eine Funktion dieser Bezeichnung ausfüllen. */
function inhaber(data: AppData, project: Project, funktion: string): Contact[] {
  const rollen = new Set(data.roles.filter((r) => r.projectId === project.id && norm(r.name) === norm(funktion)).map((r) => r.id));
  return data.contacts.filter((c) => c.projectId === project.id && c.zuordnungen.some((z) => rollen.has(z.roleId)));
}

export function eigenerKontakt(data: AppData, project: Project): Contact | undefined {
  return data.contacts.find((c) => c.projectId === project.id && c.eigen);
}

export function platzhalterWerte(data: AppData, project: Project, ph: Pflichtenheft): Record<string, string> {
  const s = { ...leereStammdaten(), ...project.stammdaten };
  const anlage = anlagenNummer(ph.abschnitte);
  const nummern = kapitelNummern(ph.abschnitte);
  const pl = inhaber(data, project, ROLLE_PL)[0];
  return {
    gNummer: project.gNummer,
    projektnummer: project.nummer,
    projektname: project.name,
    planungsphase: s.planungsphase,
    station: s.station,
    stationKuerzel: s.stationKuerzel,
    bahnhofsNummer: s.bahnhofsNummer,
    stationsKm: s.stationsKm,
    streckenNummern: s.strecken.map((x) => x.nummer.trim()).filter(Boolean).join(', '),
    strecken: s.strecken
      .filter((x) => x.nummer.trim() || x.bezeichnung.trim())
      .map((x) => `Strecke ${x.nummer.trim()}  ${x.bezeichnung.trim()}`.trim())
      .join('\n'),
    streckenabschnitte: s.strecken
      .filter((x) => x.nummer.trim())
      .map((x) =>
        [
          `Strecke ${x.nummer.trim()}`,
          x.kmVon?.trim() ? `von km ${x.kmVon.trim()}` : '',
          x.kmBis?.trim() ? `bis km ${x.kmBis.trim()}` : '',
        ]
          .filter(Boolean)
          .join(' '),
      )
      .join('\n'),
    auftraggeber: s.auftraggeber,
    geschaeftsbereich: s.geschaeftsbereich,
    region: s.region,
    projektleitung: pl ? personName(pl) : '',
    sharepointZentral: s.sharepointZentral,
    anlagePlanlaeufe: `${anlage}.1`,
    anlagePlancodierung: `${anlage}.2`,
    anlageAenderungsindex: `${anlage}.3`,
    // Kapitelverweise: die Nummer, die das Kapitel jetzt hat
    ...Object.fromEntries(ph.abschnitte.map((a) => [`${KAPITEL_PRAEFIX}${a.schluessel}`, nummern.get(a.id)!])),
  };
}

/** Platzhalter im Text: {{schluessel}}, Kapitelverweise mit Punkt ({{kapitel.plancodierung}}). */
const PLATZHALTER_MUSTER = /\{\{\s*([\w.]+)\s*\}\}/g;

/** Vorsilbe der Kapitelverweise: `{{kapitel.<Schlüssel des Abschnitts>}}`. */
export const KAPITEL_PRAEFIX = 'kapitel.';

/** Was ein Verweis auf ein Kapitel druckt, das es nicht mehr gibt. */
export const KAPITEL_ENTFALLEN = '?';

/** Setzt die Werte ein; ein Verweis auf ein entfallenes Kapitel wird „?“, andere unbekannte Platzhalter bleiben stehen. */
export function textEinsetzen(text: string, werte: Record<string, string>): string {
  return text.replace(PLATZHALTER_MUSTER, (ganz, k: string) =>
    k in werte ? werte[k] : k.startsWith(KAPITEL_PRAEFIX) ? KAPITEL_ENTFALLEN : ganz,
  );
}

/** Schlüssel der Kapitel, auf die ein Text verweist (in der Reihenfolge des Texts, auch mehrfach). */
export function kapitelVerweise(text: string): string[] {
  return [...text.matchAll(PLATZHALTER_MUSTER)]
    .map((m) => m[1])
    .filter((k) => k.startsWith(KAPITEL_PRAEFIX))
    .map((k) => k.slice(KAPITEL_PRAEFIX.length));
}

/** Eine Stelle des Pflichtenhefts mit Text, der Platzhalter enthalten kann. */
export interface TextStelle {
  /** Abschnitt; null für Deckblatt und Hinweis unter den Ablaufdiagrammen. */
  abschnittId: ID | null;
  /** Für Meldungen: „Kapitel 2 „Abwicklung der Planläufe““, „Deckblatt“ … */
  stelle: string;
  text: string;
}

function textStellen(ph: Pflichtenheft): TextStelle[] {
  const nummern = kapitelNummern(ph.abschnitte);
  return [
    { abschnittId: null, stelle: 'Titel des Deckblatts', text: ph.titel },
    { abschnittId: null, stelle: 'Deckblatt', text: ph.deckblatt },
    ...ph.abschnitte.map((a) => ({
      abschnittId: a.id,
      stelle: `Kapitel ${nummern.get(a.id)} „${a.titel.trim() || 'ohne Titel'}“`,
      text: a.text,
    })),
    { abschnittId: null, stelle: 'Hinweis unter jedem Ablaufdiagramm', text: ph.workflowHinweis },
  ];
}

/** Stellen, die auf einen dieser Abschnitte verweisen (ohne die Abschnitte selbst) – die Warnung beim Entfernen. */
export function verweiseAuf(ph: Pflichtenheft, abschnitte: PflichtenheftAbschnitt[]): TextStelle[] {
  const schluessel = new Set(abschnitte.map((a) => a.schluessel));
  return textStellen(ph).filter(
    (t) => !abschnitte.some((a) => a.id === t.abschnittId) && kapitelVerweise(t.text).some((k) => schluessel.has(k)),
  );
}

/** Stellen mit einem Verweis auf ein Kapitel, das es nicht mehr gibt – je Stelle einmal; gedruckt steht dort „?“. */
export function entfalleneVerweise(ph: Pflichtenheft): TextStelle[] {
  const vorhanden = new Set(ph.abschnitte.map((a) => a.schluessel));
  return textStellen(ph).filter((t) => kapitelVerweise(t.text).some((k) => !vorhanden.has(k)));
}

export interface AnsprechpartnerZeile {
  /** Schlüssel für eine abweichende Bezeichnung (`Pflichtenheft.zeilenNamen`). */
  schluessel: string;
  /** Bezeichnung ohne Abweichung – Gewerk bzw. Funktion. */
  vorgabe: string;
  label: string;
  kontakte: Contact[];
  /** Alle Funktionen der Zeile (`funktionsSchluessel`) – die erste steht auch in `schluessel`. */
  funktionen: string[];
  /** Je Funktion ihre Bezeichnung in `vorgabe`, in der Reihenfolge von `funktionen`. */
  teilVorgaben: string[];
}

/**
 * Zeilen eines Abschnitts „Ansprechpartner“: je Funktion (in allen Gewerken)
 * die Personen, die sie ausfüllen. Füllen dieselben Personen mehrere der
 * Funktionen aus, stehen sie in einer Zeile („EEA 50 Hz / OLA“). `offen`
 * nennt die Funktionen ohne Person, `unbesetzt` die Zeilen, die es gäbe, wären
 * alle Funktionen des Projekts besetzt; `mitKopf`, ob die Tabelle die Kopfzeile
 * „Gewerk | Zuständig“ trägt (nicht bei rein übergreifenden Funktionen).
 */
export function ansprechpartnerZeilen(
  data: AppData,
  project: Project,
  abschnitt: PflichtenheftAbschnitt,
  ph: Pflichtenheft,
): { zeilen: AnsprechpartnerZeile[]; offen: string[]; unbesetzt: string[]; mitKopf: boolean } {
  const gesucht = abschnitt.funktionen.map(norm).filter(Boolean);
  const gewerkRang = (g: string | null) => (g === null ? -1 : data.gewerke.indexOf(g) === -1 ? 999 : data.gewerke.indexOf(g));
  const rollen = data.roles
    .filter((r) => r.projectId === project.id && gesucht.includes(norm(r.name)))
    .sort(
      (a, b) =>
        gesucht.indexOf(norm(a.name)) - gesucht.indexOf(norm(b.name)) ||
        gewerkRang(a.gewerk) - gewerkRang(b.gewerk) ||
        (a.gewerk ?? '').localeCompare(b.gewerk ?? '', 'de'),
    );
  const gewerkName = (g: string) => ph.gewerkNamen[g]?.trim() || g;
  const vorgabeVon = (r: Role) => {
    if (!r.gewerk) return r.name;
    if (gesucht.length > 1 && norm(r.name) !== gesucht[0]) return `${r.name} ${gewerkName(r.gewerk)}`;
    return gewerkName(r.gewerk);
  };
  const zeilen: AnsprechpartnerZeile[] = [];
  const unbesetzt: string[] = [];
  const besetzt = new Set<string>();
  for (const r of rollen) {
    const kontakte = data.contacts.filter((c) => c.projectId === project.id && c.zuordnungen.some((z) => z.roleId === r.id));
    if (kontakte.length === 0) {
      unbesetzt.push(vorgabeVon(r));
      continue;
    }
    besetzt.add(norm(r.name));
    const kennung = kontakte.map((c) => c.id).sort().join(',');
    const gleich = zeilen.find((z) => z.kontakte.map((c) => c.id).sort().join(',') === kennung);
    const vorgabe = vorgabeVon(r);
    if (gleich) {
      gleich.funktionen.push(funktionsSchluessel(r));
      gleich.teilVorgaben.push(vorgabe);
      if (!gleich.vorgabe.split(' / ').includes(vorgabe)) gleich.vorgabe = `${gleich.vorgabe} / ${vorgabe}`;
      continue;
    }
    zeilen.push({
      schluessel: `${abschnitt.id}|${funktionsSchluessel(r)}`,
      vorgabe,
      label: '',
      kontakte,
      funktionen: [funktionsSchluessel(r)],
      teilVorgaben: [vorgabe],
    });
  }
  for (const z of zeilen) z.label = ph.zeilenNamen[z.schluessel]?.trim() || z.vorgabe;
  // Funktionen, die in keinem Gewerk eine Person ausfüllt (oder die es im Projekt nicht gibt) –
  // unbesetzte Gewerke einer sonst besetzten Funktion sind der Regelfall und bleiben ungenannt
  const offen = abschnitt.funktionen.map((f) => f.trim()).filter((f) => f && !besetzt.has(norm(f)));
  return { zeilen, offen, unbesetzt, mitKopf: gesucht.length > 1 || rollen.some((r) => r.gewerk !== null) };
}

/** Personen des Abschnitts „Planlaufmanagement“: die angemeldete Person und die gewählten Kontakte. */
export function plmKontakte(data: AppData, project: Project, abschnitt: PflichtenheftAbschnitt): Contact[] {
  const eigen = eigenerKontakt(data, project);
  const weitere = abschnitt.kontaktIds
    .map((id) => data.contacts.find((c) => c.id === id && c.projectId === project.id))
    .filter((c): c is Contact => !!c && !c.eigen);
  return [...(eigen ? [eigen] : []), ...weitere];
}

/* ------------------------------------------------------------------ */
/* Vor der Ausgabe prüfen                                              */
/* ------------------------------------------------------------------ */

/** Eine im Projekt besetzte Funktion, die in keinem Abschnitt „Ansprechpartner“ steht. */
export interface BesetztOhneAbschnitt {
  /** Bezeichnung (in allen Gewerken, wie sie ein Abschnitt nennt). */
  name: string;
  art: string;
  /** Personen, die sie ausfüllen – ohne die, die schon im Abschnitt „Planlaufmanagement“ stehen. */
  personen: Contact[];
}

/**
 * Besetzte Funktionen, deren Personen im Pflichtenheft fehlen, weil kein
 * Abschnitt „Ansprechpartner“ sie nennt – je Bezeichnung (über alle Gewerke)
 * ein Eintrag, in der Reihenfolge der Funktionslisten (Art, Bezeichnung). Die
 * eigene Funktion Planlaufmanagement ist keine Lücke, ebenso wenig Personen,
 * die schon im Abschnitt „Planlaufmanagement“ stehen.
 */
export function besetztOhneAbschnitt(data: AppData, project: Project, ph: Pflichtenheft): BesetztOhneAbschnitt[] {
  const genannt = new Set(ph.abschnitte.filter((a) => a.art === 'ansprechpartner').flatMap((a) => a.funktionen.map(norm)));
  const imPlm = new Set(ph.abschnitte.filter((a) => a.art === 'plm').flatMap((a) => plmKontakte(data, project, a).map((c) => c.id)));
  const kontakte = data.contacts.filter((c) => c.projectId === project.id && !imPlm.has(c.id));
  const luecken = new Map<string, BesetztOhneAbschnitt>();
  for (const r of data.roles.filter((x) => x.projectId === project.id).sort(funktionenVergleich(data.gewerke))) {
    const n = norm(r.name);
    if (!n || n === norm(EIGENE_ROLLE) || genannt.has(n)) continue;
    const personen = kontakte.filter((c) => c.zuordnungen.some((z) => z.roleId === r.id));
    if (personen.length === 0) continue;
    const eintrag = luecken.get(n) ?? { name: r.name.trim(), art: r.art, personen: [] };
    for (const c of personen) if (!eintrag.personen.includes(c)) eintrag.personen.push(c);
    luecken.set(n, eintrag);
  }
  return [...luecken.values()];
}

/** Wohin eine Zeile der Prüfliste springt. */
export type PruefZiel =
  | { art: 'stammdaten' }
  | { art: 'projektdaten' }
  | { art: 'funktionen' }
  /** Dialog „Angemeldet als“ – dort stehen die Kontaktdaten der eigenen Person. */
  | { art: 'angemeldet' }
  | { art: 'deckblatt' }
  | { art: 'abschnitt'; id: ID }
  | { art: 'anlagen' }
  /** Eine Kategorie der Plancodierung. */
  | { art: 'plancodierung'; id: ID }
  /** Feld „Hinweis unter dem Schema“ der Plancodierung. */
  | { art: 'codierungshinweis' }
  /** Ein Feld unter „Bezeichnung der Gewerke“. */
  | { art: 'gewerk'; name: string }
  | { art: 'luecke'; name: string };

export interface PruefPunkt {
  /** Eindeutig je Liste (Schlüssel der Zeile). */
  schluessel: string;
  text: string;
  ziel: PruefZiel;
}

/**
 * Wo die Werte der Platzhalter gepflegt werden – für die Zeilen „… ist leer, wird aber verwendet“.
 * `station`: Das Feld führen die Stammdaten nur bei einem Geschäftsbereich mit Station (`GESCHAEFTSBEREICHE`).
 */
const PRUEF_FELD: Record<string, { feld: string; ziel: 'stammdaten' | 'projektdaten' | 'funktionen'; station?: true }> = {
  gNummer: { feld: 'G-Nummer', ziel: 'projektdaten' },
  projektnummer: { feld: 'Projektnummer', ziel: 'projektdaten' },
  projektname: { feld: 'Projektname', ziel: 'projektdaten' },
  planungsphase: { feld: 'Planungsphase', ziel: 'stammdaten' },
  station: { feld: 'Bahnhof bzw. Haltepunkt', ziel: 'stammdaten', station: true },
  stationKuerzel: { feld: 'Kürzel der Betriebsstelle (Ril 100)', ziel: 'stammdaten', station: true },
  bahnhofsNummer: { feld: 'Bahnhofsnummer', ziel: 'stammdaten', station: true },
  stationsKm: { feld: 'Stations-km', ziel: 'stammdaten', station: true },
  streckenNummern: { feld: 'Betroffene Strecken', ziel: 'stammdaten' },
  strecken: { feld: 'Betroffene Strecken', ziel: 'stammdaten' },
  streckenabschnitte: { feld: 'Betroffene Strecken', ziel: 'stammdaten' },
  auftraggeber: { feld: 'Auftraggeber', ziel: 'stammdaten' },
  geschaeftsbereich: { feld: 'Geschäftsbereich', ziel: 'stammdaten' },
  region: { feld: 'Region', ziel: 'stammdaten' },
  projektleitung: { feld: 'Projektleitung', ziel: 'funktionen' },
  sharepointZentral: { feld: 'Zentraler SharePoint-Ordner', ziel: 'stammdaten' },
};

/** Sprungziel einer Textstelle: das Kapitel, sonst Deckblatt bzw. die Karte der Planläufe (Hinweis unter den Diagrammen). */
function zielDerStelle(t: TextStelle): PruefZiel {
  if (t.abschnittId) return { art: 'abschnitt', id: t.abschnittId };
  return t.stelle === 'Hinweis unter jedem Ablaufdiagramm' ? { art: 'anlagen' } : { art: 'deckblatt' };
}

/** Platzhalter im Text (ohne Kapitelverweise). */
function platzhalterIn(text: string): string[] {
  return [...text.matchAll(PLATZHALTER_MUSTER)].map((m) => m[1]).filter((k) => !k.startsWith(KAPITEL_PRAEFIX));
}

/** Alles in doppelten geschweiften Klammern – weiter als `PLATZHALTER_MUSTER`, das etwa einen Bindestrich nicht kennt. */
const KLAMMERN_MUSTER = /\{\{[^{}\n]*\}\}/g;

/** Was im Text in doppelten geschweiften Klammern steht, je Schreibweise einmal und ohne Leerraum am Rand. */
const geklammert = (text: string) => [...new Set((text.match(KLAMMERN_MUSTER) ?? []).map((k) => `{{${k.slice(2, -2).trim()}}}`))];

/**
 * Beschriftung des Bausteins, der mit einem unbekannten Platzhalter wohl
 * gemeint ist („{{Projektname}}“, „{{projekt.name}}“ …) – auch mit dem Namen,
 * den der Projektname in den E-Mail-Vorlagen hat („{{projekt}}“).
 */
function gemeinterBaustein(platzhalter: string): string | undefined {
  const kern = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  const gesucht = kern(platzhalter) === 'projekt' ? 'projektname' : kern(platzhalter);
  return PFLICHTENHEFT_PLATZHALTER.find((p) => kern(p.schluessel) === gesucht || kern(p.label) === gesucht)?.label;
}

/**
 * Platzhalter, die gedruckt so stehen bleiben, wie sie getippt sind:
 * unbekannte in den Texten (`textStellen`) und alle an Stellen, an denen der
 * Druck nichts einsetzt – Titel der Kapitel und der Workflows der Anlage,
 * Unterschriften, Bezeichnungen der Gewerke und Zeilen in den
 * Ansprechpartnern (nur gedruckte: das Gewerk einer Zeile), Kategorien und
 * Hinweis der Plancodierung.
 */
function stehenGebliebenePlatzhalter(data: AppData, project: Project, ph: Pflichtenheft, werte: Record<string, string>): PruefPunkt[] {
  const nummern = kapitelNummern(ph.abschnitte);
  const anlage = anlagenNummer(ph.abschnitte);
  const workflows = ph.workflows.filter((w) => data.templates.some((t) => t.id === w.workflowId));
  const imText = textStellen(ph).flatMap((t) =>
    geklammert(t.text)
      .filter((k) => textEinsetzen(k, werte) === k)
      .map((k): PruefPunkt => {
        const baustein = gemeinterBaustein(k);
        return {
          schluessel: `platzhalter:${t.abschnittId ?? t.stelle}:${k}`,
          text: `${t.stelle}: Unbekannter Platzhalter „${k}“ – gedruckt steht er so im Text.${baustein ? ` Gemeint ist wohl der Baustein „${baustein}“.` : ''}`,
          ziel: zielDerStelle(t),
        };
      }),
  );
  const zeilen = ph.abschnitte
    .filter((a) => a.art === 'ansprechpartner')
    .flatMap((a) => ansprechpartnerZeilen(data, project, a, ph).zeilen.map((z) => ({ a, z, eigene: ph.zeilenNamen[z.schluessel]?.trim() ?? '' })));
  const gewerke = Object.entries(ph.gewerkNamen).filter(([, name]) => name.trim() && zeilen.some(({ z, eigene }) => !eigene && z.vorgabe.includes(name.trim())));
  const ohneEinsetzen: { stelle: string; text: string; ziel: PruefZiel }[] = [
    ...(['aufgestellt', 'freigegeben'] as const).map((art) => ({
      stelle: `Unterschrift „${UNTERSCHRIFT_LABEL[art]}“`,
      text: [ph[art].ort, ph[art].funktion, ph[art].name].join('\n'),
      ziel: { art: 'deckblatt' } as const,
    })),
    ...ph.abschnitte.map((a) => ({ stelle: `Titel von Kapitel ${nummern.get(a.id)}`, text: a.titel, ziel: { art: 'abschnitt', id: a.id } as const })),
    ...zeilen.map(({ a, z, eigene }) => ({
      stelle: `Kapitel ${nummern.get(a.id)}, Bezeichnung der Zeile „${z.vorgabe}“`,
      text: eigene,
      ziel: { art: 'abschnitt', id: a.id } as const,
    })),
    ...gewerke.map(([g, name]) => ({ stelle: `Bezeichnung des Gewerks ${g}`, text: name, ziel: { art: 'gewerk', name: g } as const })),
    ...workflows.map((w, i) => ({ stelle: `Titel der Anlage ${anlage}.1.${i + 1}`, text: w.titel, ziel: { art: 'anlagen' } as const })),
    ...ph.plancodierung.kategorien.map((k, i) => ({
      stelle: `Kategorie ${i + 1} der Plancodierung`,
      text: [k.name, k.beispiel, k.eintraege].join('\n'),
      ziel: { art: 'plancodierung', id: k.id } as const,
    })),
    { stelle: 'Hinweis der Plancodierung', text: ph.plancodierung.hinweis, ziel: { art: 'codierungshinweis' } },
  ];
  return [
    ...imText,
    ...ohneEinsetzen.flatMap((t) =>
      geklammert(t.text).map((k) => ({
        schluessel: `platzhalter:${t.stelle}:${k}`,
        text: `${t.stelle}: Der Platzhalter „${k}“ wird hier nicht eingesetzt – gedruckt steht er so.`,
        ziel: t.ziel,
      })),
    ),
  ];
}

/**
 * Die Prüfliste „Vor der Ausgabe prüfen“ (oben im Reiter und im Dialog der
 * Ausgabe) – die einzige Stelle, die sagt, was einer Ausgabe noch fehlt. Zuerst
 * steht, was den Druck verfälscht: Verweise auf entfallene Kapitel, gedruckt
 * „?“ (`entfalleneVerweise`), und Platzhalter, die gedruckt stehen bleiben
 * (`stehenGebliebenePlatzhalter`); dann Kapitel, die noch „Neues Kapitel“
 * heißen oder keinen Titel bzw. keinen Text haben (ein Kapitel, das nur seine
 * Unterkapitel gliedert, braucht keinen); danach leere Projekt- und
 * Stammdaten, die ein Text verwendet; Abschnitte, in denen niemand benannt ist (gedruckt „Noch
 * nicht benannt.“), sonst die Funktionen eines Abschnitts ohne Person, die ein
 * beigelegter Planlauf nennt (die übrigen sagt nur der Abschnitt selbst);
 * Ansprechpartner ohne Telefon und E-Mail; Workflows der
 * Anlage, die es nicht mehr gibt; ein fehlender Code des Projekts in der
 * Plancodierung (`projektCodeFehlt`) und besetzte Funktionen ohne Abschnitt
 * (`besetztOhneAbschnitt`). Jede Zeile nennt ihr Sprungziel; ausgeben lässt
 * sich trotzdem.
 */
export function pflichtenheftPruefen(data: AppData, project: Project, ph: Pflichtenheft): PruefPunkt[] {
  const punkte: PruefPunkt[] = [];
  const werte = platzhalterWerte(data, project, ph);
  const nummern = kapitelNummern(ph.abschnitte);
  const stelleVon = (a: PflichtenheftAbschnitt) => `Kapitel ${nummern.get(a.id)} „${a.titel.trim() || 'ohne Titel'}“`;

  // Zuerst, was den Druck verfälscht: Verweise auf entfallene Kapitel (gedruckt „?“)
  for (const t of entfalleneVerweise(ph)) {
    punkte.push({
      schluessel: `verweis:${t.abschnittId ?? t.stelle}`,
      text: `${t.stelle}: Verweis auf ein Kapitel, das es nicht mehr gibt – gedruckt steht „${KAPITEL_ENTFALLEN}“ statt der Nummer.`,
      ziel: zielDerStelle(t),
    });
  }

  // Platzhalter, die gedruckt so stehen bleiben
  punkte.push(...stehenGebliebenePlatzhalter(data, project, ph, werte));

  // Unfertige Kapitel: Titel noch der eines neuen Kapitels oder leer, kein Text und keine Unterkapitel
  ph.abschnitte.forEach((a, i) => {
    if (a.art !== 'text') return;
    const fehlt = [
      ['', NEUES_KAPITEL].includes(a.titel.trim()) ? 'Titel' : '',
      !a.text.trim() && !(a.ebene === 1 && ph.abschnitte[i + 1]?.ebene === 2) ? 'Text' : '',
    ].filter(Boolean);
    if (fehlt.length === 0) return;
    punkte.push({ schluessel: `unfertig:${a.id}`, text: `${stelleVon(a)}: noch ohne ${fehlt.join(' und ')}.`, ziel: { art: 'abschnitt', id: a.id } });
  });

  // Leere Werte, die ein Text verwendet – je Feld eine Zeile mit allen Stellen. Führen die Stammdaten das Feld beim
  // Geschäftsbereich nicht, geht es an die erste Stelle, die es nennt: Dort gehört der Baustein heraus.
  const gb = GESCHAEFTSBEREICHE.find((g) => g.id === geschaeftsbereichVon(project.stammdaten?.geschaeftsbereich ?? ''))!;
  const leer = new Map<string, { ziel: PruefZiel; stellen: string[] }>();
  for (const t of textStellen(ph)) {
    for (const k of new Set(platzhalterIn(t.text))) {
      const feld = PRUEF_FELD[k];
      if (!feld || werte[k]?.trim()) continue;
      const eintrag = leer.get(feld.feld) ?? { ziel: feld.station && !gb.station ? zielDerStelle(t) : { art: feld.ziel }, stellen: [] };
      if (!eintrag.stellen.includes(t.stelle)) eintrag.stellen.push(t.stelle);
      leer.set(feld.feld, eintrag);
    }
  }
  for (const [feld, e] of leer) {
    const wo = e.stellen.join(', ');
    punkte.push({
      schluessel: `leer:${feld}`,
      text:
        e.ziel.art === 'funktionen'
          ? `Projektleitung: Niemand füllt die Funktion „${ROLLE_PL}“ aus, verwendet wird sie in ${wo}.`
          : e.ziel.art === 'projektdaten' || e.ziel.art === 'stammdaten'
            ? `${e.ziel.art === 'projektdaten' ? 'Projektdaten' : 'Stammdaten'}: „${feld}“ ist leer, wird aber verwendet – ${wo}.`
            : `Stammdaten: „${feld}“ ist beim Geschäftsbereich „${gb.label}“ nicht vorgesehen, wird aber verwendet – ${wo}.`,
      ziel: e.ziel,
    });
  }

  // Abschnitte ohne Person – und in den übrigen die Funktionen ohne Person, die ein beigelegter Planlauf nennt
  const imPlanlauf = new Set(ph.workflows.flatMap((w) => data.templates.find((t) => t.id === w.workflowId)?.steps ?? []).map((x) => norm(x.roleName)));
  for (const a of ph.abschnitte) {
    const aufstellung = a.art === 'ansprechpartner' ? ansprechpartnerZeilen(data, project, a, ph) : null;
    const niemand = aufstellung ? aufstellung.zeilen.length === 0 : a.art === 'plm' && plmKontakte(data, project, a).length === 0;
    const offen = aufstellung?.offen.filter((f) => imPlanlauf.has(norm(f)) && norm(f) !== norm(EIGENE_ROLLE)) ?? [];
    if (!niemand && offen.length > 0) {
      punkte.push({
        schluessel: `offen:${a.id}`,
        text: `${stelleVon(a)}: ${offen.join(', ')} noch nicht benannt – die Anlage „Planläufe“ nennt ${offen.length === 1 ? 'die Funktion' : 'die Funktionen'}.`,
        ziel: { art: 'funktionen' },
      });
    }
    if (niemand) {
      punkte.push({
        schluessel: `niemand:${a.id}`,
        text:
          a.art === 'ansprechpartner'
            ? `${stelleVon(a)}: Noch niemand benannt – gedruckt steht „Noch nicht benannt.“.`
            : `${stelleVon(a)}: Noch niemand benannt.`,
        ziel: { art: 'abschnitt', id: a.id },
      });
    }
  }

  // Ansprechpartner ohne Telefon und E-Mail – je Person einmal, mit allen Kapiteln
  const ohne = new Map<ID, { c: Contact; stellen: string[] }>();
  for (const a of ph.abschnitte) {
    const personen =
      a.art === 'ansprechpartner'
        ? ansprechpartnerZeilen(data, project, a, ph).zeilen.flatMap((z) => z.kontakte)
        : a.art === 'plm'
          ? plmKontakte(data, project, a)
          : [];
    for (const c of personen) {
      if (c.telefon.trim() || c.mobil.trim() || c.email.trim()) continue;
      const eintrag = ohne.get(c.id) ?? { c, stellen: [] };
      if (!eintrag.stellen.includes(stelleVon(a))) eintrag.stellen.push(stelleVon(a));
      ohne.set(c.id, eintrag);
    }
  }
  for (const { c, stellen } of ohne.values()) {
    punkte.push({
      schluessel: `erreichbar:${c.id}`,
      text: `Ansprechpartner ${personName(c) || 'ohne Namen'}: Telefon und E-Mail fehlen – ${stellen.join(', ')}.`,
      // Die eigene Person führt der Reiter „Funktion“ nicht – ihre Kontaktdaten kommen aus „Angemeldet als“
      ziel: c.eigen ? { art: 'angemeldet' } : { art: 'funktionen' },
    });
  }

  // Workflows der Anlage, die es nicht mehr gibt
  const anlage = anlagenNummer(ph.abschnitte);
  for (const w of ph.workflows) {
    if (data.templates.some((t) => t.id === w.workflowId)) continue;
    punkte.push({
      schluessel: `workflow:${w.workflowId}`,
      text: `Anlage ${anlage}.1: Den Workflow „${w.titel.trim() || 'ohne Titel'}“ gibt es nicht mehr – er erscheint nicht im Pflichtenheft.`,
      ziel: { art: 'anlagen' },
    });
  }

  // Code des Projekts in der Plancodierung
  const code = projektCodeFehlt(ph.plancodierung);
  if (code) {
    punkte.push({
      schluessel: 'projektcode',
      text:
        code.grund === 'muster'
          ? `Plancodierung: Als Code des Projekts steht noch „${MUSTER_PROJEKTCODE}“ aus dem Muster-Pflichtenheft – bitte in der Kategorie „Projekt“ den Code dieses Projekts eintragen.`
          : 'Plancodierung: Der Code des Projekts fehlt (gedruckt steht „…“) – bitte in der Kategorie „Projekt“ als Beispiel und im Katalog eintragen.',
      ziel: { art: 'plancodierung', id: code.kategorie.id },
    });
  }

  // Besetzt, aber in keinem Abschnitt
  for (const l of besetztOhneAbschnitt(data, project, ph)) {
    punkte.push({
      schluessel: `luecke:${norm(l.name)}`,
      text: `Besetzt, aber in keinem Abschnitt: ${l.name} (${l.personen.map(personName).join(', ')})`,
      ziel: { art: 'luecke', name: l.name },
    });
  }

  return punkte;
}

export type UnterschriftArt = 'aufgestellt' | 'freigegeben' | 'geaendert';

export const UNTERSCHRIFT_LABEL: Record<UnterschriftArt, string> = {
  aufgestellt: 'Aufgestellt',
  freigegeben: 'Freigegeben',
  geaendert: 'Zuletzt geändert',
};

/**
 * Vorbelegung einer Unterschriftszeile: aufgestellt und zuletzt geändert vom
 * Planlaufmanagement (angemeldete Person), freigegeben von der Projektleitung;
 * „zuletzt geändert“ trägt das Datum des jüngsten Eintrags im Änderungsindex.
 */
export function unterschriftVorgabe(data: AppData, project: Project, ph: Pflichtenheft, art: UnterschriftArt): Unterschrift {
  const person = art === 'freigegeben' ? inhaber(data, project, ROLLE_PL)[0] : eigenerKontakt(data, project);
  const firma = person?.firma.trim() ?? '';
  const funktion =
    art === 'freigegeben'
      ? [person?.oe.trim() ?? '', firma].filter(Boolean).join(', ')
      : ['PLM', firma && norm(firma) !== norm(EIGENE_ROLLE) ? firma : ''].filter(Boolean).join(', ');
  const letzte = letzteAenderung(ph);
  const name = art === 'geaendert' && letzte?.von.trim() ? letzte.von.trim() : person ? personName(person) : '';
  return {
    ort: person ? ortAus(person.anschrift) : '',
    datum: art === 'aufgestellt' ? (ph.ausgaben[0]?.datum ?? null) : art === 'geaendert' ? (letzte?.datum ?? null) : null,
    funktion,
    name: name ? `i. A. ${name}` : '',
  };
}

/** „Ausgabe 2 vom 30.11.2026“ – die jüngste Ausgabe, wie sie Deckblatt und Seitenfuß nennen; leer vor der ersten. */
export function ausgabeText(ph: Pflichtenheft): string {
  const letzte = ph.ausgaben[ph.ausgaben.length - 1];
  return letzte ? `Ausgabe ${ph.ausgaben.length} vom ${formatDate(letzte.datum)}` : '';
}

/** Die jüngste Ausgabe nach der ersten – „Zuletzt geändert“, auch ohne Einträge im Änderungsindex; vor der zweiten Ausgabe keine. */
export function letzteAenderung(ph: Pflichtenheft): PflichtenheftAusgabe | null {
  return ph.ausgaben.length >= 2 ? ph.ausgaben[ph.ausgaben.length - 1] : null;
}

/**
 * Unterschriftszeile, wie sie gedruckt wird: Eingetragenes vor der
 * Vorbelegung. „Zuletzt geändert“ wird nicht eingetragen – es folgt allein
 * den Ausgaben.
 */
export function unterschriftWert(data: AppData, project: Project, ph: Pflichtenheft, art: UnterschriftArt): Unterschrift {
  const v = unterschriftVorgabe(data, project, ph, art);
  if (art === 'geaendert') return v;
  const e = ph[art];
  return {
    ort: e.ort.trim() || v.ort,
    datum: e.datum ?? v.datum,
    funktion: e.funktion.trim() || v.funktion,
    name: e.name.trim() || v.name,
  };
}

/* ------------------------------------------------------------------ */
/* Ausgaben: Stand und Änderungen                                      */
/* ------------------------------------------------------------------ */

/** Kurze Prüfsumme eines Texts (FNV-1a samt Länge). */
export function pruefsumme(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return `${(h >>> 0).toString(36)}-${text.length.toString(36)}`;
}

/**
 * Prüfsumme der Anlage eines Workflows im Stand (siehe pflichtenheftStand) –
 * auch beim Umlenken auf die eigene Fassung eines ersetzten Standard-Workflows
 * (stammdatenAktualisieren in store/storage.ts), damit die Anlage dort nicht
 * als geändert gilt. Die Tabelle der Schritte steht mit in der Anlage – was
 * sie zeigt (Nachweis, E-Mail-Regeln mit den Namen der Vorlagen, Hinweis …),
 * zählt mit.
 */
export function workflowStandWert(
  titel: string,
  t: Pick<ProcessTemplate, 'steps'>,
  vorlagen: WorkflowDruckOptionen['vorlagen'],
): string {
  const ablauf = t.steps.map((x) => ({
    n: x.name,
    t: x.typ,
    r: x.roleName,
    f: x.fristTage,
    z: x.naechster,
    a: x.antworten.map((y) => [y.text, y.ziel]),
    p: x.parallel,
  }));
  const tabelle = schrittTabelle(t, { vorlagen }, null);
  return pruefsumme(`${titel}\n${JSON.stringify(ablauf)}\n${tabelle}`);
}

/** Was eine Person im Pflichtenheft zeigt (Ansprechpartner). */
function kontaktInhalt(c: Contact): string {
  return [personName(c), c.firma, c.oe, c.anschrift, c.telefon, c.mobil, c.email].map((x) => x.trim()).join('|');
}

/**
 * Für die Prüfsumme stehen statt der Nummern der Anlagen feste Zeichen: Ein
 * Kapitel, das hinzukommt, entfällt oder umgestellt wird, lässt die Anlagen
 * nachrücken – die Kapitel, die eine Anlage nennen, gelten deshalb nicht als
 * geändert.
 */
const ANLAGEN_OHNE_NUMMER: Record<string, string> = {
  anlagePlanlaeufe: '[Anlage].1',
  anlagePlancodierung: '[Anlage].2',
  anlageAenderungsindex: '[Anlage].3',
};

/**
 * Wie frühere Fassungen den Stand rechneten – nur für `offeneAenderungen`, um
 * Stände der letzten Ausgabe aus diesen Fassungen zu lesen: Kapitelverweise
 * mit der Nummer, die das Kapitel damals hatte (`kapitel`: Schlüssel → Nummer,
 * aus den Stellen des gespeicherten Stands; ein Kapitel, das es damals nicht
 * gab, „?“), Verweise auf Anlagen mit der Nummer des Anlagenverzeichnisses
 * (`anlage`) oder schon ohne Nummer (null).
 */
interface FruehereRechnung {
  kapitel: Record<string, string>;
  anlage: string | null;
}

/**
 * Inhalt des Pflichtenhefts je Stelle, so wie er gedruckt wird – zum
 * Erkennen von Änderungen zwischen zwei Ausgaben. Schlüssel: `deckblatt`,
 * `ab:<Schlüssel des Abschnitts>` (Titel und Text), `ap:<Schlüssel des
 * Abschnitts>|<Zeile>` (je Zeile der Ansprechpartner bzw. je Person des
 * Planlaufmanagements) – über den festen Schlüssel, damit ein aus der Vorlage
 * wieder eingefügter Abschnitt als derselbe gilt –, `wf:<Workflow>`,
 * `wfhinweis`, `pc:<Kategorie>` (mit ihrem Rang in der Plancodierung) und
 * `pchinweis`. Die Unterschriften zählen nicht dazu, ebenso wenig Nummern –
 * die der Kapitel nicht, und im Text weder die der Anlagen
 * (`ANLAGEN_OHNE_NUMMER`) noch die der Kapitelverweise (statt der Nummer der
 * Schlüssel des Kapitels): Ein eingefügtes, verschobenes oder entferntes
 * Kapitel lässt die Kapitel, die auf andere verweisen, unverändert. Die
 * Reihenfolge vergleicht `aenderungenErmitteln` über die Stellen bzw. den
 * Rang. Mit `frueher` rechnet sie wie die Fassungen davor
 * (`FruehereRechnung`).
 */
export function pflichtenheftStand(
  data: AppData,
  project: Project,
  ph: Pflichtenheft,
  frueher?: FruehereRechnung,
): Record<string, PflichtenheftStandEintrag> {
  const verweise = [...new Set(textStellen(ph).flatMap((t) => kapitelVerweise(t.text)))];
  const werte = {
    ...platzhalterWerte(data, project, ph),
    ...(frueher?.anlage
      ? {
          anlagePlanlaeufe: `${frueher.anlage}.1`,
          anlagePlancodierung: `${frueher.anlage}.2`,
          anlageAenderungsindex: `${frueher.anlage}.3`,
        }
      : ANLAGEN_OHNE_NUMMER),
    ...Object.fromEntries(
      verweise.map((k) => [`${KAPITEL_PRAEFIX}${k}`, frueher ? (frueher.kapitel[k] ?? KAPITEL_ENTFALLEN) : `[Kapitel ${k}]`]),
    ),
  };
  const nummern = kapitelNummern(ph.abschnitte);
  const anlage = anlagenNummer(ph.abschnitte);
  const stand: Record<string, PflichtenheftStandEintrag> = {};
  const setzen = (schluessel: string, stelle: string, titel: string, inhalt: string, rang?: number) => {
    stand[schluessel] = { stelle, titel, wert: pruefsumme(inhalt), ...(rang === undefined ? {} : { rang }) };
  };
  setzen(
    'deckblatt',
    'Deckblatt',
    'Deckblatt',
    [textEinsetzen(ph.titel, werte), textEinsetzen(ph.deckblatt, werte), ph.titelbild ? pruefsumme(ph.titelbild) : ''].join('\n'),
  );
  for (const a of ph.abschnitte) {
    const stelle = `Kap. ${nummern.get(a.id)}`;
    setzen(`ab:${a.schluessel}`, stelle, a.titel, `${a.titel}\n${textEinsetzen(a.text, werte)}`);
    if (a.art === 'ansprechpartner') {
      // Die Zeile heißt im Pflichtenheft `<Kennung>|<Funktion>` (ph.zeilenNamen) – im Stand zählt der Schlüssel
      for (const z of ansprechpartnerZeilen(data, project, a, ph).zeilen) {
        setzen(
          `ap:${a.schluessel}|${z.schluessel.slice(a.id.length + 1)}`,
          stelle,
          z.label,
          `${z.label}\n${z.kontakte.map(kontaktInhalt).join('\n')}`,
        );
      }
    } else if (a.art === 'plm') {
      for (const c of plmKontakte(data, project, a)) setzen(`ap:${a.schluessel}|${c.id}`, stelle, personName(c), kontaktInhalt(c));
    }
  }
  ph.workflows.forEach((w, i) => {
    const t = data.templates.find((x) => x.id === w.workflowId);
    if (!t) return;
    stand[`wf:${w.workflowId}`] = { stelle: `Anl. ${anlage}.1.${i + 1}`, titel: w.titel, wert: workflowStandWert(w.titel, t, data.emailVorlagen) };
  });
  setzen('wfhinweis', `Anl. ${anlage}.1`, 'Hinweis zu den Ablaufdiagrammen', textEinsetzen(ph.workflowHinweis, werte));
  ph.plancodierung.kategorien.forEach((k, i) => {
    setzen(`pc:${k.id}`, `Anl. ${anlage}.2`, k.name, `${k.name}\n${k.beispiel}\n${k.eintraege}`, i);
  });
  setzen('pchinweis', `Anl. ${anlage}.2`, 'Hinweis zur Plancodierung', ph.plancodierung.hinweis);
  return stand;
}

/** Ein vorgeschlagener Eintrag für den Änderungsindex. */
export interface Aenderung {
  stelle: string;
  text: string;
  /**
   * Der Eintrag nennt nur, dass ein Text geändert ist – was, weiß allein der
   * Bearbeiter (der Stand hält nur Prüfsummen). Der Dialog bittet dort, es zu nennen.
   */
  textGeaendert?: true;
}

/** Bezeichnungen einer Zeile der Ansprechpartner – „LST / OLA“ nennt zwei Gewerke mit denselben Personen. */
const teileDerZeile = (zeile: string) => zeile.split(' / ').map((x) => x.trim());

/** Wo ein Ansprechpartner steht: Abschnitt und Zeile – heißen beide gleich („Projektleitung“), nur einmal. */
const ansprechpartnerOrt = (abschnitt: string, zeile = '') =>
  [abschnitt.trim(), norm(zeile) === norm(abschnitt) ? '' : zeile.trim()].filter(Boolean).join(', ') || 'Ansprechpartner';

/**
 * Einträge für den Änderungsindex zu den Ansprechpartnern eines Abschnitts –
 * mit Abschnitt, Zeile und den heutigen Personen: „Bauvorlageberechtigte
 * (BVB), KIB: Vorname Nachname (Firma) eingetragen“, „…: jetzt Vorname
 * Nachname (Firma), bisher Vorname Nachname“, „…: Angaben aktualisiert –
 * Vorname Nachname (Firma)“, „…: entfallen“. Wer vorher dort stand, hält der
 * Stand nicht fest (nur Bezeichnung und Prüfsumme); erkannt wird die Person an
 * der Prüfsumme, solange sie unverändert im Projekt steht (`bisherVon`). Ist
 * es nicht sicher – sie ist gelöscht oder geändert, es könnte dieselbe Person
 * sein (`vorhandenePerson`), oder ihre Zeile lässt sich der Funktion nicht
 * eindeutig zuordnen (`frueherVon`) –, bleibt es bei „Angaben aktualisiert“;
 * das sagt nicht, ob nur Kontaktdaten anders sind. Im Abschnitt
 * Planlaufmanagement ist die Bezeichnung der Name der Person; dort nennt ihn
 * auch „… entfallen“.
 *
 * Verglichen wird je Bezeichnung, nicht je Zeile: Dieselben Personen stehen in
 * einer Zeile („LST / OLA“); übernimmt eine davon ein weiteres Gewerk oder gibt
 * sie eines ab, teilen sich die Zeilen neu auf, und der Stand führt sie unter
 * einer anderen Funktion. Genannt wird dann nur das Gewerk, an dem sich etwas
 * ändert – ob die Personen der früheren Zeile noch dieselben sind, sagt ihre
 * Prüfsumme (`gleich`).
 */
function ansprechpartnerAenderungen(
  data: AppData,
  project: Project,
  ph: Pflichtenheft,
  a: PflichtenheftAbschnitt,
  alt: Record<string, PflichtenheftStandEintrag>,
  neu: Record<string, PflichtenheftStandEintrag>,
): Aenderung[] {
  const praefix = `ap:${a.schluessel}|`;
  const vorher = Object.entries(alt)
    .filter(([k]) => k.startsWith(praefix))
    .map(([k, e]) => ({ funktion: k.slice(praefix.length), titel: e.titel, wert: e.wert, teile: teileDerZeile(e.titel) }));
  const jetzt = Object.entries(neu).filter(([k]) => k.startsWith(praefix));
  if (vorher.length === jetzt.length && jetzt.every(([k, e]) => alt[k]?.wert === e.wert)) return [];

  const stelle = neu[`ab:${a.schluessel}`].stelle;
  const eintraege: Aenderung[] = [];
  const melden = (zeile: string[], personen: string, wie: 'eingetragen' | 'aktualisiert' | 'entfallen', bisher = '') => {
    if (zeile.length === 0) return;
    const wo = ansprechpartnerOrt(a.titel, zeile.join(' / '));
    eintraege.push({
      stelle,
      text:
        wie === 'entfallen'
          ? `${wo}: entfallen`
          : wie === 'eingetragen'
            ? `${wo}: ${personen || 'Person ohne Namen'} eingetragen`
            : personen && bisher
              ? `${wo}: jetzt ${personen}, bisher ${bisher}`
              : `${wo}: Angaben aktualisiert${personen ? ` – ${personen}` : ''}`,
    });
  };
  const namen = (kontakte: Contact[]) => kontakte.map((c) => personMitFirma(personName(c), c)).filter(Boolean).join(', ');

  if (a.art === 'plm') {
    // Je Person ein Eintrag; die Firma „Planlaufmanagement“ steht auch im Kapitel nicht (`plmBlock`)
    const personen = plmKontakte(data, project, a);
    for (const c of personen) {
      const frueher = vorher.find((v) => v.funktion === c.id);
      if (frueher?.wert === pruefsumme(kontaktInhalt(c))) continue;
      const name = namen([norm(c.firma) === norm(EIGENE_ROLLE) ? { ...c, firma: '' } : c]);
      melden([''], name, frueher ? 'aktualisiert' : 'eingetragen');
    }
    for (const v of vorher) {
      if (!personen.some((c) => c.id === v.funktion)) eintraege.push({ stelle, text: `${ansprechpartnerOrt(a.titel)}: ${v.titel.trim() || 'Person ohne Namen'} entfallen` });
    }
  } else {
    const aufstellung = ansprechpartnerZeilen(data, project, a, ph);
    const unbesetzt = aufstellung.unbesetzt.flatMap(teileDerZeile);
    const zeilen = aufstellung.zeilen.map((z) => ({
      ...z,
      teile: teileDerZeile(z.label),
      personen: namen(z.kontakte),
      gleich: (v: (typeof vorher)[number]) => v.wert === pruefsumme(`${v.titel}\n${z.kontakte.map(kontaktInhalt).join('\n')}`),
      // Die Zeile, die im Stand unter derselben Funktion steht
      frueher: vorher.find((v) => v.funktion === z.funktionen[0]),
    }));
    const gedruckt = new Set(zeilen.flatMap((z) => z.teile));
    const bekannt = new Set(vorher.flatMap((v) => v.teile));
    // Eine Bezeichnung, die fehlt, ohne unbesetzt zu sein, während ihre Zeile eine neue trägt: umbenannt
    const umbenannt = (v: (typeof vorher)[number] | undefined, z: (typeof zeilen)[number] | undefined) =>
      v && z?.teile.some((t) => !bekannt.has(t)) ? v.teile.filter((t) => !gedruckt.has(t) && !unbesetzt.includes(t)) : [];

    /**
     * Zeile des Stands, in der die `i`-te Funktion der Zeile stand: die unter ihrem Schlüssel, sonst die, in der ihre
     * Bezeichnung weiter hinten steht („LST / OLA“) – nur, wenn diese heute keine andere Funktion nennt und auch damals
     * keine andere meinte (ein bloßes Gewerk gehört zur Bezeichnung, mit der die Zeile beginnt).
     */
    const frueherVon = (z: (typeof zeilen)[number], i: number) => {
      const t = z.teilVorgaben[i];
      const bezeichnung = (funktion: string) => funktion.slice(0, funktion.lastIndexOf('|'));
      const eigene = bezeichnung(z.funktionen[i]);
      const direkt = vorher.find((v) => v.funktion === z.funktionen[i]);
      if (direkt || unbesetzt.includes(t) || zeilen.some((x) => x !== z && x.teile.includes(t))) return direkt;
      return vorher.find((v) => v.teile.indexOf(t) > 0 && (norm(t).startsWith(eigene) || bezeichnung(v.funktion) === eigene));
    };
    /** Wen die Personen der Zeile bei diesen Funktionen abgelöst haben – '', wenn es nicht bei allen sicher dieselbe andere Person ist. */
    const bisherVon = (z: (typeof zeilen)[number], stellen: number[]) => {
      const bisherige = stellen.map((i) => {
        const v = frueherVon(z, i);
        const c = v && data.contacts.find((x) => x.projectId === project.id && v.wert === pruefsumme(`${v.titel}\n${kontaktInhalt(x)}`));
        const dieselbe = c && (vorhandenePerson(z.kontakte, c) || z.kontakte.some((x) => norm(personName(x)) === norm(personName(c))));
        return c && !dieselbe ? personName(c) : '';
      });
      return new Set(bisherige).size === 1 ? bisherige[0] : '';
    };
    /** „jetzt …, bisher …“ bzw. „Angaben aktualisiert“ – je bisheriger Person ein Eintrag. */
    const aktualisiert = (teile: string[], z: (typeof zeilen)[number]) => {
      const alle = z.funktionen.map((_, i) => i);
      const bisher = teile.map((t) => {
        const stellen = alle.filter((i) => z.teilVorgaben[i] === t);
        // Eine eigene Bezeichnung steht für alle Funktionen der Zeile
        return bisherVon(z, stellen.length > 0 ? stellen : alle);
      });
      for (const person of new Set(bisher)) melden(teile.filter((_, i) => bisher[i] === person), z.personen, 'aktualisiert', person);
    };

    for (const z of zeilen) {
      const geaendert = z.teile.filter((t) => !vorher.some((v) => v.teile.includes(t) && z.gleich(v)));
      const eingetragen = umbenannt(z.frueher, z).length > 0 ? [] : geaendert.filter((t) => !bekannt.has(t));
      melden(eingetragen, z.personen, 'eingetragen');
      aktualisiert(geaendert.filter((t) => !eingetragen.includes(t)), z);
    }
    for (const v of vorher) {
      const dieselbe = zeilen.find((z) => z.frueher === v);
      const weiter = umbenannt(v, dieselbe);
      const entfallen: string[] = [];
      v.teile.forEach((t, i) => {
        if (gedruckt.has(t) || weiter.includes(t)) return;
        // Besetzt, nur unter anderer Bezeichnung gedruckt? Eine eigene Bezeichnung der Zeile, ein umbenanntes Gewerk
        // oder eine andere erste Funktion des Abschnitts (deren Zeilen nennen nur das Gewerk)
        const heute = unbesetzt.includes(t)
          ? undefined
          : zeilen.find((z) => {
              const vorgaben = teileDerZeile(z.vorgabe);
              return vorgaben.includes(t) || (z.funktionen.includes(v.funktion) && (i === 0 || !vorgaben.includes(v.teile[0])));
            });
        if (!heute) entfallen.push(t);
        else if (heute !== dieselbe && !heute.gleich(v)) aktualisiert([t], heute);
      });
      melden(entfallen, '', 'entfallen');
    }
  }
  // Etwas ist anders, ohne dass eine Bezeichnung es zeigt (zwei gleich benannte Zeilen) – verschwiegen wird es nicht
  return eintraege.length > 0 ? eintraege : [{ stelle, text: `${ansprechpartnerOrt(a.titel)}: Angaben aktualisiert` }];
}

/**
 * Was sich seit der letzten Ausgabe geändert hat – die Einträge, die die
 * nächste Ausgabe vorschlägt; leer ohne früheren Stand. Stände aus früheren
 * Fassungen rechneten Nummern in die Prüfsumme ein: die der Kapitelverweise
 * (bis Fassung 20) und davor auch die der Anlagen. Beide hält der
 * gespeicherte Stand in seinen Stellen fest – „Kap. <Nummer>“ je Kapitel,
 * „Anl. <Nummer>.1“ beim Hinweis zu den Ablaufdiagrammen. Gleicht der
 * gespeicherte Wert einem so gerechneten (`FruehereRechnung`), ist die Stelle
 * unverändert (die nächste Ausgabe speichert den Stand neu).
 */
export function offeneAenderungen(data: AppData, project: Project, ph: Pflichtenheft): Aenderung[] {
  const alt = ph.stand;
  if (!alt) return [];
  const neu = pflichtenheftStand(data, project, ph);
  const kapitel: Record<string, string> = {};
  for (const [k, e] of Object.entries(alt)) {
    const nummer = /^Kap\. (.+)$/.exec(e.stelle)?.[1];
    if (k.startsWith('ab:') && nummer) kapitel[k.slice(3)] = nummer;
  }
  const bisherigeAnlage = /^Anl\. (\d+)\.1$/.exec(alt.wfhinweis?.stelle ?? '')?.[1];
  const rechnungen: FruehereRechnung[] = [{ kapitel, anlage: null }, ...(bisherigeAnlage ? [{ kapitel, anlage: bisherigeAnlage }] : [])];
  const bisher: Record<string, PflichtenheftStandEintrag>[] = [];
  for (const [k, e] of Object.entries(neu)) {
    const a = alt[k];
    if (!a || a.wert === e.wert) continue;
    for (let i = 0; i < rechnungen.length; i++) {
      bisher[i] ??= pflichtenheftStand(data, project, ph, rechnungen[i]);
      if (bisher[i][k]?.wert !== a.wert) continue;
      neu[k] = { ...e, wert: a.wert };
      break;
    }
  }
  const ansprechpartner = ph.abschnitte
    .filter((a) => a.art === 'ansprechpartner' || a.art === 'plm')
    .map((a) => [a.schluessel, ansprechpartnerAenderungen(data, project, ph, a, alt, neu)] as const);
  return aenderungenErmitteln(alt, neu, Object.fromEntries(ansprechpartner));
}

/**
 * Platz eines Eintrags in seiner Folge – zum Vergleich der Reihenfolge: der
 * Rang (Kategorien der Plancodierung), sonst die Nummern der Stelle
 * („Kap. 5.1“, „Anl. 7.1.2“). Ohne Rang und ohne eigene Nummer (Kategorien
 * eines Stands vor dem Rang) keiner.
 */
function platzVon(k: string, e: PflichtenheftStandEintrag): number[] | null {
  if (e.rang !== undefined) return [e.rang];
  if (!k.startsWith('ab:') && !k.startsWith('wf:')) return null;
  return (e.stelle.match(/\d+/g) ?? []).map(Number);
}

function platzVergleich(a: number[], b: number[]): number {
  for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) return a[i] - b[i];
  return a.length - b.length;
}

/**
 * Kapitel, Workflows der Anlage bzw. Kategorien der Plancodierung (Vorsilbe
 * `praefix`), die gegenüber dem früheren Stand an eine andere Stelle gerückt
 * sind: Von den Einträgen beider Stände bleibt die längste Folge, die schon
 * vorher so geordnet war – die übrigen sind verschoben. Eingefügte und
 * entfallene Einträge verschieben die anderen also nicht.
 */
function verschobene(
  alt: Record<string, PflichtenheftStandEintrag>,
  neu: Record<string, PflichtenheftStandEintrag>,
  praefix: string,
): string[] {
  const gemeinsam = Object.keys(neu)
    .filter((k) => k.startsWith(praefix) && k in alt)
    .map((k) => ({ k, vorher: platzVon(k, alt[k]), jetzt: platzVon(k, neu[k]) }))
    .filter((x): x is { k: string; vorher: number[]; jetzt: number[] } => x.vorher !== null && x.jetzt !== null)
    .sort((x, y) => platzVergleich(x.jetzt, y.jetzt));
  // Längste Teilfolge, die vorher schon so geordnet war (die Listen sind kurz)
  const laenge = gemeinsam.map(() => 1);
  const vor = gemeinsam.map(() => -1);
  gemeinsam.forEach((x, i) => {
    for (let j = 0; j < i; j++) {
      if (platzVergleich(gemeinsam[j].vorher, x.vorher) < 0 && laenge[j] + 1 > laenge[i]) {
        laenge[i] = laenge[j] + 1;
        vor[i] = j;
      }
    }
  });
  const bleibt = new Set<number>();
  for (let i = laenge.indexOf(Math.max(...laenge)); i >= 0; i = vor[i]) bleibt.add(i);
  return gemeinsam.filter((_, i) => !bleibt.has(i)).map((x) => x.k);
}

/**
 * Änderungen zwischen dem Stand der letzten Ausgabe und dem aktuellen, als
 * Einträge für den Änderungsindex – in der Reihenfolge des Dokuments, danach
 * Entfallenes. Was sich an den Ansprechpartnern eines Abschnitts geändert hat
 * (`ansprechpartner`, je Schlüssel des Abschnitts), folgt auf ihn. Mit einem
 * Abschnitt entfallen seine Ansprechpartner, mit einem Kapitel auch seine
 * Unterkapitel – genannt wird dann nur der Abschnitt bzw. das Kapitel; besteht
 * eines der Unterkapitel an anderer Stelle weiter, stehen die entfallenen
 * einzeln da. Ein Kapitel, ein Workflow der Anlage oder eine Kategorie der
 * Plancodierung an anderer Stelle gilt als Änderung („… verschoben“, `verschobene`).
 */
export function aenderungenErmitteln(
  alt: Record<string, PflichtenheftStandEintrag>,
  neu: Record<string, PflichtenheftStandEintrag>,
  ansprechpartner: Record<string, Aenderung[]>,
): Aenderung[] {
  const art = (k: string) => k.split(':')[0];
  const text = (
    k: string,
    e: PflichtenheftStandEintrag,
    wie: 'ergaenzt' | 'geaendert' | 'verschoben' | 'entfallen',
    vorher?: PflichtenheftStandEintrag,
  ) => {
    const titel = e.titel.trim() || 'ohne Titel';
    switch (art(k)) {
      case 'deckblatt':
        return 'Deckblatt geändert';
      case 'ab':
        if (wie === 'ergaenzt') return `Kapitel „${titel}“ ergänzt`;
        if (wie === 'entfallen') return `Kapitel „${titel}“ entfallen`;
        if (wie === 'verschoben') return `Kapitel „${titel}“ verschoben`;
        return vorher && vorher.titel !== e.titel ? `„${vorher.titel}“ umbenannt in „${titel}“` : `${titel}: Text geändert`;
      case 'wf':
        return wie === 'ergaenzt'
          ? `Planlauf „${titel}“ aufgenommen`
          : wie === 'entfallen'
            ? `Planlauf „${titel}“ entfallen`
            : wie === 'verschoben'
              ? `Planlauf „${titel}“ verschoben`
              : `Planlauf „${titel}“ geändert`;
      case 'pc':
        return wie === 'ergaenzt'
          ? `Plancodierung: ${titel} ergänzt`
          : wie === 'entfallen'
            ? `Plancodierung: ${titel} entfallen`
            : wie === 'verschoben'
              ? `Plancodierung: ${titel} verschoben`
              : `Plancodierung: ${titel} geändert`;
      default:
        return `${titel} geändert`;
    }
  };
  const verschoben = new Set(['ab:', 'wf:', 'pc:'].flatMap((praefix) => verschobene(alt, neu, praefix)));
  const ergebnis: Aenderung[] = [];
  for (const [k, e] of Object.entries(neu)) {
    if (art(k) === 'ap') continue;
    const a = alt[k];
    if (!a) ergebnis.push({ stelle: e.stelle, text: text(k, e, 'ergaenzt') });
    else {
      if (verschoben.has(k)) ergebnis.push({ stelle: e.stelle, text: text(k, e, 'verschoben') });
      if (a.wert !== e.wert) {
        const nurText = ['deckblatt', 'wfhinweis', 'pchinweis'].includes(k) || (art(k) === 'ab' && a.titel === e.titel);
        ergebnis.push({ stelle: e.stelle, text: text(k, e, 'geaendert', a), ...(nurText ? { textGeaendert: true } : {}) });
      }
    }
    if (art(k) === 'ab') ergebnis.push(...(ansprechpartner[k.slice(3)] ?? []));
  }
  const entfallen = Object.entries(alt).filter(([k]) => !(k in neu) && art(k) !== 'ap');
  // „Kap. 5.2“ gehört zu „Kap. 5“. Steht ein Unterkapitel jetzt anderswo, werden die entfallenen einzeln genannt
  const kapitelVon = (stelle: string) => stelle.replace(/\.\d+$/, '');
  const bleibt = new Set(Object.entries(alt).filter(([k]) => art(k) === 'ab' && k in neu).map(([, a]) => kapitelVon(a.stelle)));
  const ganzEntfallen = new Set(entfallen.filter(([k, a]) => art(k) === 'ab' && !bleibt.has(a.stelle)).map(([, a]) => a.stelle));
  for (const [k, a] of entfallen) {
    if (art(k) === 'ab' && a.stelle !== kapitelVon(a.stelle) && ganzEntfallen.has(kapitelVon(a.stelle))) continue;
    ergebnis.push({ stelle: a.stelle, text: text(k, a, 'entfallen') });
  }
  return ergebnis;
}

/* ------------------------------------------------------------------ */
/* Druckfassung                                                        */
/* ------------------------------------------------------------------ */

/** Text mit Absätzen (Leerzeile), Zeilenumbrüchen und **fett** als HTML. */
export function textHtml(text: string): string {
  return text
    .trim()
    .split(/\n\s*\n/)
    .filter((absatz) => absatz.trim())
    .map((absatz) => `<p>${html(absatz.trim()).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\n/g, '<br>')}</p>`)
    .join('');
}

function kontaktZelle(c: Contact): string {
  const kopf = [personName(c), c.firma.trim(), c.oe.trim()].filter(Boolean).join(', ');
  const anschrift = c.anschrift.split('\n').map((z) => z.trim()).filter(Boolean).join(', ');
  const telefon = [c.telefon.trim(), c.mobil.trim()].filter(Boolean).join(', ');
  const erreichbar = [telefon, c.email.trim()].filter(Boolean).join(' / ');
  return [kopf, anschrift, erreichbar].filter(Boolean).map((z) => `<div>${html(z)}</div>`).join('');
}

function plmBlock(c: Contact): string {
  const zeilen = [
    c.firma.trim() && norm(c.firma) !== norm(EIGENE_ROLLE) ? c.firma.trim() : '',
    personName(c),
    ...c.anschrift.split('\n').map((z) => z.trim()),
    c.telefon.trim() ? `Tel.: ${c.telefon.trim()}` : '',
    c.mobil.trim() ? `Mobil: ${c.mobil.trim()}` : '',
    c.email.trim(),
  ].filter(Boolean);
  return `<div class="ph-plm">${zeilen.map((z) => `<div>${html(z)}</div>`).join('')}</div>`;
}

function unterschriftHtml(u: Unterschrift, art: UnterschriftArt): string {
  const ortDatum = [u.ort, u.datum ? formatDate(u.datum) : ''].filter(Boolean).join(', ');
  return `<div class="ph-unterschrift">
  <div class="ph-u-werte"><span>${html(ortDatum)}</span><span>${html(u.funktion)}</span><span>${html(u.name)}</span></div>
  <div class="ph-u-linie"><strong>${UNTERSCHRIFT_LABEL[art]}:</strong> Ort, Datum, Funktion (OE), Unterschrift</div>
</div>`;
}

/** Kopf der Anlagenseiten; `sprungziel` nur auf der ersten Seite einer Anlage. */
function anlagenKopf(nummer: string, titel: string, zeilen: [string, string], sprungziel = true): string {
  return `<div class="ph-anlagenkopf"${sprungziel ? ` id="anl-${nummer}"` : ''}>
  <div class="ph-anlage-nr">Anlage ${html(nummer)} zum Pflichtenheft Planlauf</div>
  <div class="ph-anlage-projekt"><strong>${html(zeilen[0])}</strong>${zeilen[1] ? `<br>${html(zeilen[1])}` : ''}</div>
  <h2 class="ph-anlage-titel">${html(titel)}</h2>
</div>`;
}

/** Logo oben rechts auf jeder Seite (dasselbe wie im Kopf der Protokolle der Projektsteuerung), Datei unter `public/`. */
export const PFLICHTENHEFT_LOGO = DRUCK_LOGO;

/**
 * Vorgeschlagener Dateiname der PDF: „Pflichtenheft_<Projektname>_Ausgabe_2“
 * mit der Nummer der gedruckten Ausgabe (die jüngste von `ph`), beim Vorabzug
 * „…_Vorabzug“ ohne Nummer; Leerraum als „_“.
 */
export function pflichtenheftDateiname(project: Project, ph: Pflichtenheft, vorabzug = false): string {
  const name = project.name
    .replace(/[\\/:*?"<>|]+/g, '-')
    .trim()
    .replace(/\s+/g, '_');
  return `Pflichtenheft${name ? `_${name}` : ''}${vorabzug ? '_Vorabzug' : ph.ausgaben.length > 0 ? `_Ausgabe_${ph.ausgaben.length}` : ''}`;
}

/*
 * Seiten: Hochformat mit 20 mm Rand oben, die Anlagen im Querformat (`quer`,
 * `pc-quer` der Plancodierung) mit 17 mm – dort steht das Logo
 * (`seitenrandHtml`). Die Ablaufdiagramme stehen immer auf A3 quer
 * (`a3-quer`, Maße aus `SEITE` in domain/workflowDruck.ts – in `@page` als
 * Maße, nicht als Name), die Tabellen der Schritte auf A4 quer; das übrige
 * Pflichtenheft bleibt A4. Die Höhe der Ablaufdiagramme rechnet damit.
 */
export const PFLICHTENHEFT_STIL = `
  @page { size: A4 portrait; margin: 20mm 18mm 18mm 22mm;
    @bottom-right { content: "Seite " counter(page) " von " counter(pages);
      font-family: ${DRUCK_SCHRIFT}; font-size: 8pt; color: #6e6e73; } }
  @page quer { size: A4 landscape; margin: 17mm 12mm 14mm; }
  @page a3-quer { size: ${SEITE.A3.breite}mm ${SEITE.A3.hoehe}mm; margin: 17mm 12mm 14mm; }
  @page deckblatt { @bottom-right { content: none; } }
  body { font-size: 10.5pt; line-height: 1.45; }
  /* Eine lange Adresse (SharePoint-Ordner) bricht um, statt am Seitenrand abgeschnitten zu werden */
  p { margin: 0 0 3mm; overflow-wrap: break-word; }
  th { text-transform: none; letter-spacing: 0; font-size: 9pt; color: #1d1d1f; font-weight: 700; }
  .ph-deckblatt { page: deckblatt; }
  .ph-umbruch { break-before: page; }
  .ph-quer { page: quer; }
  .ph-a3 { page: a3-quer; }
  .ph-pc { page: pc-quer; }
  .ph-titel { font-size: 20pt; font-weight: 700; margin: 0 0 4mm; }
  .ph-projekt { font-size: 13pt; margin: 0 0 6mm; }
  .ph-bild { width: 100%; max-height: 95mm; object-fit: cover; display: block; margin: 0 0 6mm; }
  .ph-deckblatt-text { font-size: 13pt; margin: 0 0 14mm; }
  .ph-vorabzug { display: inline-block; border: 1.5px solid #c9261c; color: #c9261c; font-weight: 700;
    padding: 1.5mm 3mm; margin: 0 0 6mm; font-size: 10pt; letter-spacing: 0.02em; }
  .ph-deckblatt-text p { margin: 0 0 3mm; }
  .ph-unterschrift { margin: 0 0 11mm; }
  .ph-u-werte { display: grid; grid-template-columns: 1.1fr 1.3fr 1fr; gap: 4mm; min-height: 5mm; }
  .ph-u-linie { border-top: 1px dashed #1d1d1f; padding-top: 1mm; font-size: 9pt; }
  .ph-inhalt h2 { margin-top: 0; }
  .ph-toc { width: 100%; border-collapse: collapse; }
  .ph-toc td { border: 0; padding: 1mm 0; }
  .ph-toc td.nr { width: 14mm; }
  .ph-toc tr.ebene2 td, .ph-toc tr.ebene3 td { font-size: 10pt; }
  .ph-toc tr.ebene2 td.nr { padding-left: 0; }
  .ph-toc a, .ph-anlagen a { color: inherit; text-decoration: none; }
  h2.ph-k1 { font-size: 12.5pt; margin: 8mm 0 3mm; }
  h3.ph-k2 { font-size: 11pt; margin: 6mm 0 2mm; break-after: avoid; }
  .ph-k-nr { display: inline-block; min-width: 14mm; }
  table.ph-tab { border: 1px solid #c7c7cc; }
  table.ph-tab td, table.ph-tab th { border: 1px solid #c7c7cc; padding: 2mm 2.5mm; }
  table.ph-tab td.label { width: 34%; }
  .ph-tab td div + div { margin-top: 0.5mm; }
  .ph-tab td .ph-person + .ph-person { margin-top: 3mm; }
  .ph-plm-reihe { display: grid; grid-template-columns: 1fr 1fr; gap: 6mm; margin: 0 0 3mm; }
  .ph-anlagen { break-inside: avoid; }
  .ph-anlagen div { margin: 0 0 1.5mm; }
  h2.ph-k1, h3.ph-k2 { break-after: avoid; }
  table.ph-tab tr { break-inside: avoid; }
  /* Der Kopf wiederholt sich auf jeder Seite (thead) und steht nie allein am Seitenende */
  table.ph-tab tr:has(> th) { break-after: avoid; }
  .ph-anlagen .ebene3 { padding-left: 10mm; }
  .ph-anlagenkopf { margin: 0 0 4mm; }
  .ph-anlage-nr { text-align: right; font-size: 9pt; color: #6e6e73; }
  .ph-anlage-projekt { font-size: 10pt; margin: 1mm 0 2mm; }
  h2.ph-anlage-titel { font-size: 13pt; margin: 0; }
  .ph-diagramm svg { display: block; margin: 0 auto; }
  .ph-hinweis { font-size: 8.5pt; color: #3a3a3c; margin-top: 3mm; }
  .ph-hinweis p { margin: 0 0 1.5mm; }
  .ph-schritte .wf-tab { font-size: 9pt; }
  .ph-schritte .wf-tab th, .ph-schritte .wf-tab td { padding: 1.5mm 2mm; vertical-align: top; }
${SCHRITT_TABELLE_STIL}  table.ph-index td.datum { width: 26mm; white-space: nowrap; }
  table.ph-index td.stelle { width: 42mm; }
  table.ph-index td.ausgabe { width: 18mm; text-align: center; }
  .ph-ausgabe-nr { font-size: 11pt; font-weight: 700; margin: 0 0 10mm; }
  /* Vorschau am Bildschirm: je Abschnitt ein Blatt – die Anlagen im Querformat so breit wie gedruckt */
  @media screen {
    html, body { background: #e9e9ec; }
    body { margin: 0; padding: 8mm 0; }
    body > section {
      background: #fff; width: 210mm; box-sizing: border-box; margin: 0 auto 8mm;
      padding: 18mm 18mm 18mm 22mm; box-shadow: 0 1px 4px rgba(0, 0, 0, 0.12);
    }
    body > section.ph-quer, body > section.ph-pc { width: 297mm; padding: 17mm 12mm 12mm; }
    /* A3 quer so breit wie gedruckt, verkleinert auf die Breite der Querblätter */
    body > section.ph-a3 { width: ${SEITE.A3.breite}mm; padding: 17mm 12mm 12mm; zoom: ${(SEITE.A4.breite / SEITE.A3.breite).toFixed(3)}; }
  }
  /* Schmaler Rahmen: Blätter verkleinern, damit ein Querblatt ganz zu sehen ist */
  @media screen and (max-width: 1180px) { body { zoom: 0.85; } }
  @media screen and (max-width: 1000px) { body { zoom: 0.72; } }
  @media screen and (max-width: 820px) { body { zoom: 0.58; } }
  @media screen and (max-width: 640px) { body { zoom: 0.42; } }
`;

/** Das ganze Pflichtenheft als HTML-Fragment (für `druckeHtml` bzw. die Vorschau mit `htmlDokument`). */
export function pflichtenheftHtml(
  data: AppData,
  project: Project,
  ph: Pflichtenheft,
  optionen: {
    /** Vorabzug dieses Tags: auf dem Deckblatt und am Fuß jeder Seite gekennzeichnet, keine Ausgabe. */
    vorabzug?: ISODate;
    /** Logo oben rechts auf jeder Seite als `data:`-Adresse (`bildAlsDatenUrl(PFLICHTENHEFT_LOGO)`). */
    logo?: string;
  } = {},
): string {
  const werte = platzhalterWerte(data, project, ph);
  const nummern = kapitelNummern(ph.abschnitte);
  const anlage = anlagenNummer(ph.abschnitte);
  const titel = textEinsetzen(ph.titel, werte);
  // Kopf der Anlagen: das Projekt, bei Fahrweg darunter die Strecke – die Station steht
  // bei Personenbahnhöfen in der Regel schon im Projektnamen
  const mitStation = GESCHAEFTSBEREICHE.find((g) => g.id === geschaeftsbereichVon(werte.geschaeftsbereich))?.station ?? true;
  const kopf: [string, string] = [werte.projektname, mitStation ? '' : (werte.streckenabschnitte.split('\n')[0] ?? '')];
  const workflows = ph.workflows
    .map((w) => ({ w, t: data.templates.find((t) => t.id === w.workflowId) }))
    .filter((x): x is { w: (typeof ph.workflows)[number]; t: NonNullable<typeof x.t> } => !!x.t);

  const teile: string[] = [];

  // Vorabzug: Kennzeichen am Fuß jeder Seite (auch der Querformatseiten) und auf dem Deckblatt
  const vorabzug = optionen.vorabzug ? `Vorabzug vom ${formatDate(optionen.vorabzug)}` : '';
  // Sonst die Ausgabe („Ausgabe 2 vom 30.11.2026“) auf dem Deckblatt und am Fuß der übrigen Seiten
  const ausgabe = vorabzug ? '' : ausgabeText(ph);
  if (vorabzug) {
    teile.push(
      `<style>@page { @bottom-left { content: "${vorabzug} – nicht ausgegeben"; font-family: ${DRUCK_SCHRIFT}; font-size: 8pt; color: #c9261c; } }</style>`,
    );
  } else if (ausgabe) {
    teile.push(
      `<style>@page { @bottom-left { content: "${ausgabe}"; font-family: ${DRUCK_SCHRIFT}; font-size: 8pt; color: #6e6e73; } }
  @page deckblatt { @bottom-left { content: none; } }</style>`,
    );
  }

  // Deckblatt
  teile.push(`<section class="ph-deckblatt">
  ${vorabzug ? `<div class="ph-vorabzug">${html(vorabzug)} – nicht ausgegeben, Änderungen nicht vermerkt</div>` : ''}
  <h1 class="ph-titel">${html(titel)}</h1>
  ${ph.titelbild ? `<img class="ph-bild" src="${ph.titelbild.replace(/"/g, '%22')}" alt="">` : ''}
  <div class="ph-deckblatt-text">${textHtml(textEinsetzen(ph.deckblatt, werte))}</div>
  ${ausgabe ? `<div class="ph-ausgabe-nr">${html(ausgabe)}</div>` : ''}
  ${(letzteAenderung(ph) ? (['aufgestellt', 'freigegeben', 'geaendert'] as const) : (['aufgestellt', 'freigegeben'] as const))
    .map((a) => unterschriftHtml(unterschriftWert(data, project, ph, a), a))
    .join('')}
</section>`);

  // Anlagen, wie sie Inhalts- und Anlagenverzeichnis nennen – die Planläufe zusammen und darunter je Workflow
  const anlagen = [
    { nr: `${anlage}.1`, titel: 'Planläufe und Ablaufdiagramme', ebene: 2, ziel: workflows.length > 0 ? `${anlage}.1.1` : '' },
    ...workflows.map(({ w }, i) => ({ nr: `${anlage}.1.${i + 1}`, titel: w.titel, ebene: 3, ziel: `${anlage}.1.${i + 1}` })),
    { nr: `${anlage}.2`, titel: 'Plancodierung', ebene: 2, ziel: `${anlage}.2` },
    { nr: `${anlage}.3`, titel: 'Änderungsindex', ebene: 2, ziel: `${anlage}.3` },
  ];
  // Verzeichnisse als Verknüpfungen: Chrome und Edge machen daraus Sprungmarken in der PDF. Seitenzahlen
  // gibt es nicht – `target-counter` drucken sie nicht, und errechnen ließen sie sich nur ungenau
  const sprung = (ziel: string, inhalt: string) => (ziel ? `<a href="#${ziel}">${inhalt}</a>` : inhalt);

  // Inhaltsverzeichnis: Kapitel, darunter die Anlagen
  teile.push(`<section class="ph-umbruch"><h2>Inhaltsverzeichnis</h2><table class="ph-toc">${[
    ...ph.abschnitte.map((a) => ({ nr: nummern.get(a.id)!, titel: a.titel, ebene: a.ebene, ziel: `kap-${nummern.get(a.id)}` })),
    ...anlagen.map((a) => ({ ...a, ziel: a.ziel && `anl-${a.ziel}` })),
  ]
    .map((x) => `<tr class="ebene${x.ebene}"><td class="nr">${x.nr}</td><td>${sprung(x.ziel, html(x.titel))}</td></tr>`)
    .join('')}</table></section>`);

  // Kapitel
  const kapitel = ph.abschnitte.map((a) => {
    const nr = nummern.get(a.id)!;
    const kopf =
      a.ebene === 1
        ? `<h2 class="ph-k1" id="kap-${nr}"><span class="ph-k-nr">${nr}</span>${html(a.titel)}</h2>`
        : `<h3 class="ph-k2" id="kap-${nr}"><span class="ph-k-nr">${nr}</span>${html(a.titel)}</h3>`;
    let inhalt = a.text.trim() ? textHtml(textEinsetzen(a.text, werte)) : '';
    if (a.art === 'ansprechpartner') {
      const { zeilen, mitKopf } = ansprechpartnerZeilen(data, project, a, ph);
      if (zeilen.length === 0) inhalt += '<p class="grau">Noch nicht benannt.</p>';
      else {
        inhalt += `<table class="ph-tab">${mitKopf ? '<thead><tr><th>Gewerk</th><th>Zuständig</th></tr></thead>' : ''}<tbody>${zeilen
          .map(
            (z) =>
              `<tr><td class="label">${html(z.label)}</td><td>${z.kontakte
                .map((c) => `<div class="ph-person">${kontaktZelle(c)}</div>`)
                .join('')}</td></tr>`,
          )
          .join('')}</tbody></table>`;
      }
    } else if (a.art === 'plm') {
      const personen = plmKontakte(data, project, a);
      for (let i = 0; i < personen.length; i += 2) {
        inhalt += `<div class="ph-plm-reihe">${personen.slice(i, i + 2).map(plmBlock).join('')}</div>`;
      }
    } else if (a.art === 'anlagen') {
      inhalt += `<div class="ph-anlagen">${anlagen
        .map(
          (x) =>
            `<div${x.ebene === 3 ? ' class="ebene3"' : ''}>${sprung(x.ziel && `anl-${x.ziel}`, `<span class="ph-k-nr">${x.nr}</span>${html(x.titel)}`)}</div>`,
        )
        .join('')}</div>`;
    }
    return kopf + inhalt;
  });
  teile.push(`<section class="ph-umbruch ph-inhalt">${kapitel.join('')}</section>`);

  // Anlage Planläufe: je Workflow das Ablaufdiagramm auf einer Seite A3 quer, danach auf A4 quer die
  // Tabelle der Schritte wie im Workflow-Druck (domain/workflowDruck.ts)
  const hinweisText = textEinsetzen(ph.workflowHinweis, werte);
  const hinweis = hinweisText.trim() ? `<div class="ph-hinweis">${textHtml(hinweisText)}</div>` : '';
  const a3 = SEITE.A3;
  // Bedruckbar 396 × 266 mm: Kopf (≈ 28,5 mm mit Abstand, gerechnet 30 mm) und Hinweis lassen dem Bild
  // den Rest, 3 mm bleiben Luft; die Gesamtdauer steht im Bild. Der Hinweis (8,5 pt, gut 4 mm je Zeile,
  // höchstens 220 Zeichen je Zeile) zählt je Absatz und Zeile, dazu sein Abstand oben und die Abstände
  // zwischen den Absätzen – über die Gesamtlänge geschätzt rutschte er bei mehreren kurzen Absätzen
  // auf eine zweite Seite
  const hinweisMm = hinweisText.trim()
    ? 3 +
      hinweisText
        .trim()
        .split(/\n\s*\n/)
        .filter((absatz) => absatz.trim())
        .reduce((mm, absatz) => mm + 1.5 + absatz.trim().split('\n').reduce((z, zeile) => z + Math.max(1, Math.ceil(zeile.length / 220)), 0) * 4.5, 0)
    : 0;
  const hoeheMm = Math.max(140, a3.hoehe - 17 - 14 - 30 - hinweisMm - 3);
  workflows.forEach(({ w, t }, i) => {
    // Der größte Maßstab wächst mit der Seite wie im Workflow-Druck
    const { svg } = ablaufDiagrammSvg(t.steps, {
      breiteMm: a3.breite - 24,
      hoeheMm,
      massstabMax: MASSSTAB_MAX * (a3.breite / SEITE.A4.breite),
    });
    teile.push(`<section class="ph-umbruch ph-a3">
  ${anlagenKopf(`${anlage}.1.${i + 1}`, w.titel, kopf)}
  <div class="ph-diagramm">${svg}</div>
  ${hinweis}
</section>`);
    teile.push(`<section class="ph-umbruch ph-quer ph-schritte">
  ${anlagenKopf(`${anlage}.1.${i + 1}`, `${w.titel} – Schritte und Fristen`, kopf, false)}
  ${schrittTabelle(t, { vorlagen: data.emailVorlagen }, null)}
</section>`);
  });

  // Anlage Plancodierung – auf der Querformatseite der Plancodierung (pc-quer), deren Spaltenbreiten darauf rechnen
  teile.push(`<section class="ph-umbruch ph-pc">
  ${anlagenKopf(`${anlage}.2`, `Plancodierungsschema für das Projekt ${project.name}`, kopf)}
  ${plancodierungHtml(ph.plancodierung, '')}
</section>`);

  // Anlage Änderungsindex: die Änderungen aller Ausgaben nach der ersten – jüngste Ausgabe zuerst,
  // ihre Einträge in der Reihenfolge des Dokuments (wie vorgeschlagen)
  const aenderungen = ph.ausgaben
    .map((a, i) => ({ a, nr: i + 1 }))
    .slice(1)
    .reverse()
    .flatMap(({ a, nr }) => a.aenderungen.map((x) => ({ ...x, datum: a.datum, nr })));
  teile.push(`<section class="ph-umbruch">
  ${anlagenKopf(`${anlage}.3`, 'Änderungsindex', kopf)}
  ${
    aenderungen.length === 0
      ? '<p class="grau">Noch keine Änderungen.</p>'
      : `<table class="ph-tab ph-index"><thead><tr><th>Ausgabe</th><th>Kapitel / Anlage</th><th>Änderung</th><th>Datum</th></tr></thead><tbody>${aenderungen
          .map(
            (x) =>
              `<tr><td class="ausgabe num">${x.nr}</td><td class="stelle">${html(x.stelle)}</td><td>${html(x.text)}</td><td class="datum num">${html(formatDate(x.datum))}</td></tr>`,
          )
          .join('')}</tbody></table>`
  }
</section>`);

  teile.push(seitenrandHtml(optionen.logo ?? ''));
  return teile.join('\n');
}

/**
 * Logo oben rechts auf jeder Seite: im Druck als Hintergrund im Seitenrand
 * (`@top-right` – ein Bild im Seitenrand lässt sich nur so in der Größe
 * festlegen), in der Vorschau oben rechts auf jedem Blatt. Steht am Ende des
 * Dokuments, nach der Gestaltung der Plancodierung, deren Seite `pc-quer`
 * hier oben mehr Rand bekommt.
 */
function seitenrandHtml(logo: string): string {
  const bild = logo ? `url("${logo.replace(/"/g, '%22')}")` : '';
  return `<style>
  @page pc-quer { margin-top: 17mm; }
  ${
    bild
      ? `${logoImSeitenrand(logo)}
  @media screen {
    body > section { position: relative; }
    body > section::before { content: ""; position: absolute; top: 6mm; right: 18mm; width: 60mm; height: 8mm;
      background: ${bild} right center / auto 8mm no-repeat; }
    body > section.ph-quer::before, body > section.ph-pc::before, body > section.ph-a3::before { top: 4.5mm; right: 12mm; }
  }`
      : ''
  }
</style>`;
}
