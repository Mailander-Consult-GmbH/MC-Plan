/**
 * Fristenliste „Fristen & Erinnerungen“ (Menüpunkt unter „Übersicht“): je
 * anstehendem Schritt eine Zeile – in parallelen Zweigen also mehrere je
 * Planlauf – über die markierten Projekte, ohne Markierung über alle;
 * archivierte nie (sichtbareProjekte – dieselbe Menge wie Übersicht und Zähler
 * der Seitenleiste). Fehlen Projekte ohne Stern (`ohneStern`), sagen es die
 * Leerzustände; ist dort etwas überfällig, steht es unter „Alle“ und
 * „Überfällig“ über der Liste (OhneSternHinweis), und eine Suche ohne Treffer
 * nennt das gesuchte Projekt.
 *
 * Statusfilter (über die Adresse vorwählbar, `startFilter` – so öffnen die
 * Kacheln der Übersicht die Liste), Gliederung nach Dringlichkeit, Projekt oder
 * Person/Firma, Filter nach Projekt, Funktion, Person/Firma, Gewerk (in der
 * Schreibweise der Gewerkeliste, gewerkWieInListe – „lst“ eines älteren Eintrags
 * steht unter „LST“), Seite und letzter Erinnerung, dazu die Suche. Mehrfachauswahl mit den
 * Aktionen in der Leiste unten im Fenster (AuswahlLeiste): „Erinnern …“ öffnet
 * SammelErinnern mit den gewählten Schritten, je Person eine E-Mail –
 * nur, wenn alle zu einem Projekt gehören (sonst gesperrt, mit Hinweis; eine
 * E-Mail umfasst nie mehrere Projekte) und nicht alle bei der eigenen Person
 * liegen (mailRegeln.anEigenePerson; sonst ebenso gesperrt). „Schritte erledigen …“
 * öffnet SammelErledigen mit den gewählten Schritten – gemeinsames oder je Schritt eigenes
 * Ist, eine Antwort für gleiche Schritte, Vorschau; was im selben Lauf parallel ansteht, aber nicht
 * gewählt ist, bleibt offen. Wie „Erinnern …“ geht es nur für Schritte eines
 * Projekts (auf das Erledigen kann „E-Mail senden“ folgen, sonst gesperrt mit
 * demselben Hinweis); ist etwas erledigt, ist die Auswahl aufgehoben. „Soll vorgeben …“ setzt
 * für die gewählten Schritte ein Soll von Hand – ein Datum für alle oder je Schritt um
 * Arbeitstage verschoben – mit freiwilligem Grund in einem Zug (domain/bestand.ts,
 * sollVorgeben), mit Hinweisen zu auffälligen Terminen und dem bisherigen und neuen Soll
 * je Schritt, oder nimmt es dort zurück (sollZuruecknehmen); ein Soll von Hand ist in der Spalte
 * „Soll-Termin“ gekennzeichnet. Einzeln: „Erinnern“ – nicht an die eigene Person;
 * an einem eigenen Versandschritt „Versandmail …“
 * (mailRegeln.eigenerVersandschritt). Ist bei der Person im Projekt noch mehr
 * überfällig, sagt es der E-Mail-Dialog und bietet „Alle in einer E-Mail …“ an –
 * SammelErinnern mit diesen Schritten. Der Haken erledigt den Schritt.
 * Wer dieselbe Person ist, sagt `personSchluessel` (domain/empfaenger.ts), was als
 * Erinnerung zählt, `erinnerungenVon` (domain/email.ts) – für den Filter „Zuletzt
 * erinnert“ wie für die Zeile unter dem Status (EmailVermerk).
 * Ist der Rahmen für die Tabelle zu schmal, werden die Zeilen zu Karten
 * (`.pl-listenrahmen` in components/auswahl.css) – Knöpfe und Haken bleiben im Bild.
 * Gliederung, Filter und Auswahl sind Zustand der Ansicht, nicht der Adresse.
 * Wer einen Planlauf öffnet und zurückkommt („Zurück“ im Planlauf, Zurück des
 * Browsers), findet Statusfilter, Gliederung, Filter, Suche, Auswahl und die
 * Stelle der Liste wieder vor (lib/listenZustand.ts) – der gemerkte Statusfilter
 * geht dann dem der Adresse vor; jeder andere Einstieg beginnt mit der Vorgabe.
 */
import { useMemo, useState, type ReactNode } from 'react';
import {
  AMPEL_LABEL,
  aktuelleSchritte,
  gewerkWieInListe,
  gewerkeFuerProjekt,
  kontaktName,
  offeneFristen,
  seiteFuerSchritt,
  type Ampel,
  type FristEintrag,
} from '../domain/engine';
import { formatDate, today } from '../../../shared/dates';
import { nachSuche } from '../../../shared/suche';
import { kurzeListe, ohneStern } from '../domain/markierung';
import { relativText, verschiebungText, zeitrahmen } from '../domain/zaehlweise';
import { sollStand } from '../domain/bestand';
import type { EingangSollAenderung } from '../domain/planlisteAktionen';
import { SEITE_LABEL, type Contact, type PlanDocument, type PlanRun, type Project, type RunStep, type Seite } from '../domain/types';
import { emailArt, emailsVon, erinnerungenVon, versandmailVermerke } from '../domain/email';
import { personSchluessel } from '../domain/empfaenger';
import type { FristFilter, Route } from '../lib/router';
import { LISTE, useGemerkt, useWiederhergestellt } from '../lib/listenZustand';
import { useStore } from '../store/store';
import { AmpelBadge, AmpelPunkt, CodierungText, eintragName, zeitpunktTag, zeitpunktText } from '../components/common';
import { Callout, Card, CardHeader, EmptyState, Field, Modal, Search, Segmented, Select, TextInput, beiEnter } from '../../../shared/ui';
import { useToast } from '../../../shared/toast';
import { AuswahlLeiste, AuswahlSprung } from '../components/AuswahlLeiste';
import { EmailDialog } from '../components/EmailDialog';
import { OhneSternHinweis } from '../components/OhneSternHinweis';
import { SammelErinnern } from '../components/SammelErinnern';
import { SammelErledigen } from '../components/SammelErledigen';
import {
  SollHinweise,
  SollWochentag,
  jahrPlausibel,
  sollHinweise,
  verschiebeHinweise,
  type SollHinweisTexte,
} from '../components/SollHinweise';
import {
  AenderungsartWahl,
  DialogListe,
  VERSCHIEBEN_EINGABE,
  VERSCHIEBEN_FELD,
  tageLesen,
  type Aenderungsart,
} from '../components/TerminAenderung';
import { anEigenePerson, eigenerVersandschritt } from '../domain/mailRegeln';
import { ErledigtButton, planVon, useSchrittStatus } from '../components/SchrittStatus';
import { Icon } from '../../../shared/icons';
import { fokusInListeHalten } from '../../../shared/fokus';
import { useArchivierte } from '../../../gemeinsam/ProjektBereiche';
import { projektTitel } from '../../../gemeinsam/register';
import { sichtbareProjekte } from './Dashboard';
import '../components/auswahl.css';

