/**
 * Sammelaktionen der Planliste für die gewählten Einträge: Planpaket
 * zuweisen, Gewerk/Planungsphase setzen, Eingang Soll setzen oder
 * verschieben, Planverzeichnis zuordnen, neuer Index, Workflow ändern,
 * Planläufe abbrechen, Löschen. „Neues Planpaket aus Auswahl …“ steckt im PaketDialog. Was die
 * Aktionen ändern und für wen sie gelten, rechnet `domain/planlisteAktionen.ts`;
 * wer danach offene Schritte hat, meldet die Kurzmeldung
 * (`domain/zustaendigkeitsMeldung.ts`). Neuer Index und Workflow ändern laufen
 * je Eintrag über dieselben Store-Aktionen wie am Eintrag bzw. im Planlauf
 * (`neuerIndexStarten`, `planlaufNeuStarten`), für die ganze Auswahl in einer
 * Änderung (`inEinerAenderung`).
 *
 * Die Rückfragen zum Löschen gelten auch einzeln: `EintraegeLoeschenDialog`
 * mit einer Kennung für „Löschen“ im Eintragsdialog, `LaufLoeschenDialog` für
 * „Lauf löschen“ im Planlauf. Beide warnen vor verlorenen Ist-Daten bzw.
 * Protokoll (`hatNachweisdaten`) und bieten für einen laufenden Lauf mit
 * solchen Daten „Stattdessen ersatzlos abbrechen …“ an – der Aufrufer öffnet
 * dazu den AbbruchDialog.
 *
 * Die Dialoge erhalten die Kennungen der Auswahl und lesen die Einträge aus
 * dem aktuellen Stand. Pläne eines Planverzeichnisses gehören zum Paket ihres
 * Verzeichnisses (paketBetroffene in domain/bestand.ts): Sie ziehen mit, wenn
 * das Verzeichnis gewählt ist, und bleiben sonst unverändert.
 */
import { useId, useState } from 'react';
import {
  DOCUMENT_KIND_LABEL,
  PLANUNGSPHASEN,
  hatEigenenPlanlauf,
  istAktuellerLauf,
  verzeichnisGebuendelt,
  type AppData,
  type ID,
  type PlanDocument,
  type PlanRun,
  type Project,
} from '../domain/types';
import {
  abgeschlossenerVerzeichnislauf,
  belegtEintrag,
  erledigteUebernehmen,
  ersterSchrittOffen,
  gewerkWieInListe,
  gewerkeFuerProjekt,
  kontaktFuerRolleUndGewerk,
  laufSchritteAusVorlage,
  schritteFuerNeuenLauf,
  vorlagenSchritte,
} from '../domain/engine';
import { istErledigt } from '../domain/ablauf';
import {
  EINGANG_SOLL_GRUND,
  eingangSollStand,
  gewaehlteEintraege,
  indexStand,
  mitVerzeichnisGewaehlt,
  nachWorkflow,
  naechsterIndex,
  neustartStand,
  plaeneMitEingangSoll,
  verzeichnisStand,
  type EingangSollAenderung,
  type VerzeichnisFolge,
} from '../domain/planlisteAktionen';
import { mitZustaendigkeitsText, zustaendigkeitNeuerLaeufe } from '../domain/zustaendigkeitsMeldung';
import { newId, useStore } from '../store/store';
import { exportiereDaten } from '../store/storage';
import { indexWorte } from './NeuerIndexDialog';
import { GewerkFeld } from './GewerkFeld';
import { useErfolgsmeldung } from './useErfolgsmeldung';
import { workflowOptionen } from './workflowAuswahl';
import { useToast } from '../../../shared/toast';
import { formatDate, today } from '../../../shared/dates';
import { Callout, Field, Modal, Segmented, Select, TextArea, TextInput, beiEnter } from '../../../shared/ui';
import { Icon } from '../../../shared/icons';
import './planliste.css';

/** Sonderwert der Paketwahl: keinem Paket zuordnen. */
const KEIN_PAKET = '__kein-paket__';

const eintraege = (n: number) => `${n} ${n === 1 ? 'Eintrag' : 'Einträge'}`;
const plaeneText = (n: number) => `${n} ${n === 1 ? 'Plan' : 'Pläne'}`;
const laeufeText = (n: number) => `${n} ${n === 1 ? 'Planlauf' : 'Planläufe'}`;

/** Name eines Eintrags in den Listen der Dialoge: „Nummer · Titel“. */
const eintragName = (d: PlanDocument) => (d.nummer ? `${d.nummer} · ${d.titel}` : d.titel);

/** Höchstens so viele Einträge nennen die Listen der Dialoge einzeln. */
const LISTE_GRENZE = 6;

/**
 * Hinweis in „Workflow ändern …“ und „Auf aktuelle Fassung umstellen …“: Der
 * neue Lauf beginnt am Start des bisherigen, sein Verzug zählt weiter – was
 * KaPlan danach einer anderen Seite zuschreibt, ordnet man im Terminnachweis um.
 */
export const VERZUG_NACH_NEUSTART =
  'Verzug aus dem bisherigen Lauf steht danach am ersten offenen Schritt; im Terminnachweis ordnen Sie ihn mit „Zuordnen …“ der richtigen Seite zu.';

/** Gewählte Einträge in der Reihenfolge der Auswahl (gelöschte fallen weg). */
function eintraegeVon(data: AppData, ids: ID[]): PlanDocument[] {
  const nachId = new Map(data.documents.map((d) => [d.id, d]));
  return ids.map((id) => nachId.get(id)).filter((d): d is PlanDocument => Boolean(d));
}

/**
 * Gewählte Pläne, deren Planverzeichnis nicht gewählt ist: Sie folgen dem
 * Paket ihres Verzeichnisses, eine Paketzuordnung lässt sie unverändert.
 */
export function plaeneOhneVerzeichnis(data: AppData, ids: ID[]): PlanDocument[] {
  const gewaehlt = new Set(ids);
  const vorhanden = new Set(data.documents.map((d) => d.id));
  return eintraegeVon(data, ids).filter(
    (d) => d.kind === 'plan' && d.parentId !== null && vorhanden.has(d.parentId) && !gewaehlt.has(d.parentId),
  );
}

/** Hinweis auf Pläne, die ihrem nicht gewählten Verzeichnis folgen. */
function folgenText(n: number): string {
  return `${plaeneText(n)} ${n === 1 ? 'gehört' : 'gehören'} zu einem nicht gewählten Planverzeichnis und ${
    n === 1 ? 'folgt' : 'folgen'
  } dessen Planpaket – ${n === 1 ? 'er bleibt' : 'sie bleiben'} unverändert.`;
}

/**
 * Nennt die Pläne, deren eigener Planlauf von einer Aktion mitbetroffen ist,
 * weil das Kästchen ihres Planverzeichnisses sie mitgewählt hat
 * (`mitVerzeichnisGewaehlt`), und wie man sie davon ausnimmt. `folge` sagt,
 * was mit ihnen geschieht, bis „…, nehmen Sie den Plan aus der Auswahl“.
 */
