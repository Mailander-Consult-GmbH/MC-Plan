/**
 * Startseite: Kennzahlen, eigene To-Dos und die laufenden Planläufe,
 * nach Projekten gegliedert. Angezeigt werden die markierten Projekte; die
 * Kacheln „Überfällige Schritte“ und „Demnächst fällig“ öffnen die Fristenliste
 * mit dem passenden Filter über dieselben Projekte. An den
 * eigenen To-Dos gibt es keine Erinnerung an sich selbst; an einem eigenen
 * Versandschritt steht stattdessen „Versandmail …“.
 */
import { eigeneTodos, eigenstaendigeLaeufe, istAktiv, offeneFristen } from '../domain/engine';
import { mittlererFortschritt } from '../domain/uebersicht';
import { formatDate } from '../../../shared/dates';
import { relativText, zeitrahmen } from '../domain/zaehlweise';
import { useState } from 'react';
import { EIGENE_ROLLE, type PlanRun, type Project, type RunStep } from '../domain/types';
import type { Route } from '../lib/router';
import { useStore } from '../store/store';
import { AmpelBadge, AmpelPunkt } from '../components/common';
import { Card, CardHeader, EmptyState, Progress, Stat, alsKlickZeile } from '../../../shared/ui';
import { EmailDialog } from '../components/EmailDialog';
import { SammelErinnern } from '../components/SammelErinnern';
import { anEigenePerson, eigenerVersandschritt } from '../domain/mailRegeln';
import { Icon } from '../../../shared/icons';
import { ErledigtButton, useSchrittStatus } from '../components/SchrittStatus';
import { useArchivierte } from '../../../gemeinsam/ProjektBereiche';

/**
 * Reihenfolge der Projekte in Seitenleiste, Übersicht und Projektliste: nach
 * der Projektnummer (Ziffern als Zahl, „P-9“ vor „P-10“), Projekte ohne Nummer
 * danach; bei gleicher Nummer nach dem Namen.
 */
export function nachProjektnummer(a: Project, b: Project): number {
  const na = a.nummer.trim();
  const nb = b.nummer.trim();
  if (Boolean(na) !== Boolean(nb)) return na ? -1 : 1;
  return (
    na.localeCompare(nb, 'de', { numeric: true, sensitivity: 'base' }) ||
    a.name.localeCompare(b.name, 'de', { numeric: true, sensitivity: 'base' })
  );
}

/**
 * Markierte Projekte; ohne Markierung werden alle angezeigt – nach der
 * Projektnummer geordnet (nachProjektnummer). Archivierte Projekte
 * (Projektregister, im Bereich archiviert) bleiben außen vor.
 */
export function sichtbareProjekte(projects: Project[], archiviert: Set<string>): Project[] {
  const aktiv = projects.filter((p) => !archiviert.has(p.id));
  const markiert = aktiv.filter((p) => p.markiert);
  return [...(markiert.length > 0 ? markiert : aktiv)].sort(nachProjektnummer);
}

