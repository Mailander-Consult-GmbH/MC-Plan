/**
 * Prüfbericht der formalen Prüfung – freiwillig und unabhängig vom Schritt: Im
 * Planlauf steht an einem Schritt „Formale Prüfung“ (`pruefberichtMoeglich`) die
 * Schaltfläche „Prüfbericht erstellen …“. Der Bericht erledigt den Schritt nicht,
 * wählt keine Antwort und wirkt nicht auf den Ablauf; beim Erledigen fragt
 * nichts nach einem Bericht. Gespeichert wird er nicht – der Dialog erzeugt nur
 * die PDF (`pruefberichtHtml`, eigene helle Gestaltung wie die übrigen
 * Druckfassungen); die Angaben leben, solange der Dialog offen ist.
 *
 * Die Prüfpunkte sind für alle Projekte dieselben (`PRUEFPUNKT_GRUPPEN`) – die
 * des früheren Word-Berichts und die Unterschrift des Auftragnehmers. Je Punkt
 * gilt „erfüllt“, „nicht erfüllt“ oder „übersprungen“. Reicht ein
 * Planverzeichnis Pläne mit ein, gilt je Unterlage „in Ordnung“ oder
 * „mangelhaft“ (`PruefberichtUnterlage.mangelhaft`); bei einer einzigen
 * Unterlage folgt das aus den Prüfpunkten (`unterlageMangelhaft`). Sind bei
 * mehreren Prüfpunkte nicht erfüllt und keine Unterlage mangelhaft
 * (`maengelOhneUnterlage`), weist der Dialog darauf hin, und der Bericht sagt
 * es: Der Mangel kann die Einreichung als Ganzes betreffen (etwa ein fehlender
 * Qualitätsprüfbericht) – abgeleitet wird daraus kein Urteil je Unterlage.
 */
import { formatDate, today, type ISODate } from '../../../shared/dates';
import { DRUCK_SCHRIFT, html, logoImSeitenrand } from '../../../shared/print';
import { kontaktName, rolleFuerSchritt } from './engine';
import { eigenerKontakt, ortAus } from './pflichtenheft';
import type { AppData, Contact, ID, PlanDocument, PlanRun, Project, RunStep } from './types';

/** Ergebnis eines Prüfpunkts. */
export type PruefpunktErgebnis = 'erfuellt' | 'nicht_erfuellt' | 'uebersprungen';

/** Ein Prüfpunkt im Bericht: Ergebnis und Bemerkung. */
export interface PruefpunktEintrag {
  ergebnis: PruefpunktErgebnis;
  bemerkung: string;
}

/**
 * Eine eingereichte Unterlage – der Eintrag des Laufs bzw. ein mitlaufender
 * Plan. `mangelhaft` zählt nur bei mehreren Unterlagen (Urteil je Plan).
 */
export interface PruefberichtUnterlage {
  nummer: string;
  titel: string;
  index: string;
  mangelhaft: boolean;
}

/**
 * Ein Prüfbericht der formalen Prüfung – nur im Dialog und für die PDF, nicht
 * im Bestand. Angaben aus KaPlan sind vorbelegt und im Dialog änderbar.
 */
export interface Pruefbericht {
  /** Durchlauf des Schritts – für den Dateinamen. */
  durchlauf: number;
  /** Formal geprüft am. */
  datum: ISODate;
  /** Wer geprüft hat („Angemeldet als“) und wo (Ort der Unterschrift, aus dem eigenen Kontakt). */
  von: string;
  ort: string;
  /** Eingang beim PLM (Eingang des Schritts). */
  eingang: ISODate | null;
  /** Planverfasser: Firma · Person. */
  planverfasser: string;
  unterlagen: PruefberichtUnterlage[];
  /** Ergebnis je Prüfpunkt (Schlüssel aus PRUEFPUNKTE). */
  punkte: Record<string, PruefpunktEintrag>;
  /** Nur wenn nicht in Ordnung: Frist der erneuten Vorlage und an wen die Unterlage zurückgeht. */
  erneuteVorlageBis: ISODate | null;
  rueckgabeAn: string;
  hinweis: string;
}