type Gliederung = 'dringlichkeit' | 'projekt' | 'person';
/** Letzte Erinnerung oder Mahnung zu einem Schritt (`erinnerungenVon`) – die Versandmail zählt nicht. */
type ErinnertFilter = '' | 'nie' | 'woche' | 'zweiWochen' | 'letzteWoche';

const WOCHE = 7 * 24 * 60 * 60 * 1000;

/** Eine Zeile der Liste: der anstehende Schritt mit dem, wonach gefiltert und gegliedert wird. */
interface Zeile extends FristEintrag {
  schluessel: string;
  doc: PlanDocument | undefined;
  kontakt: Contact | undefined;
  gewerk: string;
  seite: Seite | null;
  /** Person über Projekte hinweg (`personSchluessel`); leer ohne Person. */
  person: string;
  firma: string;
}

const ERINNERT_OPTIONEN: { value: ErinnertFilter; label: string }[] = [
  { value: 'nie', label: 'Noch nie erinnert' },
  { value: 'woche', label: 'Seit über einer Woche nicht erinnert' },
  { value: 'zweiWochen', label: 'Seit über zwei Wochen nicht erinnert' },
  { value: 'letzteWoche', label: 'In der letzten Woche erinnert' },
];

/** Reihenfolge der Dringlichkeit in der Gliederung. */
const DRINGLICHKEIT: Ampel[] = ['ueberfaellig', 'faellig', 'geplant', 'neutral'];

function personName(k: Contact): string {
  return `${k.vorname} ${k.nachname}`.trim();
}

/** Person in Gliederung und Filter – ein Postfach ohne Personennamen steht unter seiner Firma, ohne sie unter der Adresse. */
function personUndFirma(k: Contact): { name: string; firma: string } {
  const name = kontaktName(k) || k.email.trim();
  return { name, firma: name === k.firma.trim() ? '' : k.firma };
}

function erinnertPasst(step: RunStep, filter: ErinnertFilter, jetzt: number): boolean {
  if (!filter) return true;
  const letzte = erinnerungenVon(step).pop();
  const zuletzt = letzte ? new Date(letzte.zeitpunkt).getTime() : null;
  if (filter === 'nie') return zuletzt === null;
  if (filter === 'letzteWoche') return zuletzt !== null && jetzt - zuletzt <= WOCHE;
  const frist = filter === 'woche' ? WOCHE : 2 * WOCHE;
  return zuletzt === null || jetzt - zuletzt > frist;
}

/**
 * Unter dem Status: die letzte Erinnerung bzw. Mahnung („gemahnt am 31.12.2026 (2×)“ –
 * gezählt sind die gleicher Art), ohne eine die letzte andere E-Mail („Versandmail
 * am …“). Die Versandmail steht auch dann da, wenn sie noch am Versandschritt davor
 * vermerkt wurde („Versandmail …“ vor dem Erledigen, `versandmailVermerke`). Alle mit
 * Zeitpunkt und Empfänger nennt der Tooltip.
 */
function EmailVermerk({ run, step }: { run: PlanRun; step: RunStep }) {
  const emails = [...versandmailVermerke(run, step), ...emailsVon(step)].sort((a, b) =>
    a.zeitpunkt.localeCompare(b.zeitpunkt),
  );
  if (emails.length === 0) return null;
  const erinnerungen = erinnerungenVon(step);
  const letzte = erinnerungen[erinnerungen.length - 1] ?? emails[emails.length - 1];
  const gemahnt = letzte.anlass === 'ueberfaellig';
  const anzahl = erinnerungen.filter((e) => (e.anlass === 'ueberfaellig') === gemahnt).length;
  const art = erinnerungen.length === 0 ? emailArt(letzte, run, step) : gemahnt ? 'gemahnt' : 'erinnert';
  return (
    <div
      className="tertiary small"
      title={emails
        .map((e) => `${emailArt(e, run, step)} am ${zeitpunktText(e.zeitpunkt)}${e.kontaktName || e.an ? ` an ${e.kontaktName || e.an}` : ''}`)
        .join('\n')}
    >
      {art} am {zeitpunktTag(letzte.zeitpunkt)}
      {anzahl > 1 ? ` (${anzahl}×)` : ''}
    </div>
  );
}

