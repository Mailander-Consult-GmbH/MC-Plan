/**
 * Projektübergreifende Vorlagen.
 *
 * Hier stehen die Excel-Vorlagen für den Upload von Plänen und Kontakten
 * sowie die Standardtexte der E-Mails. Die Texte arbeiten mit Bausteinen –
 * Platzhaltern, die beim Vorbereiten einer E-Mail aus Projekt, Plan, Schritt
 * und Empfänger befüllt werden.
 */
import { useMemo, useRef, useState } from 'react';
import { EMAIL_ANLASS_LABEL, type EmailAnlass, type EmailTemplate } from '../domain/types';
import {
  BEISPIEL_WERTE,
  PLATZHALTER,
  PLATZHALTER_KATEGORIEN,
  absenderWerte,
  fuelleVorlage,
  mailHtml,
  type PlatzhalterKategorie,
} from '../domain/email';
import { rollenVorlageLaden, planVorlageLaden } from '../domain/importVorlagen';
import { istVersandVorlage, vorlageVerwendetIn } from '../domain/mailRegeln';
import { standardVorlagen } from '../domain/seed';
import { newId, useStore } from '../store/store';
import { useAusgangsstand, useVerwerfenFrage } from '../components/Verwerfen';
import { useToast } from '../../../shared/toast';
import { AufklappMenue } from '../../../shared/menue';
import {
  Badge,
  Callout,
  Card,
  CardHeader,
  Field,
  Modal,
  Select,
  TextInput,
  Reiter,
} from '../../../shared/ui';
import { Icon } from '../../../shared/icons';
import {
  BausteinEditor,
  type BausteinEditorGriff,
  type BausteinTon,
  type BausteinVerzeichnis,
} from '../../../shared/bausteinEditor';
import './vorlagen.css';

/** Die Excel-Vorlagen der Importe – in der Liste stehen nur Name und Herunterladen. */
const EXCEL_VORLAGEN: { name: string; laden: () => void }[] = [
  { name: 'Planliste', laden: planVorlageLaden },
  { name: 'Funktion', laden: rollenVorlageLaden },
];

type Seite = 'mail' | 'listen';

