/**
 * Selektiver Abgleich mit einer Sicherung („Abgleichen und auswählen“).
 *
 * `abgleichErmitteln` vergleicht den Bestand mit einer gelesenen Sicherung und
 * liefert einen Baum aus wählbaren Elementen:
 *  - übergreifend: Gewerke, Funktionen, E-Mail-Vorlagen, Workflows,
 *  - je Projekt: Projektdaten, Pflichtenheft, Funktionen, Kontakte,
 *    Projekt-Workflows und Eintragseinheiten (Einzelplan samt Läufen;
 *    Planverzeichnis samt Plänen und allen Läufen; Planpaket).
 * Zustände: neu, geändert, gleich, nur im Bestand (bleibt), „im Bestand
 * gelöscht am …“ (Löschvermerk in `AppData.geloescht`) und „in der Sicherung
 * gelöscht am …“ (ihr Löschvermerk, domain/abgleichLoeschungen.ts – gewählt
 * wird es auch hier gelöscht). Verglichen werden nur
 * Eingabefelder – berechnete Termine, automatisch gesetzte Zuständigkeiten und
 * das Protokoll nicht. Fachliche Zuordnung: Funktionen über Projekt, Name und
 * Gewerk; eigene Kontakte (`eigen`) der Sicherung werden nie übernommen, ihre
 * Verweise zeigen auf den eigenen Kontakt im Bestand; Einträge gleicher
 * Codierung mit anderer Kennung gelten als „vermutlich dasselbe“.
 *
 * Nähme eine Übernahme zurück, was hier eingetragen wurde, steht das als
 * Warnung an der Zeile (`warnungen`), und vorgewählt ist sie nicht. Ist der
 * Bestand weiter als die Sicherung (`zurueck`), lässt „alle wählen“ die Zeile aus.
 *
 * `abgleichAnwenden` übernimmt die gewählten Elemente samt Abhängigkeiten
 * (zentrale Tabelle `VERWEISFELDER`). Welcher Stand einer Eintragseinheit gilt,
 * entscheidet `domain/abgleichEintraege.ts`: je Eintrag die Seite, die an seinen
 * Planläufen gearbeitet hat. Läufe gleicher Kennung behalten Protokoll, frühere
 * Durchläufe und Erinnerungen beider Seiten; aktuelle Läufe (istAktuellerLauf),
 * für die danach kein Platz ist, enden als „durch Sicherung ersetzt“. Danach hat
 * jede Funktion höchstens eine Person (`einePersonJeFunktion`), und eine
 * Konsistenzprüfung prüft den Stand; bei einem Verstoß wird nichts übernommen.
 *
 * Beide Funktionen sind rein; der Store übernimmt das Ergebnis über
 * `datenAbgleichen` (ohne Vergleichsprotokoll).
 */
import {
  einheitUebernehmen,
  einheitZusatz,
  einheitZuletzt,
  einsetzen,
  eintraegeVergleichen,
  eintragName,
  feldUnterschiede,
  anzahl,
  klartextAus,
  laufName,
  laufZurueckholen,
  laufZuletzt,
  obersterEintrag,
  ohne,
  protokollEintrag,
  stabil,
  type EintragsZeile,
  type Vermerk,
} from './abgleichEintraege';
import { loeschungenErmitteln, loeschungenUebernehmen, type Loeschungen, type Vermerke } from './abgleichLoeschungen';
import { istErledigt } from './ablauf';
import { kontaktName } from './engine';
import { regelnVon } from './mailRegeln';
import { neuesProjektMarkieren } from './markierung';
import { freieTageAenderung } from './protokoll';
import { mitEigenemKontakt } from './register';
import {
  funktionsName,
  hatEigenenPlanlauf,
  istAktuellerLauf,
  type Antwort,
  type AppData,
  type Contact,
  type EmailTemplate,
  type ID,
  type ISODate,
  type Loeschvermerk,
  type MailRegel,
  type Pflichtenheft,
  type PlanDocument,
  type PlanRun,
  type ProcessTemplate,
  type Project,
  type Role,
  type StandardRolle,
} from './types';
import { mitAblaufStand } from './workflowVergleich';
import { formatDate } from '../../../shared/dates';

/* ------------------------------------------------------------------ */
/* Ergebnis des Abgleichs                                              */
/* ------------------------------------------------------------------ */

export type AbgleichZustand = 'neu' | 'geaendert' | 'gleich' | 'nur_bestand' | 'geloescht' | 'sicherung_geloescht';

export const ZUSTAND_LABEL: Record<AbgleichZustand, string> = {
  neu: 'neu',
  geaendert: 'geändert',
  gleich: 'gleich',
  nur_bestand: 'nur im Bestand',
  geloescht: 'im Bestand gelöscht',
  sicherung_geloescht: 'in der Sicherung gelöscht',
};

export type ElementArt =
  | 'gewerk'
  | 'standardFunktion'
  | 'emailVorlage'
  | 'workflow'
  | 'projekt'
  | 'pflichtenheft'
  | 'funktion'
  | 'kontakt'
  | 'eintrag'
  /** Planlauf, den eine Seite gelöscht hat, während sein Eintrag blieb. */
  | 'lauf';

/** Einträge gleicher Codierung mit verschiedener Kennung. */
export interface VermutlichDasselbe {
  /** Kennung des obersten Eintrags in der Sicherung. */
  sicherungId: ID;
  /** Kennung des Eintrags im Bestand. */
  bestandId: ID;
  /** Bezeichnung des Eintrags im Bestand. */
  bestandBezeichnung: string;
  /** true: getrennt übernehmen; false: mit dem Eintrag im Bestand zusammenführen. */
  getrennt: boolean;
}

export interface AbgleichElement {
  /** Eindeutiger Schlüssel, z. B. `eintrag:doc-1` – Grundlage der Auswahl. */
  schluessel: string;
  art: ElementArt;
  /** Kennung im Bestand (nach Zuordnung) bzw. bei neuen Elementen in der Sicherung; Gewerke: Name. */
  id: ID;
  projectId: ID | null;
  bezeichnung: string;
  /** Kurze Angabe zum Inhalt, z. B. „3 Pläne, 2 Planläufe“. */
  zusatz: string;
  zustand: AbgleichZustand;
  /** Löschvermerk im Bestand (Zustand `geloescht`) bzw. in der Sicherung (`sicherung_geloescht`). */
  geloescht: Loeschvermerk | null;
  /** Zustand `sicherung_geloescht`: laufende Planläufe, die mit gelöscht werden. */
  laufend: number;
  /** Zuletzt geändert (ISO-Zeitstempel) – null: unbekannt. */
  zuletztBestand: string | null;
  zuletztSicherung: string | null;
  /** Abweichungen der Sicherung gegenüber dem Bestand („Telefon: 040 1 → 040 2“, Feldnamen bzw. kurze Sätze). */
  unterschiede: string[];
  /** Hinweise zur Übernahme (Zuordnung, Folgen). */
  hinweise: string[];
  /** Was eine Übernahme zurücknimmt oder löscht, das hier eingetragen wurde – leer: nichts. */
  warnungen: string[];
  /**
   * Eine Übernahme setzt zurück, „alle wählen“ lässt die Zeile aus: `weiter` – die Sicherung bringt zu dem Eintrag
   * nichts Neues; `geaendert` – der Bestand ist jünger, die Sicherung hat aber etwas anderes.
   */
  zurueck: 'weiter' | 'geaendert' | null;
  vermutlichDasselbe: VermutlichDasselbe | null;
  /** Lässt sich übernehmen (neu, geändert, im Bestand oder in der Sicherung gelöscht). */
  waehlbar: boolean;
  /** Vorbelegung der Auswahl. */
  vorbelegt: boolean;
  /** Schlüssel der Elemente, die bei einer Übernahme mitgenommen werden müssen. */
  abhaengigkeiten: string[];
}

export interface AbgleichGruppe {
  titel: string;
  elemente: AbgleichElement[];
}

export interface AbgleichProjekt {
  projectId: ID;
  bezeichnung: string;
  /** Die Projektdaten selbst. */
  projekt: AbgleichElement;
  /** Gleiche Kennung, aber andere Projektnummer – vermutlich ein anderes Projekt. */
  andereNummer: { bestand: string; sicherung: string } | null;
  gruppen: AbgleichGruppe[];
}

export interface Abgleich {
  global: AbgleichGruppe[];
  projekte: AbgleichProjekt[];
  elemente: Record<string, AbgleichElement>;
  /** Anzahl der wählbaren Elemente (neu, geändert, auf einer Seite gelöscht). */
  unterschiede: number;
  /** Anzahl der Elemente, die nur im Bestand stehen – ohne dass die Sicherung sie gelöscht hätte. */
  nurBestand: number;
}

/** Was übernommen wird. */
export interface AbgleichAuswahl {
  /** Gewählte Elemente (Schlüssel); Abhängigkeiten ergänzt `abgleichAnwenden`. */
  elemente: string[];
  /** Projekte der Sicherung (Kennung), die samt Inhalt mit neuen Kennungen als Kopie übernommen werden. */
  kopien?: ID[];
  /** Einträge der Sicherung (Kennung des obersten Eintrags), die trotz gleicher Codierung getrennt übernommen werden. */
  getrennt?: ID[];
  /** Für Protokoll und Abbruchgrund, z. B. „Sicherung vom 12.10.2026“. */
  quelle: string;
  zeitpunkt: string;
  bearbeiter: string;
  heute: ISODate;
}

export type AbgleichErgebnis =
  | {
      ok: true;
      daten: AppData;
      /** Ausdrücklich gewählte Elemente – ohne die gelöschten. */
      uebernommen: number;
      /** Auch hier gelöschte Elemente (in der Sicherung gelöscht). */
      geloescht: number;
      /** Als Abhängigkeit mitgenommene Elemente. */
      mitgenommen: number;
      /** Als Kopie übernommene Projekte. */
      kopien: number;
      /** Läufe, die als „durch Sicherung ersetzt“ beendet wurden. */
      beendet: number;
      /** Funktionen, die von einer Person an eine andere gingen. */
      neuBesetzt: number;
    }
  | { ok: false; fehler: string[] };

/* ------------------------------------------------------------------ */
/* Zentrale Tabelle der Verweisfelder                                  */
/* ------------------------------------------------------------------ */

