/**
 * Planliste: alle Planpakete, Pläne und Planverzeichnisse eines Projekts zum
 * Nachschlagen und Bearbeiten.
 *
 * Die Planpakete gliedern die Liste – je Paket seine Einträge, danach die
 * ohne Paket. Die Liste führt die Stammdaten – Art, Bezeichnung, Gewerk,
 * Zugehörigkeit und den Soll-Termin des Eingangs. Der Stand der Planläufe
 * steht im Reiter „Planläufe“; die Spalte „Planlauf“ nennt nur den Status des
 * maßgeblichen Laufs und öffnet ihn (massgeblicherLauf). Nach Gewerk und Stand
 * des Planlaufs filtert die Zeile unter dem Kartenkopf – der Stand kommt für
 * Spalte, Kennzeichen, Farbe und Filter aus planlaufZeilen. Der Eintragsdialog
 * (PlanDialog) steht auch im Kopf des Planlaufs („Eintrag bearbeiten …“).
 * Planpakete werden hier angelegt und gepflegt.
 *
 * Mehrfachauswahl: Die Kästchen-Spalte wählt Einträge für die Sammelaktionen
 * (Planpaket zuweisen, neues Planpaket, Planverzeichnis zuordnen,
 * Gewerk/Planungsphase, Eingang Soll, neuer Index, Workflow ändern, Planläufe
 * abbrechen, Löschen; Leiste unten im Fenster: AuswahlLeiste.tsx, Dialoge:
 * PlanlisteAktionen.tsx). Das
 * Kästchen eines Planverzeichnisses steht für das Verzeichnis samt seinen
 * Plänen („teilweise“, wenn die Auswahl davon abweicht); Planpaket, „Ohne
 * Planpaket“ und Kopfzeile wählen ihren Inhalt. Gewählt bleiben nur sichtbare
 * Einträge – Suche und Filter beschneiden die Auswahl.
 *
 * Wer aus der Liste einen Planlauf öffnet und zurückkommt („Zurück“ im Planlauf,
 * Zurück des Browsers), findet Suche, Filter, Sortierung, Zugeklapptes, Auswahl
 * und die Stelle der Liste wieder vor (lib/listenZustand.ts); jeder andere
 * Einstieg beginnt mit der Vorgabe.
 *
 * Plancodierung: Die Liste meldet doppelt vergebene Codierungen von Plänen und
 * Planverzeichnissen (codierungsGruppen – einmal gruppiert, neu gerechnet nur
 * mit den Einträgen) – Warnsymbol mit dem Hinweis, Zahl in der Unterzeile,
 * Filter „Codierung mehrfach vergeben“. Der Eintragsdialog und der Kurzdialog
 * „Neues Planverzeichnis“ warnen beim Eintippen (CodierungsHinweise), ohne das
 * Anlegen zu sperren. Gegen das Schema des Pflichtenhefts prüft KaPlan die
 * Codierung nicht; sein Beispiel steht nur als Platzhalter im Feld.
 *
 * Gewerk: Führt das Projekt das eingetragene Gewerk nicht, weist das Feld
 * darauf hin (GewerkFeld – im Eintragsdialog, im Paketdialog und in der
 * Sammelaktion „Gewerk/Planungsphase …“), ebenfalls ohne zu sperren.
 */
import { Fragment, useEffect, useMemo, useState } from 'react';
import {
  abbruchHinweis,
  abgeschlossenerVerzeichnislauf,
  belegtEintrag,
  ersatzlosAbgebrochenerLauf,
  ersetztHinweis,
  ersterSchrittOffen,
  gewerkeFuerProjekt,
  gewerkNichtInListe,
  gewerkWieInListe,
  laufUeberfuehrt,
  lfdNummern,
  funktionenFuerGewerk,
  kontaktFuerRolleUndGewerk,
  planlaufName,
  laufSchritteAusVorlage,
} from '../../domain/engine';
import { formatDate, today } from '../../../../shared/dates';
import { fokusInListeHalten } from '../../../../shared/fokus';
import { nachSuche } from '../../../../shared/suche';
import {
  DOCUMENT_KIND_LABEL,
  INDEX_LABEL,
  NUMMER_LABEL,
  PLANUNGSPHASEN,
  SCHRITT_EINGANG,
  hatEigenenPlanlauf,
  istAktuellerLauf,
  laufAbgeloest,
  neuerIndexVon,
  verzeichnisGebuendelt,
  type AppData,
  type DocumentKind,
  type ID,
  type PlanDocument,
  type PlanRun,
  type Plancodierung,
  type Project,
} from '../../domain/types';
import { newId, useStore } from '../../store/store';
import { LISTE, useGemerkt } from '../../lib/listenZustand';
import { useToast } from '../../../../shared/toast';
import { AngekuendigtBadge, DocKindIcon, eintragName, RunStatusBadge } from '../../components/common';
import { AuswahlLeiste, AuswahlSprung } from '../../components/AuswahlLeiste';
import { LaufSchritte } from '../../components/AblaufVorschau';
import { PlaeneImport } from './PlaeneImport';
import { BUENDELN_ABGESCHLOSSEN, BuendelnDialog, planeMitEigenemLauf } from '../../components/BuendelnDialog';
import { PaketDialog } from '../../components/PaketDialog';
import { GewerkFeld } from '../../components/GewerkFeld';
import { AbbruchDialog } from '../../components/AbbruchDialog';
import { IndexFrage, NeuerIndexDialog, indexWorte } from '../../components/NeuerIndexDialog';
import { IndexStaende } from '../../components/IndexStaende';
import {
  PLANLAUF_STAENDE,
  massgeblicherLauf,
  paketVon,
  planlaufZeilen,
  type PlanlaufStand,
  type PlanlaufZeile,
} from '../../domain/uebersicht';
import { herausloesenText } from '../../domain/bestand';
import { laufEnde } from '../../domain/nachweis';
import { plaeneMitEingangSoll } from '../../domain/planlisteAktionen';
import { beispielCodeFuer, codierungSchluessel, codierungsGruppen, gleicheCodierung, hatSchema } from '../../domain/plancodierung';
import { aktuellerEigenerLauf, indexNachtragbar, schritteOhnePerson } from '../../domain/planlisteImport';
import { useWorkflowWahl, workflowOptionen, zuletztVerwendeterWorkflow } from '../../components/workflowAuswahl';
import { GeloeschtHinweis, useVerwerfenFrage } from '../../components/Verwerfen';
import { useErfolgsmeldung } from '../../components/useErfolgsmeldung';
import {
  EingangSollDialog,
  EintraegeAendernDialog,
  EintraegeLoeschenDialog,
  LaeufeAbbrechenDialog,
  NeuerIndexSammelDialog,
  PaketZuweisenDialog,
  VerzeichnisZuordnenDialog,
  WorkflowAendernDialog,
} from '../../components/PlanlisteAktionen';
import { mitZustaendigkeitsText } from '../../domain/zustaendigkeitsMeldung';
import '../../components/planliste.css';
import {
  Callout,
  Card,
  CardHeader,
  ConfirmDialog,
  EmptyState,
  Field,
  Modal,
  Search,
  Segmented,
  Select,
  TextArea,
  TextInput,
  alsKlickZeile,
  beiEnter,
} from '../../../../shared/ui';
import { Icon } from '../../../../shared/icons';
import { useWahlNachziehen } from '../../../../gemeinsam/FunktionsArten';

type Filter = 'alle' | 'plan' | 'verzeichnis';

/** Sonderwert der Auswahlfelder: Eintrag direkt neu anlegen. */
const NEU = '__neu__';
type SortFeld = 'lfd' | 'kind' | 'nummer' | 'titel' | 'gewerk' | 'parent' | 'eingangSoll';

/** Kennung der Gruppe „ohne Planpaket“ beim Auf- und Zuklappen. */
const OHNE_PAKET = '__ohne-paket__';

type Kaestchenzustand = 'an' | 'aus' | 'teilweise';
type Sammelaktion =
  | 'paket'
  | 'neues-paket'
  | 'verzeichnis'
  | 'aendern'
  | 'eingang'
  | 'index'
  | 'workflow'
  | 'abbrechen'
  | 'loeschen';

/** Kästchen der Auswahl mit Zwischenstand „teilweise“. */
function Kaestchen({
  zustand,
  onChange,
  label,
  disabled = false,
}: {
  zustand: Kaestchenzustand;
  onChange: () => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <label className="pli-flaeche" title={label}>
      <input
        type="checkbox"
        className="pli-kaestchen"
        checked={zustand === 'an'}
        disabled={disabled}
        ref={(el) => {
          if (el) el.indeterminate = zustand === 'teilweise';
        }}
        onChange={onChange}
        aria-label={label}
      />
    </label>
  );
}

