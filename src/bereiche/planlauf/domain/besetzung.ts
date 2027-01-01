/**
 * Besetzung der Funktionen eines Projekts – wer welche Funktion ausfüllt – als
 * reine Funktionen für den Store (`funktionBesetzen`, `personErsetzen`) und die
 * Rückfragen im Besetzungsdialog (`pages/projekt/RollenFunktionen.tsx`):
 *
 * * `vorhandenePerson`: Wer eine Person neu erfasst, die das Projekt schon
 *   führt (gleiche E-Mail, ohne E-Mail gleicher Vor- und Nachname), legte
 *   sonst eine zweite an – mit eigener Besetzung und doppelt im Register.
 * * `identitaetGeaendert`: Name oder E-Mail einer gewählten Person wurden
 *   überschrieben – berichtigte Angaben derselben Person oder eine neue Person?
 *   Die Angaben einer Person gelten überall, wo sie geführt wird. Eine neue
 *   Person erbt von der bisherigen nur, was `angabenFuerNeuePerson` zulässt.
 * * `besetzungsWechsel`: welche offenen Schritte laufender Planläufe eine
 *   Änderung der Besetzung an eine andere Person gibt. Gerechnet wird mit
 *   `zustaendigkeitenNachziehen` (Stand nachher gegen vorher) – die Regel, wer
 *   zuständig ist, steht allein in `domain/engine.ts`.
 * * `anstehendeBehalten`: Die anstehenden dieser Schritte bleiben bei der
 *   bisherigen Person (von Hand, `contactManuell`), die übrigen offenen folgen
 *   der neuen Besetzung – auch beim Aufheben einer Besetzung
 *   (`besetzungAufheben`).
 * * `schritteOhneZustaendige` und `zustaendigkeitsLuecken`: offene Schritte
 *   laufender Planläufe, für die nach der Besetzung niemand zuständig ist – je
 *   Lauf und nach Funktion · Gewerk gruppiert (Karte „Lücken
 *   der Zuständigkeit“ im Reiter „Funktion“).
 */
import { aktuelleSchritte, istErledigt } from './ablauf';
import { kontaktFuerRolleUndGewerk, rolleFuerSchritt, zustaendigkeitenNachziehen } from './engine';
import { anEigenePerson } from './mailRegeln';
import { istAktuellerLauf, type AppData, type Contact, type ID, type Role, type RunStep, type Zuordnung } from './types';

/** Die Angaben einer Person, wie der Besetzungsdialog sie erfasst. */
export type KontaktAngaben = Pick<
  Contact,
  | 'anrede'
  | 'vorname'
  | 'nachname'
  | 'firma'
  | 'email'
  | 'telefon'
  | 'mobil'
  | 'oe'
  | 'anschrift'
  | 'sharepointEingang'
  | 'sharepointAusgang'
  | 'notiz'
>;

/** Leere Angaben – Vorgabe für eine neue Person. */
export const KEINE_ANGABEN: KontaktAngaben = {
  anrede: '',
  vorname: '',
  nachname: '',
  firma: '',
  email: '',
  telefon: '',
  mobil: '',
  oe: '',
  anschrift: '',
  sharepointEingang: '',
  sharepointAusgang: '',
  notiz: '',
};

