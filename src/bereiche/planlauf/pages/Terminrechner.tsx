/**
 * Terminrechner – rechnet aus den Fristen eines Workflows rückwärts vom
 * Termin auf der Baustelle die späteste Übergabe des Planers bzw. vorwärts
 * vom Eingang der Planung das Ende des Planlaufs, jeweils mit allen
 * Zwischenergebnissen. Die Rechnung selbst steht in domain/terminrechner.ts
 * und läuft über die Simulation des Planlaufs; diese Seite schreibt nichts in
 * den Bestand. Fristen zählen in Arbeitstagen: mit Projekt ohne dessen freie
 * Tage (in Jahren, für die das Projekt keine Feiertage eingetragen hat, ohne
 * die Baden-Württembergs), ohne Projekt ohne die gesetzlichen Feiertage
 * Baden-Württembergs (`terminrechnerFeiertage`).
 *
 * In den Zwischenergebnissen lässt sich die Frist eines Schritts ändern – nur
 * für diese Rechnung (`mitFristen`), nicht im Workflow. Sie gehört wie die
 * Antworten zum Szenario: „Standardverlauf“ stellt beides zurück.
 *
 * Die Eingaben bleiben für die Dauer der Sitzung gemerkt (`useImmerGemerkt`,
 * lib/listenZustand.ts) – wer die Seite verlässt und zurückkommt, findet sie
 * wieder; „Eingaben zurücksetzen“ beginnt neu. Wer den Workflow wechselt,
 * behält Zielschritt, Antworten und geänderte Fristen, soweit es die Schritte
 * dort gibt (`wahlUebertragen`).
 */
import { useMemo, useRef } from 'react';
import { istArbeitstag, today } from '../../../shared/dates';
import { druckeHtml } from '../../../shared/print';
import { Icon } from '../../../shared/icons';
import { Badge, Callout, Card, CardHeader, EmptyState, Field, Segmented, Select, TextInput } from '../../../shared/ui';
import { FristEingabe } from '../components/FristEingabe';
import {
  ANKER_LABEL,
  ANKER_MIT_ARTIKEL,
  DRUCK_STIL,
  EINHEIT,
  endeLabel,
  entscheidungenVon,
  erreichteSchritte,
  geaenderteFristen,
  hauptDatum,
  hauptLabel,
  imStandardverlauf,
  kalenderSpanne,
  mitFristen,
  mitWochentag,
  nacharbeitAmZielText,
  planerstellungKnappText,
  schrittBezeichnung,
  terminBerechnen,
  terminDruckHtml,
  terminrechnerFeiertage,
  wahlUebertragen,
  zweigKennung,
  type Richtung,
  type TerminZeile,
  type TerminrechnerEingabe,
  type TerminrechnerErgebnis,
} from '../domain/terminrechner';
import { jahrVon } from '../domain/feiertage';
import type { ID, ProcessTemplate, ProcessTemplateStep, Project } from '../domain/types';
import { tageText, tageTextDativ } from '../domain/zaehlweise';
import { TERMINRECHNER, useImmerGemerkt } from '../lib/listenZustand';
import { useStore } from '../store/store';
import '../components/terminrechner.css';

/** Feste leere Liste, damit die Berechnungen nicht bei jedem Zeichnen neu laufen. */
const KEINE_SCHRITTE: ProcessTemplateStep[] = [];

/** Der gewählte Workflow – gibt es ihn in der Auswahl nicht, der erste. */
const workflowAus = (workflows: ProcessTemplate[], id: ID): ProcessTemplate | undefined =>
  workflows.find((t) => t.id === id) ?? workflows[0];