export type VerweisZiel = 'projekt' | 'funktion' | 'kontakt' | 'eintrag' | 'workflow' | 'emailVorlage' | 'gewerk';

/**
 * pflicht: Ziel wird mitgenommen. Was im Bestand gelöscht wurde, kommt so nur zurück, wenn auch das gelöscht war, was
 *   es nennt, oder als Gewerk, das hier neu genannt wird – sonst holte jede Übernahme eines Planlaufs die gelöschte
 *   Person zurück. Der Verweis bleibt dann ohne Ziel wie nach dem Löschen von Hand (`verweiseBereinigen`).
 * mitnehmen: Ziel wird mitgenommen, wenn es neu ist; sonst wird der Verweis geleert.
 * leeren: fehlt das Ziel, wird der Verweis geleert (null).
 */
export type VerweisRegel = 'pflicht' | 'mitnehmen' | 'leeren';

/** Vorlagen, die die E-Mail-Regeln eines Schritts nennen – am Schritt und an seinen Antworten. */
const mailVorlagen = (s: { mails: MailRegel[]; antworten: Antwort[] }): (ID | null)[] =>
  regelnVon(s).map((o) => o.regel.vorlageId);

export interface Verweisfeld<T> {
  feld: string;
  ziel: VerweisZiel;
  regel: VerweisRegel;
  werte: (o: T) => (string | null | undefined)[];
}

/**
 * Alle Verweise zwischen den Objektarten – Grundlage der Abhängigkeiten im
 * Abgleich. Neue Verweisfelder hier nachtragen. (Verweise innerhalb einer
 * Eintragseinheit – parentId, documentId – gehören zur Einheit selbst.)
 */
export const VERWEISFELDER = {
  standardFunktion: [
    { feld: 'gewerk', ziel: 'gewerk', regel: 'pflicht', werte: (r) => [r.gewerk] },
  ] as Verweisfeld<StandardRolle>[],
  // Fehlt das Ziel danach, sagt es die Prüfliste des Pflichtenhefts (`pflichtenheftPruefen`) – geleert wird hier nichts
  pflichtenheft: [
    { feld: 'pflichtenheft.workflows.workflowId', ziel: 'workflow', regel: 'mitnehmen', werte: (p) => p.pflichtenheft?.workflows.map((w) => w.workflowId) ?? [] },
    { feld: 'pflichtenheft.abschnitte.kontaktIds', ziel: 'kontakt', regel: 'mitnehmen', werte: (p) => p.pflichtenheft?.abschnitte.flatMap((a) => a.kontaktIds) ?? [] },
  ] as Verweisfeld<Project>[],
  funktion: [
    { feld: 'projectId', ziel: 'projekt', regel: 'pflicht', werte: (r) => [r.projectId] },
    { feld: 'gewerk', ziel: 'gewerk', regel: 'pflicht', werte: (r) => [r.gewerk] },
  ] as Verweisfeld<Role>[],
  kontakt: [
    { feld: 'projectId', ziel: 'projekt', regel: 'pflicht', werte: (c) => [c.projectId] },
    { feld: 'zuordnungen.roleId', ziel: 'funktion', regel: 'pflicht', werte: (c) => c.zuordnungen.map((z) => z.roleId) },
    { feld: 'zuordnungen.gewerk', ziel: 'gewerk', regel: 'pflicht', werte: (c) => c.zuordnungen.map((z) => z.gewerk) },
  ] as Verweisfeld<Contact>[],
  workflow: [
    { feld: 'projectId', ziel: 'projekt', regel: 'pflicht', werte: (t) => [t.projectId] },
    { feld: 'steps.mails.vorlageId', ziel: 'emailVorlage', regel: 'leeren', werte: (t) => t.steps.flatMap(mailVorlagen) },
  ] as Verweisfeld<ProcessTemplate>[],
  eintrag: [
    { feld: 'projectId', ziel: 'projekt', regel: 'pflicht', werte: (d) => [d.projectId] },
    { feld: 'paketId', ziel: 'eintrag', regel: 'mitnehmen', werte: (d) => [d.paketId] },
    { feld: 'gewerk', ziel: 'gewerk', regel: 'pflicht', werte: (d) => [d.gewerk] },
  ] as Verweisfeld<PlanDocument>[],
  lauf: [
    { feld: 'projectId', ziel: 'projekt', regel: 'pflicht', werte: (r) => [r.projectId] },
    { feld: 'templateId', ziel: 'workflow', regel: 'mitnehmen', werte: (r) => [r.templateId] },
    { feld: 'steps.contactId', ziel: 'kontakt', regel: 'pflicht', werte: (r) => r.steps.map((s) => s.contactId) },
    {
      feld: 'steps.historie.contactId',
      ziel: 'kontakt',
      regel: 'pflicht',
      werte: (r) => r.steps.flatMap((s) => s.historie.map((h) => h.contactId)),
    },
    {
      feld: 'steps.erinnerungen.contactId',
      ziel: 'kontakt',
      regel: 'pflicht',
      werte: (r) => r.steps.flatMap((s) => s.erinnerungen.map((e) => e.contactId)),
    },
    { feld: 'steps.mails.vorlageId', ziel: 'emailVorlage', regel: 'leeren', werte: (r) => r.steps.flatMap(mailVorlagen) },
  ] as Verweisfeld<PlanRun>[],
};

const norm = (s: string | null | undefined) => (s ?? '').trim().toLowerCase();

/* ------------------------------------------------------------------ */
/* Fachliche Zuordnung                                                 */
/* ------------------------------------------------------------------ */

interface Zuordnung {
  /** Projektfunktionen der Sicherung → Funktion im Bestand (Kennung, sonst Projekt + Name + Gewerk). */
  funktion: Map<ID, ID>;
  /** Übergreifende Funktionen der Sicherung → Funktion im Bestand. */
  standard: Map<ID, ID>;
  /** Eigene Kontakte der Sicherung → eigener Kontakt im Bestand (null: keiner). */
  eigen: Map<ID, ID | null>;
  /** Kennungen von Kontakten der Sicherung, die nicht übernommen werden (eigene). */
  ohneKontakt: Set<ID>;
  /** Zusammengeführte Einträge: Kennung in der Sicherung → Kennung im Bestand. */
  eintrag: Map<ID, ID>;
  /** Vermutlich dasselbe: oberster Eintrag im Bestand → oberster Eintrag in der Sicherung. */
  vermutlich: Map<ID, ID>;
  getrennt: ReadonlySet<ID>;
}

/**
 * Kennung einer Funktion ohne angehängtes „~Gewerk“. Umstellungen bis Fassung 15
 * hängten das Gewerk bei jedem Lauf erneut an („rol-x“ → „rol-x~KIB“ →
 * „rol-x~KIB~KIB“); Bestand und ältere Sicherung führen dieselbe Funktion
 * deshalb mit verschieden langen Kennungen. Verglichen wird stets zusammen mit
 * dem Gewerk – „rol-x~KIB“ und „rol-x~LST“ bleiben verschiedene Funktionen.
 */
function kennungOhneGewerk(id: ID, gewerk: string | null): ID {
  if (!gewerk) return id;
  const anhang = `~${gewerk}`;
  let kennung = id;
  while (kennung.length > anhang.length && kennung.endsWith(anhang)) kennung = kennung.slice(0, -anhang.length);
  return kennung;
}

/** Dieselbe Funktion, deren Kennung frühere Umstellungen verschieden oft verlängert haben. */
const gleicheKennung = (a: { id: ID; gewerk: string | null }, b: { id: ID; gewerk: string | null }) =>
  (a.gewerk ?? null) === (b.gewerk ?? null) && kennungOhneGewerk(a.id, a.gewerk) === kennungOhneGewerk(b.id, b.gewerk);

function zuordnen(bestand: AppData, sicherung: AppData, getrennt: ReadonlySet<ID>): Zuordnung {
  const gleicheFunktion = (a: { name: string; gewerk: string | null }, b: { name: string; gewerk: string | null }) =>
    norm(a.name) === norm(b.name) && (a.gewerk ?? null) === (b.gewerk ?? null);

  function funktionenZuordnen<T extends { id: ID; name: string; gewerk: string | null }>(
    b: T[],
    s: T[],
    projekt: (x: T) => ID | null,
  ): Map<ID, ID> {
    const karte = new Map<ID, ID>();
    const vergeben = new Set<ID>();
    const imBestand = new Set(b.map((x) => x.id));
    for (const x of s) {
      if (imBestand.has(x.id)) {
        karte.set(x.id, x.id);
        vergeben.add(x.id);
      }
    }
    // Erst über die Kennung ohne „~Gewerk“ (trifft auch umbenannte Funktionen), dann über Name und Gewerk
    for (const gleich of [gleicheKennung, gleicheFunktion]) {
      for (const x of s) {
        if (karte.has(x.id)) continue;
        const treffer = b.find((y) => !vergeben.has(y.id) && projekt(y) === projekt(x) && gleich(x, y));
        if (treffer) {
          karte.set(x.id, treffer.id);
          vergeben.add(treffer.id);
        }
      }
    }
    return karte;
  }

  const funktion = funktionenZuordnen(bestand.roles, sicherung.roles, (r) => r.projectId);
  const standard = funktionenZuordnen(bestand.standardRollen, sicherung.standardRollen, () => null);

  // Eigene Kontakte: nie übernehmen, Verweise auf den eigenen Kontakt im Bestand umbiegen
  const eigen = new Map<ID, ID | null>();
  const ohneKontakt = new Set<ID>();
  const eigeneImBestand = new Set(bestand.contacts.filter((c) => c.eigen).map((c) => c.id));
  for (const c of sicherung.contacts) {
    if (c.eigen) {
      eigen.set(c.id, bestand.contacts.find((b) => b.projectId === c.projectId && b.eigen)?.id ?? null);
      ohneKontakt.add(c.id);
    } else if (eigeneImBestand.has(c.id)) {
      // Kennung des eigenen Kontakts im Bestand – nie überschreiben
      ohneKontakt.add(c.id);
    }
  }

  // Einträge gleicher Codierung mit verschiedener Kennung
  const eintrag = new Map<ID, ID>();
  const vermutlich = new Map<ID, ID>();
  const bNachId = new Map(bestand.documents.map((d) => [d.id, d]));
  const sNachId = new Map(sicherung.documents.map((d) => [d.id, d]));
  const geloescht = new Set(bestand.geloescht.filter((v) => v.art === 'eintrag').map((v) => v.id));
  const bOben = bestand.documents.filter((d) => obersterEintrag(d, bNachId) === d.id && !sNachId.has(d.id));
  for (const s of sicherung.documents) {
    if (obersterEintrag(s, sNachId) !== s.id || bNachId.has(s.id) || geloescht.has(s.id) || !norm(s.nummer)) continue;
    const kandidaten = bOben.filter(
      (b) => b.projectId === s.projectId && b.kind === s.kind && norm(b.nummer) === norm(s.nummer) && !vermutlich.has(b.id),
    );
    if (kandidaten.length !== 1) continue;
    const b = kandidaten[0];
    vermutlich.set(b.id, s.id);
    if (getrennt.has(s.id)) continue;
    eintrag.set(s.id, b.id);
    if (s.kind !== 'verzeichnis') continue;
    // Pläne des Verzeichnisses über die Plancodierung
    const bPlaene = bestand.documents.filter((d) => d.parentId === b.id && !sNachId.has(d.id));
    const verwendet = new Set<ID>();
    for (const plan of sicherung.documents.filter((d) => d.parentId === s.id && !bNachId.has(d.id))) {
      const t = bPlaene.find((d) => !verwendet.has(d.id) && norm(d.nummer) !== '' && norm(d.nummer) === norm(plan.nummer));
      if (t) {
        eintrag.set(plan.id, t.id);
        verwendet.add(t.id);
      }
    }
  }

  return { funktion, standard, eigen, ohneKontakt, eintrag, vermutlich, getrennt };
}

