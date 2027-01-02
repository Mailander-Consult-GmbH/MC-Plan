/**
 * Reiter „Funktion“ eines Projekts – gegliedert nach der Art der Funktion.
 *
 * Gezeigt werden die **besetzten** Funktionen – wie die Projektbeteiligten der
 * Projektsteuerung: wer im Projekt welche Funktion ausfüllt, mit Adressdaten.
 * Ein Projekt führt alle Funktionen des Katalogs, die meisten unbesetzt; diese
 * große Liste steht im Hintergrund zur Auswahl: „Person hinzufügen“ wählt die
 * Funktion daraus (nach Art gegliedert) und die Person – neu oder schon im
 * Projekt. Die Gliederung entspricht der projektübergreifenden Seite
 * „Funktionen“: Die Reiter wählen die Art („Alle“ zeigt jede Art unter ihrer
 * Gruppenzeile), der Filter daneben das Gewerk – es steht als Abzeichen hinter
 * jeder Bezeichnung.
 *
 * Unbesetzte Funktionen erscheinen im Projekt nur in dieser Auswahl – dort
 * steht an der unbesetzten Funktion eines Gewerks auch, wer über die
 * übergreifende Funktion einspringt. Eine besetzte Funktion lässt sich
 * bearbeiten (Stift) und dort auch löschen; eine neue entsteht in der Auswahl
 * („+ Neue Funktion anlegen …“), ein neues Gewerk im Dialog einer Funktion
 * (Knopf „Gewerk“). Gelöscht wird ein Gewerk unter Einstellungen → Funktionen.
 * „Funktion löschen?“ und „Person löschen?“ sagen vorher, welche offenen
 * Schritte dadurch an wen gehen oder niemanden mehr haben (`loeschWechsel`).
 *
 * Die eigene Funktion Planlaufmanagement erscheint hier nicht: Sie füllt stets
 * die angemeldete Person mit ihrem Profil aus (siehe istEigeneFunktion).
 *
 * Solange offene Schritte laufender Planläufe niemanden haben, steht oben die
 * Karte „Lücken der Zuständigkeit“ (domain/besetzung.ts,
 * `zustaendigkeitsLuecken`): je Funktion · Gewerk die Zahl der Planläufe und
 * Schritte, mit „Besetzen …“ (Besetzungsdialog der gemeinten Funktion) bzw.
 * „Funktion anlegen …“, wenn das Projekt sie weder für das Gewerk noch
 * übergreifend führt.
 * Sie zeigt nur die Lücken – keine Liste der unbesetzten Funktionen.
 */
import { useMemo, useRef, useState } from 'react';
import {
  EIGENE_ROLLE,
  funktionsName,
  istEigeneFunktion,
  kuerzelAus,
  type AppData,
  type Contact,
  type ID,
  type Project,
  type Role,
} from '../../domain/types';
import { funktionLoeschen, kontaktLoeschen, type Vorgang } from '../../domain/bestand';
import { gewerkWieInListe, gewerkeFuerProjekt, kontaktName, zustaendigkeitenNachziehen } from '../../domain/engine';
import {
  KEINE_ANGABEN,
  angabenFuerNeuePerson,
  besetzungAufheben as aufhebungRechnen,
  besetzungsWechsel,
  funktionBesetzen as besetzungRechnen,
  identitaetGeaendert,
  leereErgaenzen,
  lueckeName,
  personErsetzen as ersetzungRechnen,
  vorhandenePerson,
  wechselZahlen,
  zustaendigkeitsLuecken,
  type KontaktAngaben,
  type Luecke,
  type Wechsel,
} from '../../domain/besetzung';
import { mitZustaendigkeitsText, zustaendigkeitsText } from '../../domain/zustaendigkeitsMeldung';
import { today } from '../../../../shared/dates';
import { fokusInListeHalten } from '../../../../shared/fokus';
import type { ProjektTab } from '../../lib/router';
import { useStore } from '../../store/store';
import { nachSuche } from '../../../../shared/suche';
import { useToast } from '../../../../shared/toast';
import {
  ALLE_ARTEN,
  ALLE_GEWERKE,
  ArtGruppenZeile,
  ArtReiter,
  GewerkAbzeichen,
  GewerkFilter,
  OHNE_GEWERK,
  artWahlGueltig,
  gewerkPasst,
  gewerkWahlGueltig,
  useWahlNachziehen,
} from '../../../../gemeinsam/FunktionsArten';
import { artInfo, funktionenVergleich, nachArt } from '../../../../gemeinsam/funktionskatalog';
import { funktionsSchluessel } from '../../../../gemeinsam/register';
import { FunktionsMaske, useFunktionsFormular } from '../../components/FunktionsFelder';
import { GeloeschtHinweis, useAusgangsstand, useVerwerfenFrage } from '../../components/Verwerfen';
import { FunktionsZelle, anzahlText, inSchrittenGenannt } from '../../components/FunktionsListe';
import { FunktionsAuswahl, type FunktionsWahl } from '../../components/FunktionsAuswahl';
import { RollenImport } from './RollenImport';
import {
  Avatar,
  Callout,
  Card,
  CardHeader,
  ConfirmDialog,
  EmptyState,
  Field,
  Modal,
  Search,
  Select,
  TextArea,
  TextInput,
  alsKlickZeile,
  beiEnter,
} from '../../../../shared/ui';
import { Icon } from '../../../../shared/icons';
import '../../components/funktionen.css';

/** Spalten der Funktionstabelle – die Gruppenzeile je Art geht über alle. */
const SPALTEN = 5;

