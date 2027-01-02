/**
 * Oberflächenbausteine zum Projektregister, die alle Bereiche verwenden:
 *
 * * `BereichsMarken` – unten in der Projektkachel: in welchen anderen
 *   Bereichen das Projekt noch geführt wird,
 * * `FremdeProjekte` – grau hinterlegter Abschnitt „Projekte aus anderen
 *   Bereichen“ mit „Übernehmen in …“; `UebernahmeHinweis` und
 *   `uebernahmeMeldung` für Bereiche, die dabei ihre eigene Maske zeigen,
 * * `useSucheOhneTreffer` – Leerzustand der Projektlisten bei einer Suche ohne
 *   aktiven Treffer (nennt Treffer im Archiv und in anderen Bereichen),
 * * `andereBereiche`, `useLoeschHinweis` – für Löschdialoge,
 * * `useGeteiltHinweis` – für „Sicherung einspielen“: welche Projekte der
 *   Sicherung auf dem gemeinsamen Stand bleiben,
 * * `ArchivKnopf`, `useArchivierbar`, `ArchivHinweis`, `ArchivAbschnitt`, `useArchivierte` – das
 *   Archiv je Bereich: Archiviert wird im Projekt („Archivieren“), zurückgeholt
 *   im archivierten Projekt („Aus dem Archiv holen“); der Archivstand steht
 *   allein im Register (`bereichArchivieren`),
 * * `VerknuepfungsHinweis` – beim Anlegen: Das Projekt gibt es schon,
 * * `RegisterBeteiligte` – die geteilten Projektbeteiligten zum Nachschlagen.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Icon } from '../shared/icons';
import { nachSuche } from '../shared/suche';
import { useToast } from '../shared/toast';
import { Badge, Callout, Card, CardHeader, EmptyState } from '../shared/ui';
import { bereichArchivieren, geteiltNachEinspielen, inBereichUebernehmen, type Sicht } from './abgleich';
import {
  BEREICH_TITEL,
  PROJEKT_BEREICHE,
  andereBereicheVon,
  archivierteIds,
  funktionText,
  istArchiviert,
  personName,
  projektImBereich,
  projektTitel,
  registerAendern,
  useRegister,
  useRegisterZustand,
  type ID,
  type ProjektBereich,
  type Register,
  type RegisterProjekt,
} from './register';
import './gemeinsam.css';

/** Kennungen der im Bereich archivierten Projekte. */
export function useArchivierte(bereich: ProjektBereich): Set<ID> {
  const register = useRegister();
  return useMemo(() => archivierteIds(register, bereich), [register, bereich]);
}

/**
 * Titel der anderen Bereiche, die das Projekt führen, etwa „Planlaufmanagement
 * und Projektsteuerung“.
 */
export function andereBereiche(register: Register, bereich: ProjektBereich, lokaleId: ID): string {
  return bereicheMitStand(register, bereich, lokaleId, false);
}

function bereicheMitStand(register: Register, bereich: ProjektBereich, lokaleId: ID, offen: boolean): string {
  const p = projektImBereich(register, bereich, lokaleId);
  if (!p) return '';
  const andere = andereBereicheVon(bereich);
  return aufzaehlen(
    PROJEKT_BEREICHE.filter((b) => andere.includes(b.id) && p.bereiche[b.id] && p.bereiche[b.id]!.offen === offen).map((b) => b.titel),
  );
}

/** „A“, „A und B“, „A, B und C“. */
const aufzaehlen = (teile: string[]): string =>
  teile.length <= 1 ? (teile[0] ?? '') : `${teile.slice(0, -1).join(', ')} und ${teile[teile.length - 1]}`;

/** Hinweis für Löschdialoge: Was in den anderen Bereichen bleibt. */
export function useLoeschHinweis(bereich: ProjektBereich, lokaleId: ID): string {
  const register = useRegister();
  const andere = andereBereiche(register, bereich, lokaleId);
  return andere ? ` In ${andere} bleibt das Projekt mit seinen Projektbeteiligten erhalten.` : '';
}

/**
 * Satz für „Sicherung einspielen“: Führt auch ein anderer Bereich ein Projekt
 * der Sicherung, gilt für das Gemeinsame weiter das Register (`einspielen` in
 * abgleich.ts) – leer, wenn es kein solches gibt. `was` nennt, was dabei bleibt,
 * etwa „Projektname, Beschreibung und vorhandene Personen“. Nennt die Sicherung
 * in einem dieser Projekte jemanden, der dort heute fehlt, sagt ein zweiter Satz,
 * dass er wieder erscheint – hier mit seinen Funktionen, auch wenn sie inzwischen
 * jemand anderes ausfüllt (das Planlaufmanagement führt je Funktion eine Person).
 */
