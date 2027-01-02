/**
 * Startseite: Kennzahlen, eigene To-Dos und die laufenden Planläufe,
 * nach Projekten gegliedert. Angezeigt werden die markierten Projekte – ist in
 * einem ohne Stern etwas überfällig, sagt es eine Zeile unter den Kacheln
 * (OhneSternHinweis). Die Kacheln „Überfällige Schritte“ und „Demnächst fällig“
 * öffnen die Fristenliste mit dem passenden Filter über dieselben Projekte,
 * „Laufende Planläufe“ und „To-Dos (Planlaufmanagement)“ rollen zur Tabelle
 * „Projekte“ bzw. zur Karte „Meine To-Dos als Planlaufmanagement“
 * (`zuAbschnitt`). An den
 * eigenen To-Dos gibt es keine Erinnerung an sich selbst; an einem eigenen
 * Versandschritt steht stattdessen „Versandmail …“, und ist sie schon
 * vorbereitet, sagt es der Vermerk unter dem Status (EmailVermerk, derselbe wie
 * in der Fristenliste). In einem schmalen Rahmen
 * werden die To-Dos wie die Fristenliste zu Karten (`.pl-listenrahmen` in
 * components/auswahl.css); auf dem Telefon steht das Projekt in ihrer
 * Unterzeile, und die Tabelle „Projekte“ zeigt allein die Fristenlage.
 */
import { eigeneTodos, eigenstaendigeLaeufe, istAktiv, offeneFristen } from '../domain/engine';
import { mittlererFortschritt } from '../domain/uebersicht';
import { formatDate } from '../../../shared/dates';
import { relativText, zeitrahmen } from '../domain/zaehlweise';
import { useState } from 'react';
import { nachProjektnummer, ohneStern } from '../domain/markierung';
import { EIGENE_ROLLE, type Project } from '../domain/types';
import type { Route } from '../lib/router';
import { useStore } from '../store/store';
import { AmpelBadge, AmpelPunkt, CodierungText, EmailVermerk, ProjektKurz, eintragName } from '../components/common';
import { OhneSternHinweis } from '../components/OhneSternHinweis';
import { Card, CardHeader, EmptyState, Progress, Stat, alsKlickZeile } from '../../../shared/ui';
import { SammelErinnern } from '../components/SammelErinnern';
import { eigenerVersandschritt } from '../domain/mailRegeln';
import { Icon } from '../../../shared/icons';
import { ErledigtButton, useSchrittStatus } from '../components/SchrittStatus';
import { useArchivierte } from '../../../gemeinsam/ProjektBereiche';
import { zuAbschnitt } from '../../../shared/fokus';

export { nachProjektnummer };

/**
 * Markierte Projekte; ohne Markierung werden alle angezeigt – nach der
 * Projektnummer geordnet (nachProjektnummer). Archivierte Projekte
 * (Projektregister, im Bereich archiviert) bleiben außen vor. Was dadurch
 * fehlt, nennt `ohneStern` (domain/markierung.ts).
 */
export function sichtbareProjekte(projects: Project[], archiviert: Set<string>): Project[] {
  const aktiv = projects.filter((p) => !archiviert.has(p.id));
  const markiert = aktiv.filter((p) => p.markiert);
  return [...(markiert.length > 0 ? markiert : aktiv)].sort(nachProjektnummer);
}

/** Sprungziele der Kacheln „Laufende Planläufe“ und „To-Dos (Planlaufmanagement)“. */
const KARTE_PROJEKTE = 'pl-uebersicht-projekte';
const KARTE_TODOS = 'pl-uebersicht-todos';

