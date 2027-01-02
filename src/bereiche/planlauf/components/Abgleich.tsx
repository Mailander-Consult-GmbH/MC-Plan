/**
 * „Abgleichen und auswählen“: zeigt die Unterschiede zwischen Bestand und
 * Sicherung als Baum mit Kästchen (domain/abgleich.ts) und übernimmt die
 * gewählten Elemente samt Abhängigkeiten über store.datenAbgleichen.
 *
 * Ein breiter `Modal` (src/shared/ui.tsx) mit Fokus, Tab-Reihenfolge, Escape
 * und Fokus zurück wie jeder Dialog. Er schließt bewusst nicht per Klick auf
 * den Hintergrund (`klickDanebenSchliesst={false}`), damit eine aufwendige
 * Auswahl nicht versehentlich verloren geht; auf den übrigen Wegen fragt er
 * nach, wenn sie von der Vorbelegung abweicht (useVerwerfenFrage). Er löst „Sicherung einspielen“ ab:
 * Der Fokus landet dabei in ihm und geht nach dem Schließen an „Einspielen“
 * zurück (die Kandidaten des abgelösten Dialogs, `fokusVorDemOeffnen`).
 */
import { useId, useMemo, useState } from 'react';
import {
  ZUSTAND_LABEL,
  abgleichAnwenden,
  abgleichErmitteln,
  mitAbhaengigkeiten,
  vorbelegung,
  type AbgleichAuswahl,
  type AbgleichElement,
  type AbgleichGruppe,
  type AbgleichProjekt,
} from '../domain/abgleich';
import type { ID } from '../domain/types';
import { newId, useStore } from '../store/store';
import { Callout, EmptyState, Modal } from '../../../shared/ui';
import { formatDate, today, toISO } from '../../../shared/dates';
import { archivierteIds, registerLesen } from '../../../gemeinsam/register';
import type { Sicherung } from './SicherungEinspielen';
import { useErfolgsmeldung } from './useErfolgsmeldung';
import { useAusgangsstand, useVerwerfenFrage } from './Verwerfen';
import './abgleich.css';

const ZUSTAND_FARBE: Record<AbgleichElement['zustand'], string> = {
  neu: 'blue',
  geaendert: 'orange',
  gleich: 'green',
  nur_bestand: '',
  geloescht: 'red',
  sicherung_geloescht: 'red',
};