export function Vorlagen() {
  const { data, setEmailVorlage, deleteEmailVorlage, mitgelieferteVorlageWiederherstellen } = useStore();
  const toast = useToast();
  const [seite, setSeite] = useState<Seite>('mail');
  const [dialog, setDialog] = useState<{ template?: EmailTemplate } | null>(null);
  const [loeschen, setLoeschen] = useState<EmailTemplate | null>(null);
  const [wiederherstellen, setWiederherstellen] = useState(false);
  const wiederherstellenKnopf = useRef<HTMLButtonElement>(null);
  const neuKnopf = useRef<HTMLButtonElement>(null);
  // Gelöschte mitgelieferte Vorlagen – „Mitgelieferte Vorlage wiederherstellen“ holt sie zurück
  const fehlendeMitgelieferte = useMemo(
    () => standardVorlagen().filter((v) => !data.emailVorlagen.some((x) => x.id === v.id)),
    [data.emailVorlagen],
  );

  return (
    <div className="stack">
      <Reiter<Seite>
        wahl={seite}
        onWahl={setSeite}
        optionen={[
          { wert: 'mail', label: 'E-Mail-Texte' },
          { wert: 'listen', label: 'Excel-Vorlagen' },
        ]}
      />

      {seite === 'listen' ? (
        <>
          <p className="muted small" style={{ maxWidth: 720 }}>
            Die Vorlagen enthalten die erwarteten Spalten und einige Beispielzeilen. Eingelesen werden sie im
            Projekt unter <strong>Planliste</strong> bzw. <strong>Funktion</strong> über
            <em> Excel-Import</em>.
          </p>

          <Card>
            <CardHeader titel="Excel-Vorlagen" sub={`${EXCEL_VORLAGEN.length} Vorlagen`} />
            {EXCEL_VORLAGEN.map((v) => (
              <div className="list-row" key={v.name}>
                <span className="tertiary" style={{ display: 'flex' }}>
                  <Icon name="plan" size={17} />
                </span>
                <strong style={{ flex: 1, minWidth: 0 }}>{v.name}</strong>
                <button type="button" className="btn btn-sm btn-outline" onClick={v.laden}>
                  <Icon name="export" size={13} /> Herunterladen
                </button>
              </div>
            ))}
          </Card>
        </>
      ) : (
        <>
          <div className="row-between wrap">
            <p className="muted small" style={{ maxWidth: 680 }}>
              Diese Texte stehen in allen Projekten zur Verfügung. Die farbigen Bausteine sind Platzhalter – sie
              werden beim Vorbereiten einer E-Mail aus Projekt, Plan, Schritt und Empfänger befüllt.
            </p>
            <div className="row wrap">
              {fehlendeMitgelieferte.length > 0 ? (
                <button
                  ref={wiederherstellenKnopf}
                  type="button"
                  className="btn btn-outline"
                  aria-haspopup="menu"
                  aria-expanded={wiederherstellen}
                  onClick={() => setWiederherstellen((o) => !o)}
                >
                  <Icon name="rueckgaengig" size={14} /> Mitgelieferte Vorlage wiederherstellen
                </button>
              ) : null}
              <button ref={neuKnopf} type="button" className="btn btn-primary" onClick={() => setDialog({})}>
                <Icon name="plus" size={14} /> Neue Vorlage
              </button>
            </div>
          </div>
          {wiederherstellen && fehlendeMitgelieferte.length > 0 ? (
            <AufklappMenue
              anker={wiederherstellenKnopf}
              titel="Gelöschte mitgelieferte Vorlagen"
              eintraege={fehlendeMitgelieferte.map((v) => ({
                key: v.id,
                inhalt: v.name,
                onWaehle: () => {
                  const letzte = fehlendeMitgelieferte.length === 1;
                  mitgelieferteVorlageWiederherstellen(v.id);
                  setWiederherstellen(false);
                  toast(`Vorlage „${v.name}“ wiederhergestellt.`);
                  // Mit der letzten fehlenden Vorlage entfällt der Knopf – der Fokus geht an den Nachbarn
                  // „Neue Vorlage“, sonst fiele er auf body (das Menü gibt ihn nur an einen vorhandenen Knopf zurück)
                  if (letzte) requestAnimationFrame(() => neuKnopf.current?.focus({ preventScroll: true }));
                },
              }))}
              onSchliessen={(fokusZurueck) => {
                setWiederherstellen(false);
                if (fokusZurueck) wiederherstellenKnopf.current?.focus();
              }}
            />
          ) : null}

          <Card>
            <CardHeader titel="E-Mail-Vorlagen" sub={`${data.emailVorlagen.length} ${data.emailVorlagen.length === 1 ? 'Vorlage' : 'Vorlagen'}`} />
            {data.emailVorlagen.length === 0 ? (
              <div className="card-pad">
                <Callout ton="warn" icon="!">
                  Ohne Vorlage kann keine E-Mail vorbereitet werden.
                </Callout>
              </div>
            ) : (
              data.emailVorlagen.map((t) => (
                <div className="list-row" key={t.id}>
                  <span className="tertiary" style={{ display: 'flex' }}>
                    <Icon name="mail" size={17} />
                  </span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="row wrap" style={{ gap: 8 }}>
                      <strong>{t.name}</strong>
                      <AnlassBadge anlass={t.anlass} />
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-sm btn-outline"
                    onClick={() => setDialog({ template: t })}
                  >
                    Bearbeiten
                  </button>
                  <button
                    type="button"
                    className="btn-icon"
                    onClick={() => setLoeschen(t)}
                    aria-label="Vorlage löschen"
                  >
                    <Icon name="loeschen" size={15} />
                  </button>
                </div>
              ))
            )}
          </Card>
        </>
      )}

      {dialog ? (
        <MailVorlagenDialog
          template={dialog.template}
          onSpeichern={(t) => {
            setEmailVorlage(t);
            toast(dialog.template ? 'Vorlage gespeichert.' : 'Vorlage angelegt.');
          }}
          onClose={() => setDialog(null)}
        />
      ) : null}

      {loeschen ? (
        <VorlageLoeschen
          vorlage={loeschen}
          onConfirm={() => {
            deleteEmailVorlage(loeschen.id);
            toast('Vorlage gelöscht.');
          }}
          onClose={() => setLoeschen(null)}
        />
      ) : null}
    </div>
  );
}

