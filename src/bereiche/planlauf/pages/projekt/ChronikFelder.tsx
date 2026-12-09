/**
 * Felder des Umfangs „Chronik“ im Dialog „Planläufe exportieren“
 * (ExportDialog): Zeitraum („Letzte Woche“, „Letzter Monat“ oder frei
 * „Von–bis“), Planpaket, Gewerk und Art, darunter, was die Chronik mit dieser
 * Wahl enthält. Die Chronik selbst bildet domain/chronik.ts; die Wahl ist
 * Zustand des Dialogs.
 */
import { today, type ISODate } from '../../../../shared/dates';
import { Callout, Field, Segmented, Select, TextInput } from '../../../../shared/ui';
import { useStore } from '../../store/store';
import {
  CHRONIK_ARTEN,
  OHNE_PAKET,
  chronikAuswahl,
  chronikSumme,
  chronikZeitraum,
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
}

/** Vorgabe: die letzte Woche, alle Planpakete, Gewerke und Arten. */
export function chronikVorgabe(heute: ISODate = today()): ChronikWahl {
  const z = chronikZeitraum('woche', heute);
  return { zeitraum: 'woche', ...z, filter: { paketId: '', gewerk: '', arten: CHRONIK_ARTEN.map((a) => a.id) } };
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
  /** Die Chronik zur Wahl; null ohne gültigen Zeitraum. */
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
        chronik.ereignisse.length > 0 ? (
          <Callout icon="i">
            {`${chronik.ereignisse.length} ${chronik.ereignisse.length === 1 ? 'Ereignis' : 'Ereignisse'} im Zeitraum: ${chronikSumme(chronik)}.`}
          </Callout>
        ) : (
          <Callout icon="!" ton="warn">
            Im gewählten Zeitraum ist in den Planläufen nichts geschehen, das zu dieser Auswahl passt – es gibt nichts zu exportieren.
          </Callout>
        )
      ) : null}
    </>
  );
}
