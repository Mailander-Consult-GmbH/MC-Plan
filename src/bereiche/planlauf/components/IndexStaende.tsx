/**
 * Indexstände eines Eintrags: seine Planläufe je Index bzw. Ausgabe in
 * zeitlicher Reihenfolge – der aktuelle (istAktuellerLauf), abgeschlossene,
 * an deren Stelle ein neuer Index trat („ersetzt durch …“), und abgebrochene.
 * Überführte Läufe (aufgeteilt, gebündelt, neu gestartet, aus einer Sicherung)
 * stehen nicht dabei – an ihre Stelle trat ein Lauf desselben Index.
 *
 * Als Karte im Kopf des Planlaufs, als graue Kachel im Eintragsdialog; beide
 * erst, wenn der Eintrag mehr als einen Indexstand hat. Ein Plan, der im
 * Verzeichnis mitläuft, zeigt sie schon ab dem ersten: Die Planliste nennt zu
 * ihm den Lauf des Verzeichnisses, sein früherer eigener ist nur hier zu finden.
 */
import { abbruchHinweis, laufUeberfuehrt } from '../domain/engine';
import { laufEnde } from '../domain/nachweis';
import {
  INDEX_LABEL,
  hatEigenenPlanlauf,
  istAktuellerLauf,
  type AppData,
  type ID,
  type PlanDocument,
  type PlanRun,
} from '../domain/types';
import { useStore } from '../store/store';
import { formatDate } from '../../../shared/dates';
import { Card, CardHeader } from '../../../shared/ui';
import { RunStatusBadge } from './common';

/** Die Indexstände eines Eintrags; neue Läufe werden stets angehängt, die Reihenfolge ist die zeitliche. */
export function indexStaendeVon(runs: PlanRun[], documentId: ID): PlanRun[] {
  return runs.filter((r) => r.documentId === documentId && !laufUeberfuehrt(r));
}

/** Was aus dem Lauf wurde – in Worten. */
function verbleib(data: AppData, run: PlanRun, doc: PlanDocument): string {
  const label = INDEX_LABEL[doc.kind];
  if (run.status === 'abgebrochen') {
    return `${abbruchHinweis(run, doc.kind)}${run.abbruchDatum ? ` am ${formatDate(run.abbruchDatum)}` : ''}`;
  }
  if (run.status === 'laufend') return `aktuell · seit ${formatDate(run.start)}`;
  const ende = laufEnde(data, run);
  const abgeschlossen = ende ? `abgeschlossen am ${formatDate(ende)}` : 'abgeschlossen';
  if (!run.ersetztDurch) return `aktuell · ${abgeschlossen}`;
  return `${abgeschlossen} · ersetzt durch ${label} ${run.ersetztDurch.index || '–'} am ${formatDate(run.ersetztDurch.datum)}`;
}

export function IndexStaende({
  doc,
  offenerLauf,
  oeffneLauf,
  alsKarte = false,
}: {
  doc: PlanDocument;
  /** Der Lauf, der schon offen ist – ohne „Öffnen“. */
  offenerLauf?: ID;
  oeffneLauf: (runId: ID) => void;
  /** Als Karte (Kopf des Planlaufs) statt als graue Kachel (Eintragsdialog). */
  alsKarte?: boolean;
}) {
  const { data } = useStore();
  const staende = indexStaendeVon(data.runs, doc.id);
  const mitlaufend = doc.kind === 'plan' && !hatEigenenPlanlauf(doc, data.documents);
  if (staende.length < (mitlaufend ? 1 : 2)) return null;
  // Der einzige Stand ist schon offen – die Liste führte nirgends hin
  if (staende.length === 1 && staende[0].id === offenerLauf) return null;
  const label = INDEX_LABEL[doc.kind];

  const zeilen = [...staende].reverse().map((run) => {
    const aktuell = istAktuellerLauf(run);
    return (
      <div
        key={run.id}
        className={`flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-linie py-2.5 last:border-b-0 ${
          alsKarte ? 'px-4 sm:px-6' : 'px-4'
        }`}
      >
        <span className={`min-w-[88px] tabular-nums ${aktuell ? 'font-semibold' : ''}`}>
          {label} {run.index || '–'}
        </span>
        <RunStatusBadge status={run.status} />
        {/* Mindestbreite: Schmal rückt der Text unter Index und Status, statt zu einer Wortspalte zu schrumpfen */}
        <span className="min-w-[10rem] flex-1 text-[12.5px] text-zweitrangig">{verbleib(data, run, doc)}</span>
        {run.id === offenerLauf ? (
          <span className="text-[12.5px] text-gedaempft">geöffnet</span>
        ) : (
          <button type="button" className="btn btn-sm btn-outline" onClick={() => oeffneLauf(run.id)}>
            Planlauf öffnen
          </button>
        )}
      </div>
    );
  });

  if (alsKarte) {
    return (
      <Card>
        <CardHeader
          titel="Indexstände"
          sub={
            staende.length === 1
              ? '1 Planlauf dieses Eintrags'
              : `${staende.length} Planläufe dieses Eintrags – je ${label}, der neueste oben`
          }
        />
        <div className="pb-2">{zeilen}</div>
      </Card>
    );
  }
  return (
    <div>
      <div className="mb-1.5 text-[12.5px] text-gedaempft">
        Indexstände –{' '}
        {staende.length === 1
          ? '1 Planlauf dieses Eintrags'
          : `${staende.length} Planläufe dieses Eintrags, der neueste oben`}
      </div>
      <div className="rounded-2xl bg-flaeche">{zeilen}</div>
    </div>
  );
}
