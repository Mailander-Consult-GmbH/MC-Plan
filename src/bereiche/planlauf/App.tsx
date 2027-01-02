/** Anwendungsrahmen: Seitenleiste, Kopfzeile und Auswahl der Ansicht. */
import { useEffect, useLayoutEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { eigeneTodos, offeneFristen } from './domain/engine';
import { exportiereDaten, rohdatenHerunterladen } from './store/storage';
import { useStore } from './store/store';
import { useRoute, type FristFilter, type LaufHerkunft, type Route } from './lib/router';
import {
  LISTE,
  ListenRueckkehr,
  gemerkterWert,
  herkunftsListe,
  listeVon,
  rueckkehrIn,
  stelleMerken,
  stelleVergessen,
  stelleWiederherstellen,
} from './lib/listenZustand';
import { useToast } from '../../shared/toast';
import { Dashboard, sichtbareProjekte } from './pages/Dashboard';
import { Fristen } from './pages/Fristen';
import { ProjektDetail } from './pages/ProjektDetail';
import { Projekte } from './pages/Projekte';
import { Workflows } from './pages/Workflows';
import { Funktionen } from './pages/Funktionen';
import { Vorlagen } from './pages/Vorlagen';
import { Terminrechner } from './pages/Terminrechner';
import { PlanlaufDetail } from './pages/projekt/PlanlaufDetail';
import { Card, ConfirmDialog, EmptyState } from '../../shared/ui';
import { EIGENE_ROLLE, type Project } from './domain/types';
import { Icon } from '../../shared/icons';
import { KaPlanLogo, KaPlanZeichen, MailaenderLogo } from '../../shared/logos';
import { Aufspringen, Einblenden, NavAktiv } from '../../shared/bewegung';
import { BereichWechsel } from '../../shell/BereichWechsel';
import { SicherungEinspielenDialog, SicherungWaehlen, type Sicherung } from './components/SicherungEinspielen';
import { Hinweisleisten } from './components/Hinweisleisten';
import { useSternUmschalten } from './components/useSternUmschalten';
import { useArchivierte } from '../../gemeinsam/ProjektBereiche';
import { AngemeldetAls } from '../../gemeinsam/AngemeldetAls';
import { RegisterHinweis } from '../../gemeinsam/RegisterHinweis';
import { BEREICH_TITEL, projektTitel } from '../../gemeinsam/register';
import type { IconName } from '../../shared/icons';
import { useNachObenBeiSeitenwechsel } from '../../shared/scrollen';
import { SeitenleisteGriff, SeitenleisteKnopf, useSeitenleiste } from '../../shared/seitenleiste';
import { useHeute } from '../../shared/tag';

/** Wohin „Zurück“ im Planlauf führt – als Tooltip (siehe LaufHerkunft). */
const ZURUECK_TITEL: Record<LaufHerkunft | 'uebersicht', string> = {
  uebersicht: 'Zurück zu den Planläufen des Projekts',
  plaene: 'Zurück zur Planliste',
  fristen: 'Zurück zu „Fristen & Erinnerungen“',
  dashboard: 'Zurück zur Übersicht',
};

/** Titel des Fensters außerhalb des Bereichs – der aus `index.html`. */
const FENSTER_TITEL = 'KaPlan';

export function App() {
  const { data, zuruecksetzen, ladeZustand, speicherZustand, setBearbeiter } = useStore();
  // Bleibt das Fenster über Mitternacht offen, zeichnen Zähler und Ansichten mit dem neuen Tag neu
  useHeute();
  const sternUmschalten = useSternUmschalten();
  const toast = useToast();
  const [route, navigate, wechsel] = useRoute();
  // Eine neue Seite beginnt oben – ein Reiterwechsel nicht (src/shared/scrollen.ts)
  const inhalt = useNachObenBeiSeitenwechsel<HTMLDivElement>(route.view === 'projekt' ? `projekt/${route.projectId}` : route.view === 'planlauf' ? `planlauf/${route.runId}` : route.view);
  // Zurück aus einem Planlauf in die Liste, aus der er geöffnet wurde: Sie steht wieder so da, wie sie
  // verlassen wurde (lib/listenZustand.ts) – auch an derselben Stelle. Der Effekt steht nach dem Rollen
  // an den Anfang und läuft je Seitenwechsel einmal (`route` ist dann ein neues Objekt); bei jedem
  // anderen Einstieg in eine Liste gilt ihre gemerkte Stelle nicht mehr.
  const rueckkehr = rueckkehrIn(route, wechsel);
  useLayoutEffect(() => {
    const liste = listeVon(route);
    if (rueckkehr) stelleWiederherstellen(rueckkehr, inhalt.current);
    else if (liste !== null) stelleVergessen(liste);
  }, [route, rueckkehr, inhalt]);
  const [menuOffen, setMenuOffen, leiste] = useSeitenleiste();
  const inEinstellungen = route.view === 'ketten' || route.view === 'rollen' || route.view === 'vorlagen';
  const [einstellungenOffen, setEinstellungenOffen] = useState(inEinstellungen);
  // Wer eine der Seiten unter „Einstellungen“ aufruft, sieht die Gruppe aufgeklappt
  useEffect(() => {
    if (inEinstellungen) setEinstellungenOffen(true);
  }, [inEinstellungen]);
  const [zuruecksetzenDialog, setZuruecksetzenDialog] = useState(false);
  const [sicherung, setSicherung] = useState<Sicherung | null>(null);

  const archiviert = useArchivierte('planlauf');
  const markierte = sichtbareProjekte(data.projects, archiviert);
  const aktiveAnzahl = data.projects.filter((p) => !archiviert.has(p.id)).length;
  const markierteIds = markierte.map((p) => p.id);
  // Zähler der Seitenleiste – je über die markierten Projekte (ohne Markierung alle)
  const todos = eigeneTodos(data, markierteIds).length;
  const fristen = offeneFristen(data, markierteIds);
  /** Überfällige Schritte – dieselbe Menge wie „Fristen & Erinnerungen“ mit dem Filter „Überfällig“. */
  const ueberfaellig = fristen.filter((f) => f.ampel === 'ueberfaellig');
  const projekt =
    route.view === 'projekt' || route.view === 'planlauf'
      ? data.projects.find((p) => p.id === route.projectId)
      : undefined;
  const lauf = route.view === 'planlauf' ? data.runs.find((r) => r.id === route.runId) : undefined;

  const gehe = (r: Route, zurueck = false) => {
    // Aus einer Liste in einen Planlauf: ihre Stelle merken – dorthin führt die Rückkehr
    const liste = listeVon(route);
    if (liste !== null && herkunftsListe(r) === liste) stelleMerken(liste, inhalt.current);
    navigate(r, zurueck);
    setMenuOffen(false);
  };

  // Ohne Markierung zeigen Übersicht und Fristenliste alle Projekte (sichtbareProjekte)
  const keinesMarkiert = !markierte.some((p) => p.markiert);
  const kopf = kopfzeile(route, projekt?.name, lauf?.name, keinesMarkiert, projekt?.nummer, markierte.length === aktiveAnzahl);

  // Der Fenstertitel nennt die Ansicht – so lassen sich Registerkarten, Verlauf und Lesezeichen
  // unterscheiden. Gesetzt wird er nur, wenn er sich ändert, nicht bei jedem Zeichnen: Der Druck mit
  // `titelAlsDateiname` (druckeHtml) leiht sich den Fenstertitel als Dateinamen, solange sein Dialog
  // offen ist, und stellt danach den Titel der Ansicht wieder her. Wer den Bereich verlässt, sieht
  // wieder den Titel der Hülle.
  const titel = fensterTitel(route, kopf.titel, projekt);
  useEffect(() => {
    document.title = titel;
    return () => {
      document.title = FENSTER_TITEL;
    };
  }, [titel]);

  return (
    <div className={`app ${leiste.eingeklappt ? 'leiste-zu' : ''}`}>
      {/* layoutScroll: Die Fläche des aktiven Menüpunkts (NavAktiv) gleitet auch in der gescrollten Leiste an die richtige Stelle */}
      <motion.aside layoutScroll className={`sidebar ${menuOffen ? 'open' : ''} ${leiste.eingeklappt ? 'eingeklappt' : ''}`}>
        <button type="button" className="sidebar-brand" onClick={() => gehe({ view: 'dashboard' })} title="Zur Übersicht">
          <span className="marke-voll">
            <KaPlanLogo zustand="planlauf" />
          </span>
          <KaPlanZeichen zustand="planlauf" />
        </button>

        <NavItem
          icon="dashboard"
          label="Übersicht"
          aktiv={route.view === 'dashboard'}
          badge={todos > 0 ? String(todos) : undefined}
          badgeTitel={anzahlText(todos, 'eigener anstehender Schritt', 'eigene anstehende Schritte')}
          onClick={() => gehe({ view: 'dashboard' })}
        />
        <NavItem
          icon="frist"
          label="Fristen & Erinnerungen"
          aktiv={route.view === 'fristen'}
          badge={ueberfaellig.length > 0 ? String(ueberfaellig.length) : undefined}
          badgeTitel={anzahlText(ueberfaellig.length, 'überfälliger Schritt', 'überfällige Schritte')}
          badgeAlarm
          onClick={() => gehe({ view: 'fristen' })}
        />
        <NavItem icon="projekt" label="Projekte" aktiv={route.view === 'projekte'} onClick={() => gehe({ view: 'projekte' })} />
        <NavItem
          icon="kalender"
          label="Terminrechner"
          aktiv={route.view === 'terminrechner'}
          onClick={() => gehe({ view: 'terminrechner' })}
        />
        {/* Workflows, Funktionen und Vorlagen gebündelt unter „Einstellungen“ */}
        <NavItem
          icon="einstellungen"
          label="Einstellungen"
          aktiv={false}
          offen={einstellungenOffen}
          onClick={() => setEinstellungenOffen((o) => !o)}
        />
        {einstellungenOffen ? (
          <>
            <NavItem unter icon="kette" label="Workflows" aktiv={route.view === 'ketten'} onClick={() => gehe({ view: 'ketten' })} />
            <NavItem unter icon="person" label="Funktionen" aktiv={route.view === 'rollen'} onClick={() => gehe({ view: 'rollen' })} />
            <NavItem unter icon="kopieren" label="Vorlagen" aktiv={route.view === 'vorlagen'} onClick={() => gehe({ view: 'vorlagen' })} />
          </>
        ) : null}

        {/* Die markierten Projekte, zweizeilig: Projektnummer klein über dem Namen – in der eingeklappten Leiste nur ihr Symbol (Nummer und Name im Tooltip), unter einer Trennlinie */}
        <div className="nav-projekte">
          <div className="nav-group-label">
            Projekte
            {markierte.length < aktiveAnzahl ? <span className="tertiary"> (markierte)</span> : null}
          </div>
          {markierte.map((p) => {
            const offen = ueberfaellig.filter((f) => f.project.id === p.id).length;
            return (
              <NavItem
                key={p.id}
                icon="projekt"
                nummer={p.nummer}
                label={p.name}
                aktiv={projekt?.id === p.id}
                badge={offen > 0 ? String(offen) : undefined}
                badgeTitel={anzahlText(offen, 'überfälliger Schritt', 'überfällige Schritte')}
                badgeAlarm
                // Beim Wechsel von Projekt zu Projekt bleibt der gewählte Reiter
                onClick={() => gehe({ view: 'projekt', projectId: p.id, tab: route.view === 'projekt' ? route.tab : 'uebersicht' })}
              />
            );
          })}
        </div>

        <div className="sidebar-footer">
          <AngemeldetAls
            hinweis={`In markierten Projekten füllen Sie automatisch die Funktion ${EIGENE_ROLLE} aus – sie wird deshalb unter „Funktion“ nicht eigens geführt.`}
            kontaktHinweis="E-Mail, Telefon und Anschrift übernimmt das Planlaufmanagement in Ihren Kontakt der markierten Projekte – etwa für das Pflichtenheft."
            zusatz={{
              label: 'E-Mail nach Erledigung',
              text: 'Nachfragen zulassen, wenn ein Workflow-Schritt eine E-Mail vorsieht',
              wert: data.bearbeiter.mailNachfrage ?? true,
              uebernehmen: (mailNachfrage) => setBearbeiter({ mailNachfrage }),
            }}
          />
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
                  ? 'Gesamten Datenbestand als JSON sichern'
                  : 'Gespeicherten Stand unverändert herunterladen'
              }
            >
              <Icon name="export" size={12} /> Sicherung
            </button>
            <SicherungWaehlen onGelesen={setSicherung} />
            <button
              type="button"
              className="btn btn-sm btn-outline"
              onClick={() => setZuruecksetzenDialog(true)}
              disabled={ladeZustand === 'neuere_fassung' || speicherZustand === 'ueberholt'}
              title={
                ladeZustand === 'neuere_fassung'
                  ? 'Gesperrt, damit der Stand aus der neueren Fassung erhalten bleibt'
                  : speicherZustand === 'ueberholt'
                    ? 'Gesperrt, damit der Stand erhalten bleibt, den ein anderes Fenster gespeichert hat'
                    : undefined
              }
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
              {/* Lange Namen kürzt die Kopfzeile ab – ganz stehen sie im Tooltip. Im Projekt steht dahinter der Stern der Markierung. */}
              <div className="flex min-w-0 items-center gap-1">
                <h1 title={kopf.titel}>{kopf.titel}</h1>
                {route.view === 'projekt' && projekt ? (
                  <button
                    type="button"
                    className={`stern flex-none ${projekt.markiert ? 'aktiv' : ''}`}
                    aria-pressed={projekt.markiert}
                    aria-label="Projekt markieren"
                    title={projekt.markiert ? 'Markierung aufheben' : 'Projekt markieren – erscheint in Übersicht, Fristen & Erinnerungen und Seitenleiste'}
                    onClick={() => sternUmschalten(projekt.id)}
                  >
                    <Aufspringen wert={projekt.markiert}>
                      <Icon name="stern" size={18} />
                    </Aufspringen>
                  </button>
                ) : null}
              </div>
              {kopf.sub ? (
                <div className="sub" title={kopf.sub}>
                  {kopf.sub}
                </div>
              ) : null}
            </div>
            <div className="topbar-logo">
              <MailaenderLogo height={34} />
            </div>
          </div>
        </header>

        <Hinweisleisten />

        <div className="content" ref={inhalt}>
          <div className="content-inner">
            <RegisterHinweis />
            {/* Nach der Rückkehr aus einem Planlauf bauen die Listen sich mit ihrem gemerkten Zustand auf (useGemerkt) */}
            <ListenRueckkehr value={rueckkehr}>
            <Einblenden schluessel={route.view}>
              {route.view === 'dashboard' ? <Dashboard navigate={gehe} /> : null}
              {/* Der Filter aus der Adresse (Kacheln der Übersicht) wählt die Liste neu vor */}
              {route.view === 'fristen' ? (
                <Fristen key={route.filter ?? 'alle'} startFilter={route.filter} navigate={gehe} />
              ) : null}
              {route.view === 'projekte' ? <Projekte navigate={gehe} /> : null}
              {route.view === 'ketten' ? <Workflows /> : null}
              {route.view === 'rollen' ? <Funktionen /> : null}
              {route.view === 'vorlagen' ? <Vorlagen /> : null}
              {route.view === 'terminrechner' ? <Terminrechner /> : null}
              {route.view === 'projekt' ? (
                projekt ? (
                  <ProjektDetail project={projekt} tab={route.tab} navigate={gehe} />
                ) : (
                  <NichtGefunden onZurueck={() => gehe({ view: 'projekte' })} />
                )
              ) : null}
              {route.view === 'planlauf' ? (
                projekt && lauf ? (
                  <PlanlaufDetail
                    project={projekt}
                    run={lauf}
                    // Zurück dorthin, woher der Lauf geöffnet wurde – ohne Herkunft in den Reiter „Planläufe“.
                    // Die Fristenliste mit dem Statusfilter, mit dem sie verlassen wurde: So stimmt die Adresse.
                    onZurueck={() =>
                      gehe(
                        route.von === 'fristen'
                          ? { view: 'fristen', filter: gemerkterWert<FristFilter>(LISTE.fristen, 'filter') }
                          : route.von === 'dashboard'
                            ? { view: 'dashboard' }
                            : { view: 'projekt', projectId: projekt.id, tab: route.von === 'plaene' ? 'plaene' : 'uebersicht' },
                        true,
                      )
                    }
                    zurueckTitel={ZURUECK_TITEL[route.von ?? 'uebersicht']}
                    // Ein weiterer Lauf (Vorgänger, Nachfolger) führt an dieselbe Stelle zurück
                    oeffneLauf={(runId) => gehe({ view: 'planlauf', projectId: projekt.id, runId, von: route.von })}
                  />
                ) : (
                  <NichtGefunden onZurueck={() => gehe({ view: 'projekte' })} />
                )
              ) : null}
            </Einblenden>
            </ListenRueckkehr>
          </div>
        </div>
      </main>

      {menuOffen ? (
        <div
          className="overlay"
          style={{ background: 'rgba(0,0,0,0.18)', zIndex: 80 }}
          onClick={() => setMenuOffen(false)}
        />
      ) : null}


      {sicherung ? (
        <SicherungEinspielenDialog
          sicherung={sicherung}
          onClose={() => setSicherung(null)}
          onEingespielt={() => gehe({ view: 'dashboard' })}
        />
      ) : null}

      {zuruecksetzenDialog ? (
        <ConfirmDialog
          titel="Daten zurücksetzen?"
          text="Alle Projekte, Workflows, Funktionen und Vorlagen des Planlaufmanagements werden gelöscht, auch Ihre eigenen. Danach steht nur noch das Mitgelieferte da, darunter das Beispielprojekt. Was Sie behalten möchten, sichern Sie vorher über „Sicherung“."
          bestaetigenLabel="Zurücksetzen"
          onConfirm={() => {
            zuruecksetzen();
            toast('Demodaten wiederhergestellt.');
            gehe({ view: 'dashboard' });
          }}
          onClose={() => setZuruecksetzenDialog(false)}
        />
      ) : null}
    </div>
  );
}

