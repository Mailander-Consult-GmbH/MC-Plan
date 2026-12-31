/**
 * Freie Tage eines Projekts in der Oberfläche: die Liste in den
 * Projekteinstellungen (Feiertage mit Namen, Zeiträume zusammengefasst), die
 * Dialoge „Feiertage übernehmen“ (gesetzliche Feiertage Baden-Württembergs
 * je Jahr) und „Zeitraum hinzufügen“ (etwa eine Sperrpause, mit freiwilliger
 * Bezeichnung und einer Rückfrage ab mehr als 30 Arbeitstagen) und der
 * Hinweis, wenn ein Projekt für das laufende oder nächste Jahr keinen
 * Feiertag kennt. Beide Dialoge zeigen vor dem
 * Speichern, welche offenen Schritte laufender Planläufe sich verschieben,
 * ebenso die Rückfrage beim Entfernen eines Eintrags (`EntfernenDialog` – nur,
 * wenn sich etwas verschiebt); alle speichern mit einem einzigen
 * `updateProject` (ein `mutate`, eine Zeile im Änderungsprotokoll je Lauf).
 * Die Regeln stehen in domain/feiertage.ts.
 */
import { Fragment, useEffect, useRef, useState } from 'react';
import { formatDate, istWochenende, today, wochentag } from '../../../shared/dates';
import { fokusInListeHalten } from '../../../shared/fokus';
import { Icon } from '../../../shared/icons';
import { useToast } from '../../../shared/toast';
import { Badge, Callout, ConfirmDialog, Field, Modal, TextInput } from '../../../shared/ui';
import {
  eintragBeginn,
  fehlendeFeiertagsjahre,
  feiertageDerJahre,
  freieTageGliedern,
  jahrVon,
  namenBereinigen,
  verschiebungenDurchFreieTage,
  zeitraumTage,
  type FreierEintrag,
} from '../domain/feiertage';
import type { ISODate, Project } from '../domain/types';
import { useStore } from '../store/store';