export function Fristen({ navigate, startFilter }: { navigate: (r: Route) => void; startFilter?: FristFilter }) {
  const { data } = useStore();
  const schrittStatus = useSchrittStatus();
  // Zustand der Liste – gemerkt, damit sie nach der Rückkehr aus einem Planlauf wieder so dasteht (useGemerkt).
  // Den Statusfilter (`filter`) liest auch „Zurück“ im Planlauf für die Adresse (App.tsx, gemerkterWert).
  const [filter, setFilter] = useGemerkt<FristFilter>(LISTE.fristen, 'filter', startFilter ?? 'alle');
  const [gliederung, setGliederung] = useGemerkt<Gliederung>(LISTE.fristen, 'gliederung', 'dringlichkeit');
  const [suche, setSuche] = useGemerkt(LISTE.fristen, 'suche', '');
  const [projektFilter, setProjektFilter] = useGemerkt(LISTE.fristen, 'projekt', '');
  const [funktionFilter, setFunktionFilter] = useGemerkt(LISTE.fristen, 'funktion', '');
  const [personFilter, setPersonFilter] = useGemerkt(LISTE.fristen, 'person', '');
  const [gewerkFilter, setGewerkFilter] = useGemerkt(LISTE.fristen, 'gewerk', '');
  const [seiteFilter, setSeiteFilter] = useGemerkt(LISTE.fristen, 'seite', '');
  const [erinnertFilter, setErinnertFilter] = useGemerkt<ErinnertFilter>(LISTE.fristen, 'erinnert', '');
  /** Gewählte Zeilen (Lauf-ID|Schritt-ID). */
  const [auswahl, setAuswahl] = useGemerkt<Set<string>>(LISTE.fristen, 'auswahl', () => new Set());
  /** Nach der Rückkehr aus einem Planlauf: gemerkte Filter einmal gegen die heutigen Auswahllisten prüfen. */
  const wiederhergestellt = useWiederhergestellt(LISTE.fristen);
  const [filterPruefen, setFilterPruefen] = useState(wiederhergestellt);
  const [mail, setMail] = useState<{ project: Project; run: PlanRun; step: RunStep } | null>(null);
  /** Lauf, für dessen eigenen Versandschritt die Versandmail vorbereitet wird. */
  const [versand, setVersand] = useState<string | null>(null);
  /** Schritte für „Erinnern …“ und „Alle in einer E-Mail …“ – beim Öffnen festgehalten. */
  const [sammel, setSammel] = useState<{ runId: string; stepId: string }[] | null>(null);
  /** Schritte für „Schritte erledigen …“ – beim Öffnen festgehalten. */
  const [erledigen, setErledigen] = useState<{ runId: string; stepId: string }[] | null>(null);
  /** Schritte für „Soll vorgeben …“ – beim Öffnen festgehalten. */
  const [sollWahl, setSollWahl] = useState<{ runId: string; stepId: string }[] | null>(null);

  // Dieselben Projekte wie Übersicht und Zähler der Seitenleiste: markierte, sonst alle; archivierte nie
  const archiviert = useArchivierte('planlauf');
  // Die Ampel einer Zeile hängt am Tag (useHeute, src/shared/tag.ts)
  const heute = today();
  const zeilen = useMemo((): Zeile[] => {
    const ids = sichtbareProjekte(data.projects, archiviert).map((p) => p.id);
    const gewerkListen = new Map(ids.map((id) => [id, gewerkeFuerProjekt(data, id)]));
    return offeneFristen(data, ids).map((f) => {
      const doc = data.documents.find((d) => d.id === f.run.documentId);
      const kontakt = data.contacts.find((c) => c.id === f.step.contactId);
      // In der Schreibweise der Gewerkeliste: Ein älterer Eintrag mit „lst“ steht unter „LST“
      const gewerk = gewerkWieInListe(gewerkListen.get(f.project.id) ?? [], doc?.gewerk ?? '');
      const rollen = data.roles.filter((r) => r.projectId === f.project.id);
      return {
        ...f,
        schluessel: `${f.run.id}|${f.step.id}`,
        doc,
        kontakt,
        gewerk,
        seite: seiteFuerSchritt(f.step.roleName, rollen, gewerk),
        person: kontakt ? personSchluessel(kontakt) : '',
        firma: kontakt?.firma.trim() ?? '',
      };
    });
  }, [data, archiviert, heute]);

  // Aktive Projekte, die hier fehlen, weil ihnen der Stern fehlt – die Leerzustände geben für sie keine Entwarnung
  const nichtMarkiert = useMemo(() => ohneStern(data.projects, archiviert), [data.projects, archiviert]);

  // Auswahllisten aus allen Zeilen der angezeigten Projekte
  const sortiert = (werte: string[]) => [...new Set(werte.filter(Boolean))].sort((a, b) => a.localeCompare(b, 'de'));
  const projekte = [...new Map(zeilen.map((z) => [z.project.id, z.project])).values()].sort((a, b) =>
    `${a.nummer} ${a.name}`.localeCompare(`${b.nummer} ${b.name}`, 'de', { numeric: true }),
  );
  const funktionen = sortiert(zeilen.map((z) => z.step.roleName));
  const gewerke = sortiert(zeilen.map((z) => z.gewerk));
  const seiten = (Object.keys(SEITE_LABEL) as Seite[]).filter((s) => zeilen.some((z) => z.seite === s));
  const personen = [...new Map(zeilen.filter((z) => z.kontakt).map((z) => [z.person, z.kontakt!])).entries()].sort(
    ([, a], [, b]) => `${a.nachname} ${a.vorname}`.localeCompare(`${b.nachname} ${b.vorname}`, 'de'),
  );
  // Eine Firma lässt sich als Ganzes wählen, wenn mehrere ihrer Personen Schritte haben
  const firmen = sortiert(zeilen.map((z) => z.firma)).filter(
    (firma) => new Set(zeilen.filter((z) => z.firma === firma).map((z) => z.person)).size > 1,
  );
  const personOptionen = [
    ...personen.map(([schluessel, k]) => {
      const { name, firma } = personUndFirma(k);
      return { value: `p:${schluessel}`, label: firma ? `${name} (${firma})` : name };
    }),
    ...firmen.map((firma) => ({ value: `f:${firma}`, label: `${firma} – alle Personen` })),
    ...(zeilen.some((z) => !z.kontakt) ? [{ value: 'ohne', label: 'Ohne zuständige Person' }] : []),
  ];
  const seiteOptionen: { value: string; label: string }[] = [
    ...seiten.map((s) => ({ value: s, label: `Seite ${SEITE_LABEL[s]}` })),
    ...(zeilen.some((z) => !z.seite) ? [{ value: 'ohne', label: 'Ohne Seite' }] : []),
  ];

  // Ein gemerkter Filter, den die Auswahlliste nicht mehr führt (etwa die Person, deren letzter Schritt im
  // Planlauf erledigt wurde), fällt auf „alle“ zurück – das Feld zeigte sonst „Alle …“ und filterte doch
  if (filterPruefen) {
    setFilterPruefen(false);
    if (projektFilter && !projekte.some((p) => p.id === projektFilter)) setProjektFilter('');
    if (funktionFilter && !funktionen.includes(funktionFilter)) setFunktionFilter('');
    if (personFilter && !personOptionen.some((o) => o.value === personFilter)) setPersonFilter('');
    if (gewerkFilter && !gewerke.includes(gewerkFilter)) setGewerkFilter('');
    if (seiteFilter && !seiteOptionen.some((o) => o.value === seiteFilter)) setSeiteFilter('');
  }

  const jetzt = Date.now();
  const mitSuche = Boolean(suche.trim());
  // Gesucht wird in allem, was die Zeile zeigt – auch Projekt- und Plannummer und der Vorname
  const gesucht = nachSuche(zeilen, suche, (z) => [
    z.step.name,
    z.run.name,
    z.doc?.nummer,
    z.doc?.titel,
    z.project.nummer,
    z.project.name,
    z.step.roleName,
    z.gewerk,
    z.kontakt ? `${z.kontakt.vorname} ${z.kontakt.nachname}` : '',
    z.kontakt?.firma,
  ]);
  // Alle Filter außer dem Status – die Zahlen am Statusfilter zählen, was sie übrig lassen
  const vorStatus = gesucht.filter((z) => {
    if (projektFilter && z.project.id !== projektFilter) return false;
    if (funktionFilter && z.step.roleName !== funktionFilter) return false;
    if (gewerkFilter && z.gewerk !== gewerkFilter) return false;
    if (seiteFilter && (z.seite ?? 'ohne') !== seiteFilter) return false;
    if (personFilter === 'ohne' && z.kontakt) return false;
    if (personFilter.startsWith('p:') && z.person !== personFilter.slice(2)) return false;
    if (personFilter.startsWith('f:') && z.firma !== personFilter.slice(2)) return false;
    return erinnertPasst(z.step, erinnertFilter, jetzt);
  });
  const eintraege = vorStatus.filter((z) => filter === 'alle' || z.ampel === filter);
  const zaehler = (a: Ampel) => vorStatus.filter((z) => z.ampel === a).length;

  const filterAktiv = Boolean(projektFilter || funktionFilter || personFilter || gewerkFilter || seiteFilter || erinnertFilter);
  const filterLoeschen = () => {
    setProjektFilter('');
    setFunktionFilter('');
    setPersonFilter('');
    setGewerkFilter('');
    setSeiteFilter('');
    setErinnertFilter('');
    setSuche('');
  };

  // Auswahl: nur angezeigte Zeilen zählen (Filterwechsel, erledigte Schritte)
  const sichtbar = new Set(eintraege.map((z) => z.schluessel));
  const gewaehlt = eintraege.filter((z) => auswahl.has(z.schluessel));
  const alleGewaehlt = eintraege.length > 0 && gewaehlt.length === eintraege.length;
  // „Erinnern …“ und „Schritte erledigen …“ nur für Schritte eines Projekts – eine E-Mail nennt ein Projekt mit
  // dessen Absender und Angaben, und auf das Erledigen kann „E-Mail senden“ folgen –, „Erinnern …“ außerdem nicht,
  // wenn alle gewählten Schritte bei der eigenen Person liegen (an sie wird nicht erinnert)
  const mehrereProjekte = new Set(gewaehlt.map((z) => z.project.id)).size > 1;
  const nurEigene =
    gewaehlt.length > 0 && gewaehlt.every((z) => anEigenePerson(data.contacts, z.step.contactId, z.step.roleName));
  const erinnernGesperrt = mehrereProjekte
    ? 'Erinnern und Erledigen gehen nur für Schritte eines Projekts – bitte nach Projekt filtern.'
    : nurEigene
      ? 'Die gewählten Schritte liegen alle bei Ihnen – an sich selbst wird nicht erinnert.'
      : null;
  const auswahlAendern = (schluessel: string[], an: boolean) =>
    setAuswahl((alt) => {
      const neu = new Set([...alt].filter((s) => sichtbar.has(s)));
      schluessel.forEach((s) => (an ? neu.add(s) : neu.delete(s)));
      return neu;
    });

  // Gliederung
  const gruppen: { schluessel: string; kopf: ReactNode; zeilen: Zeile[] }[] = (() => {
    if (gliederung === 'dringlichkeit') {
      return DRINGLICHKEIT.map((a) => ({
        schluessel: `a:${a}`,
        kopf: (
          <span className="inline-flex items-center gap-2">
            <AmpelPunkt ampel={a} />
            <strong>{AMPEL_LABEL[a]}</strong>
          </span>
        ),
        zeilen: eintraege.filter((z) => z.ampel === a),
      })).filter((g) => g.zeilen.length > 0);
    }
    if (gliederung === 'projekt') {
      return projekte
        .map((p) => ({
          schluessel: `p:${p.id}`,
          kopf: (
            <button
              type="button"
              className="link-btn"
              onClick={() => navigate({ view: 'projekt', projectId: p.id, tab: 'uebersicht' })}
            >
              <span className="num tertiary">{p.nummer}</span> <strong>{p.name}</strong>
            </button>
          ),
          zeilen: eintraege.filter((z) => z.project.id === p.id),
        }))
        .filter((g) => g.zeilen.length > 0);
    }
    // Person/Firma: nach Firma, dann Name; ohne Person zuletzt
    const nachPerson = [...new Map(eintraege.filter((z) => z.kontakt).map((z) => [z.person, z.kontakt!])).entries()]
      .sort(([, a], [, b]) =>
        `${a.firma}|${a.nachname} ${a.vorname}`.localeCompare(`${b.firma}|${b.nachname} ${b.vorname}`, 'de'),
      )
      .map(([schluessel, k]) => {
        const { name, firma } = personUndFirma(k);
        return {
          schluessel: `k:${schluessel}`,
          kopf: (
            <span>
              <strong>{name}</strong>
              {firma ? <span className="muted"> · {firma}</span> : null}
            </span>
          ),
          zeilen: eintraege.filter((z) => z.person === schluessel),
        };
      });
    const ohne = eintraege.filter((z) => !z.kontakt);
    return ohne.length > 0
      ? [...nachPerson, { schluessel: 'k:ohne', kopf: <strong>Ohne zuständige Person</strong>, zeilen: ohne }]
      : nachPerson;
  })();

  const spalten = 8;
  const statusLeer: Record<Exclude<FristFilter, 'alle'>, { titel: string; text: string }> =
    nichtMarkiert.length === 0
      ? {
          ueberfaellig: { titel: 'Nichts überfällig', text: 'Kein anstehender Schritt hat sein Soll überschritten.' },
          faellig: { titel: 'Nichts demnächst fällig', text: 'Kein anstehender Schritt ist demnächst fällig.' },
          geplant: { titel: 'Nichts im Plan', text: 'Kein anstehender Schritt liegt vor seiner Vorlaufzeit „Demnächst fällig“.' },
        }
      : {
          ueberfaellig: {
            titel: 'Nichts überfällig in den markierten Projekten',
            text: 'Kein anstehender Schritt hat dort sein Soll überschritten.',
          },
          faellig: {
            titel: 'Nichts demnächst fällig in den markierten Projekten',
            text: 'Kein anstehender Schritt ist dort demnächst fällig.',
          },
          geplant: {
            titel: 'Nichts im Plan in den markierten Projekten',
            text: 'Kein anstehender Schritt liegt dort vor seiner Vorlaufzeit „Demnächst fällig“.',
          },
        };

  /** Suche bzw. Filter ohne Treffer: für die gezeigten Projekte – und welches gesuchte Projekt hier fehlt. */
  const keinTreffer = (() => {
    if (nichtMarkiert.length === 0) {
      return filterAktiv ? 'Für diese Filter gibt es keinen Treffer.' : 'Für diese Suche gibt es keinen Treffer.';
    }
    const satz = filterAktiv
      ? 'Für diese Filter gibt es in den markierten Projekten keinen Treffer.'
      : 'Für diese Suche gibt es in den markierten Projekten keinen Treffer.';
    const fehlend = mitSuche ? nachSuche(nichtMarkiert.map(projektTitel), suche, (t) => [t]) : [];
    if (fehlend.length === 0) return satz;
    return fehlend.length === 1
      ? `${satz} ${fehlend[0]} ist nicht markiert und steht deshalb nicht in dieser Liste.`
      : `${satz} ${kurzeListe(fehlend)} sind nicht markiert und stehen deshalb nicht in dieser Liste.`;
  })();

  return (
    <div className="stack">
      <div className="row-between wrap">
        <Segmented<FristFilter>
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'alle', label: `Alle (${vorStatus.length})` },
            { value: 'ueberfaellig', label: `Überfällig (${zaehler('ueberfaellig')})` },
            {
              value: 'faellig',
              // Schmal kürzer – zusammen mit dem schmaleren Innenabstand der Segmente unter 640 px (global.css)
              // passen die vier Segmente so bei 400 px nebeneinander
              label: (
                <>
                  <span className="max-sm:hidden">Demnächst fällig</span>
                  <span className="sm:hidden">Demnächst</span> ({zaehler('faellig')})
                </>
              ),
            },
            { value: 'geplant', label: `Im Plan (${zaehler('geplant')})` },
          ]}
        />
        <Search value={suche} onChange={setSuche} placeholder="Schritt, Person, Projekt …" />
      </div>

      {/* data-fokus-liste: Verschwindet ein erledigter Schritt, bleibt der Fokus in der Karte (ErledigtButton) */}
      <Card data-fokus-liste="">
        <CardHeader
          titel="Anstehende Prozessschritte"
          sub={
            filterAktiv || mitSuche || filter !== 'alle'
              ? `${eintraege.length} von ${zeilen.length} Schritten · Für eine gemeinsame E-Mail mehrere Schritte ankreuzen`
              : 'Bei parallelen Zweigen mehrere je Planlauf · Für eine gemeinsame E-Mail mehrere Schritte ankreuzen'
          }
          actions={
            <span className="row wrap" style={{ gap: 8 }}>
              <span className="small tertiary">Gliedern nach</span>
              <Segmented<Gliederung>
                value={gliederung}
                onChange={setGliederung}
                options={[
                  { value: 'dringlichkeit', label: 'Dringlichkeit' },
                  { value: 'projekt', label: 'Projekt' },
                  { value: 'person', label: 'Person/Firma' },
                ]}
              />
            </span>
          }
        />
        {zeilen.length > 0 ? (
          <div className="pl-fristen-filter" role="group" aria-label="Filter">
            <Icon name="filter" size={14} />
            {projekte.length > 1 ? (
              <Select
                value={projektFilter}
                onChange={setProjektFilter}
                placeholder="Alle Projekte"
                aria-label="Projekt"
                options={projekte.map((p) => ({ value: p.id, label: `${p.nummer} ${p.name}`.trim() }))}
              />
            ) : null}
            <Select
              value={funktionFilter}
              onChange={setFunktionFilter}
              placeholder="Alle Funktionen"
              aria-label="Funktion"
              options={funktionen.map((f) => ({ value: f, label: f }))}
            />
            <Select
              value={personFilter}
              onChange={setPersonFilter}
              placeholder="Alle Personen und Firmen"
              aria-label="Person/Firma"
              options={personOptionen}
            />
            {gewerke.length > 0 ? (
              <Select
                value={gewerkFilter}
                onChange={setGewerkFilter}
                placeholder="Alle Gewerke"
                aria-label="Gewerk"
                options={gewerke.map((g) => ({ value: g, label: g }))}
              />
            ) : null}
            <Select
              value={seiteFilter}
              onChange={setSeiteFilter}
              placeholder="Alle Seiten"
              aria-label="Seite"
              options={seiteOptionen}
            />
            <Select
              value={erinnertFilter}
              onChange={(v) => setErinnertFilter(v as ErinnertFilter)}
              placeholder="Zuletzt erinnert: egal"
              aria-label="Zuletzt erinnert"
              options={ERINNERT_OPTIONEN}
            />
            {filterAktiv ? (
              <button type="button" className="btn btn-sm btn-ghost" onClick={filterLoeschen}>
                Filter zurücksetzen
              </button>
            ) : null}
          </div>
        ) : null}
        {/* Überfälliges in Projekten ohne Stern – unter „Demnächst fällig“ und „Im Plan“ geht es nicht darum */}
        {filter === 'alle' || filter === 'ueberfaellig' ? (
          <OhneSternHinweis navigate={navigate} className="px-6 pb-3.5 max-sm:px-4" />
        ) : null}
        {zeilen.length === 0 ? (
          <EmptyState
            icon="check"
            titel="Nichts offen"
            text={
              nichtMarkiert.length > 0
                ? 'In den markierten Projekten steht kein Prozessschritt an.'
                : 'In den angezeigten Projekten steht kein Prozessschritt an.'
            }
          />
        ) : eintraege.length === 0 ? (
          filterAktiv || mitSuche ? (
            <EmptyState
              icon="suche"
              titel="Kein Schritt gefunden"
              text={keinTreffer}
              action={
                <button type="button" className="btn btn-outline" onClick={filterLoeschen}>
                  Filter zurücksetzen
                </button>
              }
            />
          ) : (
            <EmptyState icon="check" {...statusLeer[filter as Exclude<FristFilter, 'alle'>]} />
          )
        ) : (
          <div className="table-scroll pl-listenrahmen">
            <table className="table table-stack pl-fristen">
              <thead>
                <tr>
                  <th className="pll-wahl">
                    {/* Der Text steht nur in der Kartenform (auswahl.css) – dort ist dies die einzige Überschrift */}
                    <label className="pll-alle">
                      <input
                        type="checkbox"
                        checked={alleGewaehlt}
                        title={alleGewaehlt ? 'Auswahl aufheben' : 'Alle angezeigten Schritte auswählen'}
                        aria-label="Alle angezeigten Schritte auswählen"
                        ref={(el) => {
                          if (el) el.indeterminate = gewaehlt.length > 0 && !alleGewaehlt;
                        }}
                        onChange={() => auswahlAendern([...sichtbar], !alleGewaehlt)}
                      />
                      <span className="pll-alle-text">Alle angezeigten Schritte auswählen</span>
                    </label>
                    {gewaehlt.length > 0 ? <AuswahlSprung /> : null}
                  </th>
                  <th className="col-optional" style={{ width: 22 }} />
                  <th>Schritt / Planlauf</th>
                  <th>Funktion & Person</th>
                  <th className="col-optional">Gewerk</th>
                  <th>Soll-Termin</th>
                  <th>Status</th>
                  <th className="actions">Aktion</th>
                </tr>
              </thead>
              <tbody>
                {/* Eine flache, geschlüsselte Liste: Gruppenzeile mit eigenem Schlüssel, darunter ihre Schritte */}
                {gruppen.flatMap((gruppe) => [
                  <tr key={gruppe.schluessel} className="gruppe-zeile">
                    <td colSpan={spalten}>
                      {gruppe.kopf}
                      <span className="small tertiary">
                        {' '}
                        · {gruppe.zeilen.length} {gruppe.zeilen.length === 1 ? 'Schritt' : 'Schritte'}
                      </span>
                    </td>
                  </tr>,
                  ...gruppe.zeilen.map((z) => {
                    const { kontakt } = z;
                    // Weitere Schritte desselben Laufs, die parallel anstehen
                    const parallel = aktuelleSchritte(z.run).filter((s) => s.id !== z.step.id);
                    const bezeichnung = `${z.step.name} – ${z.doc?.nummer ?? z.run.name}`;
                    return (
                      <tr key={z.schluessel}>
                        <td className="pll-wahl">
                          <input
                            type="checkbox"
                            checked={auswahl.has(z.schluessel)}
                            title={`Auswählen: ${bezeichnung}`}
                            aria-label={`Auswählen: ${bezeichnung}`}
                            onChange={(e) => auswahlAendern([z.schluessel], e.target.checked)}
                          />
                          {auswahl.has(z.schluessel) ? <AuswahlSprung /> : null}
                        </td>
                        <td className="col-optional">
                          <AmpelPunkt ampel={z.ampel} />
                        </td>
                        <td>
                          {/* data-lauf-oeffner: Nach „Zurück“ aus dem Planlauf geht der Fokus wieder hierher (lib/listenZustand.ts) */}
                          <button
                            type="button"
                            className="link-btn"
                            data-lauf-oeffner={z.schluessel}
                            onClick={() => navigate({ view: 'planlauf', projectId: z.project.id, runId: z.run.id, von: 'fristen' })}
                          >
                            <strong>{z.step.name}</strong>
                          </button>
                          {parallel.length > 0 ? (
                            <span
                              className="badge zusatz"
                              title={`Parallel dazu: ${parallel.map((s) => s.name).join(', ')}`}
                            >
                              +{parallel.length} parallel
                            </span>
                          ) : null}
                          <div className="small tertiary">
                            <CodierungText text={z.doc ? eintragName(z.doc) : z.run.name} />
                            {gliederung !== 'projekt' ? ` · ${z.project.nummer || z.project.name}` : ''}
                          </div>
                        </td>
                        <td className="small">
                          {z.step.roleName || <span className="tertiary">ohne Funktion</span>}
                          {z.seite ? <span className="tertiary"> · Seite {SEITE_LABEL[z.seite]}</span> : null}
                          <div className="tertiary small">
                            {kontakt
                              ? [personName(kontakt), kontakt.firma].filter(Boolean).join(', ')
                              : 'keine Person zugeordnet'}
                          </div>
                        </td>
                        <td className="small muted col-optional">{z.gewerk || '–'}</td>
                        <td className="small">
                          {formatDate(z.step.sollDatum)}
                          {/* Ein Soll von Hand ist als solches zu erkennen – der Grund steht im Tooltip (und für Vorleser) */}
                          {z.step.sollManuell ? (
                            <>
                              {' '}
                              <span
                                className="tertiary small whitespace-nowrap"
                                title={z.step.sollGrund ? `Soll von Hand: ${z.step.sollGrund}` : 'Soll von Hand gesetzt'}
                              >
                                (von Hand)
                                {z.step.sollGrund ? <span className="sr-only"> Grund: {z.step.sollGrund}</span> : null}
                              </span>
                            </>
                          ) : null}
                          <div className="tertiary small">{relativText(z.step.sollDatum, zeitrahmen(z.project))}</div>
                        </td>
                        <td>
                          <AmpelBadge ampel={z.ampel} />
                          <EmailVermerk run={z.run} step={z.step} />
                        </td>
                        <td className="actions">
                          {/* Keine Erinnerung an sich selbst; am eigenen Versandschritt die Versandmail */}
                          {eigenerVersandschritt(data.contacts, z.run, z.step) ? (
                            <>
                              <button
                                type="button"
                                className="btn btn-sm btn-outline"
                                onClick={() => setVersand(z.run.id)}
                                title="Versandmail an die danach Zuständigen"
                              >
                                <Icon name="mail" size={13} /> Versandmail …
                              </button>{' '}
                            </>
                          ) : !anEigenePerson(data.contacts, z.step.contactId, z.step.roleName) ? (
                            <>
                              <button
                                type="button"
                                className="btn btn-sm btn-outline"
                                data-erinnern=""
                                onClick={(e) => {
                                  // Unter „Noch nie erinnert“ verlässt die Zeile danach die Liste: Fokus an das nächste „Erinnern“
                                  fokusInListeHalten(e.currentTarget, '[data-erinnern]');
                                  setMail({ project: z.project, run: z.run, step: z.step });
                                }}
                                title="Vorgefertigte E-Mail vorbereiten"
                              >
                                <Icon name="mail" size={13} /> Erinnern
                              </button>{' '}
                            </>
                          ) : null}
                          <ErledigtButton runId={z.run.id} stepIds={[z.step.id]} aktionen={schrittStatus} />
                        </td>
                      </tr>
                    );
                  }),
                ])}
              </tbody>
            </table>
          </div>
        )}
        <AuswahlLeiste
          anzahl={gewaehlt.length}
          text={`${gewaehlt.length} ausgewählt`}
          onAufheben={() => setAuswahl(new Set())}
          hinweis={
            erinnernGesperrt ? (
              <span id="fristen-auswahl-hinweis" className="pll-warnung">
                {erinnernGesperrt}
              </span>
            ) : null
          }
        >
          <button
            type="button"
            className="btn btn-sm btn-primary"
            title={erinnernGesperrt ? undefined : 'Je Person eine E-Mail mit ihren gewählten Schritten'}
            disabled={erinnernGesperrt !== null}
            aria-describedby={erinnernGesperrt ? 'fristen-auswahl-hinweis' : undefined}
            onClick={() => setSammel(gewaehlt.map((z) => ({ runId: z.run.id, stepId: z.step.id })))}
          >
            <Icon name="mail" size={13} /> Erinnern …
          </button>
          <button
            type="button"
            className="btn btn-sm btn-outline"
            title={mehrereProjekte ? undefined : 'Die gewählten Schritte in einem Zug erledigen – mit gemeinsamem oder je eigenem Ist-Datum'}
            disabled={mehrereProjekte}
            aria-describedby={mehrereProjekte ? 'fristen-auswahl-hinweis' : undefined}
            onClick={() => setErledigen(gewaehlt.map((z) => ({ runId: z.run.id, stepId: z.step.id })))}
          >
            <Icon name="check" size={13} /> Schritte erledigen …
          </button>
          <button
            type="button"
            className="btn btn-sm btn-outline"
            title="Soll-Termin der gewählten Schritte von Hand setzen oder verschieben"
            onClick={() => setSollWahl(gewaehlt.map((z) => ({ runId: z.run.id, stepId: z.step.id })))}
          >
            <Icon name="kalender" size={13} /> Soll vorgeben …
          </button>
        </AuswahlLeiste>
      </Card>

      {mail ? (
        <EmailDialog
          project={mail.project}
          run={mail.run}
          step={mail.step}
          onClose={() => setMail(null)}
          onAlle={(schritte) => {
            setMail(null);
            setSammel(schritte);
          }}
        />
      ) : null}
      {versand ? <SammelErinnern art="versand" runIds={[versand]} onClose={() => setVersand(null)} /> : null}
      {sammel ? <SammelErinnern schritte={sammel} onClose={() => setSammel(null)} /> : null}
      {erledigen ? (
        <SammelErledigen schritte={erledigen} onErledigt={() => setAuswahl(new Set())} onClose={() => setErledigen(null)} />
      ) : null}
      {sollWahl ? (
        <SollVorgebenDialog schritte={sollWahl} onClose={() => setSollWahl(null)} onFertig={() => setAuswahl(new Set())} />
      ) : null}
      {schrittStatus.nachweisDialog}
    </div>
  );
}

