/**
 * „Auswahl aus Liste …“ im Reiter „Planläufe“: Plancodierungen einfügen –
 * etwa die 25 Codes aus dem Lieferschreiben des Planers – und die Planläufe der
 * gefundenen Einträge auswählen. Abgleich und Auswahl stehen allein in
 * domain/lieferliste.ts; die Vorschau nennt Treffer, Einträge ohne aktuellen
 * Planlauf, einen anderen Index, mehrdeutige Codes (auch eine Endung, die
 * vom Index abweicht, sich aber nicht sicher als Index lesen lässt),
 * Planpakete und nicht gefundene Codes.
 * „Auswählen“ übergibt die Auswahlschlüssel und – gibt es ihn – den Schritt,
 * der in allen gefundenen laufenden Planläufen ansteht; mit ihm ist
 * „Schritte erledigen …“ danach vorbelegt.
 */
import { useMemo, useState } from 'react';
import { gemeinsamerAnstehenderSchritt, lieferAuswahl, lieferlisteAbgleichen, type ListenTreffer } from '../domain/lieferliste';
import { anstehendeSchritte } from '../domain/uebersicht';
import { DOCUMENT_KIND_LABEL, INDEX_LABEL, verzeichnisGebuendelt, type ID, type PlanDocument, type Project } from '../domain/types';
import { useStore } from '../store/store';
import { indexWorte } from './NeuerIndexDialog';
import { Callout, Field, Modal, TextArea } from '../../../shared/ui';
import './auswahl.css';

/** Nummer, Titel und Index eines Eintrags. */
function eintragText(doc: PlanDocument): string {
  const index = doc.index.trim() ? ` · ${INDEX_LABEL[doc.kind]} ${doc.index.trim()}` : '';
  return `${[doc.nummer, doc.titel].filter(Boolean).join(' · ')}${index}`;
}

