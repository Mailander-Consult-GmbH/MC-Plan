/**
 * Reiter „Planläufe“ eines Projekts: Kennzahlen und die Liste der Planläufe.
 *
 * Die Liste hat eine Mehrfachauswahl (Menge von Zeilenschlüsseln wie im
 * Export: Lauf-ID bzw. ID eines mitlaufenden Plans). Sie wird bei jedem
 * Filterwechsel auf die angezeigten Einträge beschnitten. Solange etwas gewählt
 * ist, bietet die Leiste unten im Fenster (AuswahlLeiste) Sammelaktionen an; vor „Schritte erledigen …“,
 * „Erinnern …“ und „Versandmail …“ wird die Auswahl in Planläufe aufgelöst (ohne Dubletten,
 * gewählte mitlaufende Pläne wirken auf den Lauf ihres Verzeichnisses).
 * Die Kacheln „Demnächst fällige Planläufe“ und „Überfällige Planläufe“ zählen
 * Planläufe wie die Liste (Status je Lauf, `statusVon`) und zeigen beim Klick
 * genau diese Menge (Statusfilter, übrige Filter zurückgesetzt).
 *
 * Wer aus der Liste einen Planlauf öffnet und zurückkommt („Zurück“ im Planlauf,
 * Zurück des Browsers), findet Suche, Filter, Gliederung, Auswahl und die Stelle
 * der Liste wieder vor (lib/listenZustand.ts; Sortierung und Aufgeklapptes hält
 * PlanlaufListe ebenso); jeder andere Einstieg beginnt mit der Vorgabe.
 */
import { useRef, useState } from 'react';
import { eigenstaendigeLaeufe } from '../../domain/engine';
import {
  anstehendeSchritte,
  auswahlAufloesen,
  massgeblicheLaeufe,
  mitlaufendHinweis,
  mittlererFortschritt,
  statusWerte,
  waehlbareSchluessel,
} from '../../domain/uebersicht';
import { vorlaufVon } from '../../domain/zaehlweise';
import { ExportDialog } from './ExportDialog';
import { Icon } from '../../../../shared/icons';
import { istAktuellerLauf, type Contact, type DocumentKind, type ID, type Project } from '../../domain/types';
import type { ProjektTab } from '../../lib/router';
import { LISTE, useGemerkt, useWiederhergestellt } from '../../lib/listenZustand';
import { useStore } from '../../store/store';
import { nachSuche } from '../../../../shared/suche';
import { Card, CardHeader, EmptyState, Progress, Search, Segmented, Stat } from '../../../../shared/ui';
import { AuswahlLeiste } from '../../components/AuswahlLeiste';
import { PlanlaufListe } from '../../components/PlanlaufListe';
import { SammelErledigen } from '../../components/SammelErledigen';
import { SammelErinnern } from '../../components/SammelErinnern';
import { FeiertageHinweis } from '../../components/FreieTage';
import '../../components/auswahl.css';

/** Auswahl der Statusspalte – laufende Läufe nach ihrer Ampel. */
const STATUS_FILTER = [
  { value: 'angekuendigt', label: 'Angekündigt' },
  { value: 'geplant', label: 'Im Plan' },
  { value: 'faellig', label: 'Demnächst fällig' },
  { value: 'ueberfaellig', label: 'Überfällig' },
  { value: 'abgeschlossen', label: 'Abgeschlossen' },
  { value: 'abgebrochen', label: 'Abgebrochen' },
];