export function useGeteiltHinweis(bereich: ProjektBereich, sicht: Sicht, was: string): string {
  const register = useRegister();
  const zustand = useRegisterZustand();
  return useMemo(() => {
    const geteilt = zustand === 'ok' ? geteiltNachEinspielen(bereich, sicht, register) : [];
    if (geteilt.length === 0) return '';
    const namen = geteilt.map(({ projekt: p }) => `„${p.name || 'Ohne Bezeichnung'}“`);
    const welche = aufzaehlen(namen.length <= 3 ? namen : [...namen.slice(0, 2), `${namen.length - 2} weitere Projekte`]);
    const wo = aufzaehlen(andereBereicheVon(bereich).filter((b) => geteilt[0].projekt.bereiche[b]).map((b) => BEREICH_TITEL[b]));
    const gefuehrt = geteilt.length === 1 ? `wird auch in ${wo} geführt` : 'werden auch in anderen Bereichen geführt';
    const satz = `${welche} ${gefuehrt}: ${was} bleiben, wie sie jetzt sind.`;
    const dazu = geteilt.filter((g) => g.personenDazu);
    if (dazu.length === 0) return satz;
    // Personen führt außer diesem Bereich nur einer – die Baubetriebsplanung kennt keine
    const dort = andereBereicheVon(bereich).filter((b) => b !== 'baubetrieb' && dazu.some((g) => g.projekt.bereiche[b]));
    const auchDort = dort.map((b) => `, ${dazu.every((g) => g.projekt.bereiche[b]) ? '' : 'teils '}auch in ${BEREICH_TITEL[b]}`);
    return `${satz} Fehlende Personen kommen mit ihren Funktionen aus der Sicherung dazu${auchDort.join('')}.`;
  }, [bereich, sicht, register, zustand, was]);
}

/** Marken der Bereiche eines Registerprojekts – aus Sicht des Bereichs `aus`, dessen eigene Marke entfällt. */
function ProjektMarken({ projekt, aus, label }: { projekt: RegisterProjekt; aus: ProjektBereich; label?: string }) {
  const andere = andereBereicheVon(aus);
  const marken = PROJEKT_BEREICHE.filter((b) => andere.includes(b.id) && projekt.bereiche[b.id]);
  if (marken.length === 0) return null;
  return (
    <div className="gem-marken">
      {label ? <span className="gem-marken-label">{label}</span> : null}
      {marken.map((b) => {
        const m = projekt.bereiche[b.id]!;
        if (m.offen) {
          return (
            <span key={b.id} className="badge gem-vorgesehen" title="Zur Übernahme vorgesehen – wird beim nächsten Öffnen des Bereichs angelegt">
              {b.titel} · vorgesehen
            </span>
          );
        }
        return istArchiviert(projekt, b.id) ? (
          <span key={b.id} className="badge gem-archiv" title={`In ${b.titel} archiviert`}>
            {b.titel} · archiviert
          </span>
        ) : (
          <Badge key={b.id} ton="blue">
            {b.titel}
          </Badge>
        );
      })}
    </div>
  );
}

/** Unten in der Projektkachel: In welchen anderen Bereichen das Projekt noch geführt wird. */
export function BereichsMarken({ bereich, lokaleId }: { bereich: ProjektBereich; lokaleId: ID }) {
  const register = useRegister();
  const p = projektImBereich(register, bereich, lokaleId);
  if (!p) return null;
  return <ProjektMarken projekt={p} aus={bereich} label="Auch in" />;
}

/**
 * Archiviert das Projekt im Bereich bzw. holt es zurück – der Archivstand
 * steht allein im Register. `archiviert` ist null, solange das Register das
 * Projekt nicht kennt (etwa, weil es sich nicht lesen ließ).
 */
/**
 * Wohin der Tastaturfokus nach „Archivieren“ bzw. „Aus dem Archiv holen“ geht:
 * Der gedrückte Knopf verschwindet, der Fokus fiele auf `body` – und der
 * nächste Tab auf „Löschen“. Er geht an das Element, das dafür erscheint
 * (Archivhinweis bzw. Knopf „Archivieren“); erscheint keines, verfällt der
 * Vermerk.
 */
let fokusNachArchiv: 'hinweis' | 'knopf' | null = null;