export function Terminrechner() {
  const { data } = useStore();
  // Was es bei der Rückkehr nicht mehr gibt (Projekt, Workflow, Schritt, Antwort), fällt unten auf die Vorgabe zurück
  const [projektId, setProjektId] = useImmerGemerkt(TERMINRECHNER, 'projekt', '');
  const [templateId, setTemplateId] = useImmerGemerkt(TERMINRECHNER, 'workflow', '');
  const [richtung, setRichtung] = useImmerGemerkt<Richtung>(TERMINRECHNER, 'richtung', 'rueckwaerts');
  const [datum, setDatum] = useImmerGemerkt(TERMINRECHNER, 'datum', '');
  /** Szenario: Entscheidung → gewählte Antwort (Kennungen; ein geänderter Workflow verschiebt die Reihenfolge). */
  const [antworten, setAntworten] = useImmerGemerkt<Record<ID, ID>>(TERMINRECHNER, 'szenario', {});
  /** Nur für diese Rechnung geänderte Fristen: Schritt → Arbeitstage. */
  const [fristen, setFristen] = useImmerGemerkt<Record<ID, number>>(TERMINRECHNER, 'fristen', {});
  const [zielStepId, setZielStepId] = useImmerGemerkt(TERMINRECHNER, 'zielschritt', '');
  const eingabenKarte = useRef<HTMLDivElement>(null);
  const szenarioKarte = useRef<HTMLDivElement>(null);
  const tabelle = useRef<HTMLDivElement>(null);

  const projekt = data.projects.find((p) => p.id === projektId);
  const heute = today();
  // Zehn Jahre vor und nach dem eingegebenen Datum – weit genug auch für lange Fristen und mehrere Durchläufe;
  // mit Projekt kommen die Feiertage Baden-Württembergs nur für die Jahre dazu, in denen es keine eingetragen hat
  const jahrDatum = jahrVon(/^\d{4}-/.test(datum) ? datum : heute);
  const vonJahr = jahrDatum - 10;
  const bisJahr = jahrDatum + 10;
  const projektTage = projekt ? projekt.settings.feiertage : null;
  const feiertage = useMemo(() => terminrechnerFeiertage(projektTage, vonJahr, bisJahr), [projektTage, vonJahr, bisJahr]);
  const workflowsFuer = (p: Project | undefined) =>
    data.templates.filter((t) => t.projectId === null || (p && t.projectId === p.id));
  const workflows = workflowsFuer(projekt);
  const template = workflowAus(workflows, templateId);
  const steps = template?.steps ?? KEINE_SCHRITTE;
  const ziel = steps.find((s) => s.id === zielStepId) ?? null;
  const szenario = useMemo(() => {
    const wahl: Record<ID, number> = {};
    for (const s of steps) {
      const index = s.antworten.findIndex((a) => a.id === antworten[s.id]);
      if (index >= 0) wahl[s.id] = index;
    }
    return wahl;
  }, [steps, antworten]);

  const gerechnet = useMemo(() => mitFristen(steps, fristen), [steps, fristen]);
  const eingabe: TerminrechnerEingabe = useMemo(
    () => ({ steps: gerechnet, richtung, datum, feiertage, szenario, zielStepId: ziel?.id ?? null, heute }),
    [gerechnet, richtung, datum, feiertage, szenario, ziel, heute],
  );
  const ergebnis = useMemo(() => terminBerechnen(eingabe), [eingabe]);
  // Eine Antwort bzw. Frist zählt, solange ihre Frage bzw. Zeile zu sehen ist – gemerkt bleibt sie. Ohne Ergebnis gibt
  // es keine Zeilen; dann zählt jede geänderte Frist, damit sie sich zurückstellen lässt
  const erreicht = useMemo(() => erreichteSchritte(gerechnet, szenario, feiertage), [gerechnet, szenario, feiertage]);
  const entscheidungen = entscheidungenVon(steps).filter((s) => erreicht.has(s.id));
  const ankerArt = ergebnis.ankerArt;
  const andereAntworten = entscheidungen.filter((s) => (szenario[s.id] ?? 0) > 0);
  const andereFristen = geaenderteFristen(steps, fristen).filter(
    (s) => ergebnis.zustand !== 'ok' || ergebnis.zeilen.some((z) => z.stepId === s.id),
  );
  const abweichend = andereAntworten.length > 0 || andereFristen.length > 0;
  const vergleich = useMemo(
    () => (abweichend ? imStandardverlauf(eingabe, ergebnis, steps) : null),
    [abweichend, eingabe, ergebnis, steps],
  );

  /** Wieder die Frist des Workflows heißt: nichts geändert – sie folgt ihm auch, wenn er sich später ändert. */
  const fristSetzen = (schritt: ProcessTemplateStep, tage: number) =>
    setFristen(({ [schritt.id]: _bisher, ...uebrige }) =>
      tage === schritt.fristTage ? uebrige : { ...uebrige, [schritt.id]: tage },
    );

  /** Zielschritt, Antworten und Fristen in den Workflow mitnehmen, mit dem als Nächstes gerechnet wird. */
  const mitnehmen = (neu: ProcessTemplate | undefined) => {
    if (neu === template) return;
    const wahl = wahlUebertragen(steps, neu?.steps ?? KEINE_SCHRITTE, ziel?.id ?? null, szenario, fristen);
    setAntworten(wahl.antworten);
    setFristen(wahl.fristen);
    setZielStepId(wahl.zielStepId);
  };
  const workflowWaehlen = (id: string) => {
    setTemplateId(id);
    mitnehmen(workflowAus(workflows, id));
  };
  /** Ein Workflow, den es nur im bisherigen Projekt gibt, wechselt mit. */
  const projektWaehlen = (id: string) => {
    setProjektId(id);
    mitnehmen(workflowAus(workflowsFuer(data.projects.find((p) => p.id === id)), templateId));
  };

  const veraendert =
    projekt !== undefined ||
    template !== workflows[0] ||
    richtung !== 'rueckwaerts' ||
    datum !== '' ||
    ziel !== null ||
    abweichend;
  const eingabenZuruecksetzen = () => {
    setProjektId('');
    setTemplateId('');
    setAntworten({});
    setFristen({});
    setZielStepId('');
    setRichtung('rueckwaerts');
    setDatum('');
    // Der Knopf verschwindet mit dem Klick – weiter geht es am ersten Feld
    eingabenKarte.current?.querySelector('select')?.focus();
  };

  const standardverlauf = () => {
    setAntworten({});
    setFristen({});
    // Auch dieser Knopf verschwindet mit dem Klick – weiter geht es an der ersten Entscheidung bzw. Frist
    (szenarioKarte.current?.querySelector('select') ?? tabelle.current?.querySelector('input'))?.focus();
  };
  const standardKnopf = abweichend ? (
    <button type="button" className="btn btn-sm btn-outline" onClick={standardverlauf}>
      Standardverlauf
    </button>
  ) : null;

  const zielName = ziel ? schrittBezeichnung(ziel, steps) : null;
  const datumLabel =
    richtung === 'rueckwaerts'
      ? ziel
        ? `Termin für „${zielName}“`
        : 'Termin auf der Baustelle'
      : ankerArt === 'uebergabe'
        ? 'Eingang der Planung (Übergabe)'
        : 'Start des Planlaufs';
  // Mit Zielschritt nennt der Hinweis ihn – wie das Datumsfeld darunter bzw. das Ergebnis
  const hinweisRichtung =
    richtung === 'rueckwaerts'
      ? `${ziel ? `Termin für „${zielName}“` : 'Termin auf der Baustelle'} → ${
          ankerArt === 'uebergabe' ? 'späteste Übergabe des Planers' : 'spätester Start des Planlaufs'
        }`
      : `${ankerArt === 'uebergabe' ? 'Eingang der Planung' : 'Start des Planlaufs'} → ${endeLabel(zielName)}`;
  const keinArbeitstag = Boolean(datum) && !istArbeitstag(datum, feiertage);

  const drucken = () => {
    if (!template) return;
    const html = terminDruckHtml(eingabe, ergebnis, {
      workflowName: template.name,
      projektName: projekt ? (projekt.nummer ? `${projekt.nummer} ${projekt.name}` : projekt.name) : null,
      zielName,
      szenario: [
        ...andereAntworten.map((s) => `${schrittBezeichnung(s, steps)}: ${s.antworten[szenario[s.id]].text}`),
        ...andereFristen.map((s) => `${schrittBezeichnung(s, steps)}: ${fristen[s.id]} statt ${tageText(s.fristTage)}`),
      ],
      standardverlauf: vergleich,
      freieTageNamen: projekt?.settings.freieTageNamen,
    });
    druckeHtml(`Terminrechner – ${template.name}`, html, DRUCK_STIL, { titelAlsDateiname: true });
  };

  return (
    <div className="stack">
      <p className="muted small" style={{ maxWidth: 760 }}>
        Der Terminrechner rechnet rückwärts vom Termin auf der Baustelle bis zur spätesten Übergabe durch den Planer
        oder vorwärts vom Eingang der Planung bis zum Ende des Planlaufs. Jede Frist zählt ab dem Abschluss des
        vorherigen Schritts; parallele Zweige laufen gleichzeitig.
      </p>

      <div className="tr-oben">
        <div className="stack">
          <Card>
            <CardHeader
              titel="Eingaben"
              actions={
                veraendert ? (
                  <button type="button" className="btn btn-sm btn-outline" onClick={eingabenZuruecksetzen}>
                    Eingaben zurücksetzen
                  </button>
                ) : null
              }
            />
            <div className="card-pad stack" ref={eingabenKarte}>
              <div className="form-grid">
                <Field
                  label="Projekt"
                  hint={
                    !projekt
                      ? 'Ohne Projekt: Fristen in Arbeitstagen (Mo–Fr), Feiertage Baden-Württemberg arbeitsfrei'
                      : projekt.settings.feiertage.length > 0
                        ? `Fristen in Arbeitstagen (Mo–Fr); ${projekt.settings.feiertage.length} ${projekt.settings.feiertage.length === 1 ? 'Feiertag bzw. freier Tag' : 'Feiertage und freie Tage'} des Projekts werden übersprungen.`
                        : 'Fristen in Arbeitstagen (Mo–Fr); das Projekt hat keine Feiertage eingetragen – Feiertage Baden-Württemberg arbeitsfrei.'
                  }
                >
                  <Select
                    value={projekt?.id ?? ''}
                    onChange={projektWaehlen}
                    placeholder="Ohne Projekt"
                    options={data.projects.map((p) => ({ value: p.id, label: p.nummer ? `${p.nummer} ${p.name}` : p.name }))}
                  />
                </Field>
                <Field label="Workflow">
                  <Select
                    value={template?.id ?? ''}
                    onChange={workflowWaehlen}
                    options={workflows.map((t) => ({
                      value: t.id,
                      label: t.projectId ? `${t.name} (Projektvariante)` : t.name,
                    }))}
                  />
                </Field>
              </div>

              <div className="field tr-richtung">
                <label>Richtung</label>
                <Segmented
                  value={richtung}
                  onChange={setRichtung}
                  options={[
                    { value: 'rueckwaerts', label: 'Rückwärts' },
                    { value: 'vorwaerts', label: 'Vorwärts' },
                  ]}
                />
                <span className="hint">{hinweisRichtung}</span>
              </div>

              <div className="form-grid">
                <Field
                  label={datumLabel}
                  hint={
                    keinArbeitstag
                      ? richtung === 'rueckwaerts'
                        ? 'Kein Arbeitstag – gerechnet bis zum Arbeitstag davor.'
                        : 'Das Datum ist kein Arbeitstag.'
                      : undefined
                  }
                >
                  <TextInput type="date" value={datum} onChange={setDatum} aria-label={datumLabel} />
                </Field>
                <Field label="Zielschritt" hint={ziel ? 'Maßgeblich ist sein letzter Abschluss.' : undefined}>
                  <Select
                    value={ziel?.id ?? ''}
                    onChange={setZielStepId}
                    placeholder="Ende des Planlaufs"
                    options={steps.map((s) => ({ value: s.id, label: schrittBezeichnung(s, steps) }))}
                  />
                </Field>
              </div>

            </div>
          </Card>

          {entscheidungen.length > 0 ? (
            <Card>
              <CardHeader
                titel="Szenario"
                sub="Antwort je Entscheidung im ersten Durchlauf; Vorgabe ist der Standardverlauf."
                actions={standardKnopf}
              />
              <div className="tr-szenario" ref={szenarioKarte}>
                {entscheidungen.map((s) => (
                  <div key={s.id} className="tr-szenario-zeile">
                    <div className="tr-szenario-name">
                      <strong>{s.name}</strong>
                      <span className="small muted">{s.roleName}</span>
                    </div>
                    <Select
                      value={String(szenario[s.id] ?? 0)}
                      onChange={(v) => setAntworten((alt) => ({ ...alt, [s.id]: s.antworten[Number(v)].id }))}
                      options={s.antworten.map((a, i) => ({
                        value: String(i),
                        label: i === 0 ? `${a.text} (Standardverlauf)` : a.text,
                      }))}
                    />
                  </div>
                ))}
              </div>
            </Card>
          ) : null}
        </div>

        <Card className="tr-ergebnis">
          <CardHeader
            titel="Ergebnis"
            sub={template ? `${template.name} · ${richtung === 'rueckwaerts' ? 'rückwärts' : 'vorwärts'} gerechnet` : undefined}
            actions={
              ergebnis.zustand === 'ok' ? (
                <button type="button" className="btn btn-sm btn-outline" onClick={drucken}>
                  <Icon name="export" size={12} /> Drucken
                </button>
              ) : null
            }
          />
          <div className="card-pad">
            <ErgebnisInhalt
              ergebnis={ergebnis}
              template={template}
              datum={datum}
              zielName={zielName}
              standardverlauf={vergleich?.text ?? null}
              onZiel={setZielStepId}
            />
          </div>
        </Card>
      </div>

      {ergebnis.zustand === 'ok' ? (
        <Card>
          <CardHeader
            titel="Zwischenergebnisse"
            sub="In Abschlussreihenfolge; geänderte Fristen gelten nur für diese Rechnung."
            actions={entscheidungen.length === 0 ? standardKnopf : null}
          />
          <div ref={tabelle}>
            <ZwischenTabelle
              zeilen={ergebnis.zeilen}
              richtung={richtung}
              steps={steps}
              onFrist={fristSetzen}
            />
          </div>
        </Card>
      ) : null}
    </div>
  );
}