/** Die Prüfpunkte, gegliedert wie im Bericht (Abschnitt 2). */
export const PRUEFPUNKT_GRUPPEN: { titel: string; punkte: { id: string; text: string }[] }[] = [
  {
    titel: 'Schriftfeld und Unterschriften',
    punkte: [
      { id: 'schriftfeld', text: 'Schriftfeld – richtige Vorlage' },
      { id: 'unterschrift-planverfasser', text: 'Unterschrift Planverfasser mit Datum' },
      { id: 'unterschrift-auftragnehmer', text: 'Unterschrift Auftragnehmer im Schriftfeld' },
      { id: 'gez-bearb-gepr', text: 'gez. / bearb. / gepr. – Name und Datum' },
      { id: 'signierbar', text: 'Plan weiter signierbar' },
    ],
  },
  {
    titel: 'Bezeichnung und Codierung',
    punkte: [
      { id: 'plancodierung', text: 'Plancodierung' },
      { id: 'dateibenennung', text: 'Dateibenennung' },
      { id: 'planbezeichnung', text: 'Planbezeichnung' },
      { id: 'planungsphase', text: 'Planungsphase / Planart' },
    ],
  },
  {
    titel: 'Planinhalt',
    punkte: [
      { id: 'lageskizze', text: 'Lageskizze' },
      { id: 'bauwerksnummer', text: 'Bauwerksnummer' },
      { id: 'massstab', text: 'Maßstabsangabe' },
      { id: 'hoehensystem', text: 'Höhen- und Koordinatensystem' },
      { id: 'streckenabschnitt', text: 'Streckenabschnitt' },
    ],
  },
  {
    titel: 'Begleitunterlagen und Übergabe',
    punkte: [
      { id: 'qualitaetspruefbericht', text: 'Qualitätsprüfbericht des Auftragnehmers vorhanden' },
      { id: 'pdf', text: 'PDF beim PLM' },
    ],
  },
];

export const PRUEFPUNKTE = PRUEFPUNKT_GRUPPEN.flatMap((g) => g.punkte);

export const PRUEFPUNKT_ERGEBNIS_LABEL: Record<PruefpunktErgebnis, string> = {
  erfuellt: 'erfüllt',
  nicht_erfuellt: 'nicht erfüllt',
  uebersprungen: 'übersprungen',
};

/** Nummer eines Prüfpunkts im Bericht: „2.1“ … */
export function pruefpunktNummer(id: string): string {
  return `2.${PRUEFPUNKTE.findIndex((p) => p.id === id) + 1}`;
}

/** Eintrag eines Prüfpunkts – fehlt er, gilt er als erfüllt. */
export function punktVon(bericht: Pick<Pruefbericht, 'punkte'>, id: string): PruefpunktEintrag {
  return bericht.punkte[id] ?? { ergebnis: 'erfuellt', bemerkung: '' };
}

/** Anzahl der Punkte je Ergebnis. */
export function pruefpunktZahlen(bericht: Pick<Pruefbericht, 'punkte'>): Record<PruefpunktErgebnis, number> {
  const zahlen: Record<PruefpunktErgebnis, number> = { erfuellt: 0, nicht_erfuellt: 0, uebersprungen: 0 };
  for (const p of PRUEFPUNKTE) zahlen[punktVon(bericht, p.id).ergebnis]++;
  return zahlen;
}

/**
 * Ist die Unterlage an Stelle `i` mangelhaft? Bei mehreren Unterlagen das
 * Urteil je Plan, bei einer einzigen: ein Prüfpunkt „nicht erfüllt“.
 */
export function unterlageMangelhaft(bericht: Pick<Pruefbericht, 'punkte' | 'unterlagen'>, i: number): boolean {
  return bericht.unterlagen.length > 1
    ? Boolean(bericht.unterlagen[i]?.mangelhaft)
    : pruefpunktZahlen(bericht).nicht_erfuellt > 0;
}

/** Formal in Ordnung: kein Prüfpunkt „nicht erfüllt“ und keine Unterlage mangelhaft. */
export function inOrdnung(bericht: Pick<Pruefbericht, 'punkte' | 'unterlagen'>): boolean {
  return pruefpunktZahlen(bericht).nicht_erfuellt === 0 && !bericht.unterlagen.some((u) => u.mangelhaft);
}

/** Prüfpunkte „nicht erfüllt“, aber keine von mehreren Unterlagen mangelhaft – für den Hinweis im Dialog und im Bericht. */
export function maengelOhneUnterlage(bericht: Pick<Pruefbericht, 'punkte' | 'unterlagen'>): boolean {
  return (
    bericht.unterlagen.length > 1 &&
    pruefpunktZahlen(bericht).nicht_erfuellt > 0 &&
    !bericht.unterlagen.some((u) => u.mangelhaft)
  );
}