/** Warum ein Termin vor heute noch nicht übernommen wird – als Meldung und am gesperrten Knopf. */
const BESTAETIGUNG_FEHLT = 'Bitte den Soll-Termin in der Vergangenheit bestätigen.';
const KEINER_OFFEN = 'Von den gewählten Schritten ist keiner mehr offen.';

const schritteText = (n: number, dativ = false) => `${n} ${n === 1 ? 'Schritt' : dativ ? 'Schritten' : 'Schritte'}`;

/** Weiter verschiebt niemand – eine größere Zahl ist ein Tippfehler, und das Zählen dauerte. */
const TAGE_HOECHSTENS = 999;

/**
 * „Soll vorgeben …“: ein Soll-Termin von Hand für alle gewählten Schritte –
 * ein Datum für alle oder je Schritt um Arbeitstage verschoben, ab seinem
 * bisherigen Soll und mit den freien Tagen seines Projekts –, freiwillig mit
 * Grund, wie „Soll-Termin manuell vorgeben“ in „Schritt anpassen“; gespeichert
 * in einem Zug (`schritteSollVorgeben`). Bedient wird er wie „Eingang Soll …“ der
 * Planliste (components/TerminAenderung.tsx): Unter dem Feld steht je Schritt der
 * Plan mit dem bisherigen und, sobald eine Angabe dasteht, dem neuen Soll
 * (`sollStand`). Nach der Seite fragt der Dialog nicht – den Verzug ordnet man im
 * Terminnachweis zu.
 *
 * Neben dem Datumsfeld steht der Wochentag, darunter, was an den Terminen auffällt
 * (SollHinweise: vor heute, mehr als ein Jahr in der Zukunft, vor dem Eingang, kein
 * Arbeitstag) – gespeichert wird trotzdem, ein Termin vor heute aber erst nach dem
 * Kästchen „Soll-Termin in der Vergangenheit bestätigen“. Warum der Hauptknopf
 * gesperrt ist, nennt er selbst. Trägt einer der gewählten Schritte schon ein
 * Soll von Hand, bietet der Dialog als zweite Möglichkeit, es zurückzunehmen
 * (`schritteSollZuruecknehmen`) – dann wird dort wieder nach der Frist gerechnet.
 */
