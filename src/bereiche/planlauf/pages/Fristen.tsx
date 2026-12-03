/**
 * Fristenübersicht mit Erinnerungsfunktion: anstehende Prozessschritte über
 * alle nicht archivierten Projekte – je anstehendem Schritt eine Zeile, in
 * parallelen Zweigen also mehrere je Planlauf –, gefiltert nach Dringlichkeit,
 * mit Button für die vorbereitete E-Mail – nicht an die eigene Person; an einem
 * eigenen Versandschritt „Versandmail …“ (mailRegeln.eigenerVersandschritt). Im
 * Projekt: nur dessen Schritte, auch wenn es archiviert ist.
 */
import { Fragment, useMemo, useState } from 'react';
import { aktuelleSchritte, offeneFristen, type Ampel } from '../domain/engine';
import { formatDate } from '../../../shared/dates';
import { relativText, zeitrahmen } from '../domain/zaehlweise';
import type { PlanRun, Project, RunStep } from '../domain/types';
import type { Route } from '../lib/router';
import { useStore } from '../store/store';
import { AmpelBadge, AmpelPunkt } from '../components/common';
import { Card, CardHeader, EmptyState, Search, Segmented } from '../../../shared/ui';
import { EmailDialog } from '../components/EmailDialog';
import { SammelErinnern } from '../components/SammelErinnern';
import { anEigenePerson, eigenerVersandschritt } from '../domain/mailRegeln';
import { ErledigtButton, useSchrittStatus } from '../components/SchrittStatus';
import { Icon } from '../../../shared/icons';
import { useArchivierte } from '../../../gemeinsam/ProjektBereiche';

type Filter = 'alle' | 'ueberfaellig' | 'faellig' | 'geplant';