function useArchiv(bereich: ProjektBereich, lokaleId: ID): { archiviert: boolean | null; setzen: (an: boolean) => void } {
  const register = useRegister();
  const toast = useToast();
  const p = projektImBereich(register, bereich, lokaleId);
  return {
    archiviert: p ? istArchiviert(p, bereich) : null,
    setzen: (an) => {
      if (!p) return;
      const ziel = an ? 'hinweis' : 'knopf';
      fokusNachArchiv = ziel;
      window.setTimeout(() => {
        if (fokusNachArchiv === ziel) fokusNachArchiv = null;
      }, 500);
      registerAendern((r) => bereichArchivieren(r, bereich, lokaleId, an));
      toast(
        an
          ? `„${p.name}“ archiviert – es steht in der Projektliste unter „Archiv“.`
          : `„${p.name}“ aus dem Archiv geholt.`,
      );
    },
  };
}

/** Wo ein archiviertes Projekt nicht mehr steht – das Planlaufmanagement nennt auch seine Fristenliste. */
const archivOrte = (bereich: ProjektBereich) =>
  bereich === 'planlauf' ? 'Übersicht, Fristen & Erinnerungen und Seitenleiste' : 'Übersicht und Seitenleiste';

/**
 * Ob sich das Projekt hier archivieren lässt – also ob `ArchivKnopf` etwas
 * zeigt: nicht, wenn es schon archiviert ist oder das Register es nicht kennt.
 * Für Karten, die den Knopf einrahmen.
 */
export function useArchivierbar(bereich: ProjektBereich, lokaleId: ID): boolean {
  return useArchiv(bereich, lokaleId).archiviert === false;
}

/**
 * „Archivieren“ im Projekt: nimmt es in diesem Bereich aus Übersicht und
 * Seitenleiste (`archivOrte`); in den anderen Bereichen bleibt es, wie es ist.
 * Bei einem archivierten Projekt steht stattdessen der `ArchivHinweis` mit „Aus
 * dem Archiv holen“.
 */
export function ArchivKnopf({ bereich, lokaleId, klein = false }: { bereich: ProjektBereich; lokaleId: ID; klein?: boolean }) {
  const { archiviert, setzen } = useArchiv(bereich, lokaleId);
  const knopf = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (archiviert === false && fokusNachArchiv === 'knopf') {
      fokusNachArchiv = null;
      knopf.current?.focus();
    }
  }, [archiviert]);
  if (archiviert !== false) return null;
  return (
    <button
      ref={knopf}
      type="button"
      className={`btn btn-outline ${klein ? 'btn-sm' : ''}`}
      title={`Nimmt das Projekt in diesem Bereich aus ${archivOrte(bereich)} – es bleibt erhalten`}
      onClick={() => setzen(true)}
    >
      <Icon name="archiv" size={klein ? 12 : 14} /> Archivieren
    </button>
  );
}

/** Archivhinweis oben im Projekt, mit „Aus dem Archiv holen“. */
export function ArchivHinweis({ bereich, lokaleId }: { bereich: ProjektBereich; lokaleId: ID }) {
  const { archiviert, setzen } = useArchiv(bereich, lokaleId);
  const knopf = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    // focus() holt den Hinweis zugleich ins Bild, wenn weiter unten archiviert wurde
    if (archiviert && fokusNachArchiv === 'hinweis') {
      fokusNachArchiv = null;
      knopf.current?.focus();
    }
  }, [archiviert]);
  if (!archiviert) return null;
  return (
    <Callout icon="🗄">
      <div className="gem-archivhinweis">
        <span>{`Dieses Projekt ist in ${BEREICH_TITEL[bereich]} archiviert. Es erscheint nicht in ${archivOrte(bereich)}.`}</span>
        <button ref={knopf} type="button" className="btn btn-sm btn-outline" onClick={() => setzen(false)}>
          <Icon name="rueckgaengig" size={12} /> Aus dem Archiv holen
        </button>
      </div>
    </Callout>
  );
}

/** Aufklappbarer Abschnitt mit den im Bereich archivierten Projekten. */
export function ArchivAbschnitt({ anzahl, children }: { anzahl: number; children: ReactNode }) {
  const [offen, setOffen] = useState(false);
  if (anzahl === 0) return null;
  return (
    <section className="stack gem-abschnitt">
      <button type="button" className="gem-umschalter" onClick={() => setOffen((o) => !o)} aria-expanded={offen}>
        <span className={`gem-pfeil ${offen ? 'offen' : ''}`}>
          <Icon name="chevron" size={13} />
        </span>
        <Icon name="archiv" size={15} />
        Archiv <span className="tertiary">({anzahl})</span>
      </button>
      {offen ? <div className="grid grid-2 gem-archiv-liste">{children}</div> : null}
    </section>
  );
}

