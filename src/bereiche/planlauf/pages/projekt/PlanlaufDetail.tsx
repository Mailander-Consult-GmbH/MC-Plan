/**
 * Detailansicht eines Planlaufs: Kopf mit Fortschritt, voraussichtlicher
 * Freigabe (nachweis.freigabeVon), voraussichtlichem Ende und Verzug, darunter
 * – wenn gefüllt – die Bemerkung des Eintrags (nicht im Export);
 * der Verlauf (domain/ablauf.ts) mit parallelen Blöcken als Gruppe,
 * je Schritt Frist, Soll, Ist, Verzug, Seite, Erinnerungen und frühere
 * Durchläufe (einen Eingang zeigt die Liste nicht – er ist das Ist des
 * Vorgängers); Aktionen an jedem anstehenden Schritt; Wieder öffnen,
 * Schritt anpassen bzw. einfügen; Terminnachweis und Protokoll. Die Karte
 * „Prozessschritte“ zeigt den Verlauf, darunter die Schritte außerhalb des
 * Verlaufs – „Früher durchlaufen (vor dem Rücksprung)“ und die nie
 * durchlaufenen. Die Kopfkarte nennt Plan und Index bzw. Ausgabe im Titel,
 * darunter nur Start und Vorlage. Die Unterzeile der Kennzahl „Fortschritt“
 * zählt die Schritte über denselben Weg wie der Prozentwert (Verlauf und, was
 * laut Prognose aussteht). Eingeklappt nennt ein erledigter Schritt, wie er
 * ausging (Antwort, Nachweis, Durchlauf). Liegt das Ist eines anstehenden
 * Schritts vor seinem Eingang, nennt die Warnung den Vorgänger und öffnet mit
 * „Vorgänger berichtigen …“ dessen „Schritt anpassen“ (eingangsVorgaenger).
 * „Schritt einfügen“ nennt hinter einer Entscheidung mit mehreren Antworten
 * die Antwort, an der der neue Schritt hängt (haengtAn); liegt ein abweichender
 * Schritt außerhalb des Verlaufs und erreicht ihn auch die Prognose nicht mehr,
 * sagt es der Hinweis zu den Abweichungen. Was „Abweichung“ heißt und ob der
 * Workflow seit dem Start geändert wurde, sagt domain/workflowVergleich.ts. Im Kopf
 * „Eintrag bearbeiten …“ (der Eintragsdialog der Planliste, PlanDialog),
 * „Neuer Index …“ bzw. „Neue Ausgabe …“ für den aktuellen Lauf – laufend wie
 * abgeschlossen (NeuerIndexDialog) –, „Planlauf abbrechen“ (AbbruchDialog) und
 * „Lauf löschen“ (LaufLoeschenDialog). Hat der Eintrag mehr als einen
 * Indexstand – ein Plan, der im Verzeichnis mitläuft, einen weiteren als den
 * geöffneten –, folgt dem Kopf die Karte „Indexstände“ (IndexStaende). Ein
 * ersetzter Indexstand bleibt abgeschlossen und lässt sich nicht wieder öffnen.
 *
 * Dialoge merken sich nur IDs und lesen Lauf und Schritt nach jedem
 * Store-Update frisch – der Lauf kommt bei jeder Änderung neu aus `data`.
 */
import { useMemo, useState } from 'react';
import {
  abgeschlossenerVerzeichnislauf,
  abschlussFuerNachfolger,
  ampelFuerSchritt,
  erledigteUebernehmen,
  fortschritt,
  funktionenFuerGewerk,
  istErsterSchritt,
  kontaktFuerRolleUndGewerk,
  kontaktName,
  laufSchritteAusVorlage,
  massgeblicheAntwort,
  neueLaufFelder,
  nichtImPfad,
  rolleDesGewerks,
  rolleFuerSchritt,
  seiteFuerSchritt,
  verlaufDerKette,
  type Verlauf,
} from '../../domain/engine';
import {
  aktuelleSchritte,
  blockTitel,
  einfuegenMoeglich,
  folgeImVerlauf,
  istBegonnen,
  istErledigt,
  nachfolger,
  schrittImLaufEinfuegen as mitEingefuegtem,
  strukturVon,
  zweigTitel,
  type Abschnitt,
  type EinfuegePosition,
} from '../../domain/ablauf';
import { standardAntworten } from '../../domain/workflowGraph';
import { emailsVon, versandSchrittVor } from '../../domain/email';
import { unterbrocheneSchritte, wiederOeffnenArt, type Aenderung, type WiederOeffnenArt } from '../../domain/abschluss';
import { herausloesenText } from '../../domain/bestand';
import { freigabeVon, hatFreigabeschritt, terminnachweis } from '../../domain/nachweis';
import { prognose } from '../../domain/simulation';
import {
  basisVerzugText,
  tage,
  tageEinheit,
  tageText,
  verzugBisHeute,
  vorlaufVon,
  zeitrahmen,
  type Zeitrahmen,
} from '../../domain/zaehlweise';
import { formatDate, today } from '../../../../shared/dates';
import {
  INDEX_LABEL,
  NACHWEIS_LABEL,
  SEITE_LABEL,
  STANDARD_ANTWORTEN,
  STEP_STATUS_LABEL,
  STEP_TYPE_LABEL,
  ANLIEGEN_OPTIONEN,
  antwortAngabe,
  eingangSollDesLaufs,
  hatEigenenPlanlauf,
  istAktuellerLauf,
  istPrueferRolle,
  laufAbgeloest,
  nachweisText,
  verzeichnisGebuendelt,
  type Antwort,
  type ID,
  type Nachweis,
  type PlanDocument,
  type PlanRun,
  type Project,
  type RunStep,
  type Seite,
  type StepType,
  type VersandAnliegen,
} from '../../domain/types';
import { newId, useStore } from '../../store/store';
import { useToast } from '../../../../shared/toast';
import {
  AmpelBadge,
  DocKindIcon,
  Kennzahl,
  RunStatusBadge,
  SeiteBadge,
  StepTypBadge,
  eintragName,
  erinnerungText,
  zeitpunktText,
} from '../../components/common';
import {
  Badge,
  Callout,
  Card,
  CardHeader,
  ConfirmDialog,
  Field,
  Modal,
  Progress,
  Select,
  TextArea,
  TextInput,
} from '../../../../shared/ui';
import { BUENDELN_ABGESCHLOSSEN, BuendelnDialog, planeMitEigenemLauf } from '../../components/BuendelnDialog';
import { AbbruchDialog } from '../../components/AbbruchDialog';
import { NeuerIndexDialog, indexWorte } from '../../components/NeuerIndexDialog';
import { IndexStaende } from '../../components/IndexStaende';
import { LaufLoeschenDialog, VERZUG_NACH_NEUSTART } from '../../components/PlanlisteAktionen';
import { mitZustaendigkeitsText, zustaendigkeitNeuerLaeufe } from '../../domain/zustaendigkeitsMeldung';
import { PlanDialog } from './Plaene';
import { EmailDialog } from '../../components/EmailDialog';
import { SammelErinnern } from '../../components/SammelErinnern';
import { anEigenePerson, eigenerVersandschritt, uebergabeRegeln } from '../../domain/mailRegeln';
import { antwortWeg, useSchrittStatus, vorEingangText } from '../../components/SchrittStatus';
import { SollHinweise, SollWochentag, jahrPlausibel, sollHinweise } from '../../components/SollHinweise';
import { PruefberichtDialog } from '../../components/PruefberichtDialog';
import { pruefberichtMoeglich } from '../../domain/pruefbericht';
import { abweichendeSchritte, fehlendeSchritte, folgtFruehererFassung } from '../../domain/workflowVergleich';
import { LaufSchritte } from '../../components/AblaufVorschau';
import { useAusgangsstand, useVerwerfenFrage } from '../../components/Verwerfen';
import { useWorkflowWahl } from '../../components/workflowAuswahl';
import { FristEingabe } from '../../components/FristEingabe';
import { TerminnachweisKarte } from '../../components/Terminnachweis';
import { ProtokollKarte } from '../../components/Protokoll';
import { Icon } from '../../../../shared/icons';
import { fokusInListeHalten } from '../../../../shared/fokus';
import { FunktionsAuswahl, type FunktionsWahl } from '../../components/FunktionsAuswahl';
import { useErfolgsmeldung } from '../../components/useErfolgsmeldung';
import { artVon, gewerkRang } from '../../../../gemeinsam/funktionskatalog';
import '../../components/planlauf.css';

/**
 * Wie ein Schritt im laufenden Durchlauf einging: nach einem Rücksprung bzw.
 * einer erneuten Bearbeitung (Wiedereingang) – null beim gewöhnlichen Eingang.
 * Wiedereingang ist es, wenn der Schritt einen weiteren Durchlauf hat und seine
 * Vorgänger im Verlauf nicht mit ihm wiederholt wurden.
 */
function wiedereingang(
  step: RunStep,
  verlauf: Verlauf<RunStep>,
  steps: RunStep[],
): 'ruecksprung' | 'wieder_geoeffnet' | null {
  const historie = step.historie ?? [];
  if ((step.durchlauf ?? 1) <= 1 || historie.length === 0) return null;
  const vor = verlauf.vorgaenger.get(step.id) ?? [];
  const neu = vor.every((id) => (steps.find((s) => s.id === id)?.durchlauf ?? 1) < (step.durchlauf ?? 1));
  return neu ? historie[historie.length - 1].grund : null;
}