export function Uebersicht({
  project,
  gotoTab,
  oeffneLauf,
}: {
  project: Project;
  gotoTab: (t: ProjektTab) => void;
  oeffneLauf: (runId: string) => void;
}) {
  const { data } = useStore();
  // Zustand der Liste – gemerkt, damit sie nach der Rückkehr aus einem Planlauf wieder so dasteht (useGemerkt)
  const liste = LISTE.planlaeufe(project.id);
  // Gliederung der Planlaufliste: Pakete allein oder mit ihren Einträgen.
  // Pläne eines Planverzeichnisses hängen am Dreieck der Verzeichniszeile.
  const [ebene, setEbene] = useGemerkt<'1' | '2'>(liste, 'ebene', '2');
  // Filter der Planlaufliste
  const [suche, setSuche] = useGemerkt(liste, 'suche', '');
  const [gewerkFilter, setGewerkFilter] = useGemerkt(liste, 'gewerk', '');
  const [statusFilter, setStatusFilter] = useGemerkt(liste, 'status', '');
  const [personFilter, setPersonFilter] = useGemerkt(liste, 'person', '');
  /** Nach der Rückkehr aus einem Planlauf: gemerkte Filter einmal gegen die heutigen Auswahllisten prüfen. */
  const wiederhergestellt = useWiederhergestellt(liste);
  const [filterPruefen, setFilterPruefen] = useState(wiederhergestellt);
  const [exportOffen, setExportOffen] = useState(false);
  /** Gewählte Zeilen der Liste (Lauf-ID bzw. ID eines mitlaufenden Plans). */
  const [auswahl, setAuswahl] = useGemerkt<Set<ID>>(liste, 'auswahl', () => new Set());
  /** Offene Sammelaktion – die Läufe werden beim Öffnen festgehalten. */
  const [aktion, setAktion] = useState<
    | { art: 'erledigen' | 'erinnern' | 'versand'; runIds: ID[]; hinweise: string[] }
    | { art: 'export' }
    | null
  >(null);
  const dokumente = data.documents.filter((d) => d.projectId === project.id);
  // Ohne die Läufe von Plänen, die in einem Planverzeichnis mitlaufen
  const laeufe = eigenstaendigeLaeufe(data.documents, data.runs).filter(
    (r) => r.projectId === project.id,
  );
  const aktiv = laeufe.filter((r) => r.status === 'laufend');
  // Ersetzte Indexstände zählen nicht – je Eintrag nur der aktuelle Lauf
  const abgeschlossen = laeufe.filter((r) => r.status === 'abgeschlossen' && istAktuellerLauf(r));

  // Je Eintrag der maßgebliche Lauf – der laufende, sonst der abgeschlossene;
  // abgebrochene Läufe stehen gesammelt am Ende (dieselbe Auswahl wie im Export).
  const massgeblich = massgeblicheLaeufe(data, project.id);
  /**
   * Status eines Laufs als Filterwerte – je anstehendem Schritt seine Ampel,
   * solange der Eingang beim Planlaufmanagement aussteht „angekündigt“ (ist er
   * demnächst fällig oder überfällig, zählt die Frist). Der Filter trifft einen
   * Lauf, sobald einer seiner Schritte passt.
   */
  const statusVon = (r: (typeof laeufe)[number]) =>
    statusWerte(r, anstehendeSchritte(r), vorlaufVon(project));

  // Suche, Status und Personenauswahl über alle anstehenden Schritte (parallele Zweige). Gesucht wird in dem,
  // was die Zeile zeigt; Gewerk und Index sind eine Angabe wie in der Planliste („LST b“), ebenso Vor- und
  // Nachname. Nicht gesucht wird im Namen des Workflows und in „Aktueller Stand“ – „Freigabe“ träfe sonst
  // auch jeden Lauf, der sie schon hinter sich hat.
  const gesucht = nachSuche(massgeblich, suche, (r) => {
    const doc = data.documents.find((d) => d.id === r.documentId);
    // Pläne eines Verzeichnisses gehören zu dessen Paket
    const elternId = doc?.kind === 'plan' ? doc.parentId : null;
    const paketId = (elternId ? dokumente.find((d) => d.id === elternId)?.paketId : undefined) ?? doc?.paketId;
    const paket = paketId ? dokumente.find((d) => d.id === paketId) : undefined;
    // Ein abgebrochener Lauf zeigt seinen eigenen Index, der Eintrag steht längst auf dem nächsten
    const index = r.status === 'abgebrochen' ? r.index : doc?.index;
    const schritte = anstehendeSchritte(r).flatMap((s) => {
      const person = data.contacts.find((c) => c.id === s.contactId);
      return [s.name, s.roleName, person ? `${person.vorname} ${person.nachname}` : ''];
    });
    return [doc?.nummer, doc?.titel, `${doc?.gewerk ?? ''} ${index ?? ''}`, r.name, ...schritte, paket?.titel];
  });
  const gefiltert = gesucht.filter(
    (r) =>
      (!gewerkFilter || (data.documents.find((d) => d.id === r.documentId)?.gewerk ?? '') === gewerkFilter) &&
      (!statusFilter || (statusVon(r) as string[]).includes(statusFilter)) &&
      (!personFilter || anstehendeSchritte(r).some((s) => s.contactId === personFilter)),
  );

  // Auswahllisten aus dem Bestand des Projekts
  const gewerke = [...new Set(dokumente.map((d) => d.gewerk).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b, 'de'),
  );
  const personenIds = [
    ...new Set(
      massgeblich
        .flatMap((r) => anstehendeSchritte(r).map((s) => s.contactId))
        .filter((id): id is string => Boolean(id)),
    ),
  ];
  const personen = personenIds
    .map((id) => data.contacts.find((c) => c.id === id))
    .filter((c): c is Contact => Boolean(c))
    .sort((a, b) => a.nachname.localeCompare(b.nachname, 'de'));

  // Ein gemerkter Filter, den die Auswahl der Spalte nicht mehr führt (etwa die Person, deren letzter Schritt
  // im Planlauf erledigt wurde), fällt auf „alle“ zurück – die Spalte zeigte ihn sonst nicht und filterte doch
  if (filterPruefen) {
    setFilterPruefen(false);
    if (gewerkFilter && !gewerke.includes(gewerkFilter)) setGewerkFilter('');
    if (personFilter && !personen.some((c) => c.id === personFilter)) setPersonFilter('');
  }

  const filterAktiv = Boolean(suche || gewerkFilter || statusFilter || personFilter);

  // Auswahl: nur angezeigte, nicht abgebrochene Einträge sind wählbar. Bei
  // jedem Filterwechsel wird sie auf das Angezeigte beschnitten.
  const waehlbar = waehlbareSchluessel(data.documents, gefiltert);
  const filterSchluessel = [suche, gewerkFilter, statusFilter, personFilter].join('\u0000');
  const [zuletztGefiltert, setZuletztGefiltert] = useState(filterSchluessel);
  if (zuletztGefiltert !== filterSchluessel) {
    setZuletztGefiltert(filterSchluessel);
    setAuswahl((alt) => new Set([...alt].filter((id) => waehlbar.has(id))));
  }
  const gewaehlt = new Set([...auswahl].filter((id) => waehlbar.has(id)));
  const auswahlAendern = (ids: string[], an: boolean) =>
    setAuswahl((alt) => {
      const neu = new Set(alt);
      ids.forEach((id) => (an ? neu.add(id) : neu.delete(id)));
      return neu;
    });
  const aufgeloest = auswahlAufloesen(data.documents, gefiltert, gewaehlt);
  const laufendGewaehlt = aufgeloest.laeufe.filter((r) => r.status === 'laufend');
  const sammelAktion = (art: 'erledigen' | 'erinnern' | 'versand') =>
    setAktion({
      art,
      runIds: laufendGewaehlt.map((r) => r.id),
      hinweise: aufgeloest.mitlaufend.filter((m) => m.lauf.status === 'laufend').map(mitlaufendHinweis),
    });
  const filterLoeschen = () => {
    setSuche('');
    setGewerkFilter('');
    setStatusFilter('');
    setPersonFilter('');
  };

  /**
   * Kacheln „Demnächst fällige Planläufe“ und „Überfällige Planläufe“: zeigen genau die gezählten Läufe –
   * übrige Filter zurück, Statusfilter gesetzt – und rollen zur Liste.
   */
  const listeRef = useRef<HTMLDivElement>(null);
  const nachStatus = (wert: 'faellig' | 'ueberfaellig') => {
    filterLoeschen();
    setStatusFilter(wert);
    listeRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  // Planläufe wie die Liste: ein Lauf zählt, sobald einer seiner anstehenden Schritte passt
  const faellig = massgeblich.filter((r) => (statusVon(r) as string[]).includes('faellig')).length;
  const ueberfaellig = massgeblich.filter((r) => (statusVon(r) as string[]).includes('ueberfaellig')).length;
  const anzahl = (art: DocumentKind) => dokumente.filter((d) => d.kind === art).length;

  // Gesamtfortschritt: Mittel der (nach Fristen gewichteten) Lauf-Werte ohne abgebrochene
  const gesamt = mittlererFortschritt(data, laeufe);

  return (
    <div className="stack">
      {/* Rechnet das Projekt in Arbeitstagen ohne Feiertage für dieses oder nächstes Jahr: Hinweis mit „Feiertage übernehmen …“ */}
      <FeiertageHinweis project={project} />
      <Card>
        <div className="kennzahlen">
          <Stat wert={anzahl('paket')} label="Planpakete" onClick={() => gotoTab('plaene')} />
          <Stat wert={anzahl('verzeichnis')} label="Planverzeichnisse" onClick={() => gotoTab('plaene')} />
          <Stat wert={anzahl('plan')} label="Pläne" onClick={() => gotoTab('plaene')} />
          <Stat wert={faellig} label="Demnächst fällige Planläufe" ton={faellig ? 'orange' : ''} onClick={() => nachStatus('faellig')} />
          <Stat
            wert={ueberfaellig}
            label="Überfällige Planläufe"
            ton={ueberfaellig ? 'red' : 'green'}
            onClick={() => nachStatus('ueberfaellig')}
          />
        </div>
        <div className="card-pad row" style={{ gap: 14 }}>
          <span className="small muted" style={{ flex: 'none' }}>
            Gesamtfortschritt der Planläufe
          </span>
          <span style={{ flex: 1 }}>
            <Progress wert={gesamt} />
          </span>
          <b className="small" style={{ flex: 'none', minWidth: 38, textAlign: 'right' }}>{gesamt}%</b>
        </div>
      </Card>

      <div ref={listeRef} className="pll-anker">
      {/* data-fokus-liste: Verschwindet ein Haken (Lauf abgeschlossen, Zeile aus dem Filter), bleibt der Fokus in der Karte */}
      <Card data-fokus-liste="">
        <CardHeader
          titel="Planläufe"
          sub={
            filterAktiv
              ? `${gefiltert.length} von ${massgeblich.length} ${massgeblich.length === 1 ? 'Eintrag' : 'Einträgen'} · Spaltenüberschrift klicken zum Sortieren`
              : `${aktiv.length} laufend · ${abgeschlossen.length} abgeschlossen · Spaltenüberschrift klicken zum Sortieren`
          }
          actions={
            <span className="row wrap" style={{ gap: 10 }}>
              <Search value={suche} onChange={setSuche} placeholder="Nummer, Titel, Person …" />
              <Segmented<'1' | '2'>
                value={ebene}
                onChange={setEbene}
                options={[
                  { value: '1', label: 'Planpakete' },
                  // Ohne „+“ davor: Das Segment schaltet die Gliederung um, es fügt nichts hinzu
                  { value: '2', label: 'Pläne & Verzeichnisse' },
                ]}
              />
              {filterAktiv ? (
                <button type="button" className="btn btn-sm btn-ghost" onClick={filterLoeschen}>
                  Filter zurücksetzen
                </button>
              ) : null}
              <button type="button" className="btn btn-sm btn-outline" onClick={() => setExportOffen(true)}>
                <Icon name="export" size={13} /> Export
              </button>
            </span>
          }
        />
        {massgeblich.length === 0 ? (
          // Der Weg zum ersten Planlauf führt über die Planliste: In einem neuen Projekt startet er mit dem
          // ersten Eintrag, führt sie schon Pläne oder Verzeichnisse ohne Planlauf, im Eintrag selbst
          <EmptyState
            icon="kette"
            titel="Noch kein Planlauf"
            text={
              anzahl('plan') + anzahl('verzeichnis') > 0
                ? 'Die Einträge der Planliste haben keinen Planlauf – starten Sie ihn dort im Eintrag oder legen Sie einen neuen Eintrag an.'
                : 'Planläufe entstehen in der Planliste: Mit einem neuen Eintrag startet zugleich sein Planlauf.'
            }
            action={
              <button type="button" className="btn btn-primary" onClick={() => gotoTab('plaene')}>
                Zur Planliste
              </button>
            }
          />
        ) : gefiltert.length === 0 ? (
          <EmptyState
            icon="suche"
            titel="Kein Eintrag passt zum Filter"
            text="Setzen Sie die Filter zurück, um wieder alle Planläufe zu sehen."
            action={
              <button type="button" className="btn btn-primary" onClick={filterLoeschen}>
                Filter zurücksetzen
              </button>
            }
          />
        ) : (
          <PlanlaufListe
            project={project}
            runs={gefiltert}
            spaltenFilter={{
              werte: { gewerk: gewerkFilter, zustaendig: personFilter, status: statusFilter },
              setzen: (feld, wert) => {
                if (feld === 'gewerk') setGewerkFilter(wert);
                else if (feld === 'zustaendig') setPersonFilter(wert);
                else setStatusFilter(wert);
              },
              optionen: {
                gewerk: gewerke.map((g) => ({ value: g, label: g })),
                zustaendig: personen.map((c) => ({ value: c.id, label: `${c.vorname} ${c.nachname}` })),
                status: STATUS_FILTER,
              },
            }}
            alleRuns={laeufe}
            ebene={Number(ebene) as 1 | 2}
            auswahl={gewaehlt}
            onAuswahl={auswahlAendern}
            oeffneLauf={oeffneLauf}
          />
        )}
        {/* Gezählt werden die gewählten Zeilen – auch mitlaufende Pläne eines Verzeichnisses –, wie in der Planliste */}
        <AuswahlLeiste
          anzahl={gewaehlt.size}
          text={gewaehlt.size === 1 ? '1 Eintrag ausgewählt' : `${gewaehlt.size} Einträge ausgewählt`}
          onAufheben={() => setAuswahl(new Set())}
        >
          <button
            type="button"
            className="btn btn-sm btn-primary"
            disabled={laufendGewaehlt.length === 0}
            title={laufendGewaehlt.length === 0 ? 'Keiner der gewählten Planläufe läuft noch' : undefined}
            onClick={() => sammelAktion('erledigen')}
          >
            <Icon name="check" size={13} /> Schritte erledigen …
          </button>
          <button
            type="button"
            className="btn btn-sm btn-outline"
            disabled={laufendGewaehlt.length === 0}
            title={laufendGewaehlt.length === 0 ? 'Keiner der gewählten Planläufe läuft noch' : undefined}
            onClick={() => sammelAktion('erinnern')}
          >
            <Icon name="mail" size={13} /> Erinnern …
          </button>
          <button
            type="button"
            className="btn btn-sm btn-outline"
            disabled={laufendGewaehlt.length === 0}
            title={
              laufendGewaehlt.length === 0
                ? 'Keiner der gewählten Planläufe läuft noch'
                : 'Versandmail je Empfänger für die Pläne am Versandschritt'
            }
            onClick={() => sammelAktion('versand')}
          >
            <Icon name="mail" size={13} /> Versandmail …
          </button>
          <button type="button" className="btn btn-sm btn-outline" onClick={() => setAktion({ art: 'export' })}>
            <Icon name="export" size={13} /> Exportieren …
          </button>
        </AuswahlLeiste>
      </Card>
      </div>

      {exportOffen ? (
        <ExportDialog
          project={project}
          // Bei gesetztem Filter sind die Einträge vorgewählt, die die Liste zeigt –
          // mit den Plänen gebündelter Verzeichnisse und den abgebrochenen Läufen
          vorauswahl={
            filterAktiv
              ? new Set([...waehlbar, ...gefiltert.filter((r) => r.status === 'abgebrochen').map((r) => r.id)])
              : undefined
          }
          onClose={() => setExportOffen(false)}
        />
      ) : null}
      {aktion?.art === 'export' ? (
        <ExportDialog
          project={project}
          vorauswahl={gewaehlt}
          vorauswahlHinweis="Vorgewählt ist Ihre Auswahl im Reiter „Planläufe“."
          onClose={() => setAktion(null)}
        />
      ) : null}
      {aktion?.art === 'erledigen' ? (
        <SammelErledigen runIds={aktion.runIds} hinweise={aktion.hinweise} onClose={() => setAktion(null)} />
      ) : null}
      {aktion?.art === 'erinnern' || aktion?.art === 'versand' ? (
        <SammelErinnern
          art={aktion.art}
          runIds={aktion.runIds}
          hinweise={aktion.hinweise}
          onClose={() => setAktion(null)}
        />
      ) : null}
    </div>
  );
}