/** Höchstens so viele Planläufe je Projekt nennt die Rückfrage beim Namen. */
const LAEUFE_JE_PROJEKT = 5;

/**
 * Rückfrage „Vorlage löschen?“: nennt die Workflows, Projektvarianten und
 * laufenden Planläufe, deren E-Mail-Regeln die Vorlage fest gewählt haben
 * (`vorlageVerwendetIn`). Deren Regeln wählen danach die zur Lage passende
 * Vorlage; die Ablaufprüfung im Workflow-Editor meldet sie. Ist sie die letzte
 * Versand-Vorlage (`istVersandVorlage`), nennt die Rückfrage die Folge für die
 * Versandmail – sie ist in keiner Regel fest gewählt und fiele sonst nicht auf.
 */
function VorlageLoeschen({ vorlage, onConfirm, onClose }: { vorlage: EmailTemplate; onConfirm: () => void; onClose: () => void }) {
  const { data } = useStore();
  const { workflows, varianten, laeufe } = useMemo(() => vorlageVerwendetIn(data, vorlage.id), [data, vorlage.id]);
  const projektName = (id: string) => data.projects.find((p) => p.id === id)?.name ?? 'unbekanntes Projekt';
  const namen = (liste: { name: string }[]) => liste.map((x) => `„${x.name}“`).join(', ');
  const laufProjekte = [...new Set(laeufe.map((r) => r.projectId))];
  const mitgeliefert = standardVorlagen().some((v) => v.id === vorlage.id);
  const letzteVersandVorlage =
    istVersandVorlage(vorlage) && !data.emailVorlagen.some((v) => v.id !== vorlage.id && istVersandVorlage(v));
  return (
    <Modal
      titel="Vorlage löschen?"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Abbrechen
          </button>
          <button
            type="button"
            className="btn btn-primary btn-rot"
            onClick={() => {
              onConfirm();
              onClose();
            }}
          >
            Löschen
          </button>
        </>
      }
    >
      <div className="stack">
        <p className="muted">„{vorlage.name}“ steht dann in keinem Projekt mehr zur Verfügung.</p>
        {letzteVersandVorlage ? (
          <Callout ton="warn" icon="!">
            Sie ist die einzige Vorlage für die Versandmail: „Versandmail …“ und „E-Mail senden“ nach einem Versandschritt
            nehmen danach eine andere Vorlage – ohne die Liste der Unterlagen nach Planpaketen.
          </Callout>
        ) : null}
        {workflows.length + varianten.length + laeufe.length > 0 ? (
          <>
            <p className="muted">Fest gewählt ist sie in den E-Mail-Regeln von:</p>
            <ul className="list-disc pl-5 text-zweitrangig flex flex-col gap-1">
              {workflows.length > 0 ? (
                <li>
                  {workflows.length === 1 ? 'Workflow' : 'Workflows'} {namen(workflows)}
                </li>
              ) : null}
              {varianten.length > 0 ? (
                <li>
                  {varianten.length === 1 ? 'Projektvariante' : 'Projektvarianten'}{' '}
                  {varianten.map((t) => `„${t.name}“ (${projektName(t.projectId ?? '')})`).join(', ')}
                </li>
              ) : null}
              {laufProjekte.map((projectId) => {
                const imProjekt = laeufe.filter((r) => r.projectId === projectId);
                const weitere = imProjekt.length - LAEUFE_JE_PROJEKT;
                return (
                  <li key={projectId}>
                    {imProjekt.length === 1 ? 'laufendem Planlauf' : `${imProjekt.length} laufenden Planläufen`} in „
                    {projektName(projectId)}“: {namen(imProjekt.slice(0, LAEUFE_JE_PROJEKT))}
                    {weitere > 0 ? ` und ${weitere} weiteren` : ''}
                  </li>
                );
              })}
            </ul>
            <p className="muted">
              Diese Regeln wählen danach die zur Lage passende Vorlage; die Ablaufprüfung im Workflow-Editor meldet sie.
            </p>
          </>
        ) : null}
        {mitgeliefert ? (
          <p className="muted small">
            Eine mitgelieferte Vorlage holen Sie über „Mitgelieferte Vorlage wiederherstellen“ zurück.
          </p>
        ) : null}
      </div>
    </Modal>
  );
}

