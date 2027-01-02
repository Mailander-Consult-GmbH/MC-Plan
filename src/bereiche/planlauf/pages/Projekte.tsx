/**
 * Projektliste mit Anlage- und Bearbeitungsdialog. Die Kacheln nennen nur
 * Projektnummer, Projektname, Beschreibung und die anderen Bereiche des
 * Projekts. Trifft die Suche kein Projekt, sucht sie in den Plänen: Die Kachel
 * nennt dann den gefundenen Plan statt der Beschreibung und öffnet die Planliste
 * mit derselben Suche. Darunter die im Bereich
 * archivierten Projekte und – grau hinterlegt – Projekte aus anderen Bereichen
 * zum Übernehmen (Projektregister, src/gemeinsam/). Ob ein neues Projekt den
 * Stern bekommt, sagt `neuesProjektMarkieren` (domain/markierung.ts);
 * „Projekt bearbeiten“ ändert ihn nicht.
 */
import { useState } from 'react';
import {
  ArchivAbschnitt,
  BereichsMarken,
  FremdeProjekte,
  VerknuepfungsHinweis,
  useArchivierte,
  useSucheOhneTreffer,
} from '../../../gemeinsam/ProjektBereiche';
import { projektTitel } from '../../../gemeinsam/register';
import { vorgabeFeiertage } from '../domain/feiertage';
import { neuesProjektMarkieren } from '../domain/markierung';
import { leereStammdaten, type Project } from '../domain/types';
import { planlisteMitSuche } from '../lib/listenZustand';
import type { Route } from '../lib/router';
import { CodierungText, eintragName } from '../components/common';
import { useErfolgsmeldung } from '../components/useErfolgsmeldung';
import { useSternUmschalten } from '../components/useSternUmschalten';
import { useStore } from '../store/store';
import { nachProjektnummer } from './Dashboard';
import { today } from '../../../shared/dates';
import { nachSuche } from '../../../shared/suche';
import { useToast } from '../../../shared/toast';
import { Callout, Card, EmptyState, Field, Modal, Search, TextArea, TextInput, beiEnter } from '../../../shared/ui';
import { Icon } from '../../../shared/icons';

