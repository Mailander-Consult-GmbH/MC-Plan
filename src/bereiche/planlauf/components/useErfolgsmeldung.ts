/**
 * Erfolgsmeldung einer großen Änderung – Import, Sicherung einspielen,
 * Abgleich, Sammelaktionen mit neuen Planläufen: Sie erscheint erst, wenn
 * gespeichert ist. Reicht der Speicher des Browsers nicht, sagt die Meldung
 * stattdessen, was nicht gespeichert ist und was zu tun ist; die
 * Hinweisleiste darüber (Hinweisleisten.tsx) bleibt stehen, bis es gelingt.
 *
 * Aufzurufen nach den Änderungen, im selben Ereignis (`nachDemSpeichern` im
 * Store). Kleine Änderungen melden weiter mit `useToast` – bei ihnen sagt es
 * die Leiste allein.
 */
import { useCallback } from 'react';
import { useToast } from '../../../shared/toast';
import { useStore } from '../store/store';

/** `sonst`: eigene Meldung, wenn nicht gespeichert ist – ohne Angabe „Nicht gespeichert: …“ mit dem Weg zur Sicherung. */
export function useErfolgsmeldung(): (text: string, sonst?: string) => void {
  const { nachDemSpeichern } = useStore();
  const toast = useToast();
  return useCallback(
    (text, sonst) =>
      nachDemSpeichern((gespeichert) =>
        toast(
          gespeichert
            ? text
            : (sonst ?? `Nicht gespeichert: ${text} Das steht nur in diesem Fenster – bitte „Sicherung herunterladen“.`),
        ),
      ),
    [nachDemSpeichern, toast],
  );
}