export function AuswahlAusListe({
  project,
  filterAktiv,
  onAuswaehlen,
  onClose,
}: {
  project: Project;
  /** Die Planlaufliste ist gefiltert – „Auswählen“ setzt die Filter zurück. */
  filterAktiv: boolean;
  /** Übergibt die Auswahlschlüssel und den gemeinsamen anstehenden Schritt (oder null). */
  onAuswaehlen: (schluessel: ID[], schritt: string | null, anzahl: number) => void;
  onClose: () => void;
}) {
  const { data } = useStore();
  const [text, setText] = useState('');

  const abgleich = useMemo(
    () =>
      lieferlisteAbgleichen(
        text,
        data.documents.filter((d) => d.projectId === project.id),
        data.runs.filter((r) => r.projectId === project.id),
      ),
    [text, data.documents, data.runs, project.id],
  );
  const schritt = gemeinsamerAnstehenderSchritt(abgleich.treffer.map((t) => t.lauf));
  const anzahl = abgleich.treffer.length;

  const auswaehlen = () => {
    if (anzahl === 0) return;
    onAuswaehlen(lieferAuswahl(abgleich), schritt, anzahl);
    onClose();
  };

  /** Eine Gruppe der Vorschau: Überschrift und Zeilen. */
  const gruppe = (titel: string, zeilen: React.ReactNode[]) =>
    zeilen.length > 0 ? (
      <div className="pll-lauf">
        <div className="pll-lauf-kopf">
          <strong>{titel}</strong>
        </div>
        {zeilen}
      </div>
    ) : null;

  /** Zeile eines Codes: der Code, darunter, was er trifft, und eine Meldung dazu. */
  const zeile = (key: string, code: string, inhalt: React.ReactNode, meldung?: React.ReactNode) => (
    <div key={key} className="pll-schritt">
      <span className="pll-schritt-info">
        <span style={{ minWidth: 0 }}>
          <div className="num">{code}</div>
          <span className="small tertiary">{inhalt}</span>
          {meldung ? <div>{meldung}</div> : null}
        </span>
      </span>
    </div>
  );

  /** Der Index aus der Liste in der Schreibweise des Eintrags (der Abgleich vergleicht klein). */
  const indexZeigen = (t: ListenTreffer) =>
    t.index === '-' ? '„-“' : /[A-Z]/.test(t.doc.index) ? (t.index ?? '').toUpperCase() : (t.index ?? '');

  /** Die Endung weicht vom Index ab, lässt sich aber nicht sicher als Index lesen (lieferliste.ts, Regel 3). */
  const unsichererIndexText = (doc: PlanDocument, endung: string) => {
    const anderer = doc.kind === 'verzeichnis' ? 'eine andere Ausgabe' : 'ein anderer Index';
    const zeigen = /[A-Z]/.test(doc.index) ? endung.toUpperCase() : endung;
    return `Der Eintrag führt ${INDEX_LABEL[doc.kind]} ${doc.index.trim()} – ob die Endung „${zeigen}“ ${anderer} oder ein weiteres Blatt ist, lässt sich nicht sicher sagen. Einen neuen Stand erfassen Sie in der Planliste über „${indexWorte(doc).neu} …“, ein weiteres Blatt als neuen Eintrag.`;
  };

  const ohneLaufText = (t: ListenTreffer) =>
    t.doc.kind === 'verzeichnis' && !verzeichnisGebuendelt(t.doc)
      ? 'Pläne laufen einzeln – das Verzeichnis selbst hat keinen Planlauf'
      : 'kein aktueller Planlauf';

  return (
    <Modal
      titel="Auswahl aus Liste"
      sub="Plancodierungen einfügen – etwa aus dem Lieferschreiben – und ihre Planläufe auswählen"
      wide
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Abbrechen
          </button>
          <button type="button" className="btn btn-primary" disabled={anzahl === 0} onClick={auswaehlen}>
            {anzahl === 0 ? 'Auswählen' : `${anzahl} ${anzahl === 1 ? 'Eintrag' : 'Einträge'} auswählen`}
          </button>
        </>
      }
    >
      <div className="stack" style={{ gap: 14 }}>
        <Field
          label="Plancodierungen"
          hint="Eine je Zeile oder getrennt durch Semikolon, Komma bzw. Tabulator – eine Spalte aus Excel lässt sich direkt einfügen. Groß-/Kleinschreibung und „.pdf“ zählen nicht; ein angehängter Index wird erkannt."
        >
          <TextArea
            value={text}
            onChange={setText}
            rows={6}
            autoFocus
            aria-label="Plancodierungen"
            placeholder={'NK-KIB-EÜ-001-GR\nNK-KIB-EÜ-002_A.pdf\n…'}
          />
        </Field>

        {abgleich.codes > 0 ? (
          <>
            <p className="small muted" role="status">
              {abgleich.codes} {abgleich.codes === 1 ? 'Code' : 'Codes'} · {anzahl} gefunden
              {abgleich.ohneLauf.length ? ` · ${abgleich.ohneLauf.length} ohne Planlauf` : ''}
              {abgleich.andererIndex.length ? ` · ${abgleich.andererIndex.length} mit anderem Index` : ''}
              {abgleich.mehrdeutig.length ? ` · ${abgleich.mehrdeutig.length} mehrdeutig` : ''}
              {abgleich.pakete.length
                ? ` · ${abgleich.pakete.length} ${abgleich.pakete.length === 1 ? 'Planpaket' : 'Planpakete'}`
                : ''}
              {abgleich.nichtGefunden.length ? ` · ${abgleich.nichtGefunden.length} nicht gefunden` : ''}
              {abgleich.doppelt.length ? ` · ${abgleich.doppelt.length} doppelt genannt` : ''}
            </p>
            <div className="pll-laeufe">
              {gruppe(
                `Gefunden (${anzahl})`,
                abgleich.treffer.map((t) => {
                  const anstehend = anstehendeSchritte(t.lauf);
                  const stand =
                    t.lauf.status !== 'laufend'
                      ? 'Planlauf abgeschlossen'
                      : anstehend.length
                        ? `steht an: ${anstehend.map((s) => s.name).join(', ')}`
                        : '';
                  return zeile(
                    `t-${t.doc.id}`,
                    t.code,
                    <>
                      {eintragText(t.doc)}
                      {t.verzeichnis ? ` · läuft im Planlauf von ${t.verzeichnis.nummer || t.verzeichnis.titel} mit` : ''}
                      {stand ? (
                        <>
                          {' · '}
                          <span className="pll-vorschau">{stand}</span>
                        </>
                      ) : null}
                    </>,
                  );
                }),
              )}
              {gruppe(
                `Anderer Index (${abgleich.andererIndex.length}) – nicht ausgewählt`,
                abgleich.andererIndex.map((t) =>
                  zeile(
                    `i-${t.doc.id}-${t.code}`,
                    t.code,
                    eintragText(t.doc),
                    <span className="pll-warnung">
                      {`Die Liste nennt ${INDEX_LABEL[t.doc.kind]} ${indexZeigen(t)} – in der Planliste steht ${t.doc.index.trim()}. Einen neuen Stand erfassen Sie in der Planliste über „${indexWorte(t.doc).neu} …“.`}
                    </span>,
                  ),
                ),
              )}
              {gruppe(
                `Ohne Planlauf (${abgleich.ohneLauf.length}) – nicht ausgewählt`,
                abgleich.ohneLauf.map((t) =>
                  zeile(`o-${t.doc.id}`, t.code, eintragText(t.doc), <span className="pll-warnung">{ohneLaufText(t)}</span>),
                ),
              )}
              {gruppe(
                `Mehrdeutig (${abgleich.mehrdeutig.length}) – nicht ausgewählt`,
                abgleich.mehrdeutig.map((m) =>
                  zeile(
                    `m-${m.code}`,
                    m.code,
                    `${m.kandidaten.length === 1 ? 'passt zu' : `trifft ${m.kandidaten.length} Einträge:`} ${m.kandidaten
                      .map((d) => `${eintragText(d)} (${DOCUMENT_KIND_LABEL[d.kind]})`)
                      .join('; ')}`,
                    <span className="pll-warnung">
                      {m.ohneIndex
                        ? 'Der Eintrag führt keinen Index – ob die Endung ein Index oder ein weiteres Blatt ist, lässt sich nicht sicher sagen. Bitte in der Liste von Hand wählen.'
                        : m.unsichererIndex !== undefined
                          ? unsichererIndexText(m.kandidaten[0], m.unsichererIndex)
                          : 'Bitte in der Liste von Hand wählen.'}
                    </span>,
                  ),
                ),
              )}
              {gruppe(
                `Planpaket (${abgleich.pakete.length}) – nicht ausgewählt`,
                abgleich.pakete.map((t) =>
                  zeile(
                    `p-${t.doc.id}`,
                    t.code,
                    eintragText(t.doc),
                    <span className="pll-warnung">
                      Ein Planpaket hat keinen eigenen Planlauf – bitte die Codierungen seiner Pläne und
                      Planverzeichnisse einfügen.
                    </span>,
                  ),
                ),
              )}
              {gruppe(
                `Nicht gefunden (${abgleich.nichtGefunden.length})`,
                abgleich.nichtGefunden.map((code) => zeile(`n-${code}`, code, 'steht nicht in der Planliste')),
              )}
            </div>
            {abgleich.nichtGefunden.length > 0 ? (
              <p className="small muted">
                Neue Einträge legen Sie in der Planliste an – einzeln oder über „Excel-Import“.
              </p>
            ) : null}
            {anzahl > 0 && schritt ? (
              <Callout>
                „Schritte erledigen …“ ist danach mit „{schritt}“ vorbelegt – dem Schritt, der in allen gefundenen
                Planläufen ansteht.
              </Callout>
            ) : null}
            {anzahl > 0 && filterAktiv ? (
              <Callout>Die Filter der Planlaufliste werden dabei zurückgesetzt, damit alle Treffer zu sehen sind.</Callout>
            ) : null}
          </>
        ) : null}
      </div>
    </Modal>
  );
}