export function Dashboard({ navigate }: { navigate: (r: Route) => void }) {
  const { data } = useStore();
  const schrittStatus = useSchrittStatus();
  const [mail, setMail] = useState<{ project: Project; run: PlanRun; step: RunStep } | null>(null);
  /** Lauf, für dessen eigenen Versandschritt die Versandmail vorbereitet wird. */
  const [versand, setVersand] = useState<string | null>(null);
  const archiviert = useArchivierte('planlauf');
  const projekte = sichtbareProjekte(data.projects, archiviert);
  const ids = projekte.map((p) => p.id);

  const fristen = offeneFristen(data, ids);
  const ueberfaellig = fristen.filter((f) => f.ampel === 'ueberfaellig');
  const faellig = fristen.filter((f) => f.ampel === 'faellig');
  const todos = eigeneTodos(data, ids);
  // Nur eigenständige Läufe zählen: Pläne eines gebündelten Verzeichnisses
  // laufen in dessen Lauf mit (siehe hatEigenenPlanlauf).
  const laufend = eigenstaendigeLaeufe(data.documents, data.runs).filter(
    (r) => ids.includes(r.projectId) && istAktiv(r),
  );

  // Hinweis „Kein Projekt markiert“ nach derselben Regel wie sichtbareProjekte: Markierte archivierte zählen nicht
  const aktive = data.projects.filter((p) => !archiviert.has(p.id));
  const keinesMarkiert = aktive.length > 0 && !aktive.some((p) => p.markiert);

  return (
    <div className="stack">
      <div className="grid grid-4">
        <Stat wert={laufend.length} label="Laufende Planläufe" />
        <Stat wert={todos.length} label={`To-Dos (${EIGENE_ROLLE})`} ton="blue" />
        <Stat
          wert={ueberfaellig.length}
          label="Überfällige Schritte"
          ton={ueberfaellig.length ? 'red' : 'green'}
          // Die Fristenliste zeigt dieselben (markierten) Projekte – mit dem Filter genau die gezählten Schritte
          onClick={() => navigate({ view: 'fristen', filter: 'ueberfaellig' })}
        />
        <Stat
          wert={faellig.length}
          label="Demnächst fällig"
          ton={faellig.length ? 'orange' : ''}
          onClick={() => navigate({ view: 'fristen', filter: 'faellig' })}
        />
      </div>

      {keinesMarkiert ? (
        <p className="small tertiary">
          Kein Projekt markiert – es werden alle Projekte angezeigt. Unter <strong>Projekte</strong> lassen sich
          einzelne Projekte markieren; dann erscheinen nur diese hier und in der Seitenleiste.
        </p>
      ) : null}

      {/* data-fokus-liste: Verschwindet ein erledigtes To-Do, bleibt der Fokus in der Karte (ErledigtButton) */}
      <Card data-fokus-liste="">
        <CardHeader
          titel={`Meine To-Dos als ${EIGENE_ROLLE}`}
          sub="Laufende Schritte im eigenen Verantwortungsbereich"
        />
        {todos.length === 0 ? (
          <EmptyState icon="check" titel="Nichts offen" text="Derzeit liegt kein Schritt bei Ihnen." />
        ) : (
          <div className="table-scroll">
            <table className="table table-stack">
              <thead>
                <tr>
                  <th className="col-optional" style={{ width: 22 }} />
                  <th>Schritt / Planlauf</th>
                  <th>Gewerk</th>
                  <th className="col-optional">Projekt</th>
                  <th>Soll-Termin</th>
                  <th>Status</th>
                  <th className="actions" />
                </tr>
              </thead>
              <tbody>
                {todos.map((f) => (
                  <tr
                    key={`${f.run.id}-${f.step.id}`}
                    className="clickable"
                    // Tab-Halt: Der Planlauf des To-Dos öffnet sich sonst nur per Mausklick
                    {...alsKlickZeile(() => navigate({ view: 'planlauf', projectId: f.project.id, runId: f.run.id, von: 'dashboard' }))}
                  >
                    <td className="col-optional">
                      <AmpelPunkt ampel={f.ampel} />
                    </td>
                    <td>
                      <strong>{f.step.name}</strong>
                      <div className="small tertiary">
                        {(() => {
                          const doc = data.documents.find((d) => d.id === f.run.documentId);
                          return doc ? `${doc.nummer} · ${doc.titel}` : f.run.name;
                        })()}
                      </div>
                    </td>
                    <td className="small muted">
                      {data.documents.find((d) => d.id === f.run.documentId)?.gewerk || '–'}
                    </td>
                    <td className="small muted col-optional">
                      {f.project.nummer} {f.project.name}
                    </td>
                    <td className="small">
                      {formatDate(f.step.sollDatum)}
                      <div className="tertiary small">{relativText(f.step.sollDatum, zeitrahmen(f.project))}</div>
                    </td>
                    <td>
                      <AmpelBadge ampel={f.ampel} />
                    </td>
                    <td className="actions">
                      {/* Keine Erinnerung an sich selbst; am eigenen Versandschritt die Versandmail */}
                      {eigenerVersandschritt(data.contacts, f.run, f.step) ? (
                        <>
                          <button
                            type="button"
                            className="btn btn-sm btn-outline"
                            title="Versandmail an die danach Zuständigen"
                            onClick={(e) => {
                              e.stopPropagation();
                              setVersand(f.run.id);
                            }}
                          >
                            <Icon name="mail" size={13} /> Versandmail …
                          </button>{' '}
                        </>
                      ) : !anEigenePerson(data.contacts, f.step.contactId, f.step.roleName) ? (
                        <>
                          <button
                            type="button"
                            className="btn btn-sm btn-outline"
                            title="Vorbereitete E-Mail an die zuständige Person"
                            aria-label="Erinnerung vorbereiten"
                            onClick={(e) => {
                              e.stopPropagation();
                              setMail({ project: f.project, run: f.run, step: f.step });
                            }}
                          >
                            <Icon name="mail" size={13} />
                          </button>{' '}
                        </>
                      ) : null}
                      <ErledigtButton runId={f.run.id} stepIds={[f.step.id]} aktionen={schrittStatus} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card>
        <CardHeader titel="Projekte" sub="Umfang und Fristenlage je Projekt" />
        {projekte.length === 0 ? (
          <EmptyState icon="projekt" titel="Kein Projekt" text="Legen Sie unter „Projekte“ ein Projekt an." />
        ) : (
          <div className="table-scroll">
            <table className="table">
              <thead>
                <tr>
                  <th>Projekt</th>
                  <th className="zahl">Pläne &amp; Verzeichnisse</th>
                  <th className="zahl">Laufende Planläufe</th>
                  <th className="zahl">Demnächst fällig</th>
                  <th className="zahl">Überfällig</th>
                  <th style={{ width: 170 }}>Fortschritt</th>
                  <th className="actions" />
                </tr>
              </thead>
              <tbody>
                {projekte.map((project) => {
                  const eintraege = data.documents.filter(
                    (d) => d.projectId === project.id && d.kind !== 'paket',
                  );
                  const eigene = eigenstaendigeLaeufe(data.documents, data.runs).filter(
                    (r) => r.projectId === project.id,
                  );
                  const laufendeLaeufe = eigene.filter(istAktiv);
                  // Mittel der nach Fristen gewichteten Lauf-Werte (nur aktuelle Läufe – ohne abgebrochene und ersetzte)
                  const pct = mittlererFortschritt(data, eigene);
                  const projektFristen = fristen.filter((f) => f.project.id === project.id);
                  const bald = projektFristen.filter((f) => f.ampel === 'faellig').length;
                  const spaet = projektFristen.filter((f) => f.ampel === 'ueberfaellig').length;
                  return (
                    <tr
                      key={project.id}
                      className="clickable"
                      {...alsKlickZeile(() => navigate({ view: 'projekt', projectId: project.id, tab: 'uebersicht' }))}
                    >
                      <td>
                        <span className="num tertiary">{project.nummer}</span>
                        <div>
                          <strong>{project.name}</strong>
                        </div>
                      </td>
                      <td className={`zahl ${eintraege.length ? '' : 'leer'}`}>{eintraege.length}</td>
                      <td className={`zahl ${laufendeLaeufe.length ? '' : 'leer'}`}>{laufendeLaeufe.length}</td>
                      <td className={`zahl ${bald ? '' : 'leer'}`} style={{ color: bald ? 'var(--orange-text)' : undefined }}>
                        {bald}
                      </td>
                      <td className={`zahl ${spaet ? '' : 'leer'}`} style={{ color: spaet ? 'var(--rot-text)' : undefined }}>
                        {spaet}
                      </td>
                      <td>
                        <span className="row" style={{ gap: 8 }}>
                          <Progress wert={pct} />
                          <span className="small tertiary">{pct}%</span>
                        </span>
                      </td>
                      <td className="actions">
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            navigate({ view: 'projekt', projectId: project.id, tab: 'uebersicht' });
                          }}
                        >
                          Projekt öffnen <Icon name="chevron" size={13} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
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