const norm = (s: string | undefined) => (s ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
const nameVon = (p: Pick<Contact, 'vorname' | 'nachname'>) => norm(`${p.vorname} ${p.nachname}`);

/**
 * Die Person des Projekts, die erfasste Angaben schon meinen: gleiche E-Mail –
 * ersatzweise gleicher Vor- und Nachname, wenn keine E-Mail widerspricht (eine
 * der beiden Seiten hat keine). `ausser`: diese Person zählt nicht (etwa die,
 * die gerade ersetzt wird).
 */
export function vorhandenePerson(
  kontakte: readonly Contact[],
  angaben: Pick<KontaktAngaben, 'vorname' | 'nachname' | 'email'>,
  ausser?: ID,
): { kontakt: Contact; grund: 'email' | 'name' } | undefined {
  const andere = kontakte.filter((c) => c.id !== ausser);
  const email = norm(angaben.email);
  const mitEmail = email ? andere.find((c) => norm(c.email) === email) : undefined;
  if (mitEmail) return { kontakt: mitEmail, grund: 'email' };
  if (!norm(angaben.nachname)) return undefined;
  const mitName = andere.find((c) => nameVon(c) === nameVon(angaben) && (!email || !norm(c.email)));
  return mitName ? { kontakt: mitName, grund: 'name' } : undefined;
}

/**
 * Wurden Name oder E-Mail einer Person überschrieben? Ein bisher leeres Feld
 * zu füllen oder nur die Schreibweise (groß/klein, Leerzeichen) zu ändern,
 * zählt nicht – das berichtigt dieselbe Person.
 */
export function identitaetGeaendert(
  kontakt: Pick<KontaktAngaben, 'vorname' | 'nachname' | 'email'>,
  angaben: Pick<KontaktAngaben, 'vorname' | 'nachname' | 'email'>,
): boolean {
  return (['vorname', 'nachname', 'email'] as const).some((f) => norm(kontakt[f]) !== '' && norm(kontakt[f]) !== norm(angaben[f]));
}

/**
 * Wem eine Angabe der Person gehört – jedes Feld von `KontaktAngaben` muss hier
 * stehen:
 *
 * * `identitaet`: woran die Person erkannt wird (Name, E-Mail).
 * * `persoenlich`: zur Person selbst – Anrede (geht in die Anrede der E-Mails),
 *   Durchwahl, Mobilnummer und die Notiz über sie.
 * * `organisation`: zur Firma, für die sie arbeitet – Firma, OE, Anschrift und
 *   die SharePoint-Ordner für den Austausch mit ihr.
 *
 * Eine neue Person bekommt von der bisherigen nur die Angaben zur Identität,
 * die im Formular stehen; alles andere nur, wenn es geändert wurde
 * (`angabenFuerNeuePerson`) – auch bei gleicher Firma.
 */
const ANGABE_GEHOERT: Record<keyof KontaktAngaben, 'identitaet' | 'persoenlich' | 'organisation'> = {
  vorname: 'identitaet',
  nachname: 'identitaet',
  email: 'identitaet',
  anrede: 'persoenlich',
  telefon: 'persoenlich',
  mobil: 'persoenlich',
  notiz: 'persoenlich',
  firma: 'organisation',
  oe: 'organisation',
  anschrift: 'organisation',
  sharepointEingang: 'organisation',
  sharepointAusgang: 'organisation',
};

/**
 * „Neue Person anlegen“, nachdem im Formular einer gewählten Person Name oder
 * E-Mail überschrieben wurden (`identitaetGeaendert`): Das Formular trägt noch
 * alles Übrige der bisherigen Person. Übernommen werden Vorname, Nachname und
 * E-Mail sowie jedes Feld, das gegenüber der bisherigen Person geändert wurde
 * (verglichen wie `norm`: ohne Leerzeichen am Rand und Groß-/Kleinschreibung).
 * Alles Unveränderte bleibt leer – Persönliches wie Angaben der Organisation
 * (Firma, OE, Anschrift, SharePoint), auch bei gleicher Firma.
 * `nichtUebernommen`: die Felder, die bei der bisherigen Person gefüllt sind
 * und deshalb leer bleiben – für den Hinweis in der Rückfrage.
 * `eingegeben`: Name, E-Mail und die geänderten Felder – damit ergänzt
 * `leereErgaenzen` eine Person, die das Projekt schon führt (Rückfrage
 * „Person schon im Projekt“). Seit alles Unveränderte leer bleibt, sind das
 * genau die Angaben der neuen Person.
 */
export function angabenFuerNeuePerson(
  kontakt: Partial<KontaktAngaben>,
  angaben: KontaktAngaben,
): { angaben: KontaktAngaben; eingegeben: Partial<KontaktAngaben>; nichtUebernommen: (keyof KontaktAngaben)[] } {
  const geaendert = (f: keyof KontaktAngaben) => norm(kontakt[f]) !== norm(angaben[f]);
  const neu: KontaktAngaben = { ...KEINE_ANGABEN };
  const eingegeben: Partial<KontaktAngaben> = {};
  const nichtUebernommen: (keyof KontaktAngaben)[] = [];
  for (const f of Object.keys(KEINE_ANGABEN) as (keyof KontaktAngaben)[]) {
    const art = ANGABE_GEHOERT[f];
    if (art === 'identitaet' || geaendert(f)) {
      neu[f] = angaben[f];
      eingegeben[f] = angaben[f];
    } else if (norm(kontakt[f])) nichtUebernommen.push(f);
  }
  return { angaben: neu, eingegeben, nichtUebernommen };
}

/** Nur die Angaben, die bei der Person noch leer sind – eine vorhandene Person behält, was sie hat. */
export function leereErgaenzen(kontakt: Contact, angaben: Partial<KontaktAngaben>): Partial<KontaktAngaben> {
  const ergaenzt: Partial<KontaktAngaben> = {};
  for (const feld of Object.keys(KEINE_ANGABEN) as (keyof KontaktAngaben)[]) {
    const wert = angaben[feld];
    if (wert?.trim() && !(kontakt[feld] ?? '').trim()) ergaenzt[feld] = wert;
  }
  return ergaenzt;
}

/** Ein offener Schritt, den eine Änderung der Besetzung an eine andere Person gibt. */
export interface Wechsel {
  runId: ID;
  stepId: ID;
  /** Bisher zuständig. */
  von: ID;
  /** Danach zuständig (null: niemand). */
  an: ID | null;
  /** Der Schritt steht gerade an. */
  anstehend: boolean;
}

/**
 * Offene Schritte laufender Planläufe des Projekts, die nach der Änderung
 * (`nachher`, schon mit `zustaendigkeitenNachziehen` gerechnet) eine andere
 * Person haben als vorher. Schritte ohne bisherige Person zählen nicht – sie
 * bekommen erst eine.
 */
export function besetzungsWechsel(vorher: AppData, nachher: AppData, projectId: ID): Wechsel[] {
  const wechsel: Wechsel[] = [];
  for (const run of vorher.runs) {
    if (run.projectId !== projectId || run.status !== 'laufend') continue;
    const neu = nachher.runs.find((r) => r.id === run.id);
    if (!neu) continue;
    const anstehend = new Set(aktuelleSchritte(run).map((s) => s.id));
    for (const s of run.steps) {
      if (!s.contactId || istErledigt(s)) continue;
      const danach = neu.steps.find((x) => x.id === s.id);
      if (!danach || danach.contactId === s.contactId) continue;
      wechsel.push({ runId: run.id, stepId: s.id, von: s.contactId, an: danach.contactId, anstehend: anstehend.has(s.id) });
    }
  }
  return wechsel;
}

/**
 * Lässt die anstehenden Schritte, die `neu` an eine andere Person gäbe, bei der
 * bisherigen: Sie bekommt sie von Hand (`contactManuell`), so zieht
 * `zustaendigkeitenNachziehen` sie nicht um. Die übrigen offenen Schritte
 * folgen der neuen Besetzung.
 */
export function anstehendeBehalten(vorher: AppData, neu: AppData, projectId: ID): AppData {
  const bleiben = new Set(
    besetzungsWechsel(vorher, zustaendigkeitenNachziehen(neu), projectId)
      .filter((w) => w.anstehend)
      .map((w) => `${w.runId}|${w.stepId}`),
  );
  if (bleiben.size === 0) return neu;
  return {
    ...neu,
    runs: neu.runs.map((run) =>
      run.steps.some((s) => bleiben.has(`${run.id}|${s.id}`))
        ? { ...run, steps: run.steps.map((s) => (bleiben.has(`${run.id}|${s.id}`) ? { ...s, contactManuell: true } : s)) }
        : run,
    ),
  };
}

/** Besetzung einer Funktion bzw. Angaben einer Person aus dem Besetzungsdialog. */
export interface Besetzung {
  projectId: ID;
  /** Funktion, die die Person ausfüllt; null = nur die Angaben speichern. */
  rolleId: ID | null;
  /** Vorhandene Person – null: eine neue mit `neueId`. */
  kontaktId: ID | null;
  neueId: ID;
  /** Angaben der Person (bei einer vorhandenen nur, was sich ändert). */
  angaben: Partial<KontaktAngaben>;
  /** Anstehende Schritte bleiben bei der bisherigen Person (siehe `anstehendeBehalten`). */
  anstehendeBehalten: boolean;
}

/**
 * Speichert die Person und gibt ihr die Funktion; wer die Funktion bisher
 * ausfüllte, verliert sie (eine Funktion hat genau eine Person). Die Schritte
 * laufender Planläufe zieht danach `zustaendigkeitenNachziehen` nach.
 */
export function funktionBesetzen(daten: AppData, b: Besetzung): AppData {
  const rolle = b.rolleId ? daten.roles.find((r) => r.id === b.rolleId && r.projectId === b.projectId) : undefined;
  const zuordnung: Zuordnung[] = rolle ? [{ roleId: rolle.id, gewerk: rolle.gewerk }] : [];
  const ohneRolle = (zuordnungen: Zuordnung[]) => zuordnungen.filter((z) => z.roleId !== rolle?.id);
  const contacts = daten.contacts.map((c) => {
    if (c.id === b.kontaktId) return { ...c, ...b.angaben, zuordnungen: [...ohneRolle(c.zuordnungen), ...zuordnung] };
    if (rolle && c.projectId === b.projectId && c.zuordnungen.some((z) => z.roleId === rolle.id)) {
      return { ...c, zuordnungen: ohneRolle(c.zuordnungen) };
    }
    return c;
  });
  if (!b.kontaktId) {
    contacts.push({ ...KEINE_ANGABEN, ...b.angaben, id: b.neueId, projectId: b.projectId, zuordnungen: zuordnung, eigen: false });
  }
  const neu = { ...daten, contacts };
  return b.anstehendeBehalten ? anstehendeBehalten(daten, neu, b.projectId) : neu;
}

/** „Besetzung aufheben“: Die Person verliert eine Funktion und bleibt im Projekt. */
export interface Aufhebung {
  projectId: ID;
  rolleId: ID;
  kontaktId: ID;
  /** Anstehende Schritte bleiben bei der Person (siehe `anstehendeBehalten`). */
  anstehendeBehalten: boolean;
}

/**
 * Hebt die Besetzung einer Funktion auf. Welche offenen Schritte die Person
 * dadurch verliert, sagt vorher `besetzungsWechsel` (Rückfrage „Zuständigkeit
 * wechselt“) – sie gehen an die übergreifende Funktion gleichen Namens oder an
 * niemanden; mit `anstehendeBehalten` bleiben die anstehenden bei ihr.
 */
export function besetzungAufheben(daten: AppData, a: Aufhebung): AppData {
  const contacts = daten.contacts.map((c) =>
    c.id === a.kontaktId && c.projectId === a.projectId
      ? { ...c, zuordnungen: c.zuordnungen.filter((z) => z.roleId !== a.rolleId) }
      : c,
  );
  const neu = { ...daten, contacts };
  return a.anstehendeBehalten ? anstehendeBehalten(daten, neu, a.projectId) : neu;
}

/** „Person ersetzen“: Eine Person scheidet aus, eine andere übernimmt alle ihre Funktionen. */
export interface Ersetzung {
  projectId: ID;
  /** Die ausscheidende Person. */
  altId: ID;
  /** Wer übernimmt: eine vorhandene Person – null: eine neue mit `neueId`. */
  kontaktId: ID | null;
  neueId: ID;
  /** Angaben der neuen Person bzw. das, was bei der vorhandenen ergänzt wird. */
  angaben: Partial<KontaktAngaben>;
  anstehendeBehalten: boolean;
}

/**
 * Gibt alle Funktionen der ausscheidenden Person an die übernehmende; die
 * ausscheidende bleibt ohne Funktion im Projekt (erledigte Schritte und
 * Erinnerungen nennen sie weiter). Offene Schritte laufender Planläufe folgen
 * der neuen Besetzung – außer den anstehenden, wenn `anstehendeBehalten`.
 */
export function personErsetzen(daten: AppData, e: Ersetzung): AppData {
  const alt = daten.contacts.find((c) => c.id === e.altId && c.projectId === e.projectId);
  if (!alt || alt.id === e.kontaktId) return daten;
  const uebergeben = alt.zuordnungen;
  const contacts = daten.contacts.map((c) => {
    if (c.id === alt.id) return { ...c, zuordnungen: [] };
    if (c.id === e.kontaktId) {
      const dazu = uebergeben.filter((z) => !c.zuordnungen.some((x) => x.roleId === z.roleId));
      return { ...c, ...e.angaben, zuordnungen: [...c.zuordnungen, ...dazu] };
    }
    return c;
  });
  if (!e.kontaktId) {
    contacts.push({ ...KEINE_ANGABEN, ...e.angaben, id: e.neueId, projectId: e.projectId, zuordnungen: uebergeben, eigen: false });
  }
  const neu = { ...daten, contacts };
  return e.anstehendeBehalten ? anstehendeBehalten(daten, neu, e.projectId) : neu;
}

/** Zahlen für Rückfrage und Kurzmeldung: offene und anstehende Schritte, laufende Planläufe, bisherige Personen. */
export function wechselZahlen(wechsel: readonly Wechsel[]): { offen: number; anstehend: number; laeufe: number; von: ID[] } {
  return {
    offen: wechsel.length,
    anstehend: wechsel.filter((w) => w.anstehend).length,
    laeufe: new Set(wechsel.map((w) => w.runId)).size,
    von: [...new Set(wechsel.map((w) => w.von))],
  };
}

/* ------------------------------------------------------------------ */
/* Lücken der Zuständigkeit                                            */
/* ------------------------------------------------------------------ */

/** Ein offener Schritt, für den niemand zuständig ist. */
export interface SchrittOhnePerson {
  step: RunStep;
  /** Der Schritt steht gerade an (`aktuelleSchritte`). */
  anstehend: boolean;
}

/** Gleiche Bezeichnung bzw. gleiches Gewerk – ohne Groß-/Kleinschreibung und Leerzeichen am Rand. */
const normal = (text: string) => text.trim().toLowerCase();

/**
 * Offene Schritte der laufenden, aktuellen Planläufe eines Projekts, für die
 * nach der Besetzung niemand zuständig ist – je Lauf-ID; Läufe ohne solche
 * Schritte fehlen. Offen ist jeder Schritt, der weder erledigt noch
 * übersprungen ist – auch einer, der erst nach einer anderen Antwort an die
 * Reihe käme. Wer zuständig ist, sagt allein `kontaktFuerRolleUndGewerk`
 * (mit dem Gewerk des Eintrags); ein Schritt, den jemand von Hand übernommen
 * hat, ist keine Lücke, ebenso wenig einer bei der eigenen Person
 * (`anEigenePerson` – die Funktion Planlaufmanagement übernimmt stets die
 * angemeldete Person).
 */
export function schritteOhneZustaendige(
  data: Pick<AppData, 'runs' | 'documents' | 'contacts' | 'roles'>,
  projectId: ID,
): Map<ID, SchrittOhnePerson[]> {
  const kontakte = data.contacts.filter((c) => c.projectId === projectId);
  const rollen = data.roles.filter((r) => r.projectId === projectId);
  // Je Bezeichnung und Gewerk einmal gefragt – viele Schritte nennen dieselbe Funktion
  const frei = new Map<string, boolean>();
  const ohnePerson = (roleName: string, gewerk: string) => {
    const schluessel = `${normal(roleName)}\u0000${normal(gewerk)}`;
    let wert = frei.get(schluessel);
    if (wert === undefined) {
      const kontakt = kontaktFuerRolleUndGewerk(kontakte, rollen, roleName, gewerk);
      wert = kontakt === null && !anEigenePerson(kontakte, null, roleName);
      frei.set(schluessel, wert);
    }
    return wert;
  };
  const ergebnis = new Map<ID, SchrittOhnePerson[]>();
  for (const run of data.runs) {
    if (run.projectId !== projectId || run.status !== 'laufend' || !istAktuellerLauf(run)) continue;
    const gewerk = data.documents.find((d) => d.id === run.documentId)?.gewerk ?? '';
    const offen = run.steps.filter(
      (s) => !istErledigt(s) && !(s.contactManuell && s.contactId) && ohnePerson(s.roleName, gewerk),
    );
    if (offen.length === 0) continue;
    const anstehend = new Set(aktuelleSchritte(run).map((s) => s.id));
    ergebnis.set(
      run.id,
      offen.map((step) => ({ step, anstehend: anstehend.has(step.id) })),
    );
  }
  return ergebnis;
}

/** Eine Lücke der Zuständigkeit: Funktion · Gewerk, für die offene Schritte niemanden haben. */
export interface Luecke {
  /** Bezeichnung der Funktion, wie die Schritte sie nennen ('' = Schritte ohne Funktion). */
  roleName: string;
  /** Gewerk der Einträge ('' = ohne Gewerk). */
  gewerk: string;
  /**
   * Die Funktion des Projekts, die die Schritte meinen (`rolleFuerSchritt`:
   * die des Gewerks, ersatzweise die übergreifende) – fehlt, wenn das Projekt
   * keine Funktion dieses Namens führt.
   */
  rolle: Role | undefined;
  /**
   * Den Einträgen fehlt das Gewerk, und die Funktion führt das Projekt nur in Gewerken: Die Lücke schließt das
   * Gewerk am Eintrag – eine neue übergreifende Funktion gäbe es dann doppelt.
   */
  gewerkFehlt: boolean;
  /** Betroffene Planläufe. */
  laeufe: ID[];
  /** Offene Schritte ohne Person … */
  schritte: number;
  /** … davon gerade anstehend. */
  anstehend: number;
}

/**
 * Die Lücken der Zuständigkeit eines Projekts, gruppiert nach Funktion ·
 * Gewerk – gerechnet aus `schritteOhneZustaendige`. Zuerst die mit
 * anstehenden Schritten, dann nach Zahl der Schritte und Bezeichnung.
 */
export function zustaendigkeitsLuecken(
  data: Pick<AppData, 'runs' | 'documents' | 'contacts' | 'roles'>,
  projectId: ID,
  jeLauf: Map<ID, SchrittOhnePerson[]> = schritteOhneZustaendige(data, projectId),
): Luecke[] {
  const rollen = data.roles.filter((r) => r.projectId === projectId);
  const gruppen = new Map<string, Luecke>();
  for (const [runId, schritte] of jeLauf) {
    const run = data.runs.find((r) => r.id === runId);
    const gewerk = (run && data.documents.find((d) => d.id === run.documentId)?.gewerk) || '';
    for (const { step, anstehend } of schritte) {
      const schluessel = `${normal(step.roleName)}\u0000${normal(gewerk)}`;
      let luecke = gruppen.get(schluessel);
      if (!luecke) {
        const rolle = step.roleName.trim() ? rolleFuerSchritt(rollen, step.roleName, gewerk) : undefined;
        luecke = {
          roleName: step.roleName.trim(),
          gewerk: gewerk.trim(),
          rolle,
          gewerkFehlt: !gewerk.trim() && !rolle && rollen.some((r) => normal(r.name) === normal(step.roleName)),
          laeufe: [],
          schritte: 0,
          anstehend: 0,
        };
        gruppen.set(schluessel, luecke);
      }
      if (!luecke.laeufe.includes(runId)) luecke.laeufe.push(runId);
      luecke.schritte += 1;
      if (anstehend) luecke.anstehend += 1;
    }
  }
  return [...gruppen.values()].sort(
    (a, b) =>
      b.anstehend - a.anstehend ||
      b.schritte - a.schritte ||
      `${a.roleName} ${a.gewerk}`.localeCompare(`${b.roleName} ${b.gewerk}`, 'de'),
  );
}

/** „Fachplaner · VA“ – Bezeichnung einer Lücke; ohne Gewerk nur die Funktion, ohne Funktion „Ohne Funktion“. */
export function lueckeName(l: Pick<Luecke, 'roleName' | 'gewerk'>): string {
  const funktion = l.roleName || 'Ohne Funktion';
  return l.gewerk ? `${funktion} · ${l.gewerk}` : funktion;
}