export function Dashboard({ navigate }: { navigate: (r: Route) => void }) {
  const { data } = useStore();
  const schrittStatus = useSchrittStatus();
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
        {/* Ein Sprung auf derselben Seite – zur Tabelle „Projekte“ bzw. zur Karte der eigenen To-Dos */}
        <Stat wert={laufend.length} label="Laufende Planläufe" onClick={() => zuAbschnitt(document.getElementById(KARTE_PROJEKTE))} />
        <Stat
          wert={todos.length}
          label={`To-Dos (${EIGENE_ROLLE})`}
          ton="blue"
          onClick={() => zuAbschnitt(document.getElementById(KARTE_TODOS))}
        />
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
          einzelne Projekte markieren; dann erscheinen nur diese.
        </p>
      ) : null}
      {/* Schließt sich mit dem Hinweis darüber aus: Ohne Markierung fehlt nichts */}
      <OhneSternHinweis navigate={navigate} />

      {/* data-fokus-liste: Verschwindet ein erledigtes To-Do, bleibt der Fokus in der Karte (ErledigtButton) */}
      <Card data-fokus-liste="" id={KARTE_TODOS} className="scroll-mt-4">
        <CardHeader
          titel={`Meine To-Dos als ${EIGENE_ROLLE}`}
          sub="Laufende Schritte im eigenen Verantwortungsbereich"
        />
        {todos.length === 0 ? (
          <EmptyState
            icon="check"
            // Fehlen Projekte ohne Stern, gilt die Aussage nur für die gezeigten – wie in der Fristenliste schon im Titel
            {...(ohneStern(data.projects, archiviert).length > 0
              ? { titel: 'Nichts offen in den markierten Projekten', text: 'Dort liegt derzeit kein Schritt bei Ihnen.' }
              : { titel: 'Nichts offen', text: 'Derzeit liegt kein Schritt bei Ihnen.' })}
          />
        ) : (
          <div className="table-scroll pl-listenrahmen">
            <table className="table table-stack pl-todos">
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
                          return <CodierungText text={doc ? eintragName(doc) : f.run.name} />;
                        })()}
                        {/* Wo schmal die Spalte „Projekt“ entfällt (col-optional), steht es hier – wie in der Fristenliste */}
                        {projekte.length > 1 ? (
                          <span className="min-[641px]:hidden">
                            {' · '}
                            <ProjektKurz project={f.project} />
                          </span>
                        ) : null}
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
                      <EmailVermerk run={f.run} step={f.step} />
                    </td>
                    <td className="actions">
                      {/* Die To-Dos liegen bei der eigenen Person (eigeneTodos) – keine Erinnerung an sich
                          selbst; am eigenen Versandschritt die Versandmail */}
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

      <Card id={KARTE_PROJEKTE} className="scroll-mt-4">
        <CardHeader titel="Projekte" sub="Umfang und Fristenlage je Projekt" />
        {projekte.length === 0 ? (
          data.projects.length > 0 ? (
            <EmptyState icon="projekt" titel="Kein aktives Projekt" text="Alle Projekte sind archiviert." />
          ) : (
            <EmptyState icon="projekt" titel="Kein Projekt" text="Legen Sie unter „Projekte“ ein Projekt an." />
          )
        ) : (
          <div className="table-scroll">
            {/* Auf dem Telefon bleiben Projekt, „Demnächst fällig“ und „Überfällig“ (.pl-projekttabelle in
                components/auswahl.css); das Projekt öffnet die Zeile selbst */}
            <table className="table pl-projekttabelle">
              <thead>
                <tr>
                  <th>Projekt</th>
                  <th className="zahl col-optional">Pläne &amp; Verzeichnisse</th>
                  <th className="zahl col-optional">Laufende Planläufe</th>
                  <th className="zahl">Demnächst fällig</th>
                  <th className="zahl">Überfällig</th>
                  <th className="col-optional" style={{ width: 170 }}>Fortschritt</th>
                  <th className="actions col-optional" />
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
                      <td className={`zahl col-optional ${eintraege.length ? '' : 'leer'}`}>{eintraege.length}</td>
                      <td className={`zahl col-optional ${laufendeLaeufe.length ? '' : 'leer'}`}>{laufendeLaeufe.length}</td>
                      <td className={`zahl ${bald ? '' : 'leer'}`} style={{ color: bald ? 'var(--orange-text)' : undefined }}>
                        {bald}
                      </td>
                      <td className={`zahl ${spaet ? '' : 'leer'}`} style={{ color: spaet ? 'var(--rot-text)' : undefined }}>
                        {spaet}
                      </td>
                      <td className="col-optional">
                        <span className="row" style={{ gap: 8 }}>
                          <Progress wert={pct} />
                          <span className="small tertiary">{pct}%</span>
                        </span>
                      </td>
                      <td className="actions col-optional">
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

      {versand ? <SammelErinnern art="versand" runIds={[versand]} onClose={() => setVersand(null)} /> : null}
      {schrittStatus.nachweisDialog}
    </div>
  );
}
