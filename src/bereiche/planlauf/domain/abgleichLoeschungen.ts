/**
 * Löschungen im Abgleich – der Teil von `domain/abgleich.ts`, der erkennt, was die Sicherung gelöscht hat und
 * der Bestand noch führt, und es auf Wunsch auch hier löscht.
 *
 * Gelöscht ist, was in der Sicherung fehlt **und** dort einen Löschvermerk hat (`AppData.geloescht`); was nur
 * fehlt, bleibt „nur im Bestand“. Eine Löschung ist nie vorgewählt, „alle wählen“ lässt sie aus, und die Zeile
 * sagt vorher, was mitgeht: laufende Planläufe, hier danach noch Eingetragenes, wo das Gelöschte hier noch
 * verwendet wird. Gelöscht wird mit den Funktionen aus `domain/bestand.ts`, also mit denselben Folgen wie von
 * Hand – ein Verzeichnis und seine Pläne in einem Aufruf, sonst würden die Pläne zu Einzelplänen. Der
 * Löschvermerk nennt, wer es zuerst gelöscht hat und wann: So sagt es auch der Abgleich mit einer dritten Person.
 *
 * Was zusammengehört, ist eine Zeile: ein Projekt samt Inhalt, ein Planverzeichnis samt den Plänen, die dort
 * ebenfalls gelöscht sind, ein Gewerk samt seinen Funktionen. Ein Gewerk lässt sich nur so löschen, wenn die
 * Sicherung jede seiner hiesigen Funktionen gelöscht hat – sonst nähme es mehr mit, als dort gelöscht wurde.
 *
 * Alle Funktionen sind rein.
 */
import type { ElementArt } from './abgleich';
import { anzahl, einheitZusatz, eintragungenText, juengster, laufZuletzt } from './abgleichEintraege';
import { istErledigt } from './ablauf';
import {
  eintraegeLoeschen,
  emailVorlageLoeschen,
  funktionLoeschen,
  gewerkLoeschen,
  kontaktLoeschen,
  laufLoeschen,
  projektLoeschen,
  standardFunktionLoeschen,
  workflowLoeschen,
  type Vorgang,
} from './bestand';
import { kontaktName } from './engine';
import { vorlageVerwendetIn } from './mailRegeln';
import { arbeitAmLauf } from './protokoll';
import {
  hatEigenenPlanlauf,
  istAktuellerLauf,
  RUN_STATUS_LABEL,
  type AppData,
  type ID,
  type Loeschvermerk,
  type PlanDocument,
  type PlanRun,
} from './types';

/** Löschvermerke der Sicherung nach `<Art>:<Kennung>`, in den Kennungen des Bestands. */
export type Vermerke = ReadonlyMap<string, Loeschvermerk>;

/** Was die Sicherung gelöscht hat und der Bestand noch führt – eine Zeile des Abgleichs. */
export interface Loeschung {
  art: ElementArt;
  id: ID;
  vermerk: Loeschvermerk;
  /** Was mitgeht, z. B. „3 Pläne, 1 Planlauf (1 laufend)“. */
  zusatz: string;
  /** Hier zuletzt geändert, samt dem, was mitgeht – was hier kurz vor dem Löschen dort geschah, kannte sie womöglich nicht. */
  zuletzt: string | null;
  /** Nur Einträge: die Kennungen, die mitgehen (der Eintrag selbst und dort ebenfalls gelöschte Pläne). */
  eintraege: ID[];
  /** Laufende Planläufe, die mitgehen (ein Planlauf selbst steht im `zusatz`). */
  laufend: number;
  /** Hier nach der Löschung noch Eingetragenes. */
  warnungen: string[];
  /** Wo es hier noch verwendet wird. */
  hinweise: string[];
}

export interface Loeschungen {
  /** Nach `<Art>:<Kennung>` der Zeile. */
  zeilen: Map<string, Loeschung>;
  /** Funktionen, die mit ihrem Gewerk gehen und deshalb keine eigene Zeile haben → Gewerk. */
  mitGewerk: Map<ID, string>;
  /** Dort gelöschte aktuelle Planläufe, über die allein ihre Zeile entscheidet, nicht die ihres Eintrags. */
  laeufe: Set<ID>;
}

