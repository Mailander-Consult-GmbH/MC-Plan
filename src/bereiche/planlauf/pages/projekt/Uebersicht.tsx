/**
 * Reiter „Planläufe“ eines Projekts: Kennzahlen und die Liste der Planläufe.
 *
 * Die Liste hat eine Mehrfachauswahl (Menge von Zeilenschlüsseln wie im
 * Export: Lauf-ID bzw. ID eines mitlaufenden Plans). Sie wird bei jedem
 * Filterwechsel auf die angezeigten Einträge beschnitten. Solange etwas gewählt
 * ist, bietet eine Aktionsleiste Sammelaktionen an; vor „Schritte erledigen …“,
 * „Erinnern …“ und „Versandmail …“ wird die Auswahl in Planläufe aufgelöst (ohne Dubletten,
 * gewählte mitlaufende Pläne wirken auf den Lauf ihres Verzeichnisses).
 * Die Kacheln „Fällige Schritte“ und „Überfällige Schritte“ setzen den
 * Statusfilter der Liste. „Pläne mit Verzug ggü. Basis“ zählt die aktuellen
 * Läufe mit Verzug gegenüber dem Basisplan (Terminnachweis, je Lauf
 * zwischengespeichert), blendet die Spalte ein, filtert und sortiert danach.
 * Die Spalten zum Terminrisiko wählt „Spalten“ (TerminSpalten.tsx).
 *
 * „Auswahl aus Liste …“ (AuswahlAusListe, domain/lieferliste.ts) setzt die
 * Auswahl auf die aktuellen Läufe der Einträge einer eingefügten Liste von
 * Plancodierungen und die Filter zurück. Bleibt diese Auswahl unverändert, ist
 * „Schritte erledigen …“ mit dem Schritt vorbelegt, der in allen ihren Läufen
 * ansteht.
 */
import { useRef, useState } from 'react';
import { laufTermineImProjekt, type LaufTermine } from '../../domain/nachweis';
import { today } from '../../../../shared/dates';
import { eigenstaendigeLaeufe, offeneFristen } from '../../domain/engine';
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
import { istAktuellerLauf, type Contact, type DocumentKind, type ID, type PlanRun, type Project } from '../../domain/types';
import type { ProjektTab } from '../../lib/router';
import { useStore } from '../../store/store';
import { Card, CardHeader, EmptyState, Progress, Search, Segmented, Stat } from '../../../../shared/ui';
import { PlanlaufListe, type SortFeld } from '../../components/PlanlaufListe';
import {
  SpaltenWahl,
  VERZUG_FILTER,
  monatPasst,
  monatsOptionen,
  terminDatum,
  useTerminSpalten,
  verzugPasst,
  type TerminSpalte,
} from '../../components/TerminSpalten';
import { SammelErledigen } from '../../components/SammelErledigen';
import { SammelErinnern } from '../../components/SammelErinnern';
import { FeiertageHinweis } from '../../components/FreieTage';
import { VerzugImProjekt } from '../../components/VerzugImProjekt';
import { AuswahlAusListe } from '../../components/AuswahlAusListe';
import { gemeinsamerAnstehenderSchritt } from '../../domain/lieferliste';
import { useToast } from '../../../../shared/toast';
import '../../components/auswahl.css';