export function Plaene({ project, oeffneLauf }: { project: Project; oeffneLauf: (runId: ID) => void }) {
  const { data } = useStore();
  // Zustand der Liste – gemerkt, damit sie nach der Rückkehr aus einem Planlauf wieder so dasteht (useGemerkt)
  const liste = LISTE.plaene(project.id);
  const [suche, setSuche] = useGemerkt(liste, 'suche', '');
  const [filter, setFilter] = useGemerkt<Filter>(liste, 'filter', 'alle');
  const [sortFeld, setSortFeld] = useGemerkt<SortFeld>(liste, 'sortFeld', 'lfd');
  const [absteigend, setAbsteigend] = useGemerkt(liste, 'absteigend', false);
  const [dialog, setDialog] = useState<{ doc?: PlanDocument } | null>(null);
  const [paketDialog, setPaketDialog] = useState<{ paket?: PlanDocument } | null>(null);
  const [importOffen, setImportOffen] = useState(false);
  /** Zugeklappte Planverzeichnisse und Planpakete – zunächst ist alles offen. */
  const [zugeklappt, setZugeklappt] = useGemerkt<string[]>(liste, 'zugeklappt', []);
  /** Gewählte Pläne und Planverzeichnisse (Kennungen). */
  const [auswahl, setAuswahl] = useGemerkt<ID[]>(liste, 'auswahl', []);
  const [sammel, setSammel] = useState<{ aktion: Sammelaktion; ids: ID[] } | null>(null);
  const projektDokumente = data.documents.filter((d) => d.projectId === project.id);
  // Planpakete gliedern die Liste; die Einträge sind Pläne und Planverzeichnisse.
  const alle = projektDokumente.filter((d) => d.kind !== 'paket');
  const pakete = projektDokumente.filter((d) => d.kind === 'paket');

  /*
   * Hinweise zur Codierung je Plan und Planverzeichnis (leer = in Ordnung):
   * eine Codierung, die ein anderer Eintrag des Projekts schon trägt
   * (codierungsGruppen, dieselbe Frage wie gleicheCodierung, aber einmal
   * gruppiert statt je Eintrag über alle). Neu gerechnet nur, wenn sich die
   * Einträge ändern – nicht bei jedem Tastendruck in der Suche (`alle` ist je
   * Zeichnen ein neues Array); danach richten sich Zeichen, Zahl und Filter.
   */
  const codeHinweisListe = useMemo(() => {
    const eintraege = data.documents.filter((d) => d.projectId === project.id && d.kind !== 'paket');
    const gleicheCodierungVon = codierungsGruppen(eintraege);
    return new Map<ID, string[]>(
      eintraege.map((d) => {
        const doppelt = gleicheCodierungVon(d);
        return [
          d.id,
          doppelt.length > 0
            ? [`Codierung mehrfach vergeben – auch ${doppelt.map((x) => `„${x.titel || x.nummer}“`).join(', ')}.`]
            : [],
        ];
      }),
    );
  }, [data.documents, project.id]);
  const codeHinweise = (d: PlanDocument): string[] => codeHinweisListe.get(d.id) ?? [];
  const mehrfach = alle.filter((d) => codeHinweise(d).length > 0);
  /** Wie viele verschiedene Codierungen mehrfach vergeben sind – für die Unterzeile. */
  const mehrfachCodierungen = new Set(mehrfach.map((d) => codierungSchluessel(d.nummer))).size;
  /** Filter „Codierung mehrfach vergeben“: nur Einträge, deren Codierung ein anderer trägt. */
  const [nurMehrfach, setNurMehrfach] = useGemerkt(liste, 'nurMehrfach', false);

  /*
   * Filter nach Gewerk und Stand des Planlaufs, in der Zeile unter dem Kartenkopf.
   * Das Gewerk gilt in der Schreibweise der Gewerkeliste (gewerkWieInListe) und
   * fällt auf „Alle Gewerke“ zurück, sobald kein Eintrag es mehr trägt – nach
   * „Gewerk/Planungsphase …“ für die gefilterte Auswahl wie nach der Rückkehr aus
   * einem Planlauf. Die Stände sind stets dieselben fünf.
   */
  const [gewerkWahl, setGewerkWahl] = useGemerkt(liste, 'gewerk', '');
  const [standFilter, setStandFilter] = useGemerkt<PlanlaufStand | ''>(liste, 'stand', '');
  const gewerkeListe = gewerkeFuerProjekt(data, project.id);
  const gewerkVon = (d: PlanDocument) => gewerkWieInListe(gewerkeListe, d.gewerk);
  const gewerke = [...new Set(alle.map(gewerkVon).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'de'));
  const gewerkFilter = gewerke.includes(gewerkWahl) ? gewerkWahl : '';
  useWahlNachziehen(gewerkWahl, gewerkFilter, setGewerkWahl);

  /** Planlauf und Stand je Eintrag – neu bestimmt nur, wenn sich Einträge oder Läufe ändern. */
  const laufZeilen = useMemo(
    () => planlaufZeilen(data.documents, data.runs, project.id),
    [data.documents, data.runs, project.id],
  );
  const laufVon = (d: PlanDocument): PlanlaufZeile =>
    laufZeilen.get(d.id) ?? { run: undefined, mitlaufend: false, stand: null };

  /** Planpaket eines Eintrags – Pläne eines Verzeichnisses tragen dessen Paket. */
  const paketIdVon = (d: PlanDocument): ID | null => {
    const id = paketVon(data.documents, d);
    return id && pakete.some((p) => p.id === id) ? id : null;
  };

  /** Übergeordnetes Planverzeichnis eines Plans. */
  const verzeichnisVon = (d: PlanDocument) =>
    d.kind === 'plan' && d.parentId ? alle.find((x) => x.id === d.parentId) : undefined;

  /**
   * Gesucht wird in den Stammdaten des Eintrags und in Codierung und Titel seines
   * Planpakets und Planverzeichnisses – der Name des Workflows zählt nicht („STE“
   * träfe sonst jeden Eintrag mit „VVBau STE“). Gewerk und Index sind eine Angabe,
   * damit „LST b“ nur die LST-Pläne mit Index b zeigt (nachSuche), dazu der Index,
   * wie er in der Zeile steht („Index b“, „Ausgabe 02“). Planpakete suchen
   * mit: Ein leeres steht in der Liste, wenn sein Name passt (paketTrifft).
   */
  const treffer = new Set(
    nachSuche(projektDokumente, suche, (d) => {
      if (d.kind === 'paket') return [d.nummer, d.titel, d.gewerk];
      const paket = pakete.find((p) => p.id === paketIdVon(d));
      const verzeichnis = verzeichnisVon(d);
      const index = d.index && `${INDEX_LABEL[d.kind]} ${d.index}`;
      const eigene = [d.nummer, d.titel, `${d.gewerk} ${d.index}`, index, d.planungsphase];
      return [...eigene, paket?.titel, paket?.nummer, verzeichnis?.nummer, verzeichnis?.titel];
    }).map((d) => d.id),
  );
  const passt = (d: PlanDocument) =>
    (filter === 'alle' || d.kind === filter) &&
    (!nurMehrfach || codeHinweise(d).length > 0) &&
    (!gewerkFilter || gewerkVon(d) === gewerkFilter) &&
    (!standFilter || laufVon(d).stand === standFilter) &&
    treffer.has(d.id);

  const gefiltert = alle.filter(passt);

  // Laufende Nummern in der Reihenfolge der Gliederung: erst die Einträge der
  // Planpakete, dann die ohne Paket; Pläne eines Verzeichnisses als „1.1“ …
  const nummern = lfdNummern([
    ...pakete.flatMap((p) => alle.filter((d) => paketIdVon(d) === p.id)),
    ...alle.filter((d) => !paketIdVon(d)),
  ]);

  /** Name des übergeordneten Planverzeichnisses. */
  const verzeichnisName = (d: PlanDocument) => verzeichnisVon(d)?.titel ?? '';

  const schluessel = (d: PlanDocument): string => {
    switch (sortFeld) {
      case 'lfd': {
        // Nach laufender Nummer: „1“, „1.1“, „2“ … numerisch sortierbar machen
        const nr = nummern.get(d.id) ?? '999';
        return nr
          .split('.')
          .map((t) => t.padStart(4, '0'))
          .join('.');
      }
      case 'kind':
        return DOCUMENT_KIND_LABEL[d.kind];
      case 'parent':
        return verzeichnisName(d);
      case 'eingangSoll':
        return d.eingangSoll ?? '9999-99-99';
      default:
        return d[sortFeld];
    }
  };

  const zeilen = [...gefiltert].sort(
    (a, b) => schluessel(a).localeCompare(schluessel(b), 'de', { numeric: true }) * (absteigend ? -1 : 1),
  );

  /**
   * Pläne eines Planverzeichnisses stehen eingerückt unter ihm und lassen sich
   * am Dreieck zuklappen. Ist das Verzeichnis selbst ausgefiltert, steht der
   * Plan wie bisher für sich in der Liste.
   */
  const kinderVon = (id: string) => zeilen.filter((d) => d.kind === 'plan' && d.parentId === id);
  const obereEbene = zeilen.filter(
    (d) => !(d.kind === 'plan' && d.parentId && zeilen.some((x) => x.id === d.parentId)),
  );
  const klappen = (id: string) =>
    setZugeklappt((a) => (a.includes(id) ? a.filter((x) => x !== id) : [...a, id]));

  /*
   * Auswahl: nur sichtbare Einträge (Suche und Filter) – was dabei
   * herausfällt, wird abgewählt; ebenso gelöschte Einträge.
   */
  const sichtbar = new Set(zeilen.map((d) => d.id));
  const gewaehlt = auswahl.filter((id) => sichtbar.has(id));
  useEffect(() => {
    if (gewaehlt.length !== auswahl.length) setAuswahl(gewaehlt);
  });
  const gewaehltMenge = new Set(gewaehlt);
  const zustandVon = (ids: ID[]): Kaestchenzustand => {
    const n = ids.filter((id) => gewaehltMenge.has(id)).length;
    return n === 0 ? 'aus' : n === ids.length ? 'an' : 'teilweise';
  };
  /** Wählt alle `ids` – oder wählt sie ab, wenn schon alle gewählt sind. */
  const umschalten = (ids: ID[]) => {
    const alleAn = ids.length > 0 && ids.every((id) => gewaehltMenge.has(id));
    setAuswahl(alleAn ? gewaehlt.filter((id) => !ids.includes(id)) : [...new Set([...gewaehlt, ...ids])]);
  };
  /** Ein Planverzeichnis steht für sich und seine (sichtbaren) Pläne. */
  const idsVon = (d: PlanDocument): ID[] =>
    d.kind === 'verzeichnis' ? [d.id, ...kinderVon(d.id).map((k) => k.id)] : [d.id];
  /** Inhalt einer Gruppe: ihre Einträge samt den Plänen ihrer Verzeichnisse. */
  const gruppenIds = (oben: PlanDocument[]): ID[] => oben.flatMap(idsVon);
  /** Zelle mit dem Auswahlkästchen – ein Klick darauf öffnet keinen Dialog. */
  const wahlZelle = (ids: ID[], label: string) => {
    const zustand = zustandVon(ids);
    return (
      <td className="pli-wahl" onClick={(e) => e.stopPropagation()}>
        <Kaestchen zustand={zustand} onChange={() => umschalten(ids)} label={label} disabled={ids.length === 0} />
        {zustand !== 'aus' ? <AuswahlSprung /> : null}
      </td>
    );
  };

  /**
   * Gruppen der Liste: je Planpaket seine Einträge, danach die Einträge ohne
   * Paket. Leere Pakete erscheinen, solange weder Suche noch Filter gesetzt
   * sind oder ihr Name zur Suche passt – nicht unter einem Filter nach Gewerk
   * oder Stand, dort geht es um die Einträge.
   */
  const mitFilterzeile = Boolean(gewerkFilter || standFilter);
  const ohneEinschraenkung = !suche.trim() && filter === 'alle' && !nurMehrfach && !mitFilterzeile;
  const paketTrifft = (p: PlanDocument) => Boolean(suche.trim()) && !mitFilterzeile && treffer.has(p.id);
  /** Setzt alles zurück, was die Liste einschränkt – auch Suche, Art und „Codierung mehrfach vergeben“. */
  const filterLoeschen = () => {
    setSuche('');
    setFilter('alle');
    setNurMehrfach(false);
    setGewerkWahl('');
    setStandFilter('');
  };
  const paketGruppen = pakete
    .map((paket) => ({ paket, oben: obereEbene.filter((d) => paketIdVon(d) === paket.id) }))
    .filter((g) => g.oben.length > 0 || ohneEinschraenkung || paketTrifft(g.paket));
  const ohnePaket = obereEbene.filter((d) => !paketIdVon(d));
  /** Angezeigte Einträge einer Gruppe – samt der eingerückten Pläne ihrer Verzeichnisse. */
  const zeilenZahl = (oben: PlanDocument[]) => oben.reduce((n, d) => n + 1 + kinderVon(d.id).length, 0);
  const eintraegeText = (n: number) => `${n} ${n === 1 ? 'Eintrag' : 'Einträge'}`;

  const sortieren = (feld: SortFeld) => {
    if (feld === sortFeld) setAbsteigend((a) => !a);
    else {
      setSortFeld(feld);
      setAbsteigend(false);
    }
  };

  /**
   * Spaltenkopf mit Sortierknopf. Bewusst eine Zeichenfunktion und keine hier
   * definierte Komponente: Die wäre bei jedem Zeichnen ein neuer Typ, React
   * hängte den Knopf aus und neu ein – der Tastaturfokus ginge mit jedem
   * Sortieren verloren, ein zweites Enter kehrte die Richtung nicht mehr um.
   */
  const kopf = (feld: SortFeld, inhalt: string, klasse = '') => (
    <th key={feld} className={klasse}>
      <button type="button" className="sort-btn" onClick={() => sortieren(feld)}>
        {inhalt}
        <span className={`sort-pfeil ${sortFeld === feld ? 'aktiv' : ''}`}>
          <Icon name={sortFeld === feld && absteigend ? 'runter' : 'hoch'} size={11} strokeWidth={2.2} />
        </span>
      </button>
    </th>
  );

  const anzahl = (art: DocumentKind) => projektDokumente.filter((d) => d.kind === art).length;

  /**
   * Zelle „Planlauf“: der Stand, nach dem auch gefiltert wird, als Verweis auf den
   * Lauf – ein Klick darauf öffnet keinen Dialog.
   */
  const laufZelle = (d: PlanDocument) => {
    const { run, mitlaufend, stand } = laufVon(d);
    if (!run) return <td className="small tertiary">{stand === 'ohne' ? 'nicht gestartet' : '–'}</td>;
    const titel = mitlaufend ? `Planlauf des Verzeichnisses „${run.name}“ öffnen` : `Planlauf „${run.name}“ öffnen`;
    return (
      <td>
        {/* data-lauf-oeffner: Nach „Zurück“ aus dem Planlauf geht der Fokus wieder hierher (lib/listenZustand.ts) */}
        <button
          type="button"
          className="link-btn pli-laufverweis"
          title={titel}
          aria-label={titel}
          data-lauf-oeffner={d.id}
          onClick={(e) => {
            e.stopPropagation();
            oeffneLauf(run.id);
          }}
        >
          {stand === 'angekuendigt' ? <AngekuendigtBadge /> : <RunStatusBadge status={run.status} />}
          {mitlaufend ? <span className="small tertiary">im Verzeichnis</span> : null}
          <Icon name="chevron" size={12} />
        </button>
      </td>
    );
  };

  /**
   * Der Eingang beim Planlaufmanagement steht noch aus: Der Plan ist
   * angekündigt, aber noch nicht eingegangen – die Zeile wird gelb hinterlegt.
   */
  const wartetAufEingang = (d: PlanDocument) => laufVon(d).stand === 'angekuendigt';
  const anzahlEingang = alle.filter(wartetAufEingang).length;

  /** Der aktuelle Planlauf ist abgeschlossen – die Zeile wird grün hinterlegt (nicht bei einem ersetzten ohne Nachfolger). */
  const abgeschlossen = (d: PlanDocument) => {
    const { run } = laufVon(d);
    return run?.status === 'abgeschlossen' && istAktuellerLauf(run);
  };

  /**
   * Abgelöste und abgebrochene Läufe eines Eintrags. Trat ein neuer Index an
   * die Stelle eines Laufs – nach einem Abbruch oder nach dem Abschluss
   * (Planänderung) –, steht das als Zusatz in der Liste; ebenso ein
   * ersatzloser Abbruch, solange kein weiterer Lauf gestartet wurde und der Plan
   * nicht in einem Verzeichnis mitläuft.
   */
  const abbruchZusatz = (d: PlanDocument) => {
    // Aufgeteilte bzw. wieder gebündelte Läufe sind kein Abbruch des Eintrags
    const laeufe = data.runs.filter((r) => r.documentId === d.id && !laufUeberfuehrt(r));
    const ersetzt = [...laeufe].reverse().find(laufAbgeloest);
    if (ersetzt) {
      const label = INDEX_LABEL[d.kind];
      const neu = neuerIndexVon(ersetzt) || d.index;
      return {
        text: `${label} ${ersetzt.index || '–'} → ${neu}`,
        titel: ersetzt.ersetztDurch
          ? `Planlauf zu ${label} ${ersetzt.index || '–'} abgeschlossen und am ${formatDate(
              ersetzt.ersetztDurch.datum,
            )} durch ${label} ${neu} ersetzt (Planänderung).`
          : `Planlauf zu ${label} ${ersetzt.index || '–'} abgebrochen${
              ersetzt.abbruchDatum ? ` am ${formatDate(ersetzt.abbruchDatum)}` : ''
            } und durch ${label} ${neu} ersetzt.`,
      };
    }
    // Nur noch abgebrochene Läufe: der Eintrag wird nicht weiterverfolgt
    if (laeufe.length > 0 && laeufe.every((r) => r.status === 'abgebrochen') && !laufVon(d).mitlaufend) {
      const letzter = laeufe[laeufe.length - 1];
      return {
        text: 'abgebrochen',
        titel: `Planlauf ersatzlos abgebrochen${
          letzter.abbruchDatum ? ` am ${formatDate(letzter.abbruchDatum)}` : ''
        }.${letzter.abbruchGrund ? ` ${letzter.abbruchGrund}` : ''}`,
      };
    }
    return null;
  };

  /**
   * Öffnet den Dialog eines Eintrags. Verlässt seine Zeile danach die Liste – anderes
   * Gewerk unter einem Filter, gestarteter Planlauf, gelöscht –, geht der Fokus an die
   * nächste Zeile bzw. deren Knopf (`gleichartige`).
   */
  const eintragOeffnen = (doc: PlanDocument, gleichartige: string) => {
    // Dasselbe Element, an das der Dialog den Fokus sonst zurückgibt
    const oeffner = document.activeElement;
    if (oeffner instanceof HTMLElement) fokusInListeHalten(oeffner, gleichartige);
    setDialog({ doc });
  };

  /**
   * Eine Zeile der Planliste. Einträge eines Planpakets rücken eine Stufe ein,
   * Pläne eines Verzeichnisses eine weitere.
   */
  const zeile = (doc: PlanDocument, imPaket: boolean, eingerueckt = false) => {
    const kinder = doc.kind === 'verzeichnis' ? kinderVon(doc.id) : [];
    const offen = !zugeklappt.includes(doc.id);
    const einzug = (imPaket ? 10 : 0) + (eingerueckt ? 24 : 0);
    const hinweise = codeHinweise(doc);
    return (
      <tr
        key={doc.id}
        className={`clickable ${eingerueckt ? 'unterzeile' : ''} ${
          abgeschlossen(doc) ? 'zeile-fertig' : wartetAufEingang(doc) ? 'zeile-eingang' : ''
        } ${gewaehltMenge.has(doc.id) ? 'pli-gewaehlt' : ''}`}
        {...alsKlickZeile(() => eintragOeffnen(doc, 'tr.clickable'))}
        title={
          abgeschlossen(doc)
            ? 'Planlauf abgeschlossen'
            : wartetAufEingang(doc)
              ? `Angekündigt – „${SCHRITT_EINGANG}“ steht noch aus`
              : undefined
        }
      >
        {wahlZelle(
          idsVon(doc),
          doc.kind === 'verzeichnis' && kinder.length > 0
            ? `Planverzeichnis „${doc.titel}“ samt Plänen wählen`
            : `${DOCUMENT_KIND_LABEL[doc.kind]} „${doc.titel}“ wählen`,
        )}
        <td className="num tertiary" style={{ paddingLeft: imPaket ? 24 : undefined }}>
          {nummern.get(doc.id) ?? '–'}
        </td>
        {/* Der Pfeil steht zwischen Nummer und Symbol; Symbol und Titel eines
            untergeordneten Plans rücken gemeinsam ein – wie in den Planläufen. */}
        <td className="small" style={{ paddingLeft: 36 + einzug }}>
          <span className="row" style={{ gap: 9 }}>
            {kinder.length > 0 ? (
              <button
                type="button"
                className={`chev-btn chev-vorn ${offen ? 'offen' : ''}`}
                title={offen ? 'Pläne ausblenden' : 'Pläne anzeigen'}
                aria-label="Pläne des Verzeichnisses anzeigen"
                onClick={(e) => {
                  e.stopPropagation();
                  klappen(doc.id);
                }}
              >
                <Icon name="chevron" size={13} />
              </button>
            ) : null}
            <DocKindIcon kind={doc.kind} />
            {DOCUMENT_KIND_LABEL[doc.kind]}
          </span>
        </td>
        <td style={{ paddingLeft: eingerueckt ? 38 : undefined }}>
          <span className="row" style={{ gap: 9, alignItems: 'flex-start' }}>
            <span style={{ minWidth: 0 }}>
              <span className="num">
                {doc.nummer}
                {hinweise.length > 0 ? (
                  <span
                    className="ml-1 inline-block align-[-2px] text-orange-text"
                    role="img"
                    aria-label={`Hinweise zur Codierung: ${hinweise.join(' ')}`}
                    title={hinweise.join('\n')}
                  >
                    <Icon name="warnung" size={13} />
                  </span>
                ) : null}
                {doc.index ? ` · ${INDEX_LABEL[doc.kind]} ${doc.index}` : ''}
              </span>
              <div>
                <strong>{doc.titel}</strong>
                {kinder.length > 0 ? (
                  <span className="small tertiary">
                    {' '}
                    · {kinder.length} {kinder.length === 1 ? 'Plan' : 'Pläne'}
                  </span>
                ) : null}
                {wartetAufEingang(doc) ? (
                  <span className="badge gelb" style={{ marginLeft: 6 }} title={`„${SCHRITT_EINGANG}“ steht noch aus`}>
                    Angekündigt
                  </span>
                ) : null}
                {doc.kind === 'verzeichnis' && !verzeichnisGebuendelt(doc) ? (
                  <span className="badge zusatz" title="Jeder Plan dieses Verzeichnisses hat einen eigenen Planlauf">
                    Pläne einzeln
                  </span>
                ) : null}
                {doc.kind === 'plan' &&
                doc.parentId &&
                doc.eigenerLauf &&
                verzeichnisGebuendelt(alle.find((x) => x.id === doc.parentId) ?? {}) ? (
                  <span className="badge zusatz" title="Eigener Planlauf – der Plan läuft nicht im Planlauf des Verzeichnisses mit">
                    eigener Lauf
                  </span>
                ) : null}
                {(() => {
                  const zusatz = abbruchZusatz(doc);
                  return zusatz ? (
                    <span className="badge zusatz" title={zusatz.titel}>
                      {zusatz.text}
                    </span>
                  ) : null;
                })()}
              </div>
            </span>
          </span>
        </td>
        <td className="small muted">{doc.gewerk || '–'}</td>
        <td className="small muted col-optional">{verzeichnisName(doc) || '–'}</td>
        <td className="small">{doc.eingangSoll ? formatDate(doc.eingangSoll) : '–'}</td>
        {laufZelle(doc)}
        <td className="actions">
          <button
            type="button"
            className="btn-icon"
            aria-label="Eintrag bearbeiten"
            title="Stammdaten bearbeiten"
            onClick={(e) => {
              e.stopPropagation();
              eintragOeffnen(doc, 'td.actions .btn-icon');
            }}
          >
            <Icon name="bearbeiten" size={15} />
          </button>
        </td>
      </tr>
    );
  };

  /** Einträge einer Gruppe samt der Pläne ihrer Verzeichnisse. */
  const gruppenZeilen = (oben: PlanDocument[], imPaket: boolean) =>
    oben.map((doc) => (
      <Fragment key={doc.id}>
        {zeile(doc, imPaket)}
        {doc.kind === 'verzeichnis' && !zugeklappt.includes(doc.id)
          ? kinderVon(doc.id).map((plan) => zeile(plan, imPaket, true))
          : null}
      </Fragment>
    ));

  /**
   * Kopfzeile eines Planpakets: auf- und zuklappen, bearbeiten. Die Spalte
   * „Planverzeichnis“ behält eine eigene Zelle, damit die Zeile auf schmalen
   * Bildschirmen, wo sie ausgeblendet ist, nicht verrutscht.
   */
  const paketZeile = (paket: PlanDocument, oben: PlanDocument[]) => {
    const offen = !zugeklappt.includes(paket.id);
    const leer = !alle.some((d) => paketIdVon(d) === paket.id);
    return (
      <tr key={paket.id} className="paket-zeile clickable" {...alsKlickZeile(() => setPaketDialog({ paket }))}>
        {wahlZelle(gruppenIds(oben), `Einträge des Planpakets „${paket.titel}“ wählen`)}
        <td colSpan={4}>
          <span className="row" style={{ gap: 9 }}>
            <button
              type="button"
              className={`gruppe-btn ${offen ? 'offen' : ''}`}
              style={{ width: 'auto' }}
              title={offen ? 'Einträge ausblenden' : 'Einträge anzeigen'}
              aria-label="Einträge des Planpakets anzeigen"
              onClick={(e) => {
                e.stopPropagation();
                klappen(paket.id);
              }}
            >
              <span className="chev">
                <Icon name="chevron" size={13} />
              </span>
            </button>
            <DocKindIcon kind="paket" />
            <span style={{ minWidth: 0 }}>
              {paket.nummer ? <span className="num">{paket.nummer}</span> : null}
              <div>
                <strong>{paket.titel}</strong>
                <span className="small tertiary">
                  {' '}
                  · Planpaket · {leer ? 'noch nichts zugeordnet' : eintraegeText(zeilenZahl(oben))}
                  {paket.gewerk ? ` · ${paket.gewerk}` : ''}
                </span>
              </div>
            </span>
          </span>
        </td>
        <td className="col-optional" />
        <td />
        <td />
        <td className="actions">
          <button
            type="button"
            className="btn-icon"
            aria-label="Planpaket bearbeiten"
            title="Planpaket bearbeiten"
            onClick={(e) => {
              e.stopPropagation();
              setPaketDialog({ paket });
            }}
          >
            <Icon name="bearbeiten" size={15} />
          </button>
        </td>
      </tr>
    );
  };

  const keineZeilen = paketGruppen.length === 0 && ohnePaket.length === 0;
  const nurSuche = filter === 'alle' && !nurMehrfach && !mitFilterzeile;

  return (
    <div className="stack">
      <div className="row-between wrap">
        <div className="row wrap">
          <Segmented<Filter>
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'alle', label: `Alle (${alle.length})` },
              { value: 'plan', label: 'Pläne' },
              { value: 'verzeichnis', label: 'Verzeichnisse' },
            ]}
          />
          <Search value={suche} onChange={setSuche} placeholder="Nummer, Titel, Gewerk, Paket …" />
          {mehrfach.length > 0 || nurMehrfach ? (
            <label className="checkbox">
              <input type="checkbox" checked={nurMehrfach} onChange={(e) => setNurMehrfach(e.target.checked)} />
              Codierung mehrfach vergeben ({mehrfach.length})
            </label>
          ) : null}
        </div>
        <div className="row wrap">
          <button type="button" className="btn btn-outline" onClick={() => setImportOffen(true)}>
            <Icon name="importieren" size={14} /> Excel-Import
          </button>
          <button type="button" className="btn btn-outline" onClick={() => setPaketDialog({})}>
            <Icon name="paket" size={14} /> Neues Planpaket
          </button>
          <button type="button" className="btn btn-primary" onClick={() => setDialog({})}>
            <Icon name="plus" size={14} /> Neuer Eintrag
          </button>
        </div>
      </div>

      {/* data-fokus-liste: Verschwindet die Leiste nach einer Sammelaktion, bleibt der Fokus in der Karte (AuswahlLeiste) */}
      <Card data-fokus-liste="">
        <CardHeader
          titel="Planliste"
          sub={
            ohneEinschraenkung
              ? `${anzahl('paket')} ${anzahl('paket') === 1 ? 'Planpaket' : 'Planpakete'} · ${anzahl('plan')} ${
                  anzahl('plan') === 1 ? 'Plan' : 'Pläne'
                } · ${anzahl('verzeichnis')} ${anzahl('verzeichnis') === 1 ? 'Planverzeichnis' : 'Planverzeichnisse'}${
                  anzahlEingang > 0 ? ` · ${anzahlEingang} vor dem Eingang beim PLM` : ''
                }${
                  mehrfachCodierungen > 0
                    ? ` · ${mehrfachCodierungen} ${mehrfachCodierungen === 1 ? 'Codierung' : 'Codierungen'} mehrfach vergeben`
                    : ''
                } · Spaltenüberschrift klicken zum Sortieren`
              : `${gefiltert.length} von ${alle.length} ${alle.length === 1 ? 'Eintrag' : 'Einträgen'} · Spaltenüberschrift klicken zum Sortieren`
          }
        />
        {alle.length > 0 ? (
          <div className="pl-filterzeile" role="group" aria-label="Filter">
            <Icon name="filter" size={14} />
            {gewerke.length > 0 ? (
              <Select
                value={gewerkFilter}
                onChange={setGewerkWahl}
                placeholder="Alle Gewerke"
                aria-label="Gewerk"
                options={gewerke.map((g) => ({ value: g, label: g }))}
              />
            ) : null}
            <Select
              value={standFilter}
              onChange={(v) => setStandFilter(v as PlanlaufStand | '')}
              placeholder="Planlauf: alle"
              aria-label="Planlauf"
              options={PLANLAUF_STAENDE}
            />
            {mitFilterzeile ? (
              <button type="button" className="btn btn-sm btn-ghost" onClick={filterLoeschen}>
                Filter zurücksetzen
              </button>
            ) : null}
          </div>
        ) : null}
        {alle.length === 0 && pakete.length === 0 ? (
          <EmptyState
            icon="plan"
            titel="Noch keine Einträge"
            text="Legen Sie einen Eintrag an oder lesen Sie eine Planliste über „Excel-Import“ ein – mit jedem neuen Eintrag startet zugleich sein Planlauf."
            // Ein Hauptknopf je Ansicht – der steht über der Karte
            action={
              <button type="button" className="btn" onClick={() => setDialog({})}>
                <Icon name="plus" size={14} /> Neuer Eintrag
              </button>
            }
          />
        ) : keineZeilen ? (
          <EmptyState
            icon="suche"
            titel={nurSuche ? 'Kein Eintrag passt zur Suche' : 'Kein Eintrag passt zum Filter'}
            text="Passen Sie Suche oder Filter an."
            action={
              <button type="button" className="btn btn-outline" onClick={filterLoeschen}>
                Filter zurücksetzen
              </button>
            }
          />
        ) : (
          <div className="table-scroll">
            <table className="table">
              <thead>
                <tr>
                  <th className="pli-wahl">
                    <Kaestchen
                      zustand={zustandVon(zeilen.map((d) => d.id))}
                      onChange={() => umschalten(zeilen.map((d) => d.id))}
                      label="Alle sichtbaren Einträge wählen"
                      disabled={zeilen.length === 0}
                    />
                    {gewaehlt.length > 0 ? <AuswahlSprung /> : null}
                  </th>
                  {kopf('lfd', 'Nr.')}
                  {kopf('kind', 'Art')}
                  {kopf('nummer', 'Bezeichnung / Titel')}
                  {kopf('gewerk', 'Gewerk')}
                  {kopf('parent', 'Planverzeichnis', 'col-optional')}
                  {kopf('eingangSoll', 'Eingang Soll')}
                  <th>Planlauf</th>
                  <th className="actions" />
                </tr>
              </thead>
              <tbody>
                {paketGruppen.map(({ paket, oben }) => (
                  <Fragment key={paket.id}>
                    {paketZeile(paket, oben)}
                    {!zugeklappt.includes(paket.id) ? gruppenZeilen(oben, true) : null}
                  </Fragment>
                ))}

                {ohnePaket.length > 0 && paketGruppen.length > 0 ? (
                  <tr className="paket-zeile ohne-paket">
                    {wahlZelle(gruppenIds(ohnePaket), 'Einträge ohne Planpaket wählen')}
                    <td colSpan={4}>
                      <button
                        type="button"
                        className={`gruppe-btn ${!zugeklappt.includes(OHNE_PAKET) ? 'offen' : ''}`}
                        onClick={() => klappen(OHNE_PAKET)}
                      >
                        <span className="chev">
                          <Icon name="chevron" size={13} />
                        </span>
                        <span className="small muted">
                          Ohne Planpaket · {eintraegeText(zeilenZahl(ohnePaket))}
                        </span>
                      </button>
                    </td>
                    <td className="col-optional" />
                    <td colSpan={3} />
                  </tr>
                ) : null}
                {paketGruppen.length === 0 || !zugeklappt.includes(OHNE_PAKET)
                  ? gruppenZeilen(ohnePaket, paketGruppen.length > 0)
                  : null}
              </tbody>
            </table>
          </div>
        )}
        <AuswahlLeiste
          anzahl={gewaehlt.length}
          text={`${eintraegeText(gewaehlt.length)} ausgewählt`}
          onAufheben={() => setAuswahl([])}
        >
          <button
            type="button"
            className="btn btn-sm btn-outline"
            onClick={() => setSammel({ aktion: 'paket', ids: gewaehlt })}
          >
            <Icon name="paket" size={13} /> Planpaket zuweisen …
          </button>
          <button
            type="button"
            className="btn btn-sm btn-outline"
            onClick={() => setSammel({ aktion: 'neues-paket', ids: gewaehlt })}
          >
            <Icon name="plus" size={13} /> Neues Planpaket aus Auswahl …
          </button>
          <button
            type="button"
            className="btn btn-sm btn-outline"
            onClick={() => setSammel({ aktion: 'verzeichnis', ids: gewaehlt })}
          >
            <Icon name="verzeichnis" size={13} /> Planverzeichnis zuordnen …
          </button>
          <button
            type="button"
            className="btn btn-sm btn-outline"
            onClick={() => setSammel({ aktion: 'aendern', ids: gewaehlt })}
          >
            <Icon name="bearbeiten" size={13} /> Gewerk/Planungsphase …
          </button>
          <button
            type="button"
            className="btn btn-sm btn-outline"
            onClick={() => setSammel({ aktion: 'eingang', ids: gewaehlt })}
          >
            <Icon name="kalender" size={13} /> Eingang Soll …
          </button>
          <button
            type="button"
            className="btn btn-sm btn-outline"
            onClick={() => setSammel({ aktion: 'index', ids: gewaehlt })}
          >
            <Icon name="plus" size={13} /> Neuer Index …
          </button>
          <button
            type="button"
            className="btn btn-sm btn-outline"
            onClick={() => setSammel({ aktion: 'workflow', ids: gewaehlt })}
          >
            <Icon name="kette" size={13} /> Workflow ändern …
          </button>
          <button
            type="button"
            className="btn btn-sm btn-outline"
            onClick={() => setSammel({ aktion: 'abbrechen', ids: gewaehlt })}
          >
            <Icon name="schliessen" size={13} /> Planläufe abbrechen …
          </button>
          <button
            type="button"
            className="btn btn-sm btn-danger"
            onClick={() => setSammel({ aktion: 'loeschen', ids: gewaehlt })}
          >
            <Icon name="loeschen" size={13} /> Löschen …
          </button>
        </AuswahlLeiste>
      </Card>

      {importOffen ? <PlaeneImport project={project} onClose={() => setImportOffen(false)} /> : null}

      {dialog ? (
        <PlanDialog
          project={project}
          // Der heutige Stand des Eintrags: Nachträge im Dialog (bündeln, herauslösen …) ändern ihn, während er offen ist
          doc={data.documents.find((d) => d.id === dialog.doc?.id) ?? dialog.doc}
          onClose={() => setDialog(null)}
          oeffneLauf={oeffneLauf}
        />
      ) : null}

      {paketDialog ? (
        <PaketDialog project={project} paket={paketDialog.paket} onClose={() => setPaketDialog(null)} />
      ) : null}

      {sammel?.aktion === 'paket' ? (
        <PaketZuweisenDialog
          project={project}
          ids={sammel.ids}
          onClose={() => setSammel(null)}
          onFertig={() => setAuswahl([])}
        />
      ) : null}
      {sammel?.aktion === 'neues-paket' ? (
        <PaketDialog
          project={project}
          auswahl={sammel.ids}
          onAngelegt={() => setAuswahl([])}
          onClose={() => setSammel(null)}
        />
      ) : null}
      {sammel?.aktion === 'verzeichnis' ? (
        <VerzeichnisZuordnenDialog
          project={project}
          ids={sammel.ids}
          onClose={() => setSammel(null)}
          onFertig={() => setAuswahl([])}
        />
      ) : null}
      {sammel?.aktion === 'aendern' ? (
        <EintraegeAendernDialog
          project={project}
          ids={sammel.ids}
          onClose={() => setSammel(null)}
          onFertig={() => setAuswahl([])}
        />
      ) : null}
      {sammel?.aktion === 'eingang' ? (
        <EingangSollDialog
          project={project}
          ids={sammel.ids}
          onClose={() => setSammel(null)}
          onFertig={() => setAuswahl([])}
        />
      ) : null}
      {sammel?.aktion === 'index' ? (
        <NeuerIndexSammelDialog ids={sammel.ids} onClose={() => setSammel(null)} onFertig={() => setAuswahl([])} />
      ) : null}
      {sammel?.aktion === 'workflow' ? (
        <WorkflowAendernDialog
          project={project}
          ids={sammel.ids}
          onClose={() => setSammel(null)}
          onFertig={() => setAuswahl([])}
        />
      ) : null}
      {sammel?.aktion === 'abbrechen' ? (
        <LaeufeAbbrechenDialog ids={sammel.ids} onClose={() => setSammel(null)} onFertig={() => setAuswahl([])} />
      ) : null}
      {sammel?.aktion === 'loeschen' ? (
        <EintraegeLoeschenDialog ids={sammel.ids} onClose={() => setSammel(null)} onFertig={() => setAuswahl([])} />
      ) : null}
    </div>
  );
}

