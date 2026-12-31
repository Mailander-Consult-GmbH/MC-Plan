/**
 * Dialog „Prüfbericht erstellen“ an einem Schritt „Formale Prüfung“ im Planlauf
 * (`pruefberichtMoeglich`) – freiwillig und unabhängig vom Schritt: Er erledigt
 * nichts, wählt keine Antwort und speichert den Bericht nicht; am Schritt merkt
 * sich KaPlan nur den Tag, an dem das PDF entstand („Prüfbericht erstellt am …“,
 * `pruefberichtVermerken`). Je Prüfpunkt „erfüllt“,
 * „nicht erfüllt“ oder „übersprungen“ (Vorgabe: erfüllt), bei mehreren
 * Unterlagen je Unterlage „in Ordnung“ oder „mangelhaft“; oben steht, ob die
 * Unterlagen danach formal in Ordnung sind. Sind Prüfpunkte nicht erfüllt, aber
 * keine von mehreren Unterlagen mangelhaft (`maengelOhneUnterlage`), steht das
 * auch im Fuß neben „PDF erstellen“, mit dem Weg zur Liste („Unterlagen
 * zeigen“) – ein Hinweis, keine Sperre: Ein Mangel kann die Einreichung als
 * Ganzes betreffen. „PDF erstellen“ öffnet den
 * Druckdialog (`pruefberichtDrucken`); der Dialog bleibt offen, damit nach
 * einem abgebrochenen Druck nichts neu einzugeben ist. Weil der Bericht
 * nirgends gespeichert wird, fragt das Schließen nach („Änderungen
 * verwerfen?“), wenn seit dem Öffnen bzw. dem letzten „PDF erstellen“ etwas
 * geändert ist (useVerwerfenFrage).
 */
import { useRef, useState } from 'react';
import { formatDate, today } from '../../../shared/dates';
import { zuAbschnitt } from '../../../shared/fokus';
import { DRUCK_LOGO, bildAlsDatenUrl, druckeHtml } from '../../../shared/print';
import { useToast } from '../../../shared/toast';
import { Callout, Field, Modal, Segmented, TextArea, TextInput } from '../../../shared/ui';
import {
  PRUEFBERICHT_STIL,
  PRUEFPUNKTE,
  PRUEFPUNKT_ERGEBNIS_LABEL,
  PRUEFPUNKT_GRUPPEN,
  eintragDesLaufs,
  inOrdnung,
  maengelOhneUnterlage,
  pruefberichtDateiname,
  pruefberichtHtml,
  pruefberichtVorbelegen,
  pruefpunktNummer,
  pruefpunktZahlen,
  punktVon,
} from '../domain/pruefbericht';
import type { Pruefbericht, PruefpunktEintrag, PruefpunktErgebnis } from '../domain/pruefbericht';
import type { AppData, PlanRun, RunStep } from '../domain/types';
import { useStore } from '../store/store';
import { useAusgangsstand, useVerwerfenFrage } from './Verwerfen';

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

const URTEILE: { value: 'ok' | 'mangelhaft'; label: string }[] = [
  { value: 'ok', label: 'in Ordnung' },
  { value: 'mangelhaft', label: 'mangelhaft' },
];

/** Was den Bericht „nicht in Ordnung“ macht: „1 Prüfpunkt nicht erfüllt, 2 Unterlagen mangelhaft“. */
function maengelText(punkte: number, unterlagen: number): string {
  return [
    punkte === 1 ? '1 Prüfpunkt nicht erfüllt' : punkte > 1 ? `${punkte} Prüfpunkte nicht erfüllt` : '',
    unterlagen === 1 ? '1 Unterlage mangelhaft' : unterlagen > 1 ? `${unterlagen} Unterlagen mangelhaft` : '',
  ]
    .filter(Boolean)
    .join(', ');
}

