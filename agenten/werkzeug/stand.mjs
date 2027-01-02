#!/usr/bin/env node
/**
 * Stand der Agenten: Befunde, Iterationen, Fragen an den Auftraggeber.
 *
 * Geschrieben wird der Stand (agenten/stand/*.json) **nur hierüber und nur vom
 * Chef-Agenten** – die übrigen Agenten legen ihre Ergebnisse als eigene Dateien
 * im Arbeitsordner der Iteration ab (agenten/.arbeit/<Nr>/), der Chef nimmt sie
 * auf. So schreiben nie zwei Agenten dieselbe Datei, und jede Angabe wird
 * geprüft, bevor sie im Stand landet.
 *
 *   node agenten/werkzeug/stand.mjs hilfe
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const WURZEL = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const STAND = join(WURZEL, 'agenten', 'stand');
const ARBEIT = join(WURZEL, 'agenten', '.arbeit');
const BILDER = join(WURZEL, 'agenten', 'berichte', 'bilder');

export const TESTER = ['fach', 'einstieg', 'qualitaet'];
/** Woher Befunde kommen: die drei Tester und – vom Chef aus agenten/stand/nebenbefunde.md
 *  zusammengestellt – das, was Programmierer und Gutachter nebenbei gesehen haben. */
export const QUELLEN = [...TESTER, 'team'];
const ARTEN = ['fehler', 'bedienung', 'verstaendlichkeit', 'gestaltung', 'funktion', 'rueckschritt'];
const GEWICHTE = ['hoch', 'mittel', 'gering'];
const SCHWIERIGKEITEN = ['leicht', 'mittel', 'schwer'];
const RISIKEN = ['gering', 'mittel', 'hoch'];
const EMPFEHLUNGEN = ['umsetzen', 'zurueckstellen', 'verwerfen'];
const URTEILE = ['uebernehmen', 'nachbessern', 'verwerfen'];
export const STATUS = ['gemeldet', 'geprueft', 'in-arbeit', 'uebernommen', 'verworfen', 'zurueckgestellt'];
/** Beste Note, mit der eine Änderung noch als „gut“ gilt und übernommen wird (Schulnoten 1–6). */
export const NOTE_GUT = 2.5;

// ---------------------------------------------------------------- Dateien

function lesen(name, vorgabe) {
  const datei = join(STAND, name);
  if (!existsSync(datei)) return structuredClone(vorgabe);
  return JSON.parse(readFileSync(datei, 'utf8'));
}

/** Erst in eine Nachbardatei, dann umbenennen – ein abgebrochener Lauf hinterlässt keinen halben Stand. */
export function schreiben(name, daten) {
  mkdirSync(STAND, { recursive: true });
  const datei = join(STAND, name);
  writeFileSync(`${datei}.neu`, `${JSON.stringify(daten, null, 2)}\n`);
  renameSync(`${datei}.neu`, datei);
}

export const ladeBefunde = () => lesen('befunde.json', { naechsteNummer: 1, befunde: [] });
export const ladeTagebuch = () =>
  lesen('tagebuch.json', { status: 'aktiv', beginn: null, ende: null, laufend: null, waechter: null, berichtsruf: null, iterationen: [], berichte: [] });
export const ladeFragen = () => lesen('fragen.json', { naechsteNummer: 1, fragen: [] });
export const ladeGebiete = () => lesen('gebiete.json', { gebiete: [] });

const jetzt = () => new Date().toISOString();
const dreistellig = (n) => String(n).padStart(3, '0');
const arbeitsordner = (nr) => join(ARBEIT, dreistellig(nr));

function abbruch(text) {
  console.error(`Fehler: ${text}`);
  process.exit(1);
}

function jsonDatei(datei) {
  try {
    return JSON.parse(readFileSync(datei, 'utf8'));
  } catch (e) {
    abbruch(`${relative(WURZEL, datei)} ist kein gültiges JSON (${e.message})`);
  }
}

// ---------------------------------------------------------------- Prüfungen

const istText = (w) => typeof w === 'string' && w.trim().length > 0;
const einerVon = (w, liste) => liste.includes(w);