/** „1 überfälliger Schritt“, „3 überfällige Schritte“ – Klartext eines Zählers. */
function anzahlText(n: number, einzahl: string, mehrzahl: string): string {
  return `${n} ${n === 1 ? einzahl : mehrzahl}`;
}

function NavItem({
  icon,
  label,
  nummer,
  aktiv,
  badge,
  badgeTitel,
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
  /**
   * Was der Zähler zählt, im Klartext („3 überfällige Schritte“) – als Tooltip
   * und für Hilfstechnik, auch in der eingeklappten Leiste.
   */
  badgeTitel?: string;
  badgeAlarm?: boolean;
  /** Unterpunkt einer aufklappbaren Gruppe (eingerückt). */
  unter?: boolean;
  /** Nur Gruppen: aufgeklappt? Zeigt den Pfeil. */
  offen?: boolean;
  onClick: () => void;
}) {
  const name = nummer ? `${nummer} ${label}` : label;
  // Mit Zähler nennen Tooltip und Name des Knopfs auch, was gezählt wird
  const mitZaehler = badge && badgeTitel ? `${name} – ${badgeTitel}` : name;
  return (
    <button
      type="button"
      className={`nav-item ${aktiv ? 'active' : ''} ${unter ? 'unter' : ''}`}
      onClick={onClick}
      title={mitZaehler}
      aria-label={badge && badgeTitel ? mitZaehler : undefined}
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
      {badge ? (
        <span className={`nav-badge ${badgeAlarm ? 'alert' : ''}`} title={badgeTitel} aria-label={badgeTitel}>
          {badge}
        </span>
      ) : null}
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
        text="Der aufgerufene Eintrag existiert nicht (mehr)."
        action={
          <button type="button" className="btn btn-primary" onClick={onZurueck}>
            Zu den Projekten
          </button>
        }
      />
    </Card>
  );
}

