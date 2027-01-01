/**
 * „E-Mail senden“: Nach einem Abschluss (auch nach dem Sammel-Erledigen)
 * bietet der Dialog die E-Mails an, die die E-Mail-Regeln des Workflows jetzt
 * vorsehen (`mailVorschlaege` in domain/mailRegeln.ts) – nach dem Erledigen
 * des Schritts bzw. mit der gewählten Antwort und für jeden Schritt, der
 * dadurch neu ansteht. Je E-Mail eine Zeile mit dem Anlass, den betroffenen
 * Schritten, der Vorlage und einer E-Mail (bei mehreren Schritten als
 * Sammel-E-Mail); ein Haken zeigt, welche E-Mail schon vorbereitet ist. Was eine
 * gemeinsame E-Mail bekommt, sagt allein `mailVorschlaege`: gleiches Projekt,
 * gleicher Empfänger, gleiche Vorlage, gleiches Anliegen – eine Vorlage für einen
 * Schritt (etwa „Rückmeldung mit Prüfvermerken“) ergibt je Schritt eine Zeile.
 * Eine Versandmail, die vorher schon über „Versandmail …“ vorbereitet wurde,
 * schlägt er nicht noch einmal vor (email.versandmailVorbereitet).
 * Nennt die Regel keine Vorlage, ist die zur Lage passende vorgewählt – nach
 * einem Versandschritt (Anliegen am Schritt) die Vorlage „Versand“.
 *
 * Der Dialog erscheint nur unmittelbar nach dem Abschluss und lässt sich danach
 * nicht wieder aufrufen – ein Klick daneben schließt ihn deshalb nicht (auch
 * nicht der zweite Klick eines Doppelklicks auf „Heute“ am Erledigt-Haken);
 * Escape, das Kreuz und der Fußknopf schließen ihn. Der Fußknopf ist ein
 * gewöhnlicher Knopf („Schließen“), solange eine vorgesehene E-Mail noch nicht
 * vorbereitet ist – Hauptknopf ist dann „E-Mail …“ –, und wird erst zum
 * Hauptknopf („Fertig“), wenn alle Zeilen vorbereitet sind.
 *
 * Der E-Mail-Dialog liegt über diesem, nicht an seiner Stelle: Schließt er
 * (Escape schließt nur ihn), gibt `Modal` den Fokus an den Knopf der Zeile
 * zurück, von der er kam – nicht an die Vorlagenwahl der ersten Zeile, wo eine
 * Pfeiltaste die Vorlage umstellte.
 *
 * Was der Dialog vorbereitet hat, merkt er sich je Zeile (`Vorbereitet`): „Erneut
 * …“ öffnet dieselbe E-Mail, ohne sie noch einmal zu vermerken (der
 * E-Mail-Dialog bekommt die Kennungen als `schonVermerkt`), und eine
 * vorbereitete Zeile bleibt mit ihrem Haken stehen, auch wenn `mailVorschlaege`
 * sie danach nicht mehr vorsieht (eine vorbereitete Versandmail). Lässt sich der
 * Dialog wieder öffnen („E-Mail senden …“ im Ergebnis von „Schritte erledigen
 * …“), hält der Aufrufer diesen Stand (`stand`) – sonst begänne er von vorn und
 * vermerkte doppelt.
 *
 * Übergeben werden nur die Abschlüsse (IDs); Läufe und Schritte werden frisch
 * aus dem Bestand gelesen (Termine sind erst nach dem Neuberechnen im Store
 * aktuell).
 */
import { useId, useState, type Dispatch, type SetStateAction } from 'react';
import { kontaktName } from '../domain/engine';
import { versandSchrittVor } from '../domain/email';
import { mailVorschlaege, vorlageFuerVorschlag, type MailEreignis, type MailVorschlag } from '../domain/mailRegeln';
import { VERSAND_ANLIEGEN_LABEL, type PlanRun } from '../domain/types';
import { useStore } from '../store/store';
import { formatDate } from '../../../shared/dates';
import { Modal, Select } from '../../../shared/ui';
import { Icon } from '../../../shared/icons';
import { EmailDialog, KeineVorlageHinweis } from './EmailDialog';
import './planlauf.css';

/**
 * Was „E-Mail senden“ schon vorbereitet hat – je Zeile (Schlüssel des
 * Vorschlags): der Vorschlag mit seinem Platz in der Liste (er bleibt als Zeile
 * stehen) und die Kennungen der vermerkten E-Mails (siehe EmailDialog).
 */