/**
 * Hinweis im Eintragsdialog zum Lauf des Eintrags – je nach Status. Mit
 * `verzeichnisLauf` ist es der Lauf des Verzeichnisses, in dem ein Plan
 * mitläuft (siehe mitlaufHinweis): Ein ersatzloser Abbruch verfolgt dann das
 * Verzeichnis nicht weiter.
 */
function laufHinweis(data: AppData, run: PlanRun, kind: DocumentKind, verzeichnisLauf = false): string {
  if (run.status === 'laufend') return `Für diesen Eintrag läuft der Planlauf „${run.name}“. Die Schritte werden dort gepflegt.`;
  if (run.status === 'abgeschlossen') {
    const ende = laufEnde(data, run);
    const satz = ende
      ? `Der Planlauf „${run.name}“ ist am ${formatDate(ende)} abgeschlossen`
      : `Der Planlauf „${run.name}“ ist abgeschlossen`;
    // Ersetzt, aber ohne Nachfolger (gelöscht): Für den Eintrag lässt sich ein neuer Lauf starten
    return run.ersetztDurch ? `${satz} – ${ersetztHinweis(run, kind)}.` : `${satz}.`;
  }
  const am = run.abbruchDatum ? ` am ${formatDate(run.abbruchDatum)}` : '';
  const grund = run.abbruchGrund ? ` Grund: ${run.abbruchGrund}` : '';
  if (run.abbruchArt === 'neuer_index') {
    return `Der Planlauf „${run.name}“ wurde${am} abgebrochen (${abbruchHinweis(run, kind)}).${grund}`;
  }
  return verzeichnisLauf
    ? `Der Planlauf „${run.name}“ wurde${am} ersatzlos abgebrochen – das Verzeichnis wird nicht weiterverfolgt.${grund}`
    : `Der Planlauf „${run.name}“ wurde${am} ersatzlos abgebrochen – der Eintrag wird nicht weiterverfolgt.${grund}`;
}