/** Die Sicherung in den Kennungen des Bestands (Funktionen, eigene Kontakte, zusammengeführte Einträge). */
function abbilden(sicherung: AppData, z: Zuordnung): AppData {
  const rolle = (id: ID) => z.funktion.get(id) ?? id;
  const kontakt = (id: ID | null) => (id !== null && z.eigen.has(id) ? (z.eigen.get(id) ?? null) : id);
  const eintrag = (id: ID | null) => (id === null ? null : (z.eintrag.get(id) ?? id));
  return {
    ...sicherung,
    standardRollen: sicherung.standardRollen.map((r) => ({ ...r, id: z.standard.get(r.id) ?? r.id })),
    roles: sicherung.roles.map((r) => ({ ...r, id: rolle(r.id) })),
    contacts: sicherung.contacts
      .filter((c) => !z.ohneKontakt.has(c.id))
      .map((c) => ({ ...c, zuordnungen: c.zuordnungen.map((zu) => ({ ...zu, roleId: rolle(zu.roleId) })) })),
    documents: sicherung.documents.map((d) => ({
      ...d,
      id: eintrag(d.id) ?? d.id,
      parentId: eintrag(d.parentId),
      paketId: eintrag(d.paketId),
    })),
    runs: sicherung.runs.map((r) => ({
      ...r,
      documentId: eintrag(r.documentId) ?? r.documentId,
      steps: r.steps.map((s) => ({
        ...s,
        contactId: kontakt(s.contactId),
        historie: s.historie.map((h) => ({ ...h, contactId: kontakt(h.contactId) })),
        erinnerungen: s.erinnerungen.map((e) => ({ ...e, contactId: kontakt(e.contactId) })),
      })),
    })),
  };
}

/* ------------------------------------------------------------------ */
/* Vergleich                                                           */
/* ------------------------------------------------------------------ */

/** Ohne das Pflichtenheft (eigene Zeile) und die gemerkten Spalten der Importe – sie bleiben bei einer Übernahme. */
const formProjekt = (p: Project) => ohne(p, 'geaendertAm', 'markiert', 'pflichtenheft', 'importSpalten');
const formFunktion = (r: Role | StandardRolle) => ohne(r, 'id', 'geaendertAm');
const formKontakt = (c: Contact) => ({
  ...ohne(c, 'geaendertAm'),
  zuordnungen: [...c.zuordnungen].sort((a, b) => stabil(a).localeCompare(stabil(b))),
});
const formWorkflow = (t: ProcessTemplate) => ohne(t, 'geaendertAm', 'ablaufGeaendertAm');
const formVorlage = (t: EmailTemplate) => ohne(t);
/* ------------------------------------------------------------------ */
/* Ermitteln                                                           */
/* ------------------------------------------------------------------ */

const schluessel = (art: ElementArt, id: ID) => `${art}:${id}`;

const ZIEL_ART: Record<VerweisZiel, ElementArt> = {
  projekt: 'projekt',
  funktion: 'funktion',
  kontakt: 'kontakt',
  eintrag: 'eintrag',
  workflow: 'workflow',
  emailVorlage: 'emailVorlage',
  gewerk: 'gewerk',
};

/** Löschvermerk je Art – für ein gelöschtes Pflichtenheft gibt es keinen. */
const LOESCH_ART: Record<ElementArt, Loeschvermerk['art'] | null> = {
  pflichtenheft: null,
  lauf: 'lauf',
  gewerk: 'gewerk',
  standardFunktion: 'funktion',
  emailVorlage: 'emailVorlage',
  workflow: 'workflow',
  projekt: 'projekt',
  funktion: 'funktion',
  kontakt: 'kontakt',
  eintrag: 'eintrag',
};

interface Vorlage {
  art: ElementArt;
  id: ID;
  projectId: ID | null;
  bezeichnung: string;
  zusatz?: string;
  bestand: boolean;
  sicherung: boolean;
  unterschiede: string[];
  zuletztBestand: string | null;
  zuletztSicherung: string | null;
  warnungen?: string[];
  /** Ohne Angabe: geändert, und der Bestand trägt den jüngeren Zeitpunkt. */
  zurueck?: AbgleichElement['zurueck'];
  /** false: auch als neues Element nicht vorwählen. */
  vorwaehlen?: boolean;
}

/** Interner Stand des Abgleichs: Ergebnis samt abgebildeter Sicherung (für die Übernahme). */
interface Ermittelt {
  abgleich: Abgleich;
  sicherung: AppData;
  /** Dieselbe, bevor `verweiseAngleichen` sie an den Bestand angleicht. */
  abgebildet: AppData;
  /** Zeilen der Einträge nach der Kennung ihres obersten Eintrags. */
  eintraege: Map<ID, EintragsZeile>;
  /** Was die Sicherung gelöscht hat und der Bestand noch führt, samt ihren Löschvermerken. */
  loeschungen: Loeschungen;
  dortGeloescht: Vermerke;
}

/**
 * Die Löschvermerke einer Seite nach `<Art>:<Kennung>`, je Kennung der jüngste. `anders` ist die andere Seite: Eine
 * gelöschte Funktion, die sie unter einer um „~Gewerk“ kürzeren oder längeren Kennung führt (siehe
 * `kennungOhneGewerk`), gilt auch unter dieser als gelöscht.
 */
function vermerkeVon(daten: AppData, anders: Pick<AppData, 'roles' | 'standardRollen'>): Vermerke {
  const vermerke = new Map<string, Loeschvermerk>();
  const liste = [...(daten.geloescht ?? [])].sort((a, b) => (a.am < b.am ? -1 : a.am > b.am ? 1 : 0));
  for (const v of liste) vermerke.set(`${v.art}:${v.id}`, v);
  const funktionen = [...anders.standardRollen.map((r) => ({ ...r, projectId: null })), ...anders.roles];
  const kennungen = new Set(funktionen.map((r) => r.id));
  const lose = liste.filter((v) => v.art === 'funktion' && !kennungen.has(v.id)).reverse();
  if (lose.length === 0) return vermerke;
  for (const r of funktionen) {
    if (vermerke.has(`funktion:${r.id}`)) continue;
    const vermerk = lose.find((v) => v.projectId === r.projectId && gleicheKennung({ id: v.id, gewerk: r.gewerk }, r));
    if (vermerk) vermerke.set(`funktion:${r.id}`, vermerk);
  }
  return vermerke;
}

/** Wendet `fn` auf die Vorlage jeder E-Mail-Regel an; ein Schritt ohne Änderung bleibt derselbe. */
function vorlagenAendern<T extends { mails: MailRegel[]; antworten: Antwort[] }>(s: T, fn: (r: MailRegel) => ID | null): T {
  const regeln = (mails: MailRegel[]) =>
    mails.some((r) => fn(r) !== r.vorlageId) ? mails.map((r) => (fn(r) !== r.vorlageId ? { ...r, vorlageId: fn(r) } : r)) : mails;
  if (regelnVon(s).every(({ regel }) => fn(regel) === regel.vorlageId)) return s;
  return { ...s, mails: regeln(s.mails), antworten: s.antworten.map((a) => ({ ...a, mails: regeln(a.mails) })) };
}

/**
 * Eine Löschung ist ein Unterschied, nicht viele: Was nur davon kommt, dass eine Seite das Ziel eines Verweises
 * gelöscht hat, schreibt der Vergleich wie der Bestand – wer eine Funktion ausfüllt, in welchem Planpaket ein
 * Eintrag liegt, wer von Hand an einem offenen Schritt steht. Darüber entscheidet die Zeile des Gelöschten.
 * Ebenso Verweise auf gelöschte Workflows und E-Mail-Vorlagen: Von Hand gelöscht bleiben sie stehen, eine
 * Übernahme leert sie (`verweiseBereinigen`). Unverändertes bleibt dasselbe Objekt.
 */
