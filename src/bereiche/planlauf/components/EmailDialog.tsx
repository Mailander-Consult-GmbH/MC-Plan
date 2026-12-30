/**
 * Vorbereitete E-Mail zu einem Prozessschritt – bzw. als Sammel-E-Mail an eine
 * Person zu mehreren Schritten: Vorlage wählen, Text prüfen, per
 * E-Mail-Programm (Outlook) öffnen. Jede vorbereitete
 * E-Mail wird an den Schritten vermerkt (Erinnerungen, Protokoll) – dieselbe
 * E-Mail (gleiche Vorlage, gleicher Empfänger, gleicher Betreff) in einem
 * geöffneten Dialog nur einmal, auch wenn „In Outlook öffnen“ bzw. „Text
 * kopieren“ mehrmals gedrückt wird (`useVermerkt`): Die Vermerke stehen im
 * Terminnachweis und in der Chronik und lassen sich nicht löschen. Nach dem
 * ersten Vermerk heißt der Weg hinaus „Fertig“, nicht „Abbrechen“.
 *
 * An Outlook geht nur, was im Feld „Empfänger“ eine E-Mail-Adresse ist
 * (`empfaengerAdressen` in domain/email.ts, mehrere mit „;“ oder „,“); sonst
 * sind „In Outlook öffnen“ und „Text kopieren“ gesperrt, und der Dialog sagt,
 * warum.
 *
 * Lauf und Schritt werden über ihre IDs frisch aus dem Bestand gelesen; die
 * übergebenen Objekte dienen nur als Rückfall.
 *
 * Empfänger ist die für den (ersten) Schritt zuständige Person – sieht eine
 * E-Mail-Regel des Workflows jemand anderen vor (`empfaengerId`, etwa eine
 * Funktion), geht die E-Mail an diese Person; vermerkt wird dann an den mit
 * `vermerk` genannten Schritten.
 */
import { useId, useRef, useState } from 'react';
import { EMAIL_ANLASS_LABEL, type ID, type PlanRun, type Project, type RunStep } from '../domain/types';
import {
  empfaengerAdressen,
  fehlendeAngaben,
  mailLinks,
  mailVorbereiten,
  ordnernameOffen,
  sammelMailVorbereiten,
  sammelVorlageVorschlagen,
  vorlageVorschlagen,
} from '../domain/email';
import { aktuelleSchritte, ampelFuerSchritt, kontaktName } from '../domain/engine';
import { vorlaufVon } from '../domain/zaehlweise';
import { useStore } from '../store/store';
import { useToast } from '../../../shared/toast';
import { Callout, Field, Modal, Select, TextArea, TextInput } from '../../../shared/ui';
import { Icon } from '../../../shared/icons';
import { formatDate } from '../../../shared/dates';
import type { MailPosten } from '../domain/mailRegeln';
import { erinnerungText } from './common';
import './planlauf.css';

/** Ein Schritt, zu dem die E-Mail vorbereitet wird. */
export type { MailPosten };

/**
 * Was ein geöffneter Dialog schon vermerkt hat (Kennungen der E-Mails):
 * `merken` gibt nur beim ersten Mal true zurück – nur dann wird vermerkt.
 * Geprüft wird am Ref, nicht am Zustand: So vermerken auch zwei Klicks kurz
 * nacheinander nur einmal (das Kopieren läuft asynchron). `anfang`: was ein
 * Dialog darunter für dieselbe Zeile schon vermerkt hat („Erneut …“ in „E-Mail
 * senden“).
 */
export function useVermerkt(anfang: readonly string[] = []) {
  const [liste, setListe] = useState<string[]>(() => [...anfang]);
  const stand = useRef(liste);
  const merken = (kennung: string): boolean => {
    if (stand.current.includes(kennung)) return false;
    stand.current = [...stand.current, kennung];
    setListe(stand.current);
    return true;
  };
  return { liste, merken };
}

