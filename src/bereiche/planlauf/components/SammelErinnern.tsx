/**
 * Sammel-Erinnern („Erinnern …“ im Reiter „Planläufe“ und in der Fristenliste):
 * eine Sammel-E-Mail je Person über alle ihre anstehenden Schritte in den
 * gewählten Planläufen bzw. – mit `schritte` (Fristenliste) – über die gewählten
 * Schritte (email.sammelMailVorbereiten, Platzhalter {{liste}}).
 *
 * Eine E-Mail umfasst stets genau ein Projekt – mit dessen Absender und
 * Angaben: „Erinnern …“ in der Fristenliste geht nur für Schritte eines
 * Projekts, und auch sonst entsteht je Projekt und Person eine eigene E-Mail.
 * Wer dieselbe Person ist, sagt `personSchluessel` (domain/empfaenger.ts):
 * Mehrere Personen mit einer gemeinsamen Adresse (etwa das Postfach eines
 * Büros) bekommen je eine E-Mail mit ihrer Anrede und ihren Schritten, ein
 * doppelt geführter Kontakt eine. Ohne Adresse zählt der Kontakt allein.
 *
 * Je Person eine Zeile mit der Schaltfläche „In Outlook öffnen“, denn ein Browser öffnet je Klick nur eine E-Mail. Vermerkt
 * werden nur die Schritte der angeklickten Person (Erinnerungen, Protokoll) –
 * jeder an seinem eigenen Kontakt.
 * Wird die E-Mail-Verknüpfung zu lang (MAILTO_GRENZE), heißt der Knopf „In
 * Outlook öffnen und Text kopieren“: Outlook öffnet nur mit Empfänger und
 * Betreff, der Text – nur er, als reiner Text – liegt in der Zwischenablage
 * (`textKopierenUndOeffnen`, email.mailLinks); nur wenn schon Empfänger und
 * Betreff zu lang sind, bleibt „Text kopieren“.
 * Steht beim Kontakt keine E-Mail-Adresse (email.empfaengerAdressen), ist der
 * Knopf der Zeile auf jedem dieser Wege gesperrt, und nichts wird vermerkt.
 * Dieselbe E-Mail – Person und Vorlage – vermerkt der geöffnete Dialog nur
 * einmal (`useVermerkt`): Der Knopf heißt danach „Erneut öffnen“, „Erneut
 * öffnen und kopieren“ bzw. „Erneut kopieren“ und öffnet bzw. kopiert ohne
 * neuen Vermerk; eine andere Vorlage ist eine andere E-Mail. Der Knopf im Fuß heißt nach dem ersten Vermerk „Fertig“
 * statt „Abbrechen“ und ist Hauptknopf, wenn alle Zeilen vorbereitet sind.
 *
 * „Erinnern“ bietet nur Vorlagen der Anlässe „Erinnerung“ und „Mahnung“ an
 * (gibt es keine, alle). Vorgewählt ist die „Sammelmahnung“, wenn alle Schritte
 * der aufgeführten Personen überfällig sind, sonst – auch wenn sie gelöscht
 * ist – die „Sammelerinnerung“ (email.sammelVorlageVorschlagen). Ist die
 * gewählte keine Sammelvorlage (email.istSammelVorlage, Platzhalter {{liste}})
 * und hat eine Person mehrere Schritte, sagt der Dialog, dass Betreff und Text
 * nur einen nennen. Die Kopfzeile zählt die Schritte der aufgeführten Personen
 * – Schritte ohne zuständige Person stehen gesondert darunter.
 *
 * Als Versandmail (`art="versand"`, „Versandmail …“): je Empfänger und
 * Anliegen eine E-Mail mit der Vorlage „Versand“ über alle gewählten Pläne, die
 * an einem Versandschritt stehen (email.versandPosten) – Empfänger ist, wer
 * nach dem Versandschritt zuständig ist. Vermerkt wird am anstehenden Schritt.
 * So öffnet ihn auch „Versandmail …“ an einem eigenen Versandschritt (Übersicht,
 * Fristen, Planlaufliste, Planlauf) für diesen einen Lauf. Gibt es keine
 * Versand-Vorlage (mailRegeln.istVersandVorlage – etwa weil „Versand“ gelöscht
 * ist), ist als Ersatz eine Vorlage mit Anlass „Übergabe / Versand“ vorgewählt
 * (mailRegeln.versandVorlageWaehlen), keine Erinnerung, und der Dialog sagt es;
 * solange „ORDNERNAME EINFÜGEN“ im Text steht, erinnert die Zeile daran.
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
  empfaengerAdressen,
  fehlendeAngaben,
  istSammelVorlage,
  ordnernameOffen,
  sammelMailVorbereiten,
  sammelVorlageVorschlagen,
  versandPosten,
  type SammelPosten,
} from '../domain/email';
import { personSchluessel } from '../domain/empfaenger';
import { anstehendeSchritte } from '../domain/uebersicht';
import { anEigenePerson, istVersandVorlage, versandVorlageWaehlen } from '../domain/mailRegeln';
import { versandVorlage } from '../domain/seed';
import { EMAIL_ANLASS_LABEL, VERSAND_ANLIEGEN_LABEL, type Contact, type ID, type VersandAnliegen } from '../domain/types';
import { useStore } from '../store/store';
import { programmOeffnen } from '../../../shared/speicher';
import { useToast } from '../../../shared/toast';
import { Callout, Field, Modal, Select } from '../../../shared/ui';
import { Icon } from '../../../shared/icons';
import { KeineVorlageHinweis, textKopierenUndOeffnen, useVermerkt } from './EmailDialog';
import './auswahl.css';

/** Wie eine E-Mail zuletzt vorbereitet wurde – `outlookText`: Outlook mit Empfänger und Betreff, der Text über die Zwischenablage. */
type Weg = 'outlook' | 'outlookText' | 'kopie';

