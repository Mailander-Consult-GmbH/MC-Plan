/**
 * Der Stern am Projekt (Projektliste und Kopfzeile des Projekts): schaltet die
 * Markierung um. Verschwindet dadurch Überfälliges aus Übersicht und
 * Fristenliste, sagt es eine Kurzmeldung – nur beim Wegnehmen, und nur, solange
 * noch ein anderes aktives Projekt markiert ist (sonst werden wieder alle
 * gezeigt). Was fehlt, sagt `ueberfaelligOhneStern` (domain/markierung.ts) auf
 * dem Stand danach – dieselbe Zahl wie im OhneSternHinweis.
 */
import { useArchivierte } from '../../../gemeinsam/ProjektBereiche';
import { useToast } from '../../../shared/toast';
import { ueberfaelligOhneStern } from '../domain/markierung';
import type { ID } from '../domain/types';
import { useStore } from '../store/store';

export function useSternUmschalten(): (id: ID) => void {
  const { data, toggleMarkiert } = useStore();
  const archiviert = useArchivierte('planlauf');
  const toast = useToast();
  return (id) => {
    toggleMarkiert(id);
    const projekt = data.projects.find((p) => p.id === id);
    if (!projekt?.markiert) return;
    const projects = data.projects.map((p) => (p.id === id ? { ...p, markiert: false } : p));
    const schritte = ueberfaelligOhneStern({ ...data, projects }, archiviert).find((f) => f.project.id === id)?.schritte;
    if (!schritte) return;
    toast(
      `${projekt.nummer.trim() || projekt.name} nicht mehr markiert – ${
        schritte === 1 ? '1 überfälliger Schritt steht' : `${schritte} überfällige Schritte stehen`
      } nicht mehr in Übersicht und Fristen & Erinnerungen.`,
    );
  };
}