function ErgebnisInhalt({
  ergebnis,
  template,
  datum,
  zielName,
  standardverlauf,
  onZiel,
}: {
  ergebnis: TerminrechnerErgebnis;
  template: ProcessTemplate | undefined;
  datum: string;
  zielName: string | null;
  /** Das Datum im Standardverlauf und der Abstand dazu, wenn Antworten oder Fristen abweichen. */
  standardverlauf: string | null;
  /** Stellt den Zielschritt um – auf den Schritt, mit dem die Nacharbeit abgeschlossen ist. */
  onZiel: (stepId: ID) => void;
}) {
  const hauptFlaeche = useRef<HTMLDivElement>(null);
  if (!template) {
    return <EmptyState icon="kette" titel="Kein Workflow vorhanden" text="Legen Sie unter „Workflows“ einen Workflow an." />;
  }
  switch (ergebnis.zustand) {
    case 'leer':
      return (
        <EmptyState icon="kette" titel="Der Workflow enthält keine Schritte" text="Ergänzen Sie die Schritte im Workflow-Editor." />
      );
    case 'kein_datum':
      return (
        <EmptyState
          icon="kalender"
          titel="Noch kein Datum"
          text={
            ergebnis.richtung === 'rueckwaerts'
              ? // Mit Zielschritt wie das Datumsfeld („Termin für „…““)
                zielName
                ? `Geben Sie den Termin für „${zielName}“ ein.`
                : 'Geben Sie den Termin auf der Baustelle ein.'
              : 'Geben Sie den Eingang der Planung ein.'
          }
        />
      );
    case 'ungueltig':
      return <Callout ton="warn" icon="!">Das Datum ist ungültig.</Callout>;
    case 'schleife':
      return (
        <Callout ton="error" icon="!">
          Der Ablauf endet in diesem Szenario in einer Schleife – Terminrechnung nicht möglich. Wählen Sie für die
          Entscheidungen andere Antworten oder prüfen Sie den Workflow.
        </Callout>
      );
    case 'grenze':
      return (
        <Callout ton="error" icon="!">
          Der Ablauf kommt auch nach 500 Abschlüssen nicht zum Ende – Terminrechnung abgebrochen.
        </Callout>
      );
    case 'ziel':
      return (
        <Callout ton="warn" icon="!">
          „{zielName}“ wird im gewählten Szenario nicht erreicht. Wählen Sie einen anderen Zielschritt oder ein anderes
          Szenario.
        </Callout>
      );
    default:
      break;
  }

  const r = ergebnis;
  const rueck = r.richtung === 'rueckwaerts';
  const nacharbeit = nacharbeitAmZielText(r, zielName);
  const folge = r.nacharbeitAmZiel?.folge;
  const knapp = planerstellungKnappText(r, zielName);
  const zeilen: [string, string][] = [];
  if (rueck) {
    zeilen.push([zielName ? `Termin für „${zielName}“` : 'Termin auf der Baustelle', mitWochentag(datum)]);
    if (r.planerstellung) {
      zeilen.push([
        `Beginn der Planerstellung bei ${tageTextDativ(r.planerstellung.frist)} Frist`,
        mitWochentag(r.planerstellung.beginn),
      ]);
    }
    // Weicht nur ab, wenn der Termin kein Arbeitstag ist
    if (r.ende !== datum) zeilen.push([endeLabel(zielName), mitWochentag(r.ende)]);
  } else {
    zeilen.push([ANKER_LABEL[r.ankerArt], mitWochentag(r.anker)]);
    if (r.planerstellung) {
      zeilen.push([
        `Beginn der Planerstellung bei ${tageTextDativ(r.planerstellung.frist)} Frist`,
        mitWochentag(r.planerstellung.beginn),
      ]);
    }
  }
  if (r.dauer) {
    zeilen.push([
      r.ankerArt === 'uebergabe' ? 'Dauer ab der Übergabe' : 'Dauer ab dem Start',
      `${tageText(r.dauer.arbeitstage)} · ${kalenderSpanne(r.dauer.kalendertage)}`,
    ]);
  }
  if (standardverlauf) zeilen.push(['Im Standardverlauf', standardverlauf]);

  return (
    <div className="stack">
      <div className="tr-haupt" ref={hauptFlaeche} tabIndex={-1}>
        <div className="tr-haupt-label">{hauptLabel(r, zielName)}</div>
        <div className="tr-haupt-datum">{mitWochentag(hauptDatum(r))}</div>
      </div>
      {nacharbeit ? (
        <Callout ton="warn" icon="!" role="status">
          {nacharbeit.satz}
          {nacharbeit.datum ? (
            <>
              {' '}
              <strong className="whitespace-nowrap">{nacharbeit.datum}</strong>.
            </>
          ) : null}
          {folge ? (
            <div className="mt-2">
              <button
                type="button"
                className="btn btn-sm whitespace-normal text-left"
                onClick={() => {
                  onZiel(folge.stepId);
                  // Hinweis und Knopf verschwinden mit dem Klick – der Fokus geht an das neue Ergebnis
                  hauptFlaeche.current?.focus();
                }}
              >
                Auf „{folge.name}“ rechnen
              </button>
            </div>
          ) : null}
        </Callout>
      ) : null}
      {r.vergangenheit ? (
        <Callout ton="warn" icon="!">
          {ANKER_MIT_ARTIKEL[r.ankerArt]} läge vor heute – der Termin ist mit diesen Fristen nicht mehr zu halten.{' '}
          Frühestes Ende bei {r.ankerArt === 'uebergabe' ? 'Übergabe' : 'Start'} heute
          {r.vergangenheit.anker !== today() ? ` (${mitWochentag(r.vergangenheit.anker)})` : ''}:{' '}
          <strong>{mitWochentag(r.vergangenheit.fruehestesEnde)}</strong>
          {knapp ? (
            <>
              . {knapp.voll} <strong>{knapp.ende}</strong>.
            </>
          ) : null}
        </Callout>
      ) : knapp ? (
        <Callout ton="warn" icon="!">
          {knapp.satz} {knapp.voll} <strong>{knapp.ende}</strong>.
        </Callout>
      ) : null}
      {r.datumVorHeute ? (
        <Callout>Das eingegebene Datum liegt vor heute – gerechnet wird trotzdem ab diesem Tag.</Callout>
      ) : null}
      <dl className="tr-kennzahlen">
        {zeilen.map(([label, wert]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{wert}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/**
 * Die Zeilen sind nach der Ausführung geschlüsselt, nicht nach ihrer Nummer: In
 * parallelen Zweigen wechselt die Reihenfolge schon beim Tippen einer Frist, das
 * Feld bliebe sonst stehen und stünde beim anderen Schritt. Geändert wird die
 * Frist in der ersten Zeile eines Schritts, sie gilt für alle seine Durchläufe.
 */
function ZwischenTabelle({
  zeilen,
  richtung,
  steps,
  onFrist,
}: {
  zeilen: TerminZeile[];
  richtung: Richtung;
  /** Schritte des Workflows mit ihren eigenen Fristen. */
  steps: ProcessTemplateStep[];
  onFrist: (schritt: ProcessTemplateStep, tage: number) => void;
}) {
  const ein = EINHEIT;
  return (
    <div className="table-scroll">
      <table className="table table-stack tr-tabelle">
        <thead>
          <tr>
            <th className="tr-nr">Nr.</th>
            <th>Schritt</th>
            <th>Funktion</th>
            <th>Frist</th>
            <th>Eingang</th>
            <th>Fristende</th>
            <th>Puffer</th>
          </tr>
        </thead>
        <tbody>
          {zeilen.map((z, i) => {
            const schritt = steps.find((s) => s.id === z.stepId);
            const mitFeld = schritt !== undefined && zeilen.findIndex((x) => x.stepId === z.stepId) === i;
            return (
              <tr
                key={`${z.stepId}#${z.durchlauf}`}
                className={[z.zweig ? 'tr-zweig' : '', z.kritisch ? 'tr-kritisch' : ''].filter(Boolean).join(' ')}
              >
                <td className="tr-nr num">{i + 1}</td>
                <td className="tr-schritt">
                  <div className="tr-schritt-inhalt">
                    <strong>{z.name}</strong>
                    <span className="tr-schritt-zusatz">
                      {z.zweig ? <span className="small muted">{zweigKennung(z)}</span> : null}
                      {z.durchlauf > 1 ? <Badge ton="purple">{z.durchlauf}. Durchlauf</Badge> : null}
                      {z.antwort ? <span className="small muted">Antwort: {z.antwort}</span> : null}
                    </span>
                  </div>
                </td>
                <td className="tr-funktion" data-label="Funktion">
                  {z.roleName || '–'}
                </td>
                <td className="tr-frist num" data-label="Frist">
                  {mitFeld ? (
                    <FristEingabe
                      wert={z.frist}
                      label={`Frist von „${schrittBezeichnung(schritt, steps)}“ in Arbeitstagen`}
                      onWert={(tage) => onFrist(schritt, tage)}
                      leerBeimVerlassen
                    />
                  ) : (
                    z.frist
                  )}{' '}
                  {ein}
                  {schritt && z.frist !== schritt.fristTage ? <div className="tr-statt">statt {schritt.fristTage}</div> : null}
                </td>
                <td className="tr-datum" data-label="Eingang">
                  {mitWochentag(z.eingang)}
                  {z.eingangPlanerstellung ? <div className="small tertiary">Beginn der Planerstellung</div> : null}
                </td>
                <td className="tr-datum" data-label="Fristende">
                  {richtung === 'rueckwaerts' && z.kritisch ? <div className="tr-spaetestens">spätestens</div> : null}
                  {mitWochentag(z.fristende)}
                </td>
                <td className="tr-datum" data-label="Puffer">
                  {z.kritisch ? (
                    <span className="tr-kritisch-text">kritischer Weg</span>
                  ) : (
                    <>
                      {z.puffer} {ein}
                      <div className="small tertiary">bis {mitWochentag(z.spaetestens)}</div>
                    </>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
