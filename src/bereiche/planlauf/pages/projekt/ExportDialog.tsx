/**
 * Export der Planläufe eines Projekts als Excel-Arbeitsmappe oder PDF (über
 * den Druckdialog).
 *
 * Kurzfassung: als PDF die Angaben der Übersicht im Reiter „Planläufe“, dazu das
 * Soll-Datum des nächsten Schritts, in Excel ein formatiertes Blatt nach
 * Planpaket, Plancode, Stand und Frist mit Zuständig, Fortschritt und Status;
 * auf Wunsch (drei Kästchen) mit „Freigabe voraussichtlich“, „Verzug ggü.
 * Basis“ und „Freigabe-Nr.“ (domain/export.ts, KURZ_TERMINE).
 * Langfassung: zusätzlich alle durchlaufenen und ausstehenden Schritte; im PDF
 * jeder Plan bzw. jedes Planverzeichnis auf einer neuen Seite.
 * Die Auswahl der Einträge ist wie die Übersicht nach Planpaketen gegliedert;
 * gewählt wird je Planlauf bzw. mitlaufendem Plan. Ein Verzeichnis wählt die
 * Pläne unter sich mit, ein mitlaufender Plan sein Verzeichnis.
 * Chronik: statt der Auswahl der Einträge Zeitraum, Planpaket, Gewerk und Art
 * (ChronikFelder) – was im Zeitraum in den Planläufen geschah (domain/chronik.ts);
 * mit dem Kästchen „Als Nachträge aufnehmen“ (vorgewählt) auch die Nachträge zu
 * früheren Zeiträumen, in Excel auf einem eigenen Blatt, im PDF am Ende.
 * Terminmatrix: nur Excel – je Plan bzw. Eintrag mit aktuellem Planlauf eine
 * Zeile, je Schritt eine Spalte mit Ist- bzw. Soll-Datum (domain/terminmatrix.ts);
 * gewählt wird wie bei der Kurzfassung.
 */
import { useState } from 'react';
import {
  EXPORT_STIL,
  KURZ_TERMINE,
  berichtBilden,
  exportDateiname,
  exportHtml,
  kurzBlatt,
  langBlatt,
  schluesselVon,
  zeilenDes,
  zeilenSchluessel,
  type BerichtGruppe,
  type BerichtZeile,
  type ExportUmfang,
  type KurzTermin,
} from '../../domain/export';
import { INDEX_LABEL, type ID, type PlanDocument, type Project } from '../../domain/types';
import { SEITENZAHL_IM_RAND, druckeHtml } from '../../../../shared/print';
import { dateiLaden, xlsxErzeugen } from '../../../../shared/xlsx';
import { useStore } from '../../store/store';
import { useToast } from '../../../../shared/toast';
import { Callout, Field, Modal, Segmented } from '../../../../shared/ui';
import { DocKindIcon, eintragName } from '../../components/common';
import { Icon } from '../../../../shared/icons';
import { CHRONIK_STIL, chronikBilden, chronikBlatt, chronikDateiname, chronikHtml, nachtraegeBlatt } from '../../domain/chronik';
import { ChronikFelder, chronikVorgabe, gewaehlterZeitraum, type ChronikWahl } from './ChronikFelder';
import { terminmatrixBlatt, terminmatrixDateiname, terminmatrixZeilen } from '../../domain/terminmatrix';

/**
 * Umfang des Exports: Kurz- oder Langfassung der gewählten Einträge, die
 * Chronik des Projekts oder die Terminmatrix der gewählten Einträge (nur Excel).
 */
type Umfang = ExportUmfang | 'chronik' | 'matrix';

/** Die Zeilen unter einer Zeile der obersten Ebene – bis zur nächsten. */
function unterzeilen(zeilen: BerichtZeile[], index: number): BerichtZeile[] {
  const kinder: BerichtZeile[] = [];
  for (const z of zeilen.slice(index + 1)) {
    if (z.ebene === 0) break;
    kinder.push(z);
  }
  return kinder;
}