/**
 * Hinweis beim Plan, der im Lauf seines Verzeichnisses mitläuft – ebenso nach
 * dem Status dieses Laufs: läuft er nicht mehr, folgt dessen Stand. Ein eben
 * gewähltes Verzeichnis (`gewaehlt`) gilt erst nach dem Speichern.
 */
function mitlaufHinweis(data: AppData, run: PlanRun | undefined, gewaehlt: boolean): string {
  if (!run) return 'Dieser Plan läuft im Planlauf des Verzeichnisses mit.';
  if (run.status === 'laufend') {
    return `${gewaehlt ? 'Nach dem Speichern läuft dieser Plan' : 'Dieser Plan läuft'} im Planlauf des Verzeichnisses mit („${run.name}“).`;
  }
  const mit = gewaehlt ? 'Nach dem Speichern gehört dieser Plan zum Planlauf des Verzeichnisses.' : 'Dieser Plan lief im Planlauf des Verzeichnisses mit.';
  return `${mit} ${laufHinweis(data, run, 'verzeichnis', true)}`;
}

/** Die Felder des Eintragsdialogs nach dem gespeicherten Eintrag – ohne Eintrag leer. */
function formAus(doc: PlanDocument | undefined) {
  return {
    kind: doc?.kind ?? ('plan' as DocumentKind),
    parentId: doc?.parentId ?? (null as ID | null),
    paketId: doc?.paketId ?? (null as ID | null),
    nummer: doc?.nummer ?? '',
    titel: doc?.titel ?? '',
    index: doc?.index ?? '',
    gewerk: doc?.gewerk ?? '',
    planungsphase: doc?.planungsphase ?? '',
    eingangSoll: doc?.eingangSoll ?? '',
    datum: doc?.datum ?? '',
    bemerkung: doc?.bemerkung ?? '',
    planlaufModus: doc?.planlaufModus ?? 'gebuendelt',
  };
}

type EintragsForm = ReturnType<typeof formAus>;

/** Die Felder, in denen das Formular vom gespeicherten Stand abweicht. */
const geaenderteFelder = (form: EintragsForm, gespeichert: EintragsForm): Partial<EintragsForm> =>
  Object.fromEntries(Object.entries(form).filter(([feld, wert]) => wert !== gespeichert[feld as keyof EintragsForm]));

/** Felder, deren Eingabe beim Schließen eines neuen Eintrags verloren ginge – Art, Planpaket und Planverzeichnis sind nur gewählt. */
const GETIPPTE_FELDER = [
  'nummer',
  'titel',
  'index',
  'gewerk',
  'planungsphase',
  'eingangSoll',
  'datum',
  'bemerkung',
] as const satisfies readonly (keyof EintragsForm)[];