/**
 * Hinweis der E-Mail-Dialoge, wenn es keine Vorlage gibt: Die Vorlagen gelten
 * für alle Projekte und stehen auf der Seite „Vorlagen“ im Reiter
 * „E-Mail-Texte“. `id` für `aria-describedby` eines gesperrten Knopfs.
 */
export function KeineVorlageHinweis({ id }: { id?: string }) {
  return (
    <div id={id}>
      <Callout ton="warn" icon="!">
        Es ist noch keine E-Mail-Vorlage hinterlegt. Legen Sie unter <strong>Vorlagen › E-Mail-Texte</strong> eine Vorlage an.
      </Callout>
    </div>
  );
}

export function EmailDialog({
  project: projectVorgabe,
  run: runVorgabe,
  step: stepVorgabe,
  runId,
  stepId,
  posten,
  vorlageId,
  empfaengerId,
  vermerk,
  schonVermerkt,
  onClose,
  onVermerkt,
}: {
  /** Ohne Angabe das Projekt des (ersten) Laufs. */
  project?: Project;
  run?: PlanRun;
  step?: RunStep;
  runId?: ID;
  stepId?: ID;
  /** Mehrere Schritte derselben Person: eine Sammel-E-Mail (Platzhalter {{liste}}). */
  posten?: MailPosten[];
  /** Im Workflow hinterlegte bzw. vorgewählte Vorlage (etwa „Versand“); ohne Angabe wird nach Anlass gewählt. */
  vorlageId?: string | null;
  /** Empfänger laut E-Mail-Regel (null = niemand hinterlegt); ohne Angabe die für den Schritt zuständige Person. */
  empfaengerId?: ID | null;
  /** Schritte, an denen die E-Mail vermerkt wird; ohne Angabe die Schritte der E-Mail. */
  vermerk?: MailPosten[];
  /**
   * Kennungen der E-Mails, die der Dialog darunter für diese Zeile schon vermerkt hat („Erneut …“ in „E-Mail
   * senden“) – dieselbe E-Mail wird dann nur noch geöffnet bzw. kopiert, nicht noch einmal vermerkt.
   */
  schonVermerkt?: readonly string[];
  onClose: () => void;
  /** Nach dem Vermerken der vorbereiteten E-Mail, mit ihrer Kennung (für `schonVermerkt`). */
  onVermerkt?: (kennung: string) => void;
}) {
  const { data, erinnerungenVermerken } = useStore();
  const toast = useToast();
  const { liste: vermerkt, merken } = useVermerkt(schonVermerkt);
  const hinweisId = useId();

  const gesucht: MailPosten[] = posten ?? [
    { runId: runVorgabe?.id ?? runId ?? '', stepId: stepVorgabe?.id ?? stepId ?? '' },
  ];
  const eintraege = gesucht.flatMap(({ runId: r, stepId: s }) => {
    const run = data.runs.find((x) => x.id === r) ?? (runVorgabe?.id === r ? runVorgabe : undefined);
    const step = run?.steps.find((x) => x.id === s) ?? (stepVorgabe?.id === s ? stepVorgabe : undefined);
    return run && step ? [{ run, step }] : [];
  });
  const erster = eintraege[0];
  const sammel = eintraege.length > 1;
  const project = projectVorgabe ?? data.projects.find((p) => p.id === erster?.run.projectId);
  const kontakt = data.contacts.find((c) => c.id === (empfaengerId !== undefined ? empfaengerId : erster?.step.contactId)) ?? null;
  const vorlauf = vorlaufVon(project);
  /** Je Schritt, ob er überfällig ist. */
  const ueberfaellig = eintraege.map(
    ({ run, step }) =>
      ampelFuerSchritt(step, vorlauf, aktuelleSchritte(run).some((s) => s.id === step.id)) === 'ueberfaellig',
  );
  const vorlagen = data.emailVorlagen;

  const [templateId, setTemplateId] = useState(() => {
    // Die im Workflow hinterlegte Vorlage hat Vorrang; mehrere Schritte nennt eine Sammelvorlage – die
    // Sammelmahnung nur, wenn alle überfällig sind (sammelVorlageVorschlagen)
    const hinterlegt = vorlageId ? vorlagen.find((v) => v.id === vorlageId) : undefined;
    const nachLage = sammel
      ? sammelVorlageVorschlagen(vorlagen, ueberfaellig)
      : vorlageVorschlagen(vorlagen, ueberfaellig.some(Boolean));
    return hinterlegt?.id ?? nachLage?.id ?? vorlagen[0]?.id ?? '';
  });
  const template = vorlagen.find((t) => t.id === templateId) ?? vorlagen[0];

  const vorbereitet =
    !template || !erster
      ? null
      : sammel
        ? sammelMailVorbereiten(template, { contact: kontakt, posten: eintraege, data })
        : project
          ? mailVorbereiten(template, { project, run: erster.run, step: erster.step, contact: kontakt, data })
          : null;

  const [an, setAn] = useState(vorbereitet?.an ?? '');
  const [betreff, setBetreff] = useState(vorbereitet?.betreff ?? '');
  const [text, setText] = useState(vorbereitet?.text ?? '');
  const [zuletztVorlage, setZuletztVorlage] = useState(templateId);

  // Beim Vorlagenwechsel Betreff und Text neu füllen. Der Empfänger hängt nicht an
  // der Vorlage, sondern an der Person – eine von Hand eingetragene Adresse bleibt stehen.
  if (zuletztVorlage !== templateId && vorbereitet) {
    setZuletztVorlage(templateId);
    setBetreff(vorbereitet.betreff);
    setText(vorbereitet.text);
  }

  // Nur eine E-Mail-Adresse (bzw. mehrere) geht an Outlook und wird vermerkt – keine andere Eingabe
  const adressen = empfaengerAdressen(an);
  const empfaenger = adressen?.join('; ') ?? '';
  const { mailto, zuLang } = mailLinks(empfaenger, betreff, text);
  /** Dieselbe E-Mail: gleiche Vorlage, gleicher Empfänger, gleicher Betreff. */
  const kennung = [template?.id ?? '', empfaenger.toLowerCase(), betreff.trim()].join('\n');
  /** Diese E-Mail ist in diesem Dialog (bzw. für diese Zeile von „E-Mail senden“) schon vermerkt. */
  const schon = vermerkt.includes(kennung);

  /**
   * Vermerkt die vorbereitete E-Mail an allen Schritten (Erinnerungen, Protokoll) – dieselbe E-Mail nur einmal;
   * gibt zurück, ob vermerkt wurde.
   */
  const merkeVersand = (weg: 'outlook' | 'kopie'): boolean => {
    if (!merken(kennung)) return false;
    erinnerungenVermerken(
      (vermerk ?? eintraege.map(({ run, step }) => ({ runId: run.id, stepId: step.id }))).map(({ runId: r, stepId: s }) => ({
        runId: r,
        stepId: s,
        erinnerung: {
          contactId: kontakt?.id ?? null,
          kontaktName: kontaktName(kontakt ?? undefined),
          an: empfaenger,
          betreff,
          anlass: template?.anlass ?? null,
          weg,
        },
      })),
    );
    onVermerkt?.(kennung);
    return true;
  };

  /** Öffnet Outlook auf dem Rechner (Standard-Mailprogramm) – auch erneut, dann ohne neuen Vermerk. */
  const inOutlook = () => {
    window.location.href = mailto;
    toast(
      merkeVersand('outlook')
        ? 'Outlook wird mit der vorbereiteten E-Mail geöffnet.'
        : 'Outlook wird erneut geöffnet – die E-Mail ist schon vermerkt.',
    );
    onClose();
  };

  const kopieren = async () => {
    try {
      await navigator.clipboard.writeText(`An: ${empfaenger}\nBetreff: ${betreff}\n\n${text}`);
      toast(merkeVersand('kopie') ? 'E-Mail in die Zwischenablage kopiert.' : 'E-Mail erneut kopiert – vermerkt ist sie schon.');
    } catch {
      toast('Kopieren nicht möglich – bitte Text manuell markieren.');
    }
  };

  const luecken = fehlendeAngaben(text);

  if (!erster) {
    return (
      <Modal titel="E-Mail vorbereiten" onClose={onClose}>
        <Callout ton="warn" icon="!">
          Der Schritt ist nicht mehr vorhanden.
        </Callout>
      </Modal>
    );
  }

  if (!template) {
    return (
      <Modal titel="Keine E-Mail-Vorlage" onClose={onClose}>
        <KeineVorlageHinweis />
      </Modal>
    );
  }

  // Bisherige Erinnerungen im laufenden Durchlauf
  const bisher = sammel
    ? []
    : (erster.step.erinnerungen ?? []).filter((e) => e.durchlauf === null || e.durchlauf === erster.step.durchlauf);

  /** Der Kontakt hat keine Adresse – der Dialog sagt es und nennt, wo sie nachzutragen ist. */
  const ohneAdresse = kontakt !== null && !kontakt.email.trim();
  const ids = { person: `${hinweisId}-person`, feld: `${hinweisId}-feld`, lang: `${hinweisId}-lang` };
  /** Warum „In Outlook öffnen“ gesperrt ist: als Tooltip, die Erklärung im Dialog über `aria-describedby`. */
  const sperre = adressen
    ? zuLang
      ? { grund: 'Zu lang für die Übergabe an Outlook – siehe Hinweis', beschreibung: ids.lang }
      : null
    : an.trim()
      ? { grund: 'Im Feld „Empfänger“ steht keine gültige E-Mail-Adresse', beschreibung: ids.feld }
      : ohneAdresse
        ? {
            grund: `Bei ${kontaktName(kontakt)} ist keine E-Mail-Adresse hinterlegt`,
            beschreibung: `${ids.person} ${ids.feld}`,
          }
        : { grund: 'Kein Empfänger eingetragen', beschreibung: kontakt ? ids.feld : `${ids.person} ${ids.feld}` };

  return (
    <Modal
      titel={sammel ? 'Sammel-E-Mail für Outlook vorbereiten' : 'E-Mail für Outlook vorbereiten'}
      sub={sammel ? `${eintraege.length} Schritte · ${kontaktName(kontakt ?? undefined) || 'ohne Person'}` : `${erster.step.name} · ${erster.run.name}`}
      wide
      onClose={onClose}
      klickDanebenSchliesst={false}
      footer={
        <>
          {/* Nach dem ersten Vermerk nimmt der Weg hinaus nichts zurück – „Fertig“; ist diese E-Mail vermerkt, als Hauptknopf */}
          <button type="button" className={schon ? 'btn btn-primary' : 'btn'} onClick={onClose}>
            {vermerkt.length > 0 ? 'Fertig' : 'Abbrechen'}
          </button>
          <button
            type="button"
            className={schon ? 'btn btn-outline' : 'btn btn-primary'}
            onClick={inOutlook}
            disabled={sperre !== null}
            title={
              sperre ? sperre.grund : schon ? 'Öffnet die E-Mail noch einmal in Outlook – vermerkt ist sie schon' : undefined
            }
            aria-describedby={sperre?.beschreibung}
          >
            {/* Zu lang: Die E-Mail wurde kopiert, nicht geöffnet – der gesperrte Knopf behält seinen Namen */}
            <Icon name="mail" size={14} /> {schon && !zuLang ? 'Erneut öffnen' : 'In Outlook öffnen'}
          </button>
        </>
      }
    >
      <div className="stack" style={{ gap: 14 }}>
        {!kontakt ? (
          <div id={ids.person}>
            <Callout ton="warn" icon="!">
              Für diese E-Mail ist keine Person unter „Funktion“ hinterlegt – bitte Empfänger von Hand
              eintragen.
            </Callout>
          </div>
        ) : null}
        {ohneAdresse ? (
          <div id={ids.person}>
            <Callout ton="warn" icon="!">
              Bei {kontaktName(kontakt)} ist keine E-Mail-Adresse hinterlegt – bitte im Projekt unter „Funktion“ bei der
              Person ergänzen oder hier eintragen.
            </Callout>
          </div>
        ) : null}
        {luecken.length > 0 ? (
          <Callout ton="warn" icon="!">
            Im Text fehlen Angaben: {luecken.join(', ')}. Bitte bei der Person unter „Funktion“ ergänzen bzw. im
            Text von Hand eintragen.
          </Callout>
        ) : null}
        {ordnernameOffen(text) ? (
          <Callout>Im Text steht noch „ORDNERNAME EINFÜGEN“ – bitte durch den Ordnernamen ersetzen.</Callout>
        ) : null}
        {zuLang ? (
          <div id={ids.lang}>
            <Callout ton="warn" icon="!">
              Die E-Mail ist zu lang, um sie direkt an Outlook zu übergeben.{' '}
              <button
                type="button"
                className="btn btn-sm btn-outline"
                onClick={kopieren}
                disabled={!adressen}
                title={adressen ? undefined : 'Bitte zuerst einen Empfänger eintragen'}
                aria-describedby={adressen ? undefined : ids.feld}
              >
                {schon ? 'Erneut kopieren' : 'Text kopieren'}
              </button>{' '}
              und in eine neue E-Mail einfügen.{schon ? ' Die E-Mail ist vermerkt.' : ''}
            </Callout>
          </div>
        ) : null}

        {sammel ? (
          <div className="pl-liste">
            {eintraege.map(({ run, step }) => (
              <span key={`${run.id}/${step.id}`}>
                {step.name} · {run.name} · Soll {formatDate(step.sollDatum)}
              </span>
            ))}
          </div>
        ) : null}

        <div className="form-grid">
          {/* Vorlage und Empfänger je über die halbe Breite – die Namen der Vorlagen sind lang */}
          <div className="full grid gap-[14px] sm:grid-cols-2">
            <Field label="Vorlage">
              <Select
                value={templateId}
                onChange={setTemplateId}
                options={vorlagen.map((t) => ({
                  value: t.id,
                  label: `${t.name} · ${EMAIL_ANLASS_LABEL[t.anlass]}`,
                }))}
              />
            </Field>
            <Field label="Empfänger">
              {/* Kein type="email": Das Feld nimmt auch mehrere Adressen, mit „;“ getrennt */}
              <TextInput
                value={an}
                onChange={setAn}
                inputMode="email"
                autoCapitalize="off"
                spellCheck={false}
                placeholder="name@firma.de"
                aria-invalid={!adressen && an.trim() ? true : undefined}
                aria-describedby={adressen ? undefined : ids.feld}
              />
              {adressen ? null : (
                <span id={ids.feld} className="hint text-orange-text" role="status">
                  Bitte eine gültige E-Mail-Adresse eintragen – mehrere mit „;“ trennen.
                </span>
              )}
            </Field>
          </div>
          <Field label="Betreff" full>
            <TextInput value={betreff} onChange={setBetreff} />
          </Field>
          <Field label="Nachricht" full>
            <TextArea value={text} onChange={setText} rows={14} />
          </Field>
        </div>

        {bisher.length > 0 ? (
          <div className="pl-liste">
            {bisher.slice(-3).map((e) => (
              <span key={e.zeitpunkt}>{erinnerungText(e)}</span>
            ))}
          </div>
        ) : null}
      </div>
    </Modal>
  );
}
