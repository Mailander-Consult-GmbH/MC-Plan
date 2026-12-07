/**
 * Übersicht der Planläufe eines Projekts (Reiter „Planläufe“).
 *
 * Gliederung und Zeilenwerte folgen domain/uebersicht.ts – dieselben Regeln
 * gelten für den Export.
 * Einträge eines Planpakets stehen unter einer aufklappbaren Paketzeile; das
 * Paket selbst hat keinen Planlauf und darum auch keinen Erledigt-Haken.
 *
 * Mit `auswahl` erhält die Liste vorn eine Kästchen-Spalte: Lauf-Zeilen und
 * mitlaufende Pläne werden einzeln gewählt (Schlüssel wie `zeilenSchluessel`
 * im Export), Paket, „Ohne Planpaket“, Verzeichnisklammer und gebündeltes
 * Verzeichnis wählen ihren Inhalt (dreistufig), die Überschrift alle
 * angezeigten Einträge. Abgebrochene Läufe sind nicht wählbar.
 *
 * Unter der Bezeichnung eines laufenden Planlaufs steht „n Schritte ohne
 * Person“, solange offene Schritte niemanden haben (domain/besetzung.ts,
 * `schritteOhneZustaendige`) – ein Verweis auf den Reiter „Funktion“, wo die
 * Karte „Lücken der Zuständigkeit“ zur Besetzung führt.
 *
 * Stehen in parallelen Zweigen mehrere Schritte eines Laufs an, zeigt „Nächster
 * Schritt“ den führenden (frühestes Soll) mit „+n parallel“; Erinnern und der
 * Erledigt-Haken fragen dann nach dem Schritt. Der Haken (ErledigtButton) fragt
 * bei Entscheidungen außerdem die Antwort und in jedem Fall den Tag. Erinnert
 * wird nie die eigene Person (mailRegeln.anEigenePerson); an einem eigenen
 * Versandschritt bietet die E-Mail-Schaltfläche die Versandmail an.
 *
 * Mit `terminSpalten` zeigt die Liste vor „Status“ die gewählten Spalten zum
 * Terminrisiko (Freigabe und Ende voraussichtlich, Verzug ggü. Basis –
 * TerminSpalten.tsx); Paket- und Klammerzeilen fassen ihre Einträge zusammen.
 */
import { Fragment, useMemo, useRef, useState } from 'react';
import { abbruchHinweis } from '../domain/engine';
import { lueckeName, schritteOhneZustaendige } from '../domain/besetzung';
import { routeToHash } from '../lib/router';
import { formatDate } from '../../../shared/dates';
import { relativText, vorlaufVon } from '../domain/zaehlweise';
import {
  INDEX_LABEL,
  SCHRITT_EINGANG,
  hatEigenenPlanlauf,
  istAktuellerLauf,
  type PlanDocument,
  type PlanRun,
  type Project,
  type RunStep,
} from '../domain/types';
import {
  auswahlSchluessel,
  eintraegeVon,
  gliederungBilden,
  knotenBilden,
  laufAmpel,
  laufFortschritt,
  letzterAbgeschlossenerSchritt,
  paketStand as paketStandVon,
  paketVon as paketVonIn,
  statusWert,
  verzeichnisStand as verzeichnisStandVon,
  wartetAufEingang as wartetAufEingangVon,
  type Knoten,
  type UebersichtEintrag as Eintrag,
} from '../domain/uebersicht';
import './auswahl.css';
import { useStore } from '../store/store';
import { AmpelBadge, AngekuendigtBadge, DocKindIcon, RunStatusBadge } from './common';
import { BuendelnDialog } from './BuendelnDialog';
import { EmailDialog } from './EmailDialog';
import { SammelErinnern } from './SammelErinnern';
import { anEigenePerson, eigenerVersandschritt } from '../domain/mailRegeln';
import { ErledigtButton, useSchrittStatus } from './SchrittStatus';
import { ConfirmDialog, EmptyState, Progress, alsKlickZeile } from '../../../shared/ui';
import { useToast } from '../../../shared/toast';
import { Icon } from '../../../shared/icons';
import { AufklappMenue } from '../../../shared/menue';
import type { LaufTermine } from '../domain/nachweis';
import { TERMIN_SPALTEN, TerminZelle, terminSortWert, termineZusammenfassen, type TerminSpalte } from './TerminSpalten';

/** Spalten, nach denen sich die Liste sortieren lässt. */
export type SortFeld = 'titel' | 'gewerk' | 'stand' | 'schritt' | 'zustaendig' | 'fortschritt' | 'status' | TerminSpalte;

/**
 * Was die E-Mail-Schaltfläche einer Zeile anbietet: eine Erinnerung an die
 * Person eines anstehenden Schritts – nicht an die eigene – bzw. an einem
 * eigenen Versandschritt die Versandmail für diesen Lauf.
 */
type MailZiel = { art: 'erinnern'; step: RunStep } | { art: 'versand'; step: RunStep };

/** Spalten mit Filter in der Überschrift. */
export type FilterFeld = 'gewerk' | 'zustaendig' | 'status' | TerminSpalte;

/**
 * Filter, die in den Spaltenüberschriften angeboten werden. Gefiltert wird
 * außerhalb der Liste – hier steht nur die Bedienung.
 */
export interface SpaltenFilter {
  werte: Record<FilterFeld, string>;
  setzen: (feld: FilterFeld, wert: string) => void;
  optionen: Record<FilterFeld, { value: string; label: string }[]>;
}

/** Dringlichkeit als Zahl – überfällige Läufe stehen vorn. */
const STATUS_RANG: Record<string, number> = {
  ueberfaellig: 0,
  faellig: 1,
  geplant: 2,
  angekuendigt: 3,
  neutral: 4,
  abgeschlossen: 5,
  abgebrochen: 6,
};