/**
 * Anlage und Pflege eines Eintrags. Beim Anlegen – und bei Einträgen ohne
 * Planlauf – gehört der Workflow dazu, sodass Eintrag und Planlauf
 * gemeinsam entstehen. Hat der Eintrag einen Lauf, nennt der Dialog dessen
 * Status (läuft, abgeschlossen, abgebrochen) mit „Planlauf öffnen“ und – beim
 * aktuellen eigenen Lauf – „Neuer Index …“ bzw. „Neue Ausgabe …“
 * (NeuerIndexDialog; was im Dialog sonst geändert ist, gilt mit dem neuen
 * Index), beim laufenden dazu „Planlauf abbrechen …“ (AbbruchDialog wie im
 * Planlauf). Läuft das Verzeichnis eines Plans mit eigenem Lauf gebündelt,
 * steht dort auch „Im Verzeichnis bündeln …“ (BuendelnDialog des
 * Verzeichnisses).
 *
 * Was im Dialog geändert ist, geht nicht still verloren: Nachträge am Planlauf
 * (bündeln, herauslösen, alle Pläne einzeln weiterführen, ersatzlos abbrechen)
 * lassen ihn offen – geänderte Felder bleiben stehen, unveränderte übernehmen
 * den neuen Stand (`grundlage`). Ein neuer Index nimmt die Änderungen mit, auch
 * aus „Planlauf abbrechen …“. „Planlauf öffnen“ führt aus dem Dialog und fragt
 * mit ungespeicherten Änderungen erst „Änderungen verwerfen?“ – ebenso Kreuz,
 * Escape, „Abbrechen“, „Zurück“ des Browsers und Neuladen (useVerwerfenFrage).
 * Beim Anlegen zählen dabei getippte Angaben, ein aus der Auswahl angelegtes
 * Planverzeichnis und angepasste Schritte, nicht die bloße Wahl von Art,
 * Planpaket, Planverzeichnis oder Workflow (`geaendert`). Wer den Workflow
 * wechselt und zurückwechselt, findet seine angepassten Schritte wieder
 * (useWorkflowWahl).
 *
 * Ist der Index im Dialog geändert, fragt „Speichern“ erst nach
 * (IndexFrage): „Nur berichtigen“ zieht Name und Index des Laufs nach
 * (eintragBerichtigen), „Neuer Index – neuer Planlauf …“ öffnet den
 * NeuerIndexDialog – ebenso nach einem ersatzlosen Abbruch (dann startet ein
 * neuer Planlauf wie im Planlisten-Import, `ersatzlosAbgebrochenerLauf`). Ohne
 * Rückfrage gilt der erste Index eines Plans, der noch nicht eingegangen ist
 * (`indexNachtragbar`): Eintrag und Lauf bekommen ihn, der Lauf läuft weiter. Ab
 * dem zweiten Indexstand – beim Plan, der im Verzeichnis mitläuft, ab dem ersten –
 * listet er alle Planläufe des Eintrags (IndexStaende).
 *
 * Neuer Eintrag: Vorgewählt ist der zuletzt im Projekt verwendete Workflow,
 * Projektvarianten stehen zuerst (workflowAuswahl.ts). Platzhalter der
 * Plancodierung ist das Beispiel des Pflichtenhefts (beispielCodeFuer); gegen
 * sein Schema geprüft wird sie nicht. Trägt ein Eintrag die Codierung schon
 * (gleicheCodierung), warnt der Dialog „Codierung bereits vorhanden – …“ und
 * bietet bei einem aktuellen eigenen Planlauf „Neuer Index …“ an – derselbe
 * NeuerIndexDialog wie im Planlauf; er legt nichts doppelt an. Mit „Weiteren
 * Eintrag anlegen“ bleibt der Dialog nach dem Anlegen offen: Planpaket,
 * Planverzeichnis, Gewerk, Planungsphase, Eingang Soll und Workflow bleiben
 * stehen (`fertig`).
 *
 * Steht in der Planliste und im Kopf des Planlaufs („Eintrag bearbeiten …“);
 * dort entfällt „Planlauf öffnen“ für den Lauf, der schon offen ist.
 */