export type Vorbereitet = Record<string, { vorschlag: MailVorschlag; platz: number; mails: string[] }>;

export function NeuZustaendig({
  ereignisse,
  stand,
  onClose,
}: {
  /** Die Abschlüsse, nach denen der Workflow E-Mails vorsehen kann. */
  ereignisse: MailEreignis[];
  /** Der Stand des Dialogs, wenn ihn der Aufrufer hält, weil sich der Dialog wieder öffnen lässt (`useState<Vorbereitet>({})`). */
  stand?: [Vorbereitet, Dispatch<SetStateAction<Vorbereitet>>];
  onClose: () => void;
}) {
  const { data } = useStore();
  const [gewaehlt, setGewaehlt] = useState<Record<string, string>>({});
  const eigenerStand = useState<Vorbereitet>({});
  const [vorbereitet, setVorbereitet] = stand ?? eigenerStand;
  const [mailFuer, setMailFuer] = useState<string | null>(null);
  const ohneVorlageId = useId();

  // Frisch aus dem Bestand: was die Regeln nach diesen Abschlüssen vorsehen
  const vorgesehen = mailVorschlaege(data, ereignisse);
  // Was hier schon vorbereitet wurde, bleibt an seinem Platz stehen – auch wenn die Regeln es danach nicht
  // mehr vorsehen (eine vorbereitete Versandmail schlägt mailVorschlaege nicht noch einmal vor)
  const vorschlaege = [...vorgesehen];
  for (const { vorschlag, platz } of Object.values(vorbereitet).sort((a, b) => a.platz - b.platz)) {
    if (vorgesehen.some((v) => v.schluessel === vorschlag.schluessel)) continue;
    vorschlaege.splice(Math.min(platz, vorschlaege.length), 0, vorschlag);
  }
  const vorlagen = data.emailVorlagen;
  const schritte = (v: MailVorschlag) =>
    v.posten.flatMap((p) => {
      const run = data.runs.find((r) => r.id === p.runId);
      const step = run?.steps.find((s) => s.id === p.stepId);
      return run && step ? [{ run, step }] : [];
    });
  /** Anliegen, wenn die Person nach einem Versandschritt an der Reihe ist (z. B. „Freigabe“). */
  const anliegenVon = (v: MailVorschlag) =>
    v.art === 'schritt'
      ? (schritte(v)
          .map((p) => versandSchrittVor(p.run, p.step.id))
          .find(Boolean)?.versandAnliegen ?? null)
      : null;
  /** Vorauswahl: die Vorlage der Regel, sonst die zur Lage passende (siehe vorlageFuerVorschlag). */
  const vorlageVon = (v: MailVorschlag) => gewaehlt[v.schluessel] ?? vorlageFuerVorschlag(data, v)?.id ?? '';

  const offen = mailFuer ? vorschlaege.find((v) => v.schluessel === mailFuer) : undefined;
  /** Keine vorgesehene E-Mail steht mehr aus – auch, wenn der Workflow keine (mehr) vorsieht. */
  const alleVorbereitet = vorschlaege.every((v) => v.schluessel in vorbereitet);
  /** Hält fest, dass die E-Mail dieser Zeile vermerkt ist – mit ihrer Kennung, damit „Erneut …“ sie nicht noch einmal vermerkt. */
  const merken = (v: MailVorschlag, kennung: string) => {
    const platz = vorschlaege.findIndex((x) => x.schluessel === v.schluessel);
    setVorbereitet((alt) => ({
      ...alt,
      [v.schluessel]: {
        vorschlag: v,
        platz: alt[v.schluessel]?.platz ?? platz,
        mails: [...(alt[v.schluessel]?.mails ?? []), kennung],
      },
    }));
  };

  /** Der Planlauf in der Zeile – hervorgehoben: Bei mehreren E-Mails an eine Person unterscheidet nur er die Zeilen. */
  const planlauf = (run: PlanRun) => <b className="inline-block font-medium text-tinte [overflow-wrap:anywhere]">{run.name}</b>;

  return (
    <>
      <Modal
        titel="E-Mail senden"
        sub={
          vorschlaege.length === 0
            ? 'Keine E-Mail vorgesehen'
            : 'Diese E-Mails sieht der Workflow jetzt vor – auf Wunsch vorbereiten'
        }
        wide
        onClose={onClose}
        // Nach dem Schließen gibt es den Dialog nicht wieder – ein Klick daneben schließt ihn nicht
        klickDanebenSchliesst={false}
        footer={
          // Ein Hauptknopf je Ansicht: solange eine E-Mail aussteht, ist es „E-Mail …“ in der Zeile
          <button type="button" className={alleVorbereitet ? 'btn btn-primary' : 'btn'} onClick={onClose}>
            {alleVorbereitet && Object.keys(vorbereitet).length > 0 ? 'Fertig' : 'Schließen'}
          </button>
        }
      >
        {vorschlaege.length === 0 ? (
          <p className="small muted">Der Workflow sieht hierzu keine E-Mail (mehr) vor.</p>
        ) : (
          <div>
            {vorlagen.length === 0 ? <KeineVorlageHinweis id={ohneVorlageId} /> : null}
            {vorschlaege.map((v) => {
              const kontakt = data.contacts.find((c) => c.id === v.contactId);
              const fertig = v.schluessel in vorbereitet;
              const anliegen = anliegenVon(v);
              return (
                <div className="pl-zustaendig" key={v.schluessel}>
                  <span
                    className={`pl-zustaendig-haken ${fertig ? '' : 'offen'}`}
                    title={fertig ? 'E-Mail vorbereitet' : 'Noch keine E-Mail vorbereitet'}
                  >
                    <Icon name={fertig ? 'check' : 'mail'} size={16} strokeWidth={fertig ? 2.4 : 1.6} />
                  </span>
                  <div className="pl-zustaendig-person">
                    <span className="flex flex-wrap items-baseline gap-x-2">
                      <strong>{kontakt ? kontaktName(kontakt) : 'Keine Person zugeordnet'}</strong>
                      {kontakt ? <span>{kontakt.email || 'keine E-Mail-Adresse'}</span> : null}
                    </span>
                    {anliegen ? (
                      <span>
                        Versand zur {VERSAND_ANLIEGEN_LABEL[anliegen]}
                        {kontakt && !kontakt.sharepointEingang?.trim() ? ' · SharePoint-Link Eingang fehlt' : ''}
                      </span>
                    ) : null}
                    {!kontakt ? <span>Funktion „{v.roleName || '–'}“ ist im Projekt nicht besetzt.</span> : null}
                    <span>Anlass: {v.anlaesse.join(' · ')}</span>
                    {schritte(v).map(({ run, step }) => (
                      <span key={`${run.id}/${step.id}`}>
                        {v.art === 'schritt' ? (
                          <>
                            {step.name}
                            {step.roleName ? ` (${step.roleName})` : ''} · {planlauf(run)} · Soll {formatDate(step.sollDatum)}
                          </>
                        ) : (
                          <>
                            Zur Kenntnis{v.roleName ? ` (${v.roleName})` : ''} · {planlauf(run)}
                          </>
                        )}
                      </span>
                    ))}
                  </div>
                  {vorlagen.length > 0 ? (
                    <Select
                      value={vorlageVon(v)}
                      onChange={(id) => setGewaehlt((alt) => ({ ...alt, [v.schluessel]: id }))}
                      options={vorlagen.map((x) => ({ value: x.id, label: x.name }))}
                    />
                  ) : (
                    // Ohne Vorlage keine Auswahl – der Platz in der Zeile bleibt
                    <span aria-hidden="true" />
                  )}
                  <button
                    type="button"
                    className={`btn btn-sm ${fertig ? 'btn-outline' : 'btn-primary'}`}
                    onClick={() => setMailFuer(v.schluessel)}
                    disabled={vorlagen.length === 0}
                    title={vorlagen.length === 0 ? 'Keine E-Mail-Vorlage hinterlegt' : undefined}
                    aria-describedby={vorlagen.length === 0 ? ohneVorlageId : undefined}
                  >
                    <Icon name="mail" size={13} /> {fertig ? 'Erneut …' : 'E-Mail …'}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </Modal>
      {offen ? (
        <EmailDialog
          posten={offen.posten}
          vorlageId={vorlageVon(offen) || null}
          empfaengerId={offen.contactId}
          vermerk={offen.vermerk}
          schonVermerkt={vorbereitet[offen.schluessel]?.mails}
          onVermerkt={(kennung) => merken(offen, kennung)}
          onClose={() => setMailFuer(null)}
        />
      ) : null}
    </>
  );
}