function verweiseAngleichen(bestand: AppData, s: AppData, hierGeloescht: Vermerke, dortGeloescht: Vermerke): AppData {
  /** Wo es das Ziel eines Verweises gibt: „da“, auf einer Seite gelöscht oder nirgends. */
  const lage = (art: Loeschvermerk['art'], hier: { id: ID }[], dort: { id: ID }[]) => {
    const [b, d] = [new Set(hier.map((x) => x.id)), new Set(dort.map((x) => x.id))];
    return (id: ID | null): 'da' | 'hier geloescht' | 'dort geloescht' | 'nirgends' => {
      if (id === null || (!b.has(id) && !d.has(id))) return 'nirgends';
      if (!b.has(id) && hierGeloescht.has(`${art}:${id}`)) return 'hier geloescht';
      return !d.has(id) && dortGeloescht.has(`${art}:${id}`) ? 'dort geloescht' : 'da';
    };
  };
  const vorlage = lage('emailVorlage', bestand.emailVorlagen, s.emailVorlagen);
  const workflow = lage('workflow', bestand.templates, s.templates);
  const funktion = lage('funktion', bestand.roles, s.roles);
  const kontakt = lage('kontakt', bestand.contacts, s.contacts);
  const paket = lage('eintrag', bestand.documents, s.documents);

  const regeln = <T extends { id: ID; mails: MailRegel[]; antworten: Antwort[] }>(steps: T[], hier: T[]): T[] => {
    const vorlagen = new Map(hier.flatMap((x) => regelnVon(x).map(({ regel }) => [`${x.id}|${regel.id}`, regel.vorlageId] as const)));
    return gleicheListe(steps, (x) =>
      vorlagenAendern(x, (r) => {
        const alt = vorlagen.get(`${x.id}|${r.id}`);
        return alt !== undefined && vorlage(r.vorlageId) !== 'da' && vorlage(alt) !== 'da' ? alt : r.vorlageId;
      }),
    );
  };
  const personen = (steps: PlanRun['steps'], hier: PlanRun['steps']): PlanRun['steps'] => {
    const schritte = new Map(hier.map((x) => [x.id, x]));
    return gleicheListe(steps, (x) => {
      const b = schritte.get(x.id);
      if (!b || b.contactManuell === x.contactManuell || istErledigt(b) || istErledigt(x)) return x;
      const entfallen = b.contactManuell ? kontakt(b.contactId) === 'dort geloescht' : kontakt(x.contactId) === 'hier geloescht';
      return entfallen ? { ...x, contactId: b.contactId, contactManuell: b.contactManuell } : x;
    });
  };
  const mitGegenstueck = <T extends { id: ID }>(dort: T[], hier: T[], fn: (x: T, b: T) => T): T[] => {
    const nach = new Map(hier.map((x) => [x.id, x]));
    return gleicheListe(dort, (x) => (nach.has(x.id) ? fn(x, nach.get(x.id)!) : x));
  };
  return {
    ...s,
    templates: mitGegenstueck(s.templates, bestand.templates, (t, b) => {
      const steps = regeln(t.steps, b.steps);
      return steps === t.steps ? t : { ...t, steps };
    }),
    contacts: mitGegenstueck(s.contacts, bestand.contacts, (c, b) => {
      const bleiben = c.zuordnungen.filter((z) => funktion(z.roleId) !== 'hier geloescht');
      const dazu = b.zuordnungen.filter((z) => funktion(z.roleId) === 'dort geloescht' && !c.zuordnungen.some((x) => x.roleId === z.roleId));
      return dazu.length || bleiben.length < c.zuordnungen.length ? { ...c, zuordnungen: [...bleiben, ...dazu] } : c;
    }),
    documents: mitGegenstueck(s.documents, bestand.documents, (x, b) => {
      const entfallen = x.paketId === null ? paket(b.paketId) === 'dort geloescht' : b.paketId === null && paket(x.paketId) === 'hier geloescht';
      return entfallen ? { ...x, paketId: b.paketId } : x;
    }),
    runs: mitGegenstueck(s.runs, bestand.runs, (r, b) => {
      const steps = personen(regeln(r.steps, b.steps), b.steps);
      const templateId = workflow(r.templateId) !== 'da' && workflow(b.templateId) !== 'da' ? b.templateId : r.templateId;
      return steps === r.steps && templateId === r.templateId ? r : { ...r, steps, templateId };
    }),
  };
}

/** Wie `map` – ändert `fn` nichts, bleibt es dieselbe Liste. */
function gleicheListe<T>(liste: T[], fn: (x: T) => T): T[] {
  const neu = liste.map(fn);
  return neu.some((x, i) => x !== liste[i]) ? neu : liste;
}