export function Projekte({ navigate }: { navigate: (r: Route) => void }) {
  const { data, ladeZustand } = useStore();
  const sternUmschalten = useSternUmschalten();
  const [suche, setSuche] = useState('');
  const [dialog, setDialog] = useState<{ project?: Project } | null>(null);

  const passend = nachSuche(data.projects, suche, (p) => [p.name, p.nummer, p.gNummer, p.beschreibung]);
  // Nur wenn kein Projekt selbst passt: Codierung und Titel der Pläne und Planverzeichnisse. Ein kopierter
  // Dateiname trägt „.pdf“, die Codierung nicht.
  const planSuche = suche.trim().replace(/\s*\.pdf$/i, '');
  const plaene =
    passend.length === 0 && planSuche
      ? nachSuche(data.documents.filter((d) => d.kind !== 'paket'), planSuche, (d) => [d.nummer, d.titel])
      : [];
  const mitPlan = new Set(plaene.map((d) => d.projectId));
  // Nach der Projektnummer – wie in Seitenleiste und Übersicht
  const projekte = (plaene.length > 0 ? data.projects.filter((p) => mitPlan.has(p.id)) : passend).sort(nachProjektnummer);
  const archiviert = useArchivierte('planlauf');
  const aktive = projekte.filter((p) => !archiviert.has(p.id));
  const archivierte = projekte.filter((p) => archiviert.has(p.id));
  const nurArchivierte = archivierte.length > 0 && !suche.trim();
  const ohneTreffer = useSucheOhneTreffer('planlauf', suche, archivierte.length, ladeZustand === 'ok');

  const karte = (p: Project) => {
    const gefunden = plaene.filter((d) => d.projectId === p.id);
    const weitere = gefunden.length - 1;
    return (
      <button
        key={p.id}
        type="button"
        className="card card-click gem-kachel"
        onClick={() => {
          if (gefunden.length > 0) planlisteMitSuche(p.id, planSuche);
          navigate({ view: 'projekt', projectId: p.id, tab: gefunden.length > 0 ? 'plaene' : 'uebersicht' });
        }}
      >
        <div className="card-pad">
          <div className="row-between" style={{ alignItems: 'flex-start' }}>
            <div style={{ minWidth: 0 }}>
              <div className="mono tertiary">{p.nummer}</div>
              <h2 style={{ marginTop: 2 }}>{p.name}</h2>
              {gefunden.length > 0 ? (
                // Ungekürzt, auch schmal: Nach der Codierung wurde gesucht
                <div className="small muted wrap-anywhere" style={{ marginTop: 3 }}>
                  <CodierungText text={eintragName(gefunden[0])} />
                  {weitere > 0 ? ` +\u00a0${weitere}\u00a0${weitere === 1 ? 'weiterer' : 'weitere'}` : null}
                </div>
              ) : p.beschreibung ? (
                <div className="small muted truncate" style={{ marginTop: 3 }} title={p.beschreibung}>
                  {p.beschreibung}
                </div>
              ) : null}
            </div>
            <span className="row" style={{ gap: 6 }}>
              <span
                role="button"
                tabIndex={0}
                className={`stern ${p.markiert ? 'aktiv' : ''}`}
                aria-pressed={p.markiert}
                aria-label="Projekt markieren"
                title={p.markiert ? 'Markierung aufheben' : 'Projekt markieren – erscheint in Übersicht, Fristen & Erinnerungen und Seitenleiste'}
                onClick={(e) => {
                  e.stopPropagation();
                  sternUmschalten(p.id);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    e.stopPropagation();
                    sternUmschalten(p.id);
                  }
                }}
              >
                <Icon name="stern" size={16} />
              </span>
            </span>
          </div>
          <BereichsMarken bereich="planlauf" lokaleId={p.id} />
        </div>
      </button>
    );
  };

  return (
    <div className="stack">
      <div className="row-between wrap">
        <div className="row wrap">
          <Search value={suche} onChange={setSuche} placeholder="Projekt, Plan, Nummer …" />
          <span className="small tertiary">
            Mit Stern markierte Projekte erscheinen in Übersicht, Fristen & Erinnerungen und Seitenleiste.
          </span>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setDialog({})}>
          <Icon name="plus" size={14} /> Neues Projekt
        </button>
      </div>

      {aktive.length === 0 && suche.trim() ? (
        // Suche ohne Treffer ist kein leerer Bestand – kein Anlegen-Knopf; Treffer im Archiv und in anderen
        // Bereichen stehen darunter, der Text nennt sie (useSucheOhneTreffer)
        <Card>
          <EmptyState icon="projekt" titel={ohneTreffer.titel} text={ohneTreffer.text} />
        </Card>
      ) : aktive.length === 0 ? (
        <Card>
          <EmptyState
            icon="projekt"
            // Sind alle Projekte archiviert, liest sich „Kein Projekt gefunden“, als gäbe es keines
            titel={nurArchivierte ? 'Kein aktives Projekt' : 'Kein Projekt gefunden'}
            text={
              nurArchivierte
                ? 'Alle Projekte dieses Bereichs sind archiviert – sie stehen unten unter „Archiv“.'
                : 'Legen Sie ein Projekt an oder übernehmen Sie eines aus einem anderen Bereich, um Planpakete und Planläufe zu verwalten.'
            }
            action={
              <button type="button" className="btn btn-primary" onClick={() => setDialog({})}>
                <Icon name="plus" size={14} /> Neues Projekt
              </button>
            }
          />
        </Card>
      ) : (
        <div className="grid grid-2">{aktive.map(karte)}</div>
      )}

      <ArchivAbschnitt anzahl={archivierte.length}>{archivierte.map(karte)}</ArchivAbschnitt>
      {/* Nur bei geladenem Bestand: Sonst sähe das Register die Übernahme vor, angelegt würde nichts */}
      {ladeZustand === 'ok' ? <FremdeProjekte bereich="planlauf" suche={suche} /> : null}

      {dialog ? <ProjektDialog project={dialog.project} onClose={() => setDialog(null)} navigate={navigate} /> : null}
    </div>
  );
}