/** Ein Zeitpunkt in Ortszeit – ohne Angabe leer. */
function zeitText(iso: string | null): string {
  const d = new Date(iso ?? '');
  return Number.isNaN(d.getTime())
    ? ''
    : d.toLocaleString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

/** Kennzeichen einer Zeile; auf einer Seite Gelöschtes mit dem Tag. */
function zustandText(e: AbgleichElement): string {
  const am = new Date(e.geloescht?.am ?? '');
  return `${ZUSTAND_LABEL[e.zustand]}${Number.isNaN(am.getTime()) ? '' : ` am ${formatDate(toISO(am))}`}`;
}

/** Wer etwas gelöscht hat und was der Haken daran ändert. */
function loeschText(e: AbgleichElement): string {
  const wer = e.geloescht?.bearbeiter;
  if (e.zustand === 'geloescht') return wer ? `Von ${wer} gelöscht – mit Haken kommt es zurück.` : 'Mit Haken kommt es zurück.';
  const samt = e.laufend ? `, samt ${e.laufend === 1 ? '1 laufendem Planlauf' : `${e.laufend} laufenden Planläufen`}` : '';
  return wer ? `Von ${wer} gelöscht – mit Haken auch hier${samt}.` : `Mit Haken auch hier gelöscht${samt}.`;
}

/** Text der Quelle für Protokoll und Abbruchgrund, z. B. „Sicherung vom 12.10.2026“. */
export function quelleText(sicherung: Sicherung): string {
  return sicherung.stand ? `Sicherung vom ${formatDate(sicherung.stand)}` : `Sicherung „${sicherung.datei}“`;
}

/** Was „alle wählen“ erfasst: nicht, was eine Seite gelöscht hat oder wo der Bestand weiter ist als die Sicherung – das wählt man einzeln. */
const mitAllen = (e: AbgleichElement) => e.waehlbar && !e.zurueck && !e.geloescht;

/** Kennzeichen einer Zeile, deren Übernahme nur zurücksetzt. */
const ZURUECK: Record<NonNullable<AbgleichElement['zurueck']>, { text: string; titel: string }> = {
  weiter: {
    text: 'im Bestand weiter',
    titel: 'Die Sicherung bringt hier nichts Neues. „alle wählen“ lässt diese Zeile aus.',
  },
  geaendert: {
    text: 'im Bestand später geändert',
    titel: 'Die Sicherung hat in den genannten Feldern etwas anderes – bitte ansehen. „alle wählen“ lässt diese Zeile aus.',
  },
};

const anzahl = (n: number, eins: string, mehr: string) => `${n} ${n === 1 ? eins : mehr}`;

export function AbgleichDialog({
  sicherung,
  onClose,
  onUebernommen,
}: {
  sicherung: Sicherung;
  onClose: () => void;
  onUebernommen?: () => void;
}) {
  const { data, datenAbgleichen } = useStore();
  const melden = useErfolgsmeldung();
  const kennung = useId();
  const [getrennt, setGetrennt] = useState<ID[]>([]);
  const [kopien, setKopien] = useState<ID[]>([]);
  const [nurUnterschiede, setNurUnterschiede] = useState(true);
  const [fehler, setFehler] = useState<string[]>([]);
  const abgleich = useMemo(() => abgleichErmitteln(data, sicherung.daten, getrennt), [data, sicherung.daten, getrennt]);
  const [gewaehlt, setGewaehlt] = useState<Set<string>>(() => new Set(vorbelegung(abgleich)));

  const { geaendert } = useAusgangsstand([[...gewaehlt].sort(), [...kopien].sort(), [...getrennt].sort()]);
  const verwerfen = useVerwerfenFrage({
    // „Nichts wählen“ ist keine Auswahl, die verloren ginge
    geaendert: geaendert && gewaehlt.size + kopien.length + getrennt.length > 0,
    text: 'Die Auswahl der Elemente geht verloren.',
    onClose,
  });

  // Auswahl samt Abhängigkeiten; Elemente eines Projekts, das als Kopie kommt, entfallen
  const alle = useMemo(() => {
    const kopie = new Set(kopien);
    return new Set(
      [...mitAbhaengigkeiten(abgleich, gewaehlt)].filter((k) => {
        const e = abgleich.elemente[k];
        return !(e.projectId !== null && kopie.has(e.projectId));
      }),
    );
  }, [abgleich, gewaehlt, kopien]);
  const direkt = [...alle].filter((k) => gewaehlt.has(k)).length;
  const mitgenommen = alle.size - direkt;
  const zuLoeschen = [...alle].filter((k) => abgleich.elemente[k].zustand === 'sicherung_geloescht').length;
  const mitWarnung = [...alle].filter((k) => abgleich.elemente[k].warnungen.length > 0).length;

  /** Steht etwas nur im Bestand, sind die Stände nicht gleich – zu übernehmen gibt es trotzdem nichts. */
  const ohneUnterschiede = abgleich.nurBestand ? 'Nichts zu übernehmen' : 'Keine Unterschiede';

  const sichtbar = (e: AbgleichElement) => !nurUnterschiede || e.waehlbar;
  const gruppeSichtbar = (g: AbgleichGruppe) => g.elemente.some(sichtbar);
  const projektSichtbar = (p: AbgleichProjekt) =>
    sichtbar(p.projekt) || p.andereNummer !== null || p.gruppen.some(gruppeSichtbar);
  const nichtsZuZeigen = !abgleich.global.some(gruppeSichtbar) && !abgleich.projekte.some(projektSichtbar);

  const umschalten = (schluessel: string, an: boolean) => {
    setFehler([]);
    setGewaehlt((g) => {
      const neu = new Set(g);
      if (an) neu.add(schluessel);
      else neu.delete(schluessel);
      return neu;
    });
  };

  const gruppeUmschalten = (g: AbgleichGruppe, an: boolean) => {
    setFehler([]);
    setGewaehlt((alt) => {
      const neu = new Set(alt);
      for (const e of g.elemente) {
        if (!an) neu.delete(e.schluessel);
        else if (mitAllen(e)) neu.add(e.schluessel);
      }
      return neu;
    });
  };

  /** Eintrag „vermutlich dasselbe“: zusammenführen oder getrennt übernehmen – die Auswahl wandert mit. */
  const trennen = (e: AbgleichElement, trennenJa: boolean) => {
    const v = e.vermutlichDasselbe;
    if (!v || v.getrennt === trennenJa) return;
    setFehler([]);
    const von = `eintrag:${trennenJa ? v.bestandId : v.sicherungId}`;
    const nach = `eintrag:${trennenJa ? v.sicherungId : v.bestandId}`;
    setGewaehlt((g) => {
      const neu = new Set(g);
      if (trennenJa || neu.has(von)) neu.add(nach);
      neu.delete(von);
      return neu;
    });
    setGetrennt((g) => (trennenJa ? [...g, v.sicherungId] : g.filter((id) => id !== v.sicherungId)));
  };

  const kopieUmschalten = (projectId: ID, an: boolean) => {
    setFehler([]);
    setKopien((k) => (an ? [...k, projectId] : k.filter((id) => id !== projectId)));
  };

  const uebernehmen = () => {
    const auswahl: AbgleichAuswahl = {
      elemente: [...gewaehlt],
      kopien,
      getrennt,
      quelle: quelleText(sicherung),
      zeitpunkt: new Date().toISOString(),
      bearbeiter: data.bearbeiter.name,
      heute: today(),
    };
    const archiviert = archivierteIds(registerLesen(), 'planlauf');
    // Erst auf dem angezeigten Stand prüfen – bei einem Verstoß wird nichts übernommen
    const probe = abgleichAnwenden(data, sicherung.daten, auswahl, newId, archiviert);
    if (!probe.ok) {
      setFehler(probe.fehler);
      return;
    }
    datenAbgleichen((d) => {
      const ergebnis = abgleichAnwenden(d, sicherung.daten, auswahl, newId, archiviert);
      return ergebnis.ok ? ergebnis.daten : d;
    });
    const teile: string[] = [];
    if (probe.uebernommen || !probe.geloescht) teile.push(anzahl(probe.uebernommen, 'Element übernommen', 'Elemente übernommen'));
    if (probe.geloescht) teile.push(anzahl(probe.geloescht, 'Element gelöscht', 'Elemente gelöscht'));
    if (probe.mitgenommen) teile.push(`${probe.mitgenommen} als Abhängigkeit mitgenommen`);
    if (probe.kopien) teile.push(anzahl(probe.kopien, 'Projekt als Kopie', 'Projekte als Kopie'));
    if (probe.neuBesetzt) teile.push(`${anzahl(probe.neuBesetzt, 'Funktion', 'Funktionen')} neu besetzt`);
    if (probe.beendet) teile.push(`${anzahl(probe.beendet, 'Planlauf', 'Planläufe')} durch die Sicherung ersetzt`);
    melden(`Abgleich übernommen – ${teile.join(', ')}.`);
    onClose();
    onUebernommen?.();
  };

  const zeile = (e: AbgleichElement, gesperrt = false) => {
    const direktGewaehlt = gewaehlt.has(e.schluessel);
    const imErgebnis = alle.has(e.schluessel);
    const nurMitgenommen = imErgebnis && !direktGewaehlt;
    const v = e.vermutlichDasselbe;
    const [hier, dort] = [zeitText(e.zuletztBestand), zeitText(e.zuletztSicherung)];
    const zuletzt = [...(hier ? [`Bestand: ${hier}`] : []), ...(dort ? [`Sicherung: ${dort}`] : [])];
    // Der Schlüssel eines Gewerks ist sein Name – mit Leerzeichen fände `aria-describedby` den Text nicht
    const loeschId = e.geloescht ? `${kennung}-${encodeURIComponent(e.schluessel)}` : undefined;
    return (
      <li className={`ab-zeile ab-${e.zustand}`} key={e.schluessel}>
        <label className="ab-wahl">
          <input
            type="checkbox"
            checked={e.waehlbar && !gesperrt && imErgebnis}
            disabled={!e.waehlbar || gesperrt || nurMitgenommen}
            aria-describedby={loeschId}
            onChange={(ev) => umschalten(e.schluessel, ev.target.checked)}
          />
          <span className="ab-name">
            {e.bezeichnung}
            {e.zusatz ? <span className="ab-zusatz"> · {e.zusatz}</span> : null}
          </span>
        </label>
        <span className="ab-kennzeichen">
          <span className={`badge ${ZUSTAND_FARBE[e.zustand]}`}>{zustandText(e)}</span>
          {e.zurueck ? (
            <span className="badge" title={ZURUECK[e.zurueck].titel}>
              {ZURUECK[e.zurueck].text}
            </span>
          ) : null}
          {nurMitgenommen && !gesperrt ? <span className="badge purple">wird mitgenommen</span> : null}
          {v ? <span className="badge gelb">vermutlich dasselbe</span> : null}
        </span>
        {e.zustand !== 'gleich' || e.unterschiede.length || e.hinweise.length || v ? (
          <div className="ab-details">
            {/* Nicht alles trägt einen Zeitpunkt – Gewerke, Vorlagen und das Pflichtenheft nicht */}
            {zuletzt.length ? <div>zuletzt geändert – {zuletzt.join(' · ')}</div> : null}
            {e.geloescht ? (
              <div id={loeschId} className={imErgebnis && !gesperrt && e.zustand === 'sicherung_geloescht' ? 'text-rot-text' : undefined}>
                {loeschText(e)}
              </div>
            ) : null}
            {e.zustand === 'nur_bestand' && !e.hinweise.length ? <div>Bleibt unverändert.</div> : null}
            {e.unterschiede.length ? <div className="ab-unterschiede">{e.unterschiede.join(' · ')}</div> : null}
            {/* Gedämpft, solange „im Bestand weiter“ nicht gewählt ist: Da ist nichts zu tun */}
            {e.warnungen.map((w) => (
              <div className={imErgebnis && !gesperrt ? 'ab-hinweis text-rot-text' : e.zurueck === 'weiter' ? undefined : 'ab-hinweis'} key={w}>
                {w}
              </div>
            ))}
            {e.hinweise.map((h) => (
              <div className="ab-hinweis" key={h}>
                {h}
              </div>
            ))}
            {v ? (
              <div className="ab-optionen" role="radiogroup" aria-label="Vermutlich derselbe Eintrag">
                <span>Im Bestand: {v.bestandBezeichnung}</span>
                <label className="checkbox">
                  <input type="radio" checked={!v.getrennt} onChange={() => trennen(e, false)} /> zusammenführen
                </label>
                <label className="checkbox">
                  <input type="radio" checked={v.getrennt} onChange={() => trennen(e, true)} /> getrennt übernehmen
                </label>
              </div>
            ) : null}
          </div>
        ) : null}
      </li>
    );
  };

  const gruppe = (g: AbgleichGruppe, schluessel: string, gesperrt = false) => {
    const elemente = g.elemente.filter(sichtbar);
    if (elemente.length === 0) return null;
    const waehlbar = g.elemente.filter(mitAllen);
    const alleAn = waehlbar.length > 0 && waehlbar.every((e) => alle.has(e.schluessel));
    return (
      <div className="ab-gruppe" key={schluessel}>
        <div className="ab-gruppe-kopf">
          {waehlbar.length > 1 && !gesperrt ? (
            <input
              type="checkbox"
              aria-label={`${g.titel}: alle wählen`}
              checked={alleAn}
              onChange={(ev) => gruppeUmschalten(g, ev.target.checked)}
            />
          ) : null}
          <span>
            {g.titel} ({elemente.length})
          </span>
        </div>
        <ul className="ab-liste">{elemente.map((e) => zeile(e, gesperrt))}</ul>
      </div>
    );
  };

  const projekt = (p: AbgleichProjekt) => {
    if (!projektSichtbar(p)) return null;
    const alsKopie = kopien.includes(p.projectId);
    return (
      <section className="ab-projekt" key={p.projectId}>
        <ul className="ab-liste ab-projekt-kopf">{zeile(p.projekt, alsKopie)}</ul>
        {p.andereNummer ? (
          <Callout ton="warn" icon="!">
            Gleiche Kennung, aber andere Projektnummer: im Bestand „{p.andereNummer.bestand}“, in der Sicherung „
            {p.andereNummer.sicherung}“ – vermutlich ein anderes Projekt.
            <div style={{ marginTop: 6 }}>
              <label className="checkbox">
                <input type="checkbox" checked={alsKopie} onChange={(ev) => kopieUmschalten(p.projectId, ev.target.checked)} />
                Als Kopie übernehmen (Projekt samt Inhalt mit neuen Kennungen)
              </label>
            </div>
          </Callout>
        ) : null}
        {alsKopie ? (
          <div className="ab-kopie-hinweis">
            Das Projekt der Sicherung wird mit Funktionen, Kontakten, Workflows, Einträgen und Planläufen als neues Projekt
            übernommen; das Projekt im Bestand bleibt unverändert.
          </div>
        ) : (
          p.gruppen.map((g) => gruppe(g, `${p.projectId}-${g.titel}`))
        )}
      </section>
    );
  };

  return (
    <Modal
      titel="Sicherung abgleichen"
      sub={sicherung.datei}
      onClose={verwerfen.schliessen}
      wide
      klasse="ab-modal"
      klickDanebenSchliesst={false}
      footer={
        <>
          <span className="ab-zahl max-sm:basis-full">
            {anzahl(direkt, 'Element', 'Elemente')} gewählt
            {mitgenommen ? `, ${mitgenommen} mitgenommen` : ''}
            {kopien.length ? `, ${anzahl(kopien.length, 'Projekt', 'Projekte')} als Kopie` : ''}
            {zuLoeschen ? <span className="text-rot-text">{`, ${zuLoeschen} zu löschen`}</span> : null}
            {mitWarnung ? <span className="text-rot-text">{`, ${mitWarnung} mit Warnung`}</span> : null}
          </span>
          <span className="spacer" />
          <button type="button" className="btn" onClick={verwerfen.schliessen}>
            Abbrechen
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={alle.size === 0 && kopien.length === 0}
            onClick={uebernehmen}
          >
            Übernehmen
          </button>
        </>
      }
    >
      <div className="ab-kopf">
        <label className="checkbox">
          <input type="checkbox" checked={nurUnterschiede} onChange={(e) => setNurUnterschiede(e.target.checked)} />
          Nur Unterschiede
        </label>
        <span className="ab-zahl">
          {abgleich.unterschiede === 0 ? ohneUnterschiede : anzahl(abgleich.unterschiede, 'Unterschied', 'Unterschiede')}
        </span>
        <span className="spacer" />
        <button type="button" className="btn btn-sm btn-outline" onClick={() => setGewaehlt(new Set(vorbelegung(abgleich)))}>
          Vorbelegung
        </button>
        <button type="button" className="btn btn-sm btn-outline" onClick={() => setGewaehlt(new Set())}>
          Nichts wählen
        </button>
      </div>

      {fehler.length ? (
        <div style={{ marginBottom: 14 }}>
          <Callout ton="error" icon="!">
            Nichts übernommen – der Stand nach dem Abgleich wäre nicht stimmig:
            <ul className="ab-fehler">
              {fehler.slice(0, 8).map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
            {fehler.length > 8 ? `… und ${fehler.length - 8} weitere.` : null}
          </Callout>
        </div>
      ) : null}

      {nichtsZuZeigen ? (
        <EmptyState
          icon="check"
          titel={ohneUnterschiede}
          text={
            abgleich.nurBestand
              ? `${anzahl(abgleich.nurBestand, 'Element steht', 'Elemente stehen')} nur im Bestand.`
              : 'Die Sicherung enthält nichts, was vom Bestand in diesem Browser abweicht.'
          }
        />
      ) : (
        <>
          {abgleich.global.some(gruppeSichtbar) ? (
            <section className="ab-abschnitt">
              <div className="ab-abschnitt-titel">Übergreifend</div>
              {abgleich.global.map((g) => gruppe(g, `global-${g.titel}`))}
            </section>
          ) : null}
          {abgleich.projekte.some(projektSichtbar) ? (
            <section className="ab-abschnitt">
              <div className="ab-abschnitt-titel">Projekte</div>
              {abgleich.projekte.map(projekt)}
            </section>
          ) : null}
        </>
      )}
      {verwerfen.frage}
    </Modal>
  );
}