function pruefeBefund(b, wo) {
  const fehlt = [];
  if (!istText(b.titel)) fehlt.push('titel');
  if (!istText(b.ansicht)) fehlt.push('ansicht');
  if (!einerVon(b.art, ARTEN)) fehlt.push(`art (${ARTEN.join('|')})`);
  if (!einerVon(b.gewicht, GEWICHTE)) fehlt.push(`gewicht (${GEWICHTE.join('|')})`);
  if (!istText(b.beschreibung)) fehlt.push('beschreibung');
  if (!Array.isArray(b.schritte) || b.schritte.length === 0) fehlt.push('schritte (Liste, mindestens ein Eintrag)');
  if (!istText(b.vorschlag)) fehlt.push('vorschlag');
  if (fehlt.length) abbruch(`${wo}: es fehlt oder ist ungültig: ${fehlt.join(', ')}`);
}

function pruefePruefung(p, wo) {
  const fehlt = [];
  if (!istText(p.id)) fehlt.push('id');
  if (typeof p.bestaetigt !== 'boolean') fehlt.push('bestaetigt (true|false)');
  if (!einerVon(p.empfehlung, EMPFEHLUNGEN)) fehlt.push(`empfehlung (${EMPFEHLUNGEN.join('|')})`);
  if (!istText(p.begruendung)) fehlt.push('begruendung');
  if (p.empfehlung !== 'verwerfen') {
    if (!einerVon(p.schwierigkeit, SCHWIERIGKEITEN)) fehlt.push(`schwierigkeit (${SCHWIERIGKEITEN.join('|')})`);
    if (!(Number.isInteger(p.nutzen) && p.nutzen >= 1 && p.nutzen <= 5)) fehlt.push('nutzen (1–5)');
    if (!einerVon(p.risiko, RISIKEN)) fehlt.push(`risiko (${RISIKEN.join('|')})`);
  }
  if (fehlt.length) abbruch(`${wo}: es fehlt oder ist ungültig: ${fehlt.join(', ')}`);
}

const istNote = (w) => typeof w === 'number' && w >= 1 && w <= 6;

function pruefeGutachten(g, wo) {
  const fehlt = [];
  if (!istText(g.id)) fehlt.push('id');
  if (!istNote(g.note)) fehlt.push('note (Schulnote 1–6)');
  if (!einerVon(g.urteil, URTEILE)) fehlt.push(`urteil (${URTEILE.join('|')})`);
  if (!istText(g.begruendung)) fehlt.push('begruendung');
  const k = g.kriterien ?? {};
  for (const name of ['nutzen', 'umsetzung', 'bedienung', 'regeltreue']) {
    if (!istNote(k[name])) fehlt.push(`kriterien.${name} (1–6)`);
  }
  const p = g.pruefungen ?? {};
  for (const name of ['typecheck', 'build', 'darstellungen', 'doku']) {
    if (typeof p[name] !== 'boolean') fehlt.push(`pruefungen.${name} (true|false)`);
  }
  if (fehlt.length) abbruch(`${wo}: es fehlt oder ist ungültig: ${fehlt.join(', ')}`);
  if (g.urteil === 'uebernehmen') {
    if (g.note > NOTE_GUT) abbruch(`${wo}: Urteil „uebernehmen“ verlangt eine Note bis ${NOTE_GUT} – hier ${g.note}`);
    const offen = Object.entries(p).filter(([, ok]) => ok !== true).map(([name]) => name);
    if (offen.length) abbruch(`${wo}: Urteil „uebernehmen“ verlangt alle Pflichtprüfungen – offen: ${offen.join(', ')}`);
  }
}

// ---------------------------------------------------------------- Bilder

/**
 * Legt ein Belegbild für den Bericht ab (agenten/berichte/bilder/), höchstens
 * 1100 px breit – größere verkleinert der Browser. Liefert den Pfad relativ zur
 * Wurzel oder `null`, wenn es das Bild nicht gibt.
 */
async function bildUebernehmen(quelle, zielName) {
  if (!istText(quelle)) return null;
  const von = resolve(WURZEL, quelle);
  if (!existsSync(von)) {
    console.warn(`Hinweis: Bild ${quelle} gibt es nicht – der Bericht zeigt keines.`);
    return null;
  }
  mkdirSync(BILDER, { recursive: true });
  const ziel = join(BILDER, zielName);
  if (resolve(von) === resolve(ziel)) return relative(WURZEL, ziel);
  let verkleinert = false;
  if (statSync(von).size > 90_000) {
    try {
      const { verkleinern } = await import('./bild.mjs');
      await verkleinern(von, ziel, 1100);
      verkleinert = true;
    } catch (e) {
      console.warn(`Hinweis: Bild ${quelle} ließ sich nicht verkleinern (${e.message}) – unverändert übernommen.`);
    }
  }
  if (!verkleinert) copyFileSync(von, ziel);
  return relative(WURZEL, ziel);
}

