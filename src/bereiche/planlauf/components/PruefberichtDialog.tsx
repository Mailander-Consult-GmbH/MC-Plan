/**
 * Dialog „Prüfbericht erstellen“ – die dritte Möglichkeit neben „Ja“ und „Nein“
 * an einer Entscheidung „Formale Prüfung“ (`pruefberichtMoeglich`, am Haken
 * und im Planlauf). Je Prüfpunkt „erfüllt“, „nicht erfüllt“ oder
 * „übersprungen“ (Vorgabe: erfüllt); die Antwort des Schritts folgt daraus
 * (`antwortFuerBericht`) und steht oben, solange man ausfüllt. „… erledigen und
 * drucken“ erledigt den Schritt mit dieser Antwort, dem Tag der Prüfung als Ist
 * und dem Bericht (`useSchrittStatus`, ein `mutate`) und öffnet danach den
 * Druckdialog für die PDF (`pruefberichtDrucken`).
 */
import { useState } from 'react';
import { formatDate, today, type ISODate } from '../../../shared/dates';
import { DRUCK_LOGO, bildAlsDatenUrl, druckeHtml } from '../../../shared/print';
import { useToast } from '../../../shared/toast';
import { Callout, Field, Modal, Segmented, TextArea, TextInput } from '../../../shared/ui';
import {
  PRUEFBERICHT_STIL,
  PRUEFPUNKTE,
  PRUEFPUNKT_ERGEBNIS_LABEL,
  PRUEFPUNKT_GRUPPEN,
  antwortFuerBericht,
  eintragDesLaufs,
  inOrdnung,
  pruefberichtDateiname,
  pruefberichtHtml,
  pruefberichtVorbelegen,
  pruefpunktNummer,
  pruefpunktZahlen,
  punktVon,
} from '../domain/pruefbericht';
import type { Antwort, AppData, ID, PlanRun, Pruefbericht, PruefpunktEintrag, PruefpunktErgebnis, RunStep } from '../domain/types';
import { newId, useStore } from '../store/store';

/** Öffnet den Druckdialog für die PDF eines Prüfberichts (Logo oben rechts, Dateiname aus `pruefberichtDateiname`). */
export async function pruefberichtDrucken(data: AppData, run: PlanRun, bericht: Pruefbericht): Promise<void> {
  const logo = await bildAlsDatenUrl(DRUCK_LOGO);
  druckeHtml(
    pruefberichtDateiname(run, eintragDesLaufs(data, run), bericht),
    pruefberichtHtml(data, run, bericht, { logo }),
    PRUEFBERICHT_STIL,
    { titelAlsDateiname: true },
  );
}

const ERGEBNISSE: { value: PruefpunktErgebnis; label: string }[] = (
  ['erfuellt', 'nicht_erfuellt', 'uebersprungen'] as const
).map((value) => ({ value, label: PRUEFPUNKT_ERGEBNIS_LABEL[value] }));

const mangelText = (n: number) => (n === 1 ? '1 Prüfpunkt nicht erfüllt' : `${n} Prüfpunkte nicht erfüllt`);

