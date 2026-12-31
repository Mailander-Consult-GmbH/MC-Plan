/**
 * Felder des Umfangs „Chronik“ im Dialog „Planläufe exportieren“
 * (ExportDialog): Zeitraum („Letzte Woche“, „Letzter Monat“ oder frei
 * „Von–bis“), Planpaket, Gewerk und Art, darunter, was die Chronik mit dieser
 * Wahl enthält. Wurden Erledigungen mit einem Ist vor dem Zeitraum erst im
 * Zeitraum erfasst, sagt ein Satz es dort – mit dem Kästchen, ob sie als
 * Nachträge mitgehen. Die Chronik selbst bildet domain/chronik.ts; die Wahl ist
 * Zustand des Dialogs.
 */
import { formatDate, today, type ISODate } from '../../../../shared/dates';
import { Callout, Field, Segmented, Select, TextInput } from '../../../../shared/ui';
import { useStore } from '../../store/store';
import {
  CHRONIK_ARTEN,
  OHNE_PAKET,
  chronikAuswahl,
  chronikSumme,
  chronikZeitraum,
  nachtragSumme,
  zeitraumText,
  type Chronik,
  type ChronikFilter,
  type ChronikSchnellwahl,
  type ChronikZeitraum,
} from '../../domain/chronik';
import type { Project } from '../../domain/types';

export interface ChronikWahl {
  zeitraum: ChronikSchnellwahl | 'frei';
  /** Nur „Von–bis“. */
  von: ISODate;
  bis: ISODate;
  filter: ChronikFilter;
  /** Nachträge zu früheren Zeiträumen aufnehmen, wenn es welche gibt. */
  nachtraege: boolean;
}

/** Vorgabe: die letzte Woche, alle Planpakete, Gewerke und Arten, mit Nachträgen. */
export function chronikVorgabe(heute: ISODate = today()): ChronikWahl {
  const z = chronikZeitraum('woche', heute);
  return { zeitraum: 'woche', ...z, filter: { paketId: '', gewerk: '', arten: CHRONIK_ARTEN.map((a) => a.id) }, nachtraege: true };
}

/** Der gewählte Zeitraum – null, solange „Von–bis“ unvollständig ist oder „Von“ nach „Bis“ liegt. */
export function gewaehlterZeitraum(w: ChronikWahl, heute: ISODate = today()): ChronikZeitraum | null {
  if (w.zeitraum !== 'frei') return chronikZeitraum(w.zeitraum, heute);
  const iso = /^\d{4}-\d{2}-\d{2}$/;
  return iso.test(w.von) && iso.test(w.bis) && w.von <= w.bis ? { von: w.von, bis: w.bis } : null;
}