/** Projekte, die andere Bereiche führen, dieser nicht (ohne überall archivierte) – auf die Suche gefiltert. */
function fremdeTreffer(register: Register, bereich: ProjektBereich, suche: string): RegisterProjekt[] {
  const fremde = register.projekte.filter(
    (p) => !p.bereiche[bereich] && !Object.values(p.bereiche).every((m) => m?.archiviert),
  );
  return nachSuche(fremde, suche, (p) => [p.nummer, p.name, p.gNummer, p.beschreibung]);
}

/**
 * Leerzustand der Projektliste, wenn die Suche kein aktives Projekt des
 * Bereichs trifft. Die Liste sucht mit demselben Begriff auch im Archiv und –
 * `mitFremden`, also bei geladenem Bestand – unter „Projekte aus anderen
 * Bereichen“; steht dort ein Treffer, sagt der Text, wo – „keinen Treffer“
 * stünde sonst unmittelbar über einem.
 */
export function useSucheOhneTreffer(
  bereich: ProjektBereich,
  suche: string,
  archivTreffer: number,
  mitFremden: boolean,
): { titel: string; text: string } {
  const register = useRegister();
  const fremde = mitFremden ? fremdeTreffer(register, bereich, suche).length : 0;
  if (archivTreffer > 0) {
    return {
      titel: 'Kein aktives Projekt gefunden',
      text:
        fremde > 0
          ? 'Für diese Suche gibt es nur Treffer im Archiv und in anderen Bereichen – sie stehen unten unter „Archiv“ und „Projekte aus anderen Bereichen“.'
          : 'Für diese Suche gibt es nur Treffer im Archiv – sie stehen unten unter „Archiv“.',
    };
  }
  if (fremde > 0) {
    return {
      titel: 'Kein Projekt in diesem Bereich gefunden',
      text: 'Für diese Suche gibt es nur Treffer in anderen Bereichen – sie stehen unten unter „Projekte aus anderen Bereichen“.',
    };
  }
  return { titel: 'Kein Projekt gefunden', text: 'Für diese Suche gibt es keinen Treffer.' };
}

/** Kurzmeldung nach „Übernehmen in …“ – nennt, wie viele Projektbeteiligte mitkommen. */
export function uebernahmeMeldung(register: Register, projekt: RegisterProjekt, name = projekt.name): string {
  const personen = register.personen.filter((x) => x.projektId === projekt.id).length;
  return personen > 0
    ? `„${name}“ übernommen – mit ${personen} ${personen === 1 ? 'Projektbeteiligtem' : 'Projektbeteiligten'}.`
    : `„${name}“ übernommen.`;
}

/**
 * Grau hinterlegter Abschnitt mit den Projekten, die andere Bereiche führen,
 * dieser aber nicht – ohne die, die in allen ihren Bereichen archiviert sind.
 * „Übernehmen in …“ legt das Projekt im Bereich an – samt den geteilten
 * Projektbeteiligten. Mit `onUebernehmen` übernimmt der Bereich selbst: Er
 * zeigt seine Maske für ein neues Projekt, vorausgefüllt mit dem Bekannten,
 * und meldet die Übernahme erst beim Anlegen (`inBereichUebernehmen` mit
 * `stammdaten`).
 */