export function PlanDialog({
  project,
  doc,
  onClose,
  oeffneLauf,
  offenerLauf,
  onGeloescht,
}: {
  project: Project;
  doc?: PlanDocument;
  onClose: () => void;
  /** Öffnet einen Planlauf – nach dem Start bzw. über „Planlauf öffnen“. */
  oeffneLauf: (runId: ID) => void;
  /** Der Planlauf, aus dem der Dialog geöffnet wurde. */
  offenerLauf?: ID;
  /** Nach dem Löschen des Eintrags (samt seiner Planläufe). */
  onGeloescht?: () => void;
}) {
  const {
    data,
    addDocument,
    updateDocument,
    eintragBerichtigen,
    deleteDocument,
    addRun,
    planHerausloesen,
    verzeichnisAufteilen,
  } = useStore();
  const toast = useToast();
  const melden = useErfolgsmeldung();
  const [loeschen, setLoeschen] = useState(false);
  /** Lauf, der statt gelöscht zu werden ersatzlos abgebrochen werden soll (Angebot der Löschrückfrage). */
  const [abbruchId, setAbbruchId] = useState<ID | null>(null);
  const abbruchLauf = data.runs.find((r) => r.id === abbruchId);
  const [nachtrag, setNachtrag] = useState<'herausloesen' | 'aufteilen' | 'buendeln' | null>(null);

  const vorlagen = data.templates.filter((t) => t.projectId === null || t.projectId === project.id);
  const kontakte = data.contacts.filter((c) => c.projectId === project.id);
  const rollen = data.roles.filter((r) => r.projectId === project.id);
  // Ein überführter oder durch einen neuen Index abgelöster Lauf belegt den Eintrag nicht
  // (belegtEintrag) – sonst ließe sich nach dem Löschen seines Nachfolgers kein Lauf mehr starten.
  const vorhandenerLauf = doc ? data.runs.find((r) => r.documentId === doc.id && belegtEintrag(r)) : undefined;
  /** Der Lauf, dessen Status der Dialog nennt (laufend, sonst abgeschlossen, sonst abgebrochen). */
  const eigenerLauf = doc ? massgeblicherLauf(data.runs, doc.id) : undefined;

  const [form, setForm] = useState(() => formAus(doc));
  /**
   * Der gespeicherte Stand, auf dem das Formular fußt. Ändert ein Nachtrag den
   * Eintrag (planlaufModus, eingangSoll), während der Dialog offen ist,
   * übernehmen ihn die Felder, die niemand geändert hat – sonst schriebe
   * „Speichern“ den Stand vom Öffnen zurück.
   */
  const [grundlage, setGrundlage] = useState(doc);
  if (doc && doc !== grundlage) {
    setGrundlage(doc);
    setForm((f) => ({ ...formAus(doc), ...geaenderteFelder(f, formAus(grundlage)) }));
  }

  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));

  /** Planverzeichnisse des Projekts – mögliche „Eltern“ eines Plans. */
  const moeglicheEltern = data.documents.filter(
    (d) => d.projectId === project.id && d.id !== doc?.id && d.kind === 'verzeichnis',
  );

  // Plan eines Verzeichnisses: gehört automatisch zu dessen Planpaket. Wurde das gewählte in einem anderen Fenster
  // gelöscht, steht im Feld „– Einzelplan –“ – und so gilt der Plan auch: eigener Planlauf, kein Verweis
  const eltern = moeglicheEltern.find((d) => d.id === form.parentId);
  const untergeordnet = form.kind === 'plan' && eltern !== undefined;
  /** Eigener aktueller Lauf (istAktuellerLauf) – den behält ein Plan auch beim Verschieben. */
  const eigenerAktiverLauf = doc ? data.runs.find((r) => r.documentId === doc.id && istAktuellerLauf(r)) : undefined;
  // Ein Plan läuft im Lauf seines Verzeichnisses mit, wenn dieses gebündelt ist
  // und der Plan nicht herausgelöst wurde.
  const laeuftMit =
    untergeordnet && !eigenerAktiverLauf && !doc?.eigenerLauf && verzeichnisGebuendelt(eltern);
  // Ein Verzeichnis mit einzeln laufenden Plänen ordnet nur – ohne eigenen Lauf.
  const verzeichnisEinzeln = form.kind === 'verzeichnis' && form.planlaufModus === 'einzeln';
  /**
   * Gebündeltes Verzeichnis des Plans, das noch nie einen Planlauf hatte – etwa
   * eben aus der Auswahl angelegt. Sein Lauf startet mit dem Speichern des Plans.
   * Ein abgebrochener Verzeichnislauf startet dagegen nicht von selbst neu.
   */
  const verzeichnisOhneLauf =
    form.kind === 'plan' &&
    eltern &&
    verzeichnisGebuendelt(eltern) &&
    !data.runs.some((r) => r.documentId === eltern.id && belegtEintrag(r))
      ? eltern
      : undefined;
  /** In einem anderen Fenster gelöscht – der Dialog lässt sich dann nicht mehr speichern (GeloeschtHinweis). */
  const geloescht = doc !== undefined && !data.documents.some((d) => d.id === doc.id);
  const braucheLauf =
    !geloescht && (Boolean(verzeichnisOhneLauf) || (!vorhandenerLauf && !laeuftMit && !verzeichnisEinzeln));
  /**
   * Die Textangaben ohne Leerzeichen am Rand (etwa aus einer Tabelle kopiert) –
   * so gehen sie in den Bestand, in den Namen des Planlaufs und in die Suche
   * nach den Personen des Gewerks. Sonst hieße der Lauf „Planlauf   Titel  “,
   * das Gewerk „ KIB “ fände seine Funktionen nicht, und der Excel-Import
   * erkennte ein so benanntes Planverzeichnis nicht wieder. Das Gewerk steht in
   * der Schreibweise der Gewerkeliste („lst“ wird „LST“, gewerkWieInListe).
   */
  const texte = {
    nummer: form.nummer.trim(),
    titel: form.titel.trim(),
    index: form.index.trim(),
    gewerk: gewerkWieInListe(gewerkeFuerProjekt(data, project.id), form.gewerk),
    planungsphase: form.planungsphase.trim(),
  };
  /** Eintrag, für den der Planlauf startet: der Eintrag selbst oder das Verzeichnis des Plans. */
  const laufZiel = verzeichnisOhneLauf ?? { ...form, ...texte };

  /* Plancodierung: Platzhalter ist das Beispiel des Schemas, sonst ein Code ohne Umlaut. */
  const plancodierung = project.pflichtenheft?.plancodierung;
  const codePlatzhalter = codierungPlatzhalter(plancodierung, form.kind);
  /**
   * Codierung schon vergeben: Ein anderer Plan bzw. ein anderes
   * Planverzeichnis des Projekts trägt sie (gleicheCodierung). Beim Anlegen
   * bietet der Dialog dann „Neuen Index anlegen …“ für jenen Eintrag an – wenn
   * er einen aktuellen eigenen Planlauf hat (Weg über NeuerIndexDialog, A-28).
   */
  const projektEintraege = data.documents.filter((d) => d.projectId === project.id);
  const gleicherCode = gleicheCodierung({ id: doc?.id, kind: form.kind, nummer: form.nummer }, projektEintraege)[0];
  const gleicherCodeLauf =
    gleicherCode && !doc ? aktuellerEigenerLauf(gleicherCode, projektEintraege, data.runs) : undefined;
  /** „Neuen Index anlegen …“ für den Eintrag mit derselben Codierung. */
  const [indexFuerVorhandenen, setIndexFuerVorhandenen] = useState(false);

  /**
   * „Weiteren Eintrag anlegen“ (nur beim Anlegen): Nach dem Speichern bleibt
   * die Planliste offen, der Dialog leert Codierung, Titel, Index, Datum der
   * Ausgabe und Bemerkung und behält Art, Planpaket, Planverzeichnis, Gewerk,
   * Planungsphase, Eingang Soll und Workflow. Das Eingang Soll bleibt, weil die
   * Pläne einer Lieferung dasselbe haben – ein geleertes Feld fiele beim
   * nächsten Plan nicht auf, und sein erster Schritt rechnete ab dem Start.
   */
  const [weiter, setWeiter] = useState(false);
  /** Nach dem Anlegen: weiter mit dem nächsten Eintrag oder schließen und – nach einem Start – den Lauf öffnen. */
  const fertig = (genutzt: ID | null, runId?: ID) => {
    if (!weiter || doc) {
      schliessen(genutzt);
      if (runId) oeffneLauf(runId);
      return;
    }
    // Ein aus der Auswahl angelegtes Verzeichnis gehört zum Bestand, sobald ein Eintrag es nutzt.
    // Nutzte dieser es nicht (etwa nach „Neuer Index …“ für eine vorhandene Codierung), bleibt es
    // für den nächsten Eintrag gewählt und entfällt erst beim Schließen – gelöscht, während das
    // Formular es noch nennt, hinge der nächste Plan an einem Verzeichnis, das es nicht mehr gibt.
    if (neuesVerzeichnis && neuesVerzeichnis === genutzt) setNeuesVerzeichnis(null);
    // Das Gewerk bleibt – in der Schreibweise, in der es gespeichert wurde
    const naechster = { ...form, gewerk: texte.gewerk, nummer: '', titel: '', index: '', datum: '', bemerkung: '' };
    setForm(naechster);
    setStart(today());
    // Was stehen bleibt, ist gespeichert – ab hier zählt nur, was für den nächsten Eintrag dazukommt
    setVorbelegt({ form: naechster, templateId, start: today() });
    wahl.festhalten();
    requestAnimationFrame(() => document.querySelector<HTMLInputElement>('[data-feld="plan-nummer"]')?.focus());
  };

  // Die Wahl gebündelt/einzeln ist frei, solange weder das Verzeichnis noch
  // seine Pläne einen Lauf haben. Danach geht es nur noch Richtung „einzeln“.
  const planIds = doc ? data.documents.filter((d) => d.parentId === doc.id).map((d) => d.id) : [];
  const modusGesperrt = Boolean(
    doc && data.runs.some((r) => r.documentId === doc.id || planIds.includes(r.documentId)),
  );
  /** Laufender gebündelter Lauf dieses Verzeichnisses – lässt sich aufteilen. */
  const buendelLauf =
    doc?.kind === 'verzeichnis' && verzeichnisGebuendelt(doc)
      ? data.runs.find((r) => r.documentId === doc.id && r.status === 'laufend')
      : undefined;
  /** In den abgeschlossenen Lauf dieses Verzeichnisses lassen sich keine Pläne mehr bündeln – der Satz am Feld nennt den Weg. */
  const buendelnGesperrt = doc?.kind === 'verzeichnis' && abgeschlossenerVerzeichnislauf(doc.id, data.runs) !== undefined;
  /** Die beiden Knöpfe am Feld „Planlauf“ – sein Satz nennt nur einen Weg, den es gibt. */
  const buendelbar = doc !== undefined && !buendelnGesperrt && planeMitEigenemLauf(data.documents, data.runs, doc.id).length > 0;
  const aufteilbar = buendelLauf !== undefined && planIds.length > 0;
  /**
   * Laufender Lauf des Verzeichnisses, aus dem sich dieser Plan herauslösen
   * lässt – nur der des gespeicherten: Dessen Stand übernimmt der Plan
   * (`planHerausloesen`), ein eben gewähltes gilt erst nach „Speichern“.
   */
  const elternLauf =
    doc && laeuftMit && eltern && eltern.id === doc.parentId
      ? data.runs.find((r) => r.documentId === eltern.id && r.status === 'laufend')
      : undefined;
  /**
   * Verzeichnis, in dessen laufenden gebündelten Lauf sich dieser Plan mit
   * eigenem Lauf zurückführen lässt – das Gegenstück zum Herauslösen
   * (`elternLauf`), über denselben BuendelnDialog wie am Verzeichnis. Nur im
   * gespeicherten Verzeichnis: Ein eben gewähltes gilt erst nach „Speichern“.
   * Mit laufendem Lauf ist `abgeschlossenerVerzeichnislauf` stets leer – in einen
   * abgeschlossenen führt auch von hier kein Weg.
   */
  const buendelVerzeichnis =
    doc?.kind === 'plan' &&
    eigenerAktiverLauf &&
    untergeordnet &&
    eltern &&
    eltern.id === doc.parentId &&
    verzeichnisGebuendelt(eltern) &&
    data.runs.some((r) => r.documentId === eltern.id && r.status === 'laufend')
      ? eltern
      : undefined;
  /** Lauf des Verzeichnisses, in dem der Plan mitläuft bzw. ein neuer nach dem Speichern – sein Stand steht im Hinweis. */
  const verzeichnisLauf = laeuftMit && eltern ? massgeblicherLauf(data.runs, eltern.id) : undefined;

  /** Schließt den Dialog und öffnet den Lauf – mit ungespeicherten Änderungen erst nach Rückfrage. */
  const laufOeffnen = (runId: ID) =>
    verwerfen.verwerfen(() => {
      schliessen();
      oeffneLauf(runId);
    });

  /** „Planlauf öffnen“ – nicht für den Lauf, aus dem der Dialog geöffnet wurde. */
  const oeffnenKnopf = (run: PlanRun | undefined) =>
    run && run.id !== offenerLauf ? (
      <button type="button" className="btn btn-sm btn-outline" onClick={() => laufOeffnen(run.id)}>
        Planlauf öffnen
      </button>
    ) : null;
  const ohneEigenenLauf = planIds.filter((id) => !data.runs.some((r) => r.documentId === id && istAktuellerLauf(r))).length;
  const pakete = data.documents.filter((d) => d.projectId === project.id && d.kind === 'paket');

  // Pläne eines Verzeichnisses gehören automatisch zu dessen Planpaket
  const elternPaket = eltern?.paketId ?? null;
  /** Das gewählte Planpaket – ein in einem anderen Fenster gelöschtes zählt nicht, wie das Feld es zeigt. */
  const gewaehltesPaket = pakete.find((p) => p.id === form.paketId)?.id ?? null;
  const wirksamesPaket = untergeordnet ? elternPaket : gewaehltesPaket;

  /** Anlage eines Planverzeichnisses bzw. Planpakets direkt aus der Auswahl. */
  const [schnell, setSchnell] = useState<'verzeichnis' | 'paket' | null>(null);
  /** Aus der Auswahl angelegtes Planverzeichnis – entfällt wieder, wenn der Plan es nicht nutzt. */
  const [neuesVerzeichnis, setNeuesVerzeichnis] = useState<ID | null>(null);

  /** Schließt den Dialog ohne Rückfrage; ein angelegtes, aber nicht genutztes Verzeichnis wird verworfen. */
  const schliessen = (genutzt?: ID | null) => {
    if (neuesVerzeichnis && neuesVerzeichnis !== genutzt) deleteDocument(neuesVerzeichnis);
    verwerfen.loslassen();
    onClose();
  };

  /**
   * Ein Planverzeichnis entsteht gebündelt und dem Plan übergeordnet. Seinen
   * Planlauf startet es mit dem Speichern des Plans – nach dem Workflow im
   * Dialog; der Plan läuft darin mit.
   */
  const schnellAnlegen = (art: 'verzeichnis' | 'paket', titel: string, nummer: string) => {
    const neu = {
      projectId: project.id,
      kind: art,
      parentId: null,
      paketId: art === 'verzeichnis' ? gewaehltesPaket : null,
      nummer,
      titel,
      index: '',
      gewerk: texte.gewerk,
      planungsphase: art === 'verzeichnis' ? texte.planungsphase : '',
      eingangSoll: null,
      datum: null,
      bemerkung: '',
    };
    const id = addDocument(neu);
    if (art === 'paket') {
      set('paketId', id);
      toast('Planpaket angelegt.');
      return;
    }
    // Ein zuvor angelegtes, ungenutztes Verzeichnis ersetzt das neue
    if (neuesVerzeichnis) deleteDocument(neuesVerzeichnis);
    setNeuesVerzeichnis(id);
    set('parentId', id);
    toast('Planverzeichnis angelegt – sein Planlauf startet mit dem Speichern.');
  };

  // Vorgewählt ist der zuletzt im Projekt verwendete Workflow (workflowAuswahl.ts); Schritte, die über
  // „Individueller Workflow“ für diesen Planlauf angepasst sind, bleiben je Workflow gemerkt
  const wahl = useWorkflowWahl(vorlagen, zuletztVerwendeterWorkflow(data, project.id, vorlagen)?.id ?? '');
  const { templateId, steps } = wahl;
  const [start, setStart] = useState(today());
  /** Angaben, Workflow und Start beim Öffnen bzw. nach „Weiteren Eintrag anlegen“ – was davon abweicht, ist eine Änderung. */
  const [vorbelegt, setVorbelegt] = useState({ form, templateId, start });

  const andereAngaben = geaenderteFelder(form, doc ? formAus(doc) : vorbelegt.form);
  const geaendert =
    // Beim Anlegen zählt, was getippt ist – eine bloße Wahl ist mit einem Klick wiederholt
    (doc
      ? Object.keys(andereAngaben).length > 0 || templateId !== vorbelegt.templateId
      : GETIPPTE_FELDER.some((feld) => feld in andereAngaben)) ||
    start !== vorbelegt.start ||
    wahl.ungenutzteAnpassung ||
    neuesVerzeichnis !== null;
  const verwerfen = useVerwerfenFrage({
    geaendert,
    text: doc ? 'Die Änderungen an diesem Eintrag gehen verloren.' : 'Die Angaben zu diesem Eintrag gehen verloren.',
    onClose: () => schliessen(),
  });

  /**
   * Besetzung einer Rolle: Bei Rollen mit Gewerkbezug zählt die Zuordnung für
   * das Gewerk des Eintrags, sonst die gewerkübergreifende Zuordnung.
   */
  const kontaktFuerRolle = (roleName: string): ID | null =>
    kontaktFuerRolleUndGewerk(kontakte, rollen, roleName, laufZiel.gewerk);

  /** Die Angaben des Dialogs, wie sie in den Bestand gehen. */
  const werteAusForm = () => ({
    ...form,
    ...texte,
    eingangSoll: form.eingangSoll || null,
    datum: form.kind === 'verzeichnis' ? form.datum || null : null,
    parentId: untergeordnet ? eltern.id : null,
    paketId: wirksamesPaket,
    planlaufModus: form.kind === 'verzeichnis' ? form.planlaufModus : undefined,
    // Ein Plan, der schon einen eigenen Lauf hat, behält ihn – auch wenn er
    // in ein gebündeltes Verzeichnis verschoben wird.
    eigenerLauf: untergeordnet && (doc?.eigenerLauf || Boolean(eigenerAktiverLauf)) ? true : undefined,
  });

  /** „Neuer Index …“ bzw. „Neue Ausgabe …“: der Dialog dazu, vorbelegt aus dem Eintragsdialog. */
  const [neuerIndex, setNeuerIndex] = useState<{
    index?: string;
    eingangSoll?: string;
    eintrag: Partial<PlanDocument>;
  } | null>(null);
  /** Der aktuelle eigene Lauf des Eintrags – nur für ihn gibt es einen neuen Index. */
  const indexLauf =
    doc && eigenerLauf && istAktuellerLauf(eigenerLauf) && hatEigenenPlanlauf(doc, data.documents)
      ? eigenerLauf
      : undefined;
  /**
   * Lauf, für den ein geänderter Index nachfragt: der aktuelle eigene oder – wie im
   * Planlisten-Import – der ersatzlos abgebrochene eines Eintrags ohne aktuellen Lauf;
   * „Neuer Index – neuer Planlauf …“ startet dann einen neuen Planlauf.
   */
  const frageLauf =
    indexLauf ??
    (doc && hatEigenenPlanlauf(doc, data.documents) ? ersatzlosAbgebrochenerLauf(doc.id, data.runs) : undefined);
  const worte = indexWorte(doc ?? form);
  const indexAnders = Boolean(doc) && texte.index !== (doc?.index ?? '').trim();
  /** Der Eintrag hat noch keinen Index, und der Plan ist noch nicht eingegangen: Der erste wird ohne Rückfrage nachgetragen. */
  const nachtragbar = Boolean(doc && indexNachtragbar(doc, data.documents, data.runs));
  /** Der Index des Eintrags ist im Dialog geändert, und er hat einen solchen Lauf – Rückfrage beim Speichern. */
  const indexGeaendert = Boolean(frageLauf) && indexAnders && !nachtragbar;
  /** Rückfrage „Index geändert“: nur berichtigen oder neuer Index mit neuem Planlauf. */
  const [indexFrage, setIndexFrage] = useState(false);

  /**
   * Die Änderungen des Dialogs für einen neuen Index – in „Neuer Index …“ und
   * „Planlauf abbrechen …“ gleich: Ein geänderter Index und ein geändertes
   * Eingang Soll füllen dessen Felder vor, alles andere gilt mit dem neuen
   * Index (ein Schritt im Store).
   */
  const angabenFuerNeuenIndex = () => {
    const { index: _index, eingangSoll: _eingang, ...eintrag } = werteAusForm();
    return {
      index: texte.index !== (doc?.index ?? '').trim() ? texte.index : undefined,
      eingangSoll: form.eingangSoll !== (doc?.eingangSoll ?? '') ? form.eingangSoll : undefined,
      eintrag,
    };
  };

  const abbruchAngaben = abbruchLauf ? angabenFuerNeuenIndex() : undefined;

  /** Öffnet „Neuer Index …“. */
  const neuenIndexOeffnen = () => {
    if (!texte.titel) {
      toast('Bitte einen Titel angeben.');
      return;
    }
    setNeuerIndex(angabenFuerNeuenIndex());
  };

  /**
   * Speichert den Eintrag. Ist sein Index geändert und hat er einen aktuellen
   * eigenen bzw. ersatzlos abgebrochenen Lauf, fragt der Dialog erst nach
   * (indexFrage); „Nur berichtigen“ speichert dann mit `berichtigen` – Name und
   * Index eines aktuellen Laufs gehen mit, ein abgebrochener bleibt. Der erste
   * Index eines Plans, der noch nicht eingegangen ist (`nachtragbar`), geht ohne
   * Rückfrage ebenso mit.
   */
  const speichern = (berichtigen = false) => {
    if (!texte.titel) {
      toast('Bitte einen Titel angeben.');
      return;
    }
    if (indexGeaendert && !berichtigen) {
      setIndexFrage(true);
      return;
    }
    const werte = werteAusForm();
    const mitLauf = berichtigen || (nachtragbar && indexAnders);
    const eintragAendern = mitLauf ? eintragBerichtigen : updateDocument;

    // Ohne eigenen Planlauf – etwa Pläne eines Verzeichnisses – bleibt es bei
    // den Stammdaten.
    if (!braucheLauf) {
      if (doc) {
        // Mit einem anderen Gewerk wechselt oft die Zuständigkeit – die Meldung nennt, wer die offenen Schritte jetzt hat
        const zustaendigkeit = eintragAendern(doc.id, werte);
        toast(
          mitZustaendigkeitsText(
            mitLauf && indexLauf
              ? `Eintrag aktualisiert – ${worte.label} des Planlaufs berichtigt (${texte.index || 'ohne'}).`
              : 'Eintrag aktualisiert.',
            zustaendigkeit,
          ),
        );
      } else {
        addDocument({ ...werte, projectId: project.id });
        toast(
          verzeichnisLauf?.status === 'laufend'
            ? 'Plan angelegt – er läuft im Planlauf des Verzeichnisses mit.'
            : verzeichnisEinzeln
              ? 'Planverzeichnis angelegt – seine Pläne erhalten ihre Planläufe einzeln.'
              : 'Eintrag angelegt.',
        );
      }
      fertig(werte.parentId);
      return;
    }

    if (steps.length === 0 || steps.some((s) => !s.name.trim())) {
      toast('Bitte jeden Schritt des Workflows benennen.');
      return;
    }

    const documentId = doc ? doc.id : addDocument({ ...werte, projectId: project.id });
    if (doc) eintragAendern(doc.id, werte);
    // Startet der Lauf des Verzeichnisses, trägt er den Eingang des Plans, solange das Verzeichnis keinen hat
    if (verzeichnisOhneLauf && !verzeichnisOhneLauf.eingangSoll && werte.eingangSoll) {
      updateDocument(verzeichnisOhneLauf.id, { eingangSoll: werte.eingangSoll });
    }

    const template = vorlagen.find((t) => t.id === templateId);
    const markiert = laufSchritteAusVorlage(template, steps, kontaktFuerRolle, () => newId('rs'));

    const runId = addRun({
      projectId: project.id,
      documentId: verzeichnisOhneLauf ? verzeichnisOhneLauf.id : documentId,
      templateId: template?.id ?? null,
      templateName: template?.name ?? 'Individuelle Kette',
      name: planlaufName(laufZiel),
      index: laufZiel.index,
      start,
      status: 'laufend',
      abbruchGrund: null,
      abbruchDatum: null,
      abbruchArt: null,
      abbruchNeuerIndex: null,
      steps: markiert,
      bemerkung: '',
      protokoll: [],
      basis: null,
    });

    // Schritte ohne Person – von Hand gewählte Personen und die eigene zählen nicht
    const ohne = schritteOhnePerson(
      markiert.filter((s) => !(s.contactManuell && s.contactId)).map((s) => s.roleName),
      laufZiel.gewerk,
      kontakte,
      rollen,
    );
    const gestartet = verzeichnisOhneLauf
      ? `Planlauf des Verzeichnisses „${verzeichnisOhneLauf.nummer || verzeichnisOhneLauf.titel}“ gestartet – ${
          werte.eigenerLauf ? 'der Plan behält seinen eigenen Planlauf' : 'der Plan läuft darin mit'
        }`
      : doc
        ? 'Planlauf gestartet'
        : 'Eintrag angelegt und Planlauf gestartet';
    // Führt das Projekt das Gewerk nicht (GewerkFeld), nennt die Meldung es – `data` ist noch der Stand vor dem Speichern
    const unbekannt = gewerkNichtInListe(gewerkeFuerProjekt(data, project.id), laufZiel.gewerk)
      ? ` (Gewerk „${laufZiel.gewerk}“ im Projekt unbekannt)`
      : '';
    toast(
      ohne.anzahl > 0
        ? `${gestartet} – ${ohne.anzahl === 1 ? '1 Schritt' : `${ohne.anzahl} Schritte`} noch ohne Person${unbekannt}.`
        : `${gestartet}.`,
    );
    fertig(werte.parentId, runId);
  };

  /** Stand im Planlauf ohne eigenen Start: im Lauf des Verzeichnisses bzw. im eigenen Lauf (nach Status). */
  const laufStand =
    braucheLauf || verzeichnisEinzeln ? null : laeuftMit ? (
      <Callout icon="i">
        <div className="row-between wrap" style={{ gap: 10 }}>
          <span>{mitlaufHinweis(data, verzeichnisLauf, eltern?.id !== doc?.parentId)}</span>
          <span className="row wrap" style={{ gap: 8 }}>
            {elternLauf ? (
              <button type="button" className="btn btn-sm btn-outline" onClick={() => setNachtrag('herausloesen')}>
                Aus dem Verzeichnislauf herauslösen …
              </button>
            ) : null}
            {doc ? oeffnenKnopf(verzeichnisLauf) : null}
          </span>
        </div>
      </Callout>
    ) : eigenerLauf ? (
      <Callout icon="i">
        <div className="row-between wrap" style={{ gap: 10 }}>
          <span>{laufHinweis(data, eigenerLauf, doc?.kind ?? form.kind)}</span>
          <span className="row wrap" style={{ gap: 8 }}>
            {indexLauf ? (
              <button
                type="button"
                className="btn btn-sm btn-outline"
                onClick={neuenIndexOeffnen}
                title="Neuer Planlauf für den geänderten Stand – der bisherige bleibt als Indexstand erhalten"
              >
                {worte.neu} …
              </button>
            ) : null}
            {buendelVerzeichnis ? (
              <button
                type="button"
                className="btn btn-sm btn-outline"
                onClick={() => setNachtrag('buendeln')}
                title="Den Plan im Planlauf des Verzeichnisses mitlaufen lassen – sein eigener Planlauf endet"
              >
                Im Verzeichnis bündeln …
              </button>
            ) : null}
            {/* Derselbe Abbruchdialog wie im Planlauf (ersatzlos oder mit neuem Index) */}
            {indexLauf?.status === 'laufend' ? (
              <button type="button" className="btn btn-sm btn-outline" onClick={() => setAbbruchId(indexLauf.id)}>
                Planlauf abbrechen …
              </button>
            ) : null}
            {oeffnenKnopf(eigenerLauf)}
          </span>
        </div>
      </Callout>
    ) : null;

  return (
    <>
      <Modal
        titel={doc ? `${DOCUMENT_KIND_LABEL[doc.kind]} bearbeiten` : 'Neuer Eintrag'}
        sub={
          doc
            ? doc.nummer + (braucheLauf && !vorhandenerLauf ? ' · Planlauf noch nicht gestartet' : '')
            : 'Stammdaten und Workflow – der Planlauf startet mit dem Eintrag'
        }
        wide={braucheLauf}
        onClose={verwerfen.schliessen}
        klickDanebenSchliesst={false}
        footer={
          <>
            {geloescht ? <GeloeschtHinweis was="Dieser Eintrag" /> : null}
            {doc ? (
              <button type="button" className="btn btn-danger" onClick={() => setLoeschen(true)} disabled={geloescht}>
                <Icon name="loeschen" size={14} /> Löschen
              </button>
            ) : (
              <label className="checkbox" title="Nach dem Anlegen bleibt die Planliste offen; Planpaket, Planverzeichnis, Gewerk, Planungsphase, Eingang Soll und Workflow bleiben stehen.">
                <input type="checkbox" checked={weiter} onChange={(e) => setWeiter(e.target.checked)} />
                Weiteren Eintrag anlegen
              </label>
            )}
            <span className="spacer" />
            <button type="button" className="btn" onClick={verwerfen.schliessen}>
              Abbrechen
            </button>
            <button type="button" className="btn btn-primary" onClick={() => speichern()} disabled={geloescht}>
              {braucheLauf ? (doc ? 'Planlauf starten' : 'Anlegen und Planlauf starten') : 'Speichern'}
            </button>
          </>
        }
      >
        <div className="stack" style={{ gap: 16 }}>
          {/* Wo ein vorhandener Eintrag im Planlauf steht, steht oben – mit „Planlauf öffnen“ */}
          {doc && !geloescht ? laufStand : null}
          <div className="form-grid">
            <Field label="Art">
              <Select
                value={form.kind}
                onChange={(v) => {
                  // Ein Planverzeichnis, das Pläne führt, bleibt eines: Als „Plan“ zeigte es
                  // seine Pläne nicht mehr – sie verschwänden aus der Planliste und liefen,
                  // weil sie weiter an ihm hängen, in keinem Planlauf mit.
                  if (v === 'plan' && doc?.kind === 'verzeichnis' && planIds.length > 0) {
                    toast(
                      `Das Planverzeichnis führt ${planIds.length === 1 ? 'einen Plan' : `${planIds.length} Pläne`} – zum Plan lässt es sich erst machen, wenn es keine mehr führt (im Plan ein anderes Planverzeichnis oder „– Einzelplan –“ wählen).`,
                    );
                    return;
                  }
                  set('kind', v as DocumentKind);
                  if (v !== 'plan') set('parentId', null);
                }}
                options={[
                  { value: 'plan', label: DOCUMENT_KIND_LABEL.plan },
                  { value: 'verzeichnis', label: DOCUMENT_KIND_LABEL.verzeichnis },
                ]}
              />
            </Field>
            {form.kind === 'plan' ? (
              <Field
                label="Planverzeichnis"
                hint="Ob die Pläne im Lauf des Verzeichnisses mitlaufen oder einzeln, legt das Verzeichnis fest; ohne Verzeichnis erhält der Plan einen eigenen Lauf."
              >
                <Select
                  value={eltern?.id ?? ''}
                  onChange={(v) => (v === NEU ? setSchnell('verzeichnis') : set('parentId', v || null))}
                  placeholder="– Einzelplan –"
                  options={[
                    ...moeglicheEltern.map((d) => ({ value: d.id, label: eintragName(d) })),
                    { value: NEU, label: '+ Neues Planverzeichnis anlegen …' },
                  ]}
                />
              </Field>
            ) : null}
            <Field
              label="Planpaket"
              hint={
                untergeordnet
                  ? 'Ergibt sich aus dem Planverzeichnis'
                  : 'Ordnungsmerkmal ohne Einfluss auf den Planlauf'
              }
            >
              {untergeordnet ? (
                <input
                  className="input"
                  readOnly
                  value={pakete.find((p) => p.id === elternPaket)?.titel ?? 'keinem Paket zugeordnet'}
                />
              ) : (
                <Select
                  value={gewaehltesPaket ?? ''}
                  onChange={(v) => (v === NEU ? setSchnell('paket') : set('paketId', v || null))}
                  placeholder="– keinem Paket zugeordnet –"
                  options={[
                    ...pakete.map((d) => ({ value: d.id, label: d.titel || d.nummer })),
                    { value: NEU, label: '+ Neues Planpaket anlegen …' },
                  ]}
                />
              )}
            </Field>
            <Field label={NUMMER_LABEL[form.kind]}>
              <TextInput
                value={form.nummer}
                onChange={(v) => set('nummer', v)}
                placeholder={codePlatzhalter}
                data-feld="plan-nummer"
              />
              <CodierungsHinweise
                gleicherCode={gleicherCode}
                onNeuerIndex={gleicherCodeLauf ? () => setIndexFuerVorhandenen(true) : undefined}
              />
            </Field>
            <Field
              label={INDEX_LABEL[form.kind]}
              hint={
                frageLauf && !nachtragbar
                  ? 'eine Änderung fragt beim Speichern: nur berichtigen oder neuer Planlauf'
                  : 'bleibt leer, solange nichts vergeben ist'
              }
            >
              <TextInput value={form.index} onChange={(v) => set('index', v)} placeholder="ohne" />
            </Field>
            <Field label="Titel" full>
              <TextInput value={form.titel} onChange={(v) => set('titel', v)} />
            </Field>
            <Field label="Gewerk" hint="Aus der Auswahl – ein neues Gewerk braucht eigene Funktionen">
              <GewerkFeld
                gewerke={gewerkeFuerProjekt(data, project.id)}
                value={form.gewerk}
                onChange={(v) => set('gewerk', v)}
                placeholder="KIB, VA, OLA …"
              />
            </Field>
            <Field label="Planungsphase" hint="Auswahl oder freie Eingabe">
              <input
                className="input"
                list="phasen-liste"
                value={form.planungsphase}
                onChange={(e) => set('planungsphase', e.target.value)}
                placeholder="Ausführungsplanung …"
              />
              <datalist id="phasen-liste">
                {PLANUNGSPHASEN.map((p) => (
                  <option key={p} value={p} />
                ))}
              </datalist>
            </Field>
            <Field
              label="Eingang Soll"
              hint={
                laeuftMit && !verzeichnisOhneLauf
                  ? // Beim Herauslösen gilt das Datum des Plans nur, solange der Eingang offen ist (herausgeloesterPlan)
                    `Der Plan läuft im Planlauf seines Verzeichnisses mit – maßgeblich ist das Eingang Soll des Verzeichnisses.${
                      elternLauf && ersterSchrittOffen(elternLauf) ? ' Das hier eingetragene Datum gilt, wenn der Plan herausgelöst wird.' : ''
                    }`
                  : `Soll-Termin des ersten Schritts (bei „Eingang PLM“ die Übergabe durch den Planer), solange er im ersten Durchlauf ist. Alle weiteren Fristen zählen ab dem tatsächlichen Eingang – dem Abschluss des vorherigen Schritts.${
                      doc && plaeneMitEingangSoll(data.documents, doc).length > 0
                        ? ' Mitlaufende Pläne mit demselben Datum übernehmen eine Änderung.'
                        : ''
                    }`
              }
            >
              <TextInput value={form.eingangSoll} onChange={(v) => set('eingangSoll', v)} type="date" />
            </Field>
            {form.kind === 'verzeichnis' ? (
              <Field label="Datum der Ausgabe">
                <TextInput value={form.datum} onChange={(v) => set('datum', v)} type="date" />
              </Field>
            ) : null}
            {form.kind === 'verzeichnis' ? (
              <Field
                label="Planlauf"
                full
                hint={
                  buendelnGesperrt
                    ? BUENDELN_ABGESCHLOSSEN
                    : modusGesperrt
                      ? verzeichnisEinzeln && buendelbar
                        ? 'Die Pläne laufen bereits einzeln. Über „Pläne wieder bündeln …“ lassen sich ausgewählte Pläne zurückführen.'
                        : `Es bestehen bereits Planläufe.${
                            !verzeichnisEinzeln && aufteilbar ? ' Die Pläne lassen sich nur noch nachträglich einzeln weiterführen.' : ''
                          }`
                      : 'Ohne Haken durchläuft das Verzeichnis den Planlauf gebündelt, seine Pläne laufen mit.'
                }
              >
                <div className="row wrap" style={{ gap: 12 }}>
                  <label className="checkbox">
                    <input
                      type="checkbox"
                      checked={verzeichnisEinzeln}
                      disabled={modusGesperrt}
                      onChange={(e) => set('planlaufModus', e.target.checked ? 'einzeln' : 'gebuendelt')}
                    />
                    Pläne einzeln durch den Planlauf führen
                  </label>
                  {buendelbar ? (
                    <button type="button" className="btn btn-sm btn-outline" onClick={() => setNachtrag('buendeln')}>
                      Pläne wieder bündeln …
                    </button>
                  ) : null}
                  {aufteilbar ? (
                    <button type="button" className="btn btn-sm btn-outline" onClick={() => setNachtrag('aufteilen')}>
                      Alle Pläne einzeln weiterführen …
                    </button>
                  ) : null}
                </div>
              </Field>
            ) : null}
            <Field label="Bemerkung" full>
              <TextArea value={form.bemerkung} onChange={(v) => set('bemerkung', v)} rows={2} />
            </Field>
          </div>

          {braucheLauf ? (
            <>
              <div className="divider" />
              {verzeichnisOhneLauf ? (
                <Callout icon="i">
                  Das Planverzeichnis „{verzeichnisOhneLauf.nummer || verzeichnisOhneLauf.titel}“ hat noch keinen
                  Planlauf. Er startet mit dem Speichern nach diesem Workflow; der Plan läuft darin mit
                  {eigenerAktiverLauf ? ' bzw. behält seinen eigenen Lauf' : ''}.
                </Callout>
              ) : null}
              <div className="form-grid">
                <Field label="Workflow" full hint={vorlagen.find((t) => t.id === templateId)?.beschreibung}>
                  <Select value={templateId} onChange={wahl.wechseln} options={workflowOptionen(vorlagen)} />
                </Field>
                <Field label="Start des Planlaufs">
                  <TextInput value={start} onChange={setStart} type="date" />
                </Field>
              </div>

              <LaufSchritte
                vorlage={vorlagen.find((t) => t.id === templateId)}
                steps={steps}
                angepasst={wahl.angepasst}
                rollen={funktionenFuerGewerk(rollen, laufZiel.gewerk)}
                onUebernehmen={wahl.anpassen}
                onZuruecksetzen={wahl.zuruecksetzen}
              />
            </>
          ) : verzeichnisEinzeln ? (
            <Callout icon="i">
              Die Pläne dieses Verzeichnisses durchlaufen den Planlauf einzeln; das Verzeichnis selbst ordnet sie
              nur. Den Planlauf eines Plans starten Sie über den Plan.
            </Callout>
          ) : doc ? null : (
            laufStand
          )}
          {/* Alle Planläufe des Eintrags je Index bzw. Ausgabe – erst ab dem zweiten */}
          {doc ? (
            <IndexStaende
              doc={doc}
              offenerLauf={offenerLauf}
              oeffneLauf={laufOeffnen}
            />
          ) : null}
        </div>
      </Modal>

      {indexFrage && doc && frageLauf ? (
        <IndexFrage
          run={frageLauf}
          doc={doc}
          eintrag={texte}
          onClose={() => setIndexFrage(false)}
          onBerichtigen={() => {
            setIndexFrage(false);
            speichern(true);
          }}
          onNeuerIndex={() => {
            setIndexFrage(false);
            neuenIndexOeffnen();
          }}
        />
      ) : null}

      {neuerIndex && doc && frageLauf ? (
        <NeuerIndexDialog
          run={frageLauf}
          doc={doc}
          vorschlag={neuerIndex}
          eintrag={neuerIndex.eintrag}
          onClose={() => setNeuerIndex(null)}
          onNeuerLauf={(id) => {
            schliessen(neuerIndex.eintrag.parentId ?? null);
            oeffneLauf(id);
          }}
        />
      ) : null}

      {indexFuerVorhandenen && gleicherCode && gleicherCodeLauf ? (
        <NeuerIndexDialog
          run={gleicherCodeLauf}
          doc={gleicherCode}
          vorschlag={{
            index: texte.index && texte.index !== (gleicherCode.index ?? '').trim() ? texte.index : undefined,
            eingangSoll: form.eingangSoll || undefined,
          }}
          onClose={() => setIndexFuerVorhandenen(false)}
          onNeuerLauf={(id) => fertig(null, id)}
        />
      ) : null}

      {schnell ? (
        <SchnellDialog
          art={schnell}
          plancodierung={plancodierung}
          // Ein zuvor angelegtes, ungenutztes Verzeichnis ersetzt das neue (schnellAnlegen) – es zählt nicht
          eintraege={projektEintraege.filter((d) => d.id !== neuesVerzeichnis)}
          onClose={() => setSchnell(null)}
          onAnlegen={(titel, nummer) => schnellAnlegen(schnell, titel, nummer)}
          onWaehlen={(id) => set('parentId', id)}
        />
      ) : null}

      {/* Nachträge am Planlauf lassen den Dialog offen: Der Hinweis oben nennt den neuen Stand, und was im Dialog
          geändert ist, lässt sich weiter speichern */}
      {nachtrag === 'herausloesen' && doc && elternLauf ? (
        <ConfirmDialog
          titel="Plan herauslösen?"
          text={herausloesenText(doc, eltern, elternLauf)}
          bestaetigenLabel="Herauslösen"
          onConfirm={() => {
            if (planHerausloesen(doc.id)) toast('Plan herausgelöst – er läuft jetzt einzeln weiter.');
          }}
          onClose={() => setNachtrag(null)}
        />
      ) : null}

      {nachtrag === 'buendeln' && doc?.kind === 'verzeichnis' ? (
        <BuendelnDialog verzeichnis={doc} onClose={() => setNachtrag(null)} />
      ) : null}

      {nachtrag === 'buendeln' && doc && buendelVerzeichnis ? (
        <BuendelnDialog verzeichnis={buendelVerzeichnis} vorgewaehlt={doc.id} onClose={() => setNachtrag(null)} />
      ) : null}

      {nachtrag === 'aufteilen' && doc && buendelLauf ? (
        <ConfirmDialog
          titel="Alle Pläne einzeln weiterführen?"
          text={`${ohneEigenenLauf === 1 ? 'Ein Plan erhält' : `${ohneEigenenLauf} Pläne erhalten`} einen eigenen Planlauf mit dem Stand von „${buendelLauf.name}“. Der gebündelte Lauf endet, das Verzeichnis ordnet die Pläne danach nur noch.`}
          bestaetigenLabel="Einzeln weiterführen"
          onConfirm={() => {
            const anzahl = verzeichnisAufteilen(doc.id);
            melden(
              anzahl === 1 ? 'Ein Plan läuft jetzt einzeln weiter.' : `${anzahl} Pläne laufen jetzt einzeln weiter.`,
            );
          }}
          onClose={() => setNachtrag(null)}
        />
      ) : null}

      {loeschen && doc && !geloescht ? (
        <EintraegeLoeschenDialog
          ids={[doc.id]}
          onClose={() => setLoeschen(false)}
          onFertig={() => {
            schliessen();
            onGeloescht?.();
          }}
          onAbbrechenStatt={(r) => setAbbruchId(r.id)}
        />
      ) : null}

      {abbruchLauf ? (
        <AbbruchDialog
          run={abbruchLauf}
          doc={data.documents.find((d) => d.id === abbruchLauf.documentId)}
          // „Neuer Index“ nimmt dort die Änderungen des Dialogs mit – wie „Neuer Index …“
          vorschlag={abbruchAngaben}
          eintrag={abbruchAngaben?.eintrag}
          onClose={() => setAbbruchId(null)}
          onNeuerLauf={(runId) => {
            schliessen(abbruchAngaben?.eintrag.parentId);
            oeffneLauf(runId);
          }}
        />
      ) : null}

      {/* Zuletzt – die Rückfrage liegt auch über den Dialogen, die der Eintragsdialog geöffnet hat */}
      {verwerfen.frage}
    </>
  );
}