function SollVorgebenDialog({
  schritte,
  onClose,
  onFertig,
}: {
  schritte: { runId: string; stepId: string }[];
  onClose: () => void;
  onFertig: () => void;
}) {
  const { data, schritteSollVorgeben, schritteSollZuruecknehmen } = useStore();
  const toast = useToast();
  const [zuruecknehmenGewaehlt, setZuruecknehmenGewaehlt] = useState(false);
  const [art, setArt] = useState<Aenderungsart>('datum');
  const [datum, setDatum] = useState('');
  const [tage, setTage] = useState('');
  const [grund, setGrund] = useState('');
  /** Das Datumsfeld bekommt den Fokus nur beim Öffnen – wer danach umschaltet, bleibt mit ihm bei der Wahl. */
  const [umgeschaltet, setUmgeschaltet] = useState(false);
  /** Die Angabe mit einem Termin vor heute, die das Kästchen bestätigt hat – eine andere braucht es erneut. */
  const [bestaetigt, setBestaetigt] = useState('');

  const tageZahl = tageLesen(tage);
  /** Die Angabe als Text – ändert sich nur mit ihr (Vorschau, Bestätigung). */
  const angabe = art === 'datum' ? datum : tage;
  const aenderung = useMemo((): EingangSollAenderung | null => {
    if (art === 'datum') return jahrPlausibel(datum) ? { art, datum } : null;
    return tageZahl !== 0 && Math.abs(tageZahl) <= TAGE_HOECHSTENS ? { art, tage: tageZahl } : null;
  }, [art, datum, tageZahl]);
  // Die gewählten Schritte, wie sie jetzt im Bestand stehen – ohne die, die inzwischen erledigt sind
  const stand = useMemo(() => sollStand(data, schritte, aenderung), [data, schritte, aenderung]);
  const heute = today();
  const hinweise = useMemo((): SollHinweisTexte => {
    // Je Projekt eine Zählweise (seine freien Tage)
    const rahmen = new Map(data.projects.map((p) => [p.id, zeitrahmen(p)]));
    const pruefen = stand.map(({ run, step, neu }) => ({
      eingang: step.eingangIst ?? null,
      rahmen: rahmen.get(run.projectId) ?? zeitrahmen(),
      stand: 'anstehend' as const,
      neu,
    }));
    if (art === 'datum') return sollHinweise(datum, pruefen, heute);
    return verschiebeHinweise(pruefen.flatMap((s) => (s.neu ? [{ ...s, neu: s.neu }] : [])), heute);
  }, [data, stand, art, datum, heute]);

  const vonHand = stand.filter((s) => s.step.sollManuell).length;
  const nichtOffen = schritte.length - stand.length;
  const mehrereProjekte = new Set(stand.map((s) => s.run.projectId)).size > 1;
  const zuruecknehmen = zuruecknehmenGewaehlt && vonHand > 0;
  const unbestaetigt = hinweise.vorHeute && bestaetigt !== angabe;
  /** Eine Zahl, mit der sich nicht verschieben lässt, nennt der Dialog gleich – ein leeres Feld erst am Knopf. */
  const tageFalsch =
    art !== 'verschieben' || !tage || aenderung
      ? null
      : tageZahl === 0 && /^[+-]?0+$/.test(tage.trim())
        ? 'Mit 0 Arbeitstagen bleibt jeder Termin, wie er ist.'
        : `Bitte eine ganze Zahl bis ${TAGE_HOECHSTENS} angeben.`;
  /** Warum „Übernehmen“ noch gesperrt ist – am Knopf und als Meldung nach der Eingabetaste. */
  const gesperrt = zuruecknehmen
    ? null
    : stand.length === 0
      ? KEINER_OFFEN
      : art === 'datum' && !aenderung
        ? datum
          ? 'Bitte das Jahr des Soll-Termins vollständig angeben.'
          : 'Bitte den Soll-Termin angeben.'
        : !aenderung
          ? (tageFalsch ?? 'Bitte die Zahl der Arbeitstage angeben.')
          : unbestaetigt
            ? BESTAETIGUNG_FEHLT
            : null;

  const wahlAendern = (zurueck: boolean) => {
    setUmgeschaltet(true);
    setZuruecknehmenGewaehlt(zurueck);
  };

  const uebernehmen = () => {
    if (zuruecknehmen) {
      const n = schritteSollZuruecknehmen(schritte);
      toast(n > 0 ? `Soll von Hand an ${schritteText(n, true)} zurückgenommen.` : 'Nichts geändert.');
    } else {
      if (gesperrt || !aenderung) {
        toast(gesperrt ?? 'Nichts geändert.');
        return;
      }
      const n = schritteSollVorgeben(schritte, aenderung, grund);
      const wie =
        aenderung.art === 'datum' ? `auf ${formatDate(aenderung.datum)} gesetzt` : `um ${verschiebungText(aenderung.tage)} verschoben`;
      toast(n > 0 ? `Soll von ${schritteText(n, true)} ${wie}.` : 'Nichts geändert.');
    }
    onFertig();
    onClose();
  };

  return (
    <Modal
      titel="Soll vorgeben"
      sub={`${schritteText(schritte.length)} ausgewählt`}
      onClose={onClose}
      // Ein Klick daneben verwirft Termin und Grund nicht
      klickDanebenSchliesst={false}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Abbrechen
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={gesperrt !== null}
            title={gesperrt ?? undefined}
            aria-describedby={gesperrt === BESTAETIGUNG_FEHLT ? 'soll-bestaetigen' : gesperrt && tageFalsch ? 'soll-tage' : undefined}
            onClick={uebernehmen}
          >
            {zuruecknehmen ? 'Zurücknehmen' : 'Übernehmen'}
          </button>
        </>
      }
    >
      <div className="stack" style={{ gap: 14 }}>
        {vonHand > 0 ? (
          <Field label="Was soll geschehen?">
            <div className="stack" style={{ gap: 8 }}>
              <label className="checkbox">
                <input type="radio" name="soll-art" checked={!zuruecknehmen} onChange={() => wahlAendern(false)} />
                Soll-Termin vorgeben
              </label>
              <label className="checkbox">
                <input type="radio" name="soll-art" checked={zuruecknehmen} onChange={() => wahlAendern(true)} />
                Soll von Hand zurücknehmen – wieder nach der Frist rechnen
              </label>
            </div>
          </Field>
        ) : null}
        {zuruecknehmen ? (
          <Callout icon="i">
            {vonHand === stand.length
              ? vonHand === 1
                ? 'Der gewählte Schritt hat ein Soll von Hand.'
                : `Alle ${vonHand} gewählten Schritte haben ein Soll von Hand.`
              : `${vonHand} von ${stand.length} gewählten Schritten ${
                  vonHand === 1 ? 'hat ein Soll von Hand – nur er wird' : 'haben ein Soll von Hand – nur sie werden'
                } geändert.`}{' '}
            Das Soll wird danach wieder aus Eingang und Frist berechnet; ein angegebener Grund entfällt.
          </Callout>
        ) : (
          <>
            <AenderungsartWahl
              value={art}
              onChange={(neu) => {
                setUmgeschaltet(true);
                setArt(neu);
              }}
            />
            {art === 'datum' ? (
              <Field label="Soll-Termin">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <TextInput
                    className="input w-auto"
                    value={datum}
                    onChange={setDatum}
                    type="date"
                    aria-label="Soll-Termin"
                    autoFocus={!umgeschaltet}
                    onKeyDown={beiEnter(uebernehmen)}
                  />
                  <SollWochentag datum={datum} />
                </div>
              </Field>
            ) : (
              <Field {...VERSCHIEBEN_FELD}>
                <TextInput value={tage} onChange={setTage} {...VERSCHIEBEN_EINGABE} onKeyDown={beiEnter(uebernehmen)} />
              </Field>
            )}
            {tageFalsch ? (
              <span id="soll-tage" className="pll-warnung">
                {tageFalsch}
              </span>
            ) : null}
            <SollHinweise texte={hinweise.texte} />
            {hinweise.vorHeute ? (
              <label className="checkbox" id="soll-bestaetigen">
                <input
                  type="checkbox"
                  checked={bestaetigt === angabe}
                  onChange={(e) => setBestaetigt(e.target.checked ? angabe : '')}
                />
                Soll-Termin in der Vergangenheit bestätigen
              </label>
            ) : null}
            <div className="small muted">
              Der neue Termin ersetzt die gerechnete Frist; die folgenden Schritte rücken mit. Im Terminnachweis steht
              der Unterschied zur gerechneten Frist: Tage danach bei der Seite der zuständigen Funktion, Tage davor als
              Zeitgewinn. Verzug zählt ab dem neuen Termin.
            </div>
            {stand.length > 0 ? (
              <div className="stack" style={{ gap: 6 }}>
                <div className="small">
                  <strong>{schritteText(stand.length)}</strong>
                  {!aenderung ? ' mit bisherigem Soll:' : stand.length === 1 ? ' erhält ein neues Soll:' : ' erhalten ein neues Soll:'}
                </div>
                <DialogListe
                  eintraege={stand}
                  schluessel={({ run, step }) => `${run.id}|${step.id}`}
                  anzahlText={schritteText}
                  zeile={({ run, step, neu }) => (
                    <>
                      <CodierungText text={planVon(data.documents, run)} /> · {step.name}
                      {mehrereProjekte ? ` · ${data.projects.find((p) => p.id === run.projectId)?.nummer ?? ''}` : ''}:{' '}
                      <span className="whitespace-nowrap">
                        {formatDate(step.sollDatum)}
                        {step.sollManuell ? ' (von Hand)' : ''}
                        {neu ? ` → ${formatDate(neu)}` : ''}
                      </span>
                    </>
                  )}
                />
              </div>
            ) : null}
            {nichtOffen > 0 ? (
              <span className="pll-warnung">
                {stand.length === 0
                  ? KEINER_OFFEN
                  : `${schritteText(nichtOffen)} der Auswahl ${nichtOffen === 1 ? 'ist' : 'sind'} nicht mehr offen und ${
                      nichtOffen === 1 ? 'bleibt' : 'bleiben'
                    } unverändert.`}
              </span>
            ) : null}
            <Field label="Grund (freiwillig)" hint="steht im Änderungsprotokoll und im Terminnachweis">
              <TextInput
                value={grund}
                onChange={setGrund}
                placeholder="z. B. Fristverlängerung vereinbart"
                aria-label="Grund des Solls von Hand"
                onKeyDown={beiEnter(uebernehmen)}
              />
            </Field>
          </>
        )}
      </div>
    </Modal>
  );
}