// ---------------------------------------------------------------- Befehle

function findeBefund(daten, id) {
  const b = daten.befunde.find((x) => x.id === id);
  if (!b) abbruch(`Befund ${id} gibt es nicht`);
  return b;
}

function zaehle(befunde) {
  const z = Object.fromEntries(STATUS.map((s) => [s, 0]));
  for (const b of befunde) z[b.status] = (z[b.status] ?? 0) + 1;
  return z;
}

function zeile(b) {
  const p = b.pruefung;
  const klasse = p?.schwierigkeit ? `${p.schwierigkeit}, Nutzen ${p.nutzen}, Risiko ${p.risiko}` : b.gewicht;
  const note = b.gutachten ? `, Note ${b.gutachten.note}` : '';
  const paket = b.mitPaket ? `, mit ${b.mitPaket}` : '';
  return `${b.id}  ${b.status.padEnd(15)} [${b.tester}, It. ${b.iteration}, ${klasse}${note}${paket}]  ${b.ansicht}: ${b.titel}`;
}

/** Befunde, die im Paket eines anderen mitlaufen (`in-arbeit … --zusammen`) – sie teilen dessen Schicksal. */
function mitlaufende(daten, b) {
  return (b.umsetzung?.zusammen ?? []).map((id) => findeBefund(daten, id));
}