export function PruefberichtDialog({ run, step, onClose }: { run: PlanRun; step: RunStep; onClose: () => void }) {
  const { data, pruefberichtVermerken } = useStore();
  const toast = useToast();
  const heute = today();
  const [bericht, setBericht] = useState<Pruefbericht>(() =>
    pruefberichtVorbelegen(data, run, step, { heute, bearbeiter: data.bearbeiter?.name ?? '' }),
  );
  const { geaendert, festhalten } = useAusgangsstand(bericht);
  const verwerfen = useVerwerfenFrage({
    geaendert,
    text: 'Der Prüfbericht wird nicht gespeichert – die Angaben seit dem Öffnen bzw. dem letzten PDF gehen verloren.',
    onClose,
  });
  const doc = eintragDesLaufs(data, run);
  const index = run.index || doc?.index || '';
  const ok = inOrdnung(bericht);
  const zahlen = pruefpunktZahlen(bericht);
  const mehrereUnterlagen = bericht.unterlagen.length > 1;
  const mangelhaft = bericht.unterlagen.filter((u) => u.mangelhaft).length;
  const ohneUnterlage = maengelOhneUnterlage(bericht);
  const unterlagenListe = useRef<HTMLElement>(null);
  const datumGueltig = /^\d{4}-\d{2}-\d{2}$/.test(bericht.datum);
  const vorEingang = datumGueltig && Boolean(bericht.eingang) && bericht.datum < (bericht.eingang ?? '');

  const setze = (patch: Partial<Pruefbericht>) => setBericht((alt) => ({ ...alt, ...patch }));
  const setzePunkt = (id: string, patch: Partial<PruefpunktEintrag>) =>
    setBericht((alt) => ({ ...alt, punkte: { ...alt.punkte, [id]: { ...punktVon(alt, id), ...patch } } }));
  const setzeUrteil = (i: number, mangelhaft: boolean) =>
    setBericht((alt) => ({ ...alt, unterlagen: alt.unterlagen.map((u, k) => (k === i ? { ...u, mangelhaft } : u)) }));

  const drucken = () => {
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
      hinweis: bericht.hinweis.trim(),
      punkte: Object.fromEntries(
        PRUEFPUNKTE.map((p) => {
          const e = punktVon(bericht, p.id);
          return [p.id, { ...e, bemerkung: e.bemerkung.trim() }];
        }),
      ),
    };
    void pruefberichtDrucken(data, run, sauber);
    // Gespeichert wird nur der Tag, an dem das PDF entstand – nicht der Bericht
    pruefberichtVermerken(run.id, step.id);
    festhalten(bericht);
  };

  return (
    <Modal
      titel="Prüfbericht erstellen"
      sub={`${step.name} · ${[doc?.nummer, index ? `Index ${index}` : ''].filter(Boolean).join(' · ')}`}
      wide
      klickDanebenSchliesst={false}
      onClose={verwerfen.schliessen}
      footer={
        <>
          {/* Der Hinweis an der Liste ist beim Setzen der Prüfpunkte aus dem Bild – hier steht er neben dem Knopf, schmal in
              eigener Zeile. `role="status"` steht schon vorher da, damit Bildschirmleser den Satz beim Erscheinen vorlesen */}
          {mehrereUnterlagen ? (
            <div className={`mr-auto flex flex-wrap items-center gap-x-2 ${ohneUnterlage ? 'max-sm:w-full' : ''}`}>
              <span role="status" className="pll-warnung">
                {ohneUnterlage ? 'Keine Unterlage als mangelhaft markiert.' : ''}
              </span>
              {ohneUnterlage ? (
                <button
                  type="button"
                  className="link-btn py-1 text-[12px] text-marke-text underline underline-offset-2"
                  onClick={() => zuAbschnitt(unterlagenListe.current)}
                >
                  Unterlagen zeigen
                </button>
              ) : null}
            </div>
          ) : null}
          <button type="button" className="btn" onClick={verwerfen.schliessen}>
            Schließen
          </button>
          <button type="button" className="btn btn-primary" onClick={drucken}>
            PDF erstellen
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Callout ton={ok ? '' : 'warn'} icon={ok ? '✓' : '!'} role="status">
          <b>{ok ? 'Formal in Ordnung' : `Formal nicht in Ordnung – ${maengelText(zahlen.nicht_erfuellt, mangelhaft)}`}</b>
          {' – der Bericht entsteht nur als PDF und ändert nichts am Ablauf; am Schritt steht danach nur der Tag, an dem er erstellt wurde.'}
        </Callout>

        <div className="form-grid">
          <Field label="Geprüft am" hint="Tag der Prüfung – höchstens heute">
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
          </p>
        </div>

        {/* Mehrere Unterlagen (Planverzeichnis mit Plänen): je Unterlage ein Urteil */}
        {mehrereUnterlagen ? (
          <section ref={unterlagenListe} aria-label="Eingereichte Unterlagen" className="scroll-mt-4">
            <h3 className="mb-1 text-[13px] font-semibold text-tinte">Eingereichte Unterlagen</h3>
            {bericht.unterlagen.map((u, i) => (
              <div
                key={`${u.nummer}-${i}`}
                role="group"
                aria-label={u.nummer}
                className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 border-t border-linie py-2"
              >
                <span className={`min-w-0 ${u.mangelhaft ? 'text-rot-text' : ''}`}>
                  <b className="font-semibold">{u.nummer}</b>
                  {u.index ? ` · Index ${u.index}` : ''}
                  {u.titel ? <span className="text-zweitrangig"> · {u.titel}</span> : null}
                </span>
                <Segmented
                  value={u.mangelhaft ? 'mangelhaft' : 'ok'}
                  onChange={(v) => setzeUrteil(i, v === 'mangelhaft')}
                  options={URTEILE}
                />
              </div>
            ))}
            {ohneUnterlage ? (
              <p className="pll-warnung mt-1">Prüfpunkte sind nicht erfüllt – bitte die mangelhaften Unterlagen markieren.</p>
            ) : null}
          </section>
        ) : null}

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
                  </div>
                );
              })}
            </div>
          ))}
        </section>

        <div className="form-grid">
          {ok ? null : (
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
      {verwerfen.frage}
    </Modal>
  );
}
