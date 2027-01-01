/**
 * Gemeinsame Schrittaktionen für Planlauf und Übersichtslisten.
 *
 * `useSchrittStatus` kapselt den Statuswechsel samt Antwort einer Entscheidung,
 * Ist-Datum und Erfassung der Freigabe- bzw. Prüfbericht-Nummer und bietet nach
 * einem Abschluss den Dialog „E-Mail senden“ an – wenn die E-Mail-Regeln des
 * Workflows dafür E-Mails vorsehen (domain/mailRegeln.ts) und die Nachfrage
 * nicht abgeschaltet ist. Die Kurzmeldung nennt vor dem Schritt den Plan
 * („LI-KIB-EUE-102 · „Eingang PLM“: Erledigt“) – in einer Liste verschwindet die
 * Zeile oft gleich nach dem Haken, und viele Schritte heißen gleich; im Planlauf,
 * wo der Plan im Kopf steht, entfällt er. Geschrieben wird ausschließlich über den Store
 * (schritteAbschliessen, wiederOeffnen, aenderungenAnwenden). Die
 * zurückgegebenen Dialoge (`nachweisDialog`) müssen in der jeweiligen Seite
 * gerendert werden.
 *
 * `ErledigtButton` ist der kleine Haken, mit dem sich ein anstehender Schritt
 * direkt aus einer Liste heraus erledigen lässt (Übersicht, Fristen,
 * Planlaufliste). Er fragt in einem Menü nacheinander: bei mehreren
 * anstehenden Schritten (parallele Zweige) welcher, bei einer Entscheidung mit
 * welcher Antwort, und an welchem Tag („Heute“, „Gestern“ bzw. der letzte
 * Arbeitstag, „Anderes Datum …“). Erledigt wird nie stillschweigend mit der
 * ersten Antwort. Verschwindet die Zeile danach aus ihrer Liste, hält
 * `fokusInListeHalten` (src/shared/fokus.ts) den Tastaturfokus in der Liste.
 */
import { useRef, useState } from 'react';
import { addDays, formatDate, today, wochentag, type ISODate } from '../../../shared/dates';
import { relativText, zeitrahmen } from '../domain/zaehlweise';
import { aenderungenAufLauf, braucheNachweis, nachweisVorbelegung, schrittStatusSetzen, type Abschluss } from '../domain/abschluss';
import { istErledigt, massgeblicheAntwort, nachfolger, verfolgen } from '../domain/ablauf';
import { kontextFuer } from '../domain/bestand';
import { istErsterSchritt, kontaktName } from '../domain/engine';
import { mailVorschlaege, type MailEreignis } from '../domain/mailRegeln';
import {
  NACHWEIS_LABEL,
  type Antwort,
  type ID,
  type PlanDocument,
  type PlanRun,
  type RunStep,
  type StepStatus,
} from '../domain/types';
import { useStore } from '../store/store';
import { useToast } from '../../../shared/toast';
import { Field, Modal, Select, TextInput, beiEnter } from '../../../shared/ui';
import { NeuZustaendig } from './NeuZustaendig';
import { jahrPlausibel } from './SollHinweise';
import { Icon } from '../../../shared/icons';
import { AufklappMenue, type MenueEintrag } from '../../../shared/menue';
import { fokusInListeHalten } from '../../../shared/fokus';
import './planlauf.css';
import './auswahl.css';

/** Wie ein anstehender Schritt abgeschlossen werden soll. */
export interface ErledigenWahl {
  /** Antwort einer Entscheidung; ohne Angabe die vorgemerkte bzw. die erste. */
  antwortId?: ID;
  /** Ist-Datum; ohne Angabe heute. */
  istDatum?: ISODate;
  /** Freigabedatum von Hand (nur mit Freigabe-Nr.; null = wie das Ist) – ohne Wirkung auf den Ablauf. */
  freigabeDatum?: ISODate | null;
}

/** Ein offener Dialog „Schritt erledigen“ bzw. „… erfassen“. */
interface DialogStand {
  runId: ID;
  stepId: ID;
  status: StepStatus;
  wahl: ErledigenWahl;
}

/**
 * Hinweis, wenn das Ist eines anstehenden Schritts vor seinem Eingang liegt,
 * passend zu „Das Ist liegt …“. Am ersten Schritt im ersten Durchlauf ist der
 * Eingang nur der geplante Beginn, und die Fristen danach zählen ab dem Ist
 * (`abschlussFuerNachfolger`) – das sagt der Hinweis dazu: Bei einer rückwirkend
 * eingetragenen Lieferung kann der nächste Schritt dadurch sofort überfällig sein.
 */