export function PlanlaufListe({
  project,
  runs,
  alleRuns,
  ebene = 2,
  spaltenFilter,
  auswahl,
  onAuswahl,
  oeffneLauf,
  terminSpalten = [],
  termine,
  sortVorgabe,
}: {
  project: Project;
  /** Anzuzeigende Planläufe des Projekts. */
  runs: PlanRun[];
  /** Alle Läufe des Projekts – Grundlage für den Stand der Planpakete. */
  alleRuns?: PlanRun[];
  /**
   * Gliederungstiefe: 1 = nur die Planpakete, 2 = mit ihren Plänen und
   * Planverzeichnissen.
   */
  ebene?: 1 | 2;
  /** Auswahl je Spalte; ohne Angabe bleibt die Überschrift ohne Filter. */
  spaltenFilter?: SpaltenFilter;
  /**
   * Mehrfachauswahl: gewählte Schlüssel (Lauf-ID bzw. ID eines mitlaufenden
   * Plans). Ohne Angabe hat die Liste keine Kästchen-Spalte.
   */
  auswahl?: Set<string>;
  /** Wählt die Schlüssel aus (`true`) bzw. ab. */
  onAuswahl?: (ids: string[], gewaehlt: boolean) => void;
  oeffneLauf: (runId: string) => void;
  /** Gewählte Spalten zum Terminrisiko (vor „Status“). */
  terminSpalten?: TerminSpalte[];
  /** Termine je Lauf-ID (domain/nachweis.ts, laufTermineImProjekt) – Grundlage der Terminspalten. */
  termine?: Map<string, LaufTermine | null>;
  /** Sortierung von außen (Kachel der Übersicht); ein neuer Wert von `nr` setzt sie erneut. */
  sortVorgabe?: { feld: SortFeld; absteigend: boolean; nr: number };
}) {
  const { data, planHerausloesen } = useStore();
  const toast = useToast();
  const schrittStatus = useSchrittStatus();
  /** Plan, der aus dem laufenden Lauf seines Verzeichnisses herausgelöst werden soll. */
  const [herausloesen, setHerausloesen] = useState<{ plan: PlanDocument; lauf: PlanRun } | null>(null);
  /** Verzeichnis, dessen einzeln laufende Pläne wieder gebündelt werden sollen. */
  const [buendeln, setBuendeln] = useState<PlanDocument | null>(null);
  const [mail, setMail] = useState<{ run: PlanRun; step: RunStep } | null>(null);
  /** Lauf, für dessen eigenen Versandschritt die Versandmail vorbereitet wird. */
  const [versand, setVersand] = useState<string | null>(null);
  /**
   * Bietet die E-Mail-Schaltfläche mehreres an (parallele Schritte, Versandmail),
   * fragt ein kleines Menü danach (AufklappMenue am Knopf in `wahlKnopf`); der
   * Erledigt-Haken fragt selbst (ErledigtButton).
   */
  const [schrittWahl, setSchrittWahl] = useState<{
    run: PlanRun;
    ziele: MailZiel[];
  } | null>(null);
  const wahlKnopf = useRef<HTMLElement | null>(null);
  /** Paketzeilen, die von Hand abweichend auf- bzw. zugeklappt sind. */
  const [abweichend, setAbweichend] = useState<string[]>([]);
  /** Aufgeklappte Planverzeichnisse – zunächst sind alle zugeklappt. */
  const [offeneVerzeichnisse, setOffeneVerzeichnisse] = useState<string[]>([]);
  /** Die abgebrochenen Läufe am Ende der Liste sind zunächst zugeklappt. */
  const [verworfeneOffen, setVerworfeneOffen] = useState(false);
  /** Sortierung; ohne Angabe gilt die vorgegebene Reihenfolge. */
  const [gewaehltesSortFeld, setSortFeld] = useState<SortFeld | null>(sortVorgabe?.feld ?? null);
  const [absteigend, setAbsteigend] = useState(sortVorgabe?.absteigend ?? false);
  const [vorgabeNr, setVorgabeNr] = useState(sortVorgabe?.nr);
  if (sortVorgabe && sortVorgabe.nr !== vorgabeNr) {
    setVorgabeNr(sortVorgabe.nr);
    setSortFeld(sortVorgabe.feld);
    setAbsteigend(sortVorgabe.absteigend);
  }
  /** Eine ausgeblendete Terminspalte sortiert nicht mehr. */
  const sortFeld =
    gewaehltesSortFeld && TERMIN_SPALTEN.some((t) => t.id === gewaehltesSortFeld) && !terminSpalten.includes(gewaehltesSortFeld as TerminSpalte)
      ? null
      : gewaehltesSortFeld;
  /**
   * Spalte mit offener Filterauswahl; das Menü (AufklappMenue) hängt am
   * Filterknopf in `filterKnopf`.
   */
  const [filterOffen, setFilterOffen] = useState<FilterFeld | null>(null);
  const filterKnopf = useRef<HTMLElement | null>(null);
  const [zuletzt, setZuletzt] = useState(String(ebene));

  // Beim Umschalten der Gliederung gilt wieder die einheitliche Darstellung.
  if (zuletzt !== String(ebene)) {
    setZuletzt(String(ebene));
    setAbweichend([]);
    setOffeneVerzeichnisse([]);
  }

  /** Paketzeilen folgen der Ebene, einzelne Abweichungen stechen. */
  const istOffen = (id: string) => (ebene >= 2) !== abweichend.includes(id);

  const eintraege: Eintrag[] = eintraegeVon(data.documents, runs);

  // Offene Schritte ohne zuständige Person je laufendem Planlauf – neu gerechnet nur, wenn sich der Bestand ändert
  const ohnePerson = useMemo(
    () => schritteOhneZustaendige({ runs: data.runs, documents: data.documents, contacts: data.contacts, roles: data.roles }, project.id),
    [data.runs, data.documents, data.contacts, data.roles, project.id],
  );

  /** „n Schritte ohne Person“ unter der Bezeichnung – Verweis auf die Besetzung im Reiter „Funktion“. */
  const lueckenHinweis = (run: PlanRun, gewerk: string) => {
    const ohne = ohnePerson.get(run.id);
    if (!ohne) return null;
    const funktionen = [...new Set(ohne.map((o) => lueckeName({ roleName: o.step.roleName.trim(), gewerk: gewerk.trim() })))];
    return (
      <a
        className="small text-orange-text"
        href={routeToHash({ view: 'projekt', projectId: project.id, tab: 'rollen' })}
        title={`Ohne zuständige Person: ${funktionen.join(', ')} – zur Besetzung im Reiter „Funktion“`}
        onClick={(e) => {
          e.stopPropagation();
          // Ein Reiterwechsel behält die Scrollstelle – die Karte „Lücken der Zuständigkeit“ steht aber oben
          e.currentTarget.closest('.content')?.scrollTo(0, 0);
        }}
      >
        {ohne.length === 1 ? '1 Schritt ohne Person' : `${ohne.length} Schritte ohne Person`}
      </a>
    );
  };

  /** Maßgebliches Paket – bei Plänen eines Verzeichnisses dessen Paket. */
  const paketVon = (doc: PlanDocument | undefined) => paketVonIn(data.documents, doc);

  // Abgebrochene Läufe – ersatzlos wie ersetzt – stehen gesammelt am Ende der
  // Liste und nicht mehr zwischen den laufenden Einträgen ihres Pakets.
  // Einträge eines Planpakets stehen unter ihrer Paketzeile.
  const gliederung = gliederungBilden(data.documents, eintraege);
  const verworfene = gliederung.verworfene;
  const laufende = eintraege.filter((e) => istAktuellerLauf(e.run));
  const pakete = gliederung.pakete.map((g) => g.paket);
  const ohnePaket = gliederung.ohnePaket;

  const klappen = (id: string) =>
    setAbweichend((a) => (a.includes(id) ? a.filter((x) => x !== id) : [...a, id]));

  const verzeichnisKlappen = (id: string) =>
    setOffeneVerzeichnisse((a) => (a.includes(id) ? a.filter((x) => x !== id) : [...a, id]));

  /**
   * Stand einer Klammer – eines Planpakets oder eines Verzeichnisses mit
   * einzeln laufenden Plänen: Sie laufen selbst nicht, Fortschritt und Status
   * ergeben sich aus den enthaltenen Einträgen mit eigenem Lauf.
   */
  // Vorlaufzeit „fällig“ und Zählweise des Projekts (Arbeits- oder Kalendertage)
  const vorlauf = vorlaufVon(project);
  const paketStand = (paketId: string) => paketStandVon(data.documents, paketId, alleRuns ?? runs, project);
  const verzeichnisStand = (verzeichnisId: string) =>
    verzeichnisStandVon(data.documents, verzeichnisId, alleRuns ?? runs, project);

  /** Termine eines Laufs; abgebrochene haben keine. */
  const termineVon = (run: PlanRun): LaufTermine | null => termine?.get(run.id) ?? null;
  /** Zusammengefasste Termine einer Gruppe (Planpaket, Verzeichnisklammer). */
  const termineDerListe = (liste: Eintrag[]) => termineZusammenfassen(liste.map((e) => termineVon(e.run)));
  /** Zellen der gewählten Terminspalten. */
  const terminZellen = (t: LaufTermine | null) =>
    terminSpalten.map((sp) => (
      <td key={sp} className="small">
        <TerminZelle t={t} spalte={sp} />
      </td>
    ));
  /** Leere Zellen der Terminspalten (Unterzeilen). */
  const terminLeer = () => terminSpalten.map((sp) => <td key={sp} />);
  /** Spalten einer Zeile über die ganze Breite. */
  const breite = 8 + terminSpalten.length;

  /** Sortierschlüssel eines Eintrags je Spalte. */
  const schluessel = (e: Eintrag, feld: SortFeld): string | number => {
    switch (feld) {
      case 'freigabe':
      case 'ende':
      case 'verzug':
        return terminSortWert(termineVon(e.run), feld, absteigend);
      case 'gewerk':
        return e.doc?.gewerk?.toLowerCase() ?? '';
      case 'stand':
        // Nach dem Abschlussdatum des zuletzt erledigten Schritts
        return e.run.status === 'abgebrochen' ? '' : (letzterAbgeschlossenerSchritt(e.run)?.istDatum ?? '');
      case 'schritt':
        // Nach Soll-Termin: was zuerst ansteht, steht oben
        return e.step?.sollDatum ?? '9999-99-99';
      case 'zustaendig': {
        const kontakt = data.contacts.find((c) => c.id === e.step?.contactId);
        return `${e.step?.roleName ?? ''} ${kontakt ? kontakt.nachname : ''}`.trim().toLowerCase();
      }
      case 'fortschritt':
        return laufFortschritt(data, e.run);
      case 'status':
        // Der dringlichste anstehende Schritt zählt; ein angekündigter Eintrag,
        // dessen Eingang überfällig ist, zählt als überfällig.
        return STATUS_RANG[statusWert(e.run, e.schritte, vorlauf)] ?? 9;
      default:
        return `${e.doc?.nummer ?? ''} ${e.doc?.titel ?? e.run.name}`.toLowerCase();
    }
  };

  const vergleich = (a: string | number, b: string | number) =>
    (typeof a === 'number' && typeof b === 'number'
      ? a - b
      : String(a).localeCompare(String(b), 'de', { numeric: true })) * (absteigend ? -1 : 1);

  /** Sortiert eine Gruppe von Einträgen nach der gewählten Spalte. */
  const sortieren = (liste: Eintrag[]) =>
    sortFeld ? [...liste].sort((a, b) => vergleich(schluessel(a, sortFeld), schluessel(b, sortFeld))) : liste;

  /** Eigener Lauf eines Plans in der angezeigten Liste – sofern vorhanden. */
  const laufDesPlans = (planId: string) => laufende.find((e) => e.doc?.id === planId);

  /* ---------------------------- Auswahl ---------------------------- */

  /** Mit Kästchen-Spalte – Zeilen über die ganze Breite erhalten davor eine (leere) Kästchen-Zelle. */
  const mitAuswahl = Boolean(auswahl && onAuswahl);

  /**
   * Schlüssel, die das Kästchen einer Lauf-Zeile wählt: der Lauf, bei einem
   * gebündelten Verzeichnis dazu seine mitlaufenden Pläne und die darunter
   * stehenden herausgelösten Pläne mit eigenem Lauf.
   */
  const idsVon = (e: Eintrag): string[] => {
    const ids = auswahlSchluessel(data.documents, e);
    if (ids.length > 0 && e.doc?.kind === 'verzeichnis') {
      for (const plan of data.documents.filter((d) => d.parentId === e.doc!.id)) {
        if (!hatEigenenPlanlauf(plan, data.documents)) continue;
        const eigener = laufDesPlans(plan.id);
        if (eigener) ids.push(eigener.run.id);
      }
    }
    return ids;
  };
  const idsVonListe = (liste: Eintrag[]) => [...new Set(liste.flatMap(idsVon))];

  /**
   * Kästchen-Zelle für eine Zeile bzw. Gruppe: gesetzt, wenn alle ihre
   * Schlüssel gewählt sind, „teilweise“, wenn einige. Ein Klick wählt alle –
   * bzw. alle ab, wenn schon alle gewählt sind. Ohne Schlüssel bleibt die
   * Zelle leer. Der Klick öffnet die Zeile nicht.
   */
  const kaestchen = (ids: string[], bezeichnung: string) => {
    if (!mitAuswahl) return null;
    if (ids.length === 0) return <td className="pll-wahl" />;
    const alle = ids.every((id) => auswahl!.has(id));
    const einige = !alle && ids.some((id) => auswahl!.has(id));
    return (
      <td className="pll-wahl" onClick={(e) => e.stopPropagation()}>
        <input
          type="checkbox"
          checked={alle}
          title={bezeichnung}
          aria-label={bezeichnung}
          ref={(el) => {
            if (el) el.indeterminate = einige;
          }}
          onChange={() => onAuswahl!(ids, !alle)}
        />
      </td>
    );
  };

  /**
   * Öffnet das Menü zur Schrittwahl an der angeklickten Schaltfläche; ein
   * zweiter Klick auf dieselbe schließt es wieder.
   */
  const schrittWaehlen = (run: PlanRun, ziele: MailZiel[], ziel: HTMLElement) => {
    if (schrittWahl && wahlKnopf.current === ziel) {
      setSchrittWahl(null);
      return;
    }
    wahlKnopf.current = ziel;
    setSchrittWahl({ run, ziele });
  };
  /** Führt die Wahl der E-Mail-Schaltfläche aus. */
  const mailOeffnen = (run: PlanRun, z: MailZiel) => {
    if (z.art === 'versand') setVersand(run.id);
    else setMail({ run, step: z.step });
  };
  /** Ist das Menü zur Schrittwahl an diesem Knopf offen? */
  const wahlOffen = (run: PlanRun) => schrittWahl?.run.id === run.id;

  /** Person eines Schritts für Anzeige und Tooltip. */
  const personVon = (step: RunStep) => {
    const kontakt = data.contacts.find((c) => c.id === step.contactId);
    return kontakt ? `${kontakt.vorname} ${kontakt.nachname}` : 'keine Person';
  };
  /** Tooltip mit allen anstehenden Schritten eines Laufs. */
  const parallelTitel = (schritte: RunStep[]) =>
    `Parallel anstehend:\n${schritte
      .map((s) => `• ${s.name} – Soll ${formatDate(s.sollDatum)} (${s.roleName || 'ohne Funktion'}, ${personVon(s)})`)
      .join('\n')}`;

  /**
   * Oberste Ebene einer Gruppe. Pläne mit eigenem Lauf stehen unter ihrem
   * Verzeichnis: unter dessen Zeile, wenn es gebündelt läuft, sonst unter einer
   * Klammerzeile. Ist das Verzeichnis ausgefiltert, steht der Plan für sich.
   */
  const knotenVon = (liste: Eintrag[]): Knoten[] => {
    const knoten = knotenBilden(data.documents, liste);
    if (!sortFeld) return knoten;
    const wert = (k: Knoten): string | number => {
      if (k.art === 'lauf') return schluessel(k.eintrag, sortFeld);
      if (sortFeld === 'titel') return `${k.verzeichnis.nummer} ${k.verzeichnis.titel}`.toLowerCase();
      if (sortFeld === 'gewerk') return k.verzeichnis.gewerk.toLowerCase();
      // Sonst zählt der Plan, der in der gewählten Richtung zuerst käme
      return schluessel(sortieren(k.kinder)[0], sortFeld);
    };
    return [...knoten].sort((a, b) => vergleich(wert(a), wert(b)));
  };

  const spalteWaehlen = (feld: SortFeld) => {
    if (feld === sortFeld) {
      // dritter Klick hebt die Sortierung wieder auf
      if (absteigend) {
        setSortFeld(null);
        setAbsteigend(false);
      } else setAbsteigend(true);
    } else {
      setSortFeld(feld);
      setAbsteigend(false);
    }
  };

  /**
   * Spaltenüberschrift: Klick auf die Bezeichnung sortiert, der Trichter
   * daneben öffnet die Auswahl der Spalte. Der gewählte Wert steht
   * anschließend in der Überschrift.
   *
   * Eine Funktion, kein Baustein: Als Baustein, der bei jeder Darstellung neu
   * entsteht, würde React die Überschriften jedes Mal neu einhängen – der
   * Filterknopf, an dem das Menü hängt, wäre dann nicht mehr im Dokument.
   */
  const kopf = (
    feld: SortFeld,
    children: React.ReactNode,
    {
      klasse = '',
      titel,
      stil,
      filter,
      schluessel: key,
    }: { klasse?: string; titel?: string; stil?: React.CSSProperties; filter?: FilterFeld; schluessel?: string } = {},
  ) => {
    const optionen = filter && spaltenFilter ? spaltenFilter.optionen[filter] : null;
    const wert = filter && spaltenFilter ? spaltenFilter.werte[filter] : '';
    const gewaehlt = optionen?.find((o) => o.value === wert);
    const offen = filter !== undefined && filterOffen === filter;
    return (
      <th key={key} className={`${klasse} ${gewaehlt ? 'gefiltert' : ''}`} style={stil}>
        <span className="th-inhalt">
          <button type="button" className="sort-btn" onClick={() => spalteWaehlen(feld)} title={titel}>
            {children}
            {gewaehlt ? <span className="th-wert">{gewaehlt.label}</span> : null}
            <span className={`sort-pfeil ${sortFeld === feld ? 'aktiv' : ''}`}>
              <Icon name={sortFeld === feld && absteigend ? 'runter' : 'hoch'} size={11} strokeWidth={2.2} />
            </span>
          </button>
          {optionen && optionen.length > 0 ? (
            <button
              type="button"
              className={`filter-btn ${gewaehlt ? 'aktiv' : ''} ${offen ? 'offen' : ''}`}
              title={gewaehlt ? `Filter: ${gewaehlt.label}` : 'Filtern'}
              aria-label="Spalte filtern"
              aria-haspopup="menu"
              aria-expanded={offen}
              onClick={(e) => {
                if (offen) {
                  setFilterOffen(null);
                  return;
                }
                filterKnopf.current = e.currentTarget;
                setFilterOffen(filter!);
              }}
            >
              <Icon name="filter" size={11} />
            </button>
          ) : null}
        </span>

        {offen && optionen ? (
          <AufklappMenue
            anker={filterKnopf}
            eintraege={[{ value: '', label: 'Alle' }, ...optionen].map((o) => ({
              key: o.value,
              inhalt: o.label,
              aktiv: wert === o.value,
              onWaehle: () => {
                spaltenFilter!.setzen(filter!, o.value);
                setFilterOffen(null);
              },
            }))}
            onSchliessen={(fokusZurueck) => {
              setFilterOffen(null);
              if (fokusZurueck) filterKnopf.current?.focus();
            }}
          />
        ) : null}
      </th>
    );
  };

  /**
   * Die Paketzeilen folgen derselben Sortierung, soweit sie auf ein Paket
   * anwendbar ist – Schritt und Zuständigkeit gibt es je Paket nicht.
   * `null` steht für „Ohne Planpaket“: Es steht am Ende, nur nach einer
   * Terminspalte ordnet es sich nach dem zusammengefassten Wert seiner
   * Einträge ein wie ein Paket – sonst stünde etwa der größte Verzug, liegt er
   * in keinem Planpaket, ganz unten.
   */
  const terminFeld = sortFeld === 'freigabe' || sortFeld === 'ende' || sortFeld === 'verzug' ? sortFeld : null;
  const gruppenFolge: (PlanDocument | null)[] = !sortFeld
    ? [...pakete, null]
    : [...pakete, ...(terminFeld ? [null] : [])]
        .sort((a, b) => {
          const wert = (p: PlanDocument | null): string | number => {
            if (terminFeld) {
              const liste = p ? laufende.filter((e) => paketVon(e.doc) === p.id) : ohnePaket;
              return terminSortWert(termineDerListe(liste), terminFeld, absteigend);
            }
            if (!p) return '';
            if (sortFeld === 'gewerk') return p.gewerk.toLowerCase();
            if (sortFeld === 'fortschritt') return paketStand(p.id).pct;
            if (sortFeld === 'status') {
              const stand = paketStand(p.id);
              if (stand.status && stand.status !== 'laufend') return STATUS_RANG[stand.status];
              return STATUS_RANG[stand.ampel ?? 'neutral'] ?? 9;
            }
            return `${p.nummer} ${p.titel}`.toLowerCase();
          };
          return vergleich(wert(a), wert(b));
        })
        .concat(terminFeld ? [] : [null]);

  if (eintraege.length === 0) {
    return (
      <EmptyState icon="kette" titel="Kein Planlauf aktiv" text="Starten Sie einen Planlauf für einen Eintrag." />
    );
  }

  const zeile = (eintrag: Eintrag, eingerueckt = false, unterVerzeichnis = false) => {
    const { run, doc } = eintrag;
    // Ein abgebrochener Lauf ist abgeschlossene Vergangenheit: kein aktueller
    // Schritt, kein Fortschritt und nichts mehr zu erledigen.
    const abgebrochen = run.status === 'abgebrochen';
    const schritte = abgebrochen ? [] : eintrag.schritte;
    const step = schritte[0];
    const weitere = schritte.slice(1);
    // E-Mail: Erinnerung an andere, am eigenen Versandschritt die Versandmail – nie an sich selbst
    const mailZiele: MailZiel[] = [
      ...schritte
        .filter((s) => !anEigenePerson(data.contacts, s.contactId, s.roleName))
        .map((s): MailZiel => ({ art: 'erinnern', step: s })),
      ...schritte.filter((s) => eigenerVersandschritt(data.contacts, run, s)).slice(0, 1).map((s): MailZiel => ({ art: 'versand', step: s })),
    ];
    // Farbe der Zeile: angekündigt (gelb) bzw. abgeschlossen (grün)
    const wartetAufEingang = wartetAufEingangVon(run, schritte);
    const fertig = run.status === 'abgeschlossen';
    // Die Ampel des dringlichsten anstehenden Schritts
    const ampel = laufAmpel(schritte, vorlauf);
    const pct = laufFortschritt(data, run);
    const kontakt = data.contacts.find((c) => c.id === step?.contactId);
    // Aktueller Stand: der zuletzt erledigte Schritt des Verlaufs (übersprungene zählen nicht),
    // nach einem Rücksprung der Schritt, der den Wiedereingang auslöste
    const stand = letzterAbgeschlossenerSchritt(run);
    // Pläne eines gebündelten Verzeichnisses stehen aufklappbar darunter –
    // mitlaufend oder, wenn herausgelöst, mit eigenem Stand.
    const plaene =
      doc?.kind === 'verzeichnis' ? data.documents.filter((d) => d.parentId === doc.id) : [];
    // Die Pläne eines Verzeichnisses hängen an der eigenen Schaltfläche und
    // sind zunächst zugeklappt.
    const aufgeklappt = doc ? offeneVerzeichnisse.includes(doc.id) : false;
    const anzeigeIndex = abgebrochen ? run.index : doc?.index;
    // Position von Symbol und Titel; der Pfeil liegt 29 px davor und braucht
    // darum auch ohne Planpakete etwas Vorlauf.
    // Pläne mit eigenem Lauf unter ihrem Verzeichnis rücken eine Stufe weiter ein.
    const einzug = (eingerueckt ? 46 : 36) + (unterVerzeichnis ? 28 : 0);
    return (
      <Fragment key={run.id}>
      <tr
        className={`clickable ${abgebrochen ? 'zeile-verworfen' : ''} ${
          fertig ? 'zeile-fertig' : wartetAufEingang ? 'zeile-eingang' : ''
        }`}
        // Die Zeile ist der einzige Weg zum Planlauf – darum auch Tab-Halt mit Enter/Leertaste
        {...alsKlickZeile(() => oeffneLauf(run.id))}
        title={
          abgebrochen
            ? 'Abgebrochener Planlauf – nur noch zum Nachschlagen'
            : wartetAufEingang
              ? `Angekündigt – „${SCHRITT_EINGANG}“ steht noch aus`
              : undefined
        }
      >
        {kaestchen(idsVon(eintrag), `${doc?.nummer ?? ''} ${doc?.titel ?? run.name} auswählen`.trim())}
        <td style={{ paddingLeft: einzug }}>
          <span className="row" style={{ gap: 9 }}>
            {plaene.length > 0 ? (
              <button
                type="button"
                className={`chev-btn chev-vorn ${aufgeklappt ? 'offen' : ''}`}
                title={aufgeklappt ? 'Pläne ausblenden' : 'Pläne anzeigen'}
                aria-label="Pläne des Verzeichnisses anzeigen"
                onClick={(e) => {
                  e.stopPropagation();
                  verzeichnisKlappen(doc!.id);
                }}
              >
                <Icon name="chevron" size={13} />
              </button>
            ) : null}
            {doc ? <DocKindIcon kind={doc.kind} /> : null}
            <span style={{ minWidth: 0 }}>
              <span className="num">
                {doc?.nummer}
                {/* Ein abgebrochener Lauf trägt seinen eigenen Index – der
                    Eintrag selbst steht längst auf dem Nachfolgeindex. */}
                {anzeigeIndex && doc ? ` · ${INDEX_LABEL[doc.kind]} ${anzeigeIndex}` : ''}
              </span>
              <div>
                <strong>{doc?.titel ?? run.name}</strong>
                {plaene.length > 0 ? (
                  <span className="small tertiary">
                    {' '}
                    · {plaene.length} {plaene.length === 1 ? 'Plan' : 'Pläne'}
                  </span>
                ) : null}
              </div>
              {lueckenHinweis(run, doc?.gewerk ?? '')}
            </span>
          </span>
        </td>
        <td className="small muted">{doc?.gewerk || '–'}</td>
        {abgebrochen ? (
          <td className="small tertiary" colSpan={4}>
            <div>Abgebrochen{run.abbruchDatum ? ` am ${formatDate(run.abbruchDatum)}` : ''}</div>
            <span className="small">{abbruchHinweis(run, doc?.kind ?? 'plan')}</span>
          </td>
        ) : (
          <>
            <td className="small">
              {stand ? (
                <>
                  <div>{stand.name}</div>
                  <span className="tertiary small">{stand.istDatum ? formatDate(stand.istDatum) : 'ohne Datum'}</span>
                </>
              ) : (
                <span className="tertiary">–</span>
              )}
            </td>
            <td className="small">
              {step ? (
                <>
                  <div>
                    {step.name}
                    {weitere.length > 0 ? (
                      <span className="pll-parallel" title={parallelTitel(schritte)}>
                        +{weitere.length} parallel
                      </span>
                    ) : null}
                  </div>
                  <span className="tertiary small">{relativText(step.sollDatum, vorlauf)}</span>
                </>
              ) : (
                <span className="tertiary">–</span>
              )}
            </td>
            <td className="small col-optional" title={weitere.length > 0 ? parallelTitel(schritte) : undefined}>
              {step ? (
                <>
                  <div>{step.roleName || '–'}</div>
                  <span className="tertiary small">
                    {kontakt ? `${kontakt.vorname} ${kontakt.nachname}` : 'keine Person'}
                    {weitere.length > 0 ? ` · +${weitere.length}` : ''}
                  </span>
                </>
              ) : (
                <span className="tertiary">–</span>
              )}
            </td>
            <td className="col-optional">
              <span className="row" style={{ gap: 8 }}>
                <Progress wert={pct} />
                <span className="small tertiary">{pct}%</span>
              </span>
            </td>
          </>
        )}
        {terminZellen(termineVon(run))}
        <td>
          {run.status !== 'laufend' ? (
            <RunStatusBadge status={run.status} />
          ) : wartetAufEingang && ampel !== 'ueberfaellig' ? (
            <AngekuendigtBadge />
          ) : (
            // Ist der Eingang überfällig, zählt die Frist – die Bezeichnung
            // der Zeile bleibt gelb und weist den Eintrag als angekündigt aus.
            <AmpelBadge ampel={ampel} />
          )}
        </td>
        <td className="actions">
          {step ? (
            <>
              {mailZiele.length > 0 ? (
                <>
                  <button
                    type="button"
                    className="btn btn-sm btn-outline"
                    title={
                      mailZiele.length > 1
                        ? 'Vorbereitete E-Mail – Schritt wählen'
                        : mailZiele[0].art === 'versand'
                          ? 'Versandmail an die danach Zuständigen'
                          : 'Vorbereitete E-Mail an die zuständige Person'
                    }
                    aria-label={mailZiele.length === 1 && mailZiele[0].art === 'versand' ? 'Versandmail vorbereiten' : 'Erinnerung vorbereiten'}
                    aria-haspopup={mailZiele.length > 1 ? 'menu' : undefined}
                    aria-expanded={mailZiele.length > 1 ? wahlOffen(run) : undefined}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (mailZiele.length > 1) schrittWaehlen(run, mailZiele, e.currentTarget);
                      else mailOeffnen(run, mailZiele[0]);
                    }}
                  >
                    <Icon name="mail" size={13} />
                  </button>{' '}
                </>
              ) : null}
              {/* Der Haken fragt nach Schritt, Antwort und Tag (ErledigtButton) */}
              <ErledigtButton runId={run.id} stepIds={schritte.map((s) => s.id)} aktionen={schrittStatus} />
            </>
          ) : null}
        </td>
      </tr>

      {aufgeklappt
        ? plaene.map((plan) => {
            // Herausgelöst: der Plan zeigt seinen eigenen Stand. Ist sein Lauf
            // ausgefiltert, bleibt die Zeile weg.
            if (hatEigenenPlanlauf(plan, data.documents)) {
              const eigener = laufDesPlans(plan.id);
              return eigener ? zeile(eigener, eingerueckt, true) : null;
            }
            return (
            <tr key={plan.id} className="unterzeile">
              {kaestchen(abgebrochen ? [] : [plan.id], `${plan.nummer} ${plan.titel} auswählen`.trim())}
              <td style={{ paddingLeft: einzug + 28 }}>
                <span className="row" style={{ gap: 9 }}>
                  <DocKindIcon kind={plan.kind} />
                  <span style={{ minWidth: 0 }}>
                    <span className="num">
                      {plan.nummer}
                      {plan.index ? ` · ${INDEX_LABEL[plan.kind]} ${plan.index}` : ''}
                    </span>
                    <div className="small">{plan.titel}</div>
                  </span>
                </span>
              </td>
              <td className="small muted">{plan.gewerk || '–'}</td>
              <td className="small tertiary" colSpan={3}>
                läuft im Planlauf des Verzeichnisses mit
              </td>
              <td className="col-optional" />
              {terminLeer()}
              <td />
              <td className="actions">
                {run.status === 'laufend' ? (
                  <button
                    type="button"
                    className="btn btn-sm btn-outline"
                    title="Eigenen Planlauf mit dem Stand des Verzeichnislaufs starten"
                    onClick={(e) => {
                      e.stopPropagation();
                      setHerausloesen({ plan, lauf: run });
                    }}
                  >
                    Herauslösen …
                  </button>
                ) : null}
              </td>
            </tr>
            );
          })
        : null}
      </Fragment>
    );
  };

  /**
   * Planverzeichnis, dessen Pläne einzeln laufen: Es läuft selbst nicht und
   * fasst seine Pläne zusammen – Fortschritt und Status wie bei einem Paket.
   */
  const klammerZeile = (verzeichnis: PlanDocument, kinder: Eintrag[], eingerueckt: boolean) => {
    const offen = offeneVerzeichnisse.includes(verzeichnis.id);
    const stand = verzeichnisStand(verzeichnis.id);
    const einzug = eingerueckt ? 46 : 36;
    return (
      <Fragment key={`klammer-${verzeichnis.id}`}>
        <tr className="klammer-zeile">
          {kaestchen(idsVonListe(kinder), `Pläne von ${verzeichnis.nummer} ${verzeichnis.titel} auswählen`)}
          <td style={{ paddingLeft: einzug }}>
            <span className="row" style={{ gap: 9 }}>
              <button
                type="button"
                className={`chev-btn chev-vorn ${offen ? 'offen' : ''}`}
                title={offen ? 'Pläne ausblenden' : 'Pläne anzeigen'}
                aria-label="Pläne des Verzeichnisses anzeigen"
                onClick={() => verzeichnisKlappen(verzeichnis.id)}
              >
                <Icon name="chevron" size={13} />
              </button>
              <DocKindIcon kind="verzeichnis" />
              <span style={{ minWidth: 0 }}>
                <span className="num">
                  {verzeichnis.nummer}
                  {verzeichnis.index ? ` · ${INDEX_LABEL.verzeichnis} ${verzeichnis.index}` : ''}
                </span>
                <div>
                  <strong>{verzeichnis.titel}</strong>
                  <span className="small tertiary"> · Pläne einzeln</span>
                </div>
              </span>
            </span>
          </td>
          <td className="small muted">{verzeichnis.gewerk || '–'}</td>
          <td className="small tertiary" colSpan={3}>
            {kinder.length} {kinder.length === 1 ? 'laufender Plan' : 'laufende Pläne'}
          </td>
          <td className="col-optional">
            <span className="row" style={{ gap: 8 }}>
              <Progress wert={stand.pct} />
              <span className="small tertiary">{stand.pct}%</span>
            </span>
          </td>
          {terminZellen(terminSpalten.length > 0 ? termineDerListe(kinder) : null)}
          <td>
            {stand.status === 'laufend' && stand.ampel ? (
              <AmpelBadge ampel={stand.ampel} />
            ) : stand.status ? (
              <RunStatusBadge status={stand.status} />
            ) : null}
          </td>
          <td className="actions">
            <button
              type="button"
              className="btn btn-sm btn-outline"
              title="Ausgewählte Pläne wieder in einem gemeinsamen Verzeichnislauf führen"
              onClick={() => setBuendeln(verzeichnis)}
            >
              Bündeln …
            </button>
          </td>
        </tr>
        {offen ? sortieren(kinder).map((k) => zeile(k, eingerueckt, true)) : null}
      </Fragment>
    );
  };

  /** Rendert die oberste Ebene einer Gruppe. */
  const knotenZeilen = (liste: Eintrag[], eingerueckt: boolean) =>
    knotenVon(liste).map((k) =>
      k.art === 'lauf' ? zeile(k.eintrag, eingerueckt) : klammerZeile(k.verzeichnis, k.kinder, eingerueckt),
    );

  return (
    <>
      <div className="table-scroll">
        <table className="table planlauf-tabelle">
          <thead>
            <tr>
              {mitAuswahl
                ? (() => {
                    // Überschrift: alle angezeigten Einträge (ohne abgebrochene)
                    const ids = idsVonListe(laufende);
                    const alle = ids.length > 0 && ids.every((id) => auswahl!.has(id));
                    const einige = !alle && ids.some((id) => auswahl!.has(id));
                    return (
                      <th className="pll-wahl">
                        <input
                          type="checkbox"
                          checked={alle}
                          disabled={ids.length === 0}
                          title={alle ? 'Auswahl aufheben' : 'Alle angezeigten Einträge auswählen'}
                          aria-label="Alle angezeigten Einträge auswählen"
                          ref={(el) => {
                            if (el) el.indeterminate = einige;
                          }}
                          onChange={() => onAuswahl!(ids, !alle)}
                        />
                      </th>
                    );
                  })()
                : null}
              {kopf('titel', 'Plan / Planverzeichnis')}
              {kopf('gewerk', 'Gewerk', { filter: 'gewerk' })}
              {kopf('stand', 'Aktueller Stand', { titel: 'Nach dem Datum des zuletzt erledigten Schritts sortieren' })}
              {kopf('schritt', 'Nächster Schritt', { titel: 'Nach Soll-Termin des nächsten Schritts sortieren' })}
              {kopf('zustaendig', 'Zuständig', { klasse: 'col-optional', filter: 'zustaendig' })}
              {kopf('fortschritt', 'Fortschritt', { klasse: 'col-optional', stil: { width: 112 } })}
              {TERMIN_SPALTEN.filter((t) => terminSpalten.includes(t.id)).map((t) =>
                kopf(t.id, t.kopf, { titel: t.titel, filter: t.id, schluessel: t.id }),
              )}
              {kopf('status', 'Status', { titel: 'Überfällige zuerst', filter: 'status' })}
              <th className="actions" />
            </tr>
          </thead>
          <tbody>
            {gruppenFolge.map((paket) => {
              if (!paket) {
                const knopf = (
                  <button
                    type="button"
                    className={`gruppe-btn ${istOffen('ohne-paket') ? 'offen' : ''}`}
                    onClick={() => klappen('ohne-paket')}
                  >
                    <span className="chev">
                      <Icon name="chevron" size={13} />
                    </span>
                    <span className="small muted">
                      Ohne Planpaket · {ohnePaket.length} {ohnePaket.length === 1 ? 'Eintrag' : 'Einträge'}
                    </span>
                  </button>
                );
                return (
                  <Fragment key="ohne-paket">
                    {ohnePaket.length > 0 && pakete.length > 0 ? (
                      <tr className="paket-zeile ohne-paket">
                        {kaestchen(idsVonListe(ohnePaket), 'Einträge ohne Planpaket auswählen')}
                        {terminSpalten.length > 0 ? (
                          // Mit Terminspalten wie eine Paketzeile: spätestes Datum, größter Verzug
                          <>
                            <td colSpan={4}>{knopf}</td>
                            <td className="col-optional" colSpan={2} />
                            {terminZellen(termineDerListe(ohnePaket))}
                            <td colSpan={2} />
                          </>
                        ) : (
                          <td colSpan={breite}>{knopf}</td>
                        )}
                      </tr>
                    ) : null}
                    {pakete.length === 0 || istOffen('ohne-paket') ? knotenZeilen(ohnePaket, pakete.length > 0) : null}
                  </Fragment>
                );
              }
              const inhalt = sortieren(laufende.filter((e) => paketVon(e.doc) === paket.id));
              const aufgeklappt = istOffen(paket.id);
              const stand = paketStand(paket.id);
              return (
                <Fragment key={paket.id}>
                  <tr className="paket-zeile">
                    {kaestchen(idsVonListe(inhalt), `Einträge des Planpakets ${paket.titel} auswählen`)}
                    <td>
                      <button
                        type="button"
                        className={`gruppe-btn ${aufgeklappt ? 'offen' : ''}`}
                        onClick={() => klappen(paket.id)}
                        title={aufgeklappt ? 'Einträge ausblenden' : 'Einträge anzeigen'}
                      >
                        <span className="chev">
                          <Icon name="chevron" size={13} />
                        </span>
                        <DocKindIcon kind="paket" />
                        <span style={{ minWidth: 0 }}>
                          {paket.nummer ? <span className="num">{paket.nummer}</span> : null}
                          <div>
                            <strong>{paket.titel}</strong>
                          </div>
                        </span>
                      </button>
                    </td>
                    <td className="small muted">{paket.gewerk || '–'}</td>
                    <td className="small tertiary" colSpan={3}>
                      Planpaket · {inhalt.length} {inhalt.length === 1 ? 'laufender Eintrag' : 'laufende Einträge'}
                    </td>
                    <td className="col-optional">
                      <span className="row" style={{ gap: 8 }}>
                        <Progress wert={stand.pct} />
                        <span className="small tertiary">{stand.pct}%</span>
                      </span>
                    </td>
                    {terminZellen(terminSpalten.length > 0 ? termineDerListe(inhalt) : null)}
                    <td>
                      {stand.status === 'laufend' && stand.ampel ? (
                        <AmpelBadge ampel={stand.ampel} />
                      ) : stand.status ? (
                        <RunStatusBadge status={stand.status} />
                      ) : null}
                    </td>
                    <td className="actions" />
                  </tr>
                  {aufgeklappt ? knotenZeilen(inhalt, true) : null}
                </Fragment>
              );
            })}

            {verworfene.length > 0 ? (
              <tr className="paket-zeile ohne-paket">
                {/* Abgebrochene Läufe sind nicht wählbar */}
                {kaestchen([], '')}
                <td colSpan={breite}>
                  <button
                    type="button"
                    className={`gruppe-btn ${verworfeneOffen ? 'offen' : ''}`}
                    onClick={() => setVerworfeneOffen((o) => !o)}
                    title={verworfeneOffen ? 'Abgebrochene ausblenden' : 'Abgebrochene anzeigen'}
                  >
                    <span className="chev">
                      <Icon name="chevron" size={13} />
                    </span>
                    <span className="small muted">
                      Abgebrochen · {verworfene.length}{' '}
                      {verworfene.length === 1 ? 'Planlauf' : 'Planläufe'}
                    </span>
                  </button>
                </td>
              </tr>
            ) : null}
            {verworfeneOffen ? sortieren(verworfene).map((e) => zeile(e, pakete.length > 0)) : null}
          </tbody>
        </table>
      </div>

      {schrittWahl ? (
        <AufklappMenue
          anker={wahlKnopf}
          titel="Erinnerung zu welchem Schritt?"
          eintraege={schrittWahl.ziele.map((z) => ({
            key: `${z.art}-${z.step.id}`,
            inhalt:
              z.art === 'versand' ? (
                <>
                  Versandmail …
                  <span className="pll-menu-sub">nach „{z.step.name}“ an die danach Zuständigen</span>
                </>
              ) : (
                <>
                  {z.step.name}
                  <span className="pll-menu-sub">
                    {personVon(z.step)} · {relativText(z.step.sollDatum, vorlauf)}
                  </span>
                </>
              ),
            onWaehle: () => {
              const { run } = schrittWahl;
              setSchrittWahl(null);
              mailOeffnen(run, z);
            },
          }))}
          onSchliessen={(fokusZurueck) => {
            setSchrittWahl(null);
            if (fokusZurueck) wahlKnopf.current?.focus();
          }}
        />
      ) : null}
      {mail ? (
        <EmailDialog project={project} run={mail.run} step={mail.step} onClose={() => setMail(null)} />
      ) : null}
      {versand ? <SammelErinnern art="versand" runIds={[versand]} onClose={() => setVersand(null)} /> : null}
      {schrittStatus.nachweisDialog}
      {buendeln ? <BuendelnDialog verzeichnis={buendeln} onClose={() => setBuendeln(null)} /> : null}
      {herausloesen ? (
        <ConfirmDialog
          titel="Plan herauslösen?"
          text={`„${herausloesen.plan.titel}“ erhält einen eigenen Planlauf und übernimmt dazu den Stand von „${herausloesen.lauf.name}“ – erledigte Schritte bleiben erledigt. Der Lauf des Verzeichnisses geht für die übrigen Pläne weiter.`}
          bestaetigenLabel="Herauslösen"
          onConfirm={() => {
            if (planHerausloesen(herausloesen.plan.id)) toast('Plan herausgelöst – er läuft jetzt einzeln weiter.');
          }}
          onClose={() => setHerausloesen(null)}
        />
      ) : null}
    </>
  );
}
