/**
 * Der Stern („Projekt markieren“) und was er ausblendet – reine Funktionen.
 *
 * Übersicht, Fristenliste, Seitenleiste und ihre Zähler zeigen die markierten
 * Projekte, ohne Markierung alle (`sichtbareProjekte`, pages/Dashboard.tsx);
 * archivierte zählen nie. An dieser Regel ändert sich hier nichts – hier steht,
 * was sie weglässt und wann ein neues Projekt den Stern bekommt:
 *
 * * `ohneStern` – die aktiven Projekte, die deshalb nirgends stehen,
 * * `ueberfaelligOhneStern` – die davon, in denen etwas überfällig ist, mit der
 *   Zahl der Schritte (OhneSternHinweis, useSternUmschalten),
 * * `neuesProjektMarkieren` – Stern für ein neues oder übernommenes Projekt.
 */
import { offeneFristen } from './engine';
import type { AppData, ID, Project } from './types';

/**
 * Reihenfolge der Projekte in Seitenleiste, Übersicht und Projektliste: nach
 * der Projektnummer (Ziffern als Zahl, „P-9“ vor „P-10“), Projekte ohne Nummer
 * danach; bei gleicher Nummer nach dem Namen.
 */
export function nachProjektnummer(a: Project, b: Project): number {
  const na = a.nummer.trim();
  const nb = b.nummer.trim();
  if (Boolean(na) !== Boolean(nb)) return na ? -1 : 1;
  return (
    na.localeCompare(nb, 'de', { numeric: true, sensitivity: 'base' }) ||
    a.name.localeCompare(b.name, 'de', { numeric: true, sensitivity: 'base' })
  );
}

/**
 * Aktive Projekte ohne Stern, solange ein anderes aktives einen hat – genau
 * die, die `sichtbareProjekte` weglässt. Ist keines markiert, werden alle
 * gezeigt: Dann ist die Liste leer.
 */
export function ohneStern(projects: Project[], archiviert: Set<ID>): Project[] {
  const aktiv = projects.filter((p) => !archiviert.has(p.id));
  return aktiv.some((p) => p.markiert) ? aktiv.filter((p) => !p.markiert).sort(nachProjektnummer) : [];
}

/**
 * Die Projekte aus `ohneStern`, in denen Schritte überfällig sind, mit deren
 * Zahl – dieselben Schritte, die das Projekt selbst und mit Stern die
 * Fristenliste zeigt (`offeneFristen`, Ampel „überfällig“).
 */
export function ueberfaelligOhneStern(daten: AppData, archiviert: Set<ID>): { project: Project; schritte: number }[] {
  const projekte = ohneStern(daten.projects, archiviert);
  if (projekte.length === 0) return [];
  const anzahl = new Map<ID, number>();
  for (const f of offeneFristen(daten, projekte.map((p) => p.id))) {
    if (f.ampel === 'ueberfaellig') anzahl.set(f.project.id, (anzahl.get(f.project.id) ?? 0) + 1);
  }
  return projekte.flatMap((project) => {
    const schritte = anzahl.get(project.id);
    return schritte ? [{ project, schritte }] : [];
  });
}

/**
 * Bekommt ein neues oder übernommenes Projekt den Stern? Nur, wenn es das
 * erste aktive ist oder schon ein anderes markiert ist. Sind andere aktive
 * Projekte da und keines ist markiert, werden alle gezeigt – ein Stern am neuen
 * blendete sie samt ihren überfälligen Schritten aus. `projects` ist der
 * Bestand vor dem Anlegen.
 */
export function neuesProjektMarkieren(projects: Project[], archiviert: Set<ID>): boolean {
  const aktiv = projects.filter((p) => !archiviert.has(p.id));
  return aktiv.length === 0 || aktiv.some((p) => p.markiert);
}

/** Aufzählung für eine Zeile: höchstens drei Namen, dann „…“. */
export function kurzeListe(namen: string[]): string {
  return namen.length > 3 ? `${namen.slice(0, 3).join(', ')}, …` : namen.join(', ');
}
