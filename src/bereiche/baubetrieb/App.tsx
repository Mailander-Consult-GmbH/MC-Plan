/**
 * Rahmen der Baubetriebsplanung: Seitenleiste, Kopfzeile und Auswahl der
 * Ansicht. Zwischen „Projekte“ und „Einstellungen“ steht der Excel-Import
 * (BBPNeo, PzE); Workflows und Fristen stehen – wie im Planlaufmanagement – unter
 * der aufklappbaren Gruppe „Einstellungen“.
 */
import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Icon, type IconName } from '../../shared/icons';
import { KaPlanLogo, KaPlanZeichen, MailaenderLogo } from '../../shared/logos';
import { Einblenden, NavAktiv } from '../../shared/bewegung';
import { useToast } from '../../shared/toast';
import { Card, ConfirmDialog, EmptyState } from '../../shared/ui';
import { useNachObenBeiSeitenwechsel } from '../../shared/scrollen';
import { SeitenleisteGriff, SeitenleisteKnopf, useSeitenleiste } from '../../shared/seitenleiste';
import { useHeute } from '../../shared/tag';
import { BereichWechsel } from '../../shell/BereichWechsel';
import { Hinweisleisten } from './components/Hinweisleisten';
import { SicherungEinspielenDialog, SicherungWaehlen, type Sicherung } from './components/Sicherung';
import { ausstehendeErstanmeldungen, offeneTermine } from './domain/fristen';
import { anmeldungBezeichnung } from './domain/workflow';
import { useRoute, type Route } from './lib/router';
import { AnmeldungDetail } from './pages/AnmeldungDetail';
import { BbpImport } from './pages/BbpImport';
import { Fristen } from './pages/Fristen';
import { ProjektDetail } from './pages/ProjektDetail';
import { Projekte } from './pages/Projekte';
import { Termine } from './pages/Termine';
import { Uebersicht, sichtbareProjekte } from './pages/Uebersicht';
import { Workflows } from './pages/Workflows';
import { exportiereDaten, rohdatenHerunterladen } from './store/storage';
import { useStore } from './store/store';
import { useArchivierte } from '../../gemeinsam/ProjektBereiche';
import { AngemeldetAls } from '../../gemeinsam/AngemeldetAls';
import { RegisterHinweis } from '../../gemeinsam/RegisterHinweis';

