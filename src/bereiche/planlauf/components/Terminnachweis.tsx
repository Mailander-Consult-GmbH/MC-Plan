/**
 * Karte „Terminnachweis“ eines Planlaufs (domain/nachweis.ts): Verzug gegenüber
 * dem Basisplan, je Ausführung aufgeschlüsselt und den Seiten zugerechnet.
 * Dazu die Zuordnung von Hand (Tage je Seite mit Grund), die Ursache der
 * Nacharbeit je Entscheidung, „Basis neu festlegen …“ und der Nachweis als
 * Excel-Datei (Blätter Ausführungen, Verzug je Seite, Erinnerungen, Protokoll)
 * oder als PDF über den Druckdialog (`nachweisHtml`:
 * Kennzahlen, Verzug je Ausführung und Ursache der Nacharbeit wie in der
 * Karte, dazu die Tabellen der Ausführungen, Erinnerungen und des Protokolls –
 * Gestaltung wie der Export der Planläufe, `EXPORT_STIL`, mit dem Logo von
 * Mailänder Consult oben rechts). Welche Kapitel die PDF enthält, kreuzt man
 * vorher im Dialog an (`NachweisPdfDialog`). Der Posten „Kalender geändert“
 * (geänderte freie Tage bzw. Zählweise vor Fassung 20, `kalenderLaufText`;
 * keiner Seite zugerechnet) steht in Karte, Excel und
 * PDF gesondert: als Kennzahl, als eigene Zeile über den Ausführungen
 * (`kalenderLauf`) und gegebenenfalls als Posten einer Ausführung im Block.
 *
 * Dialoge merken sich nur Schlüssel bzw. IDs und lesen nach jedem Store-Update
 * frisch aus dem übergebenen Nachweis bzw. Lauf.
 */
import { useEffect, useState } from 'react';
import {
  AUSFUEHRUNGS_ART_LABEL,
  kalenderLaufText,
  POSTEN_ART_LABEL,
  type AusfuehrungsZustand,
  type NachweisAusfuehrung,
  type NachweisPosten,
  type Terminnachweis,
} from '../domain/nachweis';
import { tageText } from '../domain/zaehlweise';
import {
  EMAIL_ANLASS_LABEL,
  SEITE_LABEL,
  istAktuellerLauf,
  type PlanDocument,
  type PlanRun,
  type Seite,
} from '../domain/types';
import { EXPORT_STIL } from '../domain/export';
import { useStore } from '../store/store';
import { useToast } from '../../../shared/toast';
import { DRUCK_LOGO, bildAlsDatenUrl, druckeHtml, html, logoImSeitenrand } from '../../../shared/print';
import { formatDate, today } from '../../../shared/dates';
import { dateiLaden, xlsxErzeugen, type Blatt, type Zelle } from '../../../shared/xlsx';
import { Badge, Callout, Card, CardHeader, Field, Modal, Select, TextArea, TextInput } from '../../../shared/ui';
import { Icon } from '../../../shared/icons';
import { Kennzahl, SeiteBadge, WEG_LABEL, zeitpunktText } from './common';
import './planlauf.css';

const SEITEN = Object.keys(SEITE_LABEL) as Seite[];

const ZUSTAND_LABEL: Record<AusfuehrungsZustand, string> = {
  erledigt: 'erledigt',
  uebersprungen: 'übersprungen',
  laufend: 'läuft – Ende voraussichtlich',
  prognose: 'Prognose',
};

/** Kurzform der Einheit: Arbeitstage. */
const AT = 'AT';

/** Wert von „Kalender geändert“ mit Vorzeichen: „3 AT“, „−1 AT“. */
const kalenderWert = (n: number) => (n < 0 ? `−${-n} ${AT}` : `${n} ${AT}`);

/** Zusatz einer Posten-Zeile: Vorgabe der Seite bzw. „keiner Seite zugerechnet“. */
function seitenZusatz(p: NachweisPosten): string {
  if (p.art === 'kalender') return ' · keiner Seite zugerechnet';
  return p.seite && p.art !== 'zeitgewinn' ? ` · Vorgabe ${SEITE_LABEL[p.seite]}` : '';
}

/** Gezählte Tage einer Ausführung, die sich von Hand Seiten zuordnen lassen. */
function kapazitaet(nw: Terminnachweis, schluessel: string): number {
  return nw.posten
    .filter((p) => p.schluessel === schluessel && p.art !== 'zeitgewinn' && p.art !== 'kalender')
    .reduce((s, p) => s + p.gezaehlt, 0);
}

function ausfuehrungsName(a: Pick<NachweisAusfuehrung, 'name' | 'durchlauf'>): string {
  return a.durchlauf > 1 ? `${a.name} (${a.durchlauf}. Durchlauf)` : a.name;
}

