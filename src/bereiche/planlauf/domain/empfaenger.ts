/**
 * Wer eine E-Mail bekommt: „Wer ist dieselbe Person?“ für „Erinnern …“ und
 * „Versandmail …“ (SammelErinnern), für Gliederung und Filter „Person/Firma“
 * der Fristenliste und für den Hinweis, was bei ihr sonst noch überfällig ist
 * (`weitereUeberfaellige`, E-Mail-Dialog).
 */
import { offeneFristen, type FristEintrag } from './engine';
import { anEigenePerson } from './mailRegeln';
import { anredeArt, namenSchluessel, ohneVorname } from './personenName';
import type { AppData, Contact, PlanRun, RunStep } from './types';

/**
 * Schlüssel einer Person – die einzige Stelle, die sagt, wann zwei Kontakte
 * dieselbe sind, auch über Projekte hinweg: gleiche E-Mail-Adresse und gleicher
 * Name (`namenSchluessel`: „Dr. Sabine Klein“ und „Klein, Sabine“ sind eine
 * Person). Mehrere Personen eines Büros mit gemeinsamer Adresse sind also
 * mehrere, und jede bekommt ihre eigene E-Mail mit ihrer Anrede; ein doppelt
 * geführter Kontakt bekommt eine. Ohne Vornamen zählt die Anrede mit – „Herr
 * Klein“ und „Frau Klein“ sind zwei. Ohne Adresse gelten Name und Firma.
 *
 * Nicht gemeint ist, wen das Projekt schon führt: Das fragen Besetzung
 * (`vorhandenePerson`) und Import der Funktionen (RollenImport.tsx) mit eigenen
 * Regeln.
 */
export function personSchluessel(kontakt: Pick<Contact, 'anrede' | 'vorname' | 'nachname' | 'firma' | 'email'>): string {
  const { anrede, vorname, nachname } = kontakt;
  const adresse = kontakt.email.trim().toLowerCase();
  const name = [namenSchluessel(vorname, nachname), ohneVorname(vorname, nachname) ? anredeArt(anrede) : ''];
  return [adresse, ...name, adresse ? '' : kontakt.firma.trim().toLowerCase()].join('|');
}

/**
 * Was bei der Person eines Schritts im selben Projekt sonst noch überfällig
 * ist: ihre anstehenden überfälligen Schritte ohne diesen, der dringlichste
 * zuerst. Leer ohne zuständige Person und bei der eigenen – an sie geht keine
 * E-Mail.
 */
export function weitereUeberfaellige(
  data: AppData,
  run: Pick<PlanRun, 'id' | 'projectId'>,
  step: Pick<RunStep, 'id' | 'contactId' | 'roleName'>,
): FristEintrag[] {
  const kontakte = new Map(data.contacts.map((c) => [c.id, c]));
  const kontakt = step.contactId ? kontakte.get(step.contactId) : undefined;
  if (!kontakt || anEigenePerson(data.contacts, step.contactId, step.roleName)) return [];
  const person = personSchluessel(kontakt);
  return offeneFristen(data, [run.projectId]).filter((f) => {
    if (f.ampel !== 'ueberfaellig' || (f.run.id === run.id && f.step.id === step.id)) return false;
    const seiner = f.step.contactId ? kontakte.get(f.step.contactId) : undefined;
    return seiner !== undefined && !seiner.eigen && personSchluessel(seiner) === person;
  });
}