export function App() {
  const { data, ladeZustand, zuruecksetzen } = useStore();
  // Bleibt das Fenster über Mitternacht offen, zeichnen Zähler und Ansichten mit dem neuen Tag neu
  useHeute();
  // Ein Stand aus einer neueren Fassung darf weder ersetzt noch zurückgesetzt werden
  const gesperrt = ladeZustand === 'neuere_fassung';
  const gesperrtTitel = 'Gesperrt, damit der Stand aus der neueren Fassung erhalten bleibt';
  const toast = useToast();
  const [route, navigate] = useRoute();
  // Eine neue Seite beginnt oben – ein Reiterwechsel nicht (src/shared/scrollen.ts)
  const inhalt = useNachObenBeiSeitenwechsel<HTMLDivElement>(route.view === 'projekt' ? `projekt/${route.projektId}` : route.view === 'anmeldung' ? `anmeldung/${route.anmeldungId}` : route.view);
  const [menuOffen, setMenuOffen, leiste] = useSeitenleiste();
  const inEinstellungen = route.view === 'workflows' || route.view === 'fristen';
  const [einstellungenOffen, setEinstellungenOffen] = useState(inEinstellungen);
  // Wer eine der Seiten unter „Einstellungen“ aufruft, sieht die Gruppe aufgeklappt
  useEffect(() => {
    if (inEinstellungen) setEinstellungenOffen(true);
  }, [inEinstellungen]);
  const [zuruecksetzenDialog, setZuruecksetzenDialog] = useState(false);
  const [sicherung, setSicherung] = useState<Sicherung | null>(null);

  const archiviert = useArchivierte('baubetrieb');
  const markierte = sichtbareProjekte(data.projekte, archiviert);
  // Archivierte Projekte bleiben außen vor – auch im Zähler an „Termine & Nachhaken“
  const aktiveIds = data.projekte.filter((p) => !archiviert.has(p.id)).map((p) => p.id);
  const aktiveAnzahl = aktiveIds.length;
  const termine = offeneTermine(data, aktiveIds);
  // Überfällig: Terminfristen der Anmeldungen und ausstehende Erstanmeldungen
  const ueberfaellig = [...termine, ...ausstehendeErstanmeldungen(data, aktiveIds)].filter(
    (t) => t.ampel === 'ueberfaellig',
  );
  const projekt =
    route.view === 'projekt' || route.view === 'anmeldung'
      ? data.projekte.find((p) => p.id === route.projektId)
      : undefined;
  const anmeldung =
    route.view === 'anmeldung' ? data.anmeldungen.find((a) => a.id === route.anmeldungId) : undefined;

  const gehe = (r: Route) => {
    navigate(r);
    setMenuOffen(false);
  };

  const kopf = kopfzeile(route, projekt?.name, anmeldung ? anmeldungBezeichnung(anmeldung) : undefined, projekt?.projektnummer);

  return (
    <div className={`app ${leiste.eingeklappt ? 'leiste-zu' : ''}`}>
      {/* layoutScroll: Die Fläche des aktiven Menüpunkts (NavAktiv) gleitet auch in der gescrollten Leiste an die richtige Stelle */}
      <motion.aside layoutScroll className={`sidebar ${menuOffen ? 'open' : ''} ${leiste.eingeklappt ? 'eingeklappt' : ''}`}>
        <button
          type="button"
          className="sidebar-brand"
          onClick={() => gehe({ view: 'uebersicht' })}
          title="Zur Übersicht"
        >
          <span className="marke-voll">
            <KaPlanLogo zustand="baubetrieb" />
          </span>
          <KaPlanZeichen zustand="baubetrieb" />
        </button>

        <NavItem icon="dashboard" label="Übersicht" aktiv={route.view === 'uebersicht'} onClick={() => gehe({ view: 'uebersicht' })} />
        <NavItem
          icon="frist"
          label="Termine & Nachhaken"
          aktiv={route.view === 'termine'}
          badge={ueberfaellig.length > 0 ? String(ueberfaellig.length) : undefined}
          badgeAlarm
          onClick={() => gehe({ view: 'termine' })}
        />
        <NavItem icon="projekt" label="Projekte" aktiv={route.view === 'projekte'} onClick={() => gehe({ view: 'projekte' })} />
        <NavItem
          icon="importieren"
          label="Excel-Import"
          aktiv={route.view === 'import'}
          onClick={() => gehe({ view: 'import' })}
        />
        {/* Workflows und Fristen gebündelt unter „Einstellungen“ */}
        <NavItem
          icon="einstellungen"
          label="Einstellungen"
          aktiv={false}
          offen={einstellungenOffen}
          onClick={() => setEinstellungenOffen((o) => !o)}
        />
        {einstellungenOffen ? (
          <>
            <NavItem unter icon="kette" label="Workflows" aktiv={route.view === 'workflows'} onClick={() => gehe({ view: 'workflows' })} />
            <NavItem unter icon="kalender" label="Fristen" aktiv={route.view === 'fristen'} onClick={() => gehe({ view: 'fristen' })} />
          </>
        ) : null}

        {/* Die markierten Projekte, zweizeilig: Projektnummer klein über dem Namen – in der eingeklappten Leiste nur ihr Symbol (Nummer und Name im Tooltip), unter einer Trennlinie */}
        <div className="nav-projekte">
          <div className="nav-group-label">
            Projekte
            {markierte.length < aktiveAnzahl ? <span className="tertiary"> (markierte)</span> : null}
          </div>
          {markierte.map((p) => {
            const spaet = ueberfaellig.filter((t) => t.projekt.id === p.id).length;
            return (
              <NavItem
                key={p.id}
                icon="projekt"
                nummer={p.projektnummer}
                label={p.name}
                aktiv={projekt?.id === p.id}
                badge={spaet > 0 ? String(spaet) : undefined}
                badgeAlarm
                onClick={() => gehe({ view: 'projekt', projektId: p.id })}
              />
            );
          })}
        </div>

        <div className="sidebar-footer">
          <AngemeldetAls hinweis="Erscheint im Statusverlauf jeder Anmeldung bei den Wechseln, die Sie erfassen." />
          <div className="sicherung-knoepfe">
            <button
              type="button"
              className="btn btn-sm btn-outline"
              onClick={() => {
                // Nach einem Lade- oder Fassungsfehler zeigt die Seite nur Demodaten –
                // gesichert wird dann der gespeicherte Stand, unverändert.
                if (ladeZustand === 'ok') exportiereDaten(data);
                else if (!rohdatenHerunterladen())
                  toast('Es ist kein gespeicherter Stand vorhanden, der sich herunterladen ließe.');
              }}
              title={
                ladeZustand === 'ok'
                  ? 'Gesamten Datenbestand der Baubetriebsplanung als JSON sichern'
                  : 'Gespeicherten Stand unverändert herunterladen'
              }
            >
              <Icon name="export" size={12} /> Sicherung
            </button>
            {gesperrt ? (
              <button type="button" className="btn btn-sm btn-outline" disabled title={gesperrtTitel}>
                <Icon name="importieren" size={12} /> Einspielen
              </button>
            ) : (
              <SicherungWaehlen onGelesen={setSicherung} />
            )}
            <button
              type="button"
              className="btn btn-sm btn-outline"
              onClick={() => setZuruecksetzenDialog(true)}
              disabled={gesperrt}
              title={gesperrt ? gesperrtTitel : undefined}
            >
              Zurücksetzen
            </button>
          </div>
          <span className="sidebar-hinweis">Daten werden lokal im Browser gespeichert.</span>
          <BereichWechsel />
        </div>
      </motion.aside>
      <SeitenleisteGriff leiste={leiste} />

      <main className="main">
        <header className="topbar">
          {/* So breit und an derselben Stelle wie der Inhalt (.content-inner): Titel und Hauslogo stehen in der Flucht der Kacheln */}
          <div className="topbar-inner">
            <SeitenleisteKnopf leiste={leiste} offen={menuOffen} />
            <div className="topbar-title">
              <h1>{kopf.titel}</h1>
              {kopf.sub ? <div className="sub">{kopf.sub}</div> : null}
            </div>
            <div className="topbar-logo">
              <MailaenderLogo height={34} />
            </div>
          </div>
        </header>

        <div className="content" ref={inhalt}>
          <div className="content-inner">
            <Hinweisleisten />
            <RegisterHinweis />
            <Einblenden schluessel={route.view}>
              {route.view === 'uebersicht' ? <Uebersicht navigate={gehe} /> : null}
              {route.view === 'termine' ? <Termine navigate={gehe} /> : null}
              {route.view === 'projekte' ? <Projekte navigate={gehe} /> : null}
              {route.view === 'import' ? <BbpImport navigate={gehe} /> : null}
              {route.view === 'workflows' ? <Workflows navigate={gehe} /> : null}
              {route.view === 'fristen' ? <Fristen /> : null}
              {route.view === 'projekt' ? (
                projekt ? (
                  <ProjektDetail projekt={projekt} navigate={gehe} />
                ) : (
                  <NichtGefunden onZurueck={() => gehe({ view: 'projekte' })} />
                )
              ) : null}
              {route.view === 'anmeldung' ? (
                projekt && anmeldung ? (
                  <AnmeldungDetail projekt={projekt} anmeldung={anmeldung} navigate={gehe} />
                ) : (
                  <NichtGefunden onZurueck={() => gehe({ view: 'projekte' })} />
                )
              ) : null}
            </Einblenden>
          </div>
        </div>
      </main>

      {menuOffen ? (
        <div className="overlay" style={{ background: 'rgba(0,0,0,0.18)', zIndex: 80 }} onClick={() => setMenuOffen(false)} />
      ) : null}


      {sicherung ? (
        <SicherungEinspielenDialog
          sicherung={sicherung}
          onClose={() => setSicherung(null)}
          onEingespielt={() => gehe({ view: 'uebersicht' })}
        />
      ) : null}

      {zuruecksetzenDialog ? (
        <ConfirmDialog
          titel="Daten zurücksetzen?"
          text="Alle lokal gespeicherten Projekte, Anmeldungen und Workflows der Baubetriebsplanung werden verworfen und der Demodatenbestand samt Standard-Workflows wird neu geladen. Das Planlaufmanagement bleibt unberührt."
          bestaetigenLabel="Zurücksetzen"
          onConfirm={() => {
            zuruecksetzen();
            toast('Demodaten wiederhergestellt.');
            gehe({ view: 'uebersicht' });
          }}
          onClose={() => setZuruecksetzenDialog(false)}
        />
      ) : null}
    </div>
  );
}