export function vorEingangText(run: Pick<PlanRun, 'steps'>, step: RunStep): string {
  return istErsterSchritt(step, verfolgen(run.steps))
    ? `vor dem geplanten Beginn (${formatDate(step.eingangIst)}) – die Fristen danach zählen ab dem Ist`
    : `vor dem Eingang (${formatDate(step.eingangIst)})`;
}

/**
 * Wohin eine Antwort führt, in Worten: „weiter mit „X““, „zurück zu „X““,
 * „beendet den Zweig“ bzw. „beendet den Planlauf“ – aufgelöst über
 * `nachfolger` (domain/ablauf.ts); bei Nacharbeit mit dem Zusatz „Nacharbeit“.
 */
export function antwortWeg(steps: RunStep[], stepId: ID, antwort: Antwort): string {
  const i = steps.findIndex((s) => s.id === stepId);
  let weg = 'weiter mit dem nächsten Schritt';
  if (i >= 0) {
    const f = nachfolger(steps, i, antwort.ziel);
    if (f.art === 'schritt' || f.art === 'ausstieg') weg = `${f.index <= i ? 'zurück zu' : 'weiter mit'} „${steps[f.index].name}“`;
    else if (f.art === 'zweigende') weg = 'beendet den Zweig';
    else weg = 'beendet den Planlauf';
  }
  return antwort.nacharbeit ? `${weg} · Nacharbeit` : weg;
}

/** Der Plan eines Laufs in einem Satz bzw. einer Zeile: Nummer des Eintrags, ohne Nummer sein Titel. */
export function planVon(eintraege: PlanDocument[], run: PlanRun): string {
  const doc = eintraege.find((d) => d.id === run.documentId);
  return doc?.nummer || doc?.titel || run.name;
}