export function RollenFunktionen({ project, gotoTab }: { project: Project; gotoTab: (tab: ProjektTab) => void }) {
  const { data } = useStore();
  const [artWahl, setArtWahl] = useState(ALLE_ARTEN);
  const [gewerkWahl, setGewerkWahl] = useState(ALLE_GEWERKE);
  const [suche, setSuche] = useState('');
  const [besetzen, setBesetzen] = useState<Role | null>(null);
  const [funktionDialog, setFunktionDialog] = useState<Role | null>(null);
  const [importOffen, setImportOffen] = useState(false);
  const [loeschen, setLoeschen] = useState<Role | null>(null);
  const [personLoeschen, setPersonLoeschen] = useState<Contact | null>(null);
  const [person, setPerson] = useState<Contact | null>(null);
  const [neuePerson, setNeuePerson] = useState(false);
  /** Lücke, für die das Projekt noch keine Funktion führt – „Funktion anlegen …“. */
  const [lueckeAnlegen, setLueckeAnlegen] = useState<Luecke | null>(null);
  /** Aus einer Lücke neu angelegte Funktion – sie wird danach gleich besetzt. */
  const [angelegtId, setAngelegtId] = useState<ID | null>(null);

  // Die eigene Funktion füllt immer die angemeldete Person aus – sie wird hier
  // weder angezeigt noch zur Auswahl angeboten.
  const rollen = data.roles.filter((r) => r.projectId === project.id && !istEigeneFunktion(r));
  const kontakte = data.contacts.filter((c) => c.projectId === project.id);
  // „Seite offen“ steht nur an Funktionen, die ein Workflow oder ein Planlauf des Projekts nennt
  const genannt = inSchrittenGenannt([
    ...data.templates.filter((t) => t.projectId === null || t.projectId === project.id),
    ...data.runs.filter((r) => r.projectId === project.id),
  ]);

  /** Gewerke aus den Stammdaten, ergänzt um die im Projekt vorkommenden. */
  const gewerke = gewerkeFuerProjekt(data, project.id);

  // Offene Schritte laufender Planläufe ohne zuständige Person – nach Funktion · Gewerk
  const luecken = useMemo(
    () => zustaendigkeitsLuecken({ runs: data.runs, documents: data.documents, contacts: data.contacts, roles: data.roles }, project.id),
    [data.runs, data.documents, data.contacts, data.roles, project.id],
  );
  const angelegt = angelegtId ? rollen.find((r) => r.id === angelegtId) : undefined;
  /** Besetzen bzw. Anlegen aus einer Lücke; der Fokus bleibt danach in der Karte (die Zeile kann gehen). */
  const lueckeSchliessen = (l: Luecke, ausloeser: HTMLElement | null) => {
    if (!l.roleName) return;
    fokusInListeHalten(ausloeser, '.pl-luecke-knopf');
    if (l.rolle) setBesetzen(l.rolle);
    else setLueckeAnlegen(l);
  };

  // Wer welche Funktion ausfüllt – je Funktion die erste Person, die sie nennt
  const inhaber = new Map<ID, Contact>();
  for (const c of kontakte) {
    for (const z of c.zuordnungen) if (!inhaber.has(z.roleId)) inhaber.set(z.roleId, c);
  }
  /** Person, die eine Funktion ausfüllt. */
  const besetztVon = (rolle: Role) => inhaber.get(rolle.id);

  // Was die Liste führt: die besetzten Funktionen – alle übrigen stehen nur zur Auswahl
  const gefuehrt = rollen.filter((r) => inhaber.has(r.id));
  // Erste Ebene: die Art – nur Arten, die die Liste führt. Eine Art, die es nicht mehr gibt, fällt auf „Alle“ zurück.
  const art = artWahlGueltig(
    artWahl,
    gefuehrt.map((r) => r.art),
  );
  const alleArten = art === ALLE_ARTEN;
  // Zweite Ebene: das Gewerk – die Gewerke, die in der Liste vorkommen
  const filterGewerke = gewerke.filter((g) => gefuehrt.some((r) => r.gewerk === g));
  const gewerkFilter = gewerkWahlGueltig(gewerkWahl, filterGewerke);
  useWahlNachziehen(artWahl, art, setArtWahl);
  useWahlNachziehen(gewerkWahl, gewerkFilter, setGewerkWahl);

  const inAuswahl = gefuehrt.filter(
    (r) => (alleArten || artInfo(r.art).id === art) && gewerkPasst(r.gewerk, gewerkFilter),
  );
  const sichtbar = nachSuche(inAuswahl, suche, (r) => {
    const c = besetztVon(r);
    return [funktionsName(r), r.kuerzel, c ? `${c.vorname} ${c.nachname}` : '', c?.firma, c?.email];
  }).sort(funktionenVergleich(gewerke));
  const gruppen = nachArt(sichtbar);

  // Personen, die (noch) keine der hier geführten Funktionen ausfüllen – etwa
  // aus einem Import. Die angemeldete Person selbst gehört nicht dazu.
  const ohneFunktion = kontakte.filter(
    (c) => !c.eigen && !c.zuordnungen.some((z) => rollen.some((r) => r.id === z.roleId)),
  );

  /** Nach dem Speichern: Die Ansicht folgt der Funktion in ihre Art und ihr Gewerk, statt sie zu verlieren. */
  const zeigen = (f: Pick<Role, 'art' | 'gewerk'>) => {
    if (!alleArten && artInfo(f.art).id !== art) setArtWahl(artInfo(f.art).id);
    if (!gewerkPasst(f.gewerk, gewerkFilter)) setGewerkWahl(ALLE_GEWERKE);
  };

  const gewerkZusatz =
    gewerkFilter === ALLE_GEWERKE ? '' : gewerkFilter === OHNE_GEWERK ? ', übergreifend' : ` im Gewerk ${gewerkFilter}`;
  // Die Art „Projektsteuerung und Planlaufmanagement“ zeigt eine Funktion weniger, als der Katalog nennt
  const eigeneFehlt = (alleArten || art === 'ps-plm') && gewerkPasst(null, gewerkFilter);

  return (
    // Liste für den Fokus: Schließt eine Besetzung die letzte Lücke, geht er an die nächste Überschrift.
    // id: Ziel von „Zu den Funktionen“ im Reiter „Pflichtenheft“ – mit Abstand, damit die Reiter darüber stehen bleiben
    <div className="stack scroll-mt-24" id="projekt-funktionen" data-fokus-liste>
      {luecken.length > 0 ? (
        <LueckenKarte
          luecken={luecken}
          runs={data.runs}
          onSchliessen={lueckeSchliessen}
          onPlanliste={() => gotoTab('plaene')}
        />
      ) : null}

      <ArtReiter
        arten={gefuehrt.map((r) => r.art)}
        wahl={art}
        onWahl={setArtWahl}
        anzahl={(a) => gefuehrt.filter((r) => artInfo(r.art).id === a && gewerkPasst(r.gewerk, gewerkFilter)).length}
      />

      {/* Beide Gruppen brechen um: Bei schmaler Breite ragte „Neue Funktion“ sonst über den Rand */}
      <div className="pl-werkzeug">
        <div className="pl-werkzeug-filter">
          <Search value={suche} onChange={setSuche} placeholder="Funktion, Person, Firma …" />
          <GewerkFilter gewerke={filterGewerke} wahl={gewerkFilter} onWahl={setGewerkWahl} />
        </div>
        <div className="pl-werkzeug-knoepfe">
          <button type="button" className="btn btn-outline" onClick={() => setImportOffen(true)}>
            <Icon name="importieren" size={14} /> Excel-Import
          </button>
          <button type="button" className="btn btn-primary" onClick={() => setNeuePerson(true)}>
            <Icon name="plus" size={14} /> Person hinzufügen
          </button>
        </div>
      </div>

      <Card>
        <CardHeader
          titel={alleArten ? 'Besetzte Funktionen' : artInfo(art).name}
          sub={`${
            sichtbar.length === inAuswahl.length
              ? anzahlText(inAuswahl.length)
              : `${sichtbar.length} von ${anzahlText(inAuswahl.length)}`
          }${gewerkZusatz} · je Funktion genau eine Person${
            eigeneFehlt ? '; das Planlaufmanagement übernimmt stets die angemeldete Person' : ''
          }`}
        />
        {sichtbar.length === 0 ? (
          suche.trim() ? (
            // Suche ohne Treffer ist kein leerer Bestand – kein Anlegen-Knopf
            <EmptyState icon="person" titel="Keine Funktion gefunden" text="Für diese Suche gibt es keinen Treffer." />
          ) : gefuehrt.length === 0 ? (
            // Noch niemand im Projekt: Die Funktionen stehen zur Auswahl bereit
            <EmptyState
              icon="person"
              titel="Noch keine Funktion besetzt"
              text={`Fügen Sie die Personen des Projekts hinzu und weisen Sie ihnen ihre Funktion zu – zur Auswahl ${
                rollen.length === 1 ? 'steht 1 Funktion' : `stehen ${rollen.length} Funktionen`
              }.`}
              action={
                <button type="button" className="btn btn-primary" onClick={() => setNeuePerson(true)}>
                  <Icon name="plus" size={14} /> Person hinzufügen
                </button>
              }
            />
          ) : (
            // Art und Gewerk zusammen treffen keine besetzte Funktion – kein leerer Bestand
            <EmptyState
              icon="person"
              titel="Keine Funktion besetzt"
              text="In dieser Auswahl füllt noch keine Person eine Funktion aus."
            />
          )
        ) : (
          <div className="table-scroll">
            <table className="table pl-funktionstabelle">
              <thead>
                <tr>
                  <th>Funktion</th>
                  <th>Besetzt durch</th>
                  <th className="col-optional">Firma / Büro</th>
                  <th className="col-optional">Kontakt</th>
                  <th className="actions" />
                </tr>
              </thead>
              <tbody>
                {/* Eine flache Liste mit Schlüsseln statt je Art ein Fragment: Wechselt eine Zeile die Art, hängt React
                    sie um, statt sie neu aufzubauen – der Knopf, der den Dialog geöffnet hat, bekommt den Fokus zurück */}
                {gruppen.flatMap((g) => [
                  // Unter einer Art nennt sie der Kartentitel – die Gruppenzeile steht nur unter „Alle“
                  alleArten ? (
                    <ArtGruppenZeile key={`art-${g.art.id}`} art={g.art.id} spalten={SPALTEN} anzahl={g.eintraege.length} />
                  ) : null,
                  ...g.eintraege.map((rolle) => {
                    const c = besetztVon(rolle);
                    return (
                      <tr key={rolle.id} className="clickable" {...alsKlickZeile(() => setBesetzen(rolle))}>
                        <td>
                          <FunktionsZelle
                            funktion={rolle}
                            kuerzel
                            beschreibung
                            seiteNoetig={genannt.has(rolle.name.trim().toLowerCase())}
                          />
                        </td>
                        <td>
                          {c ? (
                            <span className="row" style={{ gap: 8 }}>
                              <Avatar name={`${c.vorname} ${c.nachname}`} farbe={rolle.farbe} />
                              <strong>
                                {c.vorname} {c.nachname}
                              </strong>
                            </span>
                          ) : (
                            <span className="tertiary small pl-unbesetzt">– nicht besetzt –</span>
                          )}
                        </td>
                        <td className="small muted col-optional">{c?.firma || '–'}</td>
                        <td className="small col-optional">
                          {c?.email ? (
                            <a href={`mailto:${c.email}`} onClick={(e) => e.stopPropagation()}>
                              {c.email}
                            </a>
                          ) : (
                            <span className="tertiary">–</span>
                          )}
                          {c?.telefon || c?.mobil ? (
                            <div className="tertiary small">{[c.telefon, c.mobil].filter(Boolean).join(' · ')}</div>
                          ) : null}
                          {c ? <SharePointLinks kontakt={c} /> : null}
                        </td>
                        <td className="actions">
                          <button
                            type="button"
                            className="btn-icon"
                            aria-label="Funktion bearbeiten"
                            title="Funktion bearbeiten"
                            onClick={(e) => {
                              e.stopPropagation();
                              setFunktionDialog(rolle);
                            }}
                          >
                            <Icon name="bearbeiten" size={15} />
                          </button>
                          {/* Kein Papierkorb in der Zeile: Löschen nähme die Funktion auch aus der Auswahl – es steht
                              im Dialog „Funktion bearbeiten“; wer eine Person aus der Funktion nehmen will, hebt in
                              der Besetzung (Klick auf die Zeile) die Besetzung auf */}
                        </td>
                      </tr>
                    );
                  }),
                ])}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {ohneFunktion.length > 0 ? (
        <Card>
          <CardHeader
            titel="Personen ohne Funktion"
            sub="Im Projekt hinterlegt, aber keiner Funktion zugeordnet"
          />
          <div className="table-scroll">
            <table className="table">
              <thead>
                <tr>
                  <th>Person</th>
                  <th className="col-optional">Firma / Büro</th>
                  <th>Kontakt</th>
                  <th className="actions" />
                </tr>
              </thead>
              <tbody>
                {ohneFunktion.map((c) => (
                  <tr key={c.id} className="clickable" {...alsKlickZeile(() => setPerson(c))}>
                    <td>
                      <span className="row" style={{ gap: 8 }}>
                        <Avatar name={`${c.vorname} ${c.nachname}`} />
                        <strong>
                          {c.vorname} {c.nachname}
                        </strong>
                      </span>
                    </td>
                    <td className="small muted col-optional">{c.firma || '–'}</td>
                    <td className="small">{c.email || '–'}</td>
                    <td className="actions">
                      <button type="button" className="btn-icon" aria-label="Person bearbeiten" title="Person bearbeiten">
                        <Icon name="bearbeiten" size={15} />
                      </button>
                      <button
                        type="button"
                        className="btn-icon"
                        aria-label="Person löschen"
                        title="Person löschen"
                        onClick={(e) => {
                          e.stopPropagation();
                          setPersonLoeschen(c);
                        }}
                      >
                        <Icon name="loeschen" size={15} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : null}

      {besetzen ? (
        <BesetzungsDialog
          project={project}
          rolle={besetzen}
          rollen={rollen}
          gewerke={gewerke}
          kontakte={kontakte}
          onClose={() => setBesetzen(null)}
          onBesetzt={zeigen}
        />
      ) : null}

      {person ? (
        <BesetzungsDialog
          project={project}
          rolle={null}
          rollen={rollen}
          gewerke={gewerke}
          kontakt={person}
          kontakte={kontakte}
          onClose={() => setPerson(null)}
          onBesetzt={zeigen}
        />
      ) : null}

      {neuePerson ? (
        <BesetzungsDialog
          project={project}
          rolle={null}
          rollen={rollen}
          gewerke={gewerke}
          kontakte={kontakte}
          onClose={() => setNeuePerson(false)}
          onBesetzt={zeigen}
        />
      ) : null}

      {angelegt ? (
        <BesetzungsDialog
          project={project}
          rolle={angelegt}
          rollen={rollen}
          gewerke={gewerke}
          kontakte={kontakte}
          onClose={() => setAngelegtId(null)}
          onBesetzt={zeigen}
        />
      ) : null}

      {lueckeAnlegen ? (
        <FunktionsDialog
          project={project}
          gewerke={gewerke}
          vorgabe={{
            name: lueckeAnlegen.roleName,
            gewerk: lueckeAnlegen.gewerk ? gewerkWieInListe(gewerke, lueckeAnlegen.gewerk) : null,
          }}
          onClose={() => setLueckeAnlegen(null)}
          onGespeichert={() => undefined}
          onAngelegt={setAngelegtId}
        />
      ) : null}

      {funktionDialog ? (
        <FunktionsDialog
          project={project}
          rolle={funktionDialog}
          gewerke={gewerke}
          vorgabe={{ gewerk: null }}
          onClose={() => setFunktionDialog(null)}
          onGespeichert={zeigen}
          onLoeschen={() => {
            // Erst den Dialog schließen (der Fokus geht an den Stift zurück), dann rückfragen
            setLoeschen(funktionDialog);
            setFunktionDialog(null);
          }}
        />
      ) : null}

      {importOffen ? <RollenImport project={project} onClose={() => setImportOffen(false)} /> : null}

      {loeschen ? (
        <FunktionLoeschenFrage
          project={project}
          rolle={loeschen}
          inhaber={besetztVon(loeschen)}
          onClose={() => setLoeschen(null)}
        />
      ) : null}

      {personLoeschen ? (
        <PersonLoeschenFrage project={project} kontakt={personLoeschen} onClose={() => setPersonLoeschen(null)} />
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------ */

/**
 * Welche offenen Schritte laufender Planläufe ein Löschen an eine andere
 * Person oder an niemanden gibt – gerechnet an der Probe mit derselben
 * Löschfunktion wie im Store und `zustaendigkeitenNachziehen`, wie bei
 * „Besetzung aufheben“.
 */
function loeschWechsel(data: AppData, projectId: ID, loeschen: (d: AppData, v: Vorgang) => AppData): Wechsel[] {
  const probe = loeschen(data, { zeitpunkt: '', heute: today(), bearbeiter: '' });
  return besetzungsWechsel(data, zustaendigkeitenNachziehen(probe), projectId);
}

/** Zahl der wechselnden Schritte je neuer Person (null = niemand). */
function jePerson(wechsel: readonly Wechsel[]): Map<ID | null, number> {
  const zahl = new Map<ID | null, number>();
  for (const w of wechsel) zahl.set(w.an, (zahl.get(w.an) ?? 0) + 1);
  return zahl;
}

/**
 * Die Folge eines Löschens in einem Satz: „6 offene Schritte in 1 laufenden
 * Planlauf haben danach niemanden – 1 davon steht gerade an.“ bzw. „… gehen an
 * Thomas Berger …“; gehen sie an Verschiedene, mit der Zahl je Person.
 */
function folgeSatz(wechsel: readonly Wechsel[], kontakte: readonly Contact[]): string {
  const { offen, anstehend, laeufe } = wechselZahlen(wechsel);
  if (offen === 0) return 'Kein offener Schritt eines laufenden Planlaufs wechselt dadurch die Person.';
  const kopf = `${schritte(offen)} in ${laeufe === 1 ? '1 laufenden Planlauf' : `${laeufe} laufenden Planläufen`}`;
  const steht = offen === 1 ? 'er steht gerade an' : `${anstehend} davon ${anstehend === 1 ? 'steht' : 'stehen'} gerade an`;
  const ziele = [...jePerson(wechsel)].sort((a, b) => b[1] - a[1]);
  const wohin = ([an, n]: [ID | null, number]) =>
    an
      ? `${n === 1 ? 'geht' : 'gehen'} an ${kontaktName(kontakte.find((c) => c.id === an)) || 'unbekannt'}`
      : `${n === 1 ? 'hat' : 'haben'} danach niemanden`;
  if (ziele.length === 1) return `${kopf} ${wohin(ziele[0])}${anstehend > 0 ? ` – ${steht}` : ''}.`;
  return `${kopf} wechseln die Person${anstehend > 0 ? ` (${steht})` : ''}: ${ziele.map((z) => `${z[1]} ${wohin(z)}`).join(', ')}.`;
}

/**
 * „Funktion löschen?“ – nennt, wer sie ausfüllt und was mit den offenen
 * Schritten geschieht, und weist auf „Besetzung aufheben“ hin: Meist soll nur
 * die Person wechseln, nicht die Funktion entfallen. Gerechnet wird, solange
 * die Rückfrage offen ist; die Kurzmeldung danach nennt dieselbe Zahl.
 */
function FunktionLoeschenFrage({
  project,
  rolle,
  inhaber,
  onClose,
}: {
  project: Project;
  rolle: Role;
  /** Wer die Funktion ausfüllt. */
  inhaber: Contact | undefined;
  onClose: () => void;
}) {
  const { data, deleteRole } = useStore();
  const toast = useToast();
  const wechsel = useMemo(
    () => loeschWechsel(data, project.id, (d, v) => funktionLoeschen(d, rolle.id, v)),
    [data, project.id, rolle.id],
  );
  const folge = inhaber
    ? `${kontaktName(inhaber) || 'Eine Person'} füllt sie aus${wechsel.length > 0 ? ':' : '.'} ${folgeSatz(wechsel, data.contacts)} Soll nur die Person wechseln oder ausscheiden, öffnen Sie stattdessen die Zeile der Funktion: Dort wählen Sie eine andere Person oder „Besetzung aufheben“.`
    : `Niemand füllt sie aus; Prozessschritte mit dieser Funktion bleiben bestehen.${wechsel.length > 0 ? ` ${folgeSatz(wechsel, data.contacts)}` : ''}`;
  return (
    <ConfirmDialog
      titel="Funktion löschen?"
      text={`„${funktionsName(rolle)}“ wird aus diesem Projekt entfernt. ${folge}`}
      onConfirm={() => {
        deleteRole(rolle.id);
        toast(mitZustaendigkeitsText('Funktion gelöscht.', zustaendigkeitsText(jePerson(wechsel), data.contacts)));
      }}
      onClose={onClose}
    />
  );
}

/**
 * „Person löschen?“ – für eine Person ohne Funktion, aus der Liste wie aus dem
 * Besetzungsdialog: Offene Schritte, die sie von Hand hat, folgen danach
 * wieder der Besetzung ihrer Funktion (`kontaktLoeschen`); die Rückfrage sagt,
 * wie viele es sind und wer sie bekommt, die Kurzmeldung nennt dieselbe Zahl.
 */
function PersonLoeschenFrage({
  project,
  kontakt,
  onGeloescht,
  onClose,
}: {
  project: Project;
  kontakt: Contact;
  onGeloescht?: () => void;
  onClose: () => void;
}) {
  const { data, deleteContact } = useStore();
  const toast = useToast();
  const wechsel = useMemo(
    () => loeschWechsel(data, project.id, (d, v) => kontaktLoeschen(d, kontakt.id, v)),
    [data, project.id, kontakt.id],
  );
  const besetzung =
    wechsel.length === 0
      ? ''
      : wechsel.length === 1
        ? ' Für diesen Schritt gilt danach wieder die Besetzung seiner Funktion.'
        : ' Für diese Schritte gilt danach wieder die Besetzung ihrer Funktion.';
  return (
    <ConfirmDialog
      titel="Person löschen?"
      text={`${kontaktName(kontakt) || 'Die Person'} wird aus diesem Projekt entfernt. ${folgeSatz(wechsel, data.contacts)}${besetzung}`}
      onConfirm={() => {
        deleteContact(kontakt.id);
        toast(mitZustaendigkeitsText('Person gelöscht.', zustaendigkeitsText(jePerson(wechsel), data.contacts)));
        onGeloescht?.();
      }}
      onClose={onClose}
    />
  );
}

/* ------------------------------------------------------------------ */

/**
 * Karte „Lücken der Zuständigkeit“: je Funktion · Gewerk, wie viele offene
 * Schritte laufender Planläufe niemanden haben („Fachplaner · VA – 1 Planlauf,
 * 3 offene Schritte“), mit dem Weg zur Besetzung. Fehlt den Einträgen nur das
 * Gewerk (`Luecke.gewerkFehlt`), führt er in die Planliste statt zu einer neuen
 * Funktion.
 */
function LueckenKarte({
  luecken,
  runs,
  onSchliessen,
  onPlanliste,
}: {
  luecken: Luecke[];
  runs: AppData['runs'];
  onSchliessen: (l: Luecke, ausloeser: HTMLElement | null) => void;
  onPlanliste: () => void;
}) {
  const schritteGesamt = luecken.reduce((n, l) => n + l.schritte, 0);
  return (
    <Card>
      <CardHeader
        titel="Lücken der Zuständigkeit"
        sub={`${schritteGesamt === 1 ? '1 offener Schritt' : `${schritteGesamt} offene Schritte`} laufender Planläufe ${
          schritteGesamt === 1 ? 'hat' : 'haben'
        } keine zuständige Person – mit der Besetzung bekommen sie eine.`}
      />
      {/* Zeilen statt Tabelle: Schmal bricht der Knopf unter den Text um und bleibt ohne Querrollen erreichbar */}
      <div>
        {luecken.map((l) => {
          const namen = l.laeufe.map((id) => runs.find((r) => r.id === id)?.name ?? '').filter(Boolean);
          const uebergreifend = l.rolle && l.rolle.gewerk === null && l.gewerk;
          return (
            <div key={`${l.roleName}|${l.gewerk}`} className="list-row">
              <div className="min-w-0 flex-1">
                <strong>{lueckeName(l)}</strong>
                <div className="small muted">
                  {l.laeufe.length === 1 ? '1 Planlauf' : `${l.laeufe.length} Planläufe`}, {schritte(l.schritte)}
                  {l.anstehend > 0 ? ` (davon ${schritte(l.anstehend, 'anstehend')})` : ''}
                </div>
                <div className="small tertiary">
                  {namen.slice(0, 3).join(', ')}
                  {namen.length > 3 ? ` und ${namen.length - 3} ${namen.length === 4 ? 'weiterer' : 'weitere'}` : ''}
                </div>
                {!l.roleName ? (
                  <div className="small tertiary">Die Funktion wird im Planlauf unter „Schritt anpassen“ gewählt.</div>
                ) : l.gewerkFehlt ? (
                  <div className="small tertiary">
                    {l.laeufe.length === 1 ? 'Dieser Eintrag hat kein Gewerk. Kreuzen Sie ihn' : 'Diese Einträge haben kein Gewerk. Kreuzen Sie sie'}{' '}
                    in der Planliste an und tragen Sie es über „Gewerk/Planungsphase …“ nach – dann gilt die Besetzung des
                    Gewerks.
                  </div>
                ) : !l.rolle ? (
                  // Gemeint ist die Funktion des Gewerks oder die übergreifende – in anderen Gewerken kann es sie geben
                  <div className="small tertiary">
                    {l.gewerk
                      ? `Das Projekt führt die Funktion „${l.roleName}“ weder für ${l.gewerk} noch übergreifend.`
                      : `Das Projekt führt keine übergreifende Funktion „${l.roleName}“.`}
                  </div>
                ) : uebergreifend ? (
                  <div className="small tertiary">Besetzt wird die übergreifende Funktion – sie gilt in allen Gewerken.</div>
                ) : null}
              </div>
              {l.gewerkFehlt ? (
                <button type="button" className="btn btn-sm" onClick={onPlanliste}>
                  Zur Planliste
                </button>
              ) : l.roleName ? (
                <button type="button" className="btn btn-sm pl-luecke-knopf" onClick={(e) => onSchliessen(l, e.currentTarget)}>
                  {l.rolle ? 'Besetzen …' : 'Funktion anlegen …'}
                </button>
              ) : null}
            </div>
          );
        })}
      </div>
    </Card>
  );
}

/* ------------------------------------------------------------------ */

/** Platzhalter-Kennung einer neuen Person – nur für die Vorschau, welche Schritte wechseln. */
const NEUE_PERSON = '__neue-person__';

/** Anzahl mit Wort: „1 offener Schritt“, „3 offene Schritte“. */
const schritte = (n: number, art: 'offen' | 'anstehend' = 'offen') =>
  art === 'offen' ? `${n} ${n === 1 ? 'offener Schritt' : 'offene Schritte'}` : `${n} ${n === 1 ? 'anstehender' : 'anstehende'}`;

/** Entscheidungen aus den Rückfragen beim Speichern – mit ihnen läuft `speichern` erneut. */
interface Entscheidungen {
  /** Name oder E-Mail der gewählten Person geändert: Angaben berichtigen oder eine neue Person anlegen. */
  angaben?: 'berichtigen' | 'neu';
  /** Die neu erfasste Person führt das Projekt schon: sie verwenden oder trotzdem neu anlegen. */
  doppelt?: 'vorhanden' | 'neu';
  /** Wechsel bestätigt; true: anstehende Schritte bei der bisherigen Person lassen. */
  behalten?: boolean;
  /** „Speichern und weitere Person“: Der Dialog bleibt danach mit leerem Formular offen. */
  weitere?: boolean;
}

type Rueckfrage =
  | { art: 'angaben'; kontakt: Contact; ent: Entscheidungen }
  | { art: 'doppelt'; kontakt: Contact; grund: 'email' | 'name'; ent: Entscheidungen }
  | { art: 'wechsel'; wechsel: Wechsel[]; nachher: AppData; ent: Entscheidungen }
  | { art: 'aufheben'; wechsel: Wechsel[]; nachher: AppData };

/**
 * Drei Wege zum selben Ziel:
 *
 * – von der Funktion aus (`rolle` gesetzt, Klick auf eine Zeile): Person
 *   auswählen oder neu erfassen;
 * – von der Person aus (`kontakt` gesetzt, „Personen ohne Funktion“): Angaben
 *   pflegen und die Funktion wahlweise gleich dabei zuweisen;
 * – „Person hinzufügen“ (weder noch): die Funktion aus allen Funktionen des
 *   Projekts wählen – die große Liste im Feld mit Suche (`FunktionsAuswahl`),
 *   nach Art gegliedert, mit dem Kennzeichen „in Workflows genannt“ und
 *   „+ Neue Funktion anlegen …“ am Ende – und die Person dazu: neu erfasst
 *   oder eine, die das Projekt schon führt (sie bekommt die Funktion
 *   zusätzlich). „Speichern und weitere Person“ hält den Dialog danach mit
 *   leerem Formular offen.
 *
 * Ein Klick neben den Dialog verwirft nichts; wer ihn mit geänderten Angaben
 * schließt, wird gefragt (useVerwerfenFrage – eine nur gewählte Funktion oder
 * Person ist keine Eingabe). Die Eingabetaste in einem einzeiligen Feld
 * speichert.
 *
 * Beim Speichern fragt der Dialog nach (domain/besetzung.ts), statt still
 * etwas Ungewolltes zu tun: Sind Name oder E-Mail einer gewählten Person
 * überschrieben, ob ihre Angaben berichtigt werden (sie gelten überall, wo sie
 * geführt wird) oder eine neue Person die Funktion übernimmt; führt das
 * Projekt eine neu erfasste Person schon (gleiche E-Mail, ohne E-Mail gleicher
 * Name), ob die vorhandene die Funktion zusätzlich bekommt; und gibt die
 * Änderung offene Schritte laufender Planläufe an eine andere Person, wie
 * viele es sind – die anstehenden lassen sich bei der bisherigen lassen.
 * Ebenso fragt „Besetzung aufheben“ nach, bevor die Person offene Schritte
 * verliert.
 */
function BesetzungsDialog({
  project,
  rolle,
  rollen,
  gewerke,
  kontakt,
  kontakte,
  onClose,
  onBesetzt,
}: {
  project: Project;
  rolle: Role | null;
  /** Alle Funktionen des Projekts – Auswahl, wenn von der Person aus besetzt wird. */
  rollen: Role[];
  /** Gewerke des Projekts – sie ordnen die Auswahl der Funktionen. */
  gewerke: readonly string[];
  kontakt?: Contact;
  kontakte: Contact[];
  onClose: () => void;
  /** Nach dem Speichern mit Funktion – die Liste folgt ihr in ihre Art und ihr Gewerk. */
  onBesetzt?: (rolle: Role) => void;
}) {
  const { data, funktionBesetzen, besetzungAufheben } = useStore();
  const toast = useToast();
  const bisher = kontakt ?? (rolle ? kontakte.find((c) => c.zuordnungen.some((z) => z.roleId === rolle.id)) : undefined);
  const [personId, setPersonId] = useState<ID | ''>(bisher?.id ?? '');
  // Von der Person aus gewählte Funktion; leer = (noch) ohne Funktion
  const [rolleId, setRolleId] = useState<ID | ''>('');
  const [loeschen, setLoeschen] = useState(false);
  const [neueFunktion, setNeueFunktion] = useState(false);
  const [ersetzen, setErsetzen] = useState(false);
  const [frage, setFrage] = useState<Rueckfrage | null>(null);
  const funktionsFeld = useRef<HTMLInputElement>(null);
  const werteVon = (c?: Contact): KontaktAngaben =>
    c
      ? {
          anrede: c.anrede,
          vorname: c.vorname,
          nachname: c.nachname,
          firma: c.firma,
          email: c.email,
          telefon: c.telefon,
          mobil: c.mobil ?? '',
          oe: c.oe ?? '',
          anschrift: c.anschrift,
          sharepointEingang: c.sharepointEingang ?? '',
          sharepointAusgang: c.sharepointAusgang ?? '',
          notiz: c.notiz,
        }
      : KEINE_ANGABEN;
  const [form, setForm] = useState(werteVon(bisher));
  // Verglichen wird mit den Angaben der gewählten Person; für eine neue ist die Anrede allein nur gewählt, nicht eingegeben
  const { geaendert, festhalten } = useAusgangsstand(personId ? form : { ...form, anrede: '' });
  const verwerfen = useVerwerfenFrage({ geaendert, text: 'Die Angaben zur Person gehen verloren.', onClose });

  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));

  /** Wer eine Funktion ausfüllt. */
  const inhaberVon = (r: Role | undefined) =>
    r ? kontakte.find((c) => c.zuordnungen.some((z) => z.roleId === r.id)) : undefined;
  /** Die übergreifende Funktion gleichen Namens. */
  const uebergreifende = (r: Role) =>
    rollen.find((x) => x.gewerk === null && x.name.trim().toLowerCase() === r.name.trim().toLowerCase());
  // Bezeichnungen, die ein Workflow oder Planlauf des Projekts nennt – Kennzeichen „in Workflows genannt“
  const genannt = useMemo(
    () =>
      inSchrittenGenannt([
        ...data.templates.filter((t) => t.projectId === null || t.projectId === project.id),
        ...data.runs.filter((r) => r.projectId === project.id),
      ]),
    [data.templates, data.runs, project.id],
  );
  // Funktionen zur Auswahl: gegliedert nach ihrer Art (`FunktionsAuswahl`), darin nach Bezeichnung und Gewerk
  const funktionsWahl: FunktionsWahl[] = [...rollen].sort(funktionenVergleich(gewerke)).map((r) => {
    const inhaber = inhaberVon(r);
    // Unbesetzte Funktion eines Gewerks: Ihre Schritte bearbeitet solange die Person der
    // übergreifenden Funktion gleichen Namens (`kontaktFuerRolleUndGewerk`)
    const vertretung = inhaber || r.gewerk === null ? undefined : inhaberVon(uebergreifende(r));
    return {
      wert: r.id,
      name: r.name,
      anzeige: funktionsName(r),
      art: r.art,
      gewerke: [r.gewerk],
      zusatz: inhaber
        ? `besetzt: ${inhaber.vorname} ${inhaber.nachname}`
        : vertretung
          ? `es gilt die übergreifende Funktion: ${vertretung.vorname} ${vertretung.nachname}`
          : undefined,
      genannt: genannt.has(r.name.trim().toLowerCase()),
      suche: [r.kuerzel, inhaber?.vorname, inhaber?.nachname].filter(Boolean).join(' '),
    };
  });
  const gewaehlteRolle = rollen.find((r) => r.id === rolleId);
  const vorherigerInhaber = gewaehlteRolle
    ? kontakte.find((c) => c.zuordnungen.some((z) => z.roleId === gewaehlteRolle.id))
    : undefined;
  // Funktion: entweder die Zeile, aus der der Dialog kommt, oder die Auswahl
  const zielRolle = rolle ?? gewaehlteRolle;
  const geloescht = rolle !== null && !rollen.some((r) => r.id === rolle.id);

  /** Andere Person übernehmen – ihre Angaben füllen das Formular. */
  const personWechseln = (id: string) => {
    const werte = werteVon(kontakte.find((c) => c.id === id));
    setPersonId(id);
    setForm(werte);
    festhalten(werte);
  };

  const speichern = (ent: Entscheidungen = {}) => {
    // Auch die Eingabetaste und eine noch offene Rückfrage kommen hierher
    if (geloescht) return;
    if (!form.nachname.trim()) {
      toast('Bitte einen Nachnamen angeben.');
      return;
    }
    let ziel = personId ? kontakte.find((c) => c.id === personId) : kontakt;
    let angaben: Partial<KontaktAngaben> = form;
    /** Angaben einer neuen Person: das Formular – nach „Neue Person anlegen“ ohne das, was nur die bisherige betrifft. */
    let neueAngaben: KontaktAngaben = form;
    /** Womit eine Person ergänzt wird, die das Projekt schon führt – nach „Neue Person anlegen“ nur das Eingegebene. */
    let ergaenzen: Partial<KontaktAngaben> = form;
    /** Die Person, an deren Stelle eine neue tritt – sie zählt nicht als „schon im Projekt“ (wie bei „Person ersetzen“). */
    let abgeloest: ID | undefined;
    // Name oder E-Mail einer gewählten Person überschrieben: dieselbe Person berichtigen oder eine neue?
    // Von der Person aus („Personen ohne Funktion“) pflegt der Dialog ausdrücklich ihre Angaben.
    if (ziel && !kontakt && identitaetGeaendert(ziel, form)) {
      if (!ent.angaben) {
        setFrage({ art: 'angaben', kontakt: ziel, ent });
        return;
      }
      if (ent.angaben === 'neu') {
        // Das Formular trägt noch Anrede, Telefon, Firma … der bisherigen Person – die neue erbt sie nicht
        const fuerNeue = angabenFuerNeuePerson(ziel, form);
        neueAngaben = fuerNeue.angaben;
        ergaenzen = fuerNeue.eingegeben;
        angaben = neueAngaben;
        abgeloest = ziel.id;
        ziel = undefined;
      }
    }
    // Eine neu erfasste Person, die das Projekt schon führt, wird nicht stillschweigend doppelt angelegt
    if (!ziel) {
      const vorhanden = vorhandenePerson(kontakte, neueAngaben, abgeloest);
      if (vorhanden && !ent.doppelt) {
        setFrage({ art: 'doppelt', ...vorhanden, ent });
        return;
      }
      if (vorhanden && ent.doppelt === 'vorhanden') {
        ziel = vorhanden.kontakt;
        angaben = leereErgaenzen(vorhanden.kontakt, ergaenzen);
      }
    }
    const besetzung = {
      projectId: project.id,
      rolleId: zielRolle?.id ?? null,
      kontaktId: ziel?.id ?? null,
      angaben,
      anstehendeBehalten: ent.behalten ?? false,
    };
    // Gibt die Änderung offene Schritte laufender Planläufe an eine andere Person: erst sagen, wie viele
    const nachher = zustaendigkeitenNachziehen(
      besetzungRechnen(data, { ...besetzung, neueId: NEUE_PERSON, anstehendeBehalten: false }),
    );
    const wechsel = besetzungsWechsel(data, nachher, project.id);
    if (wechsel.length > 0 && ent.behalten === undefined) {
      setFrage({ art: 'wechsel', wechsel, nachher, ent });
      return;
    }

    const vorher = zielRolle ? inhaberVon(zielRolle) : undefined;
    funktionBesetzen(besetzung);
    const name = kontaktName({ ...ziel, ...angaben } as Contact);
    const statt = vorher && vorher.id !== ziel?.id ? ` (bisher ${kontaktName(vorher)})` : '';
    const zahlen = wechselZahlen(wechsel);
    const behalten = ent.behalten ? zahlen.anstehend : 0;
    const vonName = zahlen.von.map((id) => kontaktName(kontakte.find((c) => c.id === id))).join(', ');
    // Bleiben alle wechselnden Schritte bei der bisherigen Person, hieße es sonst „0 offene Schritte übergeben“
    const uebergeben = zahlen.offen - behalten;
    const schritteText =
      zahlen.offen > 0
        ? ` ${uebergeben > 0 ? `${schritte(uebergeben)} übergeben` : 'Kein offener Schritt übergeben'}${behalten > 0 ? `, ${schritte(behalten, 'anstehend')} ${behalten === 1 ? 'bleibt' : 'bleiben'} bei ${vonName}` : ''}.`
        : '';
    // Wechselt die Besetzung (oder bekommt die Funktion erst eine Person), sagt die Meldung, wer sie jetzt ausfüllt
    const besetzt = zielRolle && (!vorher || vorher.id !== ziel?.id);
    const kopf = besetzt
      ? `${funktionsName(zielRolle)} besetzt: ${name}${statt}.`
      : ent.angaben === 'berichtigen'
        ? `Angaben von ${name} berichtigt.`
        : `Angaben von ${name} gespeichert.`;
    toast(`${kopf}${schritteText}`);
    if (zielRolle) onBesetzt?.(zielRolle);
    if (ent.weitere) {
      // Der Dialog bleibt für die nächste Person offen – mit leerem Formular, der Fokus in der Funktion
      personWechseln('');
      setRolleId('');
      funktionsFeld.current?.focus();
      return;
    }
    onClose();
  };
  /** Eingabetaste in einem einzeiligen Feld: speichern. */
  const enter = beiEnter(() => speichern());

  /**
   * Besetzung aufheben – verliert die Person dadurch offene Schritte laufender
   * Planläufe, fragt erst „Zuständigkeit wechselt“ (wie ein Personenwechsel).
   */
  const freigeben = (behalten?: boolean) => {
    if (!rolle || !bisher) return;
    const aufhebung = { projectId: project.id, rolleId: rolle.id, kontaktId: bisher.id, anstehendeBehalten: behalten ?? false };
    const nachher = zustaendigkeitenNachziehen(aufhebungRechnen(data, { ...aufhebung, anstehendeBehalten: false }));
    const wechsel = besetzungsWechsel(data, nachher, project.id);
    if (wechsel.length > 0 && behalten === undefined) {
      setFrage({ art: 'aufheben', wechsel, nachher });
      return;
    }
    besetzungAufheben(aufhebung);
    const zahlen = wechselZahlen(wechsel);
    const bleiben = behalten ? zahlen.anstehend : 0;
    const abgegeben = zahlen.offen - bleiben;
    const schritteText =
      zahlen.offen > 0
        ? ` ${abgegeben > 0 ? `${schritte(abgegeben)} abgegeben` : 'Kein offener Schritt abgegeben'}${bleiben > 0 ? `, ${schritte(bleiben, 'anstehend')} ${bleiben === 1 ? 'bleibt' : 'bleiben'} bei ${kontaktName(bisher)}` : ''}.`
        : '';
    toast(`Besetzung aufgehoben – die Person bleibt im Projekt.${schritteText}`);
    onClose();
  };

  return (
    <>
      <Modal
        titel={rolle ? funktionsName(rolle) : kontakt ? `${kontakt.vorname} ${kontakt.nachname}` : 'Person hinzufügen'}
        sub={
          rolle
            ? 'Funktion besetzen – eine Person mit ihren Adressdaten'
            : kontakt
              ? 'Angaben pflegen und wahlweise einer Funktion zuweisen'
              : 'Funktion wählen und die Person dazu erfassen – oder eine aus dem Projekt übernehmen'
        }
        onClose={verwerfen.schliessen}
        // Ein Klick daneben verwirft die Eingaben nicht
        klickDanebenSchliesst={false}
        footer={
          <>
            {geloescht ? <GeloeschtHinweis was="Diese Funktion" /> : null}
            {rolle && bisher ? (
              <button type="button" className="btn btn-danger" onClick={() => freigeben()}>
                Besetzung aufheben
              </button>
            ) : null}
            {/* Eine Person scheidet aus: alle ihre Funktionen auf einmal an jemand anderen */}
            {rolle && bisher && !bisher.eigen ? (
              <button type="button" className="btn" onClick={() => setErsetzen(true)}>
                <Icon name="ersetzen" size={14} /> Person ersetzen
              </button>
            ) : null}
            {!rolle && bisher && !bisher.eigen ? (
              <button type="button" className="btn btn-danger" onClick={() => setLoeschen(true)}>
                <Icon name="loeschen" size={14} /> Person löschen
              </button>
            ) : null}
            <span className="spacer" />
            <button type="button" className="btn" onClick={verwerfen.schliessen}>
              Abbrechen
            </button>
            {!rolle && !kontakt ? (
              <button type="button" className="btn" onClick={() => speichern({ weitere: true })}>
                Speichern und weitere Person
              </button>
            ) : null}
            <button type="button" className="btn btn-primary" onClick={() => speichern()} disabled={geloescht}>
              Speichern
            </button>
          </>
        }
      >
        <div className="form-grid">
          {rolle ? null : (
            <Field
              label="Funktion"
              full
              hint={
                gewaehlteRolle && vorherigerInhaber
                  ? `Bisher besetzt durch ${vorherigerInhaber.vorname} ${vorherigerInhaber.nachname} – die Besetzung wechselt.`
                  : 'Zum Suchen tippen – nach Bezeichnung, Gewerk, Kürzel oder Person. „in Workflows genannt“: Ein Workflow oder Planlauf des Projekts nennt diese Bezeichnung. Kann auch offen bleiben.'
              }
            >
              {/* Feld mit Suche statt einer Auswahlliste – ein Projekt führt weit über hundert Funktionen */}
              <FunktionsAuswahl
                aria-label="Funktion"
                eintraege={funktionsWahl}
                wert={rolleId}
                onWahl={setRolleId}
                ohne="– ohne Funktion –"
                neu={{ text: '+ Neue Funktion anlegen …', onWahl: () => setNeueFunktion(true) }}
                onEnter={() => speichern()}
                eingabeRef={funktionsFeld}
              />
            </Field>
          )}
          {/* Von der Funktion aus und bei „Person hinzufügen“: eine Person des Projekts übernehmen oder neu erfassen */}
          {kontakt ? null : (
            <Field
              label="Person"
              full
              hint={
                personId
                  ? 'Geänderte Angaben gelten für diese Person überall, wo sie geführt wird. Übernimmt jemand anderes, hier die Person wählen oder „– neue Person erfassen –“.'
                  : 'Eine Person aus dem Projekt wählen – oder unten eine neue erfassen.'
              }
            >
              <Select
                value={personId}
                onChange={personWechseln}
                placeholder="– neue Person erfassen –"
                options={kontakte.map((c) => ({
                  value: c.id,
                  label: `${c.vorname} ${c.nachname}${c.firma ? ` (${c.firma})` : ''}`,
                }))}
              />
            </Field>
          )}
          <Field label="Anrede">
            <Select
              value={form.anrede}
              onChange={(v) => set('anrede', v)}
              options={[
                { value: '', label: 'ohne Anrede' },
                { value: 'Frau', label: 'Frau' },
                { value: 'Herr', label: 'Herr' },
              ]}
            />
          </Field>
          <Field label="Vorname">
            <TextInput value={form.vorname} onChange={(v) => set('vorname', v)} onKeyDown={enter} />
          </Field>
          <Field label="Nachname">
            <TextInput value={form.nachname} onChange={(v) => set('nachname', v)} onKeyDown={enter} />
          </Field>
          <Field label="Firma / Büro">
            <TextInput value={form.firma} onChange={(v) => set('firma', v)} onKeyDown={enter} />
          </Field>
          <Field label="Organisationseinheit (OE)">
            <TextInput value={form.oe} onChange={(v) => set('oe', v)} placeholder="z. B. V.IOF 21" onKeyDown={enter} />
          </Field>
          <Field label="E-Mail">
            <TextInput value={form.email} onChange={(v) => set('email', v)} type="email" onKeyDown={enter} />
          </Field>
          <Field label="Telefon">
            <TextInput value={form.telefon} onChange={(v) => set('telefon', v)} type="tel" onKeyDown={enter} />
          </Field>
          <Field label="Mobil">
            <TextInput value={form.mobil} onChange={(v) => set('mobil', v)} type="tel" onKeyDown={enter} />
          </Field>
          <Field label="Anschrift" full hint="Straße, PLZ und Ort">
            <TextArea value={form.anschrift} onChange={(v) => set('anschrift', v)} rows={2} />
          </Field>
          <Field label="SharePoint-Link Eingang" full hint="Ordner, in dem die Unterlagen für die Person bereitliegen – für die Versandmail">
            <TextInput
              value={form.sharepointEingang}
              onChange={(v) => set('sharepointEingang', v)}
              type="url"
              inputMode="url"
              placeholder="https://…sharepoint.com/sites/…"
              onKeyDown={enter}
            />
          </Field>
          <Field label="SharePoint-Link Ausgang" full hint="Ordner, in den die Person ihre Unterlagen hochlädt">
            <TextInput
              value={form.sharepointAusgang}
              onChange={(v) => set('sharepointAusgang', v)}
              type="url"
              inputMode="url"
              placeholder="https://…sharepoint.com/sites/…"
              onKeyDown={enter}
            />
          </Field>
          <Field label="Notiz" full>
            <TextArea value={form.notiz} onChange={(v) => set('notiz', v)} rows={2} />
          </Field>
        </div>
      </Modal>

      {frage?.art === 'angaben' ? (
        <AngabenFrage
          key="angaben"
          kontakt={frage.kontakt}
          angaben={form}
          nichtUebernommen={angabenFuerNeuePerson(frage.kontakt, form).nichtUebernommen}
          rolle={zielRolle}
          funktionen={frage.kontakt.zuordnungen.length}
          onBerichtigen={() => {
            setFrage(null);
            speichern({ ...frage.ent, angaben: 'berichtigen' });
          }}
          onNeu={() => {
            setFrage(null);
            speichern({ ...frage.ent, angaben: 'neu' });
          }}
          onClose={() => setFrage(null)}
        />
      ) : null}

      {frage?.art === 'doppelt' ? (
        <PersonSchonImProjekt
          key="doppelt"
          kontakt={frage.kontakt}
          grund={frage.grund}
          frage={
            zielRolle && !frage.kontakt.zuordnungen.some((z) => z.roleId === zielRolle.id)
              ? `Funktion „${funktionsName(zielRolle)}“ dieser Person zusätzlich zuweisen?`
              : zielRolle
                ? `sie füllt „${funktionsName(zielRolle)}“ schon aus. Die vorhandene Person verwenden?`
                : 'die vorhandene Person verwenden?'
          }
          verwenden={
            zielRolle && !frage.kontakt.zuordnungen.some((z) => z.roleId === zielRolle.id)
              ? 'Funktion zuweisen'
              : 'Vorhandene Person verwenden'
          }
          onVerwenden={() => {
            setFrage(null);
            speichern({ ...frage.ent, doppelt: 'vorhanden' });
          }}
          onNeu={() => {
            setFrage(null);
            speichern({ ...frage.ent, doppelt: 'neu' });
          }}
          onClose={() => setFrage(null)}
        />
      ) : null}

      {frage?.art === 'wechsel' ? (
        <WechselFrage
          key="wechsel"
          wechsel={frage.wechsel}
          nachher={frage.nachher}
          vorher={data}
          titel={zielRolle ? funktionsName(zielRolle) : undefined}
          bestaetigen="Besetzung wechseln"
          onBestaetigen={(behalten) => {
            setFrage(null);
            speichern({ ...frage.ent, behalten });
          }}
          onClose={() => setFrage(null)}
        />
      ) : null}

      {frage?.art === 'aufheben' ? (
        <WechselFrage
          key="aufheben"
          wechsel={frage.wechsel}
          nachher={frage.nachher}
          vorher={data}
          titel={zielRolle ? funktionsName(zielRolle) : undefined}
          bestaetigen="Besetzung aufheben"
          rot
          onBestaetigen={(behalten) => {
            setFrage(null);
            freigeben(behalten);
          }}
          onClose={() => setFrage(null)}
        />
      ) : null}

      {ersetzen && bisher ? (
        <PersonErsetzenDialog
          project={project}
          alt={bisher}
          kontakte={kontakte}
          onClose={() => setErsetzen(false)}
          onErsetzt={onClose}
        />
      ) : null}

      {neueFunktion ? (
        <FunktionsDialog
          project={project}
          gewerke={[...gewerke]}
          vorgabe={{ gewerk: null }}
          onClose={() => setNeueFunktion(false)}
          onGespeichert={() => undefined}
          onAngelegt={setRolleId}
        />
      ) : null}

      {loeschen && bisher ? (
        <PersonLoeschenFrage project={project} kontakt={bisher} onGeloescht={onClose} onClose={() => setLoeschen(false)} />
      ) : null}

      {/* Zuletzt – die Rückfrage liegt auch über den Dialogen, die dieser geöffnet hat */}
      {verwerfen.frage}
    </>
  );
}

/** Namen der Angaben einer Person, wie die Rückfrage sie aufzählt. */
const ANGABEN_NAMEN: Record<keyof KontaktAngaben, string> = {
  anrede: 'Anrede',
  vorname: 'Vorname',
  nachname: 'Nachname',
  firma: 'Firma',
  email: 'E-Mail',
  telefon: 'Telefon',
  mobil: 'Mobil',
  oe: 'OE',
  anschrift: 'Anschrift',
  sharepointEingang: 'SharePoint-Link Eingang',
  sharepointAusgang: 'SharePoint-Link Ausgang',
  notiz: 'Notiz',
};

/** „Anrede“, „Anrede und Telefon“, „Anrede, Telefon und Notiz“. */
const aufzaehlung = (teile: readonly string[]) =>
  teile.length > 1 ? `${teile.slice(0, -1).join(', ')} und ${teile[teile.length - 1]}` : (teile[0] ?? '');

/**
 * Rückfrage: Name oder E-Mail einer gewählten Person wurden überschrieben.
 * Ihre Angaben gelten überall, wo sie geführt wird – in allen ihren
 * Funktionen und über das Projektregister in den anderen Bereichen. Ein
 * Prüferwechsel ist deshalb eine neue Person, kein Umbenennen. Was die neue
 * Person von der bisherigen nicht übernimmt (`angabenFuerNeuePerson`: alles,
 * was nicht geändert wurde, außer dem Namen und der E-Mail), steht unter
 * „Neue Person anlegen“ – und ob beide dieselbe E-Mail-Adresse hätten
 * (anlegen bleibt möglich, etwa für ein gemeinsames Postfach).
 */
function AngabenFrage({
  kontakt,
  angaben,
  nichtUebernommen,
  rolle,
  funktionen,
  onBerichtigen,
  onNeu,
  onClose,
}: {
  kontakt: Contact;
  angaben: KontaktAngaben;
  /** Gefüllte Angaben der bisherigen Person, die eine neue Person nicht übernimmt. */
  nichtUebernommen: readonly (keyof KontaktAngaben)[];
  rolle: Role | undefined;
  /** Zahl der Funktionen, die die Person ausfüllt. */
  funktionen: number;
  onBerichtigen: () => void;
  onNeu: () => void;
  onClose: () => void;
}) {
  const alt = kontaktName(kontakt);
  const neu = kontaktName(angaben as Contact);
  const mitEmail = (name: string, email: string) => (email.trim() ? `${name} (${email.trim()})` : name);
  const gleicheEmail = Boolean(angaben.email.trim()) && angaben.email.trim().toLowerCase() === kontakt.email.trim().toLowerCase();
  return (
    <Modal
      titel="Name oder E-Mail geändert"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Zurück
          </button>
          <span className="spacer" />
          <button type="button" className="btn" onClick={onBerichtigen}>
            Angaben berichtigen
          </button>
          <button type="button" className="btn btn-primary" onClick={onNeu}>
            Neue Person anlegen
          </button>
        </>
      }
    >
      <div className="stack" style={{ gap: 10 }}>
        <p>
          Statt <strong>{mitEmail(alt, kontakt.email)}</strong> steht jetzt <strong>{mitEmail(neu, angaben.email)}</strong>.
          Ist das dieselbe Person mit berichtigten Angaben – oder {rolle ? `übernimmt eine neue Person „${funktionsName(rolle)}“` : 'eine neue Person'}?
        </p>
        <p className="muted small">
          <strong>Angaben berichtigen:</strong> Die neuen Angaben gelten danach überall, wo die Person geführt wird –{' '}
          {funktionen > 2
            ? `in allen ${funktionen} Funktionen`
            : funktionen === 2
              ? 'in beiden Funktionen'
              : funktionen === 1
                ? 'in ihrer Funktion'
                : 'im Projekt'}{' '}
          und über das Projektregister auch in den anderen Bereichen von KaPlan.
        </p>
        <p className="muted small">
          <strong>Neue Person anlegen:</strong> Eine neue Person mit diesen Angaben{' '}
          {rolle ? `übernimmt „${funktionsName(rolle)}“` : 'kommt ins Projekt'}; {alt} bleibt mit den bisherigen Angaben im
          Projekt. Die neue Person bekommt nur Name, E-Mail und was Sie im Formular geändert haben
          {nichtUebernommen.length > 0
            ? ` – nicht übernommen ${nichtUebernommen.length === 1 ? 'wird' : 'werden'} ${aufzaehlung(nichtUebernommen.map((f) => ANGABEN_NAMEN[f]))} von ${alt}.`
            : '.'}
        </p>
        {gleicheEmail ? (
          <Callout ton="warn" icon="!">
            Beide Personen hätten dieselbe E-Mail-Adresse ({angaben.email.trim()}). Anlegen geht trotzdem – etwa für ein
            gemeinsames Postfach.
          </Callout>
        ) : null}
      </div>
    </Modal>
  );
}

/** Rückfrage: Die neu erfasste Person führt das Projekt schon (gleiche E-Mail, ohne E-Mail gleicher Name). */
function PersonSchonImProjekt({
  kontakt,
  grund,
  frage,
  verwenden,
  onVerwenden,
  onNeu,
  onClose,
}: {
  kontakt: Contact;
  grund: 'email' | 'name';
  /** Frage nach dem ersten Satz, etwa „Funktion … dieser Person zusätzlich zuweisen?“. */
  frage: string;
  /** Beschriftung des Hauptknopfs. */
  verwenden: string;
  onVerwenden: () => void;
  onNeu: () => void;
  onClose: () => void;
}) {
  return (
    <Modal
      titel="Person schon im Projekt"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Zurück
          </button>
          <span className="spacer" />
          <button type="button" className="btn" onClick={onNeu}>
            Trotzdem neu anlegen
          </button>
          <button type="button" className="btn btn-primary" onClick={onVerwenden}>
            {verwenden}
          </button>
        </>
      }
    >
      <div className="stack" style={{ gap: 10 }}>
        <p>
          <strong>{kontaktName(kontakt)}</strong> ist schon im Projekt (
          {grund === 'email' ? `gleiche E-Mail ${kontakt.email.trim()}` : 'gleicher Name'}) – {frage}
        </p>
        <p className="muted small">Was bei der Person schon steht, bleibt; leere Felder werden aus Ihren Angaben ergänzt.</p>
      </div>
    </Modal>
  );
}

/** Höchstens so viele Schritte nennt „Zuständigkeit wechselt“ beim Namen. */
const WECHSEL_GENANNT = 8;

/**
 * Rückfrage: Die Änderung gibt offene Schritte laufender Planläufe an eine
 * andere Person (oder an niemanden – „Besetzung aufheben“). Sagt, wie viele
 * (und wie viele davon gerade anstehen), nennt sie mit Planlauf und Schritt
 * und bietet an, die anstehenden bei der bisherigen Person zu lassen.
 */
function WechselFrage({
  wechsel,
  vorher,
  nachher,
  titel,
  bestaetigen,
  rot,
  onBestaetigen,
  onClose,
}: {
  wechsel: Wechsel[];
  vorher: AppData;
  nachher: AppData;
  titel?: string;
  bestaetigen: string;
  /** Bestätigung rot gefüllt – die Aktion hebt etwas auf (Besetzung aufheben). */
  rot?: boolean;
  onBestaetigen: (behalten: boolean) => void;
  onClose: () => void;
}) {
  const [behalten, setBehalten] = useState(false);
  const zahlen = wechselZahlen(wechsel);
  const von = zahlen.von.map((id) => kontaktName(vorher.contacts.find((c) => c.id === id))).join(', ');
  const an = [...new Set(wechsel.map((w) => w.an))]
    .map((id) => (id ? kontaktName(nachher.contacts.find((c) => c.id === id)) : 'niemanden'))
    .join(', ');
  return (
    <Modal
      titel="Zuständigkeit wechselt"
      sub={titel}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Zurück
          </button>
          <span className="spacer" />
          <button
            type="button"
            className={rot ? 'btn btn-primary btn-rot' : 'btn btn-primary'}
            onClick={() => onBestaetigen(behalten && zahlen.anstehend > 0)}
          >
            {bestaetigen}
          </button>
        </>
      }
    >
      <div className="stack" style={{ gap: 12 }}>
        <p>
          Damit {zahlen.offen === 1 ? 'geht' : 'gehen'} <strong>{schritte(zahlen.offen)}</strong> in{' '}
          {zahlen.laeufe === 1 ? '1 laufenden Planlauf' : `${zahlen.laeufe} laufenden Planläufen`} von {von} an {an}
          {zahlen.anstehend > 0
            ? ` – ${zahlen.anstehend === 1 ? '1 davon steht' : `${zahlen.anstehend} davon stehen`} gerade an`
            : ''}
          .
        </p>
        <ul className="list-disc pl-5 small text-zweitrangig flex flex-col gap-0.5">
          {wechsel.slice(0, WECHSEL_GENANNT).map((w) => {
            const run = vorher.runs.find((r) => r.id === w.runId);
            const schritt = run?.steps.find((x) => x.id === w.stepId);
            return (
              <li key={`${w.runId}|${w.stepId}`}>
                {run?.name ?? 'Planlauf'}: {schritt?.name ?? 'Schritt'}
                {w.anstehend ? ' (steht an)' : ''}
              </li>
            );
          })}
          {wechsel.length > WECHSEL_GENANNT ? <li>und {wechsel.length - WECHSEL_GENANNT} weitere</li> : null}
        </ul>
        {zahlen.anstehend > 0 ? (
          <label className="checkbox">
            <input type="checkbox" checked={behalten} onChange={(e) => setBehalten(e.target.checked)} />
            {zahlen.anstehend === 1 ? 'Anstehenden Schritt' : 'Anstehende Schritte'} bei {von} lassen
          </label>
        ) : null}
        {zahlen.anstehend > 0 ? (
          <p className="muted small">
            {behalten
              ? `${von} bleibt an ${zahlen.anstehend === 1 ? 'ihm' : 'ihnen'} von Hand eingetragen; die übrigen offenen Schritte gehen an ${an}.`
              : `Ohne Haken gehen auch die anstehenden Schritte an ${an}.`}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}

/**
 * „Person ersetzen“: Eine Person scheidet aus (Prüferwechsel, neue
 * Bauleitung), eine andere – vorhanden oder neu – übernimmt alle ihre
 * Funktionen auf einmal. Die ausscheidende bleibt ohne Funktion im Projekt
 * („Personen ohne Funktion“); erledigte Schritte nennen sie weiter. Offene
 * Schritte laufender Planläufe gehen an die übernehmende – die anstehenden auf
 * Wunsch nicht.
 */
function PersonErsetzenDialog({
  project,
  alt,
  kontakte,
  onClose,
  onErsetzt,
}: {
  project: Project;
  alt: Contact;
  kontakte: Contact[];
  onClose: () => void;
  /** Nach dem Übergeben – schließt auch den Besetzungsdialog. */
  onErsetzt: () => void;
}) {
  const { data, personErsetzen } = useStore();
  const toast = useToast();
  const [personId, setPersonId] = useState<ID | ''>('');
  const [form, setForm] = useState<KontaktAngaben>(KEINE_ANGABEN);
  const [behalten, setBehalten] = useState(false);
  const [doppelt, setDoppelt] = useState<{ kontakt: Contact; grund: 'email' | 'name' } | null>(null);
  const set = <K extends keyof KontaktAngaben>(k: K, v: string) => setForm((f) => ({ ...f, [k]: v }));

  const altName = kontaktName(alt);
  const funktionen = alt.zuordnungen
    .map((z) => data.roles.find((r) => r.id === z.roleId))
    .filter((r): r is Role => Boolean(r))
    .sort(funktionenVergleich());
  const andere = kontakte.filter((c) => c.id !== alt.id);
  const gewaehlt = andere.find((c) => c.id === personId);

  // Welche offenen Schritte laufender Planläufe dadurch an die übernehmende Person gehen
  const nachher = zustaendigkeitenNachziehen(
    ersetzungRechnen(data, {
      projectId: project.id,
      altId: alt.id,
      kontaktId: personId || null,
      neueId: NEUE_PERSON,
      angaben: personId ? {} : form,
      anstehendeBehalten: false,
    }),
  );
  const zahlen = wechselZahlen(besetzungsWechsel(data, nachher, project.id));
  const anName = gewaehlt ? kontaktName(gewaehlt) : kontaktName(form as Contact) || 'die neue Person';

  const uebergeben = (ent: { doppelt?: 'vorhanden' | 'neu' } = {}) => {
    if (!personId && !form.nachname.trim()) {
      toast('Bitte einen Nachnamen angeben – oder eine Person aus dem Projekt wählen.');
      return;
    }
    let kontaktId: ID | null = personId || null;
    let angaben: Partial<KontaktAngaben> = personId ? {} : form;
    let name = anName;
    if (!personId) {
      const vorhanden = vorhandenePerson(kontakte, form, alt.id);
      if (vorhanden && !ent.doppelt) {
        setDoppelt(vorhanden);
        return;
      }
      if (vorhanden && ent.doppelt === 'vorhanden') {
        kontaktId = vorhanden.kontakt.id;
        angaben = leereErgaenzen(vorhanden.kontakt, form);
        name = kontaktName(vorhanden.kontakt);
      }
    }
    const bleiben = behalten ? zahlen.anstehend : 0;
    personErsetzen({ projectId: project.id, altId: alt.id, kontaktId, angaben, anstehendeBehalten: bleiben > 0 });
    const n = funktionen.length;
    const mit = zahlen.offen - bleiben;
    const schritteText =
      zahlen.offen > 0
        ? ` (${mit > 0 ? `${schritte(mit)} ${mit === 1 ? 'geht' : 'gehen'} mit` : 'ohne offene Schritte'}${
            bleiben > 0 ? `, ${schritte(bleiben, 'anstehend')} ${bleiben === 1 ? 'bleibt' : 'bleiben'} bei ${altName}` : ''
          })`
        : '';
    toast(
      `${n === 1 ? '1 Funktion' : `${n} Funktionen`} von ${altName} an ${name} übergeben${schritteText}. ${altName} steht jetzt unter „Personen ohne Funktion“.`,
    );
    onClose();
    onErsetzt();
  };

  return (
    <>
      <Modal
        titel="Person ersetzen"
        sub={`${altName} scheidet aus – eine andere Person übernimmt alle Funktionen`}
        onClose={onClose}
        // Wie der Besetzungsdialog: Ein Klick daneben verwirft die Eingaben nicht
        klickDanebenSchliesst={false}
        footer={
          <>
            <button type="button" className="btn" onClick={onClose}>
              Abbrechen
            </button>
            <span className="spacer" />
            <button type="button" className="btn btn-primary" onClick={() => uebergeben()}>
              Funktionen übergeben
            </button>
          </>
        }
      >
        <div className="stack" style={{ gap: 14 }}>
          <p className="muted">
            {altName} füllt in diesem Projekt{' '}
            {funktionen.length === 1 ? 'eine Funktion aus. Sie geht' : `${funktionen.length} Funktionen aus. Alle gehen`} an
            die Person, die Sie hier wählen; {altName} bleibt danach ohne Funktion im Projekt.
          </p>
          <div className="pl-ersetzen-funktionen">
            {funktionen.map((r) => (
              <span key={r.id} className="pl-funktion-text">
                <strong>{r.name}</strong>
                <GewerkAbzeichen gewerk={r.gewerk} />
              </span>
            ))}
          </div>
          <div className="form-grid">
            <Field
              label="Übernimmt"
              full
              hint={personId ? 'Die Person behält ihre Funktionen und bekommt diese dazu.' : 'Eine Person aus dem Projekt wählen – oder unten eine neue erfassen.'}
            >
              <Select
                value={personId}
                onChange={setPersonId}
                placeholder="– neue Person erfassen –"
                options={andere.map((c) => ({ value: c.id, label: `${c.vorname} ${c.nachname}${c.firma ? ` (${c.firma})` : ''}` }))}
              />
            </Field>
            {personId ? null : (
              <>
                <Field label="Anrede">
                  <Select
                    value={form.anrede}
                    onChange={(v) => set('anrede', v)}
                    options={[
                      { value: '', label: 'ohne Anrede' },
                      { value: 'Frau', label: 'Frau' },
                      { value: 'Herr', label: 'Herr' },
                    ]}
                  />
                </Field>
                <Field label="Vorname">
                  <TextInput value={form.vorname} onChange={(v) => set('vorname', v)} />
                </Field>
                <Field label="Nachname">
                  <TextInput value={form.nachname} onChange={(v) => set('nachname', v)} />
                </Field>
                <Field label="Firma / Büro">
                  <TextInput value={form.firma} onChange={(v) => set('firma', v)} />
                </Field>
                <Field label="E-Mail">
                  <TextInput value={form.email} onChange={(v) => set('email', v)} type="email" />
                </Field>
                <Field label="Telefon">
                  <TextInput value={form.telefon} onChange={(v) => set('telefon', v)} type="tel" />
                </Field>
              </>
            )}
          </div>
          {zahlen.offen > 0 ? (
            <Callout icon="i">
              Damit {zahlen.offen === 1 ? 'geht' : 'gehen'} <strong>{schritte(zahlen.offen)}</strong> in{' '}
              {zahlen.laeufe === 1 ? '1 laufenden Planlauf' : `${zahlen.laeufe} laufenden Planläufen`} an {anName}
              {zahlen.anstehend > 0
                ? ` – ${zahlen.anstehend === 1 ? '1 davon steht' : `${zahlen.anstehend} davon stehen`} gerade an`
                : ''}
              .
              {zahlen.anstehend > 0 ? (
                <div style={{ marginTop: 8 }}>
                  <label className="checkbox">
                    <input type="checkbox" checked={behalten} onChange={(e) => setBehalten(e.target.checked)} />
                    {zahlen.anstehend === 1 ? 'Anstehenden Schritt' : 'Anstehende Schritte'} bei {altName} lassen
                  </label>
                </div>
              ) : null}
            </Callout>
          ) : (
            <Callout icon="i">Kein offener Schritt eines laufenden Planlaufs wechselt dadurch die Person.</Callout>
          )}
        </div>
      </Modal>

      {doppelt ? (
        <PersonSchonImProjekt
          kontakt={doppelt.kontakt}
          grund={doppelt.grund}
          frage="dieser Person die Funktionen übergeben?"
          verwenden="Vorhandene Person übernimmt"
          onVerwenden={() => {
            setDoppelt(null);
            uebergeben({ doppelt: 'vorhanden' });
          }}
          onNeu={() => {
            setDoppelt(null);
            uebergeben({ doppelt: 'neu' });
          }}
          onClose={() => setDoppelt(null)}
        />
      ) : null}
    </>
  );
}

/* ------------------------------------------------------------------ */

/** Anlage und Pflege einer Funktion dieses Projekts. */
function FunktionsDialog({
  project,
  rolle,
  gewerke,
  vorgabe,
  onClose,
  onGespeichert,
  onAngelegt,
  onLoeschen,
}: {
  project: Project;
  rolle?: Role;
  gewerke: string[];
  /** Für eine neue Funktion: Art, Gewerk und ggf. Bezeichnung, mit denen die Maske vorbelegt ist. */
  vorgabe: { art?: string; gewerk: string | null; name?: string };
  onClose: () => void;
  /** Nach dem Speichern – die Liste folgt der Funktion in ihre Art und ihr Gewerk. */
  onGespeichert: (funktion: Pick<Role, 'art' | 'gewerk'>, neu: boolean) => void;
  /** Kennung einer neu angelegten Funktion – die Funktionsauswahl im Besetzungsdialog wählt sie gleich. */
  onAngelegt?: (id: ID) => void;
  /** „Funktion löschen“ im Dialog einer vorhandenen Funktion – die Rückfrage stellt die Liste. */
  onLoeschen?: () => void;
}) {
  const { data, addRole, updateRole } = useStore();
  const toast = useToast();
  const formular = useFunktionsFormular(rolle, vorgabe);

  const speichern = () => {
    const { form } = formular;
    const name = form.name.trim();
    if (!name) {
      toast('Bitte eine Bezeichnung angeben.');
      return;
    }
    if (istEigeneFunktion({ name, gewerk: form.gewerk })) {
      toast(`${EIGENE_ROLLE} übernimmt stets die angemeldete Person.`);
      return;
    }
    // Je Gewerk gibt es eine Bezeichnung im Projekt nur einmal – auch über die Arten hinweg: Die
    // Besetzung der Schritte nimmt die erste Funktion dieses Namens – die Person an einer zweiten
    // fände ihre Schritte nicht. Geprüft wird nur, wenn sich Bezeichnung oder Gewerk ändern – eine
    // schon doppelt geführte Funktion bleibt bearbeitbar.
    const schluessel = funktionsSchluessel({ name, gewerk: form.gewerk });
    const doppelt =
      rolle && funktionsSchluessel(rolle) === schluessel
        ? undefined
        : data.roles.find(
            (r) => r.projectId === project.id && r.id !== rolle?.id && funktionsSchluessel(r) === schluessel,
          );
    if (doppelt) {
      toast(`Die Funktion „${funktionsName(doppelt)}“ gibt es bereits.`);
      return;
    }
    const werte = {
      ...form,
      name,
      kuerzel: form.kuerzel.trim() || kuerzelAus(name),
    };
    if (rolle) {
      // Übergreifende Workflows ziehen bei einer Umbenennung nicht mit (sie gelten für alle Projekte):
      // Nennen sie die alte Bezeichnung weiter, fände der nächste Planlauf daraus für diese Schritte
      // keine zuständige Person – das sagt die Kurzmeldung, statt es stillschweigend geschehen zu lassen
      const { workflowsMitAlterBezeichnung: workflows } = updateRole(rolle.id, werte);
      toast(
        workflows > 0
          ? `Funktion gespeichert – ${workflows === 1 ? '1 Workflow nennt' : `${workflows} Workflows nennen`} weiter „${rolle.name}“; neue Planläufe daraus haben für diese Schritte keine zuständige Person.`
          : 'Funktion gespeichert.',
      );
    } else {
      onAngelegt?.(addRole({ ...werte, projectId: project.id }));
      toast('Funktion angelegt.');
    }
    onGespeichert(werte, !rolle);
    onClose();
  };

  return (
    <FunktionsMaske
      neu={!rolle}
      geloescht={rolle !== undefined && !data.roles.some((r) => r.id === rolle.id)}
      sub="Gilt in diesem Projekt"
      formular={formular}
      gewerke={gewerke}
      onClose={onClose}
      onSpeichern={speichern}
      onLoeschen={rolle ? onLoeschen : undefined}
    />
  );
}

/** Kleine Links zu den SharePoint-Ordnern einer Person (nur, wenn hinterlegt). */
function SharePointLinks({ kontakt }: { kontakt: Contact }) {
  const links = [
    { text: 'SharePoint Eingang', url: kontakt.sharepointEingang },
    { text: 'SharePoint Ausgang', url: kontakt.sharepointAusgang },
  ].filter((l) => l.url?.trim());
  if (links.length === 0) return null;
  return (
    <div className="small pl-sharepoint">
      {links.map((l) => (
        <a key={l.text} href={l.url.trim()} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}>
          {l.text}
        </a>
      ))}
    </div>
  );
}