export function ProjektDialog({
  project,
  onClose,
  navigate,
}: {
  project?: Project;
  onClose: () => void;
  navigate?: (r: Route) => void;
}) {
  const { data, addProject, updateProject, addRoles, toggleMarkiert } = useStore();
  const toast = useToast();
  const melden = useErfolgsmeldung();
  const [form, setForm] = useState({
    nummer: project?.nummer ?? '',
    gNummer: project?.gNummer ?? '',
    name: project?.name ?? '',
    beschreibung: project?.beschreibung ?? '',
  });

  const set = <K extends keyof typeof form>(key: K, wert: (typeof form)[K]) =>
    setForm((f) => ({ ...f, [key]: wert }));

  // Trägt ein anderes Projekt des Bereichs die Nummer schon, sagt es ein Hinweis – ohne das Speichern zu
  // sperren. Verglichen wird wie im Abgleich mit dem Projektregister: ohne Leerzeichen am Rand und ohne
  // Groß-/Kleinschreibung. Von mehreren nennt er ein aktives vor einem archivierten.
  const archiviert = useArchivierte('planlauf');
  const nummer = form.nummer.trim().toLowerCase();
  const gleicheNummer = nummer
    ? data.projects.filter((p) => p.id !== project?.id && p.nummer.trim().toLowerCase() === nummer)
    : [];
  const vergeben = gleicheNummer.find((p) => !archiviert.has(p.id)) ?? gleicheNummer[0];

  const speichern = () => {
    if (!form.name.trim()) {
      toast('Bitte einen Projektnamen angeben.');
      return;
    }
    // Leerzeichen am Rand gehen nicht in den Bestand – die Nummer verknüpft das Projekt mit den anderen Bereichen
    const werte = { ...form, name: form.name.trim(), nummer: form.nummer.trim(), gNummer: form.gNummer.trim() };
    if (project) {
      updateProject(project.id, werte);
      toast('Projekt aktualisiert.');
      onClose();
      return;
    }
    // Der Stern nur, wenn er kein anderes Projekt ausblendet. Angelegt wird mit ihm und er erst danach
    // weggenommen: So entstehen auch ohne Stern der eigene Kontakt und seine Funktion Planlaufmanagement
    // (eigeneKontakteSichern) – das Projekt steht da wie eines, dessen Stern man selbst weggenommen hat
    const mitStern = neuesProjektMarkieren(data.projects, archiviert);
    const id = addProject({
      ...werte,
      markiert: true,
      stammdaten: leereStammdaten(),
      settings: {
        erinnerungVorlaufTage: 5,
        fristenInArbeitstagen: true,
        // Gesetzliche Feiertage Baden-Württembergs des laufenden und der zwei folgenden Jahre
        feiertage: vorgabeFeiertage(today()),
        absenderName: '',
        absenderEmail: '',
      },
    });
    // Funktionen als Projektfunktionen übernehmen – alle in einem Schritt
    addRoles(
      data.standardRollen.map((r) => ({
        projectId: id,
        name: r.name,
        kuerzel: r.kuerzel,
        farbe: r.farbe,
        beschreibung: r.beschreibung,
        art: r.art,
        gewerk: r.gewerk,
        seite: r.seite ?? null,
      })),
    );
    if (!mitStern) toggleMarkiert(id);
    melden('Projekt angelegt – die Funktionen wurden übernommen.');
    onClose();
    navigate?.({ view: 'projekt', projectId: id, tab: 'uebersicht' });
  };

  return (
    <Modal
      titel={project ? 'Projekt bearbeiten' : 'Neues Projekt'}
      sub={project ? project.nummer : 'Grunddaten erfassen'}
      onClose={onClose}
      // Ein Klick daneben verwirft die Eingaben nicht
      klickDanebenSchliesst={false}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Abbrechen
          </button>
          <button type="button" className="btn btn-primary" onClick={speichern}>
            {project ? 'Speichern' : 'Projekt anlegen'}
          </button>
        </>
      }
    >
      <div className="form-grid">
        <Field label="Projektnummer">
          <TextInput value={form.nummer} onChange={(v) => set('nummer', v)} placeholder="K1234" onKeyDown={beiEnter(speichern)} />
        </Field>
        <Field label="G-Nummer">
          <TextInput value={form.gNummer} onChange={(v) => set('gNummer', v)} placeholder="G.011606148" onKeyDown={beiEnter(speichern)} />
        </Field>
        <Field label="Projektname" full>
          <TextInput value={form.name} onChange={(v) => set('name', v)} placeholder="Neubau …" onKeyDown={beiEnter(speichern)} />
        </Field>
        <Field label="Beschreibung" full>
          <TextArea value={form.beschreibung} onChange={(v) => set('beschreibung', v)} rows={3} />
        </Field>
        {vergeben ? (
          <div className="full">
            <Callout ton="warn" icon="!" role="status">
              Die Projektnummer trägt schon „{projektTitel(vergeben)}“{archiviert.has(vergeben.id) ? ' (im Archiv)' : ''}.{' '}
              {project
                ? 'Beim Speichern tragen beide Projekte dieselbe Nummer.'
                : 'Beim Anlegen entsteht ein zweites Projekt mit derselben Nummer.'}
            </Callout>
          </div>
        ) : null}
      </div>
      {project ? null : <VerknuepfungsHinweis bereich="planlauf" nummer={form.nummer} />}
    </Modal>
  );
}