export function useSchrittStatus({
  nachAbschluss,
  planNennen = true,
}: {
  /**
   * Nach einem gelungenen Abschluss (erledigt bzw. übersprungen) – auch erst nach
   * dem Dialog „… erfassen“; nicht, wenn dieser abgebrochen wird. Die Planlaufseite
   * setzt damit ihr Ist-Feld zurück.
   */
  nachAbschluss?: (runId: ID, stepId: ID) => void;
  /** Nennt die Kurzmeldung den Plan? Aus nur dort, wo er ohnehin im Kopf der Seite steht (Planlauf). */
  planNennen?: boolean;
} = {}) {
  const { data, aenderungenAnwenden, schritteAbschliessen, wiederOeffnen } = useStore();
  const toast = useToast();
  const [dialog, setDialog] = useState<DialogStand | null>(null);
  const [neu, setNeu] = useState<MailEreignis[] | null>(null);

  /**
   * Setzt den Status eines Schritts (gelesen frisch aus dem Bestand); Ergebnis
   * wie schrittStatusSetzen. Beim Abschluss gelten Antwort und Ist aus `wahl`;
   * verlangt der Schritt eine Nachweis-Nr. und ist keine angegeben, öffnet der
   * Dialog mit derselben Wahl.
   */
  const ausfuehren = (
    runId: ID,
    stepId: ID,
    status: StepStatus,
    nachweisNummer?: string,
    wahl: ErledigenWahl = {},
  ): Abschluss | null => {
    const run = data.runs.find((r) => r.id === runId);
    const step = run?.steps.find((s) => s.id === stepId);
    if (!run || !step) return null;
    const melden = (text: string) => toast(planNennen ? `${planVon(data.documents, run)} · ${text}` : text);
    const abschluss = status === 'erledigt' || status === 'uebersprungen';
    const antwortId =
      step.typ === 'entscheidung' && step.antworten.some((a) => a.id === wahl.antwortId)
        ? wahl.antwortId
        : (step.gewaehlteAntwortId ?? undefined);
    let ergebnis: Abschluss | null;
    if (abschluss) {
      ergebnis =
        schritteAbschliessen([
          { runId, stepId, status, nachweisNummer, antwortId, istDatum: wahl.istDatum, freigabeDatum: wahl.freigabeDatum },
        ])[0]?.ergebnis ?? null;
      if (!ergebnis) melden(`„${step.name}“ steht nicht an.`);
    } else if (istErledigt(step)) {
      ergebnis = wiederOeffnen(runId, stepId);
    } else {
      ergebnis = schrittStatusSetzen(run, step, status, nachweisNummer, { kontext: kontextFuer(data, run) });
      if (ergebnis.art === 'aenderung') aenderungenAnwenden(runId, ergebnis.aenderungen);
    }
    if (!ergebnis) return null;
    if (ergebnis.art === 'nachweis') {
      setDialog({ runId, stepId, status, wahl: { ...wahl, antwortId } });
      return ergebnis;
    }
    melden(ergebnis.meldung);
    if (abschluss) nachAbschluss?.(runId, stepId);

    // Nach einem Abschluss: die E-Mails anbieten, die der Workflow dafür vorsieht
    if (abschluss && (data.bearbeiter?.mailNachfrage ?? true)) {
      const gewaehlt = step.typ === 'entscheidung' ? { ...step, gewaehlteAntwortId: antwortId ?? null } : step;
      const ereignis: MailEreignis = {
        runId,
        stepId,
        status: status === 'uebersprungen' ? 'uebersprungen' : 'erledigt',
        // Die Antwort von vor dem Abschluss – führt sie zurück, ist der Schritt danach schon zurückgesetzt
        antwortId: step.typ === 'entscheidung' ? (massgeblicheAntwort(gewaehlt)?.id ?? null) : null,
        neu: ergebnis.naechste.map((s) => s.id),
      };
      // Stand nach dem Abschluss (die Termine rechnet der Store): Ist überhaupt eine E-Mail vorgesehen?
      const aenderungen = ergebnis.aenderungen;
      const danach = { ...data, runs: data.runs.map((r) => (r.id === runId ? aenderungenAufLauf(r, aenderungen) : r)) };
      if (mailVorschlaege(danach, [ereignis]).length > 0) setNeu([ereignis]);
    }
    return ergebnis;
  };

  /** Lauf und Schritt als Objekte (gelesen wird trotzdem frisch über die IDs). */
  const setzeStatus = (run: PlanRun, step: RunStep, status: StepStatus, wahl?: ErledigenWahl) =>
    ausfuehren(run.id, step.id, status, undefined, wahl);

  /** Erledigt (bzw. überspringt) einen anstehenden Schritt mit Antwort und Ist aus `wahl`. */
  const erledigen = (runId: ID, stepId: ID, status: 'erledigt' | 'uebersprungen' = 'erledigt', wahl?: ErledigenWahl) =>
    ausfuehren(runId, stepId, status, undefined, wahl);

  /** Öffnet den Dialog „Schritt erledigen“ (Antwort, Ist, ggf. Nachweis-Nr.) – „Anderes Datum …“. */
  const mitDialog = (runId: ID, stepId: ID, status: 'erledigt' | 'uebersprungen' = 'erledigt', wahl: ErledigenWahl = {}) =>
    setDialog({ runId, stepId, status, wahl });

  const dialogLauf = dialog ? data.runs.find((r) => r.id === dialog.runId) : undefined;
  const dialogStep = dialog ? dialogLauf?.steps.find((s) => s.id === dialog.stepId) : undefined;

  const nachweisDialog = (
    <>
      {dialog && dialogLauf && dialogStep ? (
        <ErledigenDialog
          run={dialogLauf}
          step={dialogStep}
          status={dialog.status}
          wahl={dialog.wahl}
          onClose={() => setDialog(null)}
          onErledigen={(nummer, wahl) => ausfuehren(dialog.runId, dialog.stepId, dialog.status, nummer, wahl)}
        />
      ) : null}

      {neu ? <NeuZustaendig ereignisse={neu} onClose={() => setNeu(null)} /> : null}
    </>
  );

  return { setzeStatus, erledigen, mitDialog, nachweisDialog };
}

/** Die Aktionen aus `useSchrittStatus` – der Haken nutzt die der Seite (Dialoge dort). */
export type SchrittStatusAktionen = ReturnType<typeof useSchrittStatus>;

/** Stufe des Menüs am Haken. */
type Stufe = { art: 'schritt' } | { art: 'antwort'; stepId: ID } | { art: 'datum'; stepId: ID; antwortId?: ID };

/** Datum mit kurzem Wochentag: „Do, 03.12.2026“. */
const mitWochentag = (iso: ISODate) => `${wochentag(iso)}, ${formatDate(iso)}`;