/** Auswahl der Statusspalte – laufende Läufe nach ihrer Ampel. */
const STATUS_FILTER = [
  { value: 'angekuendigt', label: 'Angekündigt' },
  { value: 'geplant', label: 'Im Plan' },
  { value: 'faellig', label: 'Fällig' },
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
  const toast = useToast();
  // Gliederung der Planlaufliste: Pakete allein oder mit ihren Einträgen.
  // Pläne eines Planverzeichnisses hängen am Dreieck der Verzeichniszeile.
  const [ebene, setEbene] = useState<'1' | '2'>('2');
  // Filter der Planlaufliste
  const [suche, setSuche] = useState('');
  const [gewerkFilter, setGewerkFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [personFilter, setPersonFilter] = useState('');
  // Spalten zum Terminrisiko – gewählt je Gerät, gefiltert wie die übrigen Spalten
  const [terminSpalten, terminSpalteSetzen] = useTerminSpalten();
  const [terminFilter, setTerminFilter] = useState<Record<TerminSpalte, string>>({ freigabe: '', ende: '', verzug: '' });
  /** Sortierung, die eine Kachel der Liste vorgibt. */
  const [sortVorgabe, setSortVorgabe] = useState<{ feld: SortFeld; absteigend: boolean; nr: number }>();
  const [exportOffen, setExportOffen] = useState(false);
  /** Gewählte Zeilen der Liste (Lauf-ID bzw. ID eines mitlaufenden Plans). */
  const [auswahl, setAuswahl] = useState<Set<ID>>(() => new Set());
  /** Offene Sammelaktion – die Läufe werden beim Öffnen festgehalten. */
  const [aktion, setAktion] = useState<
    | { art: 'erledigen' | 'erinnern' | 'versand'; runIds: ID[]; hinweise: string[]; vorbelegt?: string | null }
    | { art: 'export' }
    | null
  >(null);
  /** Dialog „Auswahl aus Liste“ offen. */
  const [listeOffen, setListeOffen] = useState(false);
  /**
   * Auswahl aus der Liste: ihre Schlüssel (sortiert, verbunden) – solange die
   * Auswahl so bleibt, belegt der Schritt, der in allen ihren Läufen ansteht,
   * „Schritte erledigen …“ vor (beim Öffnen neu bestimmt: ist inzwischen etwas
   * erledigt, gilt der Stand von dann).
   */
  const [listenSignatur, setListenSignatur] = useState<string | null>(null);
  const signatur = (ids: Iterable<string>) => [...ids].sort().join('|');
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
   * solange der Eingang beim Planlaufmanagement aussteht „angekündigt“ (ein
   * überfälliger Eingang zählt als überfällig). Der Filter trifft einen Lauf,
   * sobald einer seiner Schritte passt.
   */
  const statusVon = (r: (typeof laeufe)[number]) =>
    statusWerte(r, anstehendeSchritte(r), vorlaufVon(project));
  /** Freigabe, Ende und Verzug eines Laufs (Terminnachweis, je Lauf zwischengespeichert); abgebrochene haben keine. */
  const termineImProjekt = laufTermineImProjekt(data, project.id, today());
  const termine = new Map<ID, LaufTermine | null>(
    massgeblich.map((r) => [r.id, r.status === 'abgebrochen' ? null : termineImProjekt(r)]),
  );
  const termineVon = (r: PlanRun) => termine.get(r.id) ?? null;
  /** Ausgeblendete Terminspalten filtern nicht. */
  const terminFilterWert = (sp: TerminSpalte) => (terminSpalten.includes(sp) ? terminFilter[sp] : '');
  const terminPasst = (r: PlanRun) => {
    const f = terminFilterWert('freigabe');
    const e = terminFilterWert('ende');
    const v = terminFilterWert('verzug');
    if (!f && !e && !v) return true;
    const t = termineVon(r);
    return (
      monatPasst(terminDatum(t, 'freigabe'), f) && monatPasst(terminDatum(t, 'ende'), e) && verzugPasst(t?.verzug ?? null, v)
    );
  };

  // Suche, Status und Personenauswahl über alle anstehenden Schritte (parallele Zweige)
  const gefiltert = massgeblich.filter((r) => {
    const doc = data.documents.find((d) => d.id === r.documentId);
    const anstehend = anstehendeSchritte(r);
    // Pläne eines Verzeichnisses gehören zu dessen Paket
    const elternId = doc?.kind === 'plan' ? doc.parentId : null;
    const paketId = (elternId ? dokumente.find((d) => d.id === elternId)?.paketId : undefined) ?? doc?.paketId;
    const paket = paketId ? dokumente.find((d) => d.id === paketId) : undefined;
    const text = [doc?.nummer, doc?.titel, doc?.index, r.name, ...anstehend.map((s) => s.name), paket?.titel]
      .join(' ')
      .toLowerCase();
    return (
      (!suche || text.includes(suche.toLowerCase())) &&
      (!gewerkFilter || (doc?.gewerk ?? '') === gewerkFilter) &&
      (!statusFilter || (statusVon(r) as string[]).includes(statusFilter)) &&
      (!personFilter || anstehend.some((s) => s.contactId === personFilter)) &&
      terminPasst(r)
    );
  });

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

  const terminFilterAktiv = terminSpalten.map(terminFilterWert);
  const filterAktiv = Boolean(suche || gewerkFilter || statusFilter || personFilter || terminFilterAktiv.some(Boolean));

  // Auswahl: nur angezeigte, nicht abgebrochene Einträge sind wählbar. Bei
  // jedem Filterwechsel wird sie auf das Angezeigte beschnitten.
  const waehlbar = waehlbareSchluessel(data.documents, gefiltert);
  const filterSchluessel = [suche, gewerkFilter, statusFilter, personFilter, ...terminFilterAktiv].join('\u0000');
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
      vorbelegt:
        art === 'erledigen' && listenSignatur === signatur(gewaehlt) ? gemeinsamerAnstehenderSchritt(laufendGewaehlt) : null,
    });
  const filterLoeschen = () => {
    setSuche('');
    setGewerkFilter('');
    setStatusFilter('');
    setPersonFilter('');
    setTerminFilter({ freigabe: '', ende: '', verzug: '' });
  };
  /** Spalte zum Terminrisiko ein- bzw. ausblenden – ihr Filter entfällt mit ihr. */
  const terminSpalteWaehlen = (sp: TerminSpalte, an: boolean) => {
    terminSpalteSetzen(sp, an);
    if (!an) setTerminFilter((f) => ({ ...f, [sp]: '' }));
  };
  /** „Auswahl aus Liste“: Filter zurück, Auswahl ersetzen, Vorbelegung merken. */
  const ausListeWaehlen = (ids: ID[], schritt: string | null, anzahl: number) => {
    filterLoeschen();
    setAuswahl(new Set(ids));
    setListenSignatur(signatur(ids));
    toast(
      `${anzahl} ${anzahl === 1 ? 'Eintrag' : 'Einträge'} ausgewählt${
        schritt ? ` – „Schritte erledigen …“ ist mit „${schritt}“ vorbelegt` : ''
      }.`,
    );
  };

  /** Kacheln „Fällige/Überfällige Schritte“: setzen den Statusfilter der Liste und rollen zu ihr. */
  const listeRef = useRef<HTMLDivElement>(null);
  const nachStatus = (wert: 'faellig' | 'ueberfaellig') => {
    setStatusFilter(wert);
    listeRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  /** Kachel „Pläne mit Verzug ggü. Basis“: Spalte einblenden, nach Verzug filtern und absteigend sortieren. */
  const nachVerzug = () => {
    terminSpalteSetzen('verzug', true);
    setTerminFilter((f) => ({ ...f, verzug: 'verzug' }));
    setSortVorgabe((v) => ({ feld: 'verzug', absteigend: true, nr: (v?.nr ?? 0) + 1 }));
    listeRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  // Nur aktuelle Läufe – je Eintrag einer, wie bei den übrigen Kacheln
  const mitVerzug = massgeblich.filter((r) => istAktuellerLauf(r) && (termineVon(r)?.verzug ?? 0) > 0).length;

  const fristen = offeneFristen(data, [project.id]);
  const faellig = fristen.filter((f) => f.ampel === 'faellig').length;
  const ueberfaellig = fristen.filter((f) => f.ampel === 'ueberfaellig').length;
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
          <Stat wert={faellig} label="Fällige Schritte" ton={faellig ? 'orange' : ''} onClick={() => nachStatus('faellig')} />
          <Stat
            wert={ueberfaellig}
            label="Überfällige Schritte"
            ton={ueberfaellig ? 'red' : 'green'}
            onClick={() => nachStatus('ueberfaellig')}
          />
          <Stat
            wert={mitVerzug}
            label="Pläne mit Verzug ggü. Basis"
            ton={mitVerzug ? 'orange' : 'green'}
            onClick={nachVerzug}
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
              ? `${gefiltert.length} von ${massgeblich.length} Einträgen · Spaltenüberschrift klicken zum Sortieren`
              : `${aktiv.length} laufend · ${abgeschlossen.length} abgeschlossen · Spaltenüberschrift klicken zum Sortieren`
          }
          actions={
            <span className="row wrap" style={{ gap: 10 }}>
              <Search value={suche} onChange={setSuche} placeholder="Nummer, Titel, Schritt …" />
              <Segmented<'1' | '2'>
                value={ebene}
                onChange={setEbene}
                options={[
                  { value: '1', label: 'Planpakete' },
                  { value: '2', label: '+ Pläne & Verzeichnisse' },
                ]}
              />
              <SpaltenWahl spalten={terminSpalten} setzen={terminSpalteWaehlen} />
              {filterAktiv ? (
                <button type="button" className="btn btn-sm btn-ghost" onClick={filterLoeschen}>
                  Filter zurücksetzen
                </button>
              ) : null}
              {massgeblich.length > 0 ? (
                <button
                  type="button"
                  className="btn btn-sm btn-outline"
                  title="Plancodierungen einfügen – etwa aus dem Lieferschreiben – und ihre Planläufe auswählen"
                  onClick={() => setListeOffen(true)}
                >
                  <Icon name="einfuegen" size={13} /> Auswahl aus Liste …
                </button>
              ) : null}
              <button type="button" className="btn btn-sm btn-outline" onClick={() => setExportOffen(true)}>
                <Icon name="export" size={13} /> Export
              </button>
            </span>
          }
        />
        {gewaehlt.size > 0 ? (
          <div className="pll-leiste" role="toolbar" aria-label="Aktionen für die Auswahl">
            <span className="pll-anzahl">{gewaehlt.size} ausgewählt</span>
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
            <span className="pll-leiste-rest" />
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => setAuswahl(new Set())}>
              Auswahl aufheben
            </button>
          </div>
        ) : null}
        {massgeblich.length === 0 ? (
          <EmptyState
            icon="kette"
            titel="Noch kein Planlauf"
            text="Starten Sie einen Lauf für einen Plan oder ein Planverzeichnis."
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
              werte: { gewerk: gewerkFilter, zustaendig: personFilter, status: statusFilter, ...terminFilter },
              setzen: (feld, wert) => {
                if (feld === 'gewerk') setGewerkFilter(wert);
                else if (feld === 'zustaendig') setPersonFilter(wert);
                else if (feld === 'status') setStatusFilter(wert);
                else setTerminFilter((f) => ({ ...f, [feld]: wert }));
              },
              optionen: {
                gewerk: gewerke.map((g) => ({ value: g, label: g })),
                zustaendig: personen.map((c) => ({ value: c.id, label: `${c.vorname} ${c.nachname}` })),
                status: STATUS_FILTER,
                // Monatsauswahl nur für eingeblendete Spalten
                freigabe: terminSpalten.includes('freigabe')
                  ? monatsOptionen(massgeblich.map((r) => terminDatum(termineVon(r), 'freigabe')))
                  : [],
                ende: terminSpalten.includes('ende') ? monatsOptionen(massgeblich.map((r) => terminDatum(termineVon(r), 'ende'))) : [],
                verzug: VERZUG_FILTER,
              },
            }}
            terminSpalten={terminSpalten}
            termine={termine}
            sortVorgabe={sortVorgabe}
            alleRuns={laeufe}
            ebene={Number(ebene) as 1 | 2}
            auswahl={gewaehlt}
            onAuswahl={auswahlAendern}
            oeffneLauf={oeffneLauf}
          />
        )}
      </Card>
      </div>

      {/* Unter der Liste: die Terminnachweise der aktuellen Läufe zusammengefasst (VerzugImProjekt.tsx) */}
      <VerzugImProjekt project={project} />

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
        <SammelErledigen
          runIds={aktion.runIds}
          hinweise={aktion.hinweise}
          vorbelegt={aktion.vorbelegt}
          onClose={() => setAktion(null)}
        />
      ) : null}
      {listeOffen ? (
        <AuswahlAusListe
          project={project}
          filterAktiv={filterAktiv}
          onAuswaehlen={ausListeWaehlen}
          onClose={() => setListeOffen(false)}
        />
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