export function Fristen({
  navigate,
  projectId,
}: {
  navigate: (r: Route) => void;
  projectId?: string;
}) {
  const { data } = useStore();
  const schrittStatus = useSchrittStatus();
  const [filter, setFilter] = useState<Filter>('alle');
  const [suche, setSuche] = useState('');
  const [mail, setMail] = useState<{ project: Project; run: PlanRun; step: RunStep } | null>(null);
  /** Lauf, für dessen eigenen Versandschritt die Versandmail vorbereitet wird. */
  const [versand, setVersand] = useState<string | null>(null);

  // Gesamtansicht: archivierte Projekte (Projektregister) bleiben außen vor, wie in der Übersicht
  const archiviert = useArchivierte('planlauf');
  const alle = useMemo(
    () =>
      offeneFristen(
        data,
        projectId ? [projectId] : data.projects.filter((p) => !archiviert.has(p.id)).map((p) => p.id),
      ),
    [data, projectId, archiviert],
  );

  const eintraege = alle.filter((f) => {
    if (filter !== 'alle' && f.ampel !== (filter as Ampel)) return false;
    if (!suche.trim()) return true;
    const kontakt = data.contacts.find((c) => c.id === f.step.contactId);
    // Gesucht wird in allem, was die Zeile zeigt – auch Projekt- und Plannummer und der Vorname
    const doc = data.documents.find((d) => d.id === f.run.documentId);
    const heu = [
      f.step.name,
      f.run.name,
      doc?.nummer ?? '',
      doc?.titel ?? '',
      f.project.nummer,
      f.project.name,
      f.step.roleName,
      kontakt?.vorname ?? '',
      kontakt?.nachname ?? '',
      kontakt?.firma ?? '',
    ]
      .join(' ')
      .toLowerCase();
    return heu.includes(suche.toLowerCase());
  });

  const zaehler = (a: Ampel) => alle.filter((f) => f.ampel === a).length;

  // In der Gesamtansicht nach Projekten gliedern; im Projekt genügt eine Liste.
  const projekte = projectId
    ? []
    : [...new Map(eintraege.map((f) => [f.project.id, f.project])).values()].sort((a, b) =>
        `${a.nummer} ${a.name}`.localeCompare(`${b.nummer} ${b.name}`, 'de', { numeric: true }),
      );
  const gruppen = projectId
    ? [{ project: null, zeilen: eintraege }]
    : projekte.map((p) => ({ project: p, zeilen: eintraege.filter((f) => f.project.id === p.id) }));

  return (
    <div className="stack">
      <div className="row-between wrap">
        <Segmented<Filter>
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'alle', label: `Alle (${alle.length})` },
            { value: 'ueberfaellig', label: `Überfällig (${zaehler('ueberfaellig')})` },
            { value: 'faellig', label: `Fällig (${zaehler('faellig')})` },
            { value: 'geplant', label: `Im Plan (${zaehler('geplant')})` },
          ]}
        />
        <Search value={suche} onChange={setSuche} placeholder="Schritt, Person, Projekt …" />
      </div>

      <Card>
        <CardHeader
          titel="Anstehende Prozessschritte"
          sub="Alle anstehenden Schritte – bei parallelen Zweigen mehrere je Planlauf; Erinnerungen aus den E-Mail-Vorlagen"
        />
        {eintraege.length === 0 ? (
          <EmptyState icon="check" titel="Nichts offen" text="Für diese Auswahl gibt es keine offenen Fristen." />
        ) : (
          <div className="table-scroll"><table className="table table-stack">
            <thead>
              <tr>
                <th className="col-optional" style={{ width: 22 }} />
                <th>Schritt / Planlauf</th>
                <th className="col-optional">Funktion & Person</th>
                <th>Soll-Termin</th>
                <th>Status</th>
                <th className="actions">Aktion</th>
              </tr>
            </thead>
            <tbody>
              {gruppen.map((gruppe) => (
                <Fragment key={gruppe.project?.id ?? 'alle'}>
                {gruppe.project ? (
                  <tr className="gruppe-zeile">
                    <td colSpan={6}>
                      <button
                        type="button"
                        className="link-btn"
                        onClick={() =>
                          navigate({ view: 'projekt', projectId: gruppe.project!.id, tab: 'uebersicht' })
                        }
                      >
                        <span className="num tertiary">{gruppe.project.nummer}</span>{' '}
                        <strong>{gruppe.project.name}</strong>
                      </button>
                      <span className="small tertiary">
                        {' '}
                        · {gruppe.zeilen.length} {gruppe.zeilen.length === 1 ? 'Schritt' : 'Schritte'}
                      </span>
                    </td>
                  </tr>
                ) : null}
                {gruppe.zeilen.map((f) => {
                const kontakt = data.contacts.find((c) => c.id === f.step.contactId);
                // Weitere Schritte desselben Laufs, die parallel anstehen
                const parallel = aktuelleSchritte(f.run).filter((s) => s.id !== f.step.id);
                return (
                  <tr key={`${f.run.id}-${f.step.id}`}>
                    <td className="col-optional"><AmpelPunkt ampel={f.ampel} /></td>
                    <td>
                      <button
                        type="button"
                        className="link-btn"
                        onClick={() => navigate({ view: 'planlauf', projectId: f.project.id, runId: f.run.id })}
                      >
                        <strong>{f.step.name}</strong>
                      </button>
                      {parallel.length > 0 ? (
                        <span
                          className="badge zusatz"
                          title={`Parallel dazu: ${parallel.map((s) => s.name).join(', ')}`}
                        >
                          +{parallel.length} parallel
                        </span>
                      ) : null}
                      <div className="small tertiary">
                        {(() => {
                          const doc = data.documents.find((d) => d.id === f.run.documentId);
                          return doc ? `${doc.nummer} · ${doc.titel}` : f.run.name;
                        })()}
                        {projectId ? ` · ${f.project.nummer} ${f.project.name}` : ''}
                      </div>
                    </td>
                    <td className="small col-optional">
                      {f.step.roleName || <span className="tertiary">ohne Funktion</span>}
                      <div className="tertiary small">
                        {kontakt ? `${kontakt.vorname} ${kontakt.nachname}, ${kontakt.firma}` : 'keine Person zugeordnet'}
                      </div>
                    </td>
                    <td className="small">
                      {formatDate(f.step.sollDatum)}
                      <div className="tertiary small">{relativText(f.step.sollDatum, zeitrahmen(f.project))}</div>
                    </td>
                    <td>
                      <AmpelBadge ampel={f.ampel} />
                      {f.step.letzteErinnerung ? (
                        <div className="tertiary small" title={new Date(f.step.letzteErinnerung).toLocaleString('de-DE')}>
                          E-Mail vorbereitet am{' '}
                          {new Date(f.step.letzteErinnerung).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' })}
                        </div>
                      ) : null}
                    </td>
                    <td className="actions">
                      {/* Keine Erinnerung an sich selbst; am eigenen Versandschritt die Versandmail */}
                      {eigenerVersandschritt(data.contacts, f.run, f.step) ? (
                        <>
                          <button
                            type="button"
                            className="btn btn-sm btn-outline"
                            onClick={() => setVersand(f.run.id)}
                            title="Versandmail an die danach Zuständigen"
                          >
                            <Icon name="mail" size={13} /> Versandmail …
                          </button>{' '}
                        </>
                      ) : !anEigenePerson(data.contacts, f.step.contactId, f.step.roleName) ? (
                        <>
                          <button
                            type="button"
                            className="btn btn-sm btn-outline"
                            onClick={() => setMail({ project: f.project, run: f.run, step: f.step })}
                            title="Vorgefertigte E-Mail vorbereiten"
                          >
                            <Icon name="mail" size={13} /> Erinnern
                          </button>{' '}
                        </>
                      ) : null}
                      <ErledigtButton runId={f.run.id} stepIds={[f.step.id]} aktionen={schrittStatus} />
                    </td>
                  </tr>
                );
                })}
                </Fragment>
              ))}
            </tbody>
          </table></div>
        )}
      </Card>

      {mail ? (
        <EmailDialog project={mail.project} run={mail.run} step={mail.step} onClose={() => setMail(null)} />
      ) : null}
      {versand ? <SammelErinnern art="versand" runIds={[versand]} onClose={() => setVersand(null)} /> : null}
      {schrittStatus.nachweisDialog}
    </div>
  );
}