/**
 * Haken zum direkten Erledigen eines anstehenden Schritts aus einer Liste.
 *
 * `stepIds` sind die anstehenden Schritte des Laufs, die der Haken anbietet –
 * bei mehreren fragt das Menü zuerst, welcher erledigt ist. Danach fragt es bei
 * einer Entscheidung die Antwort (die vorgemerkte ist hervorgehoben) und
 * zuletzt den Tag: „Heute“, „Gestern“ bzw. – liegt gestern kein Arbeitstag –
 * „Letzter Arbeitstag“ (nur, wenn er nicht vor dem Eingang liegt) oder
 * „Anderes Datum …“ (Dialog „Schritt erledigen“). Erledigt wird über
 * `aktionen` (useSchrittStatus der Seite, die auch die Dialoge zeigt). Ein Knopf
 * für einen wie für mehrere Schritte: Er bleibt dasselbe Element, und der
 * Fokus kehrt zu ihm zurück (AufklappMenue).
 */
export function ErledigtButton({
  runId,
  stepIds,
  aktionen,
}: {
  runId: ID;
  stepIds: ID[];
  aktionen: SchrittStatusAktionen;
}) {
  const { data } = useStore();
  const [stufe, setStufe] = useState<Stufe | null>(null);
  const knopf = useRef<HTMLButtonElement>(null);

  const run = data.runs.find((r) => r.id === runId);
  const schritte = run ? stepIds.flatMap((id) => run.steps.filter((s) => s.id === id)) : [];
  if (!run || schritte.length === 0) return null;
  const einer = schritte.length === 1;
  const rahmen = zeitrahmen(data.projects.find((p) => p.id === run.projectId));
  const feiertage = rahmen.feiertage;

  /**
   * Vor dem Erledigen: Verlässt die Zeile danach die Liste (Fristenliste, Übersicht),
   * geht der Fokus an den Haken der nächsten Zeile, sonst der vorigen, sonst an die
   * Überschrift der Liste – auch erst nach „E-Mail senden“ bzw. „Schritt erledigen“.
   * Die Liste trägt dafür `data-fokus-liste` (fokusInListeHalten).
   */
  const fokusHalten = () => fokusInListeHalten(knopf.current, '.btn-haken');

  /** Nach der Wahl des Schritts: Antwort bzw. Tag. */
  const weiter = (s: RunStep): Stufe =>
    s.typ === 'entscheidung' && s.antworten.length > 0 ? { art: 'antwort', stepId: s.id } : { art: 'datum', stepId: s.id };

  const personVon = (s: RunStep) => {
    const kontakt = data.contacts.find((c) => c.id === s.contactId);
    return kontakt ? kontaktName(kontakt) : 'keine Person';
  };

  let titel = '';
  let eintraege: MenueEintrag[] = [];
  if (stufe?.art === 'schritt') {
    titel = 'Welcher Schritt ist erledigt?';
    eintraege = schritte.map((s) => ({
      key: s.id,
      inhalt: (
        <>
          {s.name}
          <span className="pll-menu-sub">
            {personVon(s)} · {relativText(s.sollDatum, rahmen)}
          </span>
        </>
      ),
      onWaehle: () => setStufe(weiter(s)),
    }));
  } else if (stufe?.art === 'antwort') {
    const s = schritte.find((x) => x.id === stufe.stepId);
    titel = s ? `„${s.name}“ – mit welcher Antwort?` : '';
    eintraege = (s?.antworten ?? []).map((a) => ({
      key: a.id,
      aktiv: s?.gewaehlteAntwortId === a.id,
      inhalt: (
        <>
          {a.text}
          <span className="pll-menu-sub">{antwortWeg(run.steps, stufe.stepId, a)}</span>
        </>
      ),
      onWaehle: () => setStufe({ art: 'datum', stepId: stufe.stepId, antwortId: a.id }),
    }));
  } else if (stufe?.art === 'datum') {
    const s = schritte.find((x) => x.id === stufe.stepId);
    const antwort = s?.antworten.find((a) => a.id === stufe.antwortId);
    const heute = today();
    // Der Arbeitstag vor heute – am Montag der Freitag
    const vorher = addDays(heute, -1, true, feiertage);
    const wahl = (istDatum: ISODate) => () => {
      setStufe(null);
      fokusHalten();
      aktionen.erledigen(runId, stufe.stepId, 'erledigt', { antwortId: stufe.antwortId, istDatum });
    };
    titel = s ? `„${s.name}“${antwort ? ` mit „${antwort.text}“` : ''} erledigt am …` : '';
    eintraege = [
      { key: 'heute', inhalt: <>Heute<span className="pll-menu-sub">{mitWochentag(heute)}</span></>, onWaehle: wahl(heute) },
      ...(s && (!s.eingangIst || vorher >= s.eingangIst)
        ? [
            {
              key: 'vorher',
              inhalt: (
                <>
                  {vorher === addDays(heute, -1) ? 'Gestern' : 'Letzter Arbeitstag'}
                  <span className="pll-menu-sub">{mitWochentag(vorher)}</span>
                </>
              ),
              onWaehle: wahl(vorher),
            },
          ]
        : []),
      {
        key: 'datum',
        inhalt: 'Anderes Datum …',
        onWaehle: () => {
          setStufe(null);
          fokusHalten();
          aktionen.mitDialog(runId, stufe.stepId, 'erledigt', { antwortId: stufe.antwortId });
        },
      },
    ];
  }

  return (
    <span className="pl-haken" onClick={(e) => e.stopPropagation()}>
      <button
        ref={knopf}
        type="button"
        className="btn btn-sm btn-haken"
        title={
          einer
            ? `„${schritte[0].name}“ als erledigt vermerken`
            : `${schritte.length} Schritte stehen an – einen davon als erledigt vermerken`
        }
        aria-label="Schritt als erledigt vermerken"
        aria-haspopup="menu"
        aria-expanded={stufe !== null}
        onClick={() => setStufe((alt) => (alt ? null : einer ? weiter(schritte[0]) : { art: 'schritt' }))}
      >
        <Icon name="check" size={13} />
      </button>
      {stufe && eintraege.length > 0 ? (
        <AufklappMenue
          // Je Stufe ein neues Menü – es setzt den Fokus wieder auf seinen ersten Eintrag
          key={`${stufe.art}-${'stepId' in stufe ? stufe.stepId : ''}`}
          anker={knopf}
          titel={titel}
          eintraege={eintraege}
          onSchliessen={(fokusZurueck) => {
            setStufe(null);
            if (fokusZurueck) knopf.current?.focus();
          }}
        />
      ) : null}
    </span>
  );
}