/** Bietet der Schritt „Prüfbericht erstellen …“ an? Ein Schritt „Formale Prüfung“ (erkannt am Namen). */
export function pruefberichtMoeglich(step: Pick<RunStep, 'name'>): boolean {
  return /formale\s+pr[üu]e?fung/i.test(step.name);
}

/** Der Eintrag eines Laufs (Plan bzw. Planverzeichnis). */
export function eintragDesLaufs(data: AppData, run: Pick<PlanRun, 'documentId'>): PlanDocument | undefined {
  return data.documents.find((d) => d.id === run.documentId);
}

/**
 * Die eingereichten Unterlagen eines Laufs: der Eintrag mit dem Index des
 * Laufs, bei einem Planverzeichnis dazu die Pläne, die in ihm mitlaufen.
 */
export function unterlagenDesLaufs(data: AppData, run: Pick<PlanRun, 'documentId' | 'index'>): PruefberichtUnterlage[] {
  const doc = eintragDesLaufs(data, run);
  if (!doc) return [];
  const plaene =
    doc.kind === 'verzeichnis'
      ? data.documents.filter((d) => d.parentId === doc.id && d.kind === 'plan' && !d.eigenerLauf)
      : [];
  return [
    { nummer: doc.nummer, titel: doc.titel, index: run.index || doc.index, mangelhaft: false },
    ...plaene.map((p) => ({ nummer: p.nummer, titel: p.titel, index: p.index, mangelhaft: false })),
  ];
}

const mitFirma = (c: Contact) => {
  const name = kontaktName(c);
  return c.firma.trim() && c.firma.trim() !== name ? `${c.firma.trim()} · ${name}` : name;
};

/**
 * Planverfasser für den Bericht: die Person am nächsten Schritt vor der
 * Prüfung, dessen Funktion der Seite „Planer“ zugerechnet ist (meist die
 * Vorlage bzw. der Eingang), sonst an irgendeinem Schritt des Laufs – „Firma ·
 * Person“. Im Dialog änderbar.
 */
export function planverfasserVon(data: AppData, run: PlanRun, stepId: ID): string {
  const rollen = data.roles.filter((r) => r.projectId === run.projectId);
  const gewerk = eintragDesLaufs(data, run)?.gewerk ?? '';
  const i = run.steps.findIndex((s) => s.id === stepId);
  const reihenfolge = [...run.steps.slice(0, Math.max(0, i)).reverse(), ...run.steps.slice(i + 1)];
  for (const s of reihenfolge) {
    if (!s.contactId || rolleFuerSchritt(rollen, s.roleName, gewerk)?.seite !== 'planer') continue;
    const kontakt = data.contacts.find((c) => c.id === s.contactId);
    if (kontakt) return mitFirma(kontakt);
  }
  return '';
}

/**
 * Neuer Bericht für einen Schritt „Formale Prüfung“ (anstehend oder erledigt,
 * für seinen aktuellen Durchlauf): alle Prüfpunkte „erfüllt“ und alle
 * Unterlagen „in Ordnung“ – geändert werden nur die Abweichungen –, die
 * Angaben aus KaPlan vorbelegt; geprüft am Ist des erledigten Schritts, sonst
 * heute.
 */
export function pruefberichtVorbelegen(
  data: AppData,
  run: PlanRun,
  step: RunStep,
  { heute, bearbeiter }: { heute: ISODate; bearbeiter: string },
): Pruefbericht {
  const project = data.projects.find((p) => p.id === run.projectId);
  const planverfasser = planverfasserVon(data, run, step.id);
  return {
    durchlauf: step.durchlauf,
    datum: step.istDatum && step.istDatum <= heute ? step.istDatum : heute,
    von: bearbeiter,
    ort: project ? ortAus(eigenerKontakt(data, project)?.anschrift ?? '') : '',
    eingang: step.eingangIst,
    planverfasser,
    unterlagen: unterlagenDesLaufs(data, run),
    punkte: Object.fromEntries(PRUEFPUNKTE.map((p) => [p.id, { ergebnis: 'erfuellt', bemerkung: '' }])),
    erneuteVorlageBis: null,
    rueckgabeAn: planverfasser,
    hinweis: '',
  };
}