export function PlanlaufDetail({
  project,
  run,
  onZurueck,
  zurueckTitel,
  oeffneLauf,
}: {
  project: Project;
  run: PlanRun;
  /** „Zurück“ – dorthin, woher der Lauf geöffnet wurde (Planliste, Fristenliste, Übersicht, sonst „Planläufe“). */
  onZurueck: () => void;
  /** Wohin „Zurück“ führt – als Tooltip, etwa „Zurück zur Planliste“. */
  zurueckTitel?: string;
  /** Öffnet einen anderen Planlauf – etwa den Nachfolger nach einem Abbruch. */
  oeffneLauf?: (runId: string) => void;
}) {
  const {
    data,
    aenderungenAnwenden,
    planHerausloesen,
    verzeichnisAufteilen,
  } = useStore();
  const toast = useToast();
  const melden = useErfolgsmeldung();
  const [mailStepId, setMailStepId] = useState<ID | null>(null);
  /** Versandmail für den eigenen Versandschritt dieses Laufs. */
  const [versandOffen, setVersandOffen] = useState(false);
  const [bearbeitenId, setBearbeitenId] = useState<ID | null>(null);
  const [wiederOeffnenId, setWiederOeffnenId] = useState<ID | null>(null);
  const [neuerSchritt, setNeuerSchritt] = useState(false);
  const [laufLoeschen, setLaufLoeschen] = useState(false);
  /** „Eintrag bearbeiten …“: der Eintragsdialog der Planliste für den Eintrag dieses Laufs. */
  const [eintragOffen, setEintragOffen] = useState(false);
  const [abbrechen, setAbbrechen] = useState(false);
  /** „Neuer Index …“ bzw. „Neue Ausgabe …“ (NeuerIndexDialog) – für den laufenden wie den abgeschlossenen Lauf. */
  const [neuerIndex, setNeuerIndex] = useState(false);
  /** Neustart: „neu“ – Workflow ändern; „umstellen“ – auf die aktuelle Fassung, erledigte Schritte übernehmen. */
  const [neustart, setNeustart] = useState<'neu' | 'umstellen' | null>(null);
  /**
   * Ist je anstehendem Schritt für „Erledigt“ und „Überspringen“ – ohne Eintrag heute.
   * Es gilt, bis der Schritt abgeschlossen ist: Wird der Dialog „… erfassen“
   * (Nachweis-Nr.) abgebrochen, bleibt das gewählte Ist stehen.
   */
  const [istWahl, setIstWahl] = useState<Record<ID, string>>({});
  const { setzeStatus, nachweisDialog } = useSchrittStatus({
    planNennen: false,
    nachAbschluss: (_runId, stepId) =>
      setIstWahl((alt) => {
        if (!(stepId in alt)) return alt;
        const { [stepId]: _weg, ...rest } = alt;
        return rest;
      }),
  });
  /** Offener Dialog „Prüfbericht erstellen“ – für diesen Schritt „Formale Prüfung“. */
  const [berichtStepId, setBerichtStepId] = useState<ID | null>(null);
  const [aufgeklappt, setAufgeklappt] = useState<string[]>([]);
  const [durchlaeufeOffen, setDurchlaeufeOffen] = useState<string[]>([]);
  /** Karte „Prozessschritte“: der Ablauf oder alle Ausführungen in zeitlicher Folge. */
  /** Die Pläne eines Verzeichnisses sind zunächst zugeklappt. */
  const [plaeneOffen, setPlaeneOffen] = useState(false);
  const [nachtrag, setNachtrag] = useState<
    { art: 'herausloesen'; plan: PlanDocument } | { art: 'aufteilen' } | { art: 'buendeln' } | null
  >(null);

  const doc = data.documents.find((d) => d.id === run.documentId);
  // Pläne eines Verzeichnisses: laufen mit oder haben einen eigenen Lauf
  const plaene =
    doc?.kind === 'verzeichnis' ? data.documents.filter((d) => d.kind === 'plan' && d.parentId === doc.id) : [];
  const eigenerLaufVon = (planId: string) => data.runs.find((r) => r.documentId === planId && istAktuellerLauf(r));
  const mitlaufend = plaene.filter((p) => !hatEigenenPlanlauf(p, data.documents));
  const ohneEigenenLauf = plaene.filter((p) => !eigenerLaufVon(p.id));
  /** Nur ein laufender, gebündelter Verzeichnislauf lässt sich herauslösen bzw. aufteilen. */
  const nachtraeglich = doc?.kind === 'verzeichnis' && verzeichnisGebuendelt(doc) && run.status === 'laufend';
  /** Pläne mit eigenem Lauf lassen sich wieder bündeln – auch nach dem Aufteilen. */
  const buendelbar = doc?.kind === 'verzeichnis' ? planeMitEigenemLauf(data.documents, data.runs, doc.id).length : 0;
  /** … nur nicht in einen abgeschlossenen Verzeichnislauf – dann steht statt des Knopfs der Satz mit dem Weg dorthin. */
  const buendelnGesperrt = Boolean(doc && buendelbar > 0 && abgeschlossenerVerzeichnislauf(doc.id, data.runs));

  const rollen = useMemo(() => data.roles.filter((r) => r.projectId === project.id), [data.roles, project.id]);
  const kontakte = useMemo(
    () => data.contacts.filter((c) => c.projectId === project.id),
    [data.contacts, project.id],
  );
  const gewerk = doc?.gewerk ?? '';
  const rahmen = zeitrahmen(project);
  const verlauf = verlaufDerKette(run.steps);
  /** Laufende Nummer im Verlauf (Blöcke: Zweig 0, dann Zweig 1 …). */
  const nummer = new Map(verlauf.schritte.map((s, i) => [s.id, i + 1]));
  const abseits = nichtImPfad(run.steps);
  // In parallelen Zweigen stehen mehrere Schritte zugleich an – jeder ist bedienbar.
  // Ein abgebrochener Lauf hat keine anstehenden Schritte mehr (keine Ampel, kein Verzug).
  const anstehendeListe = run.status === 'laufend' ? aktuelleSchritte(run) : [];
  const anstehend = new Set(anstehendeListe.map((s) => s.id));
  const vorlauf = vorlaufVon(project);
  const vorlage = data.templates.find((t) => t.id === run.templateId);
  /** Was hier „Abweichung“ heißt und ob der Workflow seit dem Start geändert wurde (domain/workflowVergleich.ts). */
  const abweichend = abweichendeSchritte(run, vorlage);
  const veraltet = folgtFruehererFassung(run, vorlage, data.runs);
  const beendet = run.status !== 'laufend';
  // Nachweis und Prognose rechnen Ausstehendes ab heute (useHeute, src/shared/tag.ts)
  const heute = today();
  const nw = useMemo(
    () => terminnachweis(run, project, rollen, kontakte, doc, heute),
    [run, project, rollen, kontakte, doc, heute],
  );
  const fortschrittWert = fortschritt(run, project, doc);
  const erledigtImVerlauf = verlauf.schritte.filter(istErledigt).length;
  /**
   * Was laut Prognose noch aussteht – dieselbe Grundlage wie der Prozentwert (`fortschritt` in engine.ts): Die
   * Unterzeile der Kennzahl zählt so über denselben Weg, nach einem Rücksprung samt der Wiederholung. Ein
   * abgeschlossener Lauf hat 100 % und zählt seinen Verlauf.
   */
  const ausstehend = useMemo(
    () => (run.status === 'abgeschlossen' ? null : prognose(run, project, doc, heute)),
    [run, project, doc, heute],
  );
  /** Gewichtet wird nach Fristen – ohne jede Frist zählen die Schritte (wie in `fortschritt`). */
  const nachFristen = ausstehend
    ? verlauf.schritte.filter(istErledigt).reduce((summe, s) => summe + s.fristTage, 0) + ausstehend.verbleibendeFristen > 0
    : false;
  // Größter aktueller Verzug unter den anstehenden Schritten
  let ueberfaellig: { step: RunStep; tage: number } | null = null;
  for (const s of anstehendeListe) {
    const n = verzugBisHeute(s, rahmen);
    if (n > 0 && (!ueberfaellig || n > ueberfaellig.tage)) ueberfaellig = { step: s, tage: n };
  }

  /**
   * Die Kette der Neustarts vor diesem Lauf: rückwärts die neu gestarteten
   * Läufe desselben Eintrags bis zum ersten anderen Lauf. Neue Läufe werden
   * stets angehängt, die Reihenfolge im Bestand ist also die zeitliche.
   */
  const vorherige: PlanRun[] = [];
  const position = data.runs.findIndex((x) => x.id === run.id);
  for (const r of (position < 0 ? [] : data.runs.slice(0, position)).reverse()) {
    if (r.documentId !== run.documentId) continue;
    if (r.status !== 'abgebrochen' || r.abbruchArt !== 'neu_gestartet') break;
    vorherige.unshift(r);
  }
  /**
   * Der aktuelle Lauf des Eintrags, der nach einem Neustart bzw. einem neuen
   * Index an die Stelle dieses Laufs getreten ist.
   */
  const aktuelleDesEintrags = data.runs.filter(
    (r) => r.documentId === run.documentId && r.id !== run.id && istAktuellerLauf(r),
  );
  const nachfolger =
    run.abbruchArt === 'neu_gestartet' || laufAbgeloest(run)
      ? (aktuelleDesEintrags.find((r) => r.status === 'laufend') ?? aktuelleDesEintrags[0])
      : undefined;
  /** Neuer Index bzw. neue Ausgabe – nur für den aktuellen Lauf eines Eintrags mit eigenem Planlauf. */
  const indexAenderbar = Boolean(doc && hatEigenenPlanlauf(doc, data.documents) && istAktuellerLauf(run));
  const worte = indexWorte(doc);

  /** Klappt einen erledigten oder künftigen Schritt auf bzw. wieder zu. */
  const klappen = (stepId: string) =>
    setAufgeklappt((a) => (a.includes(stepId) ? a.filter((x) => x !== stepId) : [...a, stepId]));
  const durchlaeufeKlappen = (stepId: string) =>
    setDurchlaeufeOffen((a) => (a.includes(stepId) ? a.filter((x) => x !== stepId) : [...a, stepId]));

  const waehleAntwort = (step: RunStep, antwortId: string) =>
    aenderungenAnwenden(run.id, [{ art: 'step', stepId: step.id, patch: { gewaehlteAntwortId: antwortId } }]);

  /**
   * Erledigt bzw. überspringt einen anstehenden Schritt mit dem Ist aus dem Feld daneben (Vorgabe heute).
   * Der Knopf verschwindet danach – der Tastaturfokus geht an den Knopf des nun anstehenden Schritts
   * (auch nach einem Rücksprung und erst nach einem Dialog), nicht verloren (fokusInListeHalten).
   */
  const abschliessen = (step: RunStep, status: 'erledigt' | 'uebersprungen', ausloeser: HTMLElement) => {
    const heute = today();
    const ist = istWahl[step.id] ?? heute;
    // Auch ein Jahr mit führenden Nullen („0026“) – wie in den Dialogen zum Erledigen
    if (!jahrPlausibel(ist)) {
      toast('Bitte das Ist-Datum angeben.');
      return;
    }
    if (ist > heute) {
      toast('Das Ist-Datum darf nicht in der Zukunft liegen.');
      return;
    }
    fokusInListeHalten(ausloeser, '[data-schritt-aktion]');
    // Das Feld setzt nachAbschluss zurück – fehlt noch die Nachweis-Nr., bleibt es bis dahin stehen
    setzeStatus(run, step, status, { istDatum: ist });
  };

  /**
   * Der erledigte Vorgänger, dessen Ist den Eingang eines anstehenden Schritts bildet – nach einem parallelen
   * Block der mit dem spätesten Abschluss. Liegt das gewählte Ist vor dem Eingang, lässt sich das an ihm
   * berichtigen: „Schritt anpassen“ fragt dort, ob der Eingang der Nachfolger mitziehen soll. Null, wo dieser
   * Weg nicht hilft: am ersten Schritt, nach einem Rücksprung bzw. einer erneuten Bearbeitung (Wiedereingang
   * im neuen Durchlauf – der Eingang stammt dann nicht vom Vorgänger im Verlauf) und wenn der Eingang ein
   * anderer Tag ist als der späteste Abschluss der Vorgänger bzw. keiner von ihnen an diesem Tag sein Ist hat
   * (etwa ein von Hand geänderter Eingang). Nach „Wieder öffnen“ als Korrektur gilt der Vorgänger weiter.
   */
  const eingangsVorgaenger = (step: RunStep): RunStep | null => {
    if (!step.eingangIst || wiedereingang(step, verlauf, run.steps)) return null;
    const erledigte = (verlauf.vorgaenger.get(step.id) ?? [])
      .map((id) => run.steps.find((s) => s.id === id))
      .filter((v): v is RunStep => v !== undefined && istErledigt(v));
    const spaetester = erledigte
      .map((v) => abschlussFuerNachfolger(v, istErsterSchritt(v, verlauf)))
      .filter((x): x is string => Boolean(x))
      .sort()
      .pop();
    if (spaetester !== step.eingangIst) return null;
    return erledigte.find((v) => v.istDatum === step.eingangIst) ?? null;
  };

  /* ---------------- Ein Schritt ---------------- */

  const schrittDetails = (step: RunStep, istAktiv: boolean, imVerlauf: boolean) => {
    const erledigt = istErledigt(step);
    const dauerhaftOffen = istAktiv && !beendet;
    // Ist vor dem Eingang: Die Warnung am Feld nennt den Vorgänger, an dem sich das berichtigen lässt
    const ist = istWahl[step.id] ?? today();
    const istVorEingang = dauerhaftOffen && step.eingangIst && jahrPlausibel(ist) ? ist < step.eingangIst : false;
    const vorgaenger = istVorEingang ? eingangsVorgaenger(step) : null;
    const kontakt = data.contacts.find((c) => c.id === step.contactId);
    // Abgeschlossene Schritte zeigen die Momentaufnahme beim Abschluss
    const info = erledigt ? step.abschlussInfo : null;
    const person = info ? info.kontaktName || 'nicht zugeordnet' : kontakt ? kontaktName(kontakt) : 'nicht zugeordnet';
    const seite = info ? info.seite : seiteFuerSchritt(step.roleName, rollen, gewerk);
    const ersterMitEingangSoll =
      Boolean(eingangSollDesLaufs(run, doc)) &&
      imVerlauf &&
      (verlauf.vorgaenger.get(step.id) ?? []).length === 0 &&
      (step.durchlauf ?? 1) === 1;
    const kuenftig = !erledigt && !istAktiv;
    const verzugJetzt = istAktiv ? verzugBisHeute(step, rahmen) : 0;
    const abweichung = erledigt && step.sollDatum && step.istDatum ? tage(step.sollDatum, step.istDatum, rahmen) : 0;
    const emails = emailsVon(step);
    const historie = step.historie ?? [];
    const historieOffen = durchlaeufeOffen.includes(step.id);
    // Übersprungen hat niemand geantwortet: kein Antwort-Knopf ist gewählt, ein anderer Weg als der der ersten steht dabei
    const uebersprungen = step.status === 'uebersprungen';
    const weg = uebersprungen ? antwortAngabe(true, massgeblicheAntwort(step)?.text, step.antworten) : '';
    // Prüfbericht als PDF – freiwillig und unabhängig vom Erledigen, am anstehenden wie am
    // erledigten Schritt; gespeichert wird nur der Tag (RunStep.pruefberichtErstellt)
    const berichtKnopf = pruefberichtMoeglich(step) ? (
      <button
        type="button"
        className="btn btn-sm btn-outline"
        onClick={() => setBerichtStepId(step.id)}
        title="Prüfbericht zur formalen Prüfung als PDF – ändert nichts am Ablauf; gespeichert wird nur der Tag der Erstellung"
      >
        <Icon name="protokoll" size={13} /> Prüfbericht erstellen …
      </button>
    ) : null;
    return (
      <>
        <div className="pl-angaben">
          <span>
            Verantwortlich: <b>{info?.roleName || step.roleName || '–'}</b>
          </span>
          <span>
            Person: <b>{person}</b>
          </span>
          <span>
            Seite: <SeiteBadge seite={seite} />
          </span>
          <span>
            Frist: <b>{ersterMitEingangSoll ? 'Eingang laut Eintrag' : tageText(step.fristTage)}</b>
          </span>
          <span className={kuenftig ? 'pl-voraussichtlich' : ''}>
            Soll: {kuenftig ? 'voraussichtlich ' : ''}
            <b>{formatDate(step.sollDatum)}</b>
            {step.sollManuell ? (step.sollGrund ? ` (von Hand: ${step.sollGrund})` : ' (von Hand)') : ''}
          </span>
          {erledigt || step.istDatum ? (
            <span>
              Ist: <b>{formatDate(step.istDatum)}</b>
            </span>
          ) : null}
          {verzugJetzt > 0 ? (
            <span className="pl-verzug">Verzug: {tageText(verzugJetzt)}</span>
          ) : null}
          {abweichung > 0 ? (
            <span className="pl-verzug">{tageText(abweichung)} nach dem Soll</span>
          ) : abweichung < 0 ? (
            <span className="pl-frueher">{tageText(-abweichung)} vor dem Soll</span>
          ) : null}
          {erledigt && step.nachweisNummer ? (
            <span>
              {NACHWEIS_LABEL[step.nachweis]} <b>{step.nachweisNummer}</b>
              {step.nachweis === 'freigabe' && step.freigabeDatum ? (
                <>
                  {' '}
                  vom <b>{formatDate(step.freigabeDatum)}</b>
                </>
              ) : null}
            </span>
          ) : step.nachweis !== 'keine' && !erledigt ? (
            <span className="tertiary">{NACHWEIS_LABEL[step.nachweis]} wird beim Erledigen erfasst</span>
          ) : null}
          {step.pruefberichtErstellt ? (
            <span>
              Prüfbericht erstellt am: <b>{formatDate(step.pruefberichtErstellt)}</b>
            </span>
          ) : null}
        </div>

        {step.typ === 'entscheidung' && step.antworten.length > 0 ? (
          <div className="row wrap" style={{ gap: 6 }}>
            <span className="small muted">Antwort:</span>
            {step.antworten.map((a) => {
              const gewaehlt = !uebersprungen && massgeblicheAntwort(step)?.id === a.id;
              const gesetzt = !uebersprungen && step.gewaehlteAntwortId === a.id;
              return (
                <button
                  key={a.id}
                  type="button"
                  className={`antwort-chip ${gewaehlt ? 'gewaehlt' : ''}`}
                  onClick={() => waehleAntwort(step, a.id)}
                  disabled={!dauerhaftOffen}
                  aria-pressed={gewaehlt}
                  title={antwortWeg(run.steps, step.id, a)}
                >
                  {a.text}
                  {gesetzt ? <Icon name="check" size={12} /> : null}
                </button>
              );
            })}
            {dauerhaftOffen && !step.gewaehlteAntwortId ? (
              <span className="small tertiary">(Vorschau: erste Möglichkeit)</span>
            ) : null}
            {weg ? <span className="small tertiary">{weg}</span> : null}
          </div>
        ) : null}

        {step.bemerkung ? <p className="small tertiary">{step.bemerkung}</p> : null}

        {emails.length > 0 ? (
          <div className="pl-liste">
            {emails.length > 3 ? <span>… {emails.length - 3} frühere E-Mails</span> : null}
            {emails.slice(-3).map((e, i) => (
              <span key={`${e.zeitpunkt}-${i}`}>{erinnerungText(e, run, step)}</span>
            ))}
          </div>
        ) : null}

        {historie.length > 0 ? (
          <>
            <button type="button" className="pl-link" onClick={() => durchlaeufeKlappen(step.id)}>
              {historieOffen ? 'Frühere Durchläufe ausblenden' : `Frühere Durchläufe (${historie.length})`}
            </button>
            {historieOffen ? <FruehereDurchlaeufe run={run} step={step} rahmen={rahmen} /> : null}
          </>
        ) : null}

        {dauerhaftOffen ? (
          <div className="step-actions">
            <button
              type="button"
              className="btn btn-sm btn-primary"
              data-schritt-aktion=""
              data-schritt-id={step.id}
              onClick={(e) => abschliessen(step, 'erledigt', e.currentTarget)}
            >
              <Icon name="check" size={13} />{' '}
              {step.typ === 'entscheidung' && massgeblicheAntwort(step)
                ? `Erledigt mit „${massgeblicheAntwort(step)!.text}“`
                : 'Erledigt'}
            </button>
            <label className="pl-ist-feld" title="Tag der Erledigung – höchstens heute">
              <span>Ist</span>
              <input
                type="date"
                className="input"
                value={istWahl[step.id] ?? today()}
                max={today()}
                onChange={(e) => setIstWahl((alt) => ({ ...alt, [step.id]: e.target.value }))}
              />
            </label>
            {istVorEingang ? (
              <span className="pl-ist-warnung">
                {vorEingangText(run, step)}
                {vorgaenger
                  ? ` – „${vorgaenger.name}“ wurde am ${formatDate(vorgaenger.istDatum)} ${
                      vorgaenger.status === 'uebersprungen' ? 'übersprungen' : 'erledigt'
                    }.`
                  : ''}
              </span>
            ) : null}
            {vorgaenger ? (
              <button
                type="button"
                className="btn btn-sm btn-outline"
                data-schritt-id={step.id}
                title={`„Schritt anpassen“ für „${vorgaenger.name}“ öffnen – dort das Ist berichtigen; der Eingang dieses Schritts zieht auf Nachfrage mit`}
                onClick={(e) => {
                  // Stimmt der Eingang danach, verschwindet der Knopf – der Fokus geht an „Erledigt“ dieses Schritts
                  fokusInListeHalten(e.currentTarget, `[data-schritt-id="${CSS.escape(step.id)}"]`);
                  setBearbeitenId(vorgaenger.id);
                }}
              >
                Vorgänger berichtigen …
              </button>
            ) : null}
            <button
              type="button"
              className="btn btn-sm"
              data-schritt-aktion=""
              onClick={(e) => abschliessen(step, 'uebersprungen', e.currentTarget)}
            >
              Überspringen
            </button>
            {/* Keine Erinnerung an sich selbst; am eigenen Versandschritt die Versandmail */}
            {eigenerVersandschritt(data.contacts, run, step) ? (
              <button
                type="button"
                className="btn btn-sm btn-outline"
                onClick={() => setVersandOffen(true)}
                title="Versandmail an die danach Zuständigen"
              >
                <Icon name="mail" size={13} /> Versandmail …
              </button>
            ) : !anEigenePerson(data.contacts, step.contactId, step.roleName) ? (
              <button
                type="button"
                className="btn btn-sm btn-outline"
                onClick={() => setMailStepId(step.id)}
                title="Vorbereitete E-Mail an die zuständige Person"
              >
                <Icon name="mail" size={13} /> Erinnern
              </button>
            ) : null}
            {berichtKnopf}
          </div>
        ) : imVerlauf && erledigt && istAktuellerLauf(run) ? (
          <div className="step-actions">
            <button type="button" className="btn btn-sm" onClick={() => setWiederOeffnenId(step.id)}>
              Wieder öffnen …
            </button>
            {berichtKnopf}
          </div>
        ) : null}
      </>
    );
  };

  const zeile = (step: RunStep, mitLinie: boolean, imVerlauf = true) => {
    const istAktiv = anstehend.has(step.id);
    const ampel = ampelFuerSchritt(step, vorlauf, istAktiv);
    const erledigt = istErledigt(step);
    const uebersprungen = step.status === 'uebersprungen';
    // Eingeklappt: Ist bzw. „Übersprungen am …“; ein erledigter Schritt nennt dazu, wie er ausging – die Antwort
    // der Entscheidung und die erfasste Freigabe- bzw. Prüfbericht-Nr. –, ab dem zweiten Durchlauf den Durchlauf,
    // an der formalen Prüfung den Tag des Prüfberichts
    const antwort = erledigt && !uebersprungen && step.typ === 'entscheidung' ? massgeblicheAntwort(step) : undefined;
    const kurzInfo = erledigt
      ? [
          uebersprungen
            ? step.istDatum
              ? `Übersprungen am ${formatDate(step.istDatum)}`
              : 'Übersprungen'
            : `Ist ${formatDate(step.istDatum)}`,
          antwort ? `Antwort „${antwort.text}“` : '',
          uebersprungen ? '' : nachweisText(step.nachweis, step.nachweisNummer, step.freigabeDatum),
          (step.durchlauf ?? 1) > 1 ? `${step.durchlauf}. Durchlauf` : '',
          step.pruefberichtErstellt ? `Prüfbericht erstellt am ${formatDate(step.pruefberichtErstellt)}` : '',
        ]
          .filter(Boolean)
          .join(' · ')
      : imVerlauf && step.sollDatum
        ? `Soll voraussichtlich ${formatDate(step.sollDatum)}`
        : (step.historie ?? []).length > 0
          ? `${step.historie.length} frühere${step.historie.length === 1 ? 'r' : ''} Durchl${step.historie.length === 1 ? 'auf' : 'äufe'}`
          : step.pruefberichtErstellt
            ? `Prüfbericht erstellt am ${formatDate(step.pruefberichtErstellt)}`
            : '';
    // Anstehende Schritte sind stets offen; erledigte und künftige bleiben auf
    // Titel und Nummer reduziert und lassen sich per Klick aufklappen.
    const dauerhaftOffen = istAktiv && !beendet;
    const details = dauerhaftOffen || aufgeklappt.includes(step.id);
    const nr = nummer.get(step.id);
    return (
      <div
        className={`step-row mit-aktion ${dauerhaftOffen ? 'aktiv' : ''} ${details ? '' : 'kompakt'}`}
        key={step.id}
      >
        <div className="step-marker">
          {/* Übersprungen: neutrales graues Symbol statt des grünen Hakens */}
          <div
            className={`step-num ${
              uebersprungen
                ? 'uebersprungen'
                : ampel === 'erledigt'
                  ? 'done'
                  : ampel === 'ueberfaellig'
                    ? 'late'
                    : istAktiv
                      ? 'current'
                      : ''
            }`}
            title={uebersprungen ? 'Übersprungen' : undefined}
          >
            {uebersprungen ? (
              <Icon name="uebersprungen" size={13} strokeWidth={2.2} />
            ) : erledigt ? (
              <Icon name="check" size={12} strokeWidth={2.4} />
            ) : (
              (nr ?? '·')
            )}
          </div>
          {mitLinie ? <div className="step-line" /> : null}
        </div>

        <div className="step-body">
          <div className="step-title">
            {dauerhaftOffen ? (
              <strong>{step.name}</strong>
            ) : (
              <button
                type="button"
                className={`step-aufklappen ${details ? 'offen' : ''}`}
                onClick={() => klappen(step.id)}
                title={details ? 'Details ausblenden' : 'Details anzeigen'}
              >
                <strong>{step.name}</strong>
                <span className="chev">
                  <Icon name="chevron" size={13} />
                </span>
              </button>
            )}
            {details ? (
              <>
                <StepTypBadge typ={step.typ} />
                {step.status === 'uebersprungen' ? <Badge>Übersprungen</Badge> : <AmpelBadge ampel={ampel} />}
                {abweichend.has(step.id) ? <Badge ton="orange">Abweichung</Badge> : null}
                {(step.durchlauf ?? 1) > 1 ? <Badge ton="purple">{step.durchlauf}. Durchlauf</Badge> : null}
              </>
            ) : (
              <span className="small tertiary">{kurzInfo}</span>
            )}
          </div>
          {details ? schrittDetails(step, istAktiv, imVerlauf) : null}
        </div>

        {!beendet ? (
          <button
            type="button"
            className="btn-icon step-anpassen"
            title="Schritt anpassen"
            aria-label="Schritt anpassen"
            onClick={() => setBearbeitenId(step.id)}
          >
            <Icon name="bearbeiten" size={15} />
          </button>
        ) : null}
      </div>
    );
  };

  /* ---------------- Paralleler Block ---------------- */

  const blockAnsicht = (a: Extract<Abschnitt<RunStep>, { art: 'parallel' }>) => {
    const name = (id: ID | null) => (id ? (run.steps.find((s) => s.id === id)?.name ?? '?') : '');
    const durchgang = a.zweige.flatMap((z) => z.schritte)[0]?.blockDurchgang ?? 1;
    return (
      <div className="pl-block" key={`${a.block}-${durchgang}`}>
        <div className="pl-block-kopf">
          <strong>{blockTitel(a.name, a.zweige.length)}</strong>
          {durchgang > 1 ? <Badge ton="purple">{durchgang}. Durchgang</Badge> : null}
          <span>Die Zweige laufen gleichzeitig.</span>
        </div>
        <div className="pl-zweige">
          {a.zweige.map((z) => {
            const fertig = z.schritte.filter(istErledigt).length;
            return (
              <div className="pl-zweig" key={z.zweig}>
                <div className="pl-zweig-kopf">
                  <span title={z.name ? `Zweig ${z.zweig + 1}` : undefined}>{zweigTitel(z.name, z.zweig)}</span>
                  <span>
                    {fertig} von {z.schritte.length} erledigt
                  </span>
                </div>
                {z.schritte.length === 0 ? <div className="pl-zweig-leer">Keine Schritte in diesem Zweig.</div> : null}
                {z.schritte.map((s, i) => zeile(s, i < z.schritte.length - 1))}
                {z.rueckSprungZu ? (
                  <div className="pl-hinweis schleife">
                    ↺ Rücksprung im Zweig zu „{z.rueckSprungZu.name}“ – ist der Zweig bis hier erledigt, beginnt dort ein
                    weiterer Durchlauf.
                  </div>
                ) : null}
                {z.abgeschnitten ? (
                  <div className="pl-hinweis">
                    Der Block wird über einen anderen Zweig verlassen – hier wird Laufendes noch erledigt, Neues beginnt
                    nicht mehr.
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
        {a.ausstiegVon && a.ausstiegNach ? (
          <div className="pl-hinweis ausstieg">
            Der Block wird über „{name(a.ausstiegVon)}“ verlassen – nach diesem Schritt geht es bei „
            {name(a.ausstiegNach)}“ weiter.
            {a.ausstiegWirksam ? ' Die übrigen Zweige beginnen nichts Neues mehr.' : ''}
          </div>
        ) : null}
        <div className="pl-block-fuss">Weiter, wenn alle Zweige erledigt sind.</div>
      </div>
    );
  };

  /* ---------------- Kopf ---------------- */

  const gv = nw.gesamtverzug;
  const anzeigeIndex = istAktuellerLauf(run) ? doc?.index : run.index;
  // Die Bemerkung des Eintrags (der Export führt sie nicht); geändert wird sie im Eintragsdialog
  const bemerkung = (doc?.bemerkung ?? '').trim();
  const ende =
    run.status === 'abgebrochen'
      ? { label: 'Abgebrochen am', wert: formatDate(run.abbruchDatum) }
      : run.status === 'abgeschlossen'
        ? { label: 'Abgeschlossen am', wert: formatDate(nw.ende) }
        : { label: 'Ende voraussichtlich', wert: nw.ende ? formatDate(nw.ende) : '–' };
  // Freigabe getrennt vom Ende – das Ende schließt Genehmigung und Versand ein. Ohne
  // Freigabe sagt die Unterzeile, ob der Workflow keinen Schritt mit Freigabe-Nr. hat
  // oder der Lauf ihn nicht erreicht (Prognose) bzw. nicht erledigt hat (beendet).
  const freigabe = freigabeVon(run, nw);
  const freigabeKennzahl = freigabe
    ? {
        label: freigabe.erteilt ? 'Freigabe erteilt am' : 'Freigabe voraussichtlich',
        wert: formatDate(freigabe.datum),
        // Freigabedatum von Hand: das Ist des Schritts dazu
        sub: `„${freigabe.name}“${freigabe.datum !== freigabe.ist ? ` · Ist ${formatDate(freigabe.ist)}` : ''}`,
      }
    : {
        label: run.status === 'laufend' ? 'Freigabe voraussichtlich' : 'Freigabe',
        wert: '–',
        sub: !hatFreigabeschritt(run)
          ? 'kein Schritt mit Freigabe-Nr.'
          : run.status === 'laufend'
            ? 'laut Prognose nicht erreicht'
            : 'nicht erteilt',
      };
  // Außerhalb des Verlaufs: schon durchlaufene (vor einem Rücksprung) und nie durchlaufene getrennt
  const abseitsMitVergangenheit = abseits.filter((s) => (s.historie ?? []).length > 0 || istBegonnen(s));
  const abseitsUebrige = abseits.filter((s) => !abseitsMitVergangenheit.includes(s));
  // Abweichende Schritte (etwa ein eingefügter), an denen der Planlauf vorbeiführt – das sagt der Hinweis zu den
  // Abweichungen im Kopf: offen außerhalb des Verlaufs, nie erledigt und auch laut Prognose nicht mehr erreicht.
  // Während einer Nacharbeit (etwa nach „Nein“ der formalen Prüfung) liegt alles hinter dem Rücksprung nur
  // vorübergehend außerhalb – die Prognose (dieselbe wie für den Fortschritt) rechnet es ein, der Hinweis schweigt.
  // Ein abgeschlossener Lauf hat keine Prognose: Dort zählt allein der Verlauf.
  const nochErreicht = new Set(ausstehend?.ausfuehrungen.map((a) => a.stepId));
  const abweichendAbseits = abseits.filter(
    (s) => abweichend.has(s.id) && !istErledigt(s) && (s.historie ?? []).length === 0 && !nochErreicht.has(s.id),
  );

  return (
    <div className="stack">
      <div className="row-between wrap">
        <button type="button" className="btn btn-ghost" onClick={onZurueck} title={zurueckTitel}>
          <Icon name="zurueck" size={14} /> Zurück
        </button>
        <div className="row wrap">
          {doc ? (
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => setEintragOffen(true)}
              title="Stammdaten des Eintrags bearbeiten – derselbe Dialog wie in der Planliste"
            >
              <Icon name="bearbeiten" size={14} /> Eintrag bearbeiten …
            </button>
          ) : null}
          {indexAenderbar ? (
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => setNeuerIndex(true)}
              title={
                run.status === 'laufend'
                  ? 'Für den geänderten Stand beginnt ein neuer Planlauf – dieser wird abgebrochen'
                  : 'Planänderung: Für den geänderten Stand beginnt ein neuer Planlauf – dieser bleibt abgeschlossen'
              }
            >
              {worte.neu} …
            </button>
          ) : null}
          {run.status === 'laufend' ? (
            <>
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => setNeustart('neu')}
                title="Anderen Workflow wählen und den Planlauf von vorn beginnen"
              >
                Workflow ändern …
              </button>
              <button type="button" className="btn btn-outline" onClick={() => setAbbrechen(true)}>
                Planlauf abbrechen
              </button>
            </>
          ) : null}
          <button type="button" className="btn btn-danger" onClick={() => setLaufLoeschen(true)}>
            <Icon name="loeschen" size={14} /> Lauf löschen
          </button>
        </div>
      </div>

      {run.status === 'abgebrochen' && run.abbruchArt === 'aufgeteilt' ? (
        <Callout>
          <strong>
            In Einzelläufe der Pläne aufgeteilt{run.abbruchDatum ? ` am ${formatDate(run.abbruchDatum)}` : ''}.
          </strong>
          <div>Jeder Plan des Verzeichnisses führt den Planlauf seither mit dem übernommenen Stand selbst fort.</div>
        </Callout>
      ) : run.status === 'abgebrochen' && run.abbruchArt === 'neu_gestartet' ? (
        <Callout>
          <div className="row-between wrap" style={{ gap: 10 }}>
            <span>
              <strong>
                Mit geändertem Workflow neu gestartet{run.abbruchDatum ? ` am ${formatDate(run.abbruchDatum)}` : ''}.
              </strong>
              <div>{run.abbruchGrund}</div>
            </span>
            {nachfolger ? (
              <button type="button" className="btn btn-sm btn-outline" onClick={() => oeffneLauf?.(nachfolger.id)}>
                Aktuellen Planlauf öffnen
              </button>
            ) : null}
          </div>
        </Callout>
      ) : run.status === 'abgebrochen' && run.abbruchArt === 'gebuendelt' ? (
        <Callout>
          <strong>
            Wieder im Planlauf des Verzeichnisses gebündelt
            {run.abbruchDatum ? ` am ${formatDate(run.abbruchDatum)}` : ''}.
          </strong>
          <div>Der Plan läuft seither im gebündelten Lauf seines Verzeichnisses mit.</div>
        </Callout>
      ) : run.status === 'abgebrochen' ? (
        <Callout ton="error" icon="!">
          <div className="row-between wrap" style={{ gap: 10 }}>
            <span>
              <strong>
                Planlauf abgebrochen{run.abbruchDatum ? ` am ${formatDate(run.abbruchDatum)}` : ''}
                {run.abbruchArt === 'neuer_index' && run.abbruchNeuerIndex
                  ? ` – ersetzt durch ${worte.label} ${run.abbruchNeuerIndex}`
                  : ''}
                .
              </strong>
              <div>{run.abbruchGrund || 'Ohne Begründung.'}</div>
            </span>
            {nachfolger ? (
              <button type="button" className="btn btn-sm btn-outline" onClick={() => oeffneLauf?.(nachfolger.id)}>
                Aktuellen Planlauf öffnen
              </button>
            ) : null}
          </div>
        </Callout>
      ) : run.ersetztDurch ? (
        <Callout icon="i">
          <div className="row-between wrap" style={{ gap: 10 }}>
            <span>
              <strong>
                Ersetzt durch {worte.label} {run.ersetztDurch.index || '–'} am {formatDate(run.ersetztDurch.datum)}{' '}
                (Planänderung).
              </strong>
              <div>
                Der Planlauf bleibt mit seinem Ist abgeschlossen und zum Nachschlagen erhalten.
                {run.ersetztDurch.grund ? ` Anlass: ${run.ersetztDurch.grund}` : ''}
              </div>
            </span>
            {nachfolger ? (
              <button type="button" className="btn btn-sm btn-outline" onClick={() => oeffneLauf?.(nachfolger.id)}>
                Aktuellen Planlauf öffnen
              </button>
            ) : null}
          </div>
        </Callout>
      ) : null}

      <Card>
        <CardHeader
          /* Ein abgelöster bzw. abgebrochener Lauf nennt seinen eigenen Index – der Eintrag führt schon den neuen */
          titel={
            doc
              ? `${eintragName(doc)}${anzeigeIndex ? ` (${INDEX_LABEL[doc.kind]} ${anzeigeIndex})` : ''}`
              : run.name
          }
          sub={`${doc ? '' : 'ohne Plan · '}Start: ${formatDate(run.start)} · Vorlage: ${run.templateName}`}
          actions={<RunStatusBadge status={run.status} />}
        />
        <div className="pl-kennzahlen">
          <Kennzahl
            label="Fortschritt"
            wert={`${fortschrittWert} %`}
            sub={
              ausstehend ? (
                <span title="Der Prozentwert zählt über den voraussichtlichen Weg bis zum Ende, gewichtet nach den Fristen der Schritte – nach einem Rücksprung zählt die Wiederholung mit.">
                  {erledigtImVerlauf} von {erledigtImVerlauf + ausstehend.ausfuehrungen.length} Schritten erledigt
                  {/* Bricht die Zeile um, geht der Trennpunkt mit in die zweite – er bleibt nicht am Zeilenende hängen */}
                  {nachFristen ? (
                    <>
                      {' '}
                      <span className="whitespace-nowrap">· nach Fristen gewichtet</span>
                    </>
                  ) : null}
                </span>
              ) : (
                `${erledigtImVerlauf} von ${verlauf.schritte.length} Schritten im Verlauf erledigt`
              )
            }
          >
            <Progress wert={fortschrittWert} />
          </Kennzahl>
          <Kennzahl label={freigabeKennzahl.label} wert={freigabeKennzahl.wert} sub={freigabeKennzahl.sub} />
          <Kennzahl
            label={ende.label}
            wert={ende.wert}
            sub={
              nw.basisEnde
                ? `geplant ${formatDate(nw.basisEnde)}`
                : run.basis
                  ? 'geplantes Ende nicht berechenbar'
                  : 'ohne Basisplan'
            }
          />
          <Kennzahl
            label="Verzug gegenüber Basis"
            wert={basisVerzugText(gv)}
            ton={gv === null ? '' : gv > 0 ? 'rot' : 'gruen'}
            sub={
              ueberfaellig
                ? `„${ueberfaellig.step.name}“ ${tageText(ueberfaellig.tage)} überfällig`
                : run.status === 'laufend' && nw.endeIstPrognose
                  ? 'nach Prognose'
                  : undefined
            }
          />
        </div>
        {abweichend.size > 0 || run.bemerkung || bemerkung || vorherige.length > 0 || veraltet ? (
          <div className="card-pad" style={{ borderTop: '1px solid var(--separator)' }}>
            {veraltet && vorlage ? (
              <Callout icon="i">
                <div className="row-between wrap" style={{ gap: 10 }}>
                  <span>
                    Der Workflow „{vorlage.name}“ wurde seit dem Start dieses Planlaufs geändert – der Lauf folgt noch
                    der früheren Fassung.
                  </span>
                  <button type="button" className="btn btn-sm btn-outline" onClick={() => setNeustart('umstellen')}>
                    Auf aktuelle Fassung umstellen …
                  </button>
                </div>
              </Callout>
            ) : null}
            {abweichend.size > 0 ? (
              <div className="mt-2.5 first:mt-0">
                <Callout ton="warn" icon="!">
                  {abweichend.size === 1 ? 'Ein Schritt weicht' : `${abweichend.size} Schritte weichen`} vom Standard-Workflow ab. Änderungen wirken nur in diesem
                  Planlauf.
                  {abweichendAbseits.length > 0 ? (
                    <div>
                      {inWorten(abweichendAbseits.map((s) => s.name))}{' '}
                      {beendet
                        ? abweichendAbseits.length === 1
                          ? 'lag nicht im Verlauf – der Schritt wurde nicht durchlaufen.'
                          : 'lagen nicht im Verlauf – die Schritte wurden nicht durchlaufen.'
                        : abweichendAbseits.length === 1
                          ? 'liegt nicht im aktuellen Verlauf – auf dem gewählten Weg wird der Schritt nicht durchlaufen.'
                          : 'liegen nicht im aktuellen Verlauf – auf dem gewählten Weg werden die Schritte nicht durchlaufen.'}
                    </div>
                  ) : null}
                </Callout>
              </div>
            ) : null}
            {bemerkung ? (
              <div className="mt-2.5 first:mt-0">
                <div className="text-[12.5px] text-gedaempft">Bemerkung</div>
                <div className="whitespace-pre-wrap [overflow-wrap:anywhere]">{bemerkung}</div>
              </div>
            ) : null}
            {run.bemerkung ? <p className="small muted" style={{ marginTop: 10 }}>{run.bemerkung}</p> : null}
            {vorherige.length > 0 ? (
              <div className="row wrap" style={{ gap: 6, marginTop: 10 }}>
                <span className="small muted">Frühere Läufe vor dem Neustart:</span>
                {vorherige.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    className="btn btn-sm btn-ghost"
                    onClick={() => oeffneLauf?.(r.id)}
                    title="Bisherigen Lauf zum Nachschlagen öffnen"
                  >
                    Workflow „{r.templateName}“{r.abbruchDatum ? ` · bis ${formatDate(r.abbruchDatum)}` : ''}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
      </Card>

      {doc ? (
        <IndexStaende doc={doc} offenerLauf={run.id} oeffneLauf={(id) => oeffneLauf?.(id)} alsKarte />
      ) : null}

      {plaene.length > 0 && doc ? (
        <Card>
          <CardHeader
            titel="Pläne dieses Verzeichnisses"
            sub={
              <>
                {verzeichnisGebuendelt(doc)
                  ? `${plaene.length} ${plaene.length === 1 ? 'Plan' : 'Pläne'} · ${mitlaufend.length} ${
                      mitlaufend.length === 1 ? 'läuft' : 'laufen'
                    } in diesem Planlauf mit · ${plaene.length - mitlaufend.length} mit eigenem Lauf`
                  : `${plaene.length} ${plaene.length === 1 ? 'Plan' : 'Pläne'} · jeder mit eigenem Planlauf`}
                {buendelnGesperrt ? <div className="mt-1">{BUENDELN_ABGESCHLOSSEN}</div> : null}
              </>
            }
            actions={
              <span className="row" style={{ gap: 6 }}>
                {buendelbar > 0 && !buendelnGesperrt ? (
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => setNachtrag({ art: 'buendeln' })}
                  >
                    Pläne wieder bündeln …
                  </button>
                ) : null}
                {nachtraeglich && ohneEigenenLauf.length > 0 ? (
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => setNachtrag({ art: 'aufteilen' })}
                  >
                    Alle Pläne einzeln weiterführen …
                  </button>
                ) : null}
                <button type="button" className="btn btn-sm" onClick={() => setPlaeneOffen((o) => !o)}>
                  {plaeneOffen ? 'Ausblenden' : 'Anzeigen'}
                </button>
              </span>
            }
          />
          {plaeneOffen
            ? plaene.map((plan) => {
                const eigener = eigenerLaufVon(plan.id);
                return (
                  <div className="list-row" key={plan.id}>
                    <DocKindIcon kind="plan" />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <span className="num">
                        {plan.nummer}
                        {plan.index ? ` · ${INDEX_LABEL.plan} ${plan.index}` : ''}
                      </span>
                      <div>
                        <strong>{plan.titel}</strong>
                      </div>
                    </div>
                    {eigener ? (
                      <>
                        <RunStatusBadge status={eigener.status} />
                        <button
                          type="button"
                          className="btn btn-sm btn-outline"
                          onClick={() => oeffneLauf?.(eigener.id)}
                        >
                          Planlauf öffnen
                        </button>
                      </>
                    ) : (
                      <>
                        <span className="small tertiary">läuft mit</span>
                        {nachtraeglich ? (
                          <button
                            type="button"
                            className="btn btn-sm btn-outline"
                            onClick={() => setNachtrag({ art: 'herausloesen', plan })}
                          >
                            Herauslösen …
                          </button>
                        ) : null}
                      </>
                    )}
                  </div>
                );
              })
            : null}
        </Card>
      ) : null}

      {/* data-fokus-liste: Nach dem Erledigen geht der Fokus an den Knopf des nun anstehenden Schritts */}
      <Card data-fokus-liste="">
        <CardHeader
          titel="Prozessschritte"
          sub="Die Frist zählt ab dem Ist des vorherigen Schritts."
          actions={
            !beendet ? (
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setNeuerSchritt(true)}>
                <Icon name="plus" size={13} /> Schritt einfügen
              </button>
            ) : null
          }
        />
        {verlauf.abschnitte.map((a, k) =>
          a.art === 'schritt'
            ? zeile(a.step, k < verlauf.abschnitte.length - 1 || Boolean(verlauf.rueckSprungZu))
            : blockAnsicht(a),
        )}

        {verlauf.rueckSprungZu ? (
          <div className="step-row">
            <div className="step-marker">
              <div className="step-num" title="Rücksprung">
                <Icon name="schleife" size={12} />
              </div>
            </div>
            <div className="step-body">
              <div className="step-title">
                <strong>Rücksprung zu „{verlauf.rueckSprungZu.name}“</strong>
                <Badge ton="purple">Schleife</Badge>
              </div>
              <p className="small muted">
                Der Ablauf führt hier zurück. Sobald der Schritt davor erledigt wird, beginnt ab diesem Schritt
                ein weiterer Durchlauf.
              </p>
            </div>
          </div>
        ) : null}

        {abseitsMitVergangenheit.length > 0 ? (
          <div className="pl-abseits">
            <div className="small muted">Früher durchlaufen (vor dem Rücksprung):</div>
            <div>{abseitsMitVergangenheit.map((s) => zeile(s, false, false))}</div>
          </div>
        ) : null}
        {abseitsUebrige.length > 0 ? (
          <div className="pl-abseits">
            <div className="small muted">
              Nicht im aktuellen Verlauf:
            </div>
            <div className="row wrap" style={{ gap: 6 }}>
              {abseitsUebrige.map((s) => (
                // Ein abweichender Schritt (etwa ein eingefügter) ist gekennzeichnet wie in der aufgeklappten Zeile
                <span key={s.id} className="inline-flex max-w-full flex-wrap items-center gap-0.5">
                  <span className="badge">
                    {s.name}
                    {s.roleName ? ` · ${s.roleName}` : ''}
                  </span>
                  {abweichend.has(s.id) ? <Badge ton="orange">Abweichung</Badge> : null}
                </span>
              ))}
            </div>
          </div>
        ) : null}
      </Card>

      <TerminnachweisKarte project={project} run={run} doc={doc} nw={nw} kontakte={kontakte} />

      <ProtokollKarte run={run} />

      {mailStepId && run.steps.some((s) => s.id === mailStepId) ? (
        <EmailDialog project={project} runId={run.id} stepId={mailStepId} onClose={() => setMailStepId(null)} />
      ) : null}
      {versandOffen ? <SammelErinnern art="versand" runIds={[run.id]} onClose={() => setVersandOffen(false)} /> : null}

      {bearbeitenId && run.steps.some((s) => s.id === bearbeitenId) ? (
        <SchrittDialog
          key={bearbeitenId}
          project={project}
          run={run}
          stepId={bearbeitenId}
          verlauf={verlauf}
          nummer={nummer}
          onClose={() => setBearbeitenId(null)}
        />
      ) : null}

      {neuerSchritt ? (
        <SchrittDialog
          project={project}
          run={run}
          verlauf={verlauf}
          nummer={nummer}
          onClose={() => setNeuerSchritt(false)}
        />
      ) : null}

      {wiederOeffnenId && run.steps.some((s) => s.id === wiederOeffnenId) ? (
        <WiederOeffnenDialog run={run} stepId={wiederOeffnenId} onClose={() => setWiederOeffnenId(null)} />
      ) : null}

      {nachweisDialog}

      {berichtStepId && run.steps.some((s) => s.id === berichtStepId) ? (
        <PruefberichtDialog
          run={run}
          step={run.steps.find((s) => s.id === berichtStepId)!}
          onClose={() => setBerichtStepId(null)}
        />
      ) : null}

      {nachtrag?.art === 'herausloesen' ? (
        <ConfirmDialog
          titel="Plan herauslösen?"
          text={herausloesenText(nachtrag.plan, doc, run, true)}
          bestaetigenLabel="Herauslösen"
          onConfirm={() => {
            if (planHerausloesen(nachtrag.plan.id)) toast('Plan herausgelöst – er läuft jetzt einzeln weiter.');
          }}
          onClose={() => setNachtrag(null)}
        />
      ) : null}

      {nachtrag?.art === 'buendeln' && doc ? (
        <BuendelnDialog
          verzeichnis={doc}
          onClose={() => setNachtrag(null)}
          onGebuendelt={(runId) => {
            setPlaeneOffen(true);
            // Ist ein neuer Verzeichnislauf entstanden, dorthin wechseln
            if (runId !== run.id) oeffneLauf?.(runId);
          }}
        />
      ) : null}

      {nachtrag?.art === 'aufteilen' ? (
        <ConfirmDialog
          titel="Alle Pläne einzeln weiterführen?"
          text={`${ohneEigenenLauf.length === 1 ? 'Ein Plan erhält' : `${ohneEigenenLauf.length} Pläne erhalten`} einen eigenen Planlauf mit dem Stand dieses Laufs. Dieser gebündelte Lauf endet, das Verzeichnis ordnet die Pläne danach nur noch.`}
          bestaetigenLabel="Einzeln weiterführen"
          onConfirm={() => {
            const anzahl = verzeichnisAufteilen(run.documentId);
            melden(
              anzahl === 1 ? 'Ein Plan läuft jetzt einzeln weiter.' : `${anzahl} Pläne laufen jetzt einzeln weiter.`,
            );
            setPlaeneOffen(true);
          }}
          onClose={() => setNachtrag(null)}
        />
      ) : null}

      {neustart ? (
        <NeustartDialog
          project={project}
          run={run}
          doc={doc}
          umstellen={neustart === 'umstellen'}
          onClose={() => setNeustart(null)}
          onNeuGestartet={(id) => oeffneLauf?.(id)}
        />
      ) : null}

      {abbrechen ? (
        <AbbruchDialog run={run} doc={doc} onClose={() => setAbbrechen(false)} onNeuerLauf={(id) => oeffneLauf?.(id)} />
      ) : null}

      {neuerIndex && doc && indexAenderbar ? (
        <NeuerIndexDialog
          run={run}
          doc={doc}
          onClose={() => setNeuerIndex(false)}
          onNeuerLauf={(id) => oeffneLauf?.(id)}
        />
      ) : null}

      {eintragOffen && doc ? (
        <PlanDialog
          project={project}
          doc={doc}
          onClose={() => setEintragOffen(false)}
          oeffneLauf={(id) => oeffneLauf?.(id)}
          offenerLauf={run.id}
          onGeloescht={onZurueck}
        />
      ) : null}

      {laufLoeschen ? (
        <LaufLoeschenDialog
          run={run}
          onClose={() => setLaufLoeschen(false)}
          onGeloescht={onZurueck}
          onAbbrechenStatt={() => setAbbrechen(true)}
        />
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------ */

/** Frühere Durchläufe eines Schritts (Historie), neueste zuerst. */
function FruehereDurchlaeufe({ run, step, rahmen }: { run: PlanRun; step: RunStep; rahmen: Zeitrahmen }) {
  return (
    <div className="pl-durchlaeufe">
      {[...(step.historie ?? [])].reverse().map((h, i) => {
        const erinnerungen = (step.erinnerungen ?? []).filter((e) => e.durchlauf === h.durchlauf);
        const abw = h.soll && h.ist ? tage(h.soll, h.ist, rahmen) : 0;
        const weg = h.status === 'uebersprungen' ? antwortAngabe(true, h.antwort, step.antworten) : '';
        return (
          <div className="pl-durchlauf" key={`${h.durchlauf}-${i}`}>
            <div className="pl-durchlauf-titel">
              {h.durchlauf}. Durchlauf
              <Badge ton={h.status === 'erledigt' ? 'green' : ''}>{STEP_STATUS_LABEL[h.status]}</Badge>
              <span className="small muted" style={{ fontWeight: 400 }}>
                {h.grund === 'ruecksprung' ? 'beendet durch Rücksprung' : 'beendet durch Wieder öffnen'} am{' '}
                {zeitpunktText(h.beendetAm)}
              </span>
            </div>
            <div className="pl-angaben">
              {h.name !== step.name ? (
                <span>
                  als <b>{h.name}</b>
                </span>
              ) : null}
              <span>
                Person: <b>{h.kontaktName || '–'}</b>
                {h.roleName ? ` (${h.roleName})` : ''}
              </span>
              <span>
                Seite: <b>{h.seite ? SEITE_LABEL[h.seite] : 'Seite fehlt'}</b>
              </span>
              <span>
                Frist: <b>{tageText(h.fristTage)}</b>
              </span>
              <span>
                Soll: <b>{formatDate(h.soll)}</b>
                {h.sollManuell ? (h.sollGrund ? ` (von Hand: ${h.sollGrund})` : ' (von Hand)') : ''}
              </span>
              <span>
                Ist: <b>{formatDate(h.ist)}</b>
              </span>
              {abw > 0 ? (
                <span className="pl-verzug">{tageText(abw)} nach dem Soll</span>
              ) : null}
              {weg ? <span>{weg}</span> : null}
              {h.antwort && h.status !== 'uebersprungen' ? (
                <span>
                  Antwort: <b>{h.antwort}</b>
                  {h.antwortNacharbeit ? ' (führt zu Nacharbeit)' : ''}
                </span>
              ) : null}
              {h.nachweisNummer ? (
                <span>
                  Nachweis: <b>{h.nachweisNummer}</b>
                  {h.freigabeDatum ? (
                    <>
                      {' '}
                      vom <b>{formatDate(h.freigabeDatum)}</b>
                    </>
                  ) : null}
                </span>
              ) : null}
              {h.pruefberichtErstellt ? (
                <span>
                  Prüfbericht erstellt am: <b>{formatDate(h.pruefberichtErstellt)}</b>
                </span>
              ) : null}
              {h.oeffnungSeite ? (
                <span>
                  Erneute Bearbeitung verursacht durch: <b>{SEITE_LABEL[h.oeffnungSeite]}</b>
                </span>
              ) : null}
            </div>
            {h.bemerkung ? <span className="small tertiary">{h.bemerkung}</span> : null}
            {erinnerungen.map((e, k) => (
              <span className="small muted" key={`${e.zeitpunkt}-${k}`}>
                {erinnerungText(e, run, step)}
              </span>
            ))}
          </div>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ */

/**
 * Wieder öffnen mit Erklärung der beiden Fälle (abschluss.ts):
 * Korrektur – solange kein Nachfolger ein Ist hat; sonst erneute Bearbeitung
 * mit einem weiteren Durchlauf ab diesem Schritt – dann mit der Frage, wer sie
 * verursacht hat (Vorgabe Planer; im Terminnachweis unter „Ursache der
 * Nacharbeit“ zu ändern).
 */
function WiederOeffnenDialog({ run, stepId, onClose }: { run: PlanRun; stepId: ID; onClose: () => void }) {
  const { wiederOeffnen } = useStore();
  const toast = useToast();
  const step = run.steps.find((s) => s.id === stepId);
  const moeglich: WiederOeffnenArt = step ? wiederOeffnenArt(run, step) : 'korrektur';
  const [modus, setModus] = useState<WiederOeffnenArt>(moeglich);
  const [eingang, setEingang] = useState(today());
  const [seite, setSeite] = useState<Seite>('planer');
  if (!step) return null;

  const folge = (folgeImVerlauf(verlaufDerKette(run.steps), step.id) ?? []).filter((s) => s.id !== step.id);
  const mitIst = folge.filter((s) => s.istDatum);
  const betroffen = folge.filter((s) => istBegonnen(s));
  const namen = (liste: RunStep[]) => liste.map((s) => `„${s.name}“`).join(', ');

  const bestaetigen = () => {
    if (modus === 'erneut' && !eingang) {
      toast('Bitte den Eingang des neuen Durchlaufs angeben.');
      return;
    }
    // Eingang höchstens heute, wie in „Schritt anpassen“ – `max` am Feld hält nur den Kalender zurück, nicht das Tippen
    if (modus === 'erneut' && eingang > today()) {
      toast('Der Eingang darf nicht in der Zukunft liegen.');
      return;
    }
    const ergebnis = wiederOeffnen(
      run.id,
      step.id,
      modus,
      modus === 'erneut' ? eingang : undefined,
      modus === 'erneut' ? seite : undefined,
    );
    if (ergebnis?.art === 'aenderung') toast(ergebnis.meldung);
    onClose();
  };

  return (
    <Modal
      titel="Schritt wieder öffnen"
      sub={step.name}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Abbrechen
          </button>
          <button type="button" className="btn btn-primary" onClick={bestaetigen}>
            {modus === 'korrektur' ? 'Als Korrektur wieder öffnen' : 'Erneut bearbeiten'}
          </button>
        </>
      }
    >
      <div className="stack" style={{ gap: 14 }}>
        {moeglich === 'korrektur' ? (
          <Field label="Wie soll der Schritt wieder geöffnet werden?">
            <div className="stack" style={{ gap: 10 }}>
              <label className="checkbox" style={{ alignItems: 'flex-start' }}>
                <input type="radio" name="wiederoeffnen" checked={modus === 'korrektur'} onChange={() => setModus('korrektur')} />
                <span>
                  <strong>Korrektur</strong> – etwa nach einer Fehlbedienung: Das Ist-Datum wird entfernt, der Schritt
                  läuft wieder, die nachfolgenden Schritte warten erneut auf ihn. Es entsteht kein neuer Durchlauf.
                  Das geht, solange kein nachfolgender Schritt ein Ist-Datum hat.
                </span>
              </label>
              <label className="checkbox" style={{ alignItems: 'flex-start' }}>
                <input type="radio" name="wiederoeffnen" checked={modus === 'erneut'} onChange={() => setModus('erneut')} />
                <span>
                  <strong>Erneute Bearbeitung</strong> – der Schritt wird noch einmal bearbeitet: Ab hier beginnt ein
                  weiterer Durchlauf, der bisherige Stand bleibt unter „Frühere Durchläufe“ erhalten.
                </span>
              </label>
            </div>
          </Field>
        ) : (
          <Callout icon="i">
            <strong>Erneute Bearbeitung.</strong> Eine Korrektur ist nicht mehr möglich, weil nachfolgende Schritte
            schon ein Ist-Datum haben ({namen(mitIst)}). Ab diesem Schritt beginnt deshalb ein weiterer Durchlauf; der
            bisherige Stand bleibt unter „Frühere Durchläufe“ erhalten.
          </Callout>
        )}
        {modus === 'erneut' ? (
          <>
            {betroffen.length > 0 ? (
              <p className="small muted" style={{ margin: 0 }}>
                Zurückgesetzt und neu durchlaufen werden außerdem: {namen(betroffen)}.
              </p>
            ) : null}
            <Field label="Eingang des neuen Durchlaufs" hint="Höchstens heute – ab diesem Tag zählt die Frist des Schritts erneut.">
              <TextInput value={eingang} onChange={setEingang} type="date" max={today()} />
            </Field>
            <Field
              label="Verursacht durch"
              hint="Dieser Seite rechnet der Terminnachweis die erneut durchlaufenen Schritte zu – dort unter „Ursache der Nacharbeit“ änderbar."
            >
              <Select value={seite} onChange={(v) => setSeite(v as Seite)} options={Object.entries(SEITE_LABEL).map(([value, label]) => ({ value, label }))} />
            </Field>
          </>
        ) : null}
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */

/**
 * Workflow eines laufenden Planlaufs ändern: Workflow wählen, seine Schritte
 * für diesen Lauf anpassen und von vorn beginnen – auf Wunsch mit den bereits
 * erledigten Schritten (gleiche Bezeichnung und Funktion, siehe
 * erledigteUebernehmen). Der neue Lauf behält den Start des bisherigen; das
 * Feld „Eingang Soll“ ist mit dem des Eintrags vorbelegt und ändert ihn nur,
 * wenn man es selbst ändert. Der bisherige Lauf endet als „neu gestartet“ und
 * bleibt zum Nachschlagen erhalten. Die Kurzmeldung nennt, wer im neuen Lauf
 * offene Schritte hat, wo sich das ändert (`zustaendigkeitNeuerLaeufe`).
 */
function NeustartDialog({
  project,
  run,
  doc,
  umstellen,
  onClose,
  onNeuGestartet,
}: {
  project: Project;
  run: PlanRun;
  doc: PlanDocument | undefined;
  /** Auf die aktuelle Fassung desselben Workflows umstellen (erledigte Schritte übernehmen). */
  umstellen: boolean;
  onClose: () => void;
  onNeuGestartet: (runId: string) => void;
}) {
  const { data, planlaufNeuStarten } = useStore();
  const toast = useToast();
  const vorlagen = data.templates.filter((t) => t.projectId === null || t.projectId === project.id);
  const kontakte = data.contacts.filter((c) => c.projectId === project.id);
  const rollen = data.roles.filter((r) => r.projectId === project.id);
  const gewerk = doc?.gewerk ?? '';

  const anfang = vorlagen.find((t) => t.id === run.templateId) ?? vorlagen[0];
  // Schritte, die über „Individueller Workflow“ für den neuen Lauf angepasst sind, bleiben je Workflow gemerkt
  const wahl = useWorkflowWahl(vorlagen, anfang?.id ?? '');
  const { templateId, steps } = wahl;
  const [uebernehmen, setUebernehmen] = useState(umstellen);
  const [grund, setGrund] = useState(umstellen ? 'Auf die aktuelle Fassung des Workflows umgestellt' : '');
  // Vorbelegt mit dem Eingang Soll des Eintrags – auch wenn es zurückliegt; nur eine Änderung von Hand gilt
  const [eingangSoll, setEingangSoll] = useState(doc?.eingangSoll ?? '');

  const vorlage = vorlagen.find((t) => t.id === templateId);
  const fertig = run.steps.filter(istErledigt).length;
  // Nur beim selben Workflow – ein anderer hat ohnehin andere Schritte; verglichen wird mit denen, die der neue Lauf bekommt
  const derselbe = vorlage?.id === run.templateId;
  const fehlend = derselbe ? fehlendeSchritte(run, { steps }).map((s) => s.name) : [];
  const unterschied = [
    derselbe && abweichendeSchritte(run, { steps }).size > 0 ? 'übernimmt eigene Anpassungen nicht' : '',
    fehlend.length === 1 ? `enthält den Schritt ${inWorten(fehlend)}, der im bisherigen fehlt` : '',
    // Beim Namen genannt werden höchstens drei – ein umgebauter Workflow machte den Satz sonst unlesbar
    fehlend.length > 1
      ? `enthält ${fehlend.length > 3 ? `${fehlend.length} Schritte` : `die Schritte ${inWorten(fehlend)}`}, die im bisherigen fehlen`
      : '',
  ].filter(Boolean);
  // Die übrigen Angaben sind schnell wieder eingetragen – gefragt wird nur nach angepassten Schritten
  const verwerfen = useVerwerfenFrage({
    geaendert: wahl.ungenutzteAnpassung,
    text: 'Die angepassten Schritte gehen verloren.',
    onClose,
  });

  /** Laufschritte des neuen Laufs (IDs vor dem Store-Aufruf erzeugt). */
  const laufSchritte = () => {
    const neu = laufSchritteAusVorlage(
      vorlage,
      steps,
      (rolle) => kontaktFuerRolleUndGewerk(kontakte, rollen, rolle, gewerk),
      () => newId('rs'),
    );
    return uebernehmen ? erledigteUebernehmen(run.steps, neu) : neu;
  };
  // Vorschau: wie viele Schritte übernommen würden
  const uebernommen = uebernehmen ? laufSchritte().filter(istErledigt).length : 0;

  const starten = () => {
    if (steps.length === 0 || steps.some((s) => !s.name.trim())) {
      toast('Bitte jeden Schritt des Workflows benennen.');
      return;
    }
    const name = vorlage?.name ?? 'Individuelle Kette';
    const schritte = laufSchritte();
    const zustaendigkeit = zustaendigkeitNeuerLaeufe(data, [{ bisher: run, steps: schritte }]);
    const id = planlaufNeuStarten(run.id, {
      templateId: vorlage?.id ?? null,
      templateName: name,
      steps: schritte,
      grund,
      // Nur ein geändertes Eingang Soll wird am Eintrag nachgetragen
      eingangSoll: doc && eingangSoll !== (doc.eingangSoll ?? '') ? eingangSoll || null : undefined,
    });
    if (!id) return;
    toast(mitZustaendigkeitsText(`Planlauf mit Workflow „${name}“ neu gestartet.`, zustaendigkeit));
    verwerfen.loslassen();
    onClose();
    onNeuGestartet(id);
  };

  return (
    <Modal
      titel={umstellen ? 'Auf aktuelle Fassung umstellen' : 'Workflow ändern und neu starten'}
      sub={run.name}
      wide
      onClose={verwerfen.schliessen}
      // Ein Klick daneben verwirft die im Editor angepassten Schritte und den Grund nicht
      klickDanebenSchliesst={false}
      footer={
        <>
          <button type="button" className="btn" onClick={verwerfen.schliessen}>
            Abbrechen
          </button>
          <button type="button" className="btn btn-primary" onClick={starten}>
            Neu starten
          </button>
        </>
      }
    >
      <div className="stack" style={{ gap: 16 }}>
        <Callout ton="warn" icon="!">
          {uebernehmen
            ? `Der Planlauf beginnt mit dem gewählten Workflow neu; erledigte Schritte gleicher Bezeichnung und Funktion werden übernommen (${uebernommen} von ${fertig}) – ab dem ersten Schritt ohne Gegenstück geht es weiter.`
            : 'Der Planlauf beginnt von vorn – alle Schritte starten neu.'}{' '}
          Der bisherige Lauf mit Workflow „{run.templateName}“ ({fertig} von {run.steps.length} Schritten
          abgeschlossen) bleibt zum Nachschlagen erhalten und ist über den neuen Planlauf erreichbar.{' '}
          {unterschied.length > 0 ? `Der neue Lauf ${unterschied.join(' und ')}. ` : ''}
          {VERZUG_NACH_NEUSTART}
        </Callout>
        <div className="form-grid">
          <Field label="Workflow" full hint={vorlage?.beschreibung}>
            <Select
              value={templateId}
              onChange={wahl.wechseln}
              options={vorlagen.map((t) => ({ value: t.id, label: `${t.name} (${t.steps.length} Schritte)` }))}
            />
          </Field>
          <Field
            label="Erledigte Schritte übernehmen"
            full
            hint="Entlang des neuen Ablaufs ab Beginn, solange der bisherige Lauf einen erledigten Schritt gleicher Bezeichnung und Funktion hat – mit Ist, Eingang, Antwort und Nachweis."
          >
            <label className="checkbox">
              <input type="checkbox" checked={uebernehmen} onChange={(e) => setUebernehmen(e.target.checked)} />
              Erledigte Schritte übernehmen
            </label>
          </Field>
          {doc ? (
            <Field
              label="Eingang Soll"
              hint={
                // Beginnt der Lauf von vorn, machte ein zurückliegendes Datum den ersten Schritt sofort überfällig
                eingangSoll && eingangSoll < today() && uebernommen === 0
                  ? 'Das Datum liegt in der Vergangenheit – der erste Schritt wäre sofort überfällig.'
                  : 'Soll-Termin des ersten Schritts; gilt für den Eintrag – leer: Termine ab dem Start'
              }
            >
              <TextInput value={eingangSoll} onChange={setEingangSoll} type="date" />
            </Field>
          ) : null}
          <Field label="Grund" hint="optional – steht am bisherigen und am neuen Lauf">
            <TextInput value={grund} onChange={setGrund} placeholder="z.B. Prüfstatik erforderlich" />
          </Field>
        </div>
        <LaufSchritte
          vorlage={vorlage}
          steps={steps}
          angepasst={wahl.angepasst}
          rollen={funktionenFuerGewerk(rollen, gewerk)}
          onUebernehmen={wahl.anpassen}
          onZuruecksetzen={wahl.zuruecksetzen}
          neuerLauf
        />
        {verwerfen.frage}
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */

/**
 * Hinter einer Entscheidung mit mehreren Antworten hängt ein eingefügter Schritt nur an einer von ihnen – der
 * maßgeblichen (gewählt, sonst die erste; `schrittImLaufEinfuegen`, Position `danach`); über jede andere führt
 * der Planlauf an ihm vorbei. Liefert diese Antwort und die übrigen, sonst null.
 */
function haengtAn(vorgaenger: RunStep | undefined): { antwort: Antwort; uebrige: Antwort[] } | null {
  if (!vorgaenger || vorgaenger.typ !== 'entscheidung' || vorgaenger.antworten.length < 2) return null;
  const antwort = massgeblicheAntwort(vorgaenger);
  return antwort ? { antwort, uebrige: vorgaenger.antworten.filter((a) => a.id !== antwort.id) } : null;
}

/** Aufzählung in Worten: „„A““, „„A“ und „B““, „„A“, „B“ und „C““ – mit `wort` „oder“ entsprechend. */
function inWorten(namen: string[], wort: 'und' | 'oder' = 'und'): string {
  const zitiert = namen.map((n) => `„${n}“`);
  return zitiert.length <= 1 ? (zitiert[0] ?? '') : `${zitiert.slice(0, -1).join(', ')} ${wort} ${zitiert[zitiert.length - 1]}`;
}

/** Mögliche Stelle für einen eingefügten Schritt (siehe einfuegenMoeglich). */
interface EinfuegeOrt {
  wert: string;
  label: string;
  nachId: ID | null;
  position: EinfuegePosition;
}

/**
 * Zulässige Stellen zum Einfügen: hinter jedem Schritt des Verlaufs, in einem
 * parallelen Block auch am Ende eines Zweigs bzw. nach dem Block – nur dort,
 * wo der neue Schritt nichts Erledigtes überholt.
 *
 * Hat der Eintrag ein Eingang Soll, gibt es die Stelle vor dem ersten Schritt
 * nicht: Das Eingang Soll gilt für den ersten Schritt im ersten Durchlauf
 * (recalcSollDaten) – der neue Schritt erhielte es anstelle seiner Frist und
 * wäre nach einem verstrichenen Eingang Soll vom ersten Augenblick an überfällig.
 *
 * Hinter einer Entscheidung mit mehreren Antworten nennt der Eintrag die
 * Antwort, an der der neue Schritt hängt (`haengtAn`).
 */
function einfuegeOrte(run: PlanRun, verlauf: Verlauf<RunStep>, nummer: Map<ID, number>, mitEingangSoll: boolean): EinfuegeOrt[] {
  const orte: EinfuegeOrt[] = [];
  const dazu = (nachId: ID | null, position: EinfuegePosition, label: string) => {
    if (einfuegenMoeglich(run.steps, nachId, position)) orte.push({ wert: `${position}:${nachId ?? ''}`, label, nachId, position });
  };
  /** „nach 4. BVB-Freigabe“, hinter einer Entscheidung mit mehreren Antworten „… – auf die Antwort „Ja““. */
  const nach = (s: RunStep) => {
    const an = haengtAn(s);
    return `nach ${nummer.get(s.id)}. ${s.name}${an ? ` – auf die Antwort „${an.antwort.text}“` : ''}`;
  };
  if (!mitEingangSoll) dazu(null, 'danach', '– an den Anfang –');
  for (const a of verlauf.abschnitte) {
    if (a.art === 'schritt') {
      dazu(a.step.id, 'danach', nach(a.step));
      continue;
    }
    for (const z of a.zweige) {
      for (const s of z.schritte) dazu(s.id, 'danach', `${nach(s)} (${zweigTitel(z.name, z.zweig)})`);
      const letzter = z.schritte[z.schritte.length - 1];
      // Endet der Zweig nicht einfach mit dem letzten Schritt (Rücksprung, Ausstieg), eigens ans Zweigende
      if (letzter && (z.rueckSprungZu || z.ausstieg)) {
        dazu(letzter.id, 'zweigende', z.name ? `am Ende von „${z.name}“` : `am Ende von Zweig ${z.zweig + 1}`);
      }
    }
    const erster = a.zweige.flatMap((z) => z.schritte)[0];
    if (erster) {
      dazu(
        erster.id,
        'nach_block',
        a.name ? `nach dem parallelen Block „${a.name}“ (bevor es weitergeht)` : 'nach dem parallelen Block (bevor es weitergeht)',
      );
    }
  }
  return orte;
}

/** Antwort einer eingefügten Entscheidung im Dialog – E-Mail-Regeln entstehen erst beim Einfügen. */
type AntwortEntwurf = Pick<Antwort, 'id' | 'text' | 'ziel' | 'nacharbeit'>;

/**
 * Wohin die Antworten einer an `ort` eingefügten Entscheidung führen können:
 * jeder Schritt des Laufs, den die Ablaufregeln zulassen – nicht die Schritte
 * anderer Zweige desselben Blocks (unzulässig, siehe nachfolger). Zuerst die
 * Schritte des Verlaufs, dann die außerhalb des bisherigen Wegs (etwa
 * „Rückmeldung an Planer“ nach einem „Nein“, das bisher niemand gewählt hat).
 * `zurueckBis`: Position im Verlauf, bis zu der ein Ziel ein Rücksprung ist
 * (die Einfügestelle). `vorgabe` ist das Ziel von „Nein“ – der Schritt,
 * hinter dem eingefügt wird, sonst der letzte mögliche davor.
 */
function rueckZiele(
  run: PlanRun,
  verlauf: Verlauf<RunStep>,
  ort: EinfuegeOrt | undefined,
): { ziele: RunStep[]; vorgabe: ID | null; zurueckBis: number } {
  if (!ort || ort.nachId === null) return { ziele: [], vorgabe: null, zurueckBis: -1 };
  // Probe mit einer Entscheidung an der Stelle – welche Ziele zulässig sind, hängt nur von der Lage ab
  const neu: RunStep = {
    ...run.steps[0],
    ...neueLaufFelder(),
    id: '\u0000probe',
    typ: 'entscheidung',
    antworten: [{ id: '\u0000probe-a', text: '', ziel: null, nacharbeit: false, mails: [] }],
    naechster: null,
    parallel: null,
  };
  const probe = mitEingefuegtem(run.steps, ort.nachId, neu, ort.position);
  const i = probe.findIndex((s) => s.id === neu.id);
  if (i < 0) return { ziele: [], vorgabe: null, zurueckBis: -1 };
  const reihe = verlauf.schritte;
  const anker = reihe.findIndex((s) => s.id === ort.nachId);
  const block = ort.position === 'nach_block' ? reihe[anker]?.parallel?.block : undefined;
  // Nach dem Block: bis zu seinem letzten Schritt (Zweige stehen flach hintereinander)
  const bis = block ? reihe.reduce((m, s, k) => (s.parallel?.block === block ? k : m), anker) : anker;
  const st = strukturVon(probe);
  const zulaessig = (s: RunStep) => nachfolger(probe, i, s.id, st).art !== 'zweigende';
  const imVerlauf = new Set(reihe.map((s) => s.id));
  const ziele = [...reihe, ...run.steps.filter((s) => !imVerlauf.has(s.id))].filter(zulaessig);
  const zurueck = reihe.slice(0, bis + 1).filter(zulaessig);
  const vorgabe = zurueck.some((s) => s.id === ort.nachId) ? ort.nachId : (zurueck[zurueck.length - 1]?.id ?? null);
  return { ziele, vorgabe, zurueckBis: bis };
}

type SchrittForm = {
  name: string;
  typ: StepType;
  roleName: string;
  contactId: string | null;
  /** Person von Hand gewählt – sie bleibt trotz neuer Besetzung stehen. */
  contactManuell: boolean;
  fristTage: number;
  sollManuell: boolean;
  sollDatum: string;
  /** Freiwillig: Grund eines Solls von Hand (siehe RunStep.sollGrund). */
  sollGrund: string;
  istDatum: string;
  eingangIst: string;
  nachweisNummer: string;
  /** Freigabedatum von Hand (RunStep.freigabeDatum) – leer: wie das Ist. */
  freigabeDatum: string;
  bemerkung: string;
  nachweis: Nachweis;
  versandAnliegen: VersandAnliegen | null;
};

/**
 * Schritt anpassen (mit `stepId`) bzw. einfügen. Kein Statusfeld – der Status
 * ändert sich nur über Erledigt, Überspringen und Wieder öffnen. Das Ist ist
 * nur bei erledigten Schritten änderbar, der Eingang bei anstehenden und
 * erledigten – außer beim offenen ersten Schritt, dessen Eingang Start und
 * Eingang Soll folgt. Beide liegen höchstens am heutigen Tag; ein künftiger
 * Eingang, der schon so gespeichert ist (Planlauf mit späterem Start, dessen
 * erster Schritt früher erledigt wurde), sperrt nichts, solange er bleibt. Ein
 * Soll von Hand (freiwillig mit Grund) ist keine Abweichung; neben seinem
 * Datumsfeld steht der Wochentag, und fällt ein neuer Termin auf (vor heute,
 * weit in der Zukunft, vor dem Eingang, kein Arbeitstag), sagt es ein Hinweis
 * (components/SollHinweise.tsx) – gespeichert wird trotzdem. Beim Einfügen:
 * Antworten einer Entscheidung („Ja“ weiter, „Nein“ zurück mit Nacharbeit),
 * Hinweis, wenn ein anstehender Schritt unterbrochen wird (`unterbrocheneSchritte`),
 * Hinweis hinter einem Versandschritt und E-Mail-Regeln wie `uebergabeRegeln`.
 * Alles in einem Schritt über `aenderungenAnwenden` bzw. `schrittImLaufEinfuegen`.
 */
function SchrittDialog({
  project,
  run,
  stepId,
  verlauf,
  nummer,
  onClose,
}: {
  project: Project;
  run: PlanRun;
  stepId?: ID;
  /** Verlauf des Laufs – Grundlage der Einfügeposition und der Nachfolger. */
  verlauf: Verlauf<RunStep>;
  nummer: Map<ID, number>;
  onClose: () => void;
}) {
  const { data, aenderungenAnwenden, schrittImLaufEinfuegen } = useStore();
  const toast = useToast();
  const step = stepId ? run.steps.find((s) => s.id === stepId) : undefined;
  const rollen = data.roles.filter((r) => r.projectId === project.id);
  const kontakte = data.contacts.filter((c) => c.projectId === project.id);

  const [form, setForm] = useState<SchrittForm>({
    name: step?.name ?? '',
    typ: step?.typ ?? 'aufgabe',
    roleName: step?.roleName ?? '',
    contactId: step?.contactId ?? null,
    contactManuell: step?.contactManuell ?? false,
    fristTage: step?.fristTage ?? 5,
    sollManuell: step?.sollManuell ?? false,
    sollDatum: step?.sollDatum ?? today(),
    sollGrund: step?.sollGrund ?? '',
    istDatum: step?.istDatum ?? '',
    eingangIst: step?.eingangIst ?? '',
    nachweisNummer: step?.nachweisNummer ?? '',
    freigabeDatum: step?.freigabeDatum ?? '',
    bemerkung: step?.bemerkung ?? '',
    nachweis: step?.nachweis ?? 'keine',
    versandAnliegen: step?.versandAnliegen ?? null,
  });
  const [frage, setFrage] = useState(false);

  // Einfügeposition: Vorgabe direkt hinter dem (ersten) anstehenden Schritt
  const mitEingangSoll = Boolean(data.documents.find((d) => d.id === run.documentId)?.eingangSoll);
  const orte = useMemo(
    () => (step ? [] : einfuegeOrte(run, verlauf, nummer, mitEingangSoll)),
    [step, run, verlauf, nummer, mitEingangSoll],
  );
  /** Die Stelle vor dem ersten Schritt fehlt nur wegen des Eingang Soll – dann sagt es der Hinweis am Feld. */
  const anfangGesperrt = !step && mitEingangSoll && einfuegenMoeglich(run.steps, null, 'danach');
  const [ortWert, setOrtWert] = useState<string>(() => {
    if (step) return '';
    const erster = aktuelleSchritte(run)[0];
    return (
      orte.find((o) => o.position === 'danach' && erster && o.nachId === erster.id)?.wert ??
      orte[orte.length - 1]?.wert ??
      ''
    );
  });
  const ort = orte.find((o) => o.wert === ortWert);
  /** Hinter einer Entscheidung mit mehreren Antworten: die Antwort, an der der neue Schritt hängt (Hinweis am Feld). */
  const nachEntscheidung = ort?.position === 'danach' && ort.nachId ? run.steps.find((s) => s.id === ort.nachId) : undefined;
  const antwortDesOrts = haengtAn(nachEntscheidung);
  // Die Kennung des neuen Schritts entsteht einmal, vor dem Store-Aufruf (StrictMode)
  const [neuId] = useState(() => newId('rs'));
  /** Antworten einer eingefügten Entscheidung – wie im Workflow-Editor „Ja“ weiter, „Nein“ zurück mit Nacharbeit. */
  const [antworten, setAntworten] = useState<AntwortEntwurf[]>(() => {
    const { vorgabe } = rueckZiele(run, verlauf, orte.find((o) => o.wert === ortWert));
    return standardAntworten(newId).map((a, n) => ({ id: a.id, text: a.text, nacharbeit: a.nacharbeit, ziel: n > 0 ? vorgabe : null }));
  });
  // Angepasst: jede Änderung gegenüber dem Schritt (Soll und Person von Hand nur, solange sie gelten – „– laut Funktion –“
  // ist keine Person, auch wenn vorher die der Funktion dastand). Eingefügt: was getippt ist – Art, Funktion, Person und
  // Stelle sind nur gewählt
  const { geaendert } = useAusgangsstand(
    stepId
      ? {
          ...form,
          contactId: form.contactManuell && form.contactId,
          sollDatum: form.sollManuell && form.sollDatum,
          sollGrund: form.sollManuell && form.sollGrund,
        }
      : { name: form.name, bemerkung: form.bemerkung, fristTage: form.fristTage, antworten: antworten.map((a) => a.text) },
  );
  const verwerfen = useVerwerfenFrage({
    // Gibt es den Schritt nicht mehr, zeigt sich der Dialog nicht – dann ist auch nichts zu fragen
    geaendert: geaendert && (!stepId || step !== undefined),
    text: stepId ? 'Die Änderungen an diesem Schritt gehen verloren.' : 'Die Angaben zum neuen Schritt gehen verloren.',
    onClose,
  });
  const { ziele: rueckwege, zurueckBis } = rueckZiele(run, verlauf, ort);
  /** Ziel einer Antwort in Worten: zurück bzw. weiter im Verlauf, sonst außerhalb des bisherigen Wegs. */
  const zielLabel = (z: RunStep) => {
    const n = nummer.get(z.id);
    if (n === undefined) return `Zu „${z.name}“ (nicht im bisherigen Verlauf)`;
    return `${n - 1 <= zurueckBis ? 'Zurück zu' : 'Weiter zu'} ${n}. ${z.name}`;
  };
  /**
   * Andere Stelle: Die Vorbelegung „zurück zum Schritt, hinter dem eingefügt
   * wird“ zieht mit; andere Ziele, die dort nicht mehr gehen, weichen der
   * Vorgabe (zurück) bzw. „weiter“.
   */
  const ortWechseln = (wert: string) => {
    const bisher = rueckZiele(run, verlauf, ort).vorgabe;
    setOrtWert(wert);
    const { ziele, vorgabe } = rueckZiele(run, verlauf, orte.find((o) => o.wert === wert));
    setAntworten((alt) =>
      alt.map((a) =>
        bisher !== null && a.ziel === bisher
          ? { ...a, ziel: vorgabe }
          : a.ziel === null || a.ziel === 'ende' || ziele.some((z) => z.id === a.ziel)
            ? a
            : { ...a, ziel: a.nacharbeit ? vorgabe : null },
      ),
    );
  };
  const antwortAendern = (id: ID, patch: Partial<AntwortEntwurf>) =>
    setAntworten((alt) => alt.map((a) => (a.id === id ? { ...a, ...patch } : a)));

  // Wer die Funktion im Projekt ausfüllt – Grundlage der automatischen Zuordnung
  const gewerk = data.documents.find((d) => d.id === run.documentId)?.gewerk ?? '';
  const automatischId = kontaktFuerRolleUndGewerk(kontakte, rollen, form.roleName, gewerk);
  // Auswahl mit Suche (FunktionsAuswahl): Funktionen des Gewerks und die übergreifenden, je Name einmal, nach
  // Art gegliedert, mit den Gewerken, in denen es sie gibt. Eine bereits gesetzte Funktion bleibt wählbar, auch
  // wenn sie nicht passt.
  const rollenNamen = [
    ...new Set([...funktionenFuerGewerk(rollen, gewerk), ...(form.roleName ? [form.roleName] : [])]),
  ];
  const funktionsWahl: FunktionsWahl[] = rollenNamen.map((name) => {
    const gleiche = rollen.filter((r) => r.name.trim().toLowerCase() === name.trim().toLowerCase());
    const passende = gleiche.filter((r) => !gewerk.trim() || r.gewerk === null || rolleDesGewerks(r, gewerk));
    const gewerke = [...new Set((passende.length > 0 ? passende : gleiche).map((r) => r.gewerk))].sort(
      (a, b) => gewerkRang(a, data.gewerke) - gewerkRang(b, data.gewerke),
    );
    return {
      wert: name,
      name,
      art: (rolleFuerSchritt(rollen, name, gewerk) ?? gleiche[0])?.art ?? artVon(name, null),
      gewerke,
      suche: [...new Set(gleiche.map((r) => r.kuerzel).filter(Boolean))].join(' '),
    };
  });
  const automatischKontakt = kontakte.find((c) => c.id === automatischId);
  const automatisch = automatischKontakt ? `${automatischKontakt.vorname} ${automatischKontakt.nachname}` : '';

  const set = <K extends keyof SchrittForm>(k: K, v: SchrittForm[K]) => setForm((f) => ({ ...f, [k]: v }));

  /** Prüfende Rollen verlangen regelmäßig einen Prüfbericht. */
  const rolleWechseln = (roleName: string) =>
    setForm((f) => ({
      ...f,
      roleName,
      nachweis: f.nachweis === 'keine' && istPrueferRolle(roleName) ? 'pruefbericht' : f.nachweis,
    }));

  const erledigt = step ? istErledigt(step) : false;
  // Der Eingang des offenen ersten Schritts folgt Start und Eingang Soll (recalcSollDaten) – erst mit dem Erledigen ist er fest
  const eingangAenderbar = Boolean(step?.eingangIst) && !(step && !erledigt && istErsterSchritt(step, verlauf));
  // Ein künftiger Eingang kann im Programm selbst entstehen (Start des Laufs nach dem Ist des ersten Schritts) – er darf
  // stehen bleiben; nur geändert wird der Eingang höchstens auf heute
  const eingangKuenftig = (step?.eingangIst ?? '') > today();
  const wieder = step ? wiedereingang(step, verlauf, run.steps) : null;
  const eingangJetzt = form.eingangIst || step?.eingangIst || '';
  // Am ersten Schritt im ersten Durchlauf zählt für die Nachfolger das Ist, sonst mindestens der Eingang (abschlussFuerNachfolger)
  const istErster = step !== undefined && verlauf.vorgaenger.has(step.id) && istErsterSchritt(step, verlauf);
  const istVorEingang = erledigt && jahrPlausibel(form.istDatum) && Boolean(eingangJetzt) && form.istDatum < eingangJetzt;
  // Was an einem neuen Soll von Hand auffällt (vor heute, weit in der Zukunft, vor dem Eingang, kein Arbeitstag) – nur
  // Hinweis, und erst, wenn der Termin ein anderer ist als der gespeicherte: Ein altes Soll von Hand darf längst
  // überschritten sein
  const heute = today();
  const sollAuffaellig = useMemo(
    () =>
      step && form.sollManuell && form.sollDatum !== step.sollDatum
        ? sollHinweise(
            form.sollDatum,
            [
              {
                eingang: eingangJetzt || null,
                rahmen: zeitrahmen(project),
                stand: erledigt ? 'erledigt' : aktuelleSchritte(run).some((s) => s.id === step.id) ? 'anstehend' : 'kuenftig',
              },
            ],
            heute,
          ).texte
        : [],
    [step, form.sollManuell, form.sollDatum, eingangJetzt, erledigt, run, project, heute],
  );
  // Nachfolger, deren Eingang dem bisherigen Ist entsprach (Rückfrage beim Ändern des Ist)
  const nachfolgerMitAltemIst =
    step && erledigt && step.istDatum
      ? run.steps.filter(
          (s) => (verlauf.vorgaenger.get(s.id) ?? []).includes(step.id) && s.eingangIst === step.istDatum,
        )
      : [];

  /** Neuer Eingang eines Nachfolgers: der späteste Abschluss seiner Vorgänger (`abschlussFuerNachfolger`), mit dem geänderten Schritt. */
  const neuerEingangFuer = (n: RunStep, ich: RunStep): string | null =>
    (verlauf.vorgaenger.get(n.id) ?? [])
      .map((id) => (id === ich.id ? ich : (run.steps.find((s) => s.id === id) ?? ich)))
      .map((v) => abschlussFuerNachfolger(v, istErsterSchritt(v, verlauf)))
      .filter((x): x is string => Boolean(x))
      .sort()
      .pop() ?? null;

  /**
   * Ob die Änderung den Schritt selbst betrifft: Bezeichnung, Frist, Funktion oder Art –
   * ein eingefügter Schritt stets. Ein Soll von Hand (samt Grund) ist keine
   * Abweichung, ebenso wenig Person, Nachweis, Bemerkung oder Ist. Danach richtet sich
   * das Kennzeichen `abweichung`. Die Bezeichnung zählt wie gespeichert (ohne Leerzeichen am Rand).
   */
  const weichtAb =
    !step ||
    form.name.trim() !== step.name ||
    form.fristTage !== step.fristTage ||
    form.roleName !== step.roleName ||
    form.typ !== step.typ;
  /** Heißt der Schritt nach dem Speichern „Abweichung“ (Unterzeile)? Nicht, wenn er wieder dem Workflow entspricht. */
  const abweichend =
    !step ||
    abweichendeSchritte(
      {
        steps: run.steps.map((s) =>
          s.id === step.id
            ? { ...s, name: form.name, fristTage: form.fristTage, roleName: form.roleName, typ: form.typ, abweichung: s.abweichung || weichtAb }
            : s,
        ),
      },
      data.templates.find((t) => t.id === run.templateId),
    ).has(step.id);

  const anwenden = (mitNachfolgern: boolean) => {
    if (!step) return;
    const patch: Partial<RunStep> = {
      name: form.name.trim(),
      typ: form.typ,
      roleName: form.roleName,
      contactId: form.contactId,
      contactManuell: form.contactManuell,
      fristTage: Number(form.fristTage) || 0,
      sollManuell: form.sollManuell,
      sollDatum: form.sollManuell ? form.sollDatum : step.sollDatum,
      sollGrund: form.sollManuell && form.sollGrund.trim() ? form.sollGrund.trim() : undefined,
      // „Auf Wunsch von“ gibt es nicht mehr; eine früher gespeicherte Seite bleibt nur, solange dieses Soll von Hand
      // sein Datum behält – ein neues Datum zählt auf der Seite der Funktion
      sollSeite: form.sollManuell && step.sollManuell && form.sollDatum === step.sollDatum ? step.sollSeite : undefined,
      bemerkung: form.bemerkung,
      nachweis: form.nachweis,
      versandAnliegen: form.versandAnliegen,
      abweichung: step.abweichung || weichtAb,
    };
    if (erledigt && form.istDatum !== (step.istDatum ?? '')) patch.istDatum = form.istDatum;
    if (erledigt && form.nachweisNummer.trim() !== (step.nachweisNummer ?? '')) {
      patch.nachweisNummer = form.nachweisNummer.trim() || null;
    }
    // Freigabedatum: leer oder gleich dem Ist heißt keine eigene Angabe (dann gilt das Ist)
    if (erledigt && step.nachweis === 'freigabe') {
      const freigabe = form.freigabeDatum && form.freigabeDatum !== (patch.istDatum ?? step.istDatum) ? form.freigabeDatum : undefined;
      if (freigabe !== step.freigabeDatum) patch.freigabeDatum = freigabe;
    }
    if (eingangAenderbar && form.eingangIst && form.eingangIst !== step.eingangIst) {
      patch.eingangIst = form.eingangIst;
      patch.eingangGeschaetzt = false;
    }
    const aenderungen: Aenderung[] = [{ art: 'step', stepId: step.id, patch }];
    if (mitNachfolgern) {
      const ich = { ...step, istDatum: patch.istDatum ?? step.istDatum, eingangIst: patch.eingangIst ?? step.eingangIst };
      for (const n of nachfolgerMitAltemIst) {
        const eingang = neuerEingangFuer(n, ich);
        if (eingang && eingang !== n.eingangIst) {
          aenderungen.push({ art: 'step', stepId: n.id, patch: { eingangIst: eingang, eingangGeschaetzt: false } });
        }
      }
    }
    aenderungenAnwenden(run.id, aenderungen);
    toast(
      aenderungen.length > 1
        ? `Schritt angepasst – Eingang von ${aenderungen.length - 1} Nachfolger${aenderungen.length > 2 ? 'n' : ''} nachgezogen.`
        : 'Schritt angepasst.',
    );
    onClose();
  };

  /** Der einzufügende Schritt, wie ihn das Formular beschreibt (ohne E-Mail-Regeln). */
  const entwurf: RunStep = {
    ...neueLaufFelder(),
    id: neuId,
    name: form.name.trim(),
    typ: form.typ,
    roleName: form.roleName,
    contactId: form.contactId,
    contactManuell: form.contactManuell,
    fristTage: Number(form.fristTage) || 0,
    bemerkung: form.bemerkung,
    abweichung: true,
    antworten: form.typ === 'entscheidung' ? antworten.map((a) => ({ ...a, text: a.text.trim(), mails: [] })) : [],
    naechster: null,
    nachweis: form.nachweis,
    mails: [],
    versandAnliegen: form.versandAnliegen,
    parallel: null,
  };
  /** Die Schritte mit dem eingefügten – Grundlage für Wege, E-Mail-Regeln und den Hinweis zum Versand. */
  const probe = !step && ort ? mitEingefuegtem(run.steps, ort.nachId, entwurf, ort.position) : run.steps;
  const imProbe = probe.find((s) => s.id === neuId);
  /** Was schon ansteht und nun auf den neuen Schritt wartet (Hinweis am Feld „Einfügen“). */
  const unterbrochen = imProbe ? unterbrocheneSchritte(run.steps, probe, neuId).filter((s) => s.eingangIst && s.eingangIst <= today()) : [];
  /**
   * E-Mail-Regel wie bei den mitgelieferten Workflows (uebergabeRegeln): an die
   * danach Zuständigen, wenn die Arbeit an eine andere Funktion als das
   * Planlaufmanagement übergeht – bei Entscheidungen je Antwort.
   */
  const neuMitRegeln: RunStep | null = (() => {
    const geregelt = imProbe ? uebergabeRegeln(probe).find((s) => s.id === neuId) : undefined;
    if (!geregelt) return null;
    return {
      ...entwurf,
      mails: geregelt.mails,
      antworten: entwurf.antworten.map((a) => ({ ...a, mails: geregelt.antworten.find((x) => x.id === a.id)?.mails ?? [] })),
    };
  })();
  const mitRegel = Boolean(neuMitRegeln && (neuMitRegeln.mails.length > 0 || neuMitRegeln.antworten.some((a) => a.mails.length > 0)));
  /** Steht der neue Schritt hinter einem Versandschritt, gilt dessen Versandmail künftig ihm. */
  const versandVor = imProbe ? versandSchrittVor({ steps: probe }, neuId) : undefined;
  const bisherNachVersand = versandVor
    ? [
        ...new Set(
          run.steps
            .filter((s) => (verlauf.vorgaenger.get(s.id) ?? []).includes(versandVor.id))
            .map((s) => s.roleName)
            .filter(Boolean),
        ),
      ]
    : [];
  /** Wohin „weiter“ führt – dorthin, wohin der Übergang an der Stelle bisher führte (Auswahl der Antworten). */
  const weiterText = (() => {
    const p = !step && ort ? mitEingefuegtem(run.steps, ort.nachId, { ...entwurf, typ: 'aufgabe', antworten: [] }, ort.position) : [];
    const n = p.find((s) => s.id === neuId);
    const text = n ? antwortWeg(p, neuId, { id: '', text: '', ziel: n.naechster, nacharbeit: false, mails: [] }) : 'weiter mit dem nächsten Schritt';
    return text.charAt(0).toUpperCase() + text.slice(1);
  })();
  const imZweig = Boolean(imProbe?.parallel);

  const einfuegen = () => {
    if (!ort) {
      toast('Bitte eine Stelle zum Einfügen wählen.');
      return;
    }
    if (form.typ === 'entscheidung') {
      if (antworten.length < 2) {
        toast('Eine Entscheidung braucht mindestens zwei Antworten.');
        return;
      }
      if (antworten.some((a) => !a.text.trim())) {
        toast('Bitte jeder Antwort einen Text geben.');
        return;
      }
      if (new Set(antworten.map((a) => a.text.trim().toLowerCase())).size < antworten.length) {
        toast('Zwei Antworten haben denselben Text.');
        return;
      }
    }
    const neu = neuMitRegeln ?? entwurf;
    const ergebnis = schrittImLaufEinfuegen(run.id, ort.nachId, neu, ort.position);
    toast(
      ergebnis?.art === 'aenderung' && ergebnis.aenderungen.length > 0
        ? mitRegel
          ? 'Schritt eingefügt – als Abweichung markiert, mit E-Mail an die danach Zuständigen.'
          : 'Schritt eingefügt – als Abweichung markiert.'
        : ergebnis?.art === 'aenderung'
          ? ergebnis.meldung
          : 'Der Schritt ließ sich nicht einfügen.',
    );
    onClose();
  };

  const speichern = () => {
    if (!form.name.trim()) {
      toast('Bitte einen Namen angeben.');
      return;
    }
    if (form.sollManuell && !form.sollDatum) {
      toast('Bitte den Soll-Termin angeben.');
      return;
    }
    // Ein Jahr mit führenden Nullen meldet der Browser, solange es getippt wird – so wird es nicht gespeichert
    if (form.sollManuell && form.sollDatum !== step?.sollDatum && !jahrPlausibel(form.sollDatum)) {
      toast('Bitte das Jahr des Soll-Termins vollständig angeben.');
      return;
    }
    if (!step) {
      einfuegen();
      return;
    }
    if (erledigt && !form.istDatum) {
      toast('Bitte ein Ist-Datum angeben – zum Zurücknehmen „Wieder öffnen“ verwenden.');
      return;
    }
    // Unfertiges Jahr wie beim Erledigen – geprüft nur, was geändert wurde: Ein Altbestand sperrt nichts
    if (erledigt && form.istDatum !== step.istDatum && !jahrPlausibel(form.istDatum)) {
      toast('Bitte das Ist-Datum angeben.');
      return;
    }
    // Ist höchstens heute, wie beim Erledigen – `max` am Feld hält nur den Kalender zurück, nicht das Tippen
    if (erledigt && form.istDatum > today()) {
      toast('Das Ist-Datum darf nicht in der Zukunft liegen.');
      return;
    }
    if (
      erledigt &&
      step.nachweis === 'freigabe' &&
      form.freigabeDatum &&
      form.freigabeDatum !== step.freigabeDatum &&
      !jahrPlausibel(form.freigabeDatum)
    ) {
      toast('Bitte das Freigabedatum vollständig angeben.');
      return;
    }
    if (erledigt && step.nachweis === 'freigabe' && form.freigabeDatum > today()) {
      toast('Das Freigabedatum darf nicht in der Zukunft liegen.');
      return;
    }
    // Der Eingang ist der tatsächliche Tag – geprüft nur, wenn er geändert wurde (siehe `eingangKuenftig`)
    if (eingangAenderbar && form.eingangIst !== step.eingangIst && form.eingangIst > today()) {
      toast('Der Eingang darf nicht in der Zukunft liegen.');
      return;
    }
    if (erledigt && form.istDatum !== step.istDatum && nachfolgerMitAltemIst.length > 0) {
      setFrage(true);
      return;
    }
    anwenden(false);
  };

  if (stepId && !step) return null;

  if (frage && step) {
    const n = nachfolgerMitAltemIst.length;
    return (
      <Modal
        titel="Eingang der Nachfolger ebenfalls anpassen?"
        sub={step.name}
        onClose={() => setFrage(false)}
        footer={
          <>
            <button type="button" className="btn" onClick={() => setFrage(false)}>
              Zurück
            </button>
            <button type="button" className="btn btn-outline" onClick={() => anwenden(false)}>
              Nein, nur diesen Schritt
            </button>
            <button type="button" className="btn btn-primary" onClick={() => anwenden(true)}>
              Ja, Eingang anpassen
            </button>
          </>
        }
      >
        <p style={{ margin: 0 }}>
          Das Ist ändert sich von {formatDate(step.istDatum)} auf {formatDate(form.istDatum)}.{' '}
          {n === 1 ? 'Der nachfolgende Schritt' : 'Die nachfolgenden Schritte'}{' '}
          {nachfolgerMitAltemIst.map((s) => `„${s.name}“`).join(', ')} {n === 1 ? 'ging' : 'gingen'} am{' '}
          {formatDate(step.istDatum)} ein. Soll {n === 1 ? 'sein Eingang' : 'ihr Eingang'} ebenfalls angepasst werden?
          Davon hängen Fristen und Soll-Termine ab.
        </p>
        {verwerfen.frage}
      </Modal>
    );
  }

  return (
    <Modal
      titel={step ? 'Schritt anpassen' : 'Schritt einfügen'}
      sub={`Änderungen gelten nur für diesen Planlauf${abweichend ? ' (individuelle Abweichung)' : ''}`}
      onClose={verwerfen.schliessen}
      // Ein Klick daneben verwirft die Eingaben nicht
      klickDanebenSchliesst={false}
      footer={
        <>
          <button type="button" className="btn" onClick={verwerfen.schliessen}>
            Abbrechen
          </button>
          <button type="button" className="btn btn-primary" onClick={speichern}>
            Speichern
          </button>
        </>
      }
    >
      <div className="form-grid">
        <Field label="Bezeichnung" full>
          <TextInput value={form.name} onChange={(v) => set('name', v)} />
        </Field>
        <Field label="Art">
          <Select
            value={form.typ}
            onChange={(v) => set('typ', v as StepType)}
            options={Object.entries(STEP_TYPE_LABEL).map(([value, label]) => ({ value, label }))}
          />
        </Field>
        <Field label="Verantwortlicher" hint="Prüfer werden hier ergänzt (z.B. Erdungsprüfer)">
          <FunktionsAuswahl
            aria-label="Verantwortlicher"
            eintraege={funktionsWahl}
            wert={form.roleName}
            onWahl={rolleWechseln}
            ohne="– keine Funktion –"
          />
        </Field>
        <Field label="Nachweis bei Abschluss" hint="wird beim Erledigen abgefragt">
          <Select
            value={form.nachweis}
            onChange={(v) => set('nachweis', v as Nachweis)}
            options={Object.entries(NACHWEIS_LABEL).map(([value, label]) => ({ value, label }))}
          />
        </Field>
        <Field label="Anliegen in der Versandmail" hint="steht als {{anliegen}} in der Versandmail an die danach zuständige Person">
          <Select
            value={form.versandAnliegen ?? ''}
            onChange={(v) => set('versandAnliegen', (v || null) as VersandAnliegen | null)}
            options={ANLIEGEN_OPTIONEN}
          />
        </Field>
        {!step ? (
          <Field
            label="Einfügen"
            full
            hint={`Der Schritt wird in den laufenden Verlauf eingehängt – nicht vor Schritten, die schon erledigt sind; im parallelen Block in den Zweig des gewählten Schritts.${
              anfangGesperrt ? ' Vor dem ersten Schritt geht es nicht, solange der Eintrag ein Eingang Soll hat – es gilt für den ersten Schritt.' : ''
            }`}
          >
            {orte.length > 0 ? (
              <Select
                value={ortWert}
                onChange={ortWechseln}
                options={orte.map((o) => ({ value: o.wert, label: o.label }))}
              />
            ) : (
              <span className="small muted">Im Verlauf gibt es keine Stelle, an der sich noch ein Schritt einfügen lässt.</span>
            )}
          </Field>
        ) : null}
        {!step && nachEntscheidung && antwortDesOrts ? (
          <div className="full">
            {/* Steht die Entscheidung noch aus, ist es eine Warnung; ist sie abgeschlossen, läuft der Schritt jetzt – ein Hinweis */}
            <Callout ton={istErledigt(nachEntscheidung) ? '' : 'warn'} icon={istErledigt(nachEntscheidung) ? 'i' : '!'}>
              Der Schritt folgt nur auf die Antwort „{antwortDesOrts.antwort.text}“ von „{nachEntscheidung.name}“ – bei{' '}
              {inWorten(antwortDesOrts.uebrige.map((a) => a.text), 'oder')} wird er nicht durchlaufen.
              {istErledigt(nachEntscheidung)
                ? ` „${nachEntscheidung.name}“ ist schon abgeschlossen; das zählt erst, wenn die Entscheidung noch einmal ansteht.`
                : ''}
            </Callout>
          </div>
        ) : null}
        {unterbrochen.length > 0 ? (
          <div className="full">
            <Callout ton="warn" icon="!">
              {unterbrochen
                .map(
                  (s) =>
                    `„${s.name}“ steht seit ${formatDate(s.eingangIst)} an und wird unterbrochen – ${
                      s.sollManuell && s.sollDatum
                        ? `das von Hand gesetzte Soll ${formatDate(s.sollDatum)} bleibt.`
                        : 'danach beginnt die Frist neu.'
                    }`,
                )
                .join(' ')}
            </Callout>
          </div>
        ) : null}
        {!step && form.typ === 'entscheidung' ? (
          <Field
            label="Antworten"
            full
            hint="Die erste Antwort bildet den Standardverlauf. „Nacharbeit“: Der Weg danach zählt im Terminnachweis als Nacharbeit."
          >
            <div className="pl-antworten">
              {antworten.map((a, n) => (
                <div key={a.id} className="pl-antwort">
                  <TextInput
                    value={a.text}
                    onChange={(v) => antwortAendern(a.id, { text: v })}
                    placeholder={STANDARD_ANTWORTEN[n] ?? `Antwort ${n + 1}`}
                    aria-label={`Antwort ${n + 1}`}
                  />
                  <Select
                    value={a.ziel ?? ''}
                    onChange={(v) => antwortAendern(a.id, { ziel: v === '' ? null : v })}
                    aria-label={`Weiter nach Antwort ${n + 1}`}
                    options={[
                      { value: '', label: weiterText },
                      ...rueckwege.map((z) => ({ value: z.id, label: zielLabel(z) })),
                      { value: 'ende', label: imZweig ? 'Zweig beenden' : 'Planlauf beenden' },
                    ]}
                  />
                  <label className="checkbox">
                    <input
                      type="checkbox"
                      checked={a.nacharbeit}
                      onChange={(e) => antwortAendern(a.id, { nacharbeit: e.target.checked })}
                    />
                    Nacharbeit
                  </label>
                  <button
                    type="button"
                    className="btn-icon"
                    aria-label={`Antwort ${n + 1} entfernen`}
                    title="Antwort entfernen"
                    disabled={antworten.length <= 2}
                    onClick={() => setAntworten((alt) => alt.filter((x) => x.id !== a.id))}
                  >
                    <Icon name="schliessen" size={15} />
                  </button>
                </div>
              ))}
              <button
                type="button"
                className="btn btn-sm btn-outline"
                onClick={() =>
                  // Jede weitere Antwort führt zunächst in Nacharbeit, wie im Workflow-Editor
                  setAntworten((alt) => [...alt, { id: newId('ant'), text: '', ziel: null, nacharbeit: true }])
                }
              >
                <Icon name="plus" size={13} /> Antwort
              </button>
            </div>
          </Field>
        ) : null}
        {!step && versandVor ? (
          <div className="full">
            <Callout ton="warn" icon="!">
              „{versandVor.name}“ ist ein Versandschritt: Seine Versandmail geht dann an die Zuständigen des neuen
              Schritts{form.roleName ? ` (${form.roleName})` : ''}
              {bisherNachVersand.length > 0 ? ` statt an die bisher danach Zuständigen (${bisherNachVersand.join(', ')})` : ''}.
              {istErledigt(versandVor) ? '' : ` Soll erst danach versandt werden, den Schritt vor „${versandVor.name}“ einfügen.`}
            </Callout>
          </div>
        ) : null}
        {!step && imProbe ? (
          <p className="small muted full pl-einfuegen-mail">
            <Icon name="mail" size={13} />{' '}
            {mitRegel
              ? form.typ === 'entscheidung'
                ? `Nach ${(neuMitRegeln?.antworten ?? [])
                    .filter((x) => x.mails.length > 0)
                    .map((x) => `„${x.text || '…'}“`)
                    .join(' und ')} wird eine E-Mail an die danach Zuständigen vorgeschlagen.`
                : 'Nach dem Erledigen wird eine E-Mail an die danach Zuständigen vorgeschlagen.'
              : 'Eine E-Mail wird nicht vorgeschlagen – danach übernimmt keine andere Funktion als das Planlaufmanagement.'}
          </p>
        ) : null}
        <Field
          label="Zuständige Person"
          hint={
            form.contactManuell
              ? 'Von Hand gewählt – eine andere Besetzung der Funktion wirkt hier nicht.'
              : automatisch
                ? `Laut Reiter „Funktion“: ${automatisch}`
                : 'Diese Funktion ist im Projekt nicht besetzt – die Person wird übernommen, sobald sie eingetragen ist.'
          }
        >
          <Select
            value={form.contactManuell ? (form.contactId ?? '') : ''}
            onChange={(v) => setForm((f) => ({ ...f, contactId: v || null, contactManuell: Boolean(v) }))}
            placeholder="– laut Funktion –"
            options={kontakte.map((c) => ({ value: c.id, label: `${c.vorname} ${c.nachname} (${c.firma})` }))}
          />
        </Field>
        {/* Fristen zählen in Arbeitstagen (zaehlweise.ts) */}
        <Field label={`Frist (${tageEinheit()})`} hint="ab dem tatsächlichen Eingang">
          <FristEingabe wert={form.fristTage} onWert={(tage) => set('fristTage', tage)} />
        </Field>
        {step && eingangAenderbar ? (
          <Field
            label={
              wieder === 'ruecksprung'
                ? 'Wiedereingang (aus Rücksprung)'
                : wieder === 'wieder_geoeffnet'
                  ? 'Wiedereingang (wieder geöffnet)'
                  : 'Eingang'
            }
            hint={
              wieder
                ? `Wiedereingang am ${formatDate(step.eingangIst)} (${wieder === 'ruecksprung' ? 'aus Rücksprung' : 'wieder geöffnet'}) – ab hier zählt die Frist des neuen Durchlaufs.${eingangKuenftig ? '' : ' Höchstens heute.'}`
                : step.eingangGeschaetzt
                  ? `Bei der Umstellung geschätzt – bitte prüfen. Ab hier zählt die Frist.${eingangKuenftig ? '' : ' Höchstens heute.'}`
                  : istErster
                    ? `Geplanter Beginn – ab hier zählt die Frist dieses Schritts.${eingangKuenftig ? '' : ' Höchstens heute.'}`
                    : eingangKuenftig
                      ? 'Tatsächlicher Eingang – ab hier zählt die Frist.'
                      : 'Tatsächlicher Eingang – höchstens heute; ab hier zählt die Frist.'
            }
          >
            <TextInput
              value={form.eingangIst}
              onChange={(v) => set('eingangIst', v)}
              type="date"
              max={eingangKuenftig ? undefined : today()}
            />
          </Field>
        ) : null}
        {step && erledigt ? (
          <Field label="Ist-Termin" hint="Tag der Erledigung – höchstens heute">
            <TextInput value={form.istDatum} onChange={(v) => set('istDatum', v)} type="date" max={today()} />
          </Field>
        ) : null}
        {step && erledigt && step.nachweis !== 'keine' ? (
          <Field label={NACHWEIS_LABEL[step.nachweis]}>
            <TextInput value={form.nachweisNummer} onChange={(v) => set('nachweisNummer', v)} />
          </Field>
        ) : null}
        {step && erledigt && step.nachweis === 'freigabe' ? (
          <Field label="Freigabedatum" hint="Datum auf der Freigabe – leer: das Ist; ändert nichts am Ablauf">
            <TextInput value={form.freigabeDatum} onChange={(v) => set('freigabeDatum', v)} type="date" max={today()} />
          </Field>
        ) : null}
        {istVorEingang ? (
          <div className="full">
            <Callout ton="warn" icon="!">
              {istErster
                ? `Das Ist (${formatDate(form.istDatum)}) liegt vor dem geplanten Beginn (${formatDate(eingangJetzt)}). Für die Nachfolger zählt das Ist; ein Eingang, der schon feststeht, ändert sich nicht von selbst.`
                : `Das Ist (${formatDate(form.istDatum)}) liegt vor dem Eingang (${formatDate(eingangJetzt)}). Für die Nachfolger zählt dann der Eingang als Abschluss.`}
            </Callout>
          </div>
        ) : null}
        {step ? (
          <Field
            label="Soll-Termin festsetzen"
            full
            hint="Überschreibt die Fristenrechnung ab diesem Schritt – keine Abweichung vom Workflow."
          >
            <label className="checkbox">
              <input
                type="checkbox"
                checked={form.sollManuell}
                onChange={(e) => set('sollManuell', e.target.checked)}
              />
              Soll-Termin manuell vorgeben
            </label>
            {form.sollManuell ? (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1" style={{ marginTop: 8 }}>
                <TextInput
                  className="input w-auto"
                  value={form.sollDatum ?? ''}
                  onChange={(v) => set('sollDatum', v)}
                  type="date"
                  aria-label="Soll-Termin"
                />
                <SollWochentag datum={form.sollDatum ?? ''} />
              </div>
            ) : null}
          </Field>
        ) : null}
        {sollAuffaellig.length > 0 ? (
          <div className="full">
            <SollHinweise texte={sollAuffaellig} />
          </div>
        ) : null}
        {step && form.sollManuell ? (
          <Field label="Grund (freiwillig)" hint="steht im Änderungsprotokoll und im Terminnachweis">
            <TextInput
              value={form.sollGrund}
              onChange={(v) => set('sollGrund', v)}
              placeholder="z. B. Fristverlängerung vereinbart"
              aria-label="Grund des Solls von Hand"
            />
          </Field>
        ) : null}
        <Field label="Bemerkung" full>
          <TextArea value={form.bemerkung} onChange={(v) => set('bemerkung', v)} rows={2} />
        </Field>
      </div>
      {verwerfen.frage}
    </Modal>
  );
}