/**
 * Schritt erledigen: Antwort (bei Entscheidungen), Ist (Vorgabe und Höchstwert
 * heute) und – verlangt der Schritt mit dieser Antwort einen Nachweis – die
 * Freigabe- bzw. Prüfbericht-Nummer, bei der Freigabe-Nr. dazu das
 * Freigabedatum (Vorgabe das Ist; ein anderes Datum steht als
 * RunStep.freigabeDatum am Schritt, ohne Wirkung auf den Ablauf). Nach „Wieder
 * öffnen“ als Korrektur sind Nummer und Freigabedatum mit den bisherigen
 * vorbelegt (`nachweisVorbelegung`) – die Eingabetaste bestätigt sie. Öffnet über
 * „Anderes Datum …“ am Haken und immer dann, wenn das Erledigen eine
 * Nachweis-Nr. verlangt.
 */
export function ErledigenDialog({
  run,
  step,
  status,
  wahl,
  onClose,
  onErledigen,
}: {
  run: PlanRun;
  step: RunStep;
  status: StepStatus;
  wahl: ErledigenWahl;
  onClose: () => void;
  onErledigen: (nummer: string | undefined, wahl: ErledigenWahl) => void;
}) {
  const toast = useToast();
  const heute = today();
  const entscheidung = step.typ === 'entscheidung' && step.antworten.length > 0;
  const [antwortId, setAntwortId] = useState<ID>(
    () =>
      (step.antworten.some((a) => a.id === wahl.antwortId) ? wahl.antwortId : massgeblicheAntwort(step)?.id) ?? '',
  );
  const [ist, setIst] = useState<ISODate>(wahl.istDatum ?? heute);
  // Nach „Wieder öffnen“ (Korrektur) steht beides noch am Schritt – hier sieht man es, bevor es wieder gilt
  const [nummer, setNummer] = useState(() => nachweisVorbelegung(step).nummer);
  /** Freigabedatum von Hand – null: wie das Ist (das Feld zeigt dann das Ist), '': im Feld steht kein gültiges. */
  const [freigabe, setFreigabe] = useState<ISODate | '' | null>(() => nachweisVorbelegung(step).freigabeDatum || null);
  const antwort = step.antworten.find((a) => a.id === antwortId);
  const nachweisNoetig = braucheNachweis({ ...step, gewaehlteAntwortId: antwortId || null }, status);
  const mitFreigabeDatum = nachweisNoetig && step.nachweis === 'freigabe';
  const bezeichnung = NACHWEIS_LABEL[step.nachweis];
  const istGueltig = jahrPlausibel(ist);
  const vorEingang = istGueltig && Boolean(step.eingangIst) && ist < (step.eingangIst ?? '');

  const uebernehmen = () => {
    if (!istGueltig) {
      toast('Bitte das Ist-Datum angeben.');
      return;
    }
    if (ist > heute) {
      toast('Das Ist-Datum darf nicht in der Zukunft liegen.');
      return;
    }
    if (nachweisNoetig && !nummer.trim()) {
      toast(`Bitte die ${bezeichnung} angeben.`);
      return;
    }
    if (mitFreigabeDatum && !jahrPlausibel(freigabe ?? ist)) {
      toast('Bitte das Freigabedatum vollständig angeben.');
      return;
    }
    if (mitFreigabeDatum && (freigabe ?? ist) > heute) {
      toast('Das Freigabedatum darf nicht in der Zukunft liegen.');
      return;
    }
    onClose();
    onErledigen(nachweisNoetig ? nummer.trim() : undefined, {
      antwortId: entscheidung ? antwortId : undefined,
      istDatum: ist,
      // Gleich dem Ist heißt: keine eigene Angabe
      ...(mitFreigabeDatum ? { freigabeDatum: freigabe && freigabe !== ist ? freigabe : null } : {}),
    });
  };

  const knopf = nachweisNoetig
    ? 'Übernehmen und erledigen'
    : status === 'uebersprungen'
      ? 'Überspringen'
      : antwort && entscheidung
        ? `Mit „${antwort.text}“ erledigen`
        : 'Erledigen';

  return (
    <Modal
      titel={nachweisNoetig ? `${bezeichnung} erfassen` : status === 'uebersprungen' ? 'Schritt überspringen' : 'Schritt erledigen'}
      sub={nachweisNoetig ? `${step.name} – wird am Schritt und im Export dokumentiert` : step.name}
      onClose={onClose}
      // Mit Nachweis: Ein Klick daneben verwirft Nummer und Datum nicht; ohne ist der Dialog eine
      // Rückfrage mit vorbelegtem Tag
      klickDanebenSchliesst={!nachweisNoetig}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Abbrechen
          </button>
          <button type="button" className="btn btn-primary" onClick={uebernehmen}>
            {knopf}
          </button>
        </>
      }
    >
      <div className="form-grid">
        {entscheidung && status === 'erledigt' ? (
          <Field label="Antwort" full hint={antwort ? antwortWeg(run.steps, step.id, antwort) : undefined}>
            <Select
              value={antwortId}
              onChange={setAntwortId}
              options={step.antworten.map((a) => ({ value: a.id, label: a.text }))}
            />
          </Field>
        ) : null}
        <Field label="Ist" hint="Tag der Erledigung – höchstens heute">
          <TextInput type="date" value={ist} onChange={setIst} max={heute} onKeyDown={beiEnter(uebernehmen)} />
        </Field>
        {nachweisNoetig ? (
          <Field label={bezeichnung}>
            <TextInput
              value={nummer}
              onChange={setNummer}
              autoFocus
              placeholder={step.nachweis === 'freigabe' ? 'z.B. FG-2026-0147' : 'z.B. PB-2026-0032'}
              // Solange die vorbelegte Nummer dasteht: markiert – lostippen ersetzt sie
              onFocus={(e) => nummer === nachweisVorbelegung(step).nummer && e.currentTarget.select()}
              // beiEnter: Der Öffner ist „Schritt als erledigt vermerken“ – ein zweites
              // Auslösen erledigte gleich den nächsten Schritt mit
              onKeyDown={beiEnter(uebernehmen)}
            />
          </Field>
        ) : null}
        {mitFreigabeDatum ? (
          <Field label="Freigabedatum" hint="Datum auf der Freigabe – ohne Angabe das Ist; ändert nichts am Ablauf">
            <TextInput
              type="date"
              value={freigabe ?? ist}
              max={heute}
              onChange={setFreigabe}
              // Ganz geleert: wieder das Ist. Halb getippt oder unmöglich (badInput): bleibt stehen und fehlt
              onBlur={({ currentTarget: f }) => !f.value && setFreigabe(f.validity.badInput ? '' : null)}
              onKeyDown={beiEnter(uebernehmen)}
            />
          </Field>
        ) : null}
        {vorEingang ? (
          <span className="pll-warnung full">Das Ist liegt {vorEingangText(run, step)}.</span>
        ) : null}
      </div>
    </Modal>
  );
}