/** „06.01.“ – das Jahr steht in der Anzeige als Überschrift davor. */
const tagMonat = (iso: ISODate) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.`;

/** „1 Tag“, „3 Tage“. */
const tageZahl = (n: number) => (n === 1 ? '1 Tag' : `${n} Tage`);

/** „1 offener Schritt“, „55 offene Schritte“. */
const schritteZahl = (n: number) => (n === 1 ? '1 offener Schritt' : `${n} offene Schritte`);

/** Die freien Tage des Projekts ohne die eines Eintrags – bei einem Zeitraum bleiben die Feiertage darin. */
function ohneEintrag(project: Project, e: FreierEintrag): ISODate[] {
  const weg = new Set(e.tage);
  return project.settings.feiertage.filter((d) => !weg.has(d));
}

/**
 * Speichert die neue Liste der freien Tage – ein `mutate`. `namen`: die
 * Bezeichnungen der Zeiträume (ohne Angabe die bisherigen); die zu Tagen,
 * die nicht mehr eingetragen sind, entfallen.
 */
function useFreieTageSpeichern(project: Project) {
  const { updateProject } = useStore();
  return (feiertage: ISODate[], namen: Record<ISODate, string> | undefined = project.settings.freieTageNamen) => {
    const liste = [...new Set(feiertage)].sort();
    const { freieTageNamen: _bisher, ...rest } = project.settings;
    const bleibt = namenBereinigen(namen, liste);
    updateProject(project.id, { settings: { ...rest, feiertage: liste, ...(bleibt ? { freieTageNamen: bleibt } : {}) } });
  };
}

/* ------------------------------------------------------------------ */
/* Liste in den Projekteinstellungen                                    */
/* ------------------------------------------------------------------ */

/** Inhalt des Felds „Feiertage und freie Tage“ in den Projekteinstellungen. */
export function FreieTageFeld({ project }: { project: Project }) {
  const { data } = useStore();
  const speichern = useFreieTageSpeichern(project);
  const toast = useToast();
  const [dialog, setDialog] = useState<'feiertage' | 'zeitraum' | null>(null);
  /** Eintrag, dessen Entfernen offene Schritte verschiebt – die Rückfrage dazu ist offen. */
  const [rueckfrage, setRueckfrage] = useState<{ eintrag: FreierEintrag; ausloeser: HTMLElement } | null>(null);
  const eintraege = freieTageGliedern(project.settings.feiertage, project.settings.freieTageNamen);
  const jahre = [...new Set(eintraege.map((e) => jahrVon(eintragBeginn(e))))];

  /** Verschiebt das Entfernen einen offenen Schritt, fragt vorher `EntfernenDialog`; sonst wird sofort entfernt. */
  const entfernenOderFragen = (e: FreierEintrag, ausloeser: HTMLElement) => {
    const { offen } = verschiebungenDurchFreieTage(data, project.id, ohneEintrag(project, e), today());
    if (offen.length === 0) entfernen(e, ausloeser, 0);
    else setRueckfrage({ eintrag: e, ausloeser });
  };

  const entfernen = (e: FreierEintrag, ausloeser: HTMLElement, verschoben: number) => {
    // Das Kennzeichen verschwindet samt Kreuz – der Tastaturfokus geht an das nächste Kreuz bzw. an
    // „Feiertage übernehmen …“, nicht verloren (`data-fokus-liste`, src/shared/fokus.ts)
    fokusInListeHalten(ausloeser, '[data-freie-tage-fokus]');
    speichern(ohneEintrag(project, e));
    const was = e.art === 'zeitraum' ? 'Zeitraum entfernt' : e.art === 'feiertag' ? 'Feiertag entfernt' : 'Freier Tag entfernt';
    toast(verschoben === 0 ? `${was}.` : `${was} – ${schritteZahl(verschoben)} ${verschoben === 1 ? 'hat' : 'haben'} ein neues Soll.`);
  };

  return (
    <div className="stack" style={{ gap: 10 }} data-fokus-liste>
      <FeiertageHinweis project={project} ohneKnopf />
      {eintraege.length === 0 ? <span className="tertiary small">keine hinterlegt</span> : null}
      {jahre.map((jahr) => (
        <div key={jahr} className="flex flex-wrap items-baseline gap-x-1.5 gap-y-1.5">
          <span className="small tertiary w-10 shrink-0 tabular-nums">{jahr}</span>
          {eintraege
            .filter((e) => jahrVon(eintragBeginn(e)) === jahr)
            .map((e) => (
              // Eine lange Bezeichnung bricht um – sonst läge das Kreuz bei 400 px außerhalb der Karte
              <span
                key={eintragBeginn(e)}
                className={`badge max-w-full whitespace-normal wrap-anywhere ${e.art === 'feiertag' ? '' : 'blue'}`.trim()}
              >
                <EintragText eintrag={e} />
                <button
                  type="button"
                  className="btn-icon"
                  style={{ padding: 0, marginLeft: 2 }}
                  data-freie-tage-fokus
                  onClick={(ev) => entfernenOderFragen(e, ev.currentTarget)}
                  aria-label={entfernenLabel(e)}
                  title={entfernenLabel(e)}
                >
                  <Icon name="schliessen" size={12} />
                </button>
              </span>
            ))}
        </div>
      ))}
      <div className="row wrap" style={{ gap: 8 }}>
        <button type="button" className="btn btn-outline btn-sm" data-freie-tage-fokus onClick={() => setDialog('feiertage')}>
          <Icon name="kalender" size={13} /> Feiertage übernehmen …
        </button>
        <button type="button" className="btn btn-outline btn-sm" onClick={() => setDialog('zeitraum')}>
          <Icon name="plus" size={13} /> Zeitraum hinzufügen …
        </button>
      </div>
      {dialog === 'feiertage' ? <FeiertageDialog project={project} onClose={() => setDialog(null)} /> : null}
      {dialog === 'zeitraum' ? <ZeitraumDialog project={project} onClose={() => setDialog(null)} /> : null}
      {rueckfrage ? (
        <EntfernenDialog
          project={project}
          eintrag={rueckfrage.eintrag}
          onEntfernen={(verschoben) => entfernen(rueckfrage.eintrag, rueckfrage.ausloeser, verschoben)}
          onClose={() => setRueckfrage(null)}
        />
      ) : null}
    </div>
  );
}

function EintragText({ eintrag: e }: { eintrag: FreierEintrag }) {
  if (e.art === 'feiertag') {
    return (
      <span>
        <span className="tabular-nums">{tagMonat(e.datum)}</span> {e.name}
      </span>
    );
  }
  if (e.art === 'tag') {
    return (
      <span>
        <span className="tabular-nums">{tagMonat(e.datum)}</span> {e.bezeichnung ? `frei: ${e.bezeichnung}` : 'freier Tag'}
      </span>
    );
  }
  return (
    <span>
      <span className="tabular-nums">
        {formatDate(e.von)} – {formatDate(e.bis)}
      </span>{' '}
      {e.bezeichnung ? `frei: ${e.bezeichnung}` : 'frei'} ({tageZahl(e.tage.length)})
    </span>
  );
}

function entfernenLabel(e: FreierEintrag): string {
  if (e.art === 'feiertag') return `${e.name} (${formatDate(e.datum)}) entfernen`;
  const name = e.bezeichnung ? ` „${e.bezeichnung}“` : '';
  if (e.art === 'tag') return `Freien Tag${name} ${formatDate(e.datum)} entfernen`;
  return `Zeitraum${name} ${formatDate(e.von)} – ${formatDate(e.bis)} entfernen`;
}

/* ------------------------------------------------------------------ */
/* Rückfrage beim Entfernen                                             */
/* ------------------------------------------------------------------ */

/**
 * Rückfrage zum Kreuz an einem Eintrag, wenn sein Entfernen offene Schritte
 * verschiebt: nennt den Eintrag und zeigt wie die Dialoge zum Eintragen, was
 * sich verschiebt (`Verschiebungen`). `onEntfernen` erhält die Zahl der
 * Schritte für die Kurzmeldung.
 */
function EntfernenDialog({
  project,
  eintrag: e,
  onEntfernen,
  onClose,
}: {
  project: Project;
  eintrag: FreierEintrag;
  onEntfernen: (verschoben: number) => void;
  onClose: () => void;
}) {
  const { data } = useStore();
  const folgen = verschiebungenDurchFreieTage(data, project.id, ohneEintrag(project, e), today());
  return (
    <Modal
      titel={e.art === 'zeitraum' ? 'Zeitraum entfernen?' : e.art === 'feiertag' ? 'Feiertag entfernen?' : 'Freien Tag entfernen?'}
      onClose={onClose}
      wide
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Abbrechen
          </button>
          <button
            type="button"
            className="btn btn-primary btn-rot"
            onClick={() => {
              onEntfernen(folgen.offen.length);
              onClose();
            }}
          >
            Entfernen
          </button>
        </>
      }
    >
      <div className="stack" style={{ gap: 14 }}>
        {e.art === 'feiertag' ? (
          <p>
            Entfernt wird{' '}
            <strong>
              {e.name} ({formatDate(e.datum)})
            </strong>
            . Der Tag zählt danach als Arbeitstag.
          </p>
        ) : (
          <p className="wrap-anywhere">
            {e.art === 'zeitraum' ? 'Entfernt wird der Zeitraum ' : 'Entfernt wird der freie Tag '}
            <strong>
              {e.bezeichnung ? `„${e.bezeichnung}“ ` : ''}
              {e.art === 'zeitraum' ? `${formatDate(e.von)} – ${formatDate(e.bis)}` : formatDate(e.datum)}
            </strong>
            {e.art === 'zeitraum' ? ` (${tageZahl(e.tage.length)})` : ''}.
          </p>
        )}
        <Verschiebungen folgen={folgen} />
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Hinweis: Feiertage fehlen                                            */
/* ------------------------------------------------------------------ */

/**
 * Hinweis, wenn das Projekt für das laufende oder nächste Jahr keinen
 * Feiertag Baden-Württembergs eingetragen hat – mit dem
 * Weg zu „Feiertage übernehmen …“: in der Projektübersicht ein Knopf, der den
 * Dialog öffnet; in den Projekteinstellungen (`ohneKnopf`) steht der Knopf
 * gleich darunter. Sonst zeigt er nichts.
 */
export function FeiertageHinweis({ project, ohneKnopf = false }: { project: Project; ohneKnopf?: boolean }) {
  const [offen, setOffen] = useState(false);
  const jahre = fehlendeFeiertagsjahre(project, today());
  const anker = useRef<HTMLSpanElement>(null);
  const warOffen = useRef(false);
  // Nach dem Übernehmen verschwindet der Hinweis samt seinem Knopf, und der Dialog fände keinen
  // Öffner mehr – der Tastaturfokus bliebe auf body. Er geht dann an die Stelle des Hinweises.
  // Der Effekt läuft nach dem Aufräumen des Dialogs (`Modal`), das den Fokus sonst zurückgibt.
  useEffect(() => {
    if (offen) {
      warOffen.current = true;
      return;
    }
    if (!warOffen.current) return;
    warOffen.current = false;
    const aktiv = document.activeElement;
    if (!aktiv || aktiv === document.body) anker.current?.focus({ preventScroll: true });
  }, [offen]);
  return (
    <>
      {/* Außerhalb des Flusses (`absolute`, ohne Größe): kein Abstand in `.stack`, wenn der Hinweis fehlt */}
      {ohneKnopf ? null : <span ref={anker} tabIndex={-1} className="absolute outline-none" />}
      {jahre.length === 0 ? null : (
        <Callout ton="warn" icon="!">
          {`Für ${jahre.join(' und ')} sind keine Feiertage eingetragen – `}
          {'sonst zählen sie als Arbeitstage, die Soll-Termine fallen zu früh.'}
          {ohneKnopf ? (
            ' Ergänzen Sie sie mit „Feiertage übernehmen …“.'
          ) : (
            <>
              {' '}
              <button type="button" className="btn btn-sm btn-outline" style={{ marginTop: 6 }} onClick={() => setOffen(true)}>
                <Icon name="kalender" size={13} /> Feiertage übernehmen …
              </button>
            </>
          )}
        </Callout>
      )}
      {offen ? <FeiertageDialog project={project} onClose={() => setOffen(false)} /> : null}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Dialog „Feiertage übernehmen“                                        */
/* ------------------------------------------------------------------ */

/** Übernimmt die gesetzlichen Feiertage Baden-Württembergs gewählter Jahre. */
export function FeiertageDialog({ project, onClose }: { project: Project; onClose: () => void }) {
  const speichern = useFreieTageSpeichern(project);
  const toast = useToast();
  const jahr = jahrVon(today());
  const angeboten = [jahr, jahr + 1, jahr + 2, jahr + 3];
  const [jahre, setJahre] = useState<number[]>([jahr, jahr + 1]);
  const eingetragen = new Set(project.settings.feiertage);
  const tage = jahre.length === 0 ? [] : feiertageDerJahre(Math.min(...jahre), Math.max(...jahre)).filter((f) => jahre.includes(jahrVon(f.datum)));
  const neu = tage.filter((f) => !istWochenende(f.datum) && !eingetragen.has(f.datum)).map((f) => f.datum);
  const folgen = useFolgen(project, neu);
  const umschalten = (j: number) => setJahre((alt) => (alt.includes(j) ? alt.filter((x) => x !== j) : [...alt, j].sort()));

  const uebernehmen = () => {
    speichern([...project.settings.feiertage, ...neu]);
    toast(neu.length === 1 ? '1 Feiertag übernommen.' : `${neu.length} Feiertage übernommen.`);
    onClose();
  };

  return (
    <Modal
      titel="Feiertage übernehmen"
      sub="Gesetzliche Feiertage in Baden-Württemberg"
      onClose={onClose}
      wide
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Abbrechen
          </button>
          <button type="button" className="btn btn-primary" disabled={neu.length === 0} onClick={uebernehmen}>
            {neu.length === 0 ? 'Feiertage übernehmen' : neu.length === 1 ? '1 Feiertag übernehmen' : `${neu.length} Feiertage übernehmen`}
          </button>
        </>
      }
    >
      <div className="stack" style={{ gap: 14 }}>
        <div className="field">
          <label>Jahre</label>
          <div className="row wrap" style={{ gap: 14 }}>
            {angeboten.map((j) => (
              <label key={j} className="checkbox">
                <input type="checkbox" checked={jahre.includes(j)} onChange={() => umschalten(j)} />
                {j}
              </label>
            ))}
          </div>
        </div>
        <FolgenKurz folgen={folgen} anzahl={neu.length} />

        {tage.length === 0 ? (
          <p className="muted small">Bitte mindestens ein Jahr wählen.</p>
        ) : (
          <div className="table-scroll">
            <table className="table min-w-0 [&_td]:py-2 [&_th]:static">
              <thead>
                <tr>
                  <th>Datum</th>
                  <th>Feiertag</th>
                </tr>
              </thead>
              <tbody>
                {tage.map((f) => {
                  const wochenende = istWochenende(f.datum);
                  return (
                    <tr key={f.datum} className={wochenende ? 'tertiary' : undefined}>
                      <td className="num">
                        {wochentag(f.datum)} {formatDate(f.datum)}
                      </td>
                      {/* Stand neben dem Namen – schmal darunter, ohne Querrollen */}
                      <td>
                        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5">
                          <span>{f.name}</span>
                          {wochenende ? (
                            <span className="small">
                              {wochentag(f.datum) === 'Sa' ? 'Samstag – zählt ohnehin nicht' : 'Sonntag – zählt ohnehin nicht'}
                            </span>
                          ) : eingetragen.has(f.datum) ? (
                            <span className="small tertiary">schon eingetragen</span>
                          ) : (
                            <Badge ton="blue">wird ergänzt</Badge>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <Verschiebungen folgen={folgen} />
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Dialog „Zeitraum hinzufügen“                                         */
/* ------------------------------------------------------------------ */

/** Länger als so viele Arbeitstage: „Zeitraum hinzufügen“ fragt vor dem Eintragen nach (Tippfehler im Jahr). */
const LANGER_ZEITRAUM = 30;

/**
 * Trägt die Tage eines Zeitraums (Mo–Fr) als freie Tage ein – etwa eine
 * Sperrpause, mit freiwilliger Bezeichnung (am ersten eingetragenen Tag, der
 * kein Feiertag ist). Umfasst er mehr als 30 Arbeitstage, fragt der Dialog vor
 * dem Eintragen nach.
 */
export function ZeitraumDialog({ project, onClose }: { project: Project; onClose: () => void }) {
  const speichern = useFreieTageSpeichern(project);
  const toast = useToast();
  const [von, setVon] = useState('');
  const [bis, setBis] = useState('');
  const [bezeichnung, setBezeichnung] = useState('');
  const [rueckfrage, setRueckfrage] = useState(false);
  const ende = bis || von;
  const verkehrt = Boolean(von && bis && bis < von);
  const eingetragen = new Set(project.settings.feiertage);
  const tage = von && !verkehrt ? zeitraumTage(von, ende) : [];
  const neu = tage.filter((d) => !eingetragen.has(d));
  // Feiertage im Zeitraum, die noch fehlen – sie kommen mit, stehen in der Liste aber einzeln
  const feiertageDarin = von && !verkehrt ? feiertageImZeitraum(von, ende).filter((f) => neu.includes(f.datum)) : [];
  const folgen = useFolgen(project, neu);

  const hinzufuegen = () => {
    // Die Bezeichnung steht am ersten neuen Tag, der kein Feiertag ist – Feiertage stehen in der Liste einzeln
    const namensTag = neu.find((d) => !feiertageDarin.some((f) => f.datum === d));
    const name = bezeichnung.trim();
    speichern(
      [...project.settings.feiertage, ...neu],
      name && namensTag ? { ...project.settings.freieTageNamen, [namensTag]: name } : project.settings.freieTageNamen,
    );
    toast(neu.length === 1 ? '1 freier Tag eingetragen.' : `${neu.length} freie Tage eingetragen.`);
    onClose();
  };

  return (
    <Modal
      titel="Zeitraum hinzufügen"
      sub="Freie Tage, etwa eine Sperrpause – sie zählen in Arbeitstagen nicht mit"
      onClose={onClose}
      // Ein Klick daneben verwirft die Eingaben nicht
      klickDanebenSchliesst={false}
      wide
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Abbrechen
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={neu.length === 0}
            onClick={() => (neu.length > LANGER_ZEITRAUM ? setRueckfrage(true) : hinzufuegen())}
          >
            Hinzufügen
          </button>
        </>
      }
    >
      <div className="stack" style={{ gap: 14 }}>
        <div className="form-grid">
          <Field label="Von">
            {/* Field verknüpft sein Label nicht – der Name für Bildschirmleser steht am Feld */}
            <TextInput type="date" value={von} onChange={setVon} aria-label="Von" />
          </Field>
          <Field label="Bis" hint="Für einen einzelnen Tag leer lassen.">
            <TextInput type="date" value={bis} onChange={setBis} min={von || undefined} aria-label="Bis" />
          </Field>
          <Field label="Bezeichnung (freiwillig)" full>
            <TextInput
              value={bezeichnung}
              onChange={setBezeichnung}
              placeholder="z. B. Sperrpause"
              aria-label="Bezeichnung (freiwillig)"
              maxLength={80}
            />
          </Field>
        </div>
        {verkehrt ? (
          <Callout ton="warn" icon="!">
            „Bis“ liegt vor „Von“.
          </Callout>
        ) : von ? (
          <p className="small muted">
            {tage.length === 0
              ? 'Im Zeitraum liegt kein Tag von Montag bis Freitag – an Wochenenden zählen Fristen ohnehin nicht.'
              : neu.length === 0
                ? `Alle ${tageZahl(tage.length)} von Montag bis Freitag sind schon eingetragen.`
                : `${tageZahl(neu.length)} von Montag bis Freitag ${neu.length === 1 ? 'wird' : 'werden'} eingetragen${
                    neu.length < tage.length ? ` (${tage.length - neu.length} schon eingetragen)` : ''
                  }${feiertageDarin.length > 0 ? `, darunter ${feiertageDarin.map((f) => f.name).join(', ')}` : ''}.`}
          </p>
        ) : null}
        <Callout icon="i">
          {'Nur eintragen, wenn die Fristen über diesen Zeitraum tatsächlich ruhen – etwa nach Absprache mit dem Auftraggeber.'}{' '}
          {'Wochenenden zählen ohnehin nicht.'}
        </Callout>
        <Verschiebungen folgen={folgen} />
      </div>
      {rueckfrage ? (
        <ConfirmDialog
          titel="Langen Zeitraum eintragen?"
          text={`Vom ${formatDate(von)} bis ${formatDate(ende)} werden ${neu.length} Arbeitstage als frei eingetragen – mehr als ${LANGER_ZEITRAUM}. Stimmen „Von“ und „Bis“, auch das Jahr?`}
          bestaetigenLabel="Eintragen"
          abbrechenLabel="Zurück"
          ton="blau"
          onConfirm={hinzufuegen}
          onClose={() => setRueckfrage(false)}
        />
      ) : null}
    </Modal>
  );
}

/** Feiertage Baden-Württembergs im Zeitraum (einschließlich). */
function feiertageImZeitraum(von: ISODate, bis: ISODate) {
  // Höchstens vier Jahre – wie zeitraumTage begrenzt, falls im Jahr ein Tippfehler steckt
  return feiertageDerJahre(jahrVon(von), Math.min(jahrVon(bis), jahrVon(von) + 3)).filter((f) => f.datum >= von && f.datum <= bis);
}

/* ------------------------------------------------------------------ */
/* Was sich verschiebt                                                  */
/* ------------------------------------------------------------------ */

/** Folgen geänderter freier Tage: `null` ohne neue Tage in den Dialogen zum Eintragen. */
type Folgen = null | ReturnType<typeof verschiebungenDurchFreieTage>;

/** Rechnet die Folgen neuer freier Tage (`neu`) einmal je Zeichnen – für Kurzfassung und Tabelle. */
function useFolgen(project: Project, neu: ISODate[]): Folgen {
  const { data } = useStore();
  if (neu.length === 0) return null;
  return verschiebungenDurchFreieTage(data, project.id, [...project.settings.feiertage, ...neu], today());
}

/** Eine Zeile oben im Dialog: was ergänzt wird und wie viel sich verschiebt (Einzelheiten unten). */
function FolgenKurz({ folgen, anzahl }: { folgen: Folgen; anzahl: number }) {
  if (!folgen) return null;
  return (
    <p className="small muted">
      {anzahl === 1 ? '1 Feiertag wird ergänzt' : `${anzahl} Feiertage werden ergänzt`} ·{' '}
      {folgen.offen.length === 0
        ? 'kein offener Schritt verschiebt sich'
        : `${schritteZahl(folgen.offen.length)} in ${
            folgen.laeufe === 1 ? '1 laufenden Planlauf' : `${folgen.laeufe} laufenden Planläufen`
          } ${folgen.offen.length === 1 ? 'verschiebt' : 'verschieben'} sich (unten im Einzelnen)`}
      .
    </p>
  );
}

/**
 * Vorschau der Folgen: welche offenen Schritte laufender Planläufe des
 * Projekts mit der neuen Liste ein anderes Soll bekommen (erledigte behalten
 * ihr Soll, `RunStep.sollFest`), und wie der Terminnachweis das zeigt (siehe
 * domain/nachweis.ts: Posten „Kalender geändert“, gemessen am Basisplan –
 * zusätzliche freie Tage beim Auftraggeber, entfallene als Zeitgewinn). Beim
 * Eintragen und beim Entfernen steht derselbe Text.
 */
function Verschiebungen({ folgen }: { folgen: Folgen }) {
  if (!folgen) return null;
  const { offen, laeufe } = folgen;
  const laufNamen = [...new Set(offen.map((v) => v.runId))];
  return (
    <div className="stack" style={{ gap: 8 }}>
      <h3>Was sich verschiebt</h3>
      {offen.length === 0 ? (
        <p className="small muted">Kein offener Schritt eines laufenden Planlaufs bekommt dadurch ein anderes Soll.</p>
      ) : (
        <>
          <p className="small muted">
            {schritteZahl(offen.length)} in{' '}
            {laeufe === 1 ? '1 laufenden Planlauf' : `${laeufe} laufenden Planläufen`}{' '}
            {offen.length === 1 ? 'bekommt' : 'bekommen'} ein neues Soll:
          </p>
          <div className="table-scroll">
            <table className="table min-w-0 [&_td]:py-2 [&_th]:static">
              <thead>
                <tr>
                  <th>Schritt</th>
                  <th>Soll bisher → neu</th>
                </tr>
              </thead>
              <tbody>
                {laufNamen.map((runId) => {
                  const zeilen = offen.filter((v) => v.runId === runId);
                  return (
                    <Fragment key={runId}>
                      <tr className="gruppe-zeile">
                        <td colSpan={2}>
                          <strong>{zeilen[0].lauf}</strong>
                        </td>
                      </tr>
                      {zeilen.map((v) => (
                        <tr key={v.stepId}>
                          <td>
                            {v.schritt}
                            {v.anstehend ? (
                              <>
                                {' '}
                                <Badge ton="blue">steht an</Badge>
                              </>
                            ) : null}
                          </td>
                          {/* Beide Daten untereinander – passt auch bei 400 px ohne Querrollen */}
                          <td className="num">
                            <span className="tertiary">{formatDate(v.sollAlt)} →</span>
                            <br />
                            <strong>{formatDate(v.sollNeu)}</strong>
                          </td>
                        </tr>
                      ))}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
      {offen.length > 0 ? (
        <Callout icon="i">
          {'Im Terminnachweis steht der Unterschied zum Basisplan als „Kalender geändert“: zusätzliche freie Tage zählen zum Auftraggeber, entfallene als Zeitgewinn.'}{' '}
          {'Erledigte Schritte behalten ihr Soll.'}{' '}
          {'Im Änderungsprotokoll jedes laufenden Planlaufs steht eine Zeile.'}
        </Callout>
      ) : null}
    </div>
  );
}