/** Farbe je Gruppe der Platzhalter. */
const KATEGORIE_TON: Record<PlatzhalterKategorie, BausteinTon> = {
  empfaenger: 'blau',
  plan: 'gruen',
  termine: 'orange',
  versand: 'lila',
  sonstiges: 'grau',
};

/** Beschriftung, Farbe und Tooltip der Bausteine im Editor. */
const BAUSTEINE: BausteinVerzeichnis = Object.fromEntries(
  PLATZHALTER.map((p) => [
    p.schluessel,
    { label: p.label, ton: KATEGORIE_TON[p.kategorie], titel: `${p.beschreibung}\nBeispiel: ${p.beispiel}` },
  ]),
);

const ANLASS_TON: Record<EmailAnlass, 'orange' | 'red' | 'green' | 'purple' | 'blue'> = {
  erinnerung: 'orange',
  ueberfaellig: 'red',
  freigabe: 'green',
  uebergabe: 'purple',
  allgemein: 'blue',
};

/** Anlass als farbiges Badge. */
function AnlassBadge({ anlass }: { anlass: EmailAnlass }) {
  return <Badge ton={ANLASS_TON[anlass]}>{EMAIL_ANLASS_LABEL[anlass]}</Badge>;
}

type Feld = 'betreff' | 'text';

