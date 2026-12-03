/**
 * Sammel-Erinnern („Erinnern …“ im Reiter „Planläufe“ und in der Fristenliste):
 * eine Sammel-E-Mail je Person über alle ihre anstehenden Schritte in den
 * gewählten Planläufen bzw. – mit `schritte` (Fristenliste) – über die gewählten
 * Schritte, auch aus mehreren Projekten (email.sammelMailVorbereiten,
 * Platzhalter {{liste}} und {{projekte}}).
 *
 * „Person“ ist eine E-Mail-Adresse: Kontakte gehören je einem Projekt, wer in
 * mehreren Projekten mitarbeitet, hat mehrere – mit derselben Adresse erhält er
 * eine E-Mail. Ohne Adresse zählt der Kontakt allein.
 *
 * Je Person eine Zeile mit der Schaltfläche „In Outlook öffnen“, denn ein Browser öffnet je Klick nur eine E-Mail. Vermerkt
 * werden nur die Schritte der angeklickten Person (Erinnerungen, Protokoll) –
 * jeder an seinem eigenen Kontakt, also im Kontakt seines Projekts.
 * Wird die E-Mail-Verknüpfung zu lang (MAILTO_GRENZE), bleibt nur „Text kopieren“.
 *
 * Als Versandmail (`art="versand"`, „Versandmail …“): je Empfänger und
 * Anliegen eine E-Mail mit der Vorlage „Versand“ über alle gewählten Pläne, die
 * an einem Versandschritt stehen (email.versandPosten) – Empfänger ist, wer
 * nach dem Versandschritt zuständig ist. Vermerkt wird am anstehenden Schritt.
 * So öffnet ihn auch „Versandmail …“ an einem eigenen Versandschritt (Übersicht,
 * Fristen, Planlaufliste, Planlauf) für diesen einen Lauf.
 *
 * An die eigene Person geht nichts (mailRegeln.anEigenePerson): Eigene Schritte
 * – Funktion Planlaufmanagement bzw. der eigene Kontakt – bleiben außen vor und
 * werden gezählt genannt.
 */
import { useState } from 'react';
import { formatDate } from '../../../shared/dates';
import { ampelFuerSchritt, kontaktName } from '../domain/engine';
import { vorlaufVon } from '../domain/zaehlweise';
import {
  fehlendeAngaben,
  sammelMailVorbereiten,
  versandPosten,
  vorlageVorschlagen,
  type SammelPosten,
} from '../domain/email';
import { anstehendeSchritte } from '../domain/uebersicht';
import { anEigenePerson } from '../domain/mailRegeln';
import { EMAIL_ANLASS_LABEL, VERSAND_ANLIEGEN_LABEL, type Contact, type ID, type VersandAnliegen } from '../domain/types';
import { useStore } from '../store/store';
import { useToast } from '../../../shared/toast';
import { Callout, Field, Modal, Select } from '../../../shared/ui';
import { Icon } from '../../../shared/icons';
import './auswahl.css';

type Weg = 'outlook' | 'web' | 'kopie';

/** Ein Schritt, an dem vermerkt wird, mit dem Kontakt, an den die E-Mail dort ging. */
type Vermerk = SammelPosten & { kontakt: Contact };

/** Eine E-Mail: Person (Adresse), ihre Pläne und die Schritte, an denen vermerkt wird. */
interface Gruppe {
  schluessel: string;
  /** Kontakt für Anrede und Anzeige – der des ersten Schritts. */
  kontakt: Contact;
  posten: SammelPosten[];
  vermerk: Vermerk[];
  anliegen: VersandAnliegen | null;
}

/** Wer eine E-Mail bekommt: die Adresse (ohne Groß-/Kleinschreibung), ohne Adresse der Kontakt. */
function empfaengerSchluessel(kontakt: Contact): string {
  const adresse = kontakt.email.trim().toLowerCase();
  return adresse ? `mail:${adresse}` : `kontakt:${kontakt.id}`;
}

const WEG_TEXT: Record<Weg, string> = {
  outlook: 'in Outlook geöffnet',
  web: 'in Outlook im Web geöffnet',
  kopie: 'in die Zwischenablage kopiert',
};