/**
 * Titel und Unterzeile der Kopfzeile; im Projekt steht über dem Namen die Projektnummer (leer: keine
 * Unterzeile), im Planlauf über seinem Namen „Projektnummer · Projektname“ (ohne Nummer nur der Name).
 */
function kopfzeile(
  route: Route,
  projektName?: string,
  laufName?: string,
  keinesMarkiert = false,
  projektNummer?: string,
  /** Zeigt die Übersicht alle aktiven Projekte – oder fehlen welche ohne Stern? */
  alleGezeigt = true,
): { titel: string; sub?: string } {
  switch (route.view) {
    case 'dashboard':
      return { titel: 'Übersicht', sub: alleGezeigt ? 'Alle Projekte auf einen Blick' : 'Die markierten Projekte auf einen Blick' };
    case 'fristen':
      return {
        titel: 'Fristen & Erinnerungen',
        sub: keinesMarkiert
          ? 'Anstehende Prozessschritte aller Projekte – keines ist markiert'
          : 'Anstehende Prozessschritte der markierten Projekte',
      };
    case 'projekte':
      return { titel: 'Projekte', sub: 'Projektverwaltung' };
    case 'ketten':
      return { titel: 'Workflows', sub: 'Standard-Workflows und Projektvarianten' };
    case 'rollen':
      return { titel: 'Funktionen', sub: 'Projektübergreifend, gegliedert nach Art der Funktion' };
    case 'vorlagen':
      return { titel: 'Vorlagen', sub: 'E-Mail-Texte und Excel-Vorlagen für den Upload' };
    case 'terminrechner':
      return { titel: 'Terminrechner', sub: 'Späteste Übergabe und Ende des Planlaufs aus den Fristen' };
    case 'projekt':
      return { titel: projektName ?? 'Projekt', sub: projektNummer?.trim() || undefined };
    case 'planlauf':
      return {
        titel: laufName ?? 'Planlauf',
        sub: projektName ? [projektNummer?.trim(), projektName].filter(Boolean).join(' · ') : undefined,
      };
    default:
      return { titel: 'KaPlan' };
  }
}

