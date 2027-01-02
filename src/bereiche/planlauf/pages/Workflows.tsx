/**
 * Verwaltung der Workflows: projektübergreifende (mitgelieferte Standard-
 * Workflows und eigene) und – nur im Reiter „Workflows“ eines Projekts – dessen
 * Projektvarianten. Jede Karte zeigt den
 * Standardverlauf als Punktkette; „Öffnen“ führt in den grafischen
 * Workflow-Editor (components/WorkflowEditor.tsx). Im Projekt heißt der Knopf an
 * einem projektübergreifenden Workflow „Für dieses Projekt anpassen …“: Er
 * öffnet eine Kopie, die beim Speichern zur Projektvariante wird –
 * projektübergreifend bearbeitet (und gelöscht) wird nur über den Menüpunkt
 * „Workflows“ der Seitenleiste. „Drucken / PDF …“ führt in den
 * Druckdialog (components/WorkflowDruck.tsx). Ändert das Speichern die
 * E-Mail-Regeln eines Workflows, aus dem Planläufe laufen, fragt die Seite, ob
 * diese die neuen Regeln übernehmen (`mailRegelnInLaeufeUebernehmen`).
 * Fristen und „Arbeitstage im Standardverlauf“ stehen überall in Arbeitstagen
 * (zaehlweise.ts).
 */
import { useState } from 'react';
import { vorlagenSchritte } from '../domain/engine';
import { neuerSchritt } from '../domain/workflowGraph';
import { laeufeMitAnderenRegeln, regelnGeaendert } from '../domain/mailRegeln';
import { EIGENE_ROLLE, type ProcessTemplate, type ProcessTemplateStep } from '../domain/types';
import { newId, useStore } from '../store/store';
import { useToast } from '../../../shared/toast';
import { Badge, Card, CardHeader, ConfirmDialog, EmptyState } from '../../../shared/ui';
import { Icon } from '../../../shared/icons';
import { AblaufVorschau, ablaufZahlen } from '../components/AblaufVorschau';
import { nameDerKopie, nameDerVariante } from '../components/workflowAuswahl';
import { tageEinheit } from '../domain/zaehlweise';
import { WorkflowEditor } from '../components/WorkflowEditor';
import { WorkflowDruckDialog } from '../components/WorkflowDruck';
import type { WorkflowDruck } from '../domain/workflowDruck';