/** Ein Schritt, an dem vermerkt wird, mit dem Kontakt, an den die E-Mail dort ging. */
type Vermerk = SammelPosten & { kontakt: Contact };

/** Eine E-Mail: Person eines Projekts, ihre Pläne und die Schritte, an denen vermerkt wird. */
interface Gruppe {
  schluessel: string;
  /** Kontakt für Anrede und Anzeige – der des ersten Schritts. */
  kontakt: Contact;
  posten: SammelPosten[];
  vermerk: Vermerk[];
  anliegen: VersandAnliegen | null;
}

/**
 * Wer eine E-Mail bekommt: je Projekt die Person (`personSchluessel`), ohne
 * Adresse der Kontakt – eine E-Mail umfasst nie mehrere Projekte.
 */
function empfaengerSchluessel(projectId: ID, kontakt: Contact): string {
  return `${projectId}|${kontakt.email.trim() ? `mail:${personSchluessel(kontakt)}` : `kontakt:${kontakt.id}`}`;
}

const WEG_TEXT: Record<Weg, string> = {
  outlook: 'in Outlook geöffnet',
  outlookText: 'in Outlook geöffnet, Text in der Zwischenablage',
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
   * Nur diese Schritte (Fristenliste, nur „erinnern“) – die Fristenliste gibt
   * nur Schritte eines Projekts; was nicht mehr ansteht, entfällt.
   */
  schritte?: { runId: ID; stepId: ID }[];
  /** Hinweise zur Auflösung – etwa „wirkt auf den Planlauf von …“. */
  hinweise?: string[];
  onClose: () => void;
}) {
  const { data, erinnerungenVermerken } = useStore();
  const toast = useToast();
  /** Je E-Mail (`kennung`: Gruppe und Vorlage), wie sie zuletzt vorbereitet wurde – für die Anzeige. */
  const [wege, setWege] = useState<Record<string, Weg>>({});
  /** Was dieser Dialog schon vermerkt hat: je Gruppe und Vorlage (`kennung`) einmal. */
  const { liste: vermerkt, merken } = useVermerkt();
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

  // Je Projekt und Person (bei der Versandmail je Person und Anliegen) ihre Schritte; Schritte ohne (bekannte) Person gesondert
  const personen: Gruppe[] = [];
  const ohnePerson: SammelPosten[] = [];
  for (const p of posten) {
    const kontakt = data.contacts.find((c) => c.id === p.step.contactId);
    if (!kontakt) {
      ohnePerson.push(p);
      continue;
    }
    const schluessel = `${empfaengerSchluessel(p.run.projectId, kontakt)}|${p.anliegen ?? ''}`;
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
  /** Die Schritte in den E-Mails der aufgeführten Personen – ohne die ohne zuständige Person (unten gesondert genannt). */
  const adressiert = personen.flatMap((g) => g.posten);

  /**
   * Was „Erinnern“ anbietet: die Vorlagen der Anlässe „Erinnerung“ und „Mahnung“ – „Freigabe erteilt“ oder „Versand“
   * taugen dafür nicht. Gibt es keine solche, alle Vorlagen (sonst ließe sich nichts vorbereiten). „Versandmail“
   * bietet alle an.
   */
  const zumErinnern = data.emailVorlagen.filter((v) => v.anlass === 'erinnerung' || v.anlass === 'ueberfaellig');
  const vorlagen = versand || zumErinnern.length === 0 ? data.emailVorlagen : zumErinnern;
  const [vorlageId, setVorlageId] = useState(
    () =>
      (versand
        ? // Ohne Versand-Vorlage ein Ersatz mit Anlass „Übergabe / Versand“ – keine Erinnerung (der Dialog weist darauf hin)
          versandVorlageWaehlen(vorlagen)?.id
        : // Sind alle Schritte der aufgeführten Personen überfällig, die Sammelmahnung, sonst die Sammelerinnerung
          sammelVorlageVorschlagen(vorlagen, adressiert.map(ueberfaellig))?.id) ??
      vorlagen[0]?.id ??
      '',
  );
  const vorlage = vorlagen.find((v) => v.id === vorlageId) ?? vorlagen[0];
  /** Dieselbe E-Mail: dieselbe Gruppe (Person, Projekt, Anliegen) mit derselben Vorlage – eine andere Vorlage ist eine andere. */
  const kennung = (gruppe: Gruppe) => `${gruppe.schluessel}|${vorlage?.id ?? ''}`;

  /**
   * Vermerkt die vorbereitete Sammel-E-Mail an allen Schritten dieser Person – je Schritt mit seinem Kontakt;
   * dieselbe E-Mail in diesem Dialog nur einmal. Gibt zurück, ob vermerkt wurde.
   */
  const vermerken = (gruppe: Gruppe, an: string, betreff: string, weg: Weg): boolean => {
    setWege((alt) => ({ ...alt, [kennung(gruppe)]: weg }));
    if (!merken(kennung(gruppe))) return false;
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
    return true;
  };

  if (!vorlage) {
    return (
      <Modal titel="Keine E-Mail-Vorlage" onClose={onClose}>
        <KeineVorlageHinweis />
      </Modal>
    );
  }

  /** Alle Zeilen sind mit der gewählten Vorlage vorbereitet – dann ist „Fertig“ der Hauptknopf. */
  const alleVorbereitet = personen.length > 0 && personen.every((g) => vermerkt.includes(kennung(g)));
  /** Fehlt die mitgelieferte Vorlage „Versand“ und jede andere Versand-Vorlage, nennt der Dialog den Weg zurück. */
  const mitgelieferteId = versandVorlage().id;
  const versandFehlt = !vorlagen.some(istVersandVorlage) && !vorlagen.some((v) => v.id === mitgelieferteId);

  return (
    <Modal
      titel={versand ? 'Versandmail' : 'Erinnern'}
      sub={
        versand
          ? `${personen.length} ${personen.length === 1 ? 'E-Mail' : 'E-Mails'} · ${posten.length} ${
              posten.length === 1 ? 'Plan' : 'Pläne'
            } am Versandschritt`
          : // Gezählt sind die Schritte der aufgeführten Personen – was keine zuständige Person hat, steht unten
            `${personen.length} ${personen.length === 1 ? 'Person' : 'Personen'} · ${adressiert.length} ${
              adressiert.length === 1 ? 'anstehender Schritt' : 'anstehende Schritte'
            }`
      }
      wide
      onClose={onClose}
      footer={
        // Nach dem ersten Vermerk nimmt der Weg hinaus nichts zurück – „Fertig“ statt „Abbrechen“
        <button type="button" className={alleVorbereitet ? 'btn btn-primary' : 'btn'} onClick={onClose}>
          {vermerkt.length > 0 ? 'Fertig' : 'Abbrechen'}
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
              : 'Je Person eine E-Mail mit der Liste ihrer anstehenden Schritte im Projekt. Vermerkt wird nur bei der Person, deren E-Mail Sie öffnen bzw. kopieren.'
          }
        >
          <Select
            value={vorlage.id}
            onChange={setVorlageId}
            options={vorlagen.map((t) => ({ value: t.id, label: `${t.name} · ${EMAIL_ANLASS_LABEL[t.anlass]}` }))}
          />
        </Field>
        {versand && !istVersandVorlage(vorlage) ? (
          <Callout ton="warn" icon="!">
            {versandFehlt ? (
              <>
                Die Vorlage „Versand“ fehlt – Sie holen sie unter <strong>Vorlagen › E-Mail-Texte</strong> über
                „Mitgelieferte Vorlage wiederherstellen“ zurück.{' '}
              </>
            ) : null}
            Die gewählte Vorlage nennt die Unterlagen nicht nach Planpaketen (Baustein „Versandliste“).
          </Callout>
        ) : null}
        {/* Vorlage für einen Schritt, aber mehrere Schritte je Person: Betreff und Text nennen nur einen */}
        {!versand && !istSammelVorlage(vorlage) && !istVersandVorlage(vorlage) && personen.some((g) => g.posten.length > 1) ? (
          <Callout ton="warn" icon="!">
            Die gewählte Vorlage ist für einen einzelnen Schritt gedacht: Betreff und Text nennen nur den dringlichsten
            Schritt, die Liste aller Schritte hängt KaPlan am Ende an. Für mehrere Schritte je Person passt eine Vorlage
            mit dem Baustein „Planliste“.
          </Callout>
        ) : null}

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
              const name = kontaktName(kontakt);
              const mail = sammelMailVorbereiten(vorlage, { contact: kontakt, posten: liste, data });
              const zuSpaet = versand ? 0 : liste.filter(ueberfaellig).length;
              const weg = wege[kennung(gruppe)];
              /** Diese E-Mail (Person und Vorlage) ist in diesem Dialog schon vermerkt – erneut geht ohne Vermerk. */
              const schon = vermerkt.includes(kennung(gruppe));
              // An Outlook geht nur eine E-Mail-Adresse – nicht, was sonst beim Kontakt eingetragen ist
              const adressen = empfaengerAdressen(mail.an);
              /** Warum der Knopf der Zeile gesperrt ist – auf jedem Weg, auch bei einer zu langen E-Mail. */
              const ohneAdresse = !mail.an
                ? 'Keine E-Mail-Adresse hinterlegt'
                : !adressen
                  ? 'Keine gültige E-Mail-Adresse hinterlegt'
                  : null;
              const luecken = fehlendeAngaben(mail.text);
              const oeffnen = () => {
                programmOeffnen(mail.mailto);
                toast(
                  vermerken(gruppe, mail.an, mail.betreff, 'outlook')
                    ? 'Outlook wird mit der E-Mail geöffnet.'
                    : 'Outlook wird erneut geöffnet – die E-Mail ist schon vermerkt.',
                );
              };
              /** Zu lange E-Mail: den Text in die Zwischenablage, dann Outlook mit Empfänger und Betreff. */
              const oeffnenMitKopie = async () => {
                if (!mail.mailtoOhneText) return;
                if (!(await textKopierenUndOeffnen(mail.text, mail.mailtoOhneText))) {
                  toast('Kopieren nicht möglich – bitte Text manuell markieren.');
                  return;
                }
                toast(
                  vermerken(gruppe, mail.an, mail.betreff, 'outlookText')
                    ? 'Outlook wird geöffnet – den Text dort mit Strg+V einfügen.'
                    : 'Outlook wird erneut geöffnet, der Text ist kopiert – die E-Mail ist schon vermerkt.',
                );
              };
              /** Empfänger, Betreff und Text als ein Block – nur noch, wenn schon Empfänger und Betreff zu lang sind. */
              const kopieren = async () => {
                try {
                  await navigator.clipboard.writeText(`An: ${mail.an}\nBetreff: ${mail.betreff}\n\n${mail.text}`);
                  toast(
                    vermerken(gruppe, mail.an, mail.betreff, 'kopie')
                      ? 'E-Mail in die Zwischenablage kopiert.'
                      : 'E-Mail erneut kopiert – vermerkt ist sie schon.',
                  );
                } catch {
                  toast('Kopieren nicht möglich – bitte Text manuell markieren.');
                }
              };
              return (
                <div key={gruppe.schluessel} className={`pll-person ${weg ? 'pll-vermerkt' : ''}`}>
                  <div className="pll-person-name">
                    {/* Ein Postfach ohne Personennamen steht unter seiner Firma, ohne sie unter der Adresse */}
                    <strong>{name || kontakt.email}</strong>
                    <div className="small tertiary">
                      {[
                        name === kontakt.firma.trim() ? '' : kontakt.firma,
                        !kontakt.email
                          ? 'keine E-Mail-Adresse'
                          : adressen
                            ? kontakt.email
                            : `${kontakt.email} – keine gültige E-Mail-Adresse`,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </div>
                    <div className="small muted">
                      {versand && gruppe.anliegen ? `${VERSAND_ANLIEGEN_LABEL[gruppe.anliegen]} · ` : ''}
                      {liste.length} {versand ? (liste.length === 1 ? 'Plan' : 'Pläne') : liste.length === 1 ? 'Schritt' : 'Schritte'}
                      {zuSpaet > 0 ? <span className="pll-fehlt"> · {zuSpaet} überfällig</span> : null}
                      {weg ? <span className="pll-vorschau"> · E-Mail {WEG_TEXT[weg]}, vermerkt</span> : null}
                    </div>
                  </div>
                  <div className="pll-person-knoepfe">
                    {!mail.zuLang ? (
                      <button
                        type="button"
                        className={`btn btn-sm ${schon ? 'btn-outline' : 'btn-primary'}`}
                        disabled={!adressen}
                        onClick={oeffnen}
                        title={
                          ohneAdresse ??
                          (schon ? 'Öffnet die E-Mail noch einmal in Outlook – vermerkt ist sie schon' : 'In Outlook öffnen')
                        }
                      >
                        <Icon name="mail" size={13} /> {schon ? 'Erneut öffnen' : 'In Outlook öffnen'}
                      </button>
                    ) : mail.mailtoOhneText ? (
                      <button
                        type="button"
                        className={`btn btn-sm ${schon ? 'btn-outline' : 'btn-primary'}`}
                        disabled={!adressen}
                        onClick={oeffnenMitKopie}
                        title={
                          ohneAdresse ??
                          (schon ? 'Öffnet Outlook noch einmal und kopiert den Text – vermerkt ist die E-Mail schon' : undefined)
                        }
                      >
                        <Icon name="mail" size={13} /> {schon ? 'Erneut öffnen und kopieren' : 'In Outlook öffnen und Text kopieren'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-sm btn-outline"
                        disabled={!adressen}
                        onClick={kopieren}
                        title={
                          ohneAdresse ?? (schon ? 'Kopiert die E-Mail noch einmal – vermerkt ist sie schon' : undefined)
                        }
                      >
                        <Icon name="kopieren" size={13} /> {schon ? 'Erneut kopieren' : 'Text kopieren'}
                      </button>
                    )}
                  </div>
                  {luecken.length > 0 ? (
                    <span className="pll-warnung" style={{ flexBasis: '100%' }}>
                      Im Text fehlen Angaben: {luecken.join(', ')} – bitte bei der Person ergänzen bzw. von Hand eintragen.
                    </span>
                  ) : null}
                  {ordnernameOffen(mail.text) ? (
                    <span className="pll-warnung" style={{ flexBasis: '100%' }}>
                      Im Text steht „ORDNERNAME EINFÜGEN“ – bitte in Outlook vor dem Senden durch den Ordnernamen ersetzen.
                    </span>
                  ) : null}
                  {/* Nur mit Adresse: Ohne sie ist der Knopf gesperrt, und es gibt nichts zu kopieren oder einzufügen */}
                  {mail.zuLang && adressen ? (
                    mail.mailtoOhneText ? (
                      <span className="small muted" style={{ flexBasis: '100%' }}>
                        Die E-Mail ist für eine direkte Verknüpfung zu lang – Outlook öffnet mit Empfänger und Betreff, den
                        Text fügen Sie dort mit Strg+V ein.
                      </span>
                    ) : (
                      <span className="pll-warnung" style={{ flexBasis: '100%' }}>
                        Die E-Mail ist für eine direkte Verknüpfung zu lang – bitte kopieren und in Outlook einfügen.
                      </span>
                    )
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
                return `${doc?.nummer ?? p.run.name} – ${p.step.name} (Soll ${formatDate(p.step.sollDatum)})`;
              })
              .join('; ')}
            .
          </Callout>
        ) : null}
      </div>
    </Modal>
  );
}