/** Platzhalter im Feld der Codierung: das Beispiel des Schemas, sonst ein Code ohne Umlaut. */
function codierungPlatzhalter(plancodierung: Plancodierung | undefined, kind: DocumentKind): string {
  if (hatSchema(plancodierung)) return beispielCodeFuer(plancodierung, kind);
  return kind === 'verzeichnis' ? 'NK-KIB-PLV-001' : 'NK-KIB-EU-001';
}

/**
 * Hinweis unter dem Feld der Codierung, live beim Eintippen – im
 * Eintragsdialog und im Kurzdialog „Neues Planverzeichnis“: „Codierung bereits
 * vorhanden – …“ (gleicheCodierung). Er sperrt das Anlegen nicht.
 * `onNeuerIndex`: Angebot „Neuer Index …“ für den Eintrag mit derselben
 * Codierung, wenn er einen aktuellen eigenen Planlauf hat (nur im
 * Eintragsdialog beim Anlegen). `onWaehlen`: Angebot „Vorhandenes wählen“ für
 * ein Planverzeichnis mit derselben Codierung (nur im Kurzdialog).
 */
function CodierungsHinweise({
  gleicherCode,
  onNeuerIndex,
  onWaehlen,
}: {
  gleicherCode: PlanDocument | undefined;
  onNeuerIndex?: () => void;
  onWaehlen?: () => void;
}) {
  return (
    <>
      {gleicherCode ? (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11.5px] text-orange-text" role="status">
          <span className="flex items-start gap-1.5">
            <span className="mt-px">
              <Icon name="warnung" size={13} />
            </span>
            <span>
              Codierung bereits vorhanden – {DOCUMENT_KIND_LABEL[gleicherCode.kind]} „{gleicherCode.titel}“
              {gleicherCode.index ? ` (${INDEX_LABEL[gleicherCode.kind]} ${gleicherCode.index})` : ''}
              {onNeuerIndex ? `. ${indexWorte(gleicherCode).anlegen}?` : '.'}
            </span>
          </span>
          {onNeuerIndex ? (
            <button type="button" className="btn btn-sm btn-outline" onClick={onNeuerIndex}>
              {indexWorte(gleicherCode).neu} …
            </button>
          ) : null}
          {onWaehlen ? (
            <button type="button" className="btn btn-sm btn-outline" onClick={onWaehlen}>
              Vorhandenes wählen
            </button>
          ) : null}
        </div>
      ) : null}
    </>
  );
}