export function SammelErinnern({
  runIds: gewaehlteLaeufe = [],
  schritte,
  hinweise = [],
  art = 'erinnern',
  onClose,
}: {
  /** „erinnern“: anstehende Schritte je Person; „versand“: Versandmail je Empfänger. */
  art?: 'erinnern' | 'versand';
  /** Die gewählten Planläufe (aus der Auswahl aufgelöst, ohne Dubletten). */
  runIds?: ID[];
  /**
   * Nur diese Schritte (Fristenliste, nur „erinnern“) – sie dürfen aus
   * verschiedenen Projekten stammen; was nicht mehr ansteht, entfällt.
   */
  schritte?: { runId: ID; stepId: ID }[];
  /** Hinweise zur Auflösung – etwa „wirkt auf den Planlauf von …“. */
  hinweise?: string[];
  onClose: () => void;
}) {
  const { data, erinnerungenVermerken } = useStore();
  const toast = useToast();
  /** Je E-Mail (Gruppe), wie sie zuletzt vorbereitet wurde. */
  const [vermerkt, setVermerkt] = useState<Record<string, Weg>>({});
  const versand = art === 'versand';

  const nurSchritte = !versand && schritte !== undefined;
  const runIds = nurSchritte ? [...new Set((schritte ?? []).map((s) => s.runId))] : gewaehlteLaeufe;
  const gewaehlt = (runId: ID, stepId: ID) =>
    !nurSchritte || (schritte ?? []).some((s) => s.runId === runId && s.stepId === stepId);
  // Anstehende Schritte der gewählten Läufe, frisch aus dem Bestand
  const laeufe = runIds.flatMap((id) => {
    const run = data.runs.find((r) => r.id === id);
    return run && run.status === 'laufend' ? [run] : [];
  });
  type Posten = SammelPosten & { vermerk: SammelPosten; anliegen: VersandAnliegen | null };
  const allePosten: Posten[] = laeufe.flatMap((run): Posten[] =>
    versand
      ? versandPosten(run).map((p) => ({ run, step: p.step, vermerk: { run, step: p.vermerk }, anliegen: p.anliegen }))
      : anstehendeSchritte(run)
          .filter((step) => gewaehlt(run.id, step.id))
          .map((step) => ({ run, step, vermerk: { run, step }, anliegen: null })),
  );
  // Schritte der eigenen Person (Planlaufmanagement) – an sie geht keine E-Mail
  const eigen = (p: Posten) => anEigenePerson(data.contacts, p.step.contactId, p.step.roleName);
  const posten = allePosten.filter((p) => !eigen(p));
  const eigene = allePosten.length - posten.length;
  const ohneVersand = versand ? laeufe.filter((r) => !allePosten.some((p) => p.run.id === r.id)) : [];
  const vorlauf = (p: SammelPosten) => vorlaufVon(data.projects.find((pr) => pr.id === p.run.projectId));
  const ueberfaellig = (p: SammelPosten) => ampelFuerSchritt(p.step, vorlauf(p), true) === 'ueberfaellig';

  // Je Person – E-Mail-Adresse – (bei der Versandmail je Person und Anliegen) ihre Schritte; Schritte ohne (bekannte) Person gesondert
  const personen: Gruppe[] = [];
  const ohnePerson: SammelPosten[] = [];
  for (const p of posten) {
    const kontakt = data.contacts.find((c) => c.id === p.step.contactId);
    if (!kontakt) {
      ohnePerson.push(p);
      continue;
    }
    const schluessel = `${empfaengerSchluessel(kontakt)}|${p.anliegen ?? ''}`;
    const vermerk: Vermerk = { ...p.vermerk, kontakt };
    const gruppe = personen.find((g) => g.schluessel === schluessel);
    if (gruppe) {
      gruppe.posten.push({ run: p.run, step: p.step });
      if (!gruppe.vermerk.some((v) => v.run.id === p.run.id && v.step.id === p.vermerk.step.id)) gruppe.vermerk.push(vermerk);
    } else {
      personen.push({ schluessel, kontakt, posten: [{ run: p.run, step: p.step }], vermerk: [vermerk], anliegen: p.anliegen });
    }
  }
  personen.sort((a, b) => `${a.kontakt.nachname} ${a.kontakt.vorname}`.localeCompare(`${b.kontakt.nachname} ${b.kontakt.vorname}`, 'de'));

  /** Anzahl der Projekte, aus denen Schritte stammen (Fristenliste: auch mehrere). */
  const projektAnzahl = (liste: SammelPosten[]) => new Set(liste.map((p) => p.run.projectId)).size;
  const projekteGesamt = projektAnzahl(posten);

  const vorlagen = data.emailVorlagen;
  const [vorlageId, setVorlageId] = useState(
    () =>
      (versand
        ? vorlagen.find((v) => v.id === 'mail-versand' || /\{\{\s*versandliste\s*\}\}/.test(v.text))?.id
        : vorlagen.find((v) => v.id === 'mail-sammel')?.id) ??
      vorlageVorschlagen(vorlagen, posten.some(ueberfaellig))?.id ??
      vorlagen[0]?.id ??
      '',
  );
  const vorlage = vorlagen.find((v) => v.id === vorlageId) ?? vorlagen[0];

  /** Vermerkt die vorbereitete Sammel-E-Mail an allen Schritten dieser Person – je Schritt mit seinem Kontakt. */
  const vermerken = (gruppe: Gruppe, an: string, betreff: string, weg: Weg) => {
    erinnerungenVermerken(
      gruppe.vermerk.map((p) => ({
        runId: p.run.id,
        stepId: p.step.id,
        erinnerung: {
          contactId: p.kontakt.id,
          kontaktName: kontaktName(p.kontakt),
          an,
          betreff,
          anlass: vorlage?.anlass ?? null,
          weg: 'sammel',
        },
      })),
    );
    setVermerkt((alt) => ({ ...alt, [gruppe.schluessel]: weg }));
  };

  if (!vorlage) {
    return (
      <Modal titel="Keine E-Mail-Vorlage" onClose={onClose}>
        <Callout ton="warn" icon="!">
          Es ist noch keine E-Mail-Vorlage hinterlegt. Legen Sie unter <strong>Vorlagen › E-Mail-Vorlagen</strong> eine Vorlage an.
        </Callout>
      </Modal>
    );
  }

  return (
    <Modal
      titel={versand ? 'Versandmail' : 'Erinnern'}
      sub={
        versand
          ? `${personen.length} ${personen.length === 1 ? 'E-Mail' : 'E-Mails'} · ${posten.length} ${
              posten.length === 1 ? 'Plan' : 'Pläne'
            } am Versandschritt`
          : `${personen.length} ${personen.length === 1 ? 'Person' : 'Personen'} · ${posten.length} anstehende ${
              posten.length === 1 ? 'Schritt' : 'Schritte'
            }${projekteGesamt > 1 ? ` aus ${projekteGesamt} Projekten` : ''}`
      }
      wide
      onClose={onClose}
      footer={
        <button type="button" className="btn" onClick={onClose}>
          Abbrechen
        </button>
      }
    >
      <div className="stack" style={{ gap: 14 }}>
        {hinweise.length > 0 ? (
          <div className="pll-hinweise">
            {hinweise.map((h) => (
              <Callout key={h}>{h}</Callout>
            ))}
          </div>
        ) : null}

        <Field
          label="Vorlage"
          hint={
            versand
              ? 'Je Empfänger und Anliegen eine E-Mail mit allen gewählten Plänen am Versandschritt – Empfänger ist, wer nach dem Versandschritt zuständig ist. Vermerkt wird nur bei der E-Mail, die Sie öffnen bzw. kopieren.'
              : 'Je Person eine E-Mail mit der Liste ihrer anstehenden Schritte – wer in mehreren Projekten dieselbe E-Mail-Adresse hat, erhält eine. Vermerkt wird nur bei der Person, deren E-Mail Sie öffnen bzw. kopieren.'
          }
        >
          <Select
            value={vorlage.id}
            onChange={setVorlageId}
            options={vorlagen.map((t) => ({ value: t.id, label: `${t.name} · ${EMAIL_ANLASS_LABEL[t.anlass]}` }))}
          />
        </Field>

        {personen.length === 0 ? (
          <Callout ton="warn" icon="!">
            {versand
              ? 'Keiner der gewählten Planläufe steht an einem Versandschritt (Schritt mit „Anliegen in der Versandmail“) oder direkt danach.'
              : nurSchritte
                ? eigene > 0 && posten.length === 0
                  ? 'Keiner der gewählten Schritte steht bei einer anderen Person an.'
                  : 'Keiner der gewählten Schritte steht noch mit zuständiger Person an.'
                : eigene > 0 && posten.length === 0
                  ? 'In den gewählten Planläufen steht kein Schritt bei einer anderen Person an.'
                  : 'In den gewählten Planläufen steht kein Schritt mit zuständiger Person an.'}
          </Callout>
        ) : (
          <div className="pll-gruppen">
            {personen.map((gruppe) => {
              const { kontakt, posten: liste } = gruppe;
              const mail = sammelMailVorbereiten(vorlage, { contact: kontakt, posten: liste, data });
              const zuSpaet = versand ? 0 : liste.filter(ueberfaellig).length;
              const weg = vermerkt[gruppe.schluessel];
              const luecken = fehlendeAngaben(mail.text);
              const oeffnen = () => {
                window.location.href = mail.mailto;
                vermerken(gruppe, mail.an, mail.betreff, 'outlook');
                toast('Outlook wird mit der E-Mail geöffnet.');
              };
              const kopieren = async () => {
                try {
                  await navigator.clipboard.writeText(`An: ${mail.an}\nBetreff: ${mail.betreff}\n\n${mail.text}`);
                  vermerken(gruppe, mail.an, mail.betreff, 'kopie');
                  toast('E-Mail in die Zwischenablage kopiert.');
                } catch {
                  toast('Kopieren nicht möglich – bitte Text manuell markieren.');
                }
              };
              return (
                <div key={gruppe.schluessel} className={`pll-person ${weg ? 'pll-vermerkt' : ''}`}>
                  <div className="pll-person-name">
                    <strong>
                      {kontakt.vorname} {kontakt.nachname}
                    </strong>
                    <div className="small tertiary">
                      {[kontakt.firma, kontakt.email || 'keine E-Mail-Adresse'].filter(Boolean).join(' · ')}
                    </div>
                    <div className="small muted">
                      {versand && gruppe.anliegen ? `${VERSAND_ANLIEGEN_LABEL[gruppe.anliegen]} · ` : ''}
                      {liste.length} {versand ? (liste.length === 1 ? 'Plan' : 'Pläne') : liste.length === 1 ? 'Schritt' : 'Schritte'}
                      {projektAnzahl(liste) > 1 ? ` aus ${projektAnzahl(liste)} Projekten` : ''}
                      {zuSpaet > 0 ? <span className="pll-fehlt"> · {zuSpaet} überfällig</span> : null}
                      {weg ? <span className="pll-vorschau"> · E-Mail {WEG_TEXT[weg]}, vermerkt</span> : null}
                    </div>
                  </div>
                  <div className="pll-person-knoepfe">
                    {!mail.zuLang ? (
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        disabled={!mail.an}
                        onClick={oeffnen}
                        title={mail.an ? 'In Outlook öffnen' : 'Keine E-Mail-Adresse hinterlegt'}
                      >
                        <Icon name="mail" size={13} /> In Outlook öffnen
                      </button>
                    ) : (
                      <button type="button" className="btn btn-sm btn-outline" onClick={kopieren}>
                        <Icon name="kopieren" size={13} /> Text kopieren
                      </button>
                    )}
                  </div>
                  {luecken.length > 0 ? (
                    <span className="pll-warnung" style={{ flexBasis: '100%' }}>
                      Im Text fehlen Angaben: {luecken.join(', ')} – bitte bei der Person ergänzen bzw. von Hand eintragen.
                    </span>
                  ) : null}
                  {mail.zuLang ? (
                    <span className="pll-warnung" style={{ flexBasis: '100%' }}>
                      Die E-Mail ist für eine direkte Verknüpfung zu lang – bitte kopieren und in Outlook einfügen.
                    </span>
                  ) : null}
                  <details>
                    <summary>Text ansehen</summary>
                    <pre>{`Betreff: ${mail.betreff}\n\n${mail.text}`}</pre>
                  </details>
                </div>
              );
            })}
          </div>
        )}

        {eigene > 0 ? (
          <p className="small muted" style={{ margin: 0 }}>
            {eigene === 1 ? 'Ein Schritt liegt' : `${eigene} Schritte liegen`} bei Ihnen selbst (Planlaufmanagement) und{' '}
            {eigene === 1 ? 'bleibt' : 'bleiben'} hier außen vor.
          </p>
        ) : null}

        {ohneVersand.length > 0 ? (
          <Callout ton="warn" icon="!">
            Ohne Versandschritt und hier außen vor:{' '}
            {ohneVersand.map((r) => data.documents.find((d) => d.id === r.documentId)?.nummer ?? r.name).join('; ')}.
          </Callout>
        ) : null}

        {ohnePerson.length > 0 ? (
          <Callout ton="warn" icon="!">
            {ohnePerson.length === 1 ? 'Ein Schritt hat' : `${ohnePerson.length} Schritte haben`} keine zuständige Person
            und {ohnePerson.length === 1 ? 'bleibt' : 'bleiben'} hier außen vor:{' '}
            {ohnePerson
              .map((p) => {
                const doc = data.documents.find((d) => d.id === p.run.documentId);
                const nummer = data.projects.find((pr) => pr.id === p.run.projectId)?.nummer;
                return `${projekteGesamt > 1 && nummer ? `${nummer} · ` : ''}${doc?.nummer ?? p.run.name} – ${p.step.name} (Soll ${formatDate(p.step.sollDatum)})`;
              })
              .join('; ')}
            .
          </Callout>
        ) : null}
      </div>
    </Modal>
  );
}