export function TerminnachweisKarte({
  project,
  run,
  doc,
  nw,
}: {
  project: { name: string; nummer?: string };
  run: PlanRun;
  doc: PlanDocument | undefined;
  nw: Terminnachweis;
}) {
  const { nacharbeitSeiteSetzen } = useStore();
  const toast = useToast();
  const [zuordnen, setZuordnen] = useState<string | null>(null);
  const [basis, setBasis] = useState(false);
  const [alle, setAlle] = useState(false);
  const [pdfDialog, setPdfDialog] = useState(false);
  const e = AT;

  // Posten je Ausführung, in der Reihenfolge der Ausführungen
  const gruppen = nw.ausfuehrungen
    .map((a) => ({ a, posten: nw.posten.filter((p) => p.schluessel === a.schluessel) }))
    .filter((g) => g.posten.length > 0);
  const wichtig = gruppen.filter((g) => g.posten.some((p) => p.art !== 'zeitgewinn' && p.gezaehlt > 0));
  const sichtbar = alle ? gruppen : wichtig;
  const nacharbeit = nw.ausfuehrungen.filter(
    (a) => a.antwortNacharbeit && (a.zustand === 'erledigt' || a.zustand === 'uebersprungen'),
  );
  const offenZuordnen = zuordnen ? nw.ausfuehrungen.find((a) => a.schluessel === zuordnen) : undefined;

  const dateiname = `Terminnachweis ${doc?.nummer || run.name} ${today()}`.replace(/[\\/:*?"<>|]/g, '-');
  const excel = () => {
    const blob = xlsxErzeugen(nachweisBlaetter(project, run, doc, nw));
    dateiLaden(blob, `${dateiname}.xlsx`);
    toast('Terminnachweis als Excel-Datei erstellt.');
  };


  return (
    <Card>
      <CardHeader
        titel="Terminnachweis"
        sub="Verzug gegenüber dem Basisplan – und welcher Seite er zuzurechnen ist"
        actions={
          <span className="row wrap" style={{ gap: 6 }}>
            {istAktuellerLauf(run) ? (
              <button type="button" className="btn btn-sm btn-outline" onClick={() => setBasis(true)}>
                Basis neu festlegen …
              </button>
            ) : null}
            <button type="button" className="btn btn-sm btn-outline" onClick={() => setPdfDialog(true)}>
              <Icon name="export" size={13} /> Nachweis als PDF
            </button>
            <button type="button" className="btn btn-sm btn-outline" onClick={excel}>
              <Icon name="export" size={13} /> Nachweis als Excel
            </button>
          </span>
        }
      />

      <div className="pl-nachweis-abschnitt">
        <div className="pl-summen">
          <Kennzahl label="Geplantes Ende (Basis)" wert={formatDate(nw.basisEnde)} />
          <Kennzahl
            label={nw.endeIstPrognose ? 'Ende voraussichtlich' : 'Ende'}
            wert={nw.ende ? formatDate(nw.ende) : '–'}
          />
          <Kennzahl
            label="Gesamtverzug"
            wert={nw.gesamtverzug === null ? '–' : `${nw.gesamtverzug} ${e}`}
            ton={nw.gesamtverzug !== null && nw.gesamtverzug > 0 ? 'rot' : nw.gesamtverzug !== null && nw.gesamtverzug < 0 ? 'gruen' : ''}
          />
          {SEITEN.map((s) => (
            <Kennzahl key={s} label={SEITE_LABEL[s]} wert={`${nw.summen[s]} ${e}`} />
          ))}
          {nw.seiteFehlt > 0 ? <Kennzahl label="Seite fehlt" wert={`${nw.seiteFehlt} ${e}`} ton="orange" /> : null}
          {nw.zeitgewinn > 0 ? <Kennzahl label="Zeitgewinn" wert={`−${nw.zeitgewinn} ${e}`} ton="gruen" /> : null}
          {nw.kalender ? <Kennzahl label="Kalender geändert" wert={kalenderWert(nw.kalender)} /> : null}
          {nw.nichtErklaert ? <Kennzahl label="Nicht erklärt" wert={`${nw.nichtErklaert} ${e}`} ton="orange" /> : null}
        </div>
        {nw.warnungen.length > 0 ? (
          <Callout ton="warn" icon="!">
            {nw.warnungen.map((w) => (
              <div key={w}>{w}</div>
            ))}
          </Callout>
        ) : null}
      </div>

      <div className="pl-nachweis-abschnitt">
        <div className="row-between wrap" style={{ gap: 8 }}>
          <h4>Verzug je Ausführung</h4>
          {gruppen.length > wichtig.length ? (
            <button type="button" className="pl-link" onClick={() => setAlle((a) => !a)}>
              {alle ? 'Nur gezählten Verzug zeigen' : `Auch aufgefangene Posten und Zeitgewinne (${gruppen.length - wichtig.length})`}
            </button>
          ) : null}
        </div>
        {sichtbar.length === 0 && !nw.kalenderLauf ? (
          <p className="small muted">Kein Verzug – der Planlauf liegt im Basisplan.</p>
        ) : (
          <div>
            {nw.kalenderLauf ? (
              <div className="pl-posten-zeile">
                <div className="pl-posten-text">
                  <strong>{POSTEN_ART_LABEL.kalender}</strong>
                  <span>
                    {kalenderLaufText(nw)} – <b>{nw.kalenderLauf < 0 ? `${tageText(-nw.kalenderLauf)} früher` : tageText(nw.kalenderLauf)}</b>
                  </span>
                </div>
                <span className="pl-seiten">
                  <Badge>keiner Seite {kalenderWert(nw.kalenderLauf)}</Badge>
                </span>
              </div>
            ) : null}
            {sichtbar.map(({ a, posten }) => {
              const verteilt = nw.verteilung.filter((v) => v.schluessel === a.schluessel);
              const zuordenbar = kapazitaet(nw, a.schluessel) > 0;
              return (
                <div className="pl-posten-zeile" key={a.schluessel}>
                  <div className="pl-posten-text">
                    <span className="row wrap" style={{ gap: 6 }}>
                      <strong>{ausfuehrungsName(a)}</strong>
                      {a.art !== 'regel' ? <Badge ton={a.art === 'nacharbeit' ? 'purple' : 'orange'}>{AUSFUEHRUNGS_ART_LABEL[a.art]}</Badge> : null}
                      {a.zustand === 'prognose' || a.zustand === 'laufend' ? <Badge>voraussichtlich</Badge> : null}
                    </span>
                    {posten.map((p, i) => (
                      <PostenZeile key={i} p={p} />
                    ))}
                    {a.ausloeser ? (
                      <span>
                        ausgelöst durch „{a.ausloeser.name}“{a.ausloeser.antwort ? ` (Antwort „${a.ausloeser.antwort}“)` : ''}
                      </span>
                    ) : null}
                  </div>
                  <div className="stack" style={{ gap: 6, alignItems: 'flex-end' }}>
                    <span className="pl-seiten">
                      {verteilt.map((v, i) =>
                        v.seite ? (
                          <Badge key={i} ton={v.hand ? 'blue' : ''}>
                            {SEITE_LABEL[v.seite]} {v.tage} {e}
                            {v.hand ? ' · von Hand' : ''}
                          </Badge>
                        ) : (
                          <Badge key={i} ton="gelb">
                            Seite fehlt {v.tage} {e}
                          </Badge>
                        ),
                      )}
                    </span>
                    {zuordenbar ? (
                      <button type="button" className="btn btn-sm" onClick={() => setZuordnen(a.schluessel)}>
                        Zuordnen …
                      </button>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {nacharbeit.length > 0 ? (
        <div className="pl-nachweis-abschnitt">
          <h4>Ursache der Nacharbeit</h4>
          <p className="small muted" style={{ margin: 0 }}>
            Wer die Nacharbeit nach einer Entscheidung verursacht hat – ihr Verzug wird dieser Seite zugerechnet.
          </p>
          {nacharbeit.map((a) => (
            <div className="pl-posten-zeile" key={a.schluessel}>
              <div className="pl-posten-text">
                <strong>{ausfuehrungsName(a)}</strong>
                <span>
                  Antwort „{a.antwort ?? '–'}“{a.ist ? ` am ${formatDate(a.ist)}` : ''}
                </span>
              </div>
              <Select
                value={a.nacharbeitSeite ?? ''}
                onChange={(v) => nacharbeitSeiteSetzen(run.id, a.stepId, a.durchlauf, (v || null) as Seite | null)}
                placeholder="– nicht festgelegt –"
                options={SEITEN.map((s) => ({ value: s, label: SEITE_LABEL[s] }))}
              />
            </div>
          ))}
        </div>
      ) : null}

      <div className="pl-nachweis-abschnitt">
        <h4>Basisplan</h4>
        {run.basis ? (
          <p className="small muted" style={{ margin: 0 }}>
            Festgelegt am {zeitpunktText(run.basis.festgelegtAm)} ({run.basis.grund || 'ohne Grund'}) · Beginn{' '}
            {formatDate(run.basis.anker)} · geplantes Ende {formatDate(run.basis.planEnde)} · Fristen in{' '}
            {run.basis.arbeitstage ? 'Arbeitstagen' : 'Kalendertagen'}
          </p>
        ) : (
          <p className="small muted" style={{ margin: 0 }}>
            Für diesen Planlauf ist noch kein Basisplan festgelegt.
          </p>
        )}
      </div>

      {offenZuordnen ? (
        <ZuordnenDialog
          run={run}
          a={offenZuordnen}
          kapazitaet={kapazitaet(nw, offenZuordnen.schluessel)}
          vorbelegung={nw.verteilung.filter((v) => v.schluessel === offenZuordnen.schluessel && !v.hand)}
          onClose={() => setZuordnen(null)}
        />
      ) : null}
      {basis ? <BasisDialog run={run} onClose={() => setBasis(false)} /> : null}
      {pdfDialog ? (
        <NachweisPdfDialog
          project={project}
          run={run}
          doc={doc}
          nw={nw}
          dateiname={dateiname}
          alleVorgabe={alle}
          onClose={() => setPdfDialog(false)}
        />
      ) : null}
    </Card>
  );
}

function PostenZeile({ p }: { p: NachweisPosten }) {
  const aufgefangen = p.art !== 'zeitgewinn' && p.gezaehlt < p.tage;
  // Nennt der Text die Art schon („Nacharbeit nach …“), entfällt die Vorsilbe
  const label = POSTEN_ART_LABEL[p.art];
  return (
    <span>
      {p.text.startsWith(label) ? p.text : `${label}: ${p.text}`} –{' '}
      {p.art === 'zeitgewinn' ? (
        <span className="pl-frueher">{tageText(p.tage)} gewonnen</span>
      ) : aufgefangen && p.gezaehlt === 0 ? (
        <span className="pl-aufgefangen" title="durch Puffer aufgefangen bzw. nicht terminwirksam">
          {tageText(p.tage)}
        </span>
      ) : (
        <b>{tageText(p.gezaehlt)}</b>
      )}
      {aufgefangen && p.gezaehlt > 0 ? ` (von ${p.tage}, Rest durch Puffer aufgefangen)` : ''}
      {aufgefangen && p.gezaehlt === 0 ? ' (durch Puffer aufgefangen)' : ''}
      {seitenZusatz(p)}
    </span>
  );
}

/* ------------------------------------------------------------------ */

/** Verzug einer Ausführung von Hand Seiten zuordnen – Tage je Seite mit Pflicht-Grund. */
function ZuordnenDialog({
  run,
  a,
  kapazitaet: max,
  vorbelegung,
  onClose,
}: {
  run: PlanRun;
  a: NachweisAusfuehrung;
  kapazitaet: number;
  vorbelegung: { seite: Seite | null; tage: number }[];
  onClose: () => void;
}) {
  const { verzugZuordnen } = useStore();
  const toast = useToast();
  const [werte, setWerte] = useState<Record<Seite, { tage: string; grund: string }>>(() => {
    const start = Object.fromEntries(SEITEN.map((s) => [s, { tage: '', grund: '' }])) as Record<
      Seite,
      { tage: string; grund: string }
    >;
    for (const z of a.verzugZuordnung) start[z.seite] = { tage: String(z.tage), grund: z.grund };
    // Ohne Zuordnung von Hand schlägt der Grund eines Solls von Hand den Grund seiner Seite vor
    const sollSeite = a.sollSeite ?? a.seite;
    if (a.verzugZuordnung.length === 0 && a.sollManuell && a.sollGrund && sollSeite) {
      start[sollSeite] = { ...start[sollSeite], grund: a.sollGrund };
    }
    return start;
  });
  const zahl = (s: Seite) => Number(werte[s].tage.replace(/\D/g, '')) || 0;
  const summe = SEITEN.reduce((n, s) => n + zahl(s), 0);
  const e = AT;

  const setze = (s: Seite, feld: 'tage' | 'grund', v: string) =>
    setWerte((alt) => ({ ...alt, [s]: { ...alt[s], [feld]: feld === 'tage' ? v.replace(/\D/g, '') : v } }));

  const speichern = () => {
    const fehlt = SEITEN.find((s) => zahl(s) > 0 && !werte[s].grund.trim());
    if (fehlt) {
      toast(`Bitte einen Grund für ${SEITE_LABEL[fehlt]} angeben.`);
      return;
    }
    verzugZuordnen(
      run.id,
      a.stepId,
      a.durchlauf,
      SEITEN.filter((s) => zahl(s) > 0).map((s) => ({ seite: s, tage: zahl(s), grund: werte[s].grund.trim() })),
    );
    toast('Zuordnung gespeichert.');
    onClose();
  };

  const aufheben = () => {
    verzugZuordnen(run.id, a.stepId, a.durchlauf, []);
    toast('Zuordnung von Hand aufgehoben – es gilt wieder die Vorbelegung.');
    onClose();
  };

  return (
    <Modal
      titel="Verzug zuordnen"
      sub={`${ausfuehrungsName(a)} · ${max} ${e} gezählter Verzug`}
      onClose={onClose}
      footer={
        <>
          {a.verzugZuordnung.length > 0 ? (
            <button type="button" className="btn" onClick={aufheben} style={{ marginRight: 'auto' }}>
              Zuordnung aufheben
            </button>
          ) : null}
          <button type="button" className="btn" onClick={onClose}>
            Abbrechen
          </button>
          <button type="button" className="btn btn-primary" onClick={speichern}>
            Speichern
          </button>
        </>
      }
    >
      <div className="stack" style={{ gap: 12 }}>
        <p className="small muted" style={{ margin: 0 }}>
          Vorbelegt:{' '}
          {vorbelegung.length === 0
            ? '–'
            : vorbelegung.map((v) => `${v.seite ? SEITE_LABEL[v.seite] : 'Seite fehlt'} ${v.tage} ${e}`).join(', ')}
          . Von Hand zugeordnete Tage ersetzen die Vorbelegung; der Rest bleibt bei ihr.
        </p>
        <div className="pl-zuordnen">
          <span className="pl-zuordnen-kopf">Seite</span>
          <span className="pl-zuordnen-kopf">Tage ({e})</span>
          <span className="pl-zuordnen-kopf pl-zuordnen-grund">Grund</span>
          {SEITEN.map((s) => (
            <ZuordnenZeile
              key={s}
              seite={s}
              tage={werte[s].tage}
              grund={werte[s].grund}
              onTage={(v) => setze(s, 'tage', v)}
              onGrund={(v) => setze(s, 'grund', v)}
            />
          ))}
        </div>
        {summe > max ? (
          <Callout ton="warn" icon="!">
            Zugeordnet sind {summe} {e}, gezählt werden aber nur {max} {e} – der Überschuss von {summe - max} {e}{' '}
            bleibt unberücksichtigt.
          </Callout>
        ) : summe > 0 && summe < max ? (
          <p className="small muted" style={{ margin: 0 }}>
            {max - summe} {e} bleiben bei der Vorbelegung.
          </p>
        ) : null}
      </div>
    </Modal>
  );
}

function ZuordnenZeile({
  seite,
  tage,
  grund,
  onTage,
  onGrund,
}: {
  seite: Seite;
  tage: string;
  grund: string;
  onTage: (v: string) => void;
  onGrund: (v: string) => void;
}) {
  return (
    <>
      <span>
        <SeiteBadge seite={seite} />
      </span>
      <TextInput value={tage} onChange={onTage} inputMode="numeric" vorschlag="0" aria-label={`Tage ${SEITE_LABEL[seite]}`} />
      <span className="pl-zuordnen-grund">
        <TextInput
          value={grund}
          onChange={onGrund}
          placeholder={tage ? 'Grund (Pflicht)' : 'Grund'}
          aria-label={`Grund ${SEITE_LABEL[seite]}`}
        />
      </span>
    </>
  );
}

/** Legt den Basisplan neu fest – nur mit Grund, protokolliert. */
function BasisDialog({ run, onClose }: { run: PlanRun; onClose: () => void }) {
  const { basisNeuFestlegen } = useStore();
  const toast = useToast();
  const [grund, setGrund] = useState('');
  return (
    <Modal
      titel="Basis neu festlegen"
      sub={run.name}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Abbrechen
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              if (!grund.trim()) {
                toast('Bitte einen Grund angeben.');
                return;
              }
              basisNeuFestlegen(run.id, grund);
              toast('Basisplan neu festgelegt.');
              onClose();
            }}
          >
            Neu festlegen
          </button>
        </>
      }
    >
      <div className="stack" style={{ gap: 12 }}>
        <Callout ton="warn" icon="!">
          Der Basisplan ist der Maßstab des Terminnachweises: Beginn, Fristen aller Schritte und das daraus geplante
          Ende. Neu festgelegt gelten die heutigen Fristen und Termine als Plan – der bisherige Verzug gegenüber der
          alten Basis ist danach nicht mehr ausgewiesen. Der Vorgang wird mit Grund protokolliert.
        </Callout>
        {run.basis ? (
          <p className="small muted" style={{ margin: 0 }}>
            Bisher: festgelegt am {zeitpunktText(run.basis.festgelegtAm)} ({run.basis.grund || 'ohne Grund'}),
            geplantes Ende {formatDate(run.basis.planEnde)}.
          </p>
        ) : null}
        <Field label="Grund" full>
          <TextArea value={grund} onChange={setGrund} rows={3} placeholder="z.B. Terminplan mit dem Auftraggeber neu vereinbart" />
        </Field>
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Excel                                                               */
/* ------------------------------------------------------------------ */

const fett = (wert: string): Zelle => ({ wert, stil: { fett: true } });
const datum = (iso: string | null | undefined): Zelle => (iso ? { wert: iso, datum: true } : '');

/** Die Blätter des Terminnachweises: Ausführungen, Verzug je Seite, Erinnerungen, Protokoll. */
export function nachweisBlaetter(
  project: { name: string; nummer?: string },
  run: PlanRun,
  doc: PlanDocument | undefined,
  nw: Terminnachweis,
): Blatt[] {
  const e = AT;
  const nameVon = (schluessel: string) => {
    const a = nw.ausfuehrungen.find((x) => x.schluessel === schluessel);
    return a ? [a.name, a.durchlauf] : ['', ''];
  };

  const ausfuehrungen: Blatt = {
    name: 'Ausführungen',
    fixierteZeilen: 1,
    querformat: true,
    zeilen: [
      [
        'Schritt',
        'Funktion',
        'Person',
        'Seite',
        'Durchlauf',
        'Art',
        'Zustand',
        'Eingang',
        'Eingang geschätzt',
        `Frist (${e})`,
        `Frist Basis (${e})`,
        'Soll',
        'Soll von Hand',
        'Ist bzw. voraussichtlich',
        `Dauer (${e})`,
        `Abweichung (${e})`,
        'Antwort',
        'Ursache der Nacharbeit',
        'Terminwirksam',
      ],
      ...nw.ausfuehrungen.map((a): Zelle[] => [
        a.name,
        a.roleName,
        a.kontaktName,
        a.seite ? SEITE_LABEL[a.seite] : 'Seite fehlt',
        a.durchlauf,
        AUSFUEHRUNGS_ART_LABEL[a.art],
        ZUSTAND_LABEL[a.zustand],
        datum(a.eingang),
        a.eingangGeschaetzt ? 'ja' : '',
        a.frist,
        a.basisFrist ?? 'nicht im Basisplan',
        datum(a.soll),
        a.sollManuell ? (a.sollGrund ? `ja – ${a.sollGrund}` : 'ja') : '',
        datum(a.ist),
        a.dauer ?? '',
        a.abweichung,
        a.antwort ?? '',
        a.nacharbeitSeite ? SEITE_LABEL[a.nacharbeitSeite] : '',
        a.terminwirksam ? 'ja' : 'nein',
      ]),
    ],
  };

  const verzug: Blatt = {
    name: 'Verzug je Seite',
    kopfzeileFett: false,
    zeilen: [
      [fett('Terminnachweis'), run.name],
      ['Projekt', [project.nummer, project.name].filter(Boolean).join(' · ')],
      ['Eintrag', doc ? [doc.nummer, doc.titel].filter(Boolean).join(' · ') : ''],
      ['Stand', datum(today())],
      ['Geplantes Ende (Basis)', datum(nw.basisEnde)],
      [nw.endeIstPrognose ? 'Ende voraussichtlich' : 'Ende', datum(nw.ende)],
      [`Gesamtverzug (${e})`, nw.gesamtverzug ?? ''],
      [],
      [fett('Seite'), fett(`Tage (${e})`)],
      ...SEITEN.map((s): Zelle[] => [SEITE_LABEL[s], nw.summen[s]]),
      ['Seite fehlt', nw.seiteFehlt],
      ['Zeitgewinn', nw.zeitgewinn ? -nw.zeitgewinn : 0],
      ['Kalender geändert (keiner Seite)', nw.kalender],
      ['Nicht erklärt', nw.nichtErklaert ?? ''],
      [],
      [fett('Posten')],
      [fett('Schritt'), fett('Durchlauf'), fett('Art'), fett('Beschreibung'), fett(`Tage (${e})`), fett('davon gezählt'), fett('Seite (Vorgabe)'), fett('voraussichtlich')],
      ...(nw.kalenderLauf
        ? [['', '', POSTEN_ART_LABEL.kalender, kalenderLaufText(nw), nw.kalenderLauf, nw.kalenderLauf, 'keiner Seite', ''] as Zelle[]]
        : []),
      ...nw.posten.map((p): Zelle[] => [
        ...nameVon(p.schluessel),
        POSTEN_ART_LABEL[p.art],
        p.text,
        p.art === 'zeitgewinn' ? -p.tage : p.tage,
        p.art === 'zeitgewinn' ? -p.gezaehlt : p.gezaehlt,
        p.art === 'kalender' ? 'keiner Seite' : p.seite ? SEITE_LABEL[p.seite] : p.art === 'zeitgewinn' ? '' : 'Seite fehlt',
        p.prognose ? 'ja' : '',
      ]),
      [],
      [fett('Zurechnung')],
      [fett('Schritt'), fett('Durchlauf'), fett('Seite'), fett(`Tage (${e})`), fett('von Hand'), fett('Grund')],
      ...nw.verteilung.map((v): Zelle[] => [
        ...nameVon(v.schluessel),
        v.seite ? SEITE_LABEL[v.seite] : 'Seite fehlt',
        v.tage,
        v.hand ? 'ja' : '',
        v.grund ?? '',
      ]),
      ...(nw.warnungen.length > 0 ? [[], [fett('Hinweise')], ...nw.warnungen.map((w): Zelle[] => [w])] : []),
    ],
  };

  const erinnerungen: Blatt = {
    name: 'Erinnerungen',
    fixierteZeilen: 1,
    zeilen: [
      ['Schritt', 'Durchlauf', 'Zeitpunkt', 'Person', 'An', 'Betreff', 'Anlass', 'Weg'],
      ...run.steps
        .flatMap((s) => (s.erinnerungen ?? []).map((er) => ({ s, er })))
        .sort((x, y) => x.er.zeitpunkt.localeCompare(y.er.zeitpunkt))
        .map(({ s, er }): Zelle[] => [
          s.name,
          er.durchlauf ?? '',
          zeitpunktText(er.zeitpunkt),
          er.kontaktName,
          er.an,
          er.betreff,
          er.anlass ? EMAIL_ANLASS_LABEL[er.anlass] : '',
          WEG_LABEL[er.weg] ?? er.weg,
        ]),
    ],
  };

  const protokoll: Blatt = {
    name: 'Protokoll',
    fixierteZeilen: 1,
    zeilen: [
      ['Zeitpunkt', 'Bearbeiter', 'Schritt', 'Eintrag'],
      ...(run.protokoll ?? []).map((p): Zelle[] => [
        zeitpunktText(p.zeitpunkt),
        p.bearbeiter,
        p.stepId ? (run.steps.find((s) => s.id === p.stepId)?.name ?? '') : '',
        p.text,
      ]),
    ],
  };

  return [ausfuehrungen, verzug, erinnerungen, protokoll];
}

/* ------------------------------------------------------------------ */
/* PDF                                                                 */
/* ------------------------------------------------------------------ */

/** Kapitel der PDF-Fassung, im Dialog vor der Ausgabe einzeln wählbar. Kopf und Fuß stehen immer darin. */
export type NachweisKapitel = 'uebersicht' | 'verzug' | 'nacharbeit' | 'basis' | 'ausfuehrungen' | 'erinnerungen' | 'protokoll';

const ALLE_KAPITEL: NachweisKapitel[] = ['uebersicht', 'verzug', 'nacharbeit', 'basis', 'ausfuehrungen', 'erinnerungen', 'protokoll'];

/** Zuletzt abgewählte Kapitel – gelten für die nächste Ausgabe, solange die Seite offen ist. */
let abgewaehlt = new Set<NachweisKapitel>();

const nacharbeitVon = (nw: Terminnachweis) =>
  nw.ausfuehrungen.filter((a) => a.antwortNacharbeit && (a.zustand === 'erledigt' || a.zustand === 'uebersprungen'));
const erinnerungenVon = (run: PlanRun) =>
  run.steps
    .flatMap((s) => (s.erinnerungen ?? []).map((er) => ({ s, er })))
    .sort((x, y) => x.er.zeitpunkt.localeCompare(y.er.zeitpunkt));

/** „Nachweis als PDF“: Kapitel ankreuzen, dann den Druckdialog öffnen. */
function NachweisPdfDialog({
  project,
  run,
  doc,
  nw,
  dateiname,
  alleVorgabe,
  onClose,
}: {
  project: { name: string; nummer?: string };
  run: PlanRun;
  doc: PlanDocument | undefined;
  nw: Terminnachweis;
  dateiname: string;
  /** Aufgefangene Posten und Zeitgewinne – vorgewählt, wenn sie in der Karte aufgeklappt sind. */
  alleVorgabe: boolean;
  onClose: () => void;
}) {
  const toast = useToast();
  const gruppen = nw.ausfuehrungen.filter((a) => nw.posten.some((p) => p.schluessel === a.schluessel));
  const wichtig = gruppen.filter((a) =>
    nw.posten.some((p) => p.schluessel === a.schluessel && p.art !== 'zeitgewinn' && p.gezaehlt > 0),
  );
  const anzahl: Partial<Record<NachweisKapitel, number>> = {
    nacharbeit: nacharbeitVon(nw).length,
    ausfuehrungen: nw.ausfuehrungen.length,
    erinnerungen: erinnerungenVon(run).length,
    protokoll: (run.protokoll ?? []).length,
  };
  // Leere Kapitel sind nicht wählbar
  const verfuegbar = ALLE_KAPITEL.filter((k) => anzahl[k] === undefined || anzahl[k]! > 0);
  const [wahl, setWahl] = useState<Set<NachweisKapitel>>(() => new Set(verfuegbar.filter((k) => !abgewaehlt.has(k))));
  const [alle, setAlle] = useState(alleVorgabe);
  const [logo, setLogo] = useState('');
  useEffect(() => {
    let aktiv = true;
    void bildAlsDatenUrl(DRUCK_LOGO).then((url) => aktiv && setLogo(url));
    return () => {
      aktiv = false;
    };
  }, []);

  const KAPITEL: { id: NachweisKapitel; label: string; hinweis: string }[] = [
    { id: 'uebersicht', label: 'Übersicht', hinweis: 'Geplantes Ende, Ende, Gesamtverzug, Verzug je Seite, Kalender geändert und Hinweise' },
    { id: 'verzug', label: 'Verzug je Ausführung', hinweis: 'Posten mit Seiten und Tagen' },
    { id: 'nacharbeit', label: 'Ursache der Nacharbeit', hinweis: 'Seite je Entscheidung' },
    { id: 'basis', label: 'Basisplan', hinweis: 'Festgelegt am, Beginn, geplantes Ende' },
    { id: 'ausfuehrungen', label: 'Ausführungen', hinweis: 'Tabelle aller Schritte und Durchläufe' },
    { id: 'erinnerungen', label: 'Erinnerungen', hinweis: 'Versandte Erinnerungen' },
    { id: 'protokoll', label: 'Protokoll', hinweis: 'Änderungsprotokoll des Planlaufs' },
  ];

  const umschalten = (k: NachweisKapitel) =>
    setWahl((alt) => {
      const neu = new Set(alt);
      if (neu.has(k)) neu.delete(k);
      else neu.add(k);
      return neu;
    });

  const drucken = () => {
    abgewaehlt = new Set(verfuegbar.filter((k) => !wahl.has(k)));
    druckeHtml(dateiname, nachweisHtml(project, run, doc, nw, { kapitel: wahl, alle, logo }), NACHWEIS_STIL, {
      titelAlsDateiname: true,
    });
    toast('Druckdialog geöffnet – dort „Als PDF sichern“ wählen.');
    onClose();
  };

  const haken = { width: 15, height: 15, accentColor: 'var(--accent)', flex: 'none' } as const;

  return (
    <Modal
      titel="Terminnachweis als PDF"
      sub={run.name}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Abbrechen
          </button>
          <button type="button" className="btn btn-primary" onClick={drucken} disabled={wahl.size === 0}>
            <Icon name="export" size={14} /> PDF erstellen
          </button>
        </>
      }
    >
      <div className="stack" style={{ gap: 12 }}>
        <p className="small muted" style={{ margin: 0 }}>
          Welche Kapitel soll die PDF enthalten? Der Kopf mit Projekt, Stand, Basisplan, Ende und Gesamtverzug steht immer darin.
        </p>
        <div className="card">
          {KAPITEL.filter((k) => verfuegbar.includes(k.id)).map((k) => (
            <div key={k.id}>
              <label className="list-row clickable" style={{ cursor: 'pointer' }}>
                <input type="checkbox" checked={wahl.has(k.id)} onChange={() => umschalten(k.id)} style={haken} />
                <span style={{ flex: 1, minWidth: 0 }}>
                  <strong>{k.label}</strong>
                  {anzahl[k.id] !== undefined ? <span className="small tertiary"> · {anzahl[k.id]}</span> : null}
                  <span className="small tertiary" style={{ display: 'block' }}>
                    {k.hinweis}
                  </span>
                </span>
              </label>
              {k.id === 'verzug' && wahl.has('verzug') && gruppen.length > wichtig.length ? (
                <label className="list-row clickable" style={{ cursor: 'pointer', paddingLeft: 46 }}>
                  <input type="checkbox" checked={alle} onChange={() => setAlle((a) => !a)} style={haken} />
                  <span className="small" style={{ flex: 1, minWidth: 0 }}>
                    Auch aufgefangene Posten und Zeitgewinne ({gruppen.length - wichtig.length})
                  </span>
                </label>
              ) : null}
            </div>
          ))}
        </div>
      </div>
    </Modal>
  );
}

/**
 * Gestaltung der PDF-Fassung: die des Exports der Planläufe (`EXPORT_STIL`,
 * Badges in den Farben der Oberfläche) und dazu Kennzahlen und Zeilen wie in
 * der Karte „Terminnachweis“. Ein Dokument mit fester, heller Gestaltung.
 */
export const NACHWEIS_STIL = `${EXPORT_STIL}
  @page { margin-top: 18mm; }
  .badge.purple { background: rgba(155,81,224,.14); color: #7b3fb8; }
  h2.abschnitt { font-size: 11pt; margin: 6mm 0 2mm; page-break-after: avoid; break-after: avoid; }
  .kennzahlen { display: grid; grid-template-columns: repeat(auto-fit, minmax(32mm, 1fr)); gap: 3mm 5mm;
    padding: 3mm 0 1mm; }
  .kennzahl { display: flex; flex-direction: column; gap: .6mm; }
  .kennzahl-label { font-size: 8pt; color: #8e8e93; }
  .kennzahl-wert { font-size: 14pt; font-weight: 600; letter-spacing: -0.02em; font-variant-numeric: tabular-nums; }
  .kennzahl.rot .kennzahl-wert { color: #c9261c; }
  .kennzahl.orange .kennzahl-wert { color: #b26a00; }
  .kennzahl.gruen .kennzahl-wert { color: #1f7a37; }
  .hinweise { margin: 3mm 0 0; padding: 2.5mm 3.5mm; border-radius: 3mm; background: rgba(255,149,0,.1); color: #8a5300; }
  .posten { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 1.5mm 5mm; padding: 2.5mm 0;
    border-bottom: 1px solid rgba(0,0,0,.08); break-inside: avoid; page-break-inside: avoid; }
  .posten:last-child { border-bottom: none; }
  .posten-text { display: flex; flex-direction: column; gap: .8mm; color: #3a3a3c; }
  .posten-text .name { display: flex; flex-wrap: wrap; align-items: center; gap: 1.5mm; color: #1d1d1f; }
  .seiten { display: flex; flex-wrap: wrap; gap: 1.2mm; justify-content: flex-end; align-items: flex-start; }
  .aufgefangen { color: #8e8e93; text-decoration: line-through; }
  .frueher { color: #1f7a37; }
  table.tabelle { font-size: 8pt; }
  table.tabelle th { font-size: 7.5pt; font-weight: 600; color: #8e8e93; text-transform: none; letter-spacing: 0;
    border-bottom: 1px solid rgba(0,0,0,.12); padding: 1.5mm 2mm; white-space: nowrap; }
  table.tabelle td { padding: 1.5mm 2mm; border-bottom: 1px solid rgba(0,0,0,.08); vertical-align: top; }
  table.tabelle td.zahl { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
  table.tabelle td.schritt { min-width: 34mm; }
  table.tabelle td.person { min-width: 24mm; }
  tr.prognose td { color: #8e8e93; }
`;

const badgeHtml = (text: string, ton = '') => `<span class="badge ${ton}">${html(text)}</span>`;
const datumHtml = (iso: string | null | undefined) => (iso ? formatDate(iso) : '–');

/** Eine Posten-Zeile wie `PostenZeile` in der Karte. */
function postenHtml(p: NachweisPosten): string {
  const aufgefangen = p.art !== 'zeitgewinn' && p.gezaehlt < p.tage;
  const label = POSTEN_ART_LABEL[p.art];
  const tage =
    p.art === 'zeitgewinn'
      ? `<span class="frueher">${html(tageText(p.tage))} gewonnen</span>`
      : aufgefangen && p.gezaehlt === 0
        ? `<span class="aufgefangen">${html(tageText(p.tage))}</span>`
        : `<b>${html(tageText(p.gezaehlt))}</b>`;
  return `<span>${html(p.text.startsWith(label) ? p.text : `${label}: ${p.text}`)} – ${tage}${
    aufgefangen && p.gezaehlt > 0 ? html(` (von ${p.tage}, Rest durch Puffer aufgefangen)`) : ''
  }${aufgefangen && p.gezaehlt === 0 ? ' (durch Puffer aufgefangen)' : ''}${html(seitenZusatz(p))}</span>`;
}

/**
 * Der Terminnachweis als HTML für den Druckdialog – oben wie die Karte
 * (Kennzahlen, Verzug je Ausführung, Ursache der Nacharbeit, Basisplan),
 * darunter die Tabellen der Excel-Fassung (Ausführungen, Erinnerungen,
 * Protokoll). `kapitel`: die gewählten (ohne Angabe alle); `alle`: auch
 * aufgefangene Posten und Zeitgewinne; `logo`: Logo oben rechts auf jeder
 * Seite als `data:`-Adresse (`bildAlsDatenUrl(DRUCK_LOGO)`).
 */
export function nachweisHtml(
  project: { name: string; nummer?: string },
  run: PlanRun,
  doc: PlanDocument | undefined,
  nw: Terminnachweis,
  { kapitel, alle = false, logo = '' }: { kapitel?: Set<NachweisKapitel>; alle?: boolean; logo?: string } = {},
): string {
  const mit = (k: NachweisKapitel) => !kapitel || kapitel.has(k);
  const e = AT;
  const kennzahl = (label: string, wert: string, ton = '') =>
    `<div class="kennzahl ${ton}"><span class="kennzahl-label">${html(label)}</span><span class="kennzahl-wert">${html(wert)}</span></div>`;

  // Der Kopf steht immer darin: Plan, Basis und Ende – auch ohne das Kapitel „Übersicht“
  const basisZeile = run.basis
    ? `Basisplan vom ${formatDate(run.basis.festgelegtAm.slice(0, 10))} · geplantes Ende ${datumHtml(nw.basisEnde)}`
    : 'Ohne Basisplan';
  const kopf = `<div class="kopf">
    <h1>Terminnachweis · ${html(run.name)}</h1>
    <div class="meta">${html([project.nummer, project.name].filter(Boolean).join(' · '))}${
      doc ? ` · ${html([doc.nummer, doc.titel].filter(Boolean).join(' · '))}` : ''
    } · Stand: ${formatDate(today())}</div>
    <div class="meta">${html(
      `${basisZeile} · ${nw.endeIstPrognose ? 'Ende voraussichtlich' : 'Ende'} ${datumHtml(nw.ende)}${
        nw.gesamtverzug === null ? '' : ` · Gesamtverzug ${nw.gesamtverzug} ${e}`
      }`,
    )}</div>
  </div>`;

  const summen = `<div class="kennzahlen">${[
    kennzahl('Geplantes Ende (Basis)', datumHtml(nw.basisEnde)),
    kennzahl(nw.endeIstPrognose ? 'Ende voraussichtlich' : 'Ende', datumHtml(nw.ende)),
    kennzahl(
      'Gesamtverzug',
      nw.gesamtverzug === null ? '–' : `${nw.gesamtverzug} ${e}`,
      nw.gesamtverzug !== null && nw.gesamtverzug > 0 ? 'rot' : nw.gesamtverzug !== null && nw.gesamtverzug < 0 ? 'gruen' : '',
    ),
    ...SEITEN.map((s) => kennzahl(SEITE_LABEL[s], `${nw.summen[s]} ${e}`)),
    nw.seiteFehlt > 0 ? kennzahl('Seite fehlt', `${nw.seiteFehlt} ${e}`, 'orange') : '',
    nw.zeitgewinn > 0 ? kennzahl('Zeitgewinn', `−${nw.zeitgewinn} ${e}`, 'gruen') : '',
    nw.kalender ? kennzahl('Kalender geändert', kalenderWert(nw.kalender)) : '',
    nw.nichtErklaert ? kennzahl('Nicht erklärt', `${nw.nichtErklaert} ${e}`, 'orange') : '',
  ].join('')}</div>${
    nw.warnungen.length > 0 ? `<div class="hinweise">${nw.warnungen.map((w) => `<div>${html(w)}</div>`).join('')}</div>` : ''
  }`;

  // Verzug je Ausführung – dieselbe Auswahl wie in der Karte
  const gruppen = nw.ausfuehrungen
    .map((a) => ({ a, posten: nw.posten.filter((p) => p.schluessel === a.schluessel) }))
    .filter((g) => g.posten.length > 0);
  const sichtbar = alle ? gruppen : gruppen.filter((g) => g.posten.some((p) => p.art !== 'zeitgewinn' && p.gezaehlt > 0));
  // „Kalender geändert“ für den Lauf als Ganzes – keiner Ausführung zugeordnet, keiner Seite zugerechnet
  const kalenderZeile = nw.kalenderLauf
    ? `<div class="posten"><div class="posten-text"><strong>${html(POSTEN_ART_LABEL.kalender)}</strong><span>${html(
        kalenderLaufText(nw),
      )} – <b>${html(nw.kalenderLauf < 0 ? `${tageText(-nw.kalenderLauf)} früher` : tageText(nw.kalenderLauf))}</b></span></div><div class="seiten">${badgeHtml(
        `keiner Seite ${kalenderWert(nw.kalenderLauf)}`,
      )}</div></div>`
    : '';
  const verzug =
    sichtbar.length === 0 && !kalenderZeile
      ? '<p class="grau">Kein Verzug – der Planlauf liegt im Basisplan.</p>'
      : kalenderZeile +
        sichtbar
          .map(({ a, posten }) => {
            const seiten = nw.verteilung
              .filter((v) => v.schluessel === a.schluessel)
              .map((v) =>
                v.seite
                  ? badgeHtml(`${SEITE_LABEL[v.seite]} ${v.tage} ${e}${v.hand ? ' · von Hand' : ''}`, v.hand ? 'blue' : '')
                  : badgeHtml(`Seite fehlt ${v.tage} ${e}`, 'gelb'),
              )
              .join('');
            return `<div class="posten"><div class="posten-text">
              <span class="name"><strong>${html(ausfuehrungsName(a))}</strong>${
                a.art !== 'regel' ? badgeHtml(AUSFUEHRUNGS_ART_LABEL[a.art], a.art === 'nacharbeit' ? 'purple' : 'orange') : ''
              }${a.zustand === 'prognose' || a.zustand === 'laufend' ? badgeHtml('voraussichtlich') : ''}</span>
              ${posten.map((p) => postenHtml(p)).join('')}
              ${
                a.ausloeser
                  ? `<span>ausgelöst durch „${html(a.ausloeser.name)}“${a.ausloeser.antwort ? ` (Antwort „${html(a.ausloeser.antwort)}“)` : ''}</span>`
                  : ''
              }
            </div><div class="seiten">${seiten}</div></div>`;
          })
          .join('');

  const nacharbeit = nacharbeitVon(nw);
  const ursache =
    nacharbeit.length === 0
      ? ''
      : `<h2 class="abschnitt">Ursache der Nacharbeit</h2>${nacharbeit
          .map(
            (a) => `<div class="posten"><div class="posten-text"><strong>${html(ausfuehrungsName(a))}</strong><span>Antwort „${html(
              a.antwort ?? '–',
            )}“${a.ist ? ` am ${formatDate(a.ist)}` : ''}</span></div><div class="seiten">${
              a.nacharbeitSeite ? badgeHtml(SEITE_LABEL[a.nacharbeitSeite]) : badgeHtml('nicht festgelegt', 'gelb')
            }</div></div>`,
          )
          .join('')}`;

  const basis = `<h2 class="abschnitt">Basisplan</h2><p class="mittel">${
    run.basis
      ? html(
          `Festgelegt am ${zeitpunktText(run.basis.festgelegtAm)} (${run.basis.grund || 'ohne Grund'}) · Beginn ${formatDate(
            run.basis.anker,
          )} · geplantes Ende ${formatDate(run.basis.planEnde)} · Fristen in ${run.basis.arbeitstage ? 'Arbeitstagen' : 'Kalendertagen'}`,
        )
      : 'Für diesen Planlauf ist noch kein Basisplan festgelegt.'
  }</p>`;

  const ausfuehrungen = `<h2 class="abschnitt">Ausführungen</h2><table class="tabelle"><thead><tr>
    <th>Schritt</th><th title="Durchlauf">Dl.</th><th>Art</th><th>Zustand</th><th>Funktion</th><th>Person</th><th>Seite</th>
    <th>Eingang</th><th>Frist (${e})</th><th>Basis (${e})</th><th>Soll</th><th>Ist bzw. voraussichtlich</th>
    <th>Dauer (${e})</th><th>Abweichung (${e})</th><th>Antwort</th></tr></thead><tbody>${nw.ausfuehrungen
    .map(
      (a) => `<tr${a.zustand === 'prognose' ? ' class="prognose"' : ''}>
        <td class="schritt">${html(a.name)}</td><td class="zahl">${a.durchlauf}</td><td>${html(AUSFUEHRUNGS_ART_LABEL[a.art])}</td>
        <td>${html(ZUSTAND_LABEL[a.zustand])}</td><td>${html(a.roleName)}</td><td class="person">${html(a.kontaktName || '–')}</td>
        <td>${a.seite ? html(SEITE_LABEL[a.seite]) : badgeHtml('Seite fehlt', 'gelb')}</td>
        <td class="zahl">${datumHtml(a.eingang)}${a.eingangGeschaetzt ? ' <span class="grau">(geschätzt)</span>' : ''}</td>
        <td class="zahl">${a.frist}</td><td class="zahl">${a.basisFrist ?? '–'}</td>
        <td class="zahl">${datumHtml(a.soll)}${a.sollManuell ? ' <span class="grau">(von Hand)</span>' : ''}</td>
        <td class="zahl">${datumHtml(a.ist)}</td><td class="zahl">${a.dauer ?? '–'}</td>
        <td class="zahl${a.abweichung > 0 ? ' ueberfaellig' : a.abweichung < 0 ? ' erledigt' : ''}">${a.abweichung}</td>
        <td>${html(a.antwort ?? '')}</td></tr>`,
    )
    .join('')}</tbody></table>`;

  const erinnerungenListe = erinnerungenVon(run);
  const erinnerungen =
    erinnerungenListe.length === 0
      ? ''
      : `<h2 class="abschnitt">Erinnerungen</h2><table class="tabelle"><thead><tr><th>Schritt</th><th title="Durchlauf">Dl.</th>
        <th>Zeitpunkt</th><th>Person</th><th>An</th><th>Betreff</th><th>Anlass</th><th>Weg</th></tr></thead><tbody>${erinnerungenListe
          .map(
            ({ s, er }) => `<tr><td>${html(s.name)}</td><td class="zahl">${er.durchlauf ?? ''}</td><td>${html(
              zeitpunktText(er.zeitpunkt),
            )}</td><td>${html(er.kontaktName)}</td><td>${html(er.an)}</td><td>${html(er.betreff)}</td><td>${html(
              er.anlass ? EMAIL_ANLASS_LABEL[er.anlass] : '',
            )}</td><td>${html(WEG_LABEL[er.weg] ?? er.weg)}</td></tr>`,
          )
          .join('')}</tbody></table>`;

  const protokollListe = run.protokoll ?? [];
  const protokoll =
    protokollListe.length === 0
      ? ''
      : `<h2 class="abschnitt">Protokoll</h2><table class="tabelle"><thead><tr><th>Zeitpunkt</th><th>Bearbeiter</th>
        <th>Schritt</th><th>Eintrag</th></tr></thead><tbody>${protokollListe
          .map(
            (p) => `<tr><td style="white-space:nowrap">${html(zeitpunktText(p.zeitpunkt))}</td><td>${html(p.bearbeiter)}</td><td>${html(
              p.stepId ? (run.steps.find((s) => s.id === p.stepId)?.name ?? '') : '',
            )}</td><td>${html(p.text)}</td></tr>`,
          )
          .join('')}</tbody></table>`;

  const fuss = `<p class="fuss">Erzeugt mit KaPlan am ${formatDate(today())}. Verzug gegenüber dem Basisplan in Arbeitstagen; Termine künftiger Schritte sind voraussichtlich (grau).${
    alle || !mit('verzug') ? '' : ' Verzug je Ausführung ohne durch Puffer aufgefangene Posten und Zeitgewinne.'
  }</p>`;

  return [
    logo ? `<style>${logoImSeitenrand(logo)}</style>` : '',
    kopf,
    mit('uebersicht') ? summen : '',
    mit('verzug') ? `<h2 class="abschnitt">Verzug je Ausführung</h2>${verzug}` : '',
    mit('nacharbeit') ? ursache : '',
    mit('basis') ? basis : '',
    mit('ausfuehrungen') ? ausfuehrungen : '',
    mit('erinnerungen') ? erinnerungen : '',
    mit('protokoll') ? protokoll : '',
    fuss,
  ].join('');
}