/**
 * Kleiner Dialog, um aus der Auswahl heraus ein Planverzeichnis oder ein
 * Planpaket anzulegen, ohne den Eintrag zu verlassen. Den Planlauf eines
 * Planverzeichnisses startet der Plandialog beim Speichern. Unter der
 * Codierung eines Planverzeichnisses steht derselbe Hinweis wie im
 * Eintragsdialog (CodierungsHinweise) – ohne das Anlegen zu sperren. Trägt
 * ein Planverzeichnis die Codierung schon, bietet der Hinweis „Vorhandenes
 * wählen“: Der Kurzdialog schließt, und der Eintrag bekommt dieses
 * Verzeichnis (`onWaehlen`).
 */
function SchnellDialog({
  art,
  plancodierung,
  eintraege,
  onClose,
  onAnlegen,
  onWaehlen,
}: {
  art: 'verzeichnis' | 'paket';
  /** Schema des Pflichtenhefts – sein Beispiel ist der Platzhalter der Codierung. */
  plancodierung: Plancodierung | undefined;
  /** Einträge des Projekts – trägt einer die Codierung schon, sagt es der Hinweis. */
  eintraege: readonly PlanDocument[];
  onClose: () => void;
  onAnlegen: (titel: string, nummer: string) => void;
  /** Ein vorhandenes Planverzeichnis statt eines neuen wählen. */
  onWaehlen?: (id: ID) => void;
}) {
  const toast = useToast();
  const [titel, setTitel] = useState('');
  const [nummer, setNummer] = useState('');
  const verzeichnis = art === 'verzeichnis';
  // Ein Planpaket trägt ein freies Kurzzeichen – geprüft wird nur die Codierung eines Planverzeichnisses;
  // ein vorhandenes Verzeichnis gleicher Codierung geht vor (dann „Vorhandenes wählen“), auch wenn ein Plan vorn steht
  const treffer = verzeichnis ? gleicheCodierung({ kind: 'verzeichnis', nummer }, eintraege) : [];
  const gleicherCode = treffer.find((d) => d.kind === 'verzeichnis') ?? treffer[0];

  const speichern = () => {
    if (verzeichnis ? !titel.trim() && !nummer.trim() : !titel.trim()) {
      toast(verzeichnis ? 'Bitte Codierung oder Titel angeben.' : 'Bitte eine Bezeichnung angeben.');
      return;
    }
    // Ohne Titel trägt das Verzeichnis seine Codierung auch als Titel
    onAnlegen(titel.trim() || nummer.trim(), nummer.trim());
    onClose();
  };

  return (
    <Modal
      titel={verzeichnis ? 'Neues Planverzeichnis' : 'Neues Planpaket'}
      sub={
        verzeichnis
          ? 'Wird angelegt und dem Plan übergeordnet – sein Planlauf startet mit dem Speichern des Plans.'
          : 'Wird angelegt und dem Eintrag zugeordnet.'
      }
      onClose={onClose}
      // Wie der Eintragsdialog darunter: Ein Klick daneben verwirft die Eingaben nicht
      klickDanebenSchliesst={false}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Abbrechen
          </button>
          <button type="button" className="btn btn-primary" onClick={speichern}>
            Anlegen
          </button>
        </>
      }
    >
      <div className="form-grid">
        {verzeichnis ? (
          <>
            <Field label={NUMMER_LABEL.verzeichnis} full>
              <TextInput
                value={nummer}
                onChange={setNummer}
                autoFocus
                placeholder={codierungPlatzhalter(plancodierung, 'verzeichnis')}
                onKeyDown={beiEnter(speichern)}
              />
              <CodierungsHinweise
                gleicherCode={gleicherCode}
                onWaehlen={
                  onWaehlen && gleicherCode?.kind === 'verzeichnis'
                    ? () => {
                        onWaehlen(gleicherCode.id);
                        onClose();
                      }
                    : undefined
                }
              />
            </Field>
            <Field label="Titel" full>
              <TextInput
                value={titel}
                onChange={setTitel}
                placeholder="Planverzeichnis Überbau"
                onKeyDown={beiEnter(speichern)}
              />
            </Field>
          </>
        ) : (
          <>
            <Field label={NUMMER_LABEL.paket} full>
              <TextInput
                value={titel}
                onChange={setTitel}
                autoFocus
                placeholder="Eisenbahnüberführung Nordkanal"
                onKeyDown={beiEnter(speichern)}
              />
            </Field>
            <Field label="Kurzzeichen" full hint="optional">
              <TextInput value={nummer} onChange={setNummer} placeholder="PP-Nordkanal" />
            </Field>
          </>
        )}
      </div>
    </Modal>
  );
}