/** Dateiname der PDF: „Prüfbericht_<Plannummer>_Index_<Index>_<Durchlauf>.Durchlauf“. */
export function pruefberichtDateiname(run: Pick<PlanRun, 'index'>, doc: Pick<PlanDocument, 'nummer'> | undefined, bericht: Pick<Pruefbericht, 'durchlauf'>): string {
  const teile = ['Prüfbericht', doc?.nummer || 'Planlauf', run.index ? `Index_${run.index}` : '', `${bericht.durchlauf}.Durchlauf`];
  return teile
    .filter(Boolean)
    .join('_')
    .replace(/[\\/:*?"<>|]+/g, '-')
    .replace(/\s+/g, '_');
}

/* ------------------------------------------------------------------ */
/* Druckfassung                                                        */
/* ------------------------------------------------------------------ */

/** Text für `content` im Seitenrand. */
const cssText = (s: string) => `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, ' ')}"`;

/**
 * Gestaltung der PDF-Fassung: schlicht – Tabellen mit Linien, Farbe nur für den
 * Titel und „nicht erfüllt“. Setzt die Grundregeln von `druckeHtml` (Querformat,
 * Versalien im Tabellenkopf) außer Kraft.
 */
export const PRUEFBERICHT_STIL = `
  @page { size: A4 portrait; margin: 20mm 17mm 16mm 20mm; }
  body { font-size: 9.5pt; line-height: 1.4; color: #1d1d1f; }
  p { margin: 0; }
  .pb-unterzeile { font-size: 9pt; color: #6e6e73; }
  h1.pb-titel { font-size: 17pt; font-weight: 700; letter-spacing: -0.01em; color: #24456e; margin: .5mm 0 5mm; }
  h2.pb-abschnitt { font-size: 11pt; font-weight: 700; margin: 6mm 0 2mm; white-space: pre; break-after: avoid; page-break-after: avoid; }
  .pb-rot { color: #b3261e; }
  .pb-grau { color: #6e6e73; }
  table { width: 100%; border-collapse: collapse; margin: 0; }
  tr, tbody.pb-block { break-inside: avoid; page-break-inside: avoid; }
  table.pb-angaben, table.pb-ergebnis { border-top: 1.5px solid #1d1d1f; }
  table.pb-angaben th, table.pb-ergebnis th { width: 38mm; text-align: left; font-size: 9.5pt; font-weight: 400; color: #6e6e73;
    text-transform: none; letter-spacing: 0; padding: 1.3mm 3mm 1.3mm 0; border-bottom: 1px solid #d1d1d6; vertical-align: top; }
  table.pb-angaben td, table.pb-ergebnis td { padding: 1.3mm 0; border-bottom: 1px solid #d1d1d6; vertical-align: top; }
  table.pb-angaben b { font-weight: 600; }
  table.pb-ergebnis { margin-top: 5mm; }
  table.pb-ergebnis b { font-weight: 700; }
  table.pb-liste th { text-align: left; font-size: 8pt; font-weight: 600; color: #1d1d1f; text-transform: none; letter-spacing: 0;
    padding: 1.3mm 2mm; border-top: 1.5px solid #1d1d1f; border-bottom: 1px solid #1d1d1f; white-space: nowrap; }
  table.pb-liste td { padding: 1.2mm 2mm; border-bottom: 1px solid #d1d1d6; vertical-align: top; }
  table.pb-liste th:first-child, table.pb-liste td:first-child { padding-left: 0; }
  table.pb-liste th:last-child, table.pb-liste td:last-child { padding-right: 0; }
  table.pb-liste caption { text-align: left; }
  td.pb-code { white-space: nowrap; font-variant-numeric: tabular-nums; }
  td.pb-nr { width: 9mm; font-variant-numeric: tabular-nums; }
  td.pb-erg { width: 24mm; white-space: nowrap; }
  table.pb-punkte td:last-child { width: 62mm; }
  tr.pb-gruppe td { font-weight: 600; padding-top: 2.2mm; border-bottom: 1px solid #1d1d1f; }
  ol.pb-aufgaben { margin: 0; padding-left: 5mm; }
  ol.pb-aufgaben li { padding: .6mm 0; }
  .pb-absatz + .pb-absatz { margin-top: 2mm; }
  .pb-absatz + ol.pb-aufgaben { margin-top: 1.5mm; }
  .pb-unterschrift { margin-top: 12mm; break-inside: avoid; }
  .pb-u-werte, .pb-u-linie { display: grid; grid-template-columns: 1.1fr 1.4fr 1fr; gap: 5mm; }
  .pb-u-werte { align-items: end; min-height: 6mm; }
  .pb-u-linie { border-top: 1px solid #1d1d1f; padding-top: 1mm; font-size: 8pt; color: #6e6e73; }
  .pb-fuss { margin-top: 5mm; font-size: 7.5pt; color: #6e6e73; }
`;

/**
 * Der Prüfbericht als HTML für den Druckdialog (`druckeHtml` mit
 * `PRUEFBERICHT_STIL`). `logo`: Logo oben rechts auf jeder Seite als
 * `data:`-Adresse (`bildAlsDatenUrl(DRUCK_LOGO)`).
 */
export function pruefberichtHtml(
  data: AppData,
  run: PlanRun,
  bericht: Pruefbericht,
  { logo = '' }: { logo?: string } = {},
): string {
  const project: Pick<Project, 'nummer' | 'name'> = data.projects.find((p) => p.id === run.projectId) ?? { nummer: '', name: '' };
  const doc = eintragDesLaufs(data, run);
  const ok = inOrdnung(bericht);
  const zahlen = pruefpunktZahlen(bericht);
  const maengel = PRUEFPUNKTE.filter((p) => punktVon(bericht, p.id).ergebnis === 'nicht_erfuellt');
  const index = run.index || doc?.index || '';
  const mehrere = bericht.unterlagen.length > 1;
  const mangelhafte = bericht.unterlagen.filter((u) => u.mangelhaft);

  const seitenrand = `<style>
  @page {
    @top-left { content: ${cssText([project.nummer, project.name].filter(Boolean).join(' · '))}; font: 8pt ${DRUCK_SCHRIFT}; color: #6e6e73; }
    @bottom-left { content: ${cssText(`Prüfbericht formale Prüfung · ${doc?.nummer ?? ''}${index ? ` Index ${index}` : ''}`)}; font: 8pt ${DRUCK_SCHRIFT}; color: #6e6e73; }
    @bottom-right { content: "Seite " counter(page) " von " counter(pages); font: 8pt ${DRUCK_SCHRIFT}; color: #6e6e73; }
  }
  ${logoImSeitenrand(logo)}
</style>`;

  const kopf = `<div class="pb-unterzeile">Planlaufmanagement für Ausführungsunterlagen</div>
    <h1 class="pb-titel">Prüfbericht – Formale Prüfung</h1>`;

  // Planverfasser „Firma · Person“: die Firma fett wie die übrigen Werte
  const [pvFirma, ...pvRest] = bericht.planverfasser.split(' · ');
  const zeile = (label: string, wert: string) => `<tr><th>${html(label)}</th><td>${wert}</td></tr>`;
  const angaben = `<table class="pb-angaben">
    ${zeile('Projekt', `<b>${html(project.name)}</b>`)}
    ${zeile('Unterlage', `<b>${html(doc?.nummer ?? '')}${index ? ` · Index ${html(index)}` : ''}</b>${doc?.titel ? ` · ${html(doc.titel)}` : ''}`)}
    ${doc?.gewerk ? zeile('Gewerk', `<b>${html(doc.gewerk)}</b>`) : ''}
    ${bericht.planverfasser ? zeile('Planverfasser', `<b>${html(pvFirma)}</b>${pvRest.length ? ` · ${html(pvRest.join(' · '))}` : ''}`) : ''}
    ${zeile('Eingang PLM', `<b>${bericht.eingang ? formatDate(bericht.eingang) : '–'}</b>`)}
    ${zeile('Formal geprüft', `<b>${formatDate(bericht.datum)}</b>${bericht.von ? ` · ${html(bericht.von)} (PLM)` : ''}`)}
  </table>`;

  const ergebnis = `<table class="pb-ergebnis">
    ${zeile(
      'Ergebnis',
      `<b class="${ok ? '' : 'pb-rot'}">${
        ok ? 'Formal in Ordnung' : 'Formal nicht in Ordnung – erneute Vorlage beim PLM erforderlich'
      }</b><br><span class="pb-grau">${zahlen.erfuellt} von ${PRUEFPUNKTE.length} Prüfpunkten erfüllt, ${zahlen.nicht_erfuellt} nicht erfüllt, ${zahlen.uebersprungen} übersprungen${
        mehrere ? `; ${mangelhafte.length} von ${bericht.unterlagen.length} Unterlagen mangelhaft` : ''
      }</span>`,
    )}
    ${!ok && bericht.erneuteVorlageBis ? zeile('Erneute Vorlage bis', html(formatDate(bericht.erneuteVorlageBis))) : ''}
    ${!ok && bericht.rueckgabeAn.trim() ? zeile('Rückgabe an', html(bericht.rueckgabeAn)) : ''}
  </table>`;

  const unterlagen = `<h2 class="pb-abschnitt">1  Eingereichte Unterlagen</h2>
    <table class="pb-liste"><thead><tr><th>Plancode / Datei</th><th>Bezeichnung</th><th>Index</th><th>Ergebnis</th></tr></thead><tbody>${bericht.unterlagen
      .map(
        (u, i) =>
          `<tr><td class="pb-code">${html(u.nummer)}</td><td>${html(u.titel)}</td><td>${html(u.index || '–')}</td><td class="pb-erg">${
            unterlageMangelhaft(bericht, i) ? '<span class="pb-rot">mangelhaft</span>' : 'in Ordnung'
          }</td></tr>`,
      )
      .join('')}</tbody></table>`;

  const punkte = `<table class="pb-liste pb-punkte"><caption><h2 class="pb-abschnitt">2  Formale Prüfpunkte</h2></caption>
    <thead><tr><th>Nr.</th><th>Prüfpunkt</th><th>Ergebnis</th><th>Bemerkung</th></tr></thead>${PRUEFPUNKT_GRUPPEN.map(
      (g) =>
        `<tbody class="pb-block"><tr class="pb-gruppe"><td colspan="4">${html(g.titel)}</td></tr>${g.punkte
          .map((p) => {
            const e = punktVon(bericht, p.id);
            return `<tr><td class="pb-nr">${pruefpunktNummer(p.id)}</td><td>${html(p.text)}</td><td class="pb-erg${
              e.ergebnis === 'nicht_erfuellt' ? ' pb-rot' : ''
            }">${PRUEFPUNKT_ERGEBNIS_LABEL[e.ergebnis]}</td><td>${html(e.bemerkung)}</td></tr>`;
          })
          .join('')}</tbody>`,
    ).join('')}</table>`;

  // Bei mehreren Unterlagen nennt Abschnitt 3 zuerst die mangelhaften – oder dass die Mängel keiner einzelnen gelten
  const nachbesserung = ok
    ? ''
    : `<h2 class="pb-abschnitt">3  Zur Nachbesserung vor der erneuten Vorlage</h2>
    ${
      mehrere && mangelhafte.length > 0
        ? `<p class="pb-absatz">Mangelhaft: ${mangelhafte.map((u) => `<b>${html(u.nummer)}</b>`).join(', ')}</p>`
        : maengelOhneUnterlage(bericht)
          ? '<p class="pb-absatz">Die Mängel sind keiner einzelnen Unterlage zugeordnet.</p>'
          : ''
    }
    ${
      maengel.length > 0
        ? `<ol class="pb-aufgaben">${maengel
            .map((p) => {
              const e = punktVon(bericht, p.id);
              return `<li>${html(p.text)}${e.bemerkung.trim() ? ` – ${html(e.bemerkung.trim())}` : ''} <span class="pb-grau">(Prüfpunkt ${pruefpunktNummer(
                p.id,
              )})</span></li>`;
            })
            .join('')}</ol>`
        : ''
    }`;

  const hinweise = `<h2 class="pb-abschnitt">${ok ? '3' : '4'}  Hinweise</h2>
    ${bericht.hinweis.trim() ? `<p class="pb-absatz">${html(bericht.hinweis.trim()).replace(/\n/g, '<br>')}</p>` : ''}
    <p class="pb-absatz"><b>Grundsätzlich gilt:</b> Jede Unterlage erhält eine Plancodierung, auch Statiken und
      Erläuterungsberichte. Auftragnehmer und Planverfasser unterschreiben beide auf dem Schriftfeld. Dateiname und
      Plannummer im Schriftfeld sind identisch (PDF/A, 300 dpi).</p>`;

  const unterschrift = `<div class="pb-unterschrift">
    <div class="pb-u-werte"><span>${html([bericht.ort, formatDate(bericht.datum)].filter(Boolean).join(', '))}</span><span>Planlaufmanagement (PLM)</span><span>${
      bericht.von ? `i. A. ${html(bericht.von)}` : ''
    }</span></div>
    <div class="pb-u-linie"><span>Ort, Datum</span><span>Funktion · Mailänder Consult GmbH</span><span>Unterschrift</span></div>
  </div>
  <p class="pb-fuss">Die formale Prüfung bestätigt Vollständigkeit und Form der Unterlagen nach dem Pflichtenheft des Projekts;
    sie ersetzt keine fachliche Prüfung. Erstellt mit KaPlan am ${formatDate(today())}.</p>`;

  return `${seitenrand}${kopf}${angaben}${ergebnis}${unterlagen}${punkte}${nachbesserung}${hinweise}${unterschrift}`;
}