const norm = (s: string | null) => (s ?? '').trim().toLowerCase();

/** Was die Sicherung (`s`, in den Kennungen des Bestands) gelöscht hat und der Bestand noch führt. */
export function loeschungenErmitteln(bestand: AppData, s: AppData, vermerke: Vermerke): Loeschungen {
  const zeilen: Loeschungen['zeilen'] = new Map();
  const mitGewerk: Loeschungen['mitGewerk'] = new Map();
  const laeufe: Loeschungen['laeufe'] = new Set();
  if (vermerke.size === 0) return { zeilen, mitGewerk, laeufe };

  const merken = (art: ElementArt, id: ID, vermerk: Loeschvermerk, was: Partial<Loeschung> & { laeufe?: PlanRun[]; geaendertAm?: (string | undefined)[] } = {}) => {
    const { laeufe: mit = [], geaendertAm = [], ...rest } = was;
    const danach = mit.flatMap((r) => r.protokoll.filter((p) => p.zeitpunkt > vermerk.am && arbeitAmLauf(p, r)));
    zeilen.set(`${art}:${id}`, {
      art,
      id,
      vermerk,
      zusatz: '',
      zuletzt: juengster([...geaendertAm, ...mit.map(laufZuletzt)]),
      eintraege: [],
      laufend: mit.filter((r) => r.status === 'laufend').length,
      warnungen: danach.length
        ? [`Hier danach noch eingetragen: ${eintragungenText(danach)}.`]
        : geaendertAm.some((x) => x && x > vermerk.am)
          ? ['Hier danach noch geändert.']
          : [],
      hinweise: [],
      ...rest,
    });
  };
  /** Was von einer Liste des Bestands dort gelöscht ist, mit dem Vermerk. */
  const entfallen = <T extends { id: ID }>(art: Loeschvermerk['art'], hier: T[], dort: { id: ID }[]): [T, Loeschvermerk][] => {
    const da = new Set(dort.map((x) => x.id));
    return hier.flatMap((x) => {
      const vermerk = da.has(x.id) ? undefined : vermerke.get(`${art}:${x.id}`);
      return vermerk ? [[x, vermerk] as [T, Loeschvermerk]] : [];
    });
  };

  // Projekte samt Inhalt – in den übrigen zählt, was einzeln gelöscht ist
  for (const [p, vermerk] of entfallen('projekt', bestand.projects, s.projects)) {
    const im = <T extends { projectId: ID | null }>(x: T) => x.projectId === p.id;
    const [docs, runs] = [bestand.documents.filter(im), bestand.runs.filter(im)];
    const laufend = runs.filter((r) => r.status === 'laufend').length;
    merken('projekt', p.id, vermerk, {
      zusatz: `${anzahl(docs.length, 'Eintrag', 'Einträge')}, ${anzahl(runs.length, 'Planlauf', 'Planläufe')}${laufend ? ` (${laufend} laufend)` : ''}`,
      laeufe: runs,
      geaendertAm: [p, ...docs, ...bestand.roles.filter(im), ...bestand.contacts.filter(im), ...bestand.templates.filter(im)].map((x) => x.geaendertAm),
    });
  }
  const sProjekte = new Set(s.projects.map((p) => p.id));
  const inBeiden = (x: { projectId: ID | null }) => x.projectId === null || sProjekte.has(x.projectId);

  // Einträge: dort gelöschte Pläne gehen mit ihrem Verzeichnis, wenn auch das gelöscht ist
  const eintraege = entfallen('eintrag', bestand.documents.filter(inBeiden), s.documents);
  const eintragWeg = new Set(eintraege.map(([d]) => d.id));
  const jeZeile = new Map<ID, PlanDocument[]>();
  for (const [d] of eintraege) {
    const oben = d.parentId && eintragWeg.has(d.parentId) ? d.parentId : d.id;
    jeZeile.set(oben, [...(jeZeile.get(oben) ?? []), d]);
  }
  for (const [oben, vermerk] of eintraege) {
    const docs = jeZeile.get(oben.id);
    if (!docs || (oben.parentId && eintragWeg.has(oben.parentId))) continue;
    const ids = new Set(docs.map((d) => d.id));
    const runs = bestand.runs.filter((r) => ids.has(r.documentId));
    const bleiben = bestand.documents.filter((d) => d.parentId === oben.id && !ids.has(d.id)).length;
    merken('eintrag', oben.id, vermerk, {
      zusatz: einheitZusatz({ oben, docs, runs }),
      eintraege: [...ids],
      laeufe: runs,
      geaendertAm: docs.map((d) => d.geaendertAm),
      hinweise: bleiben ? [bleiben === 1 ? '1 Plan bleibt als Einzelplan.' : `${bleiben} Pläne bleiben als Einzelpläne.`] : [],
    });
  }

  // Planläufe, deren Eintrag beide führen
  const sDocs = new Map(s.documents.map((d) => [d.id, d]));
  const bDocs = new Map(bestand.documents.map((d) => [d.id, d]));
  const sAktuell = new Set(s.runs.filter(istAktuellerLauf).map((r) => r.documentId));
  for (const [r, vermerk] of entfallen('lauf', bestand.runs.filter((x) => sDocs.has(x.documentId)), s.runs)) {
    merken('lauf', r.id, vermerk, { zusatz: RUN_STATUS_LABEL[r.status].toLowerCase(), laeufe: [r], laufend: 0 });
    const [hier, dort] = [bDocs.get(r.documentId), sDocs.get(r.documentId)!];
    // Hat der Eintrag dort schon einen anderen oder keinen eigenen Planlauf, sagt seine Zeile, was mit diesem geschieht
    if (hier && !sAktuell.has(r.documentId) && hatEigenenPlanlauf(hier, bestand.documents) && hatEigenenPlanlauf(dort, s.documents)) laeufe.add(r.id);
  }

  for (const [c, vermerk] of entfallen('kontakt', bestand.contacts.filter((x) => !x.eigen && inBeiden(x)), s.contacts)) {
    const offen = bestand.runs
      .filter((r) => r.projectId === c.projectId && r.status === 'laufend')
      .reduce((n, r) => n + r.steps.filter((x) => x.contactId === c.id && !istErledigt(x)).length, 0);
    merken('kontakt', c.id, vermerk, {
      geaendertAm: [c.geaendertAm],
      hinweise: offen ? [`Hier noch zuständig für ${anzahl(offen, 'offenen Schritt', 'offene Schritte')}.`] : [],
    });
  }

  for (const [r, vermerk] of entfallen('funktion', bestand.roles.filter(inBeiden), s.roles)) {
    const person = bestand.contacts.find((c) => c.zuordnungen.some((z) => z.roleId === r.id));
    merken('funktion', r.id, vermerk, {
      geaendertAm: [r.geaendertAm],
      hinweise: person ? [`Hier besetzt mit ${kontaktName(person)}.`] : [],
    });
  }
  for (const [r, vermerk] of entfallen('funktion', bestand.standardRollen, s.standardRollen)) merken('standardFunktion', r.id, vermerk);

  for (const [t, vermerk] of entfallen('workflow', bestand.templates.filter(inBeiden), s.templates)) {
    const pflichtenhefte = bestand.projects.filter((p) => p.pflichtenheft?.workflows.some((w) => w.workflowId === t.id));
    merken('workflow', t.id, vermerk, {
      geaendertAm: [t.geaendertAm],
      hinweise: pflichtenhefte.length ? [`Hier noch im Pflichtenheft ${pflichtenhefte.map((p) => p.nummer || p.name).join(', ')}.`] : [],
    });
  }

  for (const [x, vermerk] of entfallen('emailVorlage', bestand.emailVorlagen, s.emailVorlagen)) {
    const { workflows, varianten, laeufe: inLaeufen } = vorlageVerwendetIn(bestand, x.id);
    const wo = [
      ...(workflows.length + varianten.length ? [anzahl(workflows.length + varianten.length, 'Workflow', 'Workflows')] : []),
      ...(inLaeufen.length ? [anzahl(inLaeufen.length, 'Planlauf', 'Planläufen')] : []),
    ];
    merken('emailVorlage', x.id, vermerk, { hinweise: wo.length ? [`Hier noch gewählt in ${wo.join(' und ')}.`] : [] });
  }

  // Gewerke zuletzt: Was dort mit dem Gewerk ging, geht hier mit seiner Zeile
  const sGewerke = new Set(s.gewerke.map(norm));
  for (const g of bestand.gewerke) {
    const vermerk = sGewerke.has(norm(g)) ? undefined : vermerke.get(`gewerk:${g}`);
    if (!vermerk) continue;
    const standard = bestand.standardRollen.filter((r) => norm(r.gewerk) === norm(g));
    const projektfunktionen = bestand.roles.filter((r) => norm(r.gewerk) === norm(g));
    const zahl = standard.length + projektfunktionen.length;
    const funktionen = [
      ...standard.map((r) => `standardFunktion:${r.id}`),
      // Die eines dort gelöschten Projekts haben keine eigene Zeile und sind ebenso gelöscht
      ...projektfunktionen.filter((r) => !vermerke.has(`projekt:${r.projectId}`) || inBeiden(r)).map((r) => `funktion:${r.id}`),
    ];
    if (!funktionen.every((k) => zeilen.has(k))) continue;
    const mit = funktionen.map((k) => zeilen.get(k)!);
    const besetzt = projektfunktionen.filter((r) => bestand.contacts.some((c) => c.zuordnungen.some((z) => z.roleId === r.id))).length;
    merken('gewerk', g, vermerk, {
      zusatz: zahl ? `mit ${anzahl(zahl, 'Funktion', 'Funktionen')}` : '',
      warnungen: mit.some((l) => l.warnungen.length > 0) ? ['Hier danach noch geändert.'] : [],
      hinweise: besetzt ? [`Hier ${besetzt === 1 ? 'ist 1 Funktion' : `sind ${besetzt} Funktionen`} besetzt.`] : [],
    });
    for (const l of mit) {
      zeilen.delete(`${l.art}:${l.id}`);
      mitGewerk.set(l.id, g);
    }
  }
  return { zeilen, mitGewerk, laeufe };
}