function ermitteln(bestand: AppData, sicherungRoh: AppData, getrennt: ReadonlySet<ID>): Ermittelt {
  const z = zuordnen(bestand, sicherungRoh, getrennt);
  const abgebildet = abbilden(sicherungRoh, z);
  const vermerke = vermerkeVon(bestand, abgebildet);
  const dortGeloescht = vermerkeVon(sicherungRoh, bestand);
  const s = verweiseAngleichen(bestand, abgebildet, vermerke, dortGeloescht);
  const loeschungen = loeschungenErmitteln(bestand, s, dortGeloescht);
  const klartext = klartextAus(bestand, s);

  const elemente: Record<string, AbgleichElement> = {};
  const projekteHier = new Set(bestand.projects.map((p) => p.id));
  /** Der Löschvermerk im Bestand – in einem hier gelöschten Projekt gilt seiner auch für das, was dort danach dazukam. */
  const hierGeloescht = (v: Vorlage) =>
    vermerke.get(`${LOESCH_ART[v.art]}:${v.id}`) ?? (v.projectId && !projekteHier.has(v.projectId) ? vermerke.get(`projekt:${v.projectId}`) : undefined);
  const element = (v: Vorlage, andereNummer = false): AbgleichElement => {
    const loeschung = v.bestand && !v.sicherung ? loeschungen.zeilen.get(schluessel(v.art, v.id)) : undefined;
    const vermerk = (!v.bestand && v.sicherung ? hierGeloescht(v) : loeschung?.vermerk) ?? null;
    const zustand: AbgleichZustand = !v.bestand
      ? vermerk
        ? 'geloescht'
        : 'neu'
      : !v.sicherung
        ? loeschung
          ? 'sicherung_geloescht'
          : 'nur_bestand'
        : v.unterschiede.length
          ? 'geaendert'
          : 'gleich';
    const juenger = (v.zuletztBestand ?? '') > (v.zuletztSicherung ?? '');
    const zurueck = v.zurueck === undefined && juenger ? 'geaendert' : (v.zurueck ?? null);
    const waehlbar = zustand !== 'gleich' && zustand !== 'nur_bestand';
    const e: AbgleichElement = {
      schluessel: schluessel(v.art, v.id),
      art: v.art,
      id: v.id,
      projectId: v.projectId,
      bezeichnung: v.bezeichnung,
      zusatz: loeschung?.zusatz ?? v.zusatz ?? '',
      zustand,
      geloescht: vermerk,
      laufend: loeschung?.laufend ?? 0,
      zuletztBestand: loeschung ? loeschung.zuletzt : v.zuletztBestand,
      zuletztSicherung: v.zuletztSicherung,
      unterschiede: v.unterschiede,
      hinweise: [...(loeschung?.hinweise ?? [])],
      warnungen: loeschung?.warnungen ?? v.warnungen ?? [],
      zurueck: zustand === 'geaendert' ? zurueck : null,
      vermutlichDasselbe: null,
      waehlbar,
      // Neue Elemente sind vorbelegt – außer in einem Projekt, das vermutlich ein anderes ist, oder wenn sie hier etwas zurücknähmen
      vorbelegt: zustand === 'neu' && !andereNummer && !v.warnungen?.length && v.vorwaehlen !== false,
      abhaengigkeiten: [],
    };
    elemente[e.schluessel] = e;
    return e;
  };

  /** Elemente einer Liste nach Kennung. */
  function liste<T extends { id: ID }>(
    art: ElementArt,
    b: T[],
    sl: T[],
    form: (x: T) => Record<string, unknown>,
    name: (x: T) => string,
    projectId: (x: T) => ID | null,
    andereNummer = false,
    zuletzt: (x: T) => string | null = (x) => (x as { geaendertAm?: string }).geaendertAm ?? null,
  ): AbgleichElement[] {
    const bNachId = new Map(b.map((x) => [x.id, x]));
    const sNachId = new Map(sl.map((x) => [x.id, x]));
    const ids = [...new Set([...b.map((x) => x.id), ...sl.map((x) => x.id)])];
    return ids
      .map((id) => {
        const alt = bNachId.get(id);
        const neu = sNachId.get(id);
        const x = (neu ?? alt)!;
        return element(
          {
            art,
            id,
            projectId: projectId(x),
            bezeichnung: name(x),
            bestand: !!alt,
            sicherung: !!neu,
            unterschiede: alt && neu ? feldUnterschiede(form(alt), form(neu), klartext) : [],
            zuletztBestand: alt ? zuletzt(alt) : null,
            zuletztSicherung: neu ? zuletzt(neu) : null,
          },
          andereNummer,
        );
      })
      .sort((a, c) => a.bezeichnung.localeCompare(c.bezeichnung, 'de'));
  }

  // Übergreifend
  const gewerkeListe = (g: string[]) => g.map((name) => ({ id: name }));
  const global: AbgleichGruppe[] = [
    {
      titel: 'Gewerke',
      elemente: liste(
        'gewerk',
        gewerkeListe(bestand.gewerke),
        gewerkeListe(s.gewerke),
        () => ({}),
        (x) => x.id,
        () => null,
      ),
    },
    {
      titel: 'Funktionen',
      elemente: liste('standardFunktion', bestand.standardRollen, s.standardRollen, formFunktion, funktionsName, () => null),
    },
    {
      titel: 'E-Mail-Vorlagen',
      elemente: liste(
        'emailVorlage',
        bestand.emailVorlagen,
        s.emailVorlagen,
        formVorlage,
        (t) => t.name,
        () => null,
      ),
    },
    {
      titel: 'Workflows',
      elemente: liste(
        'workflow',
        bestand.templates.filter((t) => t.projectId === null),
        s.templates.filter((t) => t.projectId === null),
        formWorkflow,
        (t) => t.name,
        () => null,
      ),
    },
  ];
  /** Über Name und Gewerk zugeordnet – nicht, wenn nur frühere Umstellungen die Kennung verlängert haben. */
  const ueberName = (r: { id: ID; gewerk: string | null }, karte: Map<ID, ID>, id: ID) =>
    r.id !== id && karte.get(r.id) === id && !gleicheKennung(r, { id, gewerk: r.gewerk });
  for (const e of global[1].elemente) {
    const roh = sicherungRoh.standardRollen.find((r) => ueberName(r, z.standard, e.id));
    if (roh && e.zustand !== 'nur_bestand') e.hinweise.push('über Name und Gewerk zugeordnet');
  }

  /** Das Pflichtenheft eines Projekts, das beide führen – ohne eigenen Zeitpunkt: Der des Projekts gilt auch für anderes. */
  const pflichtenheftElement = (bp: Project, sp: Project, andereNummer: boolean): AbgleichElement => {
    const [alt, neu] = [bp.pflichtenheft, sp.pflichtenheft];
    const unterschiede = alt && neu ? feldUnterschiede(ohne(alt), ohne(neu)) : [];
    const ausgabenDort = new Set(neu?.ausgaben.map((a) => a.id));
    const weg = alt?.ausgaben.filter((a) => !ausgabenDort.has(a.id)).map((a) => formatDate(a.datum)) ?? [];
    const samt = weg.length ? ` samt ${weg.length === 1 ? 'der Ausgabe' : 'den Ausgaben'} vom ${weg.join(', ')}` : '';
    // Fehlt es hier, obwohl das Projekt hier später geändert wurde als dort, kann es gelöscht worden sein (ohne Löschvermerk)
    const vielleichtGeloescht = !alt && (bp.geaendertAm ?? '') > (sp.geaendertAm ?? '');
    const inhalt = (neu ?? alt)!;
    const e = element(
      {
        art: 'pflichtenheft',
        id: bp.id,
        projectId: bp.id,
        bezeichnung: 'Pflichtenheft',
        zusatz: [
          anzahl(inhalt.abschnitte.length, 'Abschnitt', 'Abschnitte'),
          ...(inhalt.ausgaben.length ? [anzahl(inhalt.ausgaben.length, 'Ausgabe', 'Ausgaben')] : []),
        ].join(', '),
        bestand: !!alt,
        sicherung: !!neu,
        unterschiede,
        zuletztBestand: null,
        zuletztSicherung: null,
        warnungen: unterschiede.length ? [`Ersetzt das Pflichtenheft des Bestands${samt}.`] : [],
        vorwaehlen: !vielleichtGeloescht,
      },
      andereNummer,
    );
    if (vielleichtGeloescht) e.hinweise.push('Im Bestand steht kein Pflichtenheft – vielleicht wurde es hier gelöscht.');
    return e;
  };

  // Je Projekt
  const { zeilen, geloeschteLaeufe } = eintraegeVergleichen(bestand, s, (art, id) => vermerke.has(`${art}:${id}`), loeschungen.laeufe);
  const eintraege = new Map(zeilen.map((x) => [x.id, x]));
  const zeilenVon = new Map<ID, EintragsZeile[]>();
  for (const x of zeilen) {
    const pid = (x.sicherung ?? x.bestand)!.oben.projectId;
    zeilenVon.set(pid, [...(zeilenVon.get(pid) ?? []), x]);
  }
  /** Was die Sicherung gelöscht hat und sonst keine Zeile hätte: Pläne eines Verzeichnisses, das beide führen, und Planläufe. */
  const dortGeloeschtes = (pid: ID, andere: boolean): AbgleichElement[] => {
    const docs = new Map(bestand.documents.map((d) => [d.id, d]));
    const runs = new Map(bestand.runs.map((r) => [r.id, r]));
    return [...loeschungen.zeilen.values()].flatMap(({ art, id }) => {
      const x = art === 'lauf' ? runs.get(id) : art === 'eintrag' && !eintraege.has(id) ? docs.get(id) : undefined;
      if (x?.projectId !== pid) return [];
      const bezeichnung = 'steps' in x ? laufName(x) : eintragName(x);
      return [
        element(
          { art, id, projectId: pid, bezeichnung, bestand: true, sicherung: false, unterschiede: [], zuletztBestand: null, zuletztSicherung: null },
          andere,
        ),
      ];
    });
  };
  /** Wer im Bestand welche Funktion ausfüllt. */
  const besetzt = new Map(bestand.contacts.flatMap((c) => c.zuordnungen.map((zu) => [zu.roleId, c] as const)));
  const projektIds = [...new Set([...bestand.projects.map((p) => p.id), ...s.projects.map((p) => p.id)])];
  const projekte: AbgleichProjekt[] = [];
  for (const pid of projektIds) {
    const bp = bestand.projects.find((p) => p.id === pid);
    const sp = s.projects.find((p) => p.id === pid);
    const p = (sp ?? bp)!;
    const andere = !!bp && !!sp && norm(bp.nummer) !== norm(sp.nummer);
    const freieTage = bp && sp ? freieTageAenderung(bp, sp) : '';
    const projekt = element(
      {
        art: 'projekt',
        id: pid,
        projectId: pid,
        bezeichnung: [p.nummer, p.name].filter(Boolean).join(' '),
        zusatz: 'Projektdaten',
        bestand: !!bp,
        sicherung: !!sp,
        unterschiede: bp && sp ? feldUnterschiede(formProjekt(bp), formProjekt(sp), klartext) : [],
        zuletztBestand: bp?.geaendertAm ?? null,
        zuletztSicherung: sp?.geaendertAm ?? null,
        warnungen: freieTage ? [`${freieTage} – verschiebt offene Termine.`] : [],
        // Den Zeitpunkt setzt auch das Pflichtenheft – er sagt nicht, wessen Projektdaten jünger sind
        zurueck: null,
      },
      andere,
    );
    const eintrag: AbgleichProjekt = {
      projectId: pid,
      bezeichnung: projekt.bezeichnung,
      projekt,
      andereNummer: andere ? { bestand: bp!.nummer, sicherung: sp!.nummer } : null,
      gruppen: [],
    };
    projekte.push(eintrag);
    if (!sp) continue; // Nur im Bestand: bleibt unverändert

    const imProjekt = <T extends { projectId: ID | null }>(x: T) => x.projectId === pid;
    const funktionen = liste(
      'funktion',
      bestand.roles.filter(imProjekt),
      s.roles.filter(imProjekt),
      formFunktion,
      funktionsName,
      () => pid,
      andere,
    );
    for (const e of funktionen) {
      if (e.zustand !== 'nur_bestand' && sicherungRoh.roles.some((r) => ueberName(r, z.funktion, e.id))) {
        e.hinweise.push('über Name und Gewerk zugeordnet');
      }
    }
    const kontakte = liste(
      'kontakt',
      bestand.contacts.filter((c) => imProjekt(c) && !c.eigen),
      s.contacts.filter(imProjekt),
      formKontakt,
      (c) => [kontaktName(c), c.vorname || c.nachname ? c.firma : ''].filter(Boolean).join(', ') || 'Ohne Namen',
      () => pid,
      andere,
    );
    for (const e of kontakte) {
      // Eine Funktion hat genau eine Person (`einePersonJeFunktion`): Was nimmt diese hier wem weg?
      const neu = e.waehlbar ? s.contacts.find((c) => c.id === e.id) : undefined;
      for (const zu of neu?.zuordnungen ?? []) {
        const bisher = besetzt.get(zu.roleId);
        const funktion = bestand.roles.find((r) => r.id === zu.roleId);
        if (!bisher || bisher.eigen || !funktion || bisher.id === e.id) continue;
        e.hinweise.push(`übernimmt ${funktionsName(funktion)} von ${kontaktName(bisher)}`);
        e.vorbelegt = false;
      }
    }
    const workflows = liste(
      'workflow',
      bestand.templates.filter(imProjekt),
      s.templates.filter(imProjekt),
      formWorkflow,
      (t) => t.name,
      () => pid,
      andere,
    );

    const eintragsZeilen = (zeilenVon.get(pid) ?? [])
      .map((x) => {
        const { id } = x;
        const be = x.bestand;
        const teil = (x.sicherung ?? be)!;
        const e = element(
          {
            art: 'eintrag',
            id,
            projectId: pid,
            bezeichnung: eintragName(teil.oben),
            zusatz: einheitZusatz(teil),
            bestand: !!be && x.schonHier === 0,
            sicherung: !!x.sicherung,
            unterschiede: x.unterschiede,
            zuletztBestand: einheitZuletzt(be),
            zuletztSicherung: x.zuletztSicherung,
            warnungen: x.warnungen,
            zurueck: x.zurueck,
            vorwaehlen: x.schonHier === 0,
          },
          andere,
        );
        if (x.schonHier) e.hinweise.push(`Enthält ${anzahl(x.schonHier, 'Plan, den', 'Pläne, die')} der Bestand schon führt.`);
        if (x.enden && e.waehlbar) {
          e.hinweise.push(
            `Bei Übernahme ${x.enden === 1 ? 'endet 1 Planlauf' : `enden ${x.enden} Planläufe`} des Bestands als „durch Sicherung ersetzt“.`,
          );
        }
        // Vermutlich dasselbe: zusammengeführt (Kennung des Bestands) oder getrennt (Kennung der Sicherung)
        const sid = z.vermutlich.get(id);
        if (sid !== undefined && !getrennt.has(sid)) {
          e.vermutlichDasselbe = {
            sicherungId: sid,
            bestandId: id,
            bestandBezeichnung: be ? eintragName(be.oben) : e.bezeichnung,
            getrennt: false,
          };
          e.vorbelegt = false;
          e.hinweise.push('Vermutlich derselbe Eintrag wie im Bestand – gleiche Codierung, andere Kennung.');
        }
        for (const [bid, sidG] of z.vermutlich) {
          if (sidG === id && getrennt.has(sidG)) {
            const bOben = bestand.documents.find((d) => d.id === bid);
            const bezeichnung = bOben ? eintragName(bOben) : e.bezeichnung;
            e.vermutlichDasselbe = { sicherungId: id, bestandId: bid, bestandBezeichnung: bezeichnung, getrennt: true };
          }
        }
        return e;
      })
      .concat(
        // Hier gelöschte Planläufe, deren Eintrag blieb: nur über die eigene Zeile zurück
        geloeschteLaeufe
          .filter((r) => r.projectId === pid)
          .map((r) => {
            const e = element(
              {
                art: 'lauf',
                id: r.id,
                projectId: pid,
                bezeichnung: laufName(r),
                bestand: false,
                sicherung: true,
                unterschiede: [],
                zuletztBestand: null,
                zuletztSicherung: laufZuletzt(r),
              },
              andere,
            );
            if (bestand.runs.some((x) => x.documentId === r.documentId && istAktuellerLauf(x))) {
              e.hinweise.push('Der Eintrag hat inzwischen einen anderen Planlauf – dieser kommt als beendeter zurück.');
            }
            return e;
          }),
        dortGeloeschtes(pid, andere),
      )
      .sort((a, c) => a.bezeichnung.localeCompare(c.bezeichnung, 'de'));

    eintrag.gruppen = [
      { titel: 'Pflichtenheft', elemente: bp && (bp.pflichtenheft || sp.pflichtenheft) ? [pflichtenheftElement(bp, sp, andere)] : [] },
      { titel: 'Funktionen', elemente: funktionen },
      { titel: 'Kontakte', elemente: kontakte },
      { titel: 'Workflows', elemente: workflows },
      { titel: 'Einträge', elemente: eintragsZeilen },
    ];
  }

  // Abhängigkeiten aus der Tabelle der Verweisfelder
  const sEinheitVonDoc = new Map<ID, ID>();
  for (const x of zeilen) for (const d of x.sicherung?.docs ?? []) sEinheitVonDoc.set(d.id, x.id);
  const zielSchluessel = (ziel: VerweisZiel, id: ID) =>
    schluessel(ZIEL_ART[ziel], ziel === 'eintrag' ? (sEinheitVonDoc.get(id) ?? id) : id);
  const genannt = gewerkNennungen(bestand);
  function verweise<T extends { id: ID }>(e: AbgleichElement, felder: Verweisfeld<T>[], objekte: T[]) {
    for (const o of objekte) {
      for (const f of felder) {
        // „leeren“: fehlt das Ziel, wird der Verweis geleert – keine Abhängigkeit
        if (f.regel === 'leeren') continue;
        for (const wert of f.werte(o)) {
          if (!wert) continue;
          const k = zielSchluessel(f.ziel, wert);
          const ziel = elemente[k];
          if (!ziel || ziel === e) continue;
          const zurueck =
            ziel.zustand === 'geloescht' &&
            f.regel === 'pflicht' &&
            (e.zustand === 'geloescht' || (f.ziel === 'gewerk' && !genannt.has(`${o.id}|${wert}`)));
          if ((ziel.zustand === 'neu' || zurueck) && !e.abhaengigkeiten.includes(k)) e.abhaengigkeiten.push(k);
        }
      }
    }
  }
  for (const e of Object.values(elemente)) {
    if (e.zustand === 'nur_bestand' || e.zustand === 'gleich') continue;
    if (e.zustand === 'sicherung_geloescht') {
      // Pläne, die das gelöschte Verzeichnis dort überlebt haben, tragen ihren eigenen Planlauf – sonst bekämen sie hier einen anderen
      if (e.art !== 'eintrag') continue;
      for (const d of bestand.documents) {
        const k = schluessel('eintrag', d.id);
        if (d.parentId === e.id && elemente[k]?.zustand === 'geaendert' && !hatEigenenPlanlauf(d, bestand.documents)) e.abhaengigkeiten.push(k);
      }
      continue;
    }
    if (e.art === 'standardFunktion')
      verweise(
        e,
        VERWEISFELDER.standardFunktion,
        s.standardRollen.filter((r) => r.id === e.id),
      );
    if (e.art === 'funktion')
      verweise(
        e,
        VERWEISFELDER.funktion,
        s.roles.filter((r) => r.id === e.id),
      );
    if (e.art === 'kontakt')
      verweise(
        e,
        VERWEISFELDER.kontakt,
        s.contacts.filter((c) => c.id === e.id),
      );
    if (e.art === 'workflow')
      verweise(
        e,
        VERWEISFELDER.workflow,
        s.templates.filter((t) => t.id === e.id),
      );
    if (e.art === 'pflichtenheft')
      verweise(
        e,
        VERWEISFELDER.pflichtenheft,
        s.projects.filter((p) => p.id === e.id),
      );
    if (e.art === 'lauf')
      verweise(
        e,
        VERWEISFELDER.lauf,
        geloeschteLaeufe.filter((r) => r.id === e.id),
      );
    if (e.art === 'eintrag') {
      const einheit = eintraege.get(e.id)?.sicherung;
      if (!einheit) continue;
      verweise(e, VERWEISFELDER.eintrag, einheit.docs);
      verweise(e, VERWEISFELDER.lauf, einheit.runs);
    }
  }

  for (const [id, gewerk] of loeschungen.mitGewerk) {
    const e = elemente[schluessel('funktion', id)] ?? elemente[schluessel('standardFunktion', id)];
    e?.hinweise.push(`Gehört zum Gewerk ${gewerk}, das in der Sicherung gelöscht ist.`);
  }

  const alle = Object.values(elemente);
  return {
    abgleich: {
      global,
      projekte,
      elemente,
      unterschiede: alle.filter((e) => e.waehlbar).length,
      nurBestand: alle.filter((e) => e.zustand === 'nur_bestand').length,
    },
    sicherung: s,
    abgebildet,
    eintraege,
    loeschungen,
    dortGeloescht,
  };
}