function MailVorlagenDialog({
  template,
  onSpeichern,
  onClose,
}: {
  template?: EmailTemplate;
  onSpeichern: (t: EmailTemplate) => void;
  onClose: () => void;
}) {
  const { data } = useStore();
  const toast = useToast();
  // Vorschau: Beispielwerte, der Absender wie in einer E-Mail (absenderWerte)
  const werte = { ...BEISPIEL_WERTE, ...absenderWerte(data.bearbeiter) };
  const betreffRef = useRef<BausteinEditorGriff>(null);
  const textRef = useRef<BausteinEditorGriff>(null);
  // Zuletzt bearbeitetes Feld – dort fügen die Knöpfe ein
  const [ziel, setZiel] = useState<Feld>('text');
  // Schmale Ansicht: Bearbeiten oder Vorschau; breit stehen beide nebeneinander
  const [ansicht, setAnsicht] = useState<'bearbeiten' | 'vorschau'>('bearbeiten');
  const [form, setForm] = useState<EmailTemplate>(
    template ?? {
      id: newId('mail'),
      name: '',
      anlass: 'erinnerung',
      betreff: '[{{projekt.nummer}}] {{schritt}} – {{plan.nummer}}',
      // Ohne Gruß und Absender wie die mitgelieferten Vorlagen – Outlook hängt die Signatur an
      text: `{{anrede}}

zum Planlauf {{plan.nummer}} „{{plan}}“ steht der Schritt „{{schritt}}“ an.
Der Soll-Termin ist der {{soll}} ({{frist}}).`,
    },
  );

  const verwerfen = useVerwerfenFrage({
    geaendert: useAusgangsstand(form).geaendert,
    text: template ? 'Die Änderungen an dieser Vorlage gehen verloren.' : 'Die neue Vorlage geht verloren.',
    onClose,
  });

  const einfuegen = (schluessel: string) => {
    (ziel === 'betreff' ? betreffRef : textRef).current?.einfuegen(schluessel);
  };

  const speichern = () => {
    if (!form.name.trim()) {
      toast('Bitte einen Namen angeben.');
      return;
    }
    onSpeichern(form);
    onClose();
  };

  return (
    <Modal
      titel={form.name.trim() || (template ? 'E-Mail-Vorlage' : 'Neue E-Mail-Vorlage')}
      sub={
        <span className="row wrap" style={{ gap: 8 }}>
          <AnlassBadge anlass={form.anlass} />
          <span>Platzhalter werden beim Vorbereiten der E-Mail automatisch befüllt</span>
        </span>
      }
      wide
      klasse="vl-dialog"
      onClose={verwerfen.schliessen}
      klickDanebenSchliesst={false}
      footer={
        <>
          <button type="button" className="btn" onClick={verwerfen.schliessen}>
            Abbrechen
          </button>
          <button type="button" className="btn btn-primary" onClick={speichern}>
            Speichern
          </button>
        </>
      }
    >
      <div className="vl-editor" data-ansicht={ansicht}>
        <Reiter
          className="vl-umschalter"
          wahl={ansicht}
          onWahl={setAnsicht}
          optionen={[
            { wert: 'bearbeiten', label: 'Bearbeiten' },
            { wert: 'vorschau', label: 'Vorschau' },
          ]}
        />

        <div className="vl-bearbeiten">
          <section className="vl-gruppe">
            <h3 className="vl-gruppe-titel">Allgemein</h3>
            <div className="form-grid">
              <Field label="Name der Vorlage">
                <TextInput value={form.name} onChange={(v) => setForm({ ...form, name: v })} />
              </Field>
              <Field
                label="Anlass"
                hint="Vorgewählt wird die oberste passende Vorlage; beim Erinnern mehrerer Schritte stehen nur Erinnerungen und Mahnungen zur Wahl."
              >
                <Select
                  value={form.anlass}
                  onChange={(v) => setForm({ ...form, anlass: v as EmailAnlass })}
                  options={Object.entries(EMAIL_ANLASS_LABEL).map(([value, label]) => ({ value, label }))}
                />
              </Field>
            </div>
          </section>

          <section className="vl-gruppe">
            <h3 className="vl-gruppe-titel">Inhalt</h3>
            <div className="field">
              <label onClick={() => betreffRef.current?.fokus()}>Betreff</label>
              <BausteinEditor
                griff={betreffRef}
                wert={form.betreff}
                onChange={(v) => setForm((f) => ({ ...f, betreff: v }))}
                bausteine={BAUSTEINE}
                einzeilig
                label="Betreff"
                leer="Betreff eingeben …"
                onFokus={() => setZiel('betreff')}
              />
            </div>

            <div className="vl-palette" role="group" aria-label="Platzhalter einfügen">
              <div className="row-between wrap" style={{ gap: 6 }}>
                <strong className="small">Platzhalter einfügen</strong>
                <span className="small tertiary">
                  fügt in <strong>{ziel === 'betreff' ? 'Betreff' : 'Text'}</strong> an der Schreibmarke ein
                </span>
              </div>
              {PLATZHALTER_KATEGORIEN.map((k) => (
                <div className="vl-palette-zeile" key={k.id}>
                  <span className="vl-palette-kat">{k.label}</span>
                  <div className="row wrap" style={{ gap: 6 }}>
                    {PLATZHALTER.filter((p) => p.kategorie === k.id).map((p) => (
                      <button
                        key={p.schluessel}
                        type="button"
                        className={`bst-knopf bst-ton-${KATEGORIE_TON[k.id]}`}
                        title={`${p.beschreibung}\nBeispiel: ${p.beispiel}`}
                        // Schreibmarke und Auswahl im Feld bleiben beim Klick erhalten
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => einfuegen(p.schluessel)}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <div className="field">
              <label onClick={() => textRef.current?.fokus()}>Text</label>
              <BausteinEditor
                griff={textRef}
                wert={form.text}
                onChange={(v) => setForm((f) => ({ ...f, text: v }))}
                bausteine={BAUSTEINE}
                label="Text"
                leer="Text der E-Mail …"
                zeilen={12}
                onFokus={() => setZiel('text')}
              />
            </div>
          </section>
        </div>

        <aside className="vl-vorschau" aria-label="Vorschau">
          <div className="row-between wrap" style={{ gap: 6 }}>
            <h3 className="vl-gruppe-titel">Vorschau</h3>
            <span className="small tertiary">mit Beispielwerten eines Planlaufs</span>
          </div>
          <div className="vl-mail">
            <dl className="vl-mail-kopf">
              <dt>An</dt>
              <dd>{BEISPIEL_WERTE.empfaenger}</dd>
              <dt>Betreff</dt>
              <dd>
                <strong>{fuelleVorlage(form.betreff, werte)}</strong>
              </dd>
            </dl>
            {/* mailHtml maskiert den Text selbst */}
            <div className="vl-mail-text" dangerouslySetInnerHTML={{ __html: mailHtml(fuelleVorlage(form.text, werte)) }} />
          </div>
        </aside>
      </div>
      {verwerfen.frage}
    </Modal>
  );
}