export function ExportDialog({
  project,
  vorauswahl,
  vorauswahlHinweis,
  onClose,
}: {
  project: Project;
  /**
   * Vorgewählte Zeilen – Schlüssel wie `zeilenSchluessel` (Lauf-ID bzw. ID eines
   * mitlaufenden Plans), etwa die Auswahl oder die gefilterte Liste im Reiter
   * „Planläufe“. Ohne Angabe ist alles gewählt.
   */
  vorauswahl?: Set<ID>;
  /** Erklärt, woher die Vorauswahl stammt. */
  vorauswahlHinweis?: string;
  onClose: () => void;
}) {
  const { data } = useStore();
  const toast = useToast();

  // Die Auswahl zeigt alles, was die Übersicht zeigt – in derselben Gliederung.
  const bericht = berichtBilden(data, project);
  const alleIds = schluesselVon(zeilenDes(bericht));

  const [umfang, setUmfang] = useState<Umfang>('kurz');
  /** Termine, die die Kurzfassung zusätzlich führt – zunächst keine. */
  const [termine, setTermine] = useState<KurzTermin[]>([]);
  const terminUmschalten = (t: KurzTermin) =>
    setTermine((alt) => (alt.includes(t) ? alt.filter((x) => x !== t) : [...alt, t]));
  const [chronikWahl, setChronikWahl] = useState<ChronikWahl>(() => chronikVorgabe());
  const chronikZeitraum = umfang === 'chronik' ? gewaehlterZeitraum(chronikWahl) : null;
  const chronikGebildet = chronikZeitraum ? chronikBilden(data, project, chronikZeitraum, chronikWahl.filter) : null;
  /** Was ausgegeben wird – ohne die Nachträge, wenn ihr Kästchen aus ist. */
  const chronik = chronikGebildet && !chronikWahl.nachtraege ? { ...chronikGebildet, nachtraege: [] } : chronikGebildet;
  /** Chronik: nichts zu exportieren ohne gültigen Zeitraum oder ohne Ereignis und Nachtrag. */
  const chronikLeer = !chronik || chronik.ereignisse.length + chronik.nachtraege.length === 0;
  // Ein vorgewählter mitlaufender Plan bringt den Lauf seines Verzeichnisses mit – wie sein Haken hier und der Export
  const [auswahl, setAuswahl] = useState<Set<ID>>(
    () => new Set(vorauswahl ? schluesselVon(zeilenDes(berichtBilden(data, project, vorauswahl))) : alleIds),
  );

  const alleGewaehlt = alleIds.every((id) => auswahl.has(id));
  /**
   * Zahl der Einträge, die der Export des Umfangs führt – so zählt auch sein Kopf (`auswahlText`).
   * Die Terminmatrix führt nur aktuelle Planläufe.
   */
  const imExport = (ids?: Set<ID>) =>
    schluesselVon(
      umfang === 'matrix'
        ? terminmatrixZeilen(data, project, ids).map((z) => z.zeile)
        : zeilenDes(berichtBilden(data, project, ids)),
    ).length;
  const gewaehlt = imExport(auswahl);
  // Gesperrt wird nach dem Ergebnis, nicht nach der Zahl der Haken
  const leer = gewaehlt === 0;

  const umschalten = (ids: ID[], mit: ID[] = []) =>
    setAuswahl((alt) => {
      const neu = new Set(alt);
      const alleDrin = ids.every((id) => neu.has(id));
      ids.forEach((id) => (alleDrin ? neu.delete(id) : neu.add(id)));
      // Wer einen mitlaufenden Plan wählt, wählt den Lauf seines Verzeichnisses mit
      if (!alleDrin) mit.forEach((id) => neu.add(id));
      return neu;
    });

  const alleUmschalten = () => setAuswahl(new Set(alleGewaehlt ? [] : alleIds));

  const alsExcel = () => {
    if (umfang === 'chronik') {
      if (chronikLeer) return;
      const blaetter = [chronikBlatt(data, project, chronik, chronikWahl.filter)];
      if (chronik.nachtraege.length > 0) blaetter.push(nachtraegeBlatt(data, project, chronik, chronikWahl.filter));
      dateiLaden(xlsxErzeugen(blaetter), `${chronikDateiname(project, chronik.zeitraum)}.xlsx`);
      toast('Excel-Datei wurde erzeugt.');
      onClose();
      return;
    }
    if (leer) {
      toast('Bitte mindestens einen Eintrag auswählen.');
      return;
    }
    if (umfang === 'matrix') {
      dateiLaden(xlsxErzeugen([terminmatrixBlatt(data, project, auswahl)]), `${terminmatrixDateiname(project)}.xlsx`);
      toast('Excel-Datei wurde erzeugt.');
      onClose();
      return;
    }
    const blatt =
      umfang === 'kurz'
        ? kurzBlatt(data, project, auswahl, termine)
        : langBlatt(data, project, auswahl);
    const blob = xlsxErzeugen([blatt]);
    dateiLaden(blob, `${exportDateiname(project, umfang)}.xlsx`);
    toast('Excel-Datei wurde erzeugt.');
    onClose();
  };

  const alsPdf = () => {
    // Die Terminmatrix gibt es nur als Excel
    if (umfang === 'matrix') return;
    if (umfang === 'chronik') {
      if (chronikLeer) return;
      druckeHtml(
        chronikDateiname(project, chronik.zeitraum),
        chronikHtml(data, project, chronik, chronikWahl.filter),
        EXPORT_STIL + CHRONIK_STIL + SEITENZAHL_IM_RAND,
        { titelAlsDateiname: true },
      );
      toast('Druckdialog geöffnet – dort „Als PDF sichern“ wählen.');
      return;
    }
    if (leer) {
      toast('Bitte mindestens einen Eintrag auswählen.');
      return;
    }
    druckeHtml(
      exportDateiname(project, umfang),
      exportHtml(data, project, auswahl, umfang, termine),
      EXPORT_STIL + SEITENZAHL_IM_RAND,
      { titelAlsDateiname: true },
    );
    toast('Druckdialog geöffnet – dort „Als PDF sichern“ wählen.');
  };

  /**
   * Haken für eine Gruppe von Einträgen – gesetzt, wenn alle gewählt sind. Als
   * Funktion aufgerufen, nicht als Komponente: so bleibt das Element beim
   * Umschalten bestehen und behält den Fokus.
   */
  const haken = (ids: ID[], mit: ID[] = []) => (
    <input
      type="checkbox"
      checked={ids.length > 0 && ids.every((id) => auswahl.has(id))}
      ref={(el) => {
        if (el) el.indeterminate = ids.some((id) => auswahl.has(id)) && !ids.every((id) => auswahl.has(id));
      }}
      onChange={() => umschalten(ids, mit)}
      style={{ width: 15, height: 15, accentColor: 'var(--accent)' }}
    />
  );

  /** Nummer, Index und Titel – ein abgebrochener Lauf mit seinem eigenen Index. */
  const eintragText = (doc: PlanDocument | undefined, name: string, index = doc?.index) => (
    <span style={{ flex: 1, minWidth: 0 }}>
      <span className="num">
        {doc?.nummer}
        {doc && index ? ` · ${INDEX_LABEL[doc.kind]} ${index}` : ''}
      </span>{' '}
      <strong>{doc?.titel ?? name}</strong>
    </span>
  );

  const gruppenTitel = (g: BerichtGruppe) =>
    g.art === 'paket' ? g.paket?.titel : g.art === 'ohne-paket' ? 'Ohne Planpaket' : 'Abgebrochen';

  return (
    <Modal
      titel="Planläufe exportieren"
      sub={eintragName({ nummer: project.nummer, titel: project.name })}
      wide
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Abbrechen
          </button>
          <button
            type="button"
            className="btn btn-outline"
            onClick={alsPdf}
            disabled={umfang === 'matrix' || (umfang === 'chronik' ? chronikLeer : leer)}
            title={umfang === 'matrix' ? 'Die Terminmatrix gibt es nur als Excel.' : undefined}
          >
            <Icon name="export" size={14} /> PDF
          </button>
          <button type="button" className="btn btn-primary" onClick={alsExcel} disabled={umfang === 'chronik' ? chronikLeer : leer}>
            <Icon name="export" size={14} /> Excel
          </button>
        </>
      }
    >
      <div className="stack" style={{ gap: 16 }}>
        <Field label="Umfang">
          <Segmented<Umfang>
            value={umfang}
            onChange={setUmfang}
            options={[
              // Schmal (unter 640 px) „Kurz“ und „Lang“ – so passen die vier Segmente bei 400 px nebeneinander
              {
                value: 'kurz',
                label: (
                  <>
                    <span className="max-sm:hidden">Kurzfassung</span>
                    <span className="sm:hidden">Kurz</span>
                  </>
                ),
              },
              {
                value: 'lang',
                label: (
                  <>
                    <span className="max-sm:hidden">Langfassung</span>
                    <span className="sm:hidden">Lang</span>
                  </>
                ),
              },
              { value: 'chronik', label: 'Chronik' },
              { value: 'matrix', label: 'Terminmatrix' },
            ]}
          />
          <span className="hint">
            {umfang === 'chronik'
              ? 'Was im Zeitraum in den Planläufen des Projekts geschah – Erledigungen, Nachreichungen und Rücksprünge, E-Mails und Mahnungen, Terminänderungen sowie Start und Ende von Planläufen –, Tag für Tag, ohne Stand und Verzug. Etwa für den Wochen- oder Monatsbericht.'
              : umfang === 'matrix'
              ? 'Nur Excel: je Plan bzw. Eintrag mit aktuellem Planlauf eine Zeile mit Planpaket, Plancode, Index/Ausgabe, Titel und Gewerk, je Schritt eine Spalte – erledigte Schritte mit dem Ist-Datum, offene mit dem Soll-Datum „(Soll)“, übersprungene leer; anstehende sind orange, wenn sie demnächst fällig, und rot, wenn sie überfällig sind. Gleichnamige Schritte teilen eine Spalte; abgebrochene Planläufe fehlen, mitlaufende Pläne zeigen die Termine ihres Verzeichnisses.'
              : umfang === 'kurz'
              ? 'Als PDF die Angaben des Reiters „Planläufe“ wie im Programm – Aktueller Stand, Nächster Schritt, Zuständig, Fortschritt und Status –, dazu das Soll-Datum des nächsten Schritts. In Excel die Spalten Planpaket, Plancode, Index/Ausgabe, Titel, Gewerk, Aktueller Stand, Datum, Nächster Schritt, Frist, Zuständig, Fortschritt und Status; abgeschlossene Planläufe grün und abgebrochene grau am Ende, in der Kopfzeile Filterpfeile zum Sortieren und Filtern.'
              : 'Je Planlauf alle bereits durchlaufenen und alle ausstehenden Schritte mit Durchlauf, Verantwortlichen, Seite, Eingang, Soll, Ist und Verzug – frühere Durchläufe als eigene Zeilen, gegliedert nach Planpaketen. Im PDF beginnt jeder Plan bzw. jedes Planverzeichnis auf einer neuen Seite.'}
          </span>
        </Field>

        {umfang === 'kurz' ? (
          <div className="field">
            <label>Termine</label>
            <div className="row wrap" style={{ gap: 14 }} role="group" aria-label="Termine in der Kurzfassung">
              {KURZ_TERMINE.map((t) => (
                <label key={t.id} className="checkbox">
                  <input type="checkbox" checked={termine.includes(t.id)} onChange={() => terminUmschalten(t.id)} />
                  {t.label}
                </label>
              ))}
            </div>
            <span className="hint">
              Je Planlauf aus seinem Terminnachweis, wie im Kopf des Planlaufs, die Freigabe-Nr. aus dem erledigten
              Freigabeschritt – vor „Status“, in Excel und im PDF.
            </span>
          </div>
        ) : null}

        {umfang === 'chronik' ? (
          <ChronikFelder project={project} wahl={chronikWahl} onChange={setChronikWahl} chronik={chronikGebildet} />
        ) : (
          <div>
            <div className="row-between" style={{ marginBottom: 6 }}>
              <label style={{ fontSize: 12, fontWeight: 500, color: 'var(--text-secondary)' }}>
                Einträge ({gewaehlt} von {imExport()})
              </label>
              <button type="button" className="btn btn-sm btn-ghost" onClick={alleUmschalten}>
                {alleGewaehlt ? 'Keinen' : 'Alle'} auswählen
              </button>
            </div>
  
            {vorauswahl ? (
              <p className="small tertiary" style={{ marginBottom: 6 }}>
                {vorauswahlHinweis ?? 'Vorgewählt sind die Einträge, die der Filter im Reiter „Planläufe“ zeigt.'}
              </p>
            ) : null}
  
            {alleIds.length === 0 ? (
              <Callout ton="warn" icon="!">
                In diesem Projekt gibt es noch keinen Planlauf.
              </Callout>
            ) : (
              <div className="card" style={{ maxHeight: 300, overflowY: 'auto' }}>
                {bericht.gruppen.map((gruppe, gi) => {
                  const ids = schluesselVon(gruppe.zeilen);
                  const kopf = gruppe.art !== 'ohne-paket' || bericht.mitPaketen;
                  return (
                    <div key={gi}>
                      {kopf ? (
                        <label className="list-row clickable" style={{ cursor: 'pointer', background: 'var(--fill-gruppe)' }}>
                          {haken(ids)}
                          {gruppe.art === 'paket' ? <DocKindIcon kind="paket" /> : null}
                          <span style={{ flex: 1, minWidth: 0 }}>
                            <strong>{gruppenTitel(gruppe)}</strong>
                            <span className="small tertiary">
                              {' '}
                              · {ids.length} {ids.length === 1 ? 'Eintrag' : 'Einträge'}
                            </span>
                          </span>
                        </label>
                      ) : null}
                      {gruppe.zeilen.map((zeile, zi) => {
                        const einzug = (kopf ? 26 : 0) + zeile.ebene * 22;
                        if (zeile.art === 'klammer') {
                          // Die Klammer wählt die Pläne aus, die unter ihr folgen
                          return (
                            <label key={zi} className="list-row clickable" style={{ cursor: 'pointer', paddingLeft: 20 + einzug }}>
                              {haken(schluesselVon(unterzeilen(gruppe.zeilen, zi)))}
                              <DocKindIcon kind="verzeichnis" />
                              {eintragText(zeile.verzeichnis, '')}
                              <span className="small tertiary">Pläne einzeln</span>
                            </label>
                          );
                        }
                        const id = zeilenSchluessel(zeile)!;
                        const doc = zeile.art === 'mitlaufend' ? zeile.plan : zeile.eintrag.doc;
                        // Ein Verzeichnis wählt seine Pläne mit, ein mitlaufender Plan sein Verzeichnis
                        const ids = zeile.ebene === 0 ? [id, ...schluesselVon(unterzeilen(gruppe.zeilen, zi))] : [id];
                        const mit = zeile.art === 'mitlaufend' ? [zeile.verzeichnisLauf.id] : [];
                        const run = zeile.art === 'lauf' ? zeile.eintrag.run : undefined;
                        const index = run?.status === 'abgebrochen' ? run.index : doc?.index;
                        return (
                          <label key={zi} className="list-row clickable" style={{ cursor: 'pointer', paddingLeft: 20 + einzug }}>
                            {haken(ids, mit)}
                            {doc ? <DocKindIcon kind={doc.kind} /> : null}
                            {eintragText(doc, run?.name ?? '', index)}
                            {zeile.art === 'mitlaufend' ? (
                              <span className="small tertiary">läuft im Verzeichnis mit</span>
                            ) : null}
                          </label>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        <p className="small tertiary">
          Excel wird als .xlsx-Datei heruntergeladen. Für PDF öffnet sich der Druckdialog des Browsers – dort
          „Als PDF sichern“ (bzw. „Microsoft Print to PDF“) wählen.
        </p>
      </div>
    </Modal>
  );
}