/**
 * Vergleicht den Bestand mit einer Sicherung. `getrennt`: Einträge der
 * Sicherung (Kennung), die trotz gleicher Codierung nicht mit dem Eintrag im
 * Bestand zusammengeführt werden.
 */
export function abgleichErmitteln(bestand: AppData, sicherung: AppData, getrennt: ID[] = []): Abgleich {
  return ermitteln(bestand, sicherung, new Set(getrennt)).abgleich;
}

/** Vorbelegte Auswahl eines Abgleichs. */
export function vorbelegung(abgleich: Abgleich): string[] {
  return Object.values(abgleich.elemente)
    .filter((e) => e.waehlbar && e.vorbelegt)
    .map((e) => e.schluessel);
}

/** Die Auswahl samt aller Abhängigkeiten (nur wählbare Elemente). */
export function mitAbhaengigkeiten(abgleich: Abgleich, gewaehlt: Iterable<string>): Set<string> {
  const ergebnis = new Set<string>();
  const offen = [...gewaehlt];
  while (offen.length) {
    const k = offen.pop()!;
    const e = abgleich.elemente[k];
    if (!e || !e.waehlbar || ergebnis.has(k)) continue;
    ergebnis.add(k);
    offen.push(...e.abhaengigkeiten);
  }
  return ergebnis;
}

/* ------------------------------------------------------------------ */
/* Übernehmen                                                          */
/* ------------------------------------------------------------------ */

/** Das Pflichtenheft eines kopierten Projekts – Workflows und Kontakte unter ihren neuen Kennungen, auch im Stand der Ausgaben. */
function pflichtenheftKopieren(ph: Pflichtenheft, ids: ReadonlyMap<ID, ID>): Pflichtenheft {
  const neu = (id: ID) => ids.get(id) ?? id;
  // `wf:<Workflow>` und `ap:<Abschnitt>|<Kontakt>` (`pflichtenheftStand`) – steht dort eine Funktion, bleibt sie
  const schluesselNeu = (k: string) => k.replace(/^(wf:|ap:.*\|)(.+)$/, (_, vorn: string, id: string) => vorn + neu(id));
  const stand = <S extends Pflichtenheft['stand'] | undefined>(x: S): S =>
    x ? (Object.fromEntries(Object.entries(x).map(([k, w]) => [schluesselNeu(k), w])) as S) : x;
  return {
    ...ph,
    workflows: ph.workflows.map((w) => ({ ...w, workflowId: neu(w.workflowId) })),
    abschnitte: ph.abschnitte.map((a) => (a.kontaktIds.length ? { ...a, kontaktIds: a.kontaktIds.map(neu) } : a)),
    stand: stand(ph.stand),
    ausgaben: ph.ausgaben.map((a) => (a.standVorher ? { ...a, standVorher: stand(a.standVorher) } : a)),
  };
}

/** Übernimmt ein Projekt der Sicherung samt Inhalt mit neuen Kennungen. */
function projektKopieren(d: AppData, sicherung: AppData, pid: ID, neueId: (prefix: string) => ID, v: Vermerk): AppData {
  const p = sicherung.projects.find((x) => x.id === pid);
  if (!p) return d;
  const ids = new Map<ID, ID>();
  const neu = (alt: ID, prefix: string) => {
    const id = neueId(prefix);
    ids.set(alt, id);
    return id;
  };
  const projektId = neueId('prj');
  const imProjekt = <T extends { projectId: ID | null }>(x: T) => x.projectId === pid;
  const roles = sicherung.roles.filter(imProjekt).map((r) => ({ ...r, id: neu(r.id, 'rol'), projectId: projektId }));
  const contacts = sicherung.contacts
    .filter((c) => imProjekt(c) && !c.eigen)
    .map((c) => ({ ...c, id: neu(c.id, 'con'), projectId: projektId }))
    .map((c) => ({ ...c, zuordnungen: c.zuordnungen.map((z) => ({ ...z, roleId: ids.get(z.roleId) ?? z.roleId })) }));
  const templates = sicherung.templates.filter(imProjekt).map((t) => ({ ...t, id: neu(t.id, 'tpl'), projectId: projektId }));
  const docs = sicherung.documents.filter(imProjekt);
  for (const x of docs) neu(x.id, 'doc');
  const documents = docs.map((x) => ({
    ...x,
    id: ids.get(x.id)!,
    projectId: projektId,
    parentId: x.parentId ? (ids.get(x.parentId) ?? null) : null,
    paketId: x.paketId ? (ids.get(x.paketId) ?? null) : null,
  }));
  // Eigene und unbekannte Kontakte: ohne Verweis (der Name bleibt in Historie und Erinnerungen)
  const kontakt = (id: ID | null) => (id === null ? null : (ids.get(id) ?? null));
  const runs = sicherung.runs.filter(imProjekt).map((r) => ({
    ...r,
    id: neueId('run'),
    projectId: projektId,
    documentId: ids.get(r.documentId) ?? r.documentId,
    templateId: r.templateId ? (ids.get(r.templateId) ?? r.templateId) : null,
    steps: r.steps.map((s) => ({
      ...s,
      contactId: kontakt(s.contactId),
      historie: s.historie.map((h) => ({ ...h, contactId: kontakt(h.contactId) })),
      erinnerungen: s.erinnerungen.map((e) => ({ ...e, contactId: kontakt(e.contactId) })),
    })),
    protokoll: [...r.protokoll, protokollEintrag(v, `Aus ${v.quelle} übernommen (als Kopie des Projekts)`)],
  }));
  return {
    ...d,
    projects: [...d.projects, { ...p, id: projektId, ...(p.pflichtenheft ? { pflichtenheft: pflichtenheftKopieren(p.pflichtenheft, ids) } : {}) }],
    roles: [...d.roles, ...roles],
    contacts: [...d.contacts, ...contacts],
    templates: [...d.templates, ...templates],
    documents: [...d.documents, ...documents],
    runs: [...d.runs, ...runs],
  };
}

