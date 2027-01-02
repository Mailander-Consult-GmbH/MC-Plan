/**
 * Längere Eingaben in Dialogen gehen nicht still verloren: „Änderungen
 * verwerfen?“ mit „Weiter bearbeiten“ und „Verwerfen“.
 *
 * `useVerwerfenFrage` steht **im Dialog selbst** und bekommt von ihm, ob etwas
 * eingegeben ist (`geaendert`). Er liefert vier Dinge:
 *
 * * `schliessen` – für Kreuz, Escape (`Modal onClose`) und „Abbrechen“: schließt
 *   einen unveränderten Dialog sofort und fragt sonst nach. „Zurück“ des
 *   Browsers und eine geänderte Adresse gehen denselben Weg, beim Neuladen und
 *   Schließen des Fensters fragt der Browser (`useUngespeichert`);
 * * `verwerfen` – für eine Aktion, die den Dialog verlässt und die Eingabe
 *   aufgibt (etwa „Planlauf öffnen“): dieselbe Rückfrage, danach die Aktion;
 * * `loslassen` – wo nach dem Speichern die Adresse wechselt (etwa in den
 *   gestarteten Planlauf), vor dem Schließen aufzurufen: Sonst hielte der Haken
 *   auch diesen Wechsel an. Wer nur schließt, braucht es nicht;
 * * `frage` – die Rückfrage: das **letzte Element** im Dialog bzw. nach den
 *   Dialogen, die er geöffnet hat, damit sie auch über ihnen liegt.
 *
 * Gefragt wird nur, wenn wirklich etwas verloren geht. Was eine Änderung ist,
 * sagt der Dialog: Vorbelegtes, Blättern, bloßes Auswählen und eine
 * zurückgenommene Eingabe sind keine. Meist genügt der Vergleich mit dem Stand
 * beim Öffnen (`useAusgangsstand`). Dialoge mit wenigen Feldern fragen nicht.
 *
 * `GeloeschtHinweis` steht in Dialogen, deren Gegenstand ein anderes Fenster
 * inzwischen löschen kann: Sie lassen sich dann nicht mehr speichern, was
 * eingegeben ist, bleibt zum Kopieren stehen.
 */
import { useState, type ReactNode } from 'react';
import { useUngespeichert } from '../../../shared/ungespeichert';
import { Callout, ConfirmDialog } from '../../../shared/ui';

export function useVerwerfenFrage({
  geaendert,
  text,
  onClose,
}: {
  /** Ist etwas eingegeben, das mit dem Schließen verloren ginge? */
  geaendert: boolean;
  /** Was verloren geht, etwa „Die Änderungen an diesem Eintrag gehen verloren.“ */
  text: string;
  /** Schließt den Dialog ohne zu speichern. */
  onClose: () => void;
}): { schliessen: () => void; verwerfen: (aktion: () => void) => void; loslassen: () => void; frage: ReactNode } {
  /** Offene Rückfrage mit dem, was nach „Verwerfen“ geschieht; `null` in `aktion`: der Dialog schließt. */
  const [offen, setOffen] = useState<{ aktion: (() => void) | null } | null>(null);

  const loslassen = useUngespeichert(geaendert, () => schliessen());

  const schliessen = () => {
    if (geaendert) setOffen({ aktion: null });
    else onClose();
  };
  const verwerfen = (aktion: () => void) => {
    if (geaendert) setOffen({ aktion });
    else aktion();
  };

  const frage = offen ? (
    <ConfirmDialog
      titel="Änderungen verwerfen?"
      text={text}
      bestaetigenLabel="Verwerfen"
      abbrechenLabel="Weiter bearbeiten"
      onConfirm={() => {
        loslassen();
        (offen.aktion ?? onClose)();
      }}
      onClose={() => setOffen(null)}
    />
  ) : null;

  return { schliessen, verwerfen, loslassen, frage };
}

/**
 * Vergleicht die Eingaben eines Dialogs mit dem Ausgangsstand – dem beim
 * Öffnen, bis `festhalten` einen neuen setzt (nach dem Speichern, wenn der
 * Dialog offen bleibt). Verglichen wird der Inhalt: Eine zurückgenommene
 * Eingabe ist keine Änderung.
 */
export function useAusgangsstand<T>(stand: T): { geaendert: boolean; festhalten: (stand: T) => void } {
  const [ausgang, setAusgang] = useState(() => JSON.stringify(stand));
  return {
    geaendert: JSON.stringify(stand) !== ausgang,
    festhalten: (neu) => setAusgang(JSON.stringify(neu)),
  };
}

/**
 * Hinweis über den Knöpfen eines Dialogs, dessen Gegenstand es nicht mehr gibt
 * – im Fuß, damit er auch in einem langen Dialog zu sehen ist. Der Dialog zeigt
 * ihn, solange der Bestand den Gegenstand nicht führt (kein Zustand: eine
 * eingespielte Sicherung kann ihn zurückbringen), und sperrt dann „Speichern“.
 * Wer im eigenen Fenster löscht, sieht ihn nicht – der Dialog schließt dabei.
 */
export function GeloeschtHinweis({ was }: { /** „Dieser Eintrag“, „Diese Funktion“ … */ was: string }) {
  return (
    <div className="basis-full">
      <Callout ton="warn" icon="!" role="alert">
        {was} wurde in einem anderen Fenster gelöscht und lässt sich nicht mehr speichern.
      </Callout>
    </div>
  );
}