export function ChronikFelder({
  project,
  wahl,
  onChange,
  chronik,
}: {
  project: Project;
  wahl: ChronikWahl;
  onChange: (w: ChronikWahl) => void;
  /** Die Chronik zur Wahl – mit allen Nachträgen, auch wenn sie nicht mitgehen; null ohne gültigen Zeitraum. */
  chronik: Chronik | null;
}) {
  const { data } = useStore();
  const { pakete, gewerke, ohnePaket } = chronikAuswahl(data, project);
  const zeitraum = gewaehlterZeitraum(wahl);
  const setze = (patch: Partial<ChronikWahl>) => onChange({ ...wahl, ...patch });
  const filtern = (patch: Partial<ChronikFilter>) => onChange({ ...wahl, filter: { ...wahl.filter, ...patch } });
  const artUmschalten = (id: ChronikFilter['arten'][number]) =>
    filtern({
      arten: wahl.filter.arten.includes(id) ? wahl.filter.arten.filter((a) => a !== id) : [...wahl.filter.arten, id],
    });

  const nachtraege = chronik?.nachtraege.length ?? 0;
  /** Nichts im Zeitraum und nichts aufzunehmen – dann sind PDF und Excel gesperrt. */
  const nichts = chronik?.ereignisse.length === 0 && !(wahl.nachtraege && nachtraege > 0);

  return (
    <>
      <Field
        label="Zeitraum"
        hint={
          zeitraum
            ? `Vom ${zeitraumText(zeitraum)} – beide Tage eingeschlossen.`
            : 'Bitte „Von“ und „Bis“ angeben – „Von“ nicht nach „Bis“.'
        }
      >
        <div>
          <Segmented<ChronikWahl['zeitraum']>
            value={wahl.zeitraum}
            // „Von–bis“ beginnt mit dem zuletzt gezeigten Zeitraum
            onChange={(z) => setze(z === 'frei' ? { zeitraum: z, ...(zeitraum ?? {}) } : { zeitraum: z })}
            options={[
              { value: 'woche', label: 'Letzte Woche' },
              { value: 'monat', label: 'Letzter Monat' },
              { value: 'frei', label: 'Von–bis' },
            ]}
          />
        </div>
      </Field>
      {wahl.zeitraum === 'frei' ? (
        <div className="form-grid">
          <Field label="Von">
            <TextInput type="date" value={wahl.von} onChange={(v) => setze({ von: v })} aria-label="Von" />
          </Field>
          <Field label="Bis">
            <TextInput type="date" value={wahl.bis} onChange={(v) => setze({ bis: v })} min={wahl.von || undefined} aria-label="Bis" />
          </Field>
        </div>
      ) : null}
      <div className="form-grid">
        <Field label="Planpaket">
          <Select
            value={wahl.filter.paketId}
            onChange={(v) => filtern({ paketId: v })}
            placeholder="Alle Planpakete"
            options={[
              ...pakete.map((p) => ({ value: p.id, label: p.titel || p.nummer })),
              ...(ohnePaket && pakete.length > 0 ? [{ value: OHNE_PAKET, label: 'Ohne Planpaket' }] : []),
            ]}
          />
        </Field>
        <Field label="Gewerk">
          <Select
            value={wahl.filter.gewerk}
            onChange={(v) => filtern({ gewerk: v })}
            placeholder="Alle Gewerke"
            options={gewerke.map((g) => ({ value: g, label: g }))}
          />
        </Field>
      </div>
      <div className="field">
        <label>Art</label>
        <div className="row wrap" style={{ gap: 14 }} role="group" aria-label="Arten der Chronik">
          {CHRONIK_ARTEN.map((a) => (
            <label key={a.id} className="checkbox">
              <input type="checkbox" checked={wahl.filter.arten.includes(a.id)} onChange={() => artUmschalten(a.id)} />
              {a.label}
            </label>
          ))}
        </div>
      </div>
      {chronik ? (
        <Callout icon={nichts ? '!' : 'i'} ton={nichts ? 'warn' : ''}>
          {chronik.ereignisse.length > 0
            ? `${chronik.ereignisse.length} ${chronik.ereignisse.length === 1 ? 'Ereignis' : 'Ereignisse'} im Zeitraum: ${chronikSumme(chronik)}.`
            : nichts
              ? 'Im gewählten Zeitraum ist in den Planläufen nichts geschehen, das zu dieser Auswahl passt – es gibt nichts zu exportieren.'
              : 'Im gewählten Zeitraum ist in den Planläufen nichts geschehen, das zu dieser Auswahl passt.'}
          {nachtraege > 0 ? (
            <div className="mt-2">
              <p id="chronik-nachtraege">
                {`${nachtraege} ${nachtraege === 1 ? 'Ereignis' : 'Ereignisse'} vor dem ${formatDate(chronik.zeitraum.von)} ${nachtraege === 1 ? 'wurde' : 'wurden'} erst im Zeitraum erfasst: ${nachtragSumme(chronik)}.`}
              </p>
              <label className="checkbox mt-1.5">
                <input
                  type="checkbox"
                  checked={wahl.nachtraege}
                  onChange={() => setze({ nachtraege: !wahl.nachtraege })}
                  aria-describedby="chronik-nachtraege"
                />
                Als Nachträge aufnehmen
              </label>
            </div>
          ) : null}
        </Callout>
      ) : null}
    </>
  );
}