/**
 * Wer welches Gewerk nennt: Funktionen, Zuordnungen und Einträge eines Bestands,
 * als „Kennung|Gewerk“ → Gewerk. An der Kennung ist zu erkennen, was ein
 * Abgleich neu hereinbringt.
 */
function gewerkNennungen(d: Pick<AppData, 'roles' | 'standardRollen' | 'contacts' | 'documents'>): Map<string, string> {
  const nennungen = new Map<string, string>();
  const merken = (id: ID, g: string | null | undefined) => {
    if (g && g.trim() !== '') nennungen.set(`${id}|${g}`, g);
  };
  for (const r of d.roles) merken(r.id, r.gewerk);
  for (const r of d.standardRollen) merken(r.id, r.gewerk);
  for (const c of d.contacts) for (const z of c.zuordnungen) merken(c.id, z.gewerk);
  for (const x of d.documents) merken(x.id, x.gewerk);
  return nennungen;
}

/**
 * Verweise ohne Ziel leeren (Regel „leeren“/„mitnehmen“) und fehlende Gewerke
 * ergänzen – nur solche, die mit dem Abgleich hereinkommen. Ein Gewerk, das der
 * Bestand `vorher` schon ohne Listeneintrag führte, wurde dort gelöscht (seine
 * Einträge tragen es weiter als Angabe) und kommt nicht von selbst zurück –
 * wohl aber, wenn etwas Hereingekommenes es nennt: Ein als Kopie übernommenes
 * Projekt bringt Funktionen und Einträge mit diesem Gewerk mit, und eine
 * Funktion mit einem Gewerk außerhalb der Liste lässt sich nicht pflegen.
 * Führt auch die Sicherung (`dort`) das Gewerk nicht, ist es an einem Eintrag
 * nur noch eine Angabe und kommt mit ihm nicht wieder.
 */
function verweiseBereinigen(d: AppData, beruehrteLaeufe: ReadonlySet<ID>, vorher: AppData, dort: Pick<AppData, 'gewerke'>): AppData {
  const vorlagen = new Set(d.emailVorlagen.map((x) => x.id));
  const workflows = new Set(d.templates.map((x) => x.id));
  const docs = new Set(d.documents.map((x) => x.id));
  const kontakte = new Set(d.contacts.map((x) => x.id));
  const rollen = new Set(d.roles.map((x) => x.id));
  // E-Mail-Regeln ohne ihre Vorlage: fortan mit der zur Lage passenden Vorlage
  const mail = <T extends { mails: MailRegel[]; antworten: Antwort[] }>(s: T): T =>
    vorlagenAendern(s, (r) => (r.vorlageId && !vorlagen.has(r.vorlageId) ? null : r.vorlageId));

  const templates = d.templates.map((t) => {
    const steps = t.steps.map(mail);
    return steps.some((s, i) => s !== t.steps[i]) ? { ...t, steps } : t;
  });
  const runs = d.runs.map((r) => {
    if (!beruehrteLaeufe.has(r.id)) return r;
    const offen = (s: PlanRun['steps'][number]) => s.status === 'offen' || s.status === 'laufend';
    const steps = r.steps.map((s) => {
      let x = mail(s);
      // Offene Schritte ohne Ziel: die Zuständigkeit zieht der Store aus der Besetzung nach
      if (x.contactId && !kontakte.has(x.contactId) && offen(x)) x = { ...x, contactId: null, contactManuell: false };
      return x;
    });
    const templateId = r.templateId && !workflows.has(r.templateId) ? null : r.templateId;
    return steps.some((s, i) => s !== r.steps[i]) || templateId !== r.templateId ? { ...r, steps, templateId } : r;
  });
  const documents = d.documents.map((x) => (x.paketId && !docs.has(x.paketId) ? { ...x, paketId: null } : x));
  const contacts = d.contacts.map((c) =>
    c.zuordnungen.some((z) => !rollen.has(z.roleId))
      ? { ...c, zuordnungen: c.zuordnungen.filter((z) => rollen.has(z.roleId)) }
      : c,
  );
  const frueher = gewerkNennungen(vorher);
  const schonOhne = new Set([...frueher.values()].filter((g) => !vorher.gewerke.includes(g)));
  const jetzt = gewerkNennungen({ roles: d.roles, standardRollen: d.standardRollen, contacts, documents });
  // Hereingekommen ist, was vorher niemand mit dieser Kennung nannte (neue Kennung oder neu gesetztes Gewerk)
  const hereingekommen = new Set([...jetzt].filter(([nennung]) => !frueher.has(nennung)).map(([, g]) => g));
  const gefuehrt = new Set([...dort.gewerke, ...[...d.roles, ...d.standardRollen].map((r) => r.gewerk)]);
  const fehlend = [...new Set(jetzt.values())].filter(
    (g) => !d.gewerke.includes(g) && gefuehrt.has(g) && (!schonOhne.has(g) || hereingekommen.has(g)),
  );
  return {
    ...d,
    templates,
    runs,
    documents,
    contacts,
    gewerke: fehlend.length ? [...d.gewerke, ...fehlend] : d.gewerke,
  };
}

/** Eine zurückgeholte Funktion kommt mit ihrer Person, ein Planpaket mit seinen Einträgen – beides zeigt der Vergleich nicht eigens (`verweiseAngleichen`). */
function mitZurueckgeholten(d: AppData, dort: AppData, zurueck: ReadonlySet<string>): AppData {
  if (zurueck.size === 0) return d;
  const contacts = new Map(dort.contacts.map((c) => [c.id, c]));
  const documents = new Map(dort.documents.map((x) => [x.id, x]));
  return {
    ...d,
    contacts: gleicheListe(d.contacts, (c) => {
      const dazu = (contacts.get(c.id)?.zuordnungen ?? []).filter(
        (z) => zurueck.has(`funktion:${z.roleId}`) && !c.zuordnungen.some((x) => x.roleId === z.roleId),
      );
      return dazu.length ? { ...c, zuordnungen: [...c.zuordnungen, ...dazu] } : c;
    }),
    documents: gleicheListe(d.documents, (x) => {
      const paketId = documents.get(x.id)?.paketId;
      return x.paketId === null && paketId && zurueck.has(`eintrag:${paketId}`) ? { ...x, paketId } : x;
    }),
  };
}

/** Die Personen je Funktion eines Projekts. */
function personenJeFunktion(d: Pick<AppData, 'contacts'>): Map<ID, Contact[]> {
  const m = new Map<ID, Contact[]>();
  for (const c of d.contacts) {
    for (const id of new Set(c.zuordnungen.map((z) => z.roleId))) m.set(id, [...(m.get(id) ?? []), c]);
  }
  return m;
}

/**
 * Eine Funktion hat genau eine Person (wie `funktionBesetzen`): Bringt der
 * Abgleich eine zweite, behält die ausdrücklich gewählte (`gewaehlt`) die
 * Funktion; kam sie nur als Abhängigkeit mit, behält sie die Person des
 * Bestands. Der eigene Kontakt gibt seine Funktion nie ab
 * (`eigeneKontakteSichern`). Den anderen wird nur diese eine Zuordnung genommen.
 * Was im Bestand schon doppelt besetzt war, bleibt, solange nichts hinzukommt.
 */
function einePersonJeFunktion(vorher: AppData, d: AppData, gewaehlt: ReadonlySet<ID>): { daten: AppData; neuBesetzt: number } {
  const bisher = personenJeFunktion(vorher);
  const verliert = new Map<ID, Set<ID>>();
  let neuBesetzt = 0;
  for (const [roleId, personen] of personenJeFunktion(d)) {
    const vorige = new Set((bisher.get(roleId) ?? []).map((c) => c.id));
    const neue = personen.filter((c) => !vorige.has(c.id));
    if (neue.length === 0) continue;
    const behaelt =
      personen.find((c) => c.eigen) ??
      neue.find((c) => gewaehlt.has(c.id)) ??
      personen.find((c) => vorige.has(c.id)) ??
      personen[0];
    if (vorige.size > 0 && !vorige.has(behaelt.id)) neuBesetzt++;
    for (const c of personen) {
      if (c.id !== behaelt.id) verliert.set(c.id, (verliert.get(c.id) ?? new Set<ID>()).add(roleId));
    }
  }
  if (verliert.size === 0) return { daten: d, neuBesetzt };
  return {
    daten: {
      ...d,
      contacts: d.contacts.map((c) => {
        const ab = verliert.get(c.id);
        return ab ? { ...c, zuordnungen: c.zuordnungen.filter((z) => !ab.has(z.roleId)) } : c;
      }),
    },
    neuBesetzt,
  };
}

/**
 * Verstöße gegen die Konsistenz: fehlende Verweise, mehr als eine Person je
 * Funktion und mehr als ein nicht abgebrochener Lauf je Eintrag mit eigenem
 * Planlauf bzw. ein laufender Lauf an einem mitlaufenden Plan.
 */