export function Workflows({ projectId }: { projectId?: string }) {
  const { data, addTemplate, updateTemplate, deleteTemplate, mailRegelnInLaeufeUebernehmen } = useStore();
  const toast = useToast();
  /**
   * Offener Editor: `template` wird bearbeitet; ohne `template` entsteht ein neuer Workflow – mit `vorlage` die
   * Kopie eines projektübergreifenden, die beim Speichern zur Projektvariante wird („Für dieses Projekt anpassen …“).
   */
  const [editor, setEditor] = useState<{ template?: ProcessTemplate; vorlage?: ProcessTemplate; steps: ProcessTemplateStep[] } | null>(
    null,
  );
  const [loeschen, setLoeschen] = useState<ProcessTemplate | null>(null);
  const [druck, setDruck] = useState<ProcessTemplate | null>(null);
  /** Nach dem Speichern geänderter E-Mail-Regeln: Rückfrage, ob laufende Planläufe sie übernehmen. */
  const [regelnFuer, setRegelnFuer] = useState<{ id: string; name: string; laeufe: number } | null>(null);

  // Projektvarianten erscheinen nur im eigenen Projekt, nicht im übergreifenden Menü
  const vorlagen = data.templates.filter((t) => t.projectId === null || (projectId !== undefined && t.projectId === projectId));
  const uebergreifend = vorlagen.filter((t) => t.projectId === null);
  const varianten = vorlagen.filter((t) => t.projectId !== null);

  /** Auswahl der verantwortlichen Funktion im Editor – im Projekt dessen Funktionen. */
  const rollen = [
    EIGENE_ROLLE,
    ...data.standardRollen.map((r) => r.name),
    ...data.roles.filter((r) => !projectId || r.projectId === projectId).map((r) => r.name),
  ];

  const duplizieren = (t: ProcessTemplate) => {
    addTemplate({
      projectId: projectId ?? null,
      name: nameDerKopie(data.templates, projectId ?? null, t.name),
      beschreibung: t.beschreibung,
      herkunft: 'manuell',
      // Neue IDs; „weiter mit“ und Antwortziele zeigen auf die Kopien
      steps: vorlagenSchritte(t, newId),
    });
    toast(projectId ? 'Workflow als Projektvariante dupliziert.' : 'Workflow dupliziert – jetzt individuell anpassbar.');
  };

  const projektName = (id: string | null) => {
    const p = data.projects.find((x) => x.id === id);
    return p ? (p.nummer ? `${p.nummer} ${p.name}` : p.name) : '';
  };

  /** Kopf der Druckfassung: Art des Workflows und Stand (domain/workflowDruck.ts). */
  const druckKopf = (t: ProcessTemplate): Pick<WorkflowDruck, 'art' | 'geaendertAm' | 'mitgeliefert'> => ({
    art:
      t.projectId !== null
        ? `Projektvariante · ${projektName(t.projectId)}`
        : t.herkunft === 'standard'
          ? 'Projektübergreifender Standard-Workflow'
          : 'Projektübergreifender Workflow',
    geaendertAm: t.geaendertAm,
    mitgeliefert: t.herkunft === 'standard' && t.projectId === null,
  });

  const karte = (t: ProcessTemplate) => {
    const z = ablaufZahlen(t.steps);
    const mitgeliefert = t.herkunft === 'standard' && t.projectId === null;
    // Im Projekt wird ein projektübergreifender Workflow nicht bearbeitet, sondern als Kopie angepasst
    // (neue IDs wie beim Duplizieren; „weiter mit“ und Antwortziele zeigen auf die Kopien)
    const anpassen = projectId !== undefined && t.projectId === null;
    const oeffnen = () =>
      setEditor(anpassen ? { vorlage: t, steps: vorlagenSchritte(t, newId) } : { template: t, steps: t.steps });
    return (
      // Die ganze Karte öffnet den Editor; per Tastatur über „Öffnen“ bzw. „Für dieses Projekt anpassen …“
      <div key={t.id} className="wf-liste-karte" onClick={oeffnen}>
        <div className="wf-liste-kopf">
          <span className="wf-typ-zeichen">
            <Icon name="kette" size={16} />
          </span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <strong>{t.name}</strong>
            <div className="row wrap" style={{ gap: 6, marginTop: 3 }}>
              {mitgeliefert ? (
                <Badge>Standard</Badge>
              ) : t.projectId === null ? (
                <Badge ton="blue">Eigener Workflow</Badge>
              ) : (
                <Badge ton="blue">Projektvariante</Badge>
              )}
              {!projectId && t.projectId ? <span className="small tertiary">{projektName(t.projectId)}</span> : null}
            </div>
          </div>
        </div>
        {t.beschreibung ? <p className="wf-liste-text">{t.beschreibung}</p> : null}
        <AblaufVorschau steps={t.steps} />
        <div className="wf-liste-zahlen">
          <span>
            <b>{z.schritte}</b> {z.schritte === 1 ? 'Schritt' : 'Schritte'}
          </span>
          <span>
            <b>{z.entscheidungen}</b> {z.entscheidungen === 1 ? 'Entscheidung' : 'Entscheidungen'}
          </span>
          {z.bloecke > 0 ? (
            <span>
              <b>{z.bloecke}</b> {z.bloecke === 1 ? 'paralleler Block' : 'parallele Blöcke'}
            </span>
          ) : null}
          <span>
            <b>{z.tage}</b> {tageEinheit(z.tage)} im Standardverlauf
          </span>
        </div>
        <div className="wf-liste-fuss" onClick={(e) => e.stopPropagation()}>
          <button type="button" className="btn btn-sm btn-primary" onClick={oeffnen}>
            <Icon name="bearbeiten" size={13} /> {anpassen ? 'Für dieses Projekt anpassen …' : 'Öffnen'}
          </button>
          {/* Der zweite Klick eines Doppelklicks (`detail` über 1) legt keine weitere Kopie an */}
          <button type="button" className="btn btn-sm" onClick={(e) => (e.detail > 1 ? undefined : duplizieren(t))}>
            <Icon name="kopieren" size={13} /> Duplizieren
          </button>
          <button type="button" className="btn btn-sm" onClick={() => setDruck(t)}>
            <Icon name="drucken" size={13} /> Drucken / PDF …
          </button>
          <span className="spacer" />
          {!mitgeliefert && !anpassen ? (
            <button
              type="button"
              className="btn-icon"
              onClick={() => setLoeschen(t)}
              aria-label="Workflow löschen"
              title="Workflow löschen"
            >
              <Icon name="loeschen" size={15} />
            </button>
          ) : null}
        </div>
      </div>
    );
  };

  const abschnitt = (titel: string, sub: string, eintraege: ProcessTemplate[], leer: string) => (
    <Card>
      <CardHeader titel={titel} sub={sub} />
      <div className="card-pad">
        {eintraege.length === 0 ? (
          <EmptyState icon="kette" titel="Noch kein Workflow" text={leer} />
        ) : (
          <div className="wf-liste">{eintraege.map(karte)}</div>
        )}
      </div>
    </Card>
  );

  const offen = editor?.template;
  const vorlage = editor?.vorlage;
  return (
    <div className="stack">
      <div className="row-between wrap">
        <p className="muted small" style={{ maxWidth: 680 }}>
          Ein Workflow legt die Schritte eines Planlaufs fest. Projektübergreifende Workflows sind in allen Projekten
          wählbar; für Abweichungen in einem Projekt passen Sie einen Workflow dort mit „Für dieses Projekt anpassen …“
          als Projektvariante an. Einzelne Planläufe lassen sich beim Anlegen zusätzlich individuell anpassen.
        </p>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => setEditor({ steps: [neuerSchritt('aufgabe', newId)] })}
        >
          <Icon name="plus" size={14} /> Neuer Workflow
        </button>
      </div>

      {abschnitt(
        'Projektübergreifende Workflows',
        'Mitgelieferte Standard-Workflows und eigene – in allen Projekten wählbar',
        uebergreifend,
        'Legen Sie einen Workflow an oder duplizieren Sie einen vorhandenen.',
      )}
      {projectId
        ? abschnitt(
            'Projektvarianten',
            'Nur in diesem Projekt wählbar',
            varianten,
            'Passen Sie einen projektübergreifenden Workflow mit „Für dieses Projekt anpassen …“ an, um eine Variante nur für dieses Projekt anzulegen.',
          )
        : null}

      {editor ? (
        <WorkflowEditor
          titel={offen ? 'Workflow bearbeiten' : vorlage ? 'Für dieses Projekt anpassen' : projectId ? 'Neue Projektvariante' : 'Neuer Workflow'}
          untertitel={
            offen?.projectId
              ? `Projektvariante · ${projektName(offen.projectId)}`
              : offen
                ? 'Projektübergreifend – in allen Projekten wählbar'
                : vorlage && projectId
                  ? `Kopie von „${vorlage.name}“ – wird beim Speichern zur Projektvariante · ${projektName(projectId)}`
                  : projectId
                    ? `Nur in diesem Projekt wählbar · ${projektName(projectId)}`
                    : 'Projektübergreifend – in allen Projekten wählbar'
          }
          hinweis={
            offen && offen.projectId === null
              ? `Projektübergreifender Workflow: Änderungen gelten für alle künftigen Planläufe aller Projekte; laufende Planläufe bleiben unverändert – nur geänderte E-Mail-Regeln lassen sich nach dem Speichern übernehmen.${
                  offen.herkunft === 'standard'
                    ? ' Bringt eine neue Fassung von KaPlan diesen Workflow verbessert mit, ersetzt sie ihn; haben Sie ihn geändert, bleibt Ihre Fassung als Kopie „… (eigene Fassung)“ erhalten.'
                    : ''
                }`
              : undefined
          }
          geloescht={offen !== undefined && !data.templates.some((t) => t.id === offen.id)}
          steps={editor.steps}
          druck={offen ? druckKopf(offen) : { art: projectId ? `Projektvariante · ${projektName(projectId)}` : 'Projektübergreifender Workflow' }}
          name={offen?.name ?? (vorlage && projectId ? nameDerVariante(data.templates, projectId, vorlage.name) : '')}
          beschreibung={offen?.beschreibung ?? vorlage?.beschreibung ?? ''}
          rollen={rollen}
          speichernLabel="Speichern"
          onSpeichern={({ steps, name, beschreibung, geaendert }) => {
            if (offen) {
              // Ohne Änderung bleibt auch der Zeitpunkt der letzten (der „Stand“ in der Druckfassung)
              if (geaendert) updateTemplate(offen.id, { name, beschreibung, steps });
              toast('Workflow gespeichert.');
              // Geänderte E-Mail-Regeln: laufende Planläufe aus diesem Workflow arbeiten noch mit den bisherigen
              const laeufe = regelnGeaendert(offen.steps, steps) ? laeufeMitAnderenRegeln(data.runs, { id: offen.id, steps }).length : 0;
              if (laeufe > 0) setRegelnFuer({ id: offen.id, name, laeufe });
            } else {
              addTemplate({ projectId: projectId ?? null, name, beschreibung, herkunft: 'manuell', steps });
              toast(vorlage ? 'Projektvariante angelegt.' : 'Workflow angelegt.');
            }
            setEditor(null);
          }}
          onClose={() => setEditor(null)}
        />
      ) : null}
      {druck ? (
        <WorkflowDruckDialog
          workflow={{ name: druck.name, beschreibung: druck.beschreibung, steps: druck.steps, ...druckKopf(druck) }}
          onClose={() => setDruck(null)}
        />
      ) : null}
      {regelnFuer ? (
        <ConfirmDialog
          titel="E-Mail-Regeln in laufende Planläufe übernehmen?"
          text={`${regelnFuer.laeufe === 1 ? 'Ein laufender Planlauf arbeitet' : `${regelnFuer.laeufe} laufende Planläufe arbeiten`} nach „${regelnFuer.name}“ und noch mit den bisherigen E-Mail-Regeln. Übernommen werden nur die E-Mail-Regeln – für Schritte gleicher Bezeichnung, Art und Funktion; Schritte, Fristen und Termine der Planläufe bleiben unverändert.`}
          bestaetigenLabel="Übernehmen"
          abbrechenLabel="Nicht übernehmen"
          ton="blau"
          onConfirm={() => {
            const zahl = mailRegelnInLaeufeUebernehmen(regelnFuer.id);
            toast(`E-Mail-Regeln in ${zahl === 1 ? 'einen Planlauf' : `${zahl} Planläufe`} übernommen.`);
          }}
          onClose={() => setRegelnFuer(null)}
        />
      ) : null}
      {loeschen ? (
        <ConfirmDialog
          titel="Workflow löschen?"
          text={`„${loeschen.name}“ wird gelöscht. Bereits gestartete Planläufe bleiben unverändert.`}
          onConfirm={() => {
            deleteTemplate(loeschen.id);
            toast('Workflow gelöscht.');
          }}
          onClose={() => setLoeschen(null)}
        />
      ) : null}
    </div>
  );
}