function NavItem({
  icon,
  label,
  nummer,
  aktiv,
  badge,
  badgeAlarm,
  unter,
  offen,
  onClick,
}: {
  icon: IconName;
  label: string;
  /** Nur Projekte: die Projektnummer – steht klein über dem Namen (zweizeilig). */
  nummer?: string;
  aktiv: boolean;
  badge?: string;
  badgeAlarm?: boolean;
  /** Unterpunkt einer aufklappbaren Gruppe (eingerückt). */
  unter?: boolean;
  /** Nur Gruppen: aufgeklappt? Zeigt den Pfeil. */
  offen?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={`nav-item ${aktiv ? 'active' : ''} ${unter ? 'unter' : ''}`}
      onClick={onClick}
      title={nummer ? `${nummer} ${label}` : label}
      aria-expanded={offen}
    >
      {aktiv ? <NavAktiv /> : null}
      <span className="nav-icon">
        <Icon name={icon} size={17} />
      </span>
      {nummer ? (
        <span className="nav-label zweizeilig">
          <span className="nav-nummer">{nummer}</span>
          <span className="nav-name">{label}</span>
        </span>
      ) : (
        <span className="nav-label">{label}</span>
      )}
      {badge ? <span className={`nav-badge ${badgeAlarm ? 'alert' : ''}`}>{badge}</span> : null}
      {offen !== undefined ? (
        <span className={`nav-pfeil ${offen ? 'offen' : ''}`}>
          <Icon name="chevron" size={13} />
        </span>
      ) : null}
    </button>
  );
}