export function konsistenzVerstoesse(d: AppData): string[] {
  const fehler: string[] = [];
  const projekte = new Set(d.projects.map((p) => p.id));
  const docs = new Map(d.documents.map((x) => [x.id, x]));
  const rollen = new Set(d.roles.map((r) => r.id));
  for (const r of d.roles) if (!projekte.has(r.projectId)) fehler.push(`Funktion „${funktionsName(r)}“: Projekt fehlt`);
  for (const c of d.contacts) {
    if (!projekte.has(c.projectId)) fehler.push(`Kontakt „${kontaktName(c)}“: Projekt fehlt`);
    if (c.zuordnungen.some((z) => !rollen.has(z.roleId))) fehler.push(`Kontakt „${kontaktName(c)}“: Funktion fehlt`);
  }
  const personen = personenJeFunktion(d);
  for (const r of d.roles) if ((personen.get(r.id)?.length ?? 0) > 1) fehler.push(`Funktion „${funktionsName(r)}“: mehr als eine Person`);
  for (const t of d.templates) if (t.projectId && !projekte.has(t.projectId)) fehler.push(`Workflow „${t.name}“: Projekt fehlt`);
  for (const x of d.documents) {
    if (!projekte.has(x.projectId)) fehler.push(`${eintragName(x)}: Projekt fehlt`);
    if (x.parentId && docs.get(x.parentId)?.kind !== 'verzeichnis') fehler.push(`${eintragName(x)}: Planverzeichnis fehlt`);
    if (x.paketId && docs.get(x.paketId)?.kind !== 'paket') fehler.push(`${eintragName(x)}: Planpaket fehlt`);
  }
  const laeufeJeEintrag = new Map<ID, PlanRun[]>();
  for (const r of d.runs) {
    if (!projekte.has(r.projectId)) fehler.push(`${laufName(r)}: Projekt fehlt`);
    if (!docs.has(r.documentId)) fehler.push(`${laufName(r)}: Eintrag fehlt`);
    if (istAktuellerLauf(r)) laeufeJeEintrag.set(r.documentId, [...(laeufeJeEintrag.get(r.documentId) ?? []), r]);
  }
  for (const [id, laeufe] of laeufeJeEintrag) {
    const x = docs.get(id);
    if (!x) continue;
    if (hatEigenenPlanlauf(x, d.documents)) {
      if (laeufe.length > 1) fehler.push(`${eintragName(x)}: mehr als ein aktueller Planlauf`);
    } else if (laeufe.some((r) => r.status === 'laufend')) {
      fehler.push(`${eintragName(x)}: laufender Planlauf, obwohl der Eintrag keinen eigenen Planlauf hat`);
    }
  }
  return fehler;
}

/**
 * Übernimmt die gewählten Elemente der Sicherung in den Bestand. Liefert bei
 * einem Verstoß gegen die Konsistenz (nur neue Verstöße zählen) nichts
 * Übernommenes, sondern die Meldungen. `archiviert` sind die im Bereich
 * archivierten Projekte: Ob neue und kopierte Projekte ihren Stern behalten,
 * richtet sich nach dem Bestand vorher (`neuesProjektMarkieren`) – sonst
 * blendete er die übrigen aus.
 */
export function abgleichAnwenden(
  bestand: AppData,
  sicherungRoh: AppData,
  auswahl: AbgleichAuswahl,
  neueId: (prefix: string) => ID,
  archiviert: Set<ID>,
): AbgleichErgebnis {
  const kopien = new Set(auswahl.kopien ?? []);
  const { abgleich, sicherung: s, abgebildet, eintraege, loeschungen, dortGeloescht } = ermitteln(
    bestand,
    sicherungRoh,
    new Set(auswahl.getrennt ?? []),
  );
  const v: Vermerk = {
    zeitpunkt: auswahl.zeitpunkt,
    bearbeiter: auswahl.bearbeiter,
    heute: auswahl.heute,
    quelle: auswahl.quelle,
  };
  const ausKopie = (k: string) => {
    const e = abgleich.elemente[k];
    return !!e && e.projectId !== null && kopien.has(e.projectId);
  };
  const direkt = new Set(auswahl.elemente.filter((k) => abgleich.elemente[k]?.waehlbar && !ausKopie(k)));
  const gewaehlt = [...mitAbhaengigkeiten(abgleich, direkt)].filter((k) => !ausKopie(k));

  let d: AppData = { ...bestand, geloescht: bestand.geloescht ?? [] };
  const finde = <T extends { id: ID }>(liste: T[], id: ID) => liste.filter((x) => x.id === id);
  let beendet = 0;
  const beruehrteLaeufe = new Set<ID>();
  for (const k of gewaehlt) {
    const e = abgleich.elemente[k];
    if (e.zustand === 'sicherung_geloescht') continue;
    switch (e.art) {
      case 'gewerk':
        if (!d.gewerke.includes(e.id)) d = { ...d, gewerke: [...d.gewerke, e.id] };
        break;
      case 'standardFunktion':
        d = { ...d, standardRollen: einsetzen(d.standardRollen, finde(s.standardRollen, e.id)) };
        break;
      case 'emailVorlage':
        d = { ...d, emailVorlagen: einsetzen(d.emailVorlagen, finde(s.emailVorlagen, e.id)) };
        break;
      case 'workflow': {
        // Gleicher Ablauf: Der Bestand weiß, seit wann – eine ältere Sicherung kennt nur `geaendertAm`
        const alt = d.templates.find((t) => t.id === e.id);
        const neu = finde(s.templates, e.id).map((t) => (alt ? mitAblaufStand(alt, t, t.ablaufGeaendertAm) : t));
        d = { ...d, templates: einsetzen(d.templates, neu) };
        break;
      }
      case 'projekt': {
        // Die Markierung („meine Projekte“) bleibt eine Sache dieses Browsers; das Pflichtenheft hat seine eigene
        // Zeile (deshalb `d`, nicht `bestand`: sie kann schon übernommen sein), gemerkte Spalten der Importe bleiben
        const alt = d.projects.find((p) => p.id === e.id);
        const neu = finde(s.projects, e.id).map((p): Project => {
          if (!alt) return p;
          const { pflichtenheft: _dort, ...rest } = p;
          return {
            ...rest,
            markiert: alt.markiert,
            importSpalten: alt.importSpalten ?? p.importSpalten,
            ...(alt.pflichtenheft ? { pflichtenheft: alt.pflichtenheft } : {}),
          };
        });
        d = { ...d, projects: einsetzen(d.projects, neu) };
        break;
      }
      case 'pflichtenheft': {
        const pflichtenheft = s.projects.find((p) => p.id === e.id)?.pflichtenheft;
        d = { ...d, projects: d.projects.map((p) => (p.id === e.id && pflichtenheft ? { ...p, pflichtenheft } : p)) };
        break;
      }
      case 'funktion':
        d = { ...d, roles: einsetzen(d.roles, finde(s.roles, e.id)) };
        break;
      case 'kontakt':
        d = { ...d, contacts: einsetzen(d.contacts, finde(s.contacts, e.id)) };
        break;
      case 'eintrag': {
        const { bestand: be, sicherung: se } = eintraege.get(e.id) ?? {};
        if (!se) break;
        const r = einheitUebernehmen(d, be, se, v, loeschungen.laeufe);
        d = r.daten;
        beendet += r.beendet;
        for (const run of se.runs) beruehrteLaeufe.add(run.id);
        break;
      }
      case 'lauf':
        break;
    }
  }
  // Gelöschte Planläufe zuletzt: Ob ihr Eintrag inzwischen einen anderen hat, steht erst jetzt fest
  for (const k of gewaehlt) {
    const e = abgleich.elemente[k];
    if (e.art !== 'lauf' || e.zustand !== 'geloescht') continue;
    for (const lauf of finde(s.runs, e.id)) d = laufZurueckholen(d, lauf, v);
    beruehrteLaeufe.add(e.id);
  }
  d = mitZurueckgeholten(d, abgebildet, new Set(gewaehlt.filter((k) => abgleich.elemente[k].zustand === 'geloescht')));
  for (const pid of kopien) {
    const vorher = new Set(d.runs.map((r) => r.id));
    d = projektKopieren(d, sicherungRoh, pid, neueId, v);
    for (const r of d.runs) if (!vorher.has(r.id)) beruehrteLaeufe.add(r.id);
  }
  // Der Stern der mitgebrachten Projekte; ohne ihn bekommen sie den eigenen Kontakt wie beim Übernehmen aus dem Register
  if (!neuesProjektMarkieren(bestand.projects, archiviert)) {
    const vorher = new Set(bestand.projects.map((p) => p.id));
    for (const p of d.projects) {
      if (!p.markiert || vorher.has(p.id)) continue;
      const ohneStern = { ...p, markiert: false };
      d = mitEigenemKontakt({ ...d, projects: d.projects.map((x) => (x === p ? ohneStern : x)) }, ohneStern, neueId);
    }
  }
  d = verweiseBereinigen(d, beruehrteLaeufe, bestand, s);
  const besetzung = einePersonJeFunktion(
    bestand,
    d,
    new Set([...direkt].flatMap((k) => (abgleich.elemente[k].art === 'kontakt' ? [abgleich.elemente[k].id] : []))),
  );
  d = besetzung.daten;

  // Dort Gelöschtes zuletzt – was von dort kommt, ist dann schon da (etwa die neue Person vor der gelöschten)
  const zuLoeschen = gewaehlt.flatMap((k) => (abgleich.elemente[k].zustand === 'sicherung_geloescht' ? [loeschungen.zeilen.get(k)!] : []));
  d = loeschungenUebernehmen(d, zuLoeschen, dortGeloescht, neueId, auswahl);

  // Wieder vorhandene Elemente verlieren ihren Löschvermerk
  const vorhanden = new Set<string>([
    ...d.projects.map((x) => `projekt:${x.id}`),
    ...d.documents.map((x) => `eintrag:${x.id}`),
    ...d.runs.map((x) => `lauf:${x.id}`),
    ...d.contacts.map((x) => `kontakt:${x.id}`),
    ...d.roles.map((x) => `funktion:${x.id}`),
    ...d.standardRollen.map((x) => `funktion:${x.id}`),
    ...d.templates.map((x) => `workflow:${x.id}`),
    ...d.gewerke.map((x) => `gewerk:${x}`),
    ...d.emailVorlagen.map((x) => `emailVorlage:${x.id}`),
  ]);
  if (d.geloescht.some((x) => vorhanden.has(`${x.art}:${x.id}`))) {
    d = { ...d, geloescht: d.geloescht.filter((x) => !vorhanden.has(`${x.art}:${x.id}`)) };
  }

  // Konsistenz: nur Verstöße, die der Abgleich neu hervorbringt
  const vorher = new Set(konsistenzVerstoesse(bestand));
  const fehler = [...new Set(konsistenzVerstoesse(d).filter((f) => !vorher.has(f)))];
  if (fehler.length) return { ok: false, fehler };
  return {
    ok: true,
    daten: d,
    uebernommen: gewaehlt.filter((k) => direkt.has(k)).length - zuLoeschen.length,
    geloescht: zuLoeschen.length,
    mitgenommen: gewaehlt.filter((k) => !direkt.has(k)).length,
    kopien: [...kopien].filter((pid) => sicherungRoh.projects.some((p) => p.id === pid)).length,
    beendet,
    neuBesetzt: besetzung.neuBesetzt,
  };
}