export function PruefberichtDialog({
  run,
  step,
  istDatum,
  weg,
  onClose,
  onErstellen,
}: {
  run: PlanRun;
  step: RunStep;
  /** Vorgabe für „Geprüft am“ (das Ist des Schritts), sonst heute. */
  istDatum?: ISODate;
  /** Wohin eine Antwort führt, in Worten (`antwortWeg`). */
  weg: (antwort: Antwort) => string;
  onClose: () => void;
  /** Erledigt den Schritt mit dieser Antwort und dem Bericht. */
  onErstellen: (bericht: Pruefbericht, antwortId: ID | undefined) => void;
}) {
  const { data } = useStore();
  const toast = useToast();
  const heute = today();
  const [bericht, setBericht] = useState<Pruefbericht>(() => ({
    ...pruefberichtVorbelegen(data, run, step, { id: newId('pb'), heute, bearbeiter: data.bearbeiter?.name ?? '' }),
    datum: istDatum && istDatum <= heute ? istDatum : heute,
  }));
  const doc = eintragDesLaufs(data, run);
  const index = run.index || doc?.index || '';
  const ok = inOrdnung(bericht);
  const zahlen = pruefpunktZahlen(bericht);
  const antwort = antwortFuerBericht(step, bericht);
  const mehrereUnterlagen = bericht.unterlagen.length > 1;
  const datumGueltig = /^\d{4}-\d{2}-\d{2}$/.test(bericht.datum);
  const vorEingang = datumGueltig && Boolean(bericht.eingang) && bericht.datum < (bericht.eingang ?? '');

  const setze = (patch: Partial<Pruefbericht>) => setBericht((alt) => ({ ...alt, ...patch }));
  const setzePunkt = (id: string, patch: Partial<PruefpunktEintrag>) =>
    setBericht((alt) => ({ ...alt, punkte: { ...alt.punkte, [id]: { ...punktVon(alt, id), ...patch } } }));

  const erstellen = () => {
    if (!datumGueltig) {
      toast('Bitte den Tag der Prüfung angeben.');
      return;
    }
    if (bericht.datum > heute) {
      toast('Der Tag der Prüfung darf nicht in der Zukunft liegen.');
      return;
    }
    const sauber: Pruefbericht = {
      ...bericht,
      von: bericht.von.trim(),
      ort: bericht.ort.trim(),
      planverfasser: bericht.planverfasser.trim(),
      rueckgabeAn: bericht.rueckgabeAn.trim(),
      weitergabeAn: bericht.weitergabeAn.trim(),
      hinweis: bericht.hinweis.trim(),
      // Gespeichert werden alle Punkte; eine Bemerkung ohne Inhalt bleibt leer
      punkte: Object.fromEntries(
        PRUEFPUNKTE.map((p) => {
          const e = punktVon(bericht, p.id);
          return [p.id, { ...e, bemerkung: e.bemerkung.trim(), betrifft: e.ergebnis === 'nicht_erfuellt' ? e.betrifft : [] }];
        }),
      ),
    };
    onClose();
    onErstellen(sauber, antwort?.id);
  };

  return (
    <Modal
      titel="Prüfbericht erstellen"
      sub={`${step.name} · ${[doc?.nummer, index ? `Index ${index}` : ''].filter(Boolean).join(' · ')}`}
      wide
      klickDanebenSchliesst={false}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Abbrechen
          </button>
          <button type="button" className="btn btn-primary" onClick={erstellen}>
            {antwort ? `Mit „${antwort.text}“ erledigen und drucken` : 'Erledigen und drucken'}
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Callout ton={ok ? '' : 'warn'} icon={ok ? '✓' : '!'} role="status">
          <b>{ok ? 'Formal in Ordnung' : `Formal nicht in Ordnung – ${mangelText(zahlen.nicht_erfuellt)}`}</b>
          {antwort ? (
            <>
              {' '}
              – „{step.name}“ wird mit „{antwort.text}“ erledigt ({weg(antwort)}).
            </>
          ) : null}
        </Callout>

        <div className="form-grid">
          <Field label="Geprüft am" hint="Tag der Prüfung – zugleich das Ist des Schritts">
            <TextInput type="date" value={bericht.datum} max={heute} onChange={(v) => setze({ datum: v })} />
          </Field>
          <Field label="Geprüft von">
            <TextInput value={bericht.von} onChange={(v) => setze({ von: v })} />
          </Field>
          <Field label="Planverfasser" hint="Firma · Person">
            <TextInput value={bericht.planverfasser} onChange={(v) => setze({ planverfasser: v })} />
          </Field>
          <Field label="Ort" hint="Für die Unterschrift">
            <TextInput value={bericht.ort} onChange={(v) => setze({ ort: v })} placeholder="z.B. Karlsruhe" />
          </Field>
          {vorEingang ? (
            <span className="pll-warnung full">Der Tag der Prüfung liegt vor dem Eingang ({formatDate(bericht.eingang)}).</span>
          ) : null}
          <p className="full text-[12.5px] text-zweitrangig">
            Eingang PLM: <b className="font-semibold text-tinte">{bericht.eingang ? formatDate(bericht.eingang) : '–'}</b>
            {' · '}
            {bericht.unterlagen.length === 1
              ? '1 Unterlage'
              : `${bericht.unterlagen.length} Unterlagen (${bericht.unterlagen.map((u) => u.nummer).join(', ')})`}
          </p>
        </div>

        <section aria-label="Formale Prüfpunkte" className="flex flex-col gap-4">
          {PRUEFPUNKT_GRUPPEN.map((g) => (
            <div key={g.titel}>
              <h3 className="mb-1 text-[13px] font-semibold text-tinte">{g.titel}</h3>
              {g.punkte.map((p) => {
                const e = punktVon(bericht, p.id);
                const mangel = e.ergebnis === 'nicht_erfuellt';
                return (
                  <div key={p.id} role="group" aria-label={p.text} className="flex flex-col gap-1.5 border-t border-linie py-2">
                    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
                      <span className={mangel ? 'text-rot-text' : ''}>
                        <span className="num mr-1.5 text-gedaempft">{pruefpunktNummer(p.id)}</span>
                        {p.text}
                      </span>
                      <Segmented value={e.ergebnis} onChange={(v) => setzePunkt(p.id, { ergebnis: v })} options={ERGEBNISSE} />
                    </div>
                    {mangel || e.ergebnis === 'uebersprungen' || e.bemerkung ? (
                      <TextInput
                        value={e.bemerkung}
                        onChange={(v) => setzePunkt(p.id, { bemerkung: v })}
                        aria-label={`Bemerkung zu ${pruefpunktNummer(p.id)} ${p.text}`}
                        placeholder={mangel ? 'Was ist nachzubessern?' : 'Bemerkung, etwa warum übersprungen'}
                      />
                    ) : null}
                    {mangel && mehrereUnterlagen ? (
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-zweitrangig">
                        <span>Betrifft:</span>
                        {bericht.unterlagen.map((u) => (
                          <label key={u.nummer} className="inline-flex items-center gap-1">
                            <input
                              type="checkbox"
                              checked={e.betrifft.includes(u.nummer)}
                              onChange={(ev) =>
                                setzePunkt(p.id, {
                                  betrifft: ev.target.checked
                                    ? bericht.unterlagen.map((x) => x.nummer).filter((n) => n === u.nummer || e.betrifft.includes(n))
                                    : e.betrifft.filter((n) => n !== u.nummer),
                                })
                              }
                            />
                            {u.nummer}
                          </label>
                        ))}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          ))}
        </section>

        <div className="form-grid">
          {ok ? (
            <Field label="Weitergabe an" full hint="Nächster Schritt nach „Ja“">
              <TextInput value={bericht.weitergabeAn} onChange={(v) => setze({ weitergabeAn: v })} />
            </Field>
          ) : (
            <>
              <Field label="Erneute Vorlage bis" hint="Freiwillig">
                <TextInput
                  type="date"
                  value={bericht.erneuteVorlageBis ?? ''}
                  min={datumGueltig ? bericht.datum : undefined}
                  onChange={(v) => setze({ erneuteVorlageBis: v || null })}
                />
              </Field>
              <Field label="Rückgabe an">
                <TextInput value={bericht.rueckgabeAn} onChange={(v) => setze({ rueckgabeAn: v })} />
              </Field>
            </>
          )}
          <Field label="Hinweis" full hint="Steht im Bericht unter „Hinweise“ vor den allgemeinen Regeln">
            <TextArea value={bericht.hinweis} onChange={(v) => setze({ hinweis: v })} rows={3} />
          </Field>
        </div>
      </div>
    </Modal>
  );
}