export function FremdeProjekte({
  bereich,
  suche,
  onUebernehmen,
}: {
  bereich: ProjektBereich;
  suche: string;
  onUebernehmen?: (projekt: RegisterProjekt) => void;
}) {
  const register = useRegister();
  const toast = useToast();
  const liste = fremdeTreffer(register, bereich, suche).sort((a, b) =>
    projektTitel(a).localeCompare(projektTitel(b), 'de'),
  );
  if (liste.length === 0) return null;

  const uebernehmen = (p: RegisterProjekt) => {
    if (onUebernehmen) {
      onUebernehmen(p);
      return;
    }
    registerAendern((r) => inBereichUebernehmen(r, p.id, bereich, p.id));
    toast(uebernahmeMeldung(register, p));
  };

  return (
    <section className="stack gem-abschnitt">
      <div className="gem-abschnitt-kopf">
        <h2>Projekte aus anderen Bereichen</h2>
        <span className="small tertiary">
          Noch nicht in {BEREICH_TITEL[bereich]} geführt. „Übernehmen“ legt das Projekt hier an – Projektbeteiligte
          und Kontaktdaten teilt es mit den anderen Bereichen.
        </span>
      </div>
      <div className="grid grid-2">
        {liste.map((p) => (
          <div key={p.id} className="card gem-fremd">
            <div className="card-pad gem-fremd-inhalt">
              <div className="mono tertiary">{p.nummer}</div>
              <h2 className="gem-fremd-titel">{p.name || 'Ohne Bezeichnung'}</h2>
              {p.beschreibung ? <div className="small muted truncate">{p.beschreibung}</div> : null}
              <ProjektMarken projekt={p} aus={bereich} label="Geführt in" />
              <div className="gem-fremd-fuss">
                <button type="button" className="btn btn-sm btn-outline" onClick={() => uebernehmen(p)}>
                  <Icon name="importieren" size={12} /> Übernehmen in {BEREICH_TITEL[bereich]}
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

/**
 * In der Maske eines Bereichs, der ein Projekt aus einem anderen übernimmt:
 * woher es kommt und was es mit den anderen Bereichen teilt.
 */
export function UebernahmeHinweis({ projekt, bereich }: { projekt: RegisterProjekt; bereich: ProjektBereich }) {
  const titel = PROJEKT_BEREICHE.filter((b) => b.id !== bereich && projekt.bereiche[b.id]).map((b) => b.titel);
  const aus = titel.length <= 1 ? (titel[0] ?? 'einem anderen Bereich') : `${titel.slice(0, -1).join(', ')} und ${titel[titel.length - 1]}`;
  return (
    <Callout icon="↔">
      {`Übernahme aus ${aus}: Projektnummer und Bezeichnung gelten in allen Bereichen des Projekts – eine Änderung hier gilt auch dort. Die Projektbeteiligten kommen von dort.`}
    </Callout>
  );
}

/**
 * Beim Anlegen: Gibt es das Projekt (gleiche Projektnummer) schon in einem
 * anderen Bereich, wird es beim Anlegen damit verknüpft.
 */
export function VerknuepfungsHinweis({ bereich, nummer }: { bereich: ProjektBereich; nummer: string }) {
  const register = useRegister();
  const n = nummer.trim().toLowerCase();
  if (!n) return null;
  const p = register.projekte.find((x) => !x.bereiche[bereich] && x.nummer.trim().toLowerCase() === n);
  if (!p) return null;
  // Ein überall archiviertes Projekt steht nicht unter „Projekte aus anderen Bereichen“ – hier sagen, dass es eines ist
  const archiviert = Object.values(p.bereiche).every((m) => m?.archiviert);
  return (
    <Callout icon="↔">
      {`Die Projektnummer gehört zu „${projektTitel(p)}“${archiviert ? ' (dort archiviert)' : ''}. Beim Anlegen wird es damit verknüpft: Bezeichnung und Projektbeteiligte kommen von dort und gelten in allen Bereichen.`}
    </Callout>
  );
}

/** Die geteilten Projektbeteiligten eines Projekts – zum Nachschlagen (Pflege im Planlaufmanagement bzw. in der Projektsteuerung). */
export function RegisterBeteiligte({ bereich, lokaleId }: { bereich: ProjektBereich; lokaleId: ID }) {
  const register = useRegister();
  const p = projektImBereich(register, bereich, lokaleId);
  const personen = p
    ? register.personen
        .filter((x) => x.projektId === p.id)
        .sort((a, b) => (a.nachname || a.firma).localeCompare(b.nachname || b.firma, 'de'))
    : [];
  return (
    <Card>
      <CardHeader
        titel="Projektbeteiligte"
        sub="Gemeinsam mit den anderen Bereichen des Projekts – gepflegt im Planlaufmanagement bzw. in der Projektsteuerung"
      />
      {personen.length === 0 ? (
        <EmptyState
          icon="person"
          titel="Noch keine Projektbeteiligten"
          text="Sobald das Projekt im Planlaufmanagement oder in der Projektsteuerung Beteiligte führt, stehen sie hier."
        />
      ) : (
        <div className="table-scroll">
          <table className="table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Funktion</th>
                <th>Firma</th>
                <th>Kontakt</th>
              </tr>
            </thead>
            <tbody>
              {personen.map((x) => (
                <tr key={x.id}>
                  <td>
                    <strong>{personName(x) || '–'}</strong>
                  </td>
                  <td>{x.funktionen.map(funktionText).join(', ') || <span className="tertiary">–</span>}</td>
                  <td>{x.firma || <span className="tertiary">–</span>}</td>
                  <td className="small">
                    {x.email ? (
                      <div>
                        <a href={`mailto:${x.email}`}>{x.email}</a>
                      </div>
                    ) : null}
                    {x.telefon ? <div>{x.telefon}</div> : null}
                    {x.mobil ? <div>{x.mobil}</div> : null}
                    {!x.email && !x.telefon && !x.mobil ? <span className="tertiary">–</span> : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