const befehle = {
  hilfe() {
    console.log(`Stand der Agenten – Befehle:

  status                               Überblick: Iterationen, Zähler, laufende Arbeit, offene Fragen
  einrichten --beginn <ISO> --ende <ISO>   Zeitraum festlegen (einmalig bzw. bei Änderung)
  gebiete                              Testgebiete mit der Zahl der bisherigen Durchgänge
  iteration-beginnen --fach <Gebiet> --einstieg <Gebiet> --qualitaet <Gebiet>
                                       neue Iteration; legt agenten/.arbeit/<Nr>/ an (Gebiete: siehe „gebiete“,
                                       zwei mit + verbinden)
  iteration-beginnen --art umsetzung   Runde ohne Tester: nur den Rückstand abarbeiten
  befunde-aufnehmen <Nr>               befunde-<tester>.json der Iteration aufnehmen (vergibt F-Nummern)
  pruefung-aufnehmen <Nr>              pruefung*.json der Iteration aufnehmen
  entscheiden <F-Nr> umsetzen|zurueckstellen|verwerfen "<Grund>"
  in-arbeit <F-Nr> standard|schwer <Zweig>   Arbeitspaket vergeben
  umsetzung-aufnehmen <Nr> <F-Nr>      umsetzung-<F-Nr>.json aufnehmen
  gutachten-aufnehmen <Nr> <F-Nr>      gutachten-<F-Nr>.json aufnehmen; bei „uebernehmen“/„verwerfen“
                                       schließt es den Befund ab und legt die Belegbilder ab
  uebernommen <F-Nr> <Commit>          nach dem Zusammenführen: Commit im Arbeitszweig vermerken
  setzen <F-Nr> '<JSON>'               einzelne Felder eines Befunds überschreiben (flach zusammengeführt)
  iteration-beenden <Nr> "<Notiz>" [--stoerung "<Text>"]
  zustand aktiv|pausiert|beendet       Betrieb der Agenten
  merke waechter|berichtsruf <Kennung> Kennungen der beiden Weckrufe vermerken (zum Pausieren und Beenden)
  frage "<Titel>" "<Text>" [--befund <F-Nr>]   Entscheidung für den Auftraggeber vormerken
  antwort <E-Nr> "<Antwort>"           Antwort des Auftraggebers vermerken
  liste [--status <s>] [--iteration <n>] [--kurz]   Befunde auflisten
  zeige <F-Nr>                         einen Befund vollständig ausgeben`);
  },

  status() {
    const t = ladeTagebuch();
    const { befunde } = ladeBefunde();
    const { fragen } = ladeFragen();
    const z = zaehle(befunde);
    const letzte = t.iterationen.at(-1);
    console.log(`Betrieb: ${t.status} · Zeitraum ${t.beginn ?? '?'} bis ${t.ende ?? '?'} · jetzt ${jetzt()}`);
    console.log(`Iterationen: ${t.iterationen.length}${letzte ? ` · letzte Nr. ${letzte.nr} (${letzte.ende ? `beendet ${letzte.ende}` : 'NICHT beendet'})` : ''}`);
    console.log(`Laufend: ${t.laufend ? `Iteration ${t.laufend.nr} seit ${t.laufend.seit}` : 'nichts'}`);
    if (t.laufend) {
      const eigene = befunde.filter((b) => b.iteration === t.laufend.nr);
      const offen = befunde.filter((b) => ['gemeldet', 'geprueft', 'in-arbeit'].includes(b.status));
      console.log(`  Befunde dieser Iteration: ${eigene.length} · noch zu bearbeiten (alle Iterationen): ${offen.map((b) => `${b.id} ${b.status}${b.status === 'geprueft' ? (b.entscheidung?.was === 'umsetzen' ? '/zur Umsetzung entschieden' : '/noch zu entscheiden') : ''}${b.status === 'in-arbeit' ? (b.gutachten ? `/Gutachten ${b.gutachten.urteil}` : b.umsetzung?.geliefertAm ? '/umgesetzt' : '/beim Programmierer') : ''}`).join(', ') || 'nichts'}`);
    }
    console.log(`Weckrufe: Wächter ${t.waechter ?? 'nicht vermerkt'} · Tagesbericht ${t.berichtsruf ?? 'nicht vermerkt'}`);
    console.log(`Befunde: ${befunde.length} · ${STATUS.map((s) => `${s} ${z[s]}`).join(' · ')}`);
    const offen = fragen.filter((f) => !f.antwort);
    console.log(`Offene Fragen an den Auftraggeber: ${offen.length}${offen.length ? ` (${offen.map((f) => f.id).join(', ')})` : ''}`);
    const letzterBericht = t.berichte.at(-1);
    console.log(`Letzter Tagesbericht: ${letzterBericht ? `${letzterBericht.datum} (bis ${letzterBericht.bis})` : 'noch keiner'}`);
  },

  einrichten(arg) {
    const t = ladeTagebuch();
    if (arg.beginn) t.beginn = arg.beginn;
    if (arg.ende) t.ende = arg.ende;
    schreiben('tagebuch.json', t);
    console.log(`Zeitraum: ${t.beginn} bis ${t.ende}`);
  },

  gebiete() {
    const { gebiete } = ladeGebiete();
    const t = ladeTagebuch();
    const zahl = Object.fromEntries(gebiete.map((g) => [g.id, { n: 0, zuletzt: 0 }]));
    for (const it of t.iterationen) {
      for (const g of Object.values(it.schwerpunkte ?? {})) {
        for (const id of String(g).split(/[,+]/).map((x) => x.trim())) {
          if (zahl[id]) {
            zahl[id].n += 1;
            zahl[id].zuletzt = it.nr;
          }
        }
      }
    }
    for (const g of [...gebiete].sort((a, b) => zahl[a.id].n - zahl[b.id].n || zahl[a.id].zuletzt - zahl[b.id].zuletzt)) {
      const z = zahl[g.id];
      console.log(`${String(z.n).padStart(3)}×  ${g.id.padEnd(18)} ${g.name}${z.zuletzt ? ` (zuletzt Iteration ${z.zuletzt})` : ''}`);
    }
  },

  'iteration-beginnen'(arg) {
    const t = ladeTagebuch();
    if (t.status !== 'aktiv') abbruch(`Betrieb ist „${t.status}“ – keine neue Iteration`);
    if (t.laufend) abbruch(`Iteration ${t.laufend.nr} ist nicht beendet – erst aufräumen und iteration-beenden`);
    const kennungen = new Set(ladeGebiete().gebiete.map((g) => g.id));
    const schwerpunkte = {};
    // Eine Umsetzungsrunde arbeitet nur den Rückstand ab – ohne Tester
    for (const tester of arg.art === 'umsetzung' ? [] : TESTER) {
      if (!istText(arg[tester])) abbruch(`Schwerpunkt für --${tester} fehlt`);
      for (const id of arg[tester].split(/[,+]/).map((x) => x.trim())) {
        if (!kennungen.has(id)) abbruch(`Testgebiet „${id}“ gibt es nicht (siehe: gebiete)`);
      }
      schwerpunkte[tester] = arg[tester];
    }
    const nr = (t.iterationen.at(-1)?.nr ?? 0) + 1;
    const beginn = jetzt();
    t.iterationen.push({ nr, art: arg.art ?? 'test', beginn, ende: null, schwerpunkte, zahlen: null, notiz: '', stoerungen: [] });
    t.laufend = { nr, seit: beginn };
    schreiben('tagebuch.json', t);
    mkdirSync(join(arbeitsordner(nr), 'bilder'), { recursive: true });
    console.log(`Iteration ${nr} begonnen. Arbeitsordner: agenten/.arbeit/${dreistellig(nr)}/`);
  },

  'befunde-aufnehmen'(arg) {
    const nr = Number(arg._[0]);
    const ordner = arbeitsordner(nr);
    if (!existsSync(ordner)) abbruch(`Arbeitsordner der Iteration ${nr} fehlt`);
    const daten = ladeBefunde();
    const neu = [];
    for (const tester of QUELLEN) {
      const datei = join(ordner, `befunde-${tester}.json`);
      if (!existsSync(datei)) {
        if (tester === 'team') continue;
        console.warn(`Hinweis: ${relative(WURZEL, datei)} fehlt – Tester „${tester}“ hat nichts geliefert.`);
        continue;
      }
      if (daten.befunde.some((b) => b.iteration === nr && b.tester === tester)) {
        console.warn(`Hinweis: Befunde von „${tester}“ aus Iteration ${nr} sind schon aufgenommen – übersprungen.`);
        continue;
      }
      const inhalt = jsonDatei(datei);
      const liste = Array.isArray(inhalt) ? inhalt : inhalt.befunde;
      if (!Array.isArray(liste)) abbruch(`${relative(WURZEL, datei)}: erwartet { "befunde": [ … ] }`);
      liste.forEach((b, i) => pruefeBefund(b, `${relative(WURZEL, datei)}, Befund ${i + 1}`));
      for (const b of liste) {
        const id = `F-${String(daten.naechsteNummer++).padStart(4, '0')}`;
        const eintrag = {
          id,
          iteration: nr,
          tester,
          gemeldetAm: jetzt(),
          status: 'gemeldet',
          titel: b.titel.trim(),
          ansicht: b.ansicht.trim(),
          art: b.art,
          gewicht: b.gewicht,
          beschreibung: b.beschreibung.trim(),
          schritte: b.schritte,
          erwartet: b.erwartet ?? '',
          vorschlag: b.vorschlag.trim(),
          bild: istText(b.bild) ? b.bild : null,
        };
        daten.befunde.push(eintrag);
        neu.push(eintrag);
      }
      if (istText(inhalt.eindruck)) {
        const t = ladeTagebuch();
        const it = t.iterationen.find((x) => x.nr === nr);
        if (it) {
          it.eindruecke = { ...(it.eindruecke ?? {}), [tester]: inhalt.eindruck.trim() };
          schreiben('tagebuch.json', t);
        }
      }
    }
    schreiben('befunde.json', daten);
    writeFileSync(join(ordner, 'gemeldet.json'), `${JSON.stringify(neu, null, 2)}\n`);
    console.log(`${neu.length} Befunde aufgenommen → agenten/.arbeit/${dreistellig(nr)}/gemeldet.json (Vorlage für den Prüfer)`);
    for (const b of neu) console.log(zeile(b));
  },

  'pruefung-aufnehmen'(arg) {
    const nr = Number(arg._[0]);
    const ordner = arbeitsordner(nr);
    const dateien = existsSync(ordner) ? readdirSync(ordner).filter((d) => /^pruefung.*\.json$/.test(d)) : [];
    if (!dateien.length) abbruch(`Keine pruefung*.json in agenten/.arbeit/${dreistellig(nr)}/`);
    const daten = ladeBefunde();
    let n = 0;
    for (const name of dateien) {
      const inhalt = jsonDatei(join(ordner, name));
      const liste = Array.isArray(inhalt) ? inhalt : inhalt.pruefungen;
      if (!Array.isArray(liste)) abbruch(`${name}: erwartet { "pruefungen": [ … ] }`);
      liste.forEach((p, i) => pruefePruefung(p, `${name}, Prüfung ${i + 1}`));
      for (const p of liste) {
        const b = findeBefund(daten, p.id);
        if (b.status !== 'gemeldet' && b.status !== 'geprueft') {
          console.warn(`Hinweis: ${b.id} steht schon auf „${b.status}“ – Prüfung nicht überschrieben.`);
          continue;
        }
        b.pruefung = {
          bestaetigt: p.bestaetigt,
          doppeltVon: p.doppeltVon ?? null,
          schwierigkeit: p.schwierigkeit ?? null,
          nutzen: p.nutzen ?? null,
          risiko: p.risiko ?? null,
          empfehlung: p.empfehlung,
          begruendung: p.begruendung.trim(),
          umsetzungshinweis: p.umsetzungshinweis ?? '',
          betroffeneDateien: p.betroffeneDateien ?? [],
          brauchtEntscheidung: p.brauchtEntscheidung ?? '',
          am: jetzt(),
        };
        if (istText(p.bild)) b.bild = p.bild;
        b.status = 'geprueft';
        n += 1;
      }
    }
    schreiben('befunde.json', daten);
    console.log(`${n} Prüfungen aufgenommen.`);
    for (const b of daten.befunde.filter((x) => x.iteration === nr || x.status === 'geprueft')) {
      if (b.status !== 'geprueft') continue;
      const p = b.pruefung;
      console.log(`${zeile(b)}\n      → ${p.empfehlung}${p.bestaetigt ? '' : ' (nicht bestätigt)'}${p.doppeltVon ? ` (doppelt zu ${p.doppeltVon})` : ''}${p.brauchtEntscheidung ? ' (braucht Entscheidung des Auftraggebers)' : ''}: ${p.begruendung.length > 170 ? `${p.begruendung.slice(0, 170)} …` : p.begruendung}`);
    }
  },

  entscheiden(arg) {
    const [id, was, grund] = arg._;
    if (!einerVon(was, EMPFEHLUNGEN)) abbruch(`Entscheidung muss eine von ${EMPFEHLUNGEN.join('|')} sein`);
    if (!istText(grund)) abbruch('Grund fehlt');
    const daten = ladeBefunde();
    const b = findeBefund(daten, id);
    b.entscheidung = { was, grund: grund.trim(), am: jetzt() };
    if (was === 'verwerfen') {
      b.status = 'verworfen';
      b.verworfenVon = b.pruefung && b.pruefung.empfehlung === 'verwerfen' ? 'pruefer' : 'chef';
      b.abgeschlossenAm = jetzt();
    } else if (was === 'zurueckstellen') {
      b.status = 'zurueckgestellt';
    } else if (b.status === 'zurueckgestellt') {
      // Aus dem Rückstand wieder aufgenommen (Umsetzungsrunde): steht wieder als geprüft an.
      b.status = 'geprueft';
    }
    schreiben('befunde.json', daten);
    console.log(zeile(b));
  },

  'in-arbeit'(arg) {
    const [id, programmierer, zweig] = arg._;
    if (!einerVon(programmierer, ['standard', 'schwer'])) abbruch('Programmierer: standard|schwer');
    if (!istText(zweig)) abbruch('Zweig fehlt');
    const daten = ladeBefunde();
    const b = findeBefund(daten, id);
    b.status = 'in-arbeit';
    b.umsetzung = {
      programmierer,
      zweig,
      iteration: ladeTagebuch().laufend?.nr ?? b.iteration,
      begonnenAm: jetzt(),
      nachbesserungen: 0,
      // Mitlaufende: mit Komma oder mit Leerzeichen getrennt (weitere Angaben nach dem Zweig zählen dazu).
      zusammen: arg.zusammen
        ? [...String(arg.zusammen).split(','), ...arg._.slice(3)].map((x) => String(x).trim()).filter(Boolean)
        : [],
    };
    for (const m of mitlaufende(daten, b)) {
      m.status = 'in-arbeit';
      m.mitPaket = id;
    }
    schreiben('befunde.json', daten);
    console.log(zeile(b));
    for (const m of mitlaufende(daten, b)) console.log(zeile(m));
  },

  'umsetzung-aufnehmen'(arg) {
    const nr = Number(arg._[0]);
    const id = arg._[1];
    const u = jsonDatei(join(arbeitsordner(nr), `umsetzung-${id}.json`));
    if (!istText(u.zusammenfassung)) abbruch('umsetzung: zusammenfassung fehlt');
    const daten = ladeBefunde();
    const b = findeBefund(daten, id);
    b.umsetzung = {
      ...(b.umsetzung ?? {}),
      zusammenfassung: u.zusammenfassung.trim(),
      commits: u.commits ?? [],
      dateien: u.dateien ?? [],
      doku: u.doku ?? [],
      offen: u.offen ?? '',
      geliefertAm: jetzt(),
    };
    schreiben('befunde.json', daten);
    console.log(`${id}: Umsetzung vermerkt (${(u.commits ?? []).length} Commits, ${(u.dateien ?? []).length} Dateien).`);
  },

  async 'gutachten-aufnehmen'(arg) {
    const nr = Number(arg._[0]);
    const id = arg._[1];
    const datei = join(arbeitsordner(nr), `gutachten-${id}.json`);
    const g = jsonDatei(datei);
    pruefeGutachten(g, relative(WURZEL, datei));
    if (g.id !== id) abbruch(`Gutachten nennt ${g.id}, erwartet ${id}`);
    const daten = ladeBefunde();
    const b = findeBefund(daten, id);
    const frueher = b.gutachten ? [...(b.gutachtenVerlauf ?? []), b.gutachten] : (b.gutachtenVerlauf ?? []);
    b.gutachtenVerlauf = frueher;
    b.gutachten = {
      note: g.note,
      urteil: g.urteil,
      begruendung: g.begruendung.trim(),
      kriterien: g.kriterien,
      pruefungen: g.pruefungen,
      nachbesserung: g.nachbesserung ?? '',
      am: jetzt(),
    };
    if (g.urteil === 'nachbessern') {
      b.umsetzung = { ...(b.umsetzung ?? {}), nachbesserungen: (b.umsetzung?.nachbesserungen ?? 0) + 1 };
    } else {
      const vorher = await bildUebernehmen(g.bildVorher ?? b.bild, `${id}-vorher.jpg`);
      const nachher = g.urteil === 'uebernehmen' ? await bildUebernehmen(g.bildNachher, `${id}-nachher.jpg`) : null;
      b.bilder = { vorher, nachher };
      if (g.urteil === 'verwerfen') {
        b.status = 'verworfen';
        b.verworfenVon = 'gutachter';
        b.abgeschlossenAm = jetzt();
        for (const m of mitlaufende(daten, b)) {
          m.status = 'verworfen';
          m.verworfenVon = 'gutachter';
          m.mitPaket = id;
          m.abgeschlossenAm = b.abgeschlossenAm;
        }
      }
    }
    schreiben('befunde.json', daten);
    console.log(`${id}: Note ${g.note}, Urteil ${g.urteil}.${g.urteil === 'uebernehmen' ? ' Jetzt zusammenführen und mit „uebernommen“ abschließen.' : ''}`);
  },

  uebernommen(arg) {
    const [id, commit] = arg._;
    const daten = ladeBefunde();
    const b = findeBefund(daten, id);
    if (b.gutachten?.urteil !== 'uebernehmen') abbruch(`${id} hat kein Gutachten mit Urteil „uebernehmen“ – nicht übernommen`);
    if (!istText(commit)) abbruch('Commit fehlt');
    b.status = 'uebernommen';
    b.umsetzung = { ...(b.umsetzung ?? {}), zusammengefuehrt: commit };
    // Vorschlag des Programmierers zu CLAUDE.md sammeln – eingearbeitet wird er erst nach Freigabe
    const vorschlag = join(arbeitsordner(b.umsetzung.iteration ?? b.iteration), `claude-md-${id}.diff`);
    if (existsSync(vorschlag)) {
      mkdirSync(join(STAND, 'claude-md'), { recursive: true });
      copyFileSync(vorschlag, join(STAND, 'claude-md', `${id}.diff`));
      b.umsetzung.claudeMd = `agenten/stand/claude-md/${id}.diff`;
      const reihe = join(STAND, 'claude-md', 'REIHENFOLGE.txt');
      const schon = existsSync(reihe) ? readFileSync(reihe, 'utf8') : '';
      if (!schon.split('\n').includes(id)) writeFileSync(reihe, `${schon.replace(/\n*$/, '\n')}${id}\n`);
      console.log(`Vorschlag zu CLAUDE.md abgelegt: ${b.umsetzung.claudeMd}`);
    }
    b.abgeschlossenAm = jetzt();
    for (const m of mitlaufende(daten, b)) {
      m.status = 'uebernommen';
      m.mitPaket = id;
      m.abgeschlossenAm = b.abgeschlossenAm;
    }
    schreiben('befunde.json', daten);
    console.log(zeile(b));
    for (const m of mitlaufende(daten, b)) console.log(zeile(m));
  },

  setzen(arg) {
    const [id, text] = arg._;
    const daten = ladeBefunde();
    const b = findeBefund(daten, id);
    let felder;
    try {
      felder = JSON.parse(text);
    } catch (e) {
      abbruch(`Kein gültiges JSON: ${e.message}`);
    }
    if (felder.status && !einerVon(felder.status, STATUS)) abbruch(`status muss einer von ${STATUS.join('|')} sein`);
    Object.assign(b, felder);
    schreiben('befunde.json', daten);
    console.log(zeile(b));
  },

  'iteration-beenden'(arg) {
    const nr = Number(arg._[0]);
    const t = ladeTagebuch();
    const it = t.iterationen.find((x) => x.nr === nr);
    if (!it) abbruch(`Iteration ${nr} gibt es nicht`);
    const { befunde } = ladeBefunde();
    const eigene = befunde.filter((b) => b.iteration === nr);
    const seit = it.beginn;
    it.ende = jetzt();
    it.notiz = arg._[1] ?? it.notiz;
    if (arg.stoerung) it.stoerungen.push(String(arg.stoerung));
    it.zahlen = {
      gemeldet: eigene.length,
      bestaetigt: eigene.filter((b) => b.pruefung?.bestaetigt).length,
      // Abgeschlossen in dieser Iteration – auch Befunde aus früheren (Rückstand)
      uebernommen: befunde.filter((b) => b.status === 'uebernommen' && b.abgeschlossenAm >= seit).length,
      verworfen: befunde.filter((b) => b.status === 'verworfen' && b.abgeschlossenAm >= seit).length,
      zurueckgestellt: eigene.filter((b) => b.status === 'zurueckgestellt').length,
    };
    if (t.laufend?.nr === nr) t.laufend = null;
    schreiben('tagebuch.json', t);
    console.log(`Iteration ${nr} beendet: ${JSON.stringify(it.zahlen)}`);
  },

  merke(arg) {
    const [schluessel, wert] = arg._;
    if (!einerVon(schluessel, ['waechter', 'berichtsruf'])) abbruch('merke waechter|berichtsruf <Kennung>');
    const t = ladeTagebuch();
    t[schluessel] = wert ?? null;
    schreiben('tagebuch.json', t);
    console.log(`${schluessel}: ${t[schluessel]}`);
  },

  zustand(arg) {
    if (!einerVon(arg._[0], ['aktiv', 'pausiert', 'beendet'])) abbruch('zustand: aktiv|pausiert|beendet');
    const t = ladeTagebuch();
    t.status = arg._[0];
    schreiben('tagebuch.json', t);
    console.log(`Betrieb: ${t.status}`);
  },

  frage(arg) {
    const [titel, text] = arg._;
    if (!istText(titel) || !istText(text)) abbruch('frage "<Titel>" "<Text>"');
    const daten = ladeFragen();
    const id = `E-${String(daten.naechsteNummer++).padStart(3, '0')}`;
    daten.fragen.push({ id, titel: titel.trim(), text: text.trim(), befund: arg.befund ?? null, gestelltAm: jetzt(), antwort: null });
    schreiben('fragen.json', daten);
    console.log(`${id} vorgemerkt: ${titel}`);
  },

  antwort(arg) {
    const [id, text] = arg._;
    const daten = ladeFragen();
    const f = daten.fragen.find((x) => x.id === id);
    if (!f) abbruch(`Frage ${id} gibt es nicht`);
    f.antwort = { text: String(text ?? '').trim(), am: jetzt() };
    schreiben('fragen.json', daten);
    console.log(`${id} beantwortet.`);
  },

  liste(arg) {
    const { befunde } = ladeBefunde();
    let liste = befunde;
    if (arg.status) liste = liste.filter((b) => b.status === arg.status);
    if (arg.iteration) liste = liste.filter((b) => b.iteration === Number(arg.iteration));
    for (const b of liste) console.log(arg.kurz ? `${b.id} ${b.status} · ${b.ansicht}: ${b.titel}` : zeile(b));
    console.log(`(${liste.length} von ${befunde.length})`);
  },

  zeige(arg) {
    const b = findeBefund(ladeBefunde(), arg._[0]);
    console.log(JSON.stringify(b, null, 2));
  },
};

// ---------------------------------------------------------------- Aufruf

function argumente(roh) {
  const arg = { _: [] };
  for (let i = 0; i < roh.length; i++) {
    if (roh[i].startsWith('--')) {
      const name = roh[i].slice(2);
      const wert = roh[i + 1] !== undefined && !roh[i + 1].startsWith('--') ? roh[++i] : true;
      arg[name] = wert;
    } else arg._.push(roh[i]);
  }
  return arg;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [befehl = 'hilfe', ...rest] = process.argv.slice(2);
  if (!befehle[befehl]) abbruch(`Unbekannter Befehl „${befehl}“ – siehe: hilfe`);
  await befehle[befehl](argumente(rest));
}