/** Löscht das Gewählte auch im Bestand. */
export function loeschungenUebernehmen(
  daten: AppData,
  gewaehlt: Loeschung[],
  vermerke: Vermerke,
  neueId: (prefix: string) => ID,
  vorgang: Vorgang,
): AppData {
  if (gewaehlt.length === 0) return daten;
  const bisher = daten.geloescht?.length ?? 0;
  const je = (art: ElementArt) => gewaehlt.filter((l) => l.art === art).map((l) => l.id);
  // Einträge in einem Aufruf: Nur so gehen die Pläne eines Verzeichnisses mit ihm, statt Einzelpläne zu werden
  let d = eintraegeLoeschen(daten, gewaehlt.flatMap((l) => l.eintraege), neueId, vorgang);
  for (const id of je('lauf')) d = laufLoeschen(d, id, vorgang);
  for (const id of je('kontakt')) d = kontaktLoeschen(d, id, vorgang);
  for (const id of je('funktion')) d = funktionLoeschen(d, id, vorgang);
  for (const id of je('standardFunktion')) d = standardFunktionLoeschen(d, id, vorgang);
  for (const id of je('workflow')) d = workflowLoeschen(d, id, vorgang);
  for (const id of je('emailVorlage')) d = emailVorlageLoeschen(d, id, vorgang);
  for (const name of je('gewerk')) d = gewerkLoeschen(d, name, vorgang);
  for (const id of je('projekt')) d = projektLoeschen(d, id, vorgang);
  return {
    ...d,
    geloescht: d.geloescht.map((v, i) => {
      const dort = i < bisher ? undefined : vermerke.get(`${v.art}:${v.id}`);
      return dort ? { ...v, am: dort.am, bearbeiter: dort.bearbeiter } : v;
    }),
  };
}
