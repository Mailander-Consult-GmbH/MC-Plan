/**
 * Projekteinstellungen: Projektdaten, Stammdaten, Fristenrechnung, E-Mails (Absender), Export, Archivieren und Löschen.
 * Die E-Mail-Vorlagen gelten für alle Projekte und stehen auf der Seite „Vorlagen“ – hier nur der Verweis.
 */
import { useState } from 'react';
import { ArchivKnopf, useArchivierbar, useLoeschHinweis } from '../../../../gemeinsam/ProjektBereiche';
import { type Project } from '../../domain/types';
import type { Route } from '../../lib/router';
import { useStore } from '../../store/store';
import { tageEinheit } from '../../domain/zaehlweise';
import { useToast } from '../../../../shared/toast';
import { ProjektDialog } from '../Projekte';
import { FreieTageFeld } from '../../components/FreieTage';
import { ExportDialog } from './ExportDialog';
import { StammdatenKarte } from './Stammdaten';
import {
  Callout,
  Card,
  CardHeader,
  ConfirmDialog,
  Field,
  TextInput,
} from '../../../../shared/ui';
import { Icon } from '../../../../shared/icons';

export function Einstellungen({ project, navigate }: { project: Project; navigate: (r: Route) => void }) {
  const { updateProject, deleteProject } = useStore();
  const toast = useToast();
  const [projektDialog, setProjektDialog] = useState(false);
  const [loeschen, setLoeschen] = useState(false);
  const [exportOffen, setExportOffen] = useState(false);
  const loeschHinweis = useLoeschHinweis('planlauf', project.id);
  // Die Karte steht nur, wenn es etwas zu archivieren gibt (nicht archiviert, dem Register bekannt)
  const archivierbar = useArchivierbar('planlauf', project.id);

  const s = project.settings;
  const setSettings = (patch: Partial<typeof s>) => updateProject(project.id, { settings: { ...s, ...patch } });

  return (
    <div className="stack">
      <Card>
        <CardHeader
          titel="Projektdaten"
          sub="Grunddaten des Projekts"
          actions={
            <button type="button" className="btn btn-outline btn-sm" onClick={() => setProjektDialog(true)}>
              <Icon name="bearbeiten" size={13} /> Bearbeiten
            </button>
          }
        />
        <div className="card-pad">
          <dl className="kv">
            <dt>Projektnummer</dt>
            <dd className="mono">{project.nummer || '–'}</dd>
            <dt>G-Nummer</dt>
            <dd className="mono">{project.gNummer || '–'}</dd>
            <dt>Beschreibung</dt>
            <dd>{project.beschreibung || '–'}</dd>
          </dl>
        </div>
      </Card>

      <StammdatenKarte project={project} />

      {/* Grundlage der Soll-Termine und der Ampel; „Fristen & Erinnerungen“ heißt die Fristenliste der Seitenleiste */}
      <Card>
        <CardHeader titel="Fristenrechnung" sub="Grundlage der Soll-Termine und der Ampel" />
        <div className="card-pad">
          <div className="form-grid">
            <Field label="Zählweise">
              <label className="checkbox" style={{ paddingTop: 7 }}>
                <input
                  type="checkbox"
                  checked={s.fristenInArbeitstagen}
                  onChange={(e) => setSettings({ fristenInArbeitstagen: e.target.checked })}
                />
                In Arbeitstagen rechnen (Mo–Fr, ohne Feiertage)
              </label>
            </Field>
            {/* Die Vorlaufzeit zählt wie die Fristen in Arbeits- bzw. Kalendertagen (zaehlweise.vorlaufVon) */}
            <Field
              label={`Vorlaufzeit „fällig“ (${tageEinheit(s.fristenInArbeitstagen)})`}
              hint="Ein anstehender Schritt gilt als „fällig“, sobald bis zu seinem Soll höchstens so viele Tage bleiben – gezählt wie die Fristen."
            >
              <TextInput
                value={String(s.erinnerungVorlaufTage)}
                onChange={(v) => setSettings({ erinnerungVorlaufTage: Number(v.replace(/\D/g, '')) || 0 })}
                inputMode="numeric"
              />
            </Field>
            {/* Feiertage Baden-Württembergs mit Namen, freie Zeiträume zusammengefasst (components/FreieTage.tsx) */}
            <Field label="Feiertage und freie Tage" full hint="Werden bei der Fristenrechnung in Arbeitstagen übersprungen.">
              <FreieTageFeld project={project} />
            </Field>
          </div>
        </div>
      </Card>

      <Card>
        <CardHeader titel="E-Mails" sub="Absender in diesem Projekt; die Texte stehen projektübergreifend unter „Vorlagen“" />
        <div className="card-pad stack">
          <div className="form-grid">
            <Field label="Absendername" hint="wird als {{absender}} in E-Mails eingesetzt">
              <TextInput value={s.absenderName} onChange={(v) => setSettings({ absenderName: v })} />
            </Field>
            <Field label="Absender-E-Mail">
              <TextInput value={s.absenderEmail} onChange={(v) => setSettings({ absenderEmail: v })} type="email" />
            </Field>
          </div>
          <Callout icon="i">
            Die Standardtexte der E-Mails stehen unter <strong>Vorlagen</strong> in der Seitenleiste. Sie gelten
            für alle Projekte; Absender und Fristenrechnung bleiben projektbezogen.
          </Callout>
        </div>
      </Card>

      <Card>
        <CardHeader
          titel="Export"
          sub="Planläufe als Excel-Datei oder PDF ausgeben"
          actions={
            <button type="button" className="btn btn-outline btn-sm" onClick={() => setExportOffen(true)}>
              <Icon name="export" size={13} /> Export
            </button>
          }
        />
        <div className="card-pad">
          <p className="small muted">
            Auswahl der Einträge nach Planpaketen gegliedert, wahlweise als Kurz- oder Langfassung – auch über „Export“ im Reiter „Planläufe“.
          </p>
        </div>
      </Card>

      {!archivierbar ? null : (
        <Card>
          <CardHeader
            titel="Projekt archivieren"
            sub="Nimmt das Projekt aus Übersicht und Seitenleiste – es bleibt erhalten und lässt sich zurückholen"
          />
          <div className="card-pad">
            <ArchivKnopf bereich="planlauf" lokaleId={project.id} />
          </div>
        </Card>
      )}

      <Card>
        <CardHeader titel="Projekt löschen" sub="Entfernt Pläne, Rollen und Planläufe dauerhaft" />
        <div className="card-pad">
          <button type="button" className="btn btn-danger" onClick={() => setLoeschen(true)}>
            <Icon name="loeschen" size={14} /> Projekt löschen
          </button>
        </div>
      </Card>

      {exportOffen ? <ExportDialog project={project} onClose={() => setExportOffen(false)} /> : null}
      {projektDialog ? <ProjektDialog project={project} onClose={() => setProjektDialog(false)} /> : null}
      {loeschen ? (
        <ConfirmDialog
          titel="Projekt löschen?"
          text={`„${project.name}“ wird mit allen Plänen, Kontakten und Planläufen gelöscht.${loeschHinweis}`}
          onConfirm={() => {
            deleteProject(project.id);
            toast('Projekt gelöscht.');
            navigate({ view: 'projekte' });
          }}
          onClose={() => setLoeschen(false)}
        />
      ) : null}
    </div>
  );
}