function HerausgeloestHinweis({ plaene, folge }: { plaene: PlanDocument[]; folge: (einer: boolean) => string }) {
  if (plaene.length === 0) return null;
  const einer = plaene.length === 1;
  const mehr = plaene.length - LISTE_GRENZE;
  return (
    <div className="small [overflow-wrap:anywhere]">
      <strong>Aus einem gewählten Verzeichnis herausgelöst:</strong>{' '}
      {plaene
        .slice(0, LISTE_GRENZE)
        .map((x) => x.nummer || x.titel)
        .join(', ')}
      {mehr > 0 ? ` und ${plaeneText(mehr)} mehr` : ''} – {folge(einer)}, nehmen Sie {einer ? 'den Plan' : 'die Pläne'} vorher
      aus der Auswahl.
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Planpaket zuweisen                                                  */
/* ------------------------------------------------------------------ */

export function PaketZuweisenDialog({
  project,
  ids,
  onClose,
  onFertig,
}: {
  project: Project;
  ids: ID[];
  onClose: () => void;
  onFertig: () => void;
}) {
  const { data, dokumentePaketZuweisen } = useStore();
  const toast = useToast();
  const [ziel, setZiel] = useState('');
  const pakete = data.documents.filter((d) => d.projectId === project.id && d.kind === 'paket');
  const folgen = plaeneOhneVerzeichnis(data, ids).length;
  const zuzuordnen = eintraegeVon(data, ids).length - folgen;
  const mitVerzeichnis = eintraegeVon(data, ids).filter(
    (d) => d.kind === 'plan' && d.parentId !== null && ids.includes(d.parentId),
  ).length;

  const zuweisen = () => {
    if (!ziel) {
      toast('Bitte ein Planpaket wählen.');
      return;
    }
    const paketId = ziel === KEIN_PAKET ? null : ziel;
    const n = dokumentePaketZuweisen(ids, paketId);
    const paket = pakete.find((p) => p.id === paketId);
    toast(
      `${paket ? `${eintraege(n)} „${paket.titel}“ zugeordnet.` : `${eintraege(n)} keinem Planpaket mehr zugeordnet.`}${
        folgen > 0 ? ` ${folgenText(folgen)}` : ''
      }`,
    );
    onFertig();
    onClose();
  };

  return (
    <Modal
      titel="Planpaket zuweisen"
      sub={`${eintraege(ids.length)} ausgewählt`}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Abbrechen
          </button>
          <button type="button" className="btn btn-primary" onClick={zuweisen} disabled={!ziel || zuzuordnen === 0}>
            Zuweisen
          </button>
        </>
      }
    >
      <div className="stack" style={{ gap: 14 }}>
        <Field
          label="Planpaket"
          hint={pakete.length === 0 ? 'Noch kein Planpaket angelegt – siehe „Neues Planpaket aus Auswahl …“.' : undefined}
        >
          <Select
            value={ziel}
            onChange={setZiel}
            placeholder="– Planpaket wählen –"
            options={[
              ...pakete.map((p) => ({ value: p.id, label: p.nummer ? `${p.titel} (${p.nummer})` : p.titel })),
              { value: KEIN_PAKET, label: '– keinem Paket –' },
            ]}
          />
        </Field>
        <div className="small muted">
          {zuzuordnen > 0 ? `${eintraege(zuzuordnen)} ${zuzuordnen === 1 ? 'wird' : 'werden'} zugeordnet.` : 'Nichts zuzuordnen.'}
          {mitVerzeichnis > 0 ? ` Pläne gewählter Planverzeichnisse ziehen mit ihrem Verzeichnis um.` : ''}
        </div>
        {folgen > 0 ? (
          <Callout ton="warn" icon="!">
            {folgenText(folgen)}
          </Callout>
        ) : null}
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Gewerk / Planungsphase                                              */
/* ------------------------------------------------------------------ */

export function EintraegeAendernDialog({
  project,
  ids,
  onClose,
  onFertig,
}: {
  project: Project;
  ids: ID[];
  onClose: () => void;
  onFertig: () => void;
}) {
  const { data, dokumenteAendern } = useStore();
  const toast = useToast();
  const docs = eintraegeVon(data, ids);
  /** Wert, den alle gewählten Einträge teilen – sonst leer. */
  const gemeinsam = (k: 'gewerk' | 'planungsphase') =>
    docs.length > 0 && docs.every((d) => d[k] === docs[0][k]) ? docs[0][k] : '';
  const [gewerk, setGewerk] = useState(gemeinsam('gewerk'));
  const [phase, setPhase] = useState(gemeinsam('planungsphase'));

  const speichern = () => {
    const patch: { gewerk?: string; planungsphase?: string } = {};
    // In der Schreibweise der Gewerkeliste – „lst“ fände die Funktionen „LST“ zwar, stünde aber anders da
    if (gewerk.trim()) patch.gewerk = gewerkWieInListe(gewerkeFuerProjekt(data, project.id), gewerk);
    if (phase.trim()) patch.planungsphase = phase.trim();
    const geaendert = docs.filter(
      (d) =>
        (patch.gewerk !== undefined && d.gewerk !== patch.gewerk) ||
        (patch.planungsphase !== undefined && d.planungsphase !== patch.planungsphase),
    ).length;
    if (geaendert === 0) {
      toast('Nichts geändert.');
      onClose();
      return;
    }
    const zustaendigkeit = dokumenteAendern(ids, patch);
    toast(mitZustaendigkeitsText(`${eintraege(geaendert)} geändert.`, zustaendigkeit));
    onFertig();
    onClose();
  };

  return (
    <Modal
      titel="Gewerk / Planungsphase"
      sub={`${eintraege(docs.length)} ausgewählt`}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Abbrechen
          </button>
          <button type="button" className="btn btn-primary" onClick={speichern}>
            Übernehmen
          </button>
        </>
      }
    >
      <div className="form-grid">
        <Field label="Gewerk" hint="Leer lassen = unverändert">
          <GewerkFeld
            gewerke={gewerkeFuerProjekt(data, project.id)}
            value={gewerk}
            onChange={setGewerk}
            placeholder={gemeinsam('gewerk') ? '' : 'unterschiedlich – bleibt'}
          />
        </Field>
        <Field label="Planungsphase" hint="Leer lassen = unverändert">
          <input
            className="input"
            list="pli-phasen"
            value={phase}
            onChange={(e) => setPhase(e.target.value)}
            placeholder={gemeinsam('planungsphase') ? '' : 'unterschiedlich – bleibt'}
          />
          <datalist id="pli-phasen">
            {PLANUNGSPHASEN.map((p) => (
              <option key={p} value={p} />
            ))}
          </datalist>
        </Field>
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Eingang Soll                                                        */
/* ------------------------------------------------------------------ */

/** Verschiebung in Worten: „3 Arbeitstage nach hinten“. */
function verschiebungText(tage: number): string {
  const n = Math.abs(tage);
  return `${n} ${n === 1 ? 'Arbeitstag' : 'Arbeitstage'} ${tage > 0 ? 'nach hinten' : 'nach vorn'}`;
}

/**
 * „Eingang Soll …“: ein Datum für alle gewählten Einträge oder eine
 * Verschiebung um Arbeitstage (mit den freien Tagen des Projekts) – nur,
 * solange der erste Schritt ihres Planlaufs offen ist. Die Vorschau nennt je
 * Eintrag das neue Datum bzw. warum es bleibt (`eingangSollStand`), am
 * Planverzeichnis auch die mitlaufenden Pläne, die es übernehmen
 * (`plaeneMitEingangSoll`) – sie behalten ihres nicht, auch wenn sie mitgewählt sind.
 */
export function EingangSollDialog({
  project,
  ids,
  onClose,
  onFertig,
}: {
  project: Project;
  ids: ID[];
  onClose: () => void;
  onFertig: () => void;
}) {
  const { data, dokumenteEingangSoll } = useStore();
  const toast = useToast();
  const [art, setArt] = useState<'datum' | 'verschieben'>('datum');
  const [datum, setDatum] = useState('');
  const [tage, setTage] = useState('');
  const tageZahl = /^[+-]?\d+$/.test(tage.trim()) ? Number(tage.trim()) : 0;
  const aenderung: EingangSollAenderung | null =
    art === 'datum' ? (datum ? { art: 'datum', datum } : null) : tageZahl !== 0 ? { art: 'verschieben', tage: tageZahl } : null;
  // Ohne Angabe nur die Einträge, die in keinem Fall ein neues Eingang Soll erhalten
  const stand = eingangSollStand(data, ids, aenderung ?? { art: 'datum', datum: '' }, project.settings.feiertage);
  const neu = aenderung ? stand.filter((s) => s.neu && s.neu !== s.doc.eingangSoll) : [];
  /** Mitlaufende Pläne je Planverzeichnis, dessen Eingang Soll sich ändern lässt – sie übernehmen das neue. */
  const mitlaufende = new Map(stand.flatMap((s) => (s.grund ? [] : [[s.doc.id, plaeneMitEingangSoll(data.documents, s.doc)] as const])));
  const uebernehmenEs = new Set([...mitlaufende.values()].flat().map((d) => d.id));
  const bleiben = stand.filter((s) => s.grund && !uebernehmenEs.has(s.doc.id));
  const mitgewaehlt = mitVerzeichnisGewaehlt(data, ids);
  const herausgeloest = neu.filter((s) => mitgewaehlt.has(s.doc.id)).map((s) => s.doc);

  const uebernehmen = () => {
    if (!aenderung) {
      toast(art === 'datum' ? 'Bitte ein Datum angeben.' : 'Bitte die Zahl der Arbeitstage angeben.');
      return;
    }
    if (neu.length === 0) {
      toast('Nichts geändert.');
      return;
    }
    const n = dokumenteEingangSoll(ids, aenderung);
    toast(
      `Eingang Soll von ${n} ${n === 1 ? 'Eintrag' : 'Einträgen'} ${
        aenderung.art === 'datum' ? `auf ${formatDate(aenderung.datum)} gesetzt` : `um ${verschiebungText(aenderung.tage)} verschoben`
      } – Termine neu berechnet.`,
    );
    onFertig();
    onClose();
  };

  return (
    <Modal
      titel="Eingang Soll"
      sub={`${eintraege(gewaehlteEintraege(data, ids).length)} ausgewählt`}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Abbrechen
          </button>
          <button type="button" className="btn btn-primary" onClick={uebernehmen} disabled={neu.length === 0}>
            Übernehmen
          </button>
        </>
      }
    >
      <div className="stack" style={{ gap: 14 }}>
        <Segmented
          value={art}
          onChange={setArt}
          options={[
            { value: 'datum', label: 'Datum setzen' },
            { value: 'verschieben', label: 'Verschieben' },
          ]}
        />
        {art === 'datum' ? (
          <Field
            label="Neues Eingang Soll"
            hint={
              datum && datum < today()
                ? 'Das Datum liegt in der Vergangenheit – der erste Schritt wäre sofort überfällig.'
                : 'Soll-Termin des ersten Schritts – gilt für alle gewählten Einträge.'
            }
          >
            <TextInput value={datum} onChange={setDatum} type="date" autoFocus onKeyDown={beiEnter(uebernehmen)} />
          </Field>
        ) : (
          <Field label="Verschieben um Arbeitstage" hint="Positiv: später, negativ: früher – gezählt mit den freien Tagen des Projekts.">
            <TextInput
              value={tage}
              onChange={setTage}
              type="number"
              inputMode="numeric"
              placeholder="z.B. 5 oder -3"
              autoFocus
              onKeyDown={beiEnter(uebernehmen)}
            />
          </Field>
        )}
        <div className="small muted">
          Das Eingang Soll bestimmt nur den Termin des ersten Schritts – solange er offen ist. Die übrigen Termine
          rechnet der Planlauf danach neu.
        </div>
        {neu.length > 0 ? (
          <div className="stack" style={{ gap: 6 }}>
            <div className="small">
              <strong>{eintraege(neu.length)}</strong> {neu.length === 1 ? 'erhält' : 'erhalten'} ein neues Eingang Soll:
            </div>
            <ul className="pli-liste">
              {neu.slice(0, LISTE_GRENZE).map((s) => {
                const n = mitlaufende.get(s.doc.id)?.length ?? 0;
                return (
                  <li key={s.doc.id}>
                    {eintragName(s.doc)}: {s.doc.eingangSoll ? formatDate(s.doc.eingangSoll) : 'ohne'} → {formatDate(s.neu)}
                    {n > 0 ? ` – ${n === 1 ? '1 mitlaufender Plan übernimmt es' : `${n} mitlaufende Pläne übernehmen es`}` : ''}
                  </li>
                );
              })}
              {neu.length > LISTE_GRENZE ? <li>{eintraege(neu.length - LISTE_GRENZE)} mehr</li> : null}
            </ul>
            <HerausgeloestHinweis
              plaene={herausgeloest}
              folge={(einer) => `auch ${einer ? 'sein' : 'ihr'} Eingang Soll ändert sich. Soll es bleiben`}
            />
          </div>
        ) : null}
        {bleiben.length > 0 ? (
          <div className="stack" style={{ gap: 6 }}>
            <div className="small">
              <strong>{eintraege(bleiben.length)}</strong> {bleiben.length === 1 ? 'behält' : 'behalten'} {bleiben.length === 1 ? 'sein' : 'ihr'}{' '}
              Eingang Soll:
            </div>
            <ul className="pli-liste">
              {bleiben.slice(0, LISTE_GRENZE).map((s) => (
                <li key={s.doc.id}>
                  {eintragName(s.doc)} – {s.grund ? EINGANG_SOLL_GRUND[s.grund] : ''}
                </li>
              ))}
              {bleiben.length > LISTE_GRENZE ? <li>{eintraege(bleiben.length - LISTE_GRENZE)} mehr</li> : null}
            </ul>
          </div>
        ) : null}
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Planverzeichnis zuordnen                                            */
/* ------------------------------------------------------------------ */

/** Sonderwert der Verzeichniswahl: Einzelpläne ohne Planverzeichnis. */
const KEIN_VERZEICHNIS = '__einzelplan__';

/** Was die Zuordnung für die Pläne bedeutet – je Folge ein Satz (n Pläne …). */
const FOLGE_TEXT: Record<Exclude<VerzeichnisFolge, 'unveraendert'>, (n: number) => string> = {
  'behaelt-lauf': (n) => `${n === 1 ? 'behält seinen' : 'behalten ihren'} eigenen Planlauf`,
  'laeuft-mit': (n) => `${n === 1 ? 'läuft' : 'laufen'} im Planlauf des Verzeichnisses mit`,
  wartet: (n) => `${n === 1 ? 'läuft' : 'laufen'} im Planlauf des Verzeichnisses mit, sobald er startet`,
  'ohne-lauf': (n) =>
    `${n === 1 ? 'hat' : 'haben'} danach keinen Planlauf – starten Sie ihn im Eintrag (Bearbeiten in der Planliste)`,
};

/** Wie Pläne mit eigenem Planlauf in den Lauf eines gebündelten Verzeichnisses kommen – der Zusatz zu „behaelt-lauf“. */
const buendelnText = (n: number) =>
  ` – bündeln ${n === 1 ? 'lässt er' : 'lassen sie'} sich danach am Verzeichnis über „Pläne wieder bündeln …“`;

/**
 * „Planverzeichnis zuordnen …“: gewählte Pläne einem Planverzeichnis
 * unterordnen oder zu Einzelplänen machen (`verzeichnisZuordnen`) – mit
 * denselben Folgen wie im Eintragsdialog. Pläne mit eigenem Planlauf behalten
 * ihn; bei einem gebündelten Verzeichnis, dessen Planlauf nicht schon
 * abgeschlossen ist, nennt der Dialog den Weg, sie danach zu bündeln.
 * Planverzeichnisse der Auswahl bleiben unverändert.
 */
export function VerzeichnisZuordnenDialog({
  project,
  ids,
  onClose,
  onFertig,
}: {
  project: Project;
  ids: ID[];
  onClose: () => void;
  onFertig: () => void;
}) {
  const { data, dokumenteVerzeichnis } = useStore();
  const toast = useToast();
  const [ziel, setZiel] = useState('');
  const verzeichnisse = data.documents
    .filter((d) => d.projectId === project.id && d.kind === 'verzeichnis')
    .sort((a, b) => (a.nummer || a.titel).localeCompare(b.nummer || b.titel, 'de', { numeric: true }));
  const gewaehlt = gewaehlteEintraege(data, ids);
  const plaene = gewaehlt.filter((d) => d.kind === 'plan').length;
  const andere = gewaehlt.length - plaene;
  const verzeichnisId = ziel === KEIN_VERZEICHNIS ? null : ziel || undefined;
  const stand = verzeichnisId === undefined ? [] : verzeichnisStand(data, ids, verzeichnisId);
  const anzahl = (folge: VerzeichnisFolge) => stand.filter((s) => s.folge === folge).length;
  const zuzuordnen = stand.length - anzahl('unveraendert');
  const zielName = verzeichnisse.find((v) => v.id === verzeichnisId);
  // Der Weg zum Bündeln steht nur, wo es ihn danach gibt: Ist der Planlauf des Verzeichnisses abgeschlossen,
  // lassen sich keine Pläne mehr hineinbündeln – weder am Verzeichnis noch am Plan
  const buendelnNennen =
    zielName !== undefined &&
    verzeichnisGebuendelt(zielName) &&
    !abgeschlossenerVerzeichnislauf(zielName.id, data.runs);

  const zuordnen = () => {
    if (verzeichnisId === undefined) {
      toast('Bitte ein Planverzeichnis wählen.');
      return;
    }
    const ohneLauf = anzahl('ohne-lauf');
    const { geaendert, zustaendigkeit } = dokumenteVerzeichnis(ids, verzeichnisId);
    const satz = zielName
      ? `${plaeneText(geaendert)} „${zielName.titel}“ zugeordnet.`
      : `${plaeneText(geaendert)} ${geaendert === 1 ? 'ist jetzt Einzelplan' : 'sind jetzt Einzelpläne'}.`;
    toast(
      mitZustaendigkeitsText(
        ohneLauf > 0 ? `${satz} ${plaeneText(ohneLauf)} ohne Planlauf – zu starten im Eintrag.` : satz,
        zustaendigkeit,
      ),
    );
    onFertig();
    onClose();
  };

  return (
    <Modal
      titel="Planverzeichnis zuordnen"
      sub={`${eintraege(gewaehlt.length)} ausgewählt`}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Abbrechen
          </button>
          <button type="button" className="btn btn-primary" onClick={zuordnen} disabled={zuzuordnen === 0}>
            Zuordnen
          </button>
        </>
      }
    >
      <div className="stack" style={{ gap: 14 }}>
        <Field
          label="Planverzeichnis"
          hint={verzeichnisse.length === 0 ? 'Noch kein Planverzeichnis angelegt.' : 'Die Pläne folgen dem Planpaket des Verzeichnisses.'}
        >
          <Select
            value={ziel}
            onChange={setZiel}
            placeholder="– Planverzeichnis wählen –"
            options={[
              ...verzeichnisse.map((v) => ({
                value: v.id,
                label: `${eintragName(v)}${v.planlaufModus === 'einzeln' ? ' (Pläne einzeln)' : ''}`,
              })),
              { value: KEIN_VERZEICHNIS, label: '– Einzelpläne (ohne Planverzeichnis) –' },
            ]}
          />
        </Field>
        <div className="small muted">
          {plaene === 0
            ? 'Keine Pläne gewählt – nur Pläne lassen sich einem Planverzeichnis zuordnen.'
            : verzeichnisId === undefined
              ? `${plaeneText(plaene)} gewählt.`
              : zuzuordnen > 0
                ? `${plaeneText(zuzuordnen)} ${zuzuordnen === 1 ? 'wird' : 'werden'} zugeordnet.`
                : 'Nichts zuzuordnen.'}
          {andere > 0 ? ` ${andere === 1 ? 'Ein Planverzeichnis der Auswahl bleibt' : `${andere} Planverzeichnisse der Auswahl bleiben`} unverändert.` : ''}
        </div>
        {zuzuordnen > 0 ? (
          <ul className="pli-liste">
            {(['behaelt-lauf', 'laeuft-mit', 'wartet', 'ohne-lauf'] as const).map((folge) => {
              const n = anzahl(folge);
              return n > 0 ? (
                <li key={folge}>
                  {plaeneText(n)} {FOLGE_TEXT[folge](n)}
                  {folge === 'behaelt-lauf' && buendelnNennen ? buendelnText(n) : null}
                </li>
              ) : null;
            })}
            {anzahl('unveraendert') > 0 ? (
              <li>
                {plaeneText(anzahl('unveraendert'))} {anzahl('unveraendert') === 1 ? 'steht' : 'stehen'} schon dort
              </li>
            ) : null}
          </ul>
        ) : null}
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Neuer Index                                                         */
/* ------------------------------------------------------------------ */

/**
 * „Neuer Index …“ für die Auswahl: je Eintrag mit aktuellem eigenem Planlauf
 * ein neuer Index bzw. eine neue Ausgabe – vorgeschlagen ist der nächste
 * (`naechsterIndex`), leer lässt den Eintrag aus – und ein neuer Planlauf mit
 * denselben Schritten wie bisher, über `neuerIndexStarten` wie „Neuer Index …“
 * am Eintrag. Ein gemeinsames Eingang Soll gilt für alle; ohne Angabe behält
 * jeder Eintrag seins, solange es nicht zurückliegt. Unter einem gebündelten
 * Verzeichnis steht wie im Dialog am Eintrag je mitlaufendem Plan ein Feld
 * „Neuer Index“ (`plaene` an `neuerIndexStarten`; leer – die Vorgabe –: der
 * Index bleibt); herausgelöste Pläne außerhalb der Auswahl nennt er nur. Ein
 * herausgelöster Plan, der mit seinem Verzeichnis gewählt ist, beginnt leer
 * (`mitVerzeichnisGewaehlt`): Eine neue Ausgabe des Verzeichnisses bricht
 * seinen Planlauf nur ab, wenn jemand seinen neuen Index einträgt.
 */
export function NeuerIndexSammelDialog({
  ids,
  onClose,
  onFertig,
}: {
  ids: ID[];
  onClose: () => void;
  onFertig: () => void;
}) {
  const { data, inEinerAenderung } = useStore();
  const toast = useToast();
  const melden = useErfolgsmeldung();
  const hinweisId = useId();
  const { moeglich, ohneLauf } = indexStand(data, ids);
  const mitgewaehlt = mitVerzeichnisGewaehlt(data, ids);
  const [indizes, setIndizes] = useState<Record<ID, string>>(() =>
    Object.fromEntries(moeglich.map(({ doc }) => [doc.id, mitgewaehlt.has(doc.id) ? '' : naechsterIndex(doc.index)])),
  );
  // Pläne eines gewählten gebündelten Verzeichnisses: mitlaufende (neuer Index wählbar) und herausgelöste
  const plaeneVon = (doc: PlanDocument) =>
    doc.kind === 'verzeichnis'
      ? data.documents
          .filter((x) => x.kind === 'plan' && x.parentId === doc.id)
          .sort((a, b) => (a.nummer || a.titel).localeCompare(b.nummer || b.titel, 'de', { numeric: true }))
      : [];
  const mitlaufendeVon = (doc: PlanDocument) => plaeneVon(doc).filter((x) => !hatEigenenPlanlauf(x, data.documents));
  // Leer wie im Dialog am Eintrag: Das Kästchen eines Verzeichnisses wählt seine Pläne mit aus –
  // ein vorbelegter Index gäbe ihnen sonst schon beim bloßen Anhaken einen neuen
  const [planIndizes, setPlanIndizes] = useState<Record<ID, string>>({});
  const [eingangSoll, setEingangSoll] = useState('');
  const [grund, setGrund] = useState('');
  const neuerIndex = (doc: PlanDocument) => (indizes[doc.id] ?? '').trim();
  const zuStarten = moeglich.filter(({ doc }) => neuerIndex(doc));
  const laufend = zuStarten.some(({ run }) => run.status === 'laufend');
  const mitAusgabe = moeglich.some(({ doc }) => doc.kind === 'verzeichnis');
  // Gewählte mitlaufende Pläne, deren Verzeichnis keine neue Ausgabe erhält – nur sie nennt der Hinweis unten
  const neueAusgabe = new Set(zuStarten.filter(({ doc }) => doc.kind === 'verzeichnis').map(({ doc }) => doc.id));
  const mitlaufendAlle = ohneLauf.filter((d) => d.kind === 'plan' && !hatEigenenPlanlauf(d, data.documents));
  const mitlaufend = mitlaufendAlle.filter((d) => !d.parentId || !neueAusgabe.has(d.parentId)).length;
  const ohne = ohneLauf.length - mitlaufendAlle.length;
  const planName = (x: PlanDocument) => x.nummer || x.titel;
  const neuePlanIndizes = zuStarten
    .flatMap(({ doc }) => mitlaufendeVon(doc))
    .filter((x) => {
      const neu = (planIndizes[x.id] ?? '').trim();
      return neu && neu !== x.index.trim();
    }).length;

  const starten = () => {
    if (zuStarten.length === 0) {
      toast('Bitte mindestens einen neuen Index angeben.');
      return;
    }
    const gleich = zuStarten.find(({ doc }) => neuerIndex(doc) === doc.index.trim());
    if (gleich) {
      toast(
        `${indexWorte(gleich.doc).label} „${neuerIndex(gleich.doc)}“ gilt für „${eintragName(gleich.doc)}“ schon – bitte den neuen angeben.`,
      );
      return;
    }
    if (laufend && !grund.trim()) {
      toast('Bitte einen Grund angeben – laufende Planläufe werden abgebrochen.');
      return;
    }
    // Schritte vor dem Store erzeugen – dieselben für die Meldung und den Start
    const neu = zuStarten.map(({ doc, run }) => ({ doc, run, steps: schritteFuerNeuenLauf(run.steps, newId) }));
    const zustaendigkeit = zustaendigkeitNeuerLaeufe(
      data,
      neu.map(({ run, steps }) => ({ bisher: run, steps })),
    );
    const heute = today();
    let n = 0;
    // Eine Änderung für alle: Einzeln zog der Store je Eintrag sämtliche Planläufe nach
    inEinerAenderung(({ neuerIndexStarten }) => {
      for (const { doc, run, steps } of neu) {
        const id = neuerIndexStarten(run.id, {
          index: neuerIndex(doc),
          grund,
          // Ein vergangenes Eingang Soll machte den neuen Lauf sofort überfällig – wie im Dialog am Eintrag
          eingangSoll: eingangSoll || (doc.eingangSoll && doc.eingangSoll >= heute ? doc.eingangSoll : null),
          ablauf: { templateId: run.templateId, templateName: run.templateName, steps },
          // Neue Ausgabe: der Store nimmt nur die mitlaufenden Pläne dieses Verzeichnisses
          plaene: mitlaufendeVon(doc).length > 0 ? planIndizes : undefined,
        });
        if (id) n++;
      }
    });
    melden(
      mitZustaendigkeitsText(
        `${eintraege(n)} mit ${mitAusgabe ? 'neuem Index bzw. neuer Ausgabe' : 'neuem Index'} – ${
          n === 1 ? 'neuer Planlauf' : 'je ein neuer Planlauf'
        } gestartet${neuePlanIndizes > 0 ? ` – ${plaeneText(neuePlanIndizes)} mit neuem Index` : ''}.`,
        zustaendigkeit,
      ),
    );
    onFertig();
    onClose();
  };

  return (
    <Modal
      titel="Neuer Index"
      sub={`${eintraege(gewaehlteEintraege(data, ids).length)} ausgewählt`}
      onClose={onClose}
      // Wie „Neuer Index“ am Eintrag: Ein Klick daneben verwirft die Eingaben nicht
      klickDanebenSchliesst={false}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Abbrechen
          </button>
          <button type="button" className="btn btn-primary" onClick={starten} disabled={zuStarten.length === 0}>
            {zuStarten.length > 1 ? `${laeufeText(zuStarten.length)} starten` : 'Neuen Planlauf starten'}
          </button>
        </>
      }
    >
      <div className="stack" style={{ gap: 14 }}>
        {moeglich.length > 0 ? (
          <>
            <Callout icon="i">
              Laufende Planläufe werden abgebrochen (neuer Index) und bleiben zum Nachschlagen erhalten; abgeschlossene
              bleiben mit ihrem Ist und erhalten den Vermerk „ersetzt durch …“. Jeder neue Planlauf beginnt mit denselben
              Schritten wie bisher von vorn – einen anderen Workflow wählen Sie über{' '}
              {mitAusgabe ? '„Neuer Index …“ bzw. „Neue Ausgabe …“' : '„Neuer Index …“'} am Eintrag.
            </Callout>
            <Field label={`Neuer Index je Eintrag (${moeglich.length})`} hint="Leer: kein neuer Index für diesen Eintrag.">
              <div className="divide-y divide-linie rounded-2xl bg-flaeche px-4">
                {moeglich.map(({ doc, run }) => {
                  const mitlaufende = mitlaufendeVon(doc);
                  const verzeichnis = mitgewaehlt.has(doc.id) ? data.documents.find((x) => x.id === doc.parentId) : undefined;
                  const herausgeloest = plaeneVon(doc).filter(
                    (x) => hatEigenenPlanlauf(x, data.documents) && !moeglich.some((m) => m.doc.id === x.id),
                  );
                  return (
                    <div key={doc.id} className="py-2">
                      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                        <div className="min-w-0 flex-1">
                          <div className="font-medium [overflow-wrap:anywhere]">{eintragName(doc)}</div>
                          <div className="text-[12.5px] text-zweitrangig">
                            {indexWorte(doc).label} {doc.index.trim() || 'ohne'} ·{' '}
                            {run.status === 'laufend' ? 'Planlauf läuft' : 'Planlauf abgeschlossen'}
                          </div>
                        </div>
                        {/* text-tinte: der getippte Index in Schriftfarbe – sonst erbte das Feld das Grau von `.field label` */}
                        <label className="flex items-center gap-2 text-[12.5px] text-tinte">
                          <span className="text-gedaempft">{indexWorte(doc).neu}</span>
                          <TextInput
                            value={indizes[doc.id] ?? ''}
                            onChange={(v) => setIndizes((alt) => ({ ...alt, [doc.id]: v }))}
                            // Beim herausgelösten Plan der mögliche nächste Index – nur als grauer Hinweis, er gilt nicht
                            placeholder={
                              doc.kind === 'verzeichnis' ? 'z.B. 03' : `z.B. ${(verzeichnis && naechsterIndex(doc.index)) || 'D'}`
                            }
                            aria-label={`${indexWorte(doc).neu} für ${eintragName(doc)}`}
                            aria-describedby={verzeichnis ? `${hinweisId}-${doc.id}` : undefined}
                            onKeyDown={beiEnter(starten)}
                            style={{ width: 96 }}
                          />
                        </label>
                      </div>
                      {verzeichnis ? (
                        <div id={`${hinweisId}-${doc.id}`} className="mt-1 text-[12.5px] text-zweitrangig [overflow-wrap:anywhere]">
                          Aus {planName(verzeichnis)} herausgelöst – Index und Planlauf bleiben, solange Sie hier nichts eintragen.
                        </div>
                      ) : null}
                      {mitlaufende.length > 0 && neuerIndex(doc) ? (
                        <div className="mt-2 border-l-2 border-linie-stark pl-3">
                          <div className="text-[12.5px] text-gedaempft">
                            Pläne der Ausgabe – laufen im Planlauf des Verzeichnisses mit; Neuer Index leer: Der Index des
                            Plans bleibt.
                          </div>
                          {mitlaufende.map((x) => (
                            <div key={x.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-1">
                              <div className="min-w-0 flex-1 text-[13px] [overflow-wrap:anywhere]">
                                {planName(x)}
                                <span className="text-zweitrangig"> · Index {x.index.trim() || 'ohne'}</span>
                              </div>
                              <label className="flex items-center gap-2 text-[12.5px] text-tinte">
                                <span className="text-gedaempft">Neuer Index</span>
                                <TextInput
                                  value={planIndizes[x.id] ?? ''}
                                  onChange={(v) => setPlanIndizes((alt) => ({ ...alt, [x.id]: v }))}
                                  vorschlag={x.index.trim() || undefined}
                                  placeholder={x.index.trim() ? undefined : 'ohne'}
                                  aria-label={`Neuer Index für ${planName(x)}`}
                                  onKeyDown={beiEnter(starten)}
                                  style={{ width: 96 }}
                                />
                              </label>
                            </div>
                          ))}
                        </div>
                      ) : null}
                      {herausgeloest.length > 0 && neuerIndex(doc) ? (
                        <div className="mt-1 text-[12.5px] text-zweitrangig [overflow-wrap:anywhere]">
                          Mit eigenem Planlauf herausgelöst:{' '}
                          {herausgeloest
                            .map((x) => `${planName(x)} (${x.index.trim() ? `Index ${x.index.trim()}` : 'ohne Index'})`)
                            .join(', ')}{' '}
                          – ihren neuen Index erfassen Sie einzeln.
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </Field>
            <Field
              label="Eingang Soll der neuen Planläufe"
              hint={
                eingangSoll && eingangSoll < today()
                  ? 'Das Datum liegt in der Vergangenheit – der erste Schritt wäre sofort überfällig.'
                  : 'Gilt für alle – leer: Jeder Eintrag behält sein Eingang Soll, solange es nicht zurückliegt (sonst Termine ab heute).'
              }
            >
              <TextInput value={eingangSoll} onChange={setEingangSoll} type="date" />
            </Field>
            <Field
              label={laufend ? 'Grund des Abbruchs' : 'Anlass der Änderung'}
              hint={
                laufend
                  ? 'Pflicht – steht an den bisherigen und den neuen Planläufen'
                  : 'optional – steht an den bisherigen und den neuen Planläufen'
              }
            >
              <TextArea
                value={grund}
                onChange={setGrund}
                rows={2}
                placeholder={laufend ? 'z.B. Planinhalt geändert, Neuvorlage erforderlich' : 'z.B. Planänderung nach Genehmigung'}
              />
            </Field>
          </>
        ) : null}
        {mitlaufend > 0 || ohne > 0 || moeglich.length === 0 ? (
          <div className="small muted">
            {moeglich.length === 0 ? 'Keiner der gewählten Einträge hat einen eigenen aktuellen Planlauf. ' : ''}
            {mitlaufend > 0
              ? `${plaeneText(mitlaufend)} ${mitlaufend === 1 ? 'läuft' : 'laufen'} im Planlauf ${
                  mitlaufend === 1 ? 'seines' : 'ihres'
                } Verzeichnisses mit – ${mitlaufend === 1 ? 'seinen' : 'ihren'} Index setzen Sie mit der neuen Ausgabe des Verzeichnisses. `
              : ''}
            {ohne > 0
              ? `${eintraege(ohne)} ohne eigenen aktuellen Planlauf – den Index ändern Sie dort im Eintrag.`
              : ''}
          </div>
        ) : null}
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Workflow ändern                                                     */
/* ------------------------------------------------------------------ */

/**
 * „Workflow ändern …“ für die Auswahl: Die laufenden Planläufe der gewählten
 * Einträge beginnen mit einem anderen Workflow von vorn – auf Wunsch mit den
 * erledigten Schritten gleicher Bezeichnung und Funktion
 * (`erledigteUebernehmen`) – über `planlaufNeuStarten` wie „Workflow ändern
 * und neu starten“ im Planlauf; die bisherigen enden als „neu gestartet“.
 * Läufe, die schon mit dem gewählten Workflow laufen (`nachWorkflow`), bleiben,
 * wie sie sind; der Dialog nennt ihre Zahl. „Auch diese neu starten“ nimmt sie
 * mit, etwa für eine geänderte Fassung des Workflows – die Wahl gilt nur für
 * den gerade gewählten. Liste, Knopf, Hinweise und Meldung zählen allein, was
 * neu startet.
 * Jeder neue Lauf behält den Start des bisherigen, das Eingang Soll der
 * Einträge bleibt – auch ein zurückliegendes (der Dialog nennt, wie viele
 * Einträge ihren ersten Schritt dann sofort überfällig hätten). Schritte für
 * einen einzelnen Lauf anpassen lässt sich nur im Planlauf selbst.
 */
export function WorkflowAendernDialog({
  project,
  ids,
  onClose,
  onFertig,
}: {
  project: Project;
  ids: ID[];
  onClose: () => void;
  onFertig: () => void;
}) {
  const { data, inEinerAenderung } = useStore();
  const toast = useToast();
  const melden = useErfolgsmeldung();
  const gleicheId = useId();
  const { moeglich, abgeschlossen, ohneLauf } = neustartStand(data, ids);
  const vorlagen = data.templates.filter((t) => t.projectId === null || t.projectId === project.id);
  const kontakte = data.contacts.filter((c) => c.projectId === project.id);
  const rollen = data.roles.filter((r) => r.projectId === project.id);
  const [templateId, setTemplateId] = useState('');
  /** Auch Läufe neu starten, die schon mit dem gewählten Workflow laufen. */
  const [auchGleiche, setAuchGleiche] = useState(false);
  const [uebernehmen, setUebernehmen] = useState(false);
  const [grund, setGrund] = useState('');
  const vorlage = vorlagen.find((t) => t.id === templateId);
  const { wechselnd, gleich } = nachWorkflow(moeglich, vorlage?.id ?? '');
  /** Die Läufe, die neu starten – ohne gewählten Workflow alle laufenden. */
  const zuStarten = auchGleiche ? moeglich : wechselnd;
  const einerGleich = gleich.length === 1;
  const gleicheText =
    gleich.length < moeglich.length
      ? laeufeText(gleich.length)
      : einerGleich
        ? 'Der Planlauf'
        : gleich.length === 2
          ? 'Beide Planläufe'
          : `Alle ${laeufeText(gleich.length)}`;
  const mitgewaehlt = mitVerzeichnisGewaehlt(data, ids);
  const herausgeloest = vorlage ? zuStarten.filter(({ doc }) => mitgewaehlt.has(doc.id)).map(({ doc }) => doc) : [];
  /** Der bisherige Workflow eines Laufs – heißt er wie der gewählte, sagt ein Zusatz, welcher es ist. */
  const bisherText = (run: PlanRun) => {
    if (!vorlage || run.templateId === vorlage.id || run.templateName !== vorlage.name) return `„${run.templateName}“`;
    const alt = data.templates.find((t) => t.id === run.templateId);
    return `„${run.templateName}“ (${alt ? (alt.projectId ? 'Projektvariante' : 'übergreifend') : 'gelöscht'})`;
  };
  const mitlaufend = ohneLauf.filter((d) => d.kind === 'plan' && !hatEigenenPlanlauf(d, data.documents)).length;
  const ohne = ohneLauf.length - mitlaufend;

  /** Schritte der neuen Läufe – Kennungen vor dem Store erzeugt, dieselben für Meldung und Start. */
  const neueLaeufe = () =>
    vorlage
      ? zuStarten.map(({ doc, run }) => {
          const schritte = laufSchritteAusVorlage(
            vorlage,
            vorlagenSchritte(vorlage, newId),
            (rolle) => kontaktFuerRolleUndGewerk(kontakte, rollen, rolle, doc.gewerk),
            () => newId('rs'),
          );
          return { doc, run, steps: uebernehmen ? erledigteUebernehmen(run.steps, schritte) : schritte };
        })
      : [];
  // Das Eingang Soll bleibt: Beginnt ein Lauf von vorn, machte ein zurückliegendes den ersten Schritt sofort überfällig
  const heute = today();
  const vergangen = neueLaeufe().filter(
    ({ doc, steps }) => doc.eingangSoll && doc.eingangSoll < heute && ersterSchrittOffen({ steps }),
  ).length;

  const starten = () => {
    if (!vorlage) {
      toast('Bitte einen Workflow wählen.');
      return;
    }
    if (vorlage.steps.length === 0) {
      toast(`Der Workflow „${vorlage.name}“ hat keine Schritte.`);
      return;
    }
    // Die Eingabetaste im Feld „Grund“ kommt auch bei gesperrtem Knopf hierher
    if (zuStarten.length === 0) {
      toast(`${gleicheText} ${einerGleich ? 'läuft' : 'laufen'} schon mit „${vorlage.name}“.`);
      return;
    }
    const neu = neueLaeufe();
    const zustaendigkeit = zustaendigkeitNeuerLaeufe(
      data,
      neu.map(({ run, steps }) => ({ bisher: run, steps })),
    );
    let n = 0;
    let uebernommen = 0;
    // Eine Änderung für alle – wie bei „Neuer Index …“
    inEinerAenderung(({ planlaufNeuStarten }) => {
      for (const { run, steps } of neu) {
        const id = planlaufNeuStarten(run.id, {
          templateId: vorlage.id,
          templateName: vorlage.name,
          steps,
          grund,
        });
        if (!id) continue;
        n++;
        uebernommen += steps.filter(istErledigt).length;
      }
    });
    melden(
      mitZustaendigkeitsText(
        `${laeufeText(n)} mit Workflow „${vorlage.name}“ neu gestartet${
          uebernehmen ? ` – ${uebernommen} erledigte ${uebernommen === 1 ? 'Schritt' : 'Schritte'} übernommen` : ''
        }.`,
        zustaendigkeit,
      ),
    );
    onFertig();
    onClose();
  };

  return (
    <Modal
      titel="Workflow ändern"
      sub={`${eintraege(gewaehlteEintraege(data, ids).length)} ausgewählt`}
      onClose={onClose}
      // Wie „Workflow ändern und neu starten“ im Planlauf: Ein Klick daneben verwirft Wahl und Grund nicht
      klickDanebenSchliesst={false}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Abbrechen
          </button>
          <button type="button" className="btn btn-primary" onClick={starten} disabled={!vorlage || zuStarten.length === 0}>
            {vorlage && moeglich.length > 1 && zuStarten.length > 0 ? `${laeufeText(zuStarten.length)} neu starten` : 'Neu starten'}
          </button>
        </>
      }
    >
      <div className="stack" style={{ gap: 14 }}>
        {moeglich.length > 0 ? (
          <>
            <Callout ton="warn" icon="!">
              {gleich.length > 0 && !auchGleiche ? 'Planläufe, die den Workflow wechseln, beginnen' : 'Die Planläufe beginnen'}{' '}
              {uebernehmen
                ? 'mit dem gewählten Workflow neu; erledigte Schritte gleicher Bezeichnung und Funktion werden übernommen – ab dem ersten Schritt ohne Gegenstück geht es weiter.'
                : 'mit dem gewählten Workflow von vorn – alle Schritte starten neu.'}{' '}
              Die bisherigen Läufe bleiben zum Nachschlagen erhalten. Schritte für einen einzelnen Planlauf passen Sie im
              Planlauf an („Workflow ändern und neu starten“). {VERZUG_NACH_NEUSTART}
            </Callout>
            <Field label="Workflow" hint={vorlage?.beschreibung || undefined}>
              <Select
                value={templateId}
                onChange={(id) => {
                  setTemplateId(id);
                  setAuchGleiche(false);
                }}
                placeholder="– Workflow wählen –"
                options={workflowOptionen(vorlagen)}
              />
            </Field>
            {zuStarten.length > 0 ? (
              <div className="stack" style={{ gap: 6 }}>
                <div className="small">
                  {vorlage ? (
                    <>
                      <strong>{laeufeText(zuStarten.length)}</strong> {zuStarten.length === 1 ? 'beginnt' : 'beginnen'} neu:
                    </>
                  ) : (
                    'Laufende Planläufe der Auswahl:'
                  )}
                </div>
                <ul className="pli-liste">
                  {zuStarten.slice(0, LISTE_GRENZE).map(({ doc, run }) => (
                    <li key={run.id}>
                      {eintragName(doc)} – bisher {bisherText(run)} ({run.steps.filter(istErledigt).length} von{' '}
                      {run.steps.length} Schritten erledigt)
                    </li>
                  ))}
                  {zuStarten.length > LISTE_GRENZE ? <li>{laeufeText(zuStarten.length - LISTE_GRENZE)} mehr</li> : null}
                </ul>
                <HerausgeloestHinweis
                  plaene={herausgeloest}
                  folge={(einer) =>
                    einer
                      ? 'auch sein eigener Planlauf beginnt neu. Soll er weiterlaufen'
                      : 'auch ihre eigenen Planläufe beginnen neu. Sollen sie weiterlaufen'
                  }
                />
              </div>
            ) : null}
            {gleich.length > 0 ? (
              <div className="field">
                <div className="small" id={gleicheId}>
                  <strong>{gleicheText}</strong> {einerGleich ? 'läuft' : 'laufen'} schon mit diesem Workflow –{' '}
                  {auchGleiche
                    ? `${einerGleich ? 'er beginnt' : 'sie beginnen'} trotzdem neu.`
                    : einerGleich
                      ? 'er bleibt, wie er ist.'
                      : 'sie bleiben, wie sie sind.'}
                </div>
                <label className="checkbox">
                  <input
                    type="checkbox"
                    checked={auchGleiche}
                    onChange={(e) => setAuchGleiche(e.target.checked)}
                    aria-describedby={gleicheId}
                  />
                  {einerGleich ? 'Auch diesen neu starten' : 'Auch diese neu starten'}
                </label>
                <span className="hint">Zum Beispiel, um eine geänderte Fassung des Workflows zu übernehmen.</span>
              </div>
            ) : null}
            <Field
              label="Erledigte Schritte übernehmen"
              hint="Entlang des neuen Ablaufs ab Beginn, solange der bisherige Lauf einen erledigten Schritt gleicher Bezeichnung und Funktion hat – mit Ist, Eingang, Antwort und Nachweis."
            >
              <label className="checkbox">
                <input type="checkbox" checked={uebernehmen} onChange={(e) => setUebernehmen(e.target.checked)} />
                Erledigte Schritte übernehmen
              </label>
            </Field>
            {vergangen > 0 ? (
              <p className="small muted">
                {`Bei ${vergangen === 1 ? '1 Eintrag' : `${vergangen} Einträgen`} liegt das Eingang Soll in der Vergangenheit – der erste Schritt wäre sofort überfällig.`}
              </p>
            ) : null}
            <Field label="Grund" hint="optional – steht an den bisherigen und den neuen Planläufen">
              <TextInput value={grund} onChange={setGrund} placeholder="z.B. Prüfstatik erforderlich" onKeyDown={beiEnter(starten)} />
            </Field>
          </>
        ) : null}
        {abgeschlossen.length > 0 || mitlaufend > 0 || ohne > 0 || moeglich.length === 0 ? (
          <div className="small muted">
            {moeglich.length === 0 ? 'Keiner der gewählten Einträge hat einen laufenden eigenen Planlauf. ' : ''}
            {abgeschlossen.length > 0
              ? `${eintraege(abgeschlossen.length)} mit abgeschlossenem Planlauf – für einen neuen Durchlauf „Neuer Index …“. `
              : ''}
            {mitlaufend > 0
              ? `${plaeneText(mitlaufend)} ${mitlaufend === 1 ? 'läuft' : 'laufen'} im Planlauf ${
                  mitlaufend === 1 ? 'seines' : 'ihres'
                } Verzeichnisses mit – maßgeblich ist dessen Workflow. `
              : ''}
            {ohne > 0 ? `${eintraege(ohne)} ohne eigenen aktuellen Planlauf.` : ''}
          </div>
        ) : null}
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Planläufe abbrechen                                                 */
/* ------------------------------------------------------------------ */

/**
 * „Planläufe abbrechen …“ für die Auswahl: Die laufenden eigenen Planläufe der
 * gewählten Einträge (istAktuellerLauf, `neustartStand`) enden ersatzlos – mit
 * einem Grund für alle, in einem Schritt (`laeufeAbbrechen`) und mit derselben
 * Wirkung wie „Planlauf abbrechen“ im Planlauf. Ein gebündeltes Verzeichnis
 * bricht seinen Lauf ab, seine mitlaufenden Pläne zählen nicht eigens;
 * abgeschlossene Läufe und Einträge ohne eigenen Lauf bleiben, wie sie sind.
 */
export function LaeufeAbbrechenDialog({
  ids,
  onClose,
  onFertig,
}: {
  ids: ID[];
  onClose: () => void;
  onFertig: () => void;
}) {
  const { data, laeufeAbbrechen } = useStore();
  const toast = useToast();
  const { moeglich, abgeschlossen, ohneLauf } = neustartStand(data, ids);
  const [grund, setGrund] = useState('');
  const mitgewaehlt = mitVerzeichnisGewaehlt(data, ids);
  const herausgeloest = moeglich.filter(({ doc }) => mitgewaehlt.has(doc.id)).map(({ doc }) => doc);
  const mitlaufend = ohneLauf.filter((d) => d.kind === 'plan' && !hatEigenenPlanlauf(d, data.documents)).length;
  const ohne = ohneLauf.length - mitlaufend;

  const abbrechen = () => {
    if (!grund.trim()) {
      toast('Bitte einen Grund angeben.');
      return;
    }
    const n = laeufeAbbrechen(
      moeglich.map(({ run }) => run.id),
      grund,
    );
    toast(`${laeufeText(n)} abgebrochen – ${n === 1 ? 'er bleibt' : 'sie bleiben'} in der Projektansicht sichtbar.`);
    onFertig();
    onClose();
  };

  return (
    <Modal
      titel="Planläufe abbrechen"
      sub={`${eintraege(gewaehlteEintraege(data, ids).length)} ausgewählt`}
      onClose={onClose}
      // Wie „Planlauf abbrechen“ im Planlauf: Ein Klick daneben verwirft den getippten Grund nicht
      klickDanebenSchliesst={false}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Zurück
          </button>
          <button
            type="button"
            className="btn btn-primary btn-rot"
            onClick={abbrechen}
            disabled={moeglich.length === 0}
          >
            {moeglich.length > 1 ? `${laeufeText(moeglich.length)} abbrechen` : 'Planlauf abbrechen'}
          </button>
        </>
      }
    >
      <div className="stack" style={{ gap: 14 }}>
        {moeglich.length > 0 ? (
          <>
            <Callout icon="i">
              {moeglich.length === 1
                ? 'Der Planlauf endet ersatzlos – der Eintrag wird nicht weiterverfolgt. Der Lauf bleibt im Reiter „Planläufe“ ausgegraut sichtbar; in Übersicht und Fristen erscheint er nicht mehr.'
                : 'Die Planläufe enden ersatzlos – die Einträge werden nicht weiterverfolgt. Die Läufe bleiben im Reiter „Planläufe“ ausgegraut sichtbar; in Übersicht und Fristen erscheinen sie nicht mehr.'}
            </Callout>
            <ul className="pli-liste">
              {moeglich.slice(0, LISTE_GRENZE).map(({ doc, run }) => (
                <li key={run.id}>
                  {eintragName(doc)} – „{run.name}“ ({run.steps.filter(istErledigt).length} von {run.steps.length}{' '}
                  Schritten erledigt)
                </li>
              ))}
              {moeglich.length > LISTE_GRENZE ? <li>{laeufeText(moeglich.length - LISTE_GRENZE)} mehr</li> : null}
            </ul>
            <HerausgeloestHinweis
              plaene={herausgeloest}
              folge={(einer) =>
                einer
                  ? 'auch sein eigener Planlauf endet. Soll er weiterlaufen'
                  : 'auch ihre eigenen Planläufe enden. Sollen sie weiterlaufen'
              }
            />
            <Field label="Grund des Abbruchs" hint="Pflicht – steht an jedem Planlauf und in der Langfassung des Exports">
              <TextArea
                value={grund}
                onChange={setGrund}
                rows={3}
                autoFocus
                placeholder="z.B. Planpaket entfällt, Leistung neu beauftragt"
              />
            </Field>
          </>
        ) : null}
        {abgeschlossen.length > 0 || mitlaufend > 0 || ohne > 0 || moeglich.length === 0 ? (
          <div className="small muted">
            {moeglich.length === 0 ? 'Keiner der gewählten Einträge hat einen laufenden eigenen Planlauf. ' : ''}
            {abgeschlossen.length > 0 ? `${eintraege(abgeschlossen.length)} mit abgeschlossenem Planlauf. ` : ''}
            {mitlaufend > 0
              ? `${plaeneText(mitlaufend)} ${mitlaufend === 1 ? 'läuft' : 'laufen'} im Planlauf ${
                  mitlaufend === 1 ? 'seines' : 'ihres'
                } Verzeichnisses mit – maßgeblich ist dessen Planlauf. `
              : ''}
            {ohne > 0 ? `${eintraege(ohne)} ohne eigenen aktuellen Planlauf.` : ''}
          </div>
        ) : null}
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Löschen                                                             */
/* ------------------------------------------------------------------ */

/** Lauf mit Nachweisdaten: Ist-Daten, frühere Durchläufe, Erinnerungen oder Protokoll über den Start hinaus. */
export function hatNachweisdaten(r: PlanRun): boolean {
  return (
    r.protokoll.length > 1 ||
    r.steps.some((s) => s.istDatum || s.historie.length > 0 || s.erinnerungen.length > 0)
  );
}

/**
 * Hinweis unter der Rückfrage: Im Bestand bleibt nur ein Löschvermerk. Hat
 * ein laufender Lauf schon Ist-Daten bzw. Protokoll, bietet er an, ihn
 * stattdessen ersatzlos abzubrechen – der Nachweis bleibt dann erhalten.
 */
function LoeschHinweis({
  mitDaten,
  sicherung,
  abbrechen,
}: {
  mitDaten: boolean;
  sicherung: boolean;
  abbrechen?: () => void;
}) {
  return (
    <Callout ton={mitDaten ? 'warn' : ''} icon={mitDaten ? '!' : 'i'}>
      <div>
        Im Bestand bleibt nur ein Löschvermerk.
        {sicherung ? ' Wer die Planläufe noch braucht, lädt vorher eine Sicherung herunter.' : ''}
        {abbrechen
          ? ' Wer den Nachweis behalten will, bricht den laufenden Planlauf stattdessen ersatzlos ab – er bleibt dann ausgegraut sichtbar.'
          : ''}
      </div>
      {abbrechen ? (
        <button type="button" className="btn btn-sm btn-outline" style={{ marginTop: 8 }} onClick={abbrechen}>
          Stattdessen ersatzlos abbrechen …
        </button>
      ) : null}
    </Callout>
  );
}

export function EintraegeLoeschenDialog({
  ids,
  onClose,
  onFertig,
  onAbbrechenStatt,
}: {
  ids: ID[];
  onClose: () => void;
  onFertig: () => void;
  /**
   * Bietet für einen laufenden Lauf mit Ist-Daten bzw. Protokoll an, ihn statt
   * zu löschen ersatzlos abzubrechen (der Dialog schließt vorher).
   */
  onAbbrechenStatt?: (run: PlanRun) => void;
}) {
  const { data, dokumenteLoeschen } = useStore();
  const toast = useToast();
  const docs = eintraegeVon(data, ids);
  const einzeln = docs.length === 1;
  const weg = new Set(docs.map((d) => d.id));
  const verzeichnisse = docs.filter((d) => d.kind === 'verzeichnis');
  const plaene = docs.filter((d) => d.kind === 'plan');
  // Pläne gewählter Verzeichnisse stehen beim Verzeichnis, die übrigen für sich
  const einzelnGewaehlt = plaene.filter((p) => !(p.parentId && weg.has(p.parentId)));
  const laeufe = data.runs.filter((r) => weg.has(r.documentId));
  const mitDaten = laeufe.filter(hatNachweisdaten).length;
  /** Laufender Lauf mit Nachweisdaten – ließe sich statt zu löschen ersatzlos abbrechen. */
  const abbrechbar = onAbbrechenStatt ? laeufe.find((r) => r.status === 'laufend' && hatNachweisdaten(r)) : undefined;
  /** Pläne gelöschter Verzeichnisse, die selbst bleiben – sie werden Einzelpläne. */
  const einzelplaene = data.documents.filter(
    (d) => d.kind === 'plan' && d.parentId !== null && weg.has(d.parentId) && !weg.has(d.id),
  );
  /** Davon laufen im Lauf des Verzeichnisses mit – sie erhalten dessen Stand in einem eigenen Planlauf. */
  const mitUebernahme = einzelplaene.filter(
    (p) =>
      !hatEigenenPlanlauf(p, data.documents) &&
      !data.runs.some((r) => r.documentId === p.id && istAktuellerLauf(r)) &&
      data.runs.some((r) => r.documentId === p.parentId && istAktuellerLauf(r)),
  ).length;

  /** Planverzeichnis samt Angabe, ob seine Pläne mitgehen. */
  const verzeichnisText = (v: PlanDocument) => {
    const alle = data.documents.filter((d) => d.kind === 'plan' && d.parentId === v.id);
    const mit = alle.filter((d) => weg.has(d.id)).length;
    const zusatz =
      alle.length === 0
        ? 'ohne Pläne'
        : mit === alle.length
          ? `mit ${alle.length === 1 ? 'seinem Plan' : `allen ${alle.length} Plänen`}`
          : mit === 0
            ? `ohne ${alle.length === 1 ? 'seinen Plan' : `seine ${alle.length} Pläne`}`
            : `mit ${mit} von ${alle.length} Plänen`;
    return `Planverzeichnis „${v.nummer ? `${v.nummer} · ` : ''}${v.titel}“ – ${zusatz}`;
  };

  const loeschen = () => {
    dokumenteLoeschen(ids);
    toast(einzeln ? 'Eintrag gelöscht.' : `${eintraege(docs.length)} gelöscht.`);
    onFertig();
    onClose();
  };

  const sichern = () => {
    exportiereDaten(data);
    toast('Sicherung heruntergeladen.');
  };

  const GRENZE = 6;

  return (
    <Modal
      titel={einzeln ? `${DOCUMENT_KIND_LABEL[docs[0].kind]} löschen?` : `${eintraege(docs.length)} löschen?`}
      sub={
        einzeln
          ? 'Der Eintrag und seine Planläufe werden aus dem Bestand entfernt'
          : 'Einträge und ihre Planläufe werden aus dem Bestand entfernt'
      }
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-outline" onClick={sichern}>
            <Icon name="export" size={14} /> Sicherung vorher herunterladen
          </button>
          <span className="spacer" />
          <button type="button" className="btn" onClick={onClose}>
            Abbrechen
          </button>
          <button type="button" className="btn btn-primary btn-rot" onClick={loeschen} disabled={docs.length === 0}>
            <Icon name="loeschen" size={14} /> {einzeln ? 'Löschen' : `${eintraege(docs.length)} löschen`}
          </button>
        </>
      }
    >
      <div className="stack" style={{ gap: 12 }}>
        <ul className="pli-liste">
          {verzeichnisse.slice(0, GRENZE).map((v) => (
            <li key={v.id}>{verzeichnisText(v)}</li>
          ))}
          {verzeichnisse.length > GRENZE ? <li>{verzeichnisse.length - GRENZE} weitere Planverzeichnisse</li> : null}
          {einzelnGewaehlt.slice(0, GRENZE).map((p) => (
            <li key={p.id}>
              {DOCUMENT_KIND_LABEL[p.kind]} „{p.nummer ? `${p.nummer} · ` : ''}
              {p.titel}“
            </li>
          ))}
          {einzelnGewaehlt.length > GRENZE ? <li>{plaeneText(einzelnGewaehlt.length - GRENZE)} mehr</li> : null}
        </ul>
        <div className="small">
          {laeufe.length === 0 ? (
            'Keine Planläufe betroffen.'
          ) : (
            <>
              <strong>{laeufeText(laeufe.length)}</strong> {laeufe.length === 1 ? 'wird' : 'werden'} mit gelöscht
              {mitDaten > 0 && laeufe.length === 1 ? (
                <>
                  {' '}
                  – er enthält <strong>erfasste Ist-Daten bzw. Protokoll</strong>, dieser Nachweis geht verloren
                </>
              ) : mitDaten > 0 ? (
                <>
                  , davon <strong>{mitDaten}</strong> mit erfassten Ist-Daten bzw. Protokoll – dieser Nachweis geht
                  verloren
                </>
              ) : null}
              .
            </>
          )}
        </div>
        {einzelplaene.length > 0 ? (
          <div className="small">
            <strong>{plaeneText(einzelplaene.length)}</strong> {einzelplaene.length === 1 ? 'wird Einzelplan' : 'werden Einzelpläne'}{' '}
            (ohne Planverzeichnis)
            {mitUebernahme > 0
              ? `; ${mitUebernahme === 1 ? 'einer läuft' : `${mitUebernahme} laufen`} im Planlauf des Verzeichnisses mit und ${
                  mitUebernahme === 1 ? 'erhält' : 'erhalten'
                } dessen Stand in einem eigenen Planlauf`
              : ''}
            .
          </div>
        ) : null}
        <LoeschHinweis
          mitDaten={mitDaten > 0}
          sicherung
          abbrechen={
            abbrechbar && onAbbrechenStatt
              ? () => {
                  onClose();
                  onAbbrechenStatt(abbrechbar);
                }
              : undefined
          }
        />
      </div>
    </Modal>
  );
}

/**
 * „Lauf löschen“ im Planlauf: dieselbe Rückfrage wie beim Löschen von
 * Einträgen – mit Warnung, wenn der Lauf Ist-Daten bzw. Protokoll hat, und
 * für einen laufenden Lauf mit dem Angebot, ihn stattdessen ersatzlos
 * abzubrechen. Der Eintrag bleibt in der Planliste.
 */
export function LaufLoeschenDialog({
  run,
  onClose,
  onGeloescht,
  onAbbrechenStatt,
}: {
  run: PlanRun;
  onClose: () => void;
  /** Nach dem Löschen – etwa zurück zur Liste der Planläufe. */
  onGeloescht: () => void;
  /** Bricht den Lauf statt zu löschen ersatzlos ab (der Dialog schließt vorher). */
  onAbbrechenStatt?: () => void;
}) {
  const { data, deleteRun } = useStore();
  const toast = useToast();
  const doc = data.documents.find((d) => d.id === run.documentId);
  const mitDaten = hatNachweisdaten(run);
  const abbrechbar = Boolean(onAbbrechenStatt) && run.status === 'laufend' && mitDaten;
  // Belegt kein anderer Lauf den Eintrag (belegtEintrag), startet ihn der Eintragsdialog in der
  // Planliste neu – nur bei einem Eintrag mit eigenem Planlauf: Ein wieder gebündelter Plan läuft im
  // Lauf seines Verzeichnisses mit, ein aufgeteiltes Verzeichnis ordnet seine Pläne nur
  const neuStartbar =
    doc !== undefined &&
    hatEigenenPlanlauf(doc, data.documents) &&
    !data.runs.some((r) => r.id !== run.id && r.documentId === run.documentId && belegtEintrag(r));

  const loeschen = () => {
    deleteRun(run.id);
    toast('Planlauf gelöscht.');
    onClose();
    onGeloescht();
  };

  return (
    <Modal
      titel="Planlauf löschen?"
      sub={run.name}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Abbrechen
          </button>
          <button type="button" className="btn btn-primary btn-rot" onClick={loeschen}>
            <Icon name="loeschen" size={14} /> Löschen
          </button>
        </>
      }
    >
      <div className="stack" style={{ gap: 12 }}>
        <div className="small">
          „{run.name}“ wird mit allen Terminen dauerhaft gelöscht
          {mitDaten ? (
            <>
              {' '}
              – er enthält <strong>erfasste Ist-Daten bzw. Protokoll</strong>, dieser Nachweis geht verloren
            </>
          ) : null}
          .
        </div>
        {doc ? (
          <div className="small">
            {DOCUMENT_KIND_LABEL[doc.kind]} „{doc.nummer ? `${doc.nummer} · ` : ''}
            {doc.titel}“ bleibt in der Planliste
            {neuStartbar ? '; dort lässt sich ein neuer Planlauf starten' : ''}.
          </div>
        ) : null}
        <LoeschHinweis
          mitDaten={mitDaten}
          sicherung={false}
          abbrechen={
            abbrechbar && onAbbrechenStatt
              ? () => {
                  onClose();
                  onAbbrechenStatt();
                }
              : undefined
          }
        />
      </div>
    </Modal>
  );
}
