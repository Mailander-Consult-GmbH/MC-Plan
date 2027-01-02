/**
 * Projekteinstellungen: Projektdaten, Stammdaten, Fristenrechnung, E-Mails (Absender), Export, Archivieren und Löschen.
 * Die E-Mail-Vorlagen gelten für alle Projekte und stehen auf der Seite „Vorlagen“ – hier nur der Verweis.
 */
import { useState } from 'react';
import { ArchivKnopf, useArchivierbar, useLoeschHinweis } from '../../../../gemeinsam/ProjektBereiche';
import { absenderVorgabe } from '../../domain/email';
import { type Project } from '../../domain/types';
import type { Route } from '../../lib/router';
import { useStore } from '../../store/store';
import { tageEinheit } from '../../domain/zaehlweise';
import { useToast } from '../../../../shared/toast';
import { ProjektDialog } from '../Projekte';
import { FreieTageFeld } from '../../components/FreieTage';
import { FristEingabe } from '../../components/FristEingabe';
import { ExportDialog } from './ExportDialog';
import { StammdatenKarte } from './Stammdaten';
import {
  Card,
  CardHeader,
  ConfirmDialog,
  Field,
  TextInput,
} from '../../../../shared/ui';
import { Icon } from '../../../../shared/icons';

export function Einstellungen({ project, navigate }: { project: Project; navigate: (r: Route) => void }) {
  const { data, updateProject, deleteProject } = useStore();
  const toast = useToast();
  const [projektDialog, setProjektDialog] = useState(false);
  const [loeschen, setLoeschen] = useState(false);
  const [exportOffen, setExportOffen] = useState(false);
  const loeschHinweis = useLoeschHinweis('planlauf', project.id);
  // Die Karte steht nur, wenn es etwas zu archivieren gibt (nicht archiviert, dem Register bekannt)
  const archivierbar = useArchivierbar('planlauf', project.id);

  const s = project.settings;
  // Ohne eigenen Absender gilt die Person unter „Angemeldet als“ – sie steht als Vorschlag in den Feldern
  const absender = absenderVorgabe(data.bearbeiter);
  const setSettings = (patch: Partial<typeof s>) => updateProject(project.id, { settings: { ...s, ...patch } });

  return (
    <div className="stack">
      {/* id: Ziel des Sprungs aus „Vor der Ausgabe prüfen“ im Reiter „Pflichtenheft“ */}
      <Card id="projekt-projektdaten">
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
        {/* Fristen zählen stets in Arbeitstagen (domain/zaehlweise.ts) – eine Wahl gibt es seit Fassung 20 nicht mehr */}
        <CardHeader
          titel="Fristenrechnung"
          sub="Grundlage der Soll-Termine und der Ampel – Fristen zählen in Arbeitstagen (Mo–Fr ohne Feiertage und freie Tage)"
        />
        <div className="card-pad">
          <div className="form-grid">
            {/* Die Vorlaufzeit zählt wie die Fristen in Arbeitstagen (zaehlweise.vorlaufVon) */}
            <Field
              label={`Vorlaufzeit „Demnächst fällig“ (${tageEinheit()})`}
              hint="Ein anstehender Schritt gilt als „demnächst fällig“, sobald bis zu seinem Soll höchstens so viele Arbeitstage bleiben."
            >
              <FristEingabe
                wert={s.erinnerungVorlaufTage}
                onWert={(tage) => setSettings({ erinnerungVorlaufTage: tage })}
                stellen={2}
                leerBeimVerlassen
              />
            </Field>
            {/* Feiertage Baden-Württembergs mit Namen, freie Zeiträume zusammengefasst (components/FreieTage.tsx) */}
            <Field label="Feiertage und freie Tage" full hint="Werden bei der Fristenrechnung übersprungen.">
              <FreieTageFeld project={project} />
            </Field>
          </div>
        </div>
      </Card>

      <Card>
        {/* Die mitgelieferten Vorlagen enden ohne Gruß und Absender (domain/seed.ts) */}
        <CardHeader titel="E-Mails" sub="Für den Platzhalter „Absender“ in den Texten unter „Vorlagen“ – die Signatur hängt Outlook an" />
        <div className="card-pad">
          <div className="form-grid">
            <Field label="Absendername">
              <TextInput
                value={s.absenderName}
                vorschlag={absender.name}
                onChange={(v) => setSettings({ absenderName: v })}
              />
            </Field>
            <Field label="Absender-E-Mail">
              <TextInput
                value={s.absenderEmail}
                vorschlag={absender.email}
                onChange={(v) => setSettings({ absenderEmail: v })}
                type="email"
              />
            </Field>
          </div>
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
            sub="Nimmt das Projekt aus Übersicht, Fristen & Erinnerungen und Seitenleiste – es lässt sich zurückholen"
          />
          <div className="card-pad">
            <ArchivKnopf bereich="planlauf" lokaleId={project.id} />
          </div>
        </Card>
      )}

      <Card>
        <CardHeader titel="Projekt löschen" sub="Entfernt Pläne, Funktionen und Planläufe dauerhaft" />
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