function NichtGefunden({ onZurueck }: { onZurueck: () => void }) {
  return (
    <Card>
      <EmptyState
        icon="projekt"
        titel="Nicht gefunden"
        text="Der aufgerufene Eintrag existiert nicht (mehr) – etwa weil er als Anmeldeleiche gelöscht wurde."
        action={
          <button type="button" className="btn btn-primary" onClick={onZurueck}>
            Zu den Projekten
          </button>
        }
      />
    </Card>
  );
}

/** Titel und Unterzeile der Kopfzeile; im Projekt steht über dem Namen die Projektnummer (leer: keine Unterzeile). */
function kopfzeile(
  route: Route,
  projektName?: string,
  anmeldungName?: string,
  projektNummer?: string,
): { titel: string; sub?: string } {
  switch (route.view) {
    case 'uebersicht':
      return { titel: 'Übersicht', sub: 'Baubetriebliche Anmeldungen für Sperrpausen' };
    case 'termine':
      return { titel: 'Termine & Nachhaken', sub: 'Terminfristen aller Anmeldungen und Anmeldebedarf' };
    case 'projekte':
      return { titel: 'Projekte', sub: 'Je Baumaßnahme ein Projekt mit seinen Anmeldungen' };
    case 'import':
      return { titel: 'Excel-Import', sub: 'Anmeldungen aus BBPNeo und PzE' };
    case 'workflows':
      return { titel: 'Workflows', sub: 'Status, Terminfristen und Nachfolger je Phase – anpassbar' };
    case 'fristen':
      return { titel: 'Fristen', sub: 'Fristen laut Richtlinie, Ampel und Nachhaken' };
    case 'projekt':
      return { titel: projektName ?? 'Projekt', sub: projektNummer?.trim() || undefined };
    case 'anmeldung':
      return { titel: anmeldungName || 'Anmeldung', sub: projektName };
  }
}
