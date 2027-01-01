/** Projektarbeitsbereich mit Reitern für alle projektbezogenen Funktionen. */
import { ArchivHinweis } from '../../../gemeinsam/ProjektBereiche';
import { Reiter } from '../../../shared/ui';
import type { Project } from '../domain/types';
import type { ProjektTab, Route } from '../lib/router';
import { RollenFunktionen } from './projekt/RollenFunktionen';
import { Einstellungen } from './projekt/Einstellungen';
import { PflichtenheftSeite } from './projekt/pflichtenheft/Pflichtenheft';
import { Plaene } from './projekt/Plaene';
import { Uebersicht } from './projekt/Uebersicht';
import { Workflows } from './Workflows';
import '../components/planlauf.css';

const TABS: { id: ProjektTab; label: string }[] = [
  { id: 'uebersicht', label: 'Planläufe' },
  { id: 'plaene', label: 'Planliste' },
  { id: 'rollen', label: 'Funktion' },
  { id: 'ketten', label: 'Workflows' },
  { id: 'pflichtenheft', label: 'Pflichtenheft' },
  { id: 'einstellungen', label: 'Einstellungen' },
];

export function ProjektDetail({
  project,
  tab,
  navigate,
}: {
  project: Project;
  tab: ProjektTab;
  navigate: (r: Route) => void;
}) {
  const gotoTab = (t: ProjektTab) => navigate({ view: 'projekt', projectId: project.id, tab: t });
  // Aus der Planliste geöffnet, führt „Zurück“ im Planlauf wieder dorthin – sonst in den Reiter „Planläufe“
  const oeffneLauf = (runId: string) =>
    navigate({ view: 'planlauf', projectId: project.id, runId, von: tab === 'plaene' ? 'plaene' : undefined });

  return (
    <div className="stack">
      <ArchivHinweis bereich="planlauf" lokaleId={project.id} />
      <Reiter
        className="pl-projektreiter"
        wahl={tab}
        onWahl={gotoTab}
        optionen={TABS.map((t) => ({ wert: t.id, label: t.label }))}
      />

      {tab === 'uebersicht' ? <Uebersicht project={project} gotoTab={gotoTab} oeffneLauf={oeffneLauf} /> : null}
      {tab === 'plaene' ? <Plaene project={project} oeffneLauf={oeffneLauf} /> : null}
      {tab === 'rollen' ? <RollenFunktionen project={project} gotoTab={gotoTab} /> : null}
      {tab === 'ketten' ? <Workflows projectId={project.id} /> : null}
      {tab === 'pflichtenheft' ? <PflichtenheftSeite key={project.id} project={project} gotoTab={gotoTab} /> : null}
      {tab === 'einstellungen' ? <Einstellungen project={project} navigate={navigate} /> : null}

    </div>
  );
}