/**
 * Titel des Fensters zu einer Ansicht: was die Kopfzeile zeigt und dahinter „– KaPlan“, etwa
 * „Fristen & Erinnerungen – KaPlan“. Im Projekt steht die Projektnummer vor dem Namen (in jedem
 * Reiter gleich), im Planlauf sein Name; die Übersicht trägt den Namen des Bereichs – „Übersicht“
 * hieße in jedem Bereich gleich. Als installierte App im eigenen Fenster steht „KaPlan –“ vorn statt
 * hinten: Die Fensterleiste zeigt dort den Namen der App und den Titel der Seite nur, wenn er mit
 * diesem Namen beginnt (Chromium) – so nennt auch sie die Ansicht, und „KaPlan“ steht nicht doppelt.
 */
function fensterTitel(route: Route, kopfTitel: string, projekt: Project | undefined): string {
  const ansicht =
    route.view === 'dashboard'
      ? BEREICH_TITEL.planlauf
      : route.view === 'projekt' && projekt
        ? projektTitel(projekt)
        : kopfTitel;
  const eigenesFenster = typeof window.matchMedia === 'function' && window.matchMedia('(display-mode: standalone)').matches;
  return eigenesFenster ? `${FENSTER_TITEL} – ${ansicht}` : `${ansicht} – ${FENSTER_TITEL}`;
}
