#!/usr/bin/env node
/**
 * Tagesbericht der Agenten als eine einzige HTML-Datei (Bilder eingebettet).
 *
 *   node agenten/werkzeug/bericht.mjs                    Bericht für heute (Zeit in Berlin)
 *   node agenten/werkzeug/bericht.mjs --datum 2026-12-30
 *   node agenten/werkzeug/bericht.mjs --abschluss        Abschlussbericht über den ganzen Zeitraum
 *
 * Der Bericht entsteht allein aus dem Stand (agenten/stand/) und aus Git – der
 * Chef-Agent schreibt dazu nur seine Einschätzung in
 * agenten/stand/notizen/<Datum>.json:
 *
 *   { "kurzfassung": "…", "ausblick": "…", "stoerungen": ["…"],
 *     "bilder": [{ "datei": "agenten/berichte/bilder/…jpg", "text": "…" }] }
 *
 * Er umfasst die Zeit seit dem vorigen Bericht. Der Bericht ist ein Dokument
 * mit eigener Gestaltung – er gehört nicht zur Oberfläche von KaPlan.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NOTE_GUT, TESTER, ladeBefunde, ladeFragen, ladeGebiete, ladeTagebuch, schreiben } from './stand.mjs';
import { alsDatenUrl } from './bild.mjs';

const WURZEL = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const BERICHTE = join(WURZEL, 'agenten', 'berichte');
const ZONE = 'Europe/Berlin';
/** Eingebettete Bilder insgesamt – darüber nennt der Bericht nur noch den Pfad. */
const BILDER_GRENZE = 3_500_000;

// ---------------------------------------------------------------- Helfer

const esc = (w) =>
  String(w ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');

/** Jede Zeile ein Absatz; „**…**“ am Anfang steht fett (Stichwort des Absatzes). */
const absaetze = (text) =>
  String(text)
    .split('\n')
    .filter((z) => z.trim())
    .map((z) => `<p style="margin:0 0 12px">${esc(z).replace(/^\*\*(.+?)\*\*/, '<strong>$1</strong>')}</p>`)
    .join('');

const teile = (d, optionen) =>
  Object.fromEntries(new Intl.DateTimeFormat('de-DE', { timeZone: ZONE, ...optionen }).formatToParts(d).map((p) => [p.type, p.value]));

function tagVon(d) {
  const t = teile(d, { year: 'numeric', month: '2-digit', day: '2-digit' });
  return `${t.year}-${t.month}-${t.day}`;
}
function datum(iso) {
  if (!iso) return '–';
  const t = teile(new Date(iso), { year: 'numeric', month: '2-digit', day: '2-digit' });
  return `${t.day}.${t.month}.${t.year}`;
}
function zeit(iso) {
  if (!iso) return '–';
  const t = teile(new Date(iso), { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });
  return `${t.day}.${t.month}.${t.year}, ${t.hour}:${t.minute} Uhr`;
}
function uhr(iso) {
  if (!iso) return '–';
  const t = teile(new Date(iso), { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });
  return `${t.day}.${t.month}. ${t.hour}:${t.minute}`;
}
const tageZwischen = (a, b) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000);
const komma = (n, stellen = 1) => n.toFixed(stellen).replace('.', ',');

function noteWort(n) {
  if (n <= 1.5) return 'sehr gut';
  if (n <= 2.5) return 'gut';
  if (n <= 3.5) return 'befriedigend';
  if (n <= 4.5) return 'ausreichend';
  if (n <= 5.5) return 'mangelhaft';
  return 'ungenügend';
}

function git(...argumente) {
  try {
    return execFileSync('git', argumente, { cwd: WURZEL, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return '';
  }
}

const TESTER_NAME = { fach: 'Fachanwender', einstieg: 'Einsteiger', qualitaet: 'Qualität und Bedienbarkeit', team: 'Programmierer und Gutachter (nebenbei gesehen)' };
const ART_NAME = {
  fehler: 'Fehler',
  bedienung: 'Bedienung',
  verstaendlichkeit: 'Verständlichkeit',
  gestaltung: 'Gestaltung',
  funktion: 'Funktion',
  rueckschritt: 'Rückschritt',
};
const VERWORFEN_VON = { pruefer: 'nach der Prüfung', chef: 'vom Chef-Agenten', gutachter: 'nach der Begutachtung' };

const SYMBOL = {
  haken: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5l3.2 3.2L13 4.8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  kreuz: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  pause: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5.5 3.5v9M10.5 3.5v9" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  frage: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5.6 6a2.4 2.4 0 1 1 3.6 2.1c-.8.5-1.2 1-1.2 1.9" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="8" cy="12.6" r="1.1" fill="currentColor"/></svg>',
  warnung: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2.5l6 10.5H2z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M8 6.5v3" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle cx="8" cy="11.3" r=".9" fill="currentColor"/></svg>',
};
const abzeichen = (ton, symbol, text) => `<span class="abz ${ton}">${SYMBOL[symbol]}${esc(text)}</span>`;

// ---------------------------------------------------------------- Bilder

let eingebettet = 0;
function bild(pfad, unterschrift) {
  if (!pfad) return '';
  const datei = resolve(WURZEL, pfad);
  if (!existsSync(datei)) return '';
  const groesse = statSync(datei).size;
  if (eingebettet + groesse > BILDER_GRENZE) {
    return `<figure class="ohne"><figcaption>${esc(unterschrift)}: Bild im Zweig unter <code>${esc(pfad)}</code></figcaption></figure>`;
  }
  eingebettet += groesse;
  return `<figure><img src="${alsDatenUrl(datei)}" alt="${esc(unterschrift)}" loading="lazy"><figcaption>${esc(unterschrift)}</figcaption></figure>`;
}

// ---------------------------------------------------------------- Bausteine

function kachel(beschriftung, wert, zusatz = '') {
  return `<div class="kachel"><div class="kachel-b">${esc(beschriftung)}</div><div class="kachel-w">${esc(wert)}</div>${zusatz ? `<div class="kachel-z">${esc(zusatz)}</div>` : ''}</div>`;
}

function kriterien(k) {
  if (!k) return '';
  const namen = { nutzen: 'Nutzen', umsetzung: 'Umsetzung', bedienung: 'Bedienung', regeltreue: 'Regeltreue' };
  return `<dl class="kriterien">${Object.entries(namen)
    .map(([id, name]) => `<div><dt>${name}</dt><dd>${komma(k[id])}</dd></div>`)
    .join('')}</dl>`;
}

function kopfzeile(b) {
  const p = b.pruefung ?? {};
  const angaben = [
    b.ansicht,
    ART_NAME[b.art] ?? b.art,
    `gemeldet von: ${TESTER_NAME[b.tester] ?? b.tester} (Iteration ${b.iteration})`,
    p.schwierigkeit ? `Schwierigkeit: ${p.schwierigkeit}` : '',
    p.nutzen ? `Nutzen: ${p.nutzen} von 5` : '',
  ].filter(Boolean);
  return `<div class="angaben">${angaben.map(esc).join(' · ')}</div>`;
}

/** Befunde, die im selben Paket erledigt wurden – sie stehen in der Karte des Pakets, nicht als eigene. */
function mitErledigt(b, alle, wort) {
  const mit = alle.filter((x) => x.mitPaket === b.id);
  if (!mit.length) return '';
  return `<div class="mit"><h4>${esc(wort)}</h4><ul>${mit.map((x) => `<li><span class="nr">${esc(x.id)}</span> ${esc(x.titel)}</li>`).join('')}</ul></div>`;
}

function karteUebernommen(b, mitBild, alle) {
  const g = b.gutachten ?? {};
  const u = b.umsetzung ?? {};
  const commits = (u.commits ?? []).map((c) => `<code>${esc(String(c).slice(0, 9))}</code>`).join(' ');
  const bilder = mitBild ? `${bild(b.bilder?.vorher, 'Vorher')}${bild(b.bilder?.nachher, 'Nachher')}` : '';
  return `<article class="karte aenderung">
  <header>
    <div><span class="nr">${esc(b.id)}</span><h3>${esc(b.titel)}</h3></div>
    <div class="note" title="Schulnote des Gutachters">${abzeichen('gut', 'haken', `Übernommen · Note ${komma(g.note ?? 0)} (${noteWort(g.note ?? 6)})`)}</div>
  </header>
  ${kopfzeile(b)}
  <div class="spalten">
    <div><h4>Befund</h4><p>${esc(b.beschreibung)}</p></div>
    <div><h4>Was geändert wurde</h4><p>${esc(u.zusammenfassung ?? '–')}</p></div>
  </div>
  ${mitErledigt(b, alle, 'Im selben Paket erledigt')}
  <div class="gutachten"><h4>Bewertung des Gutachters</h4><p>${esc(g.begruendung)}</p>${kriterien(g.kriterien)}</div>
  ${bilder ? `<div class="bilder">${bilder}</div>` : ''}
  <footer>Umgesetzt vom Programmierer${u.programmierer === 'schwer' ? ' für schwierige Arbeiten' : ''}${u.nachbesserungen ? ` · ${u.nachbesserungen} Nachbesserung${u.nachbesserungen > 1 ? 'en' : ''}` : ''}${commits ? ` · Commits ${commits}` : ''}${(u.dateien ?? []).length ? ` · ${(u.dateien ?? []).length} Dateien` : ''}</footer>
</article>`;
}

function karteVerworfenNachGutachten(b, alle) {
  const g = b.gutachten ?? {};
  return `<article class="karte aenderung">
  <header>
    <div><span class="nr">${esc(b.id)}</span><h3>${esc(b.titel)}</h3></div>
    <div class="note">${abzeichen('schlecht', 'kreuz', `Verworfen · Note ${komma(g.note ?? 6)} (${noteWort(g.note ?? 6)})`)}</div>
  </header>
  ${kopfzeile(b)}
  <div class="spalten">
    <div><h4>Befund</h4><p>${esc(b.beschreibung)}</p></div>
    <div><h4>Was versucht wurde</h4><p>${esc(b.umsetzung?.zusammenfassung ?? '–')}</p></div>
  </div>
  ${mitErledigt(b, alle, 'Im selben Paket')}
  <div class="gutachten"><h4>Warum verworfen</h4><p>${esc(g.begruendung)}</p>${kriterien(g.kriterien)}</div>
  <footer>Die Änderung wurde nicht in den Arbeitszweig übernommen.</footer>
</article>`;
}

function tabelle(kopf, zeilen, leer) {
  if (!zeilen.length) return `<p class="leer">${esc(leer)}</p>`;
  return `<div class="tabelle"><table><thead><tr>${kopf.map((k) => `<th>${esc(k)}</th>`).join('')}</tr></thead><tbody>${zeilen
    .map((z) => `<tr>${z.map((zelle) => `<td>${zelle}</td>`).join('')}</tr>`)
    .join('')}</tbody></table></div>`;
}

// ---------------------------------------------------------------- Bericht

function bauen({ tag, von, bis, abschluss }) {
  const t = ladeTagebuch();
  const { befunde } = ladeBefunde();
  const { fragen } = ladeFragen();
  const { gebiete } = ladeGebiete();
  const notizDatei = join(WURZEL, 'agenten', 'stand', 'notizen', `${abschluss ? 'abschluss' : tag}.json`);
  const notiz = existsSync(notizDatei) ? JSON.parse(readFileSync(notizDatei, 'utf8')) : {};

  const imZeitraum = (iso) => Boolean(iso) && iso >= von && iso <= bis;
  const iterationen = t.iterationen.filter((it) => imZeitraum(it.ende ?? it.beginn));
  const gemeldet = befunde.filter((b) => imZeitraum(b.gemeldetAm));
  const abgeschlossen = befunde.filter((b) => imZeitraum(b.abgeschlossenAm));
  // Ein Paket ist eine Änderung; Befunde, die darin mitliefen (mitPaket), stehen in seiner Karte
  const erledigteBefunde = abgeschlossen.filter((b) => b.status === 'uebernommen').length;
  const uebernommen = abgeschlossen.filter((b) => b.status === 'uebernommen' && !b.mitPaket).sort((a, b) => (a.gutachten?.note ?? 6) - (b.gutachten?.note ?? 6));
  const verworfen = abgeschlossen.filter((b) => b.status === 'verworfen' && !b.mitPaket);
  const verworfenNachGutachten = verworfen.filter((b) => b.verworfenVon === 'gutachter');
  const verworfenVorher = verworfen.filter((b) => b.verworfenVon !== 'gutachter');
  const zurueck = befunde.filter((b) => b.status === 'zurueckgestellt' && imZeitraum(b.entscheidung?.am));
  const offeneFragen = fragen.filter((f) => !f.antwort);
  const noten = uebernommen.map((b) => b.gutachten?.note).filter((n) => typeof n === 'number');
  const schnitt = noten.length ? noten.reduce((a, b) => a + b, 0) / noten.length : null;

  const zweig = git('rev-parse', '--abbrev-ref', 'HEAD') || '–';
  const herkunft = git('remote', 'get-url', 'origin');
  const repo = /github\.com[:/]+([^/]+\/[^/.]+)/.exec(herkunft)?.[1] ?? '';
  const commits = git('log', `--since=${von}`, `--until=${bis}`, '--no-merges', '--pretty=%h\t%s', '--', '.', ':(exclude)agenten', ':(exclude).claude')
    .split('\n')
    .filter(Boolean)
    .map((z) => z.split('\t'));

  const beginnTag = t.beginn ? tagVon(new Date(t.beginn)) : tag;
  const endeTag = t.ende ? tagVon(new Date(t.ende)) : tag;
  const tagNr = tageZwischen(beginnTag, tag) + 1;
  const tageGesamt = tageZwischen(beginnTag, endeTag) + 1;

  // Gesamtstand
  const alle = (status) => befunde.filter((b) => b.status === status).length;
  const alleNoten = befunde.filter((b) => b.status === 'uebernommen' && typeof b.gutachten?.note === 'number').map((b) => b.gutachten.note);
  const gesamtSchnitt = alleNoten.length ? alleNoten.reduce((a, b) => a + b, 0) / alleNoten.length : null;
  const durchgaenge = Object.fromEntries(gebiete.map((g) => [g.id, 0]));
  for (const it of t.iterationen) {
    for (const wert of Object.values(it.schwerpunkte ?? {})) {
      for (const id of String(wert).split(/[,+]/).map((x) => x.trim())) if (id in durchgaenge) durchgaenge[id] += 1;
    }
  }
  const gebietName = (wert) =>
    String(wert)
      .split(/[,+]/)
      .map((id) => gebiete.find((g) => g.id === id.trim())?.name ?? id.trim())
      .join(' + ');

  const stoerungen = [...(notiz.stoerungen ?? []), ...iterationen.flatMap((it) => (it.stoerungen ?? []).map((s) => `Iteration ${it.nr}: ${s}`))];
  const titel = abschluss ? 'Abschlussbericht der Agenten' : 'Tagesbericht der Agenten';

  const abschnitte = [];

  abschnitte.push(`<header class="kopf">
  <div class="kopf-o">KaPlan · Planlaufmanagement</div>
  <h1>${titel}</h1>
  <div class="kopf-u">${abschluss ? `Zeitraum ${datum(von)} bis ${datum(bis)}` : `${datum(`${tag}T12:00:00Z`)} · Tag ${tagNr} von ${tageGesamt}`} · berichtet wird über ${zeit(von)} bis ${zeit(bis)}</div>
</header>`);

  if (notiz.kurzfassung || notiz.ausblick) {
    abschnitte.push(`<section class="karte">
  <h2>Einschätzung des Chef-Agenten</h2>
  ${notiz.kurzfassung ? absaetze(notiz.kurzfassung) : ''}
  ${notiz.ausblick ? `<h4>Als Nächstes</h4>${absaetze(notiz.ausblick)}` : ''}
</section>`);
  }

  abschnitte.push(`<section>
  <h2 class="frei">${abschluss ? 'Ergebnis' : 'Dieser Zeitraum'} in Zahlen</h2>
  <div class="kacheln">
    ${kachel('Iterationen', String(iterationen.length))}
    ${kachel('Befunde gemeldet', String(gemeldet.length))}
    ${kachel('Änderungen übernommen', String(uebernommen.length), erledigteBefunde > uebernommen.length ? `damit ${erledigteBefunde} Befunde erledigt` : '')}
    ${kachel('Verworfen', String(verworfen.length), verworfenNachGutachten.length ? `davon ${verworfenNachGutachten.length} nach der Begutachtung` : '')}
    ${kachel('Zurückgestellt', String(zurueck.length))}
    ${kachel('Durchschnittsnote', schnitt === null ? '–' : komma(schnitt), schnitt === null ? 'noch keine Bewertung' : `${noteWort(schnitt)} · übernommen wird bis ${komma(NOTE_GUT)}`)}
  </div>
</section>`);

  if (offeneFragen.length) {
    abschnitte.push(`<section class="karte frage">
  <h2>${abzeichen('frage', 'frage', 'Entscheidungen für Sie')}</h2>
  <p class="hinweis">Diese Punkte entscheiden die Agenten nicht selbst. Antworten Sie dem Chef-Agenten in der Sitzung – er trägt die Antwort ein und setzt sie um.</p>
  ${offeneFragen
    .map((f) => `<div class="eintrag"><h3><span class="nr">${esc(f.id)}</span> ${esc(f.titel)}</h3><p>${esc(f.text).replaceAll('\n', '<br>')}</p>${f.befund ? `<div class="angaben">zu Befund ${esc(f.befund)} · gestellt am ${datum(f.gestelltAm)}</div>` : ''}</div>`)
    .join('')}
</section>`);
  }

  if (stoerungen.length) {
    abschnitte.push(`<section class="karte">
  <h2>${abzeichen('warn', 'warnung', 'Störungen')}</h2>
  <ul>${stoerungen.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>
</section>`);
  }

  if ((notiz.bilder ?? []).length) {
    abschnitte.push(`<section class="karte"><h2>Bilder</h2><div class="bilder">${notiz.bilder.map((b) => bild(b.datei, b.text ?? '')).join('')}</div></section>`);
  }

  const mitBildern = abschluss ? 20 : Infinity;
  abschnitte.push(`<section>
  <h2 class="frei">Übernommene Änderungen (${uebernommen.length})</h2>
  ${uebernommen.length ? uebernommen.map((b, i) => karteUebernommen(b, i < mitBildern, befunde)).join('\n') : '<p class="leer">In diesem Zeitraum wurde keine Änderung übernommen.</p>'}
</section>`);

  abschnitte.push(`<section>
  <h2 class="frei">Verworfen nach der Begutachtung (${verworfenNachGutachten.length})</h2>
  <p class="hinweis frei">Umgesetzt, aber vom Gutachter nicht als gut bewertet – diese Änderungen sind nicht im Arbeitszweig.</p>
  ${verworfenNachGutachten.length ? verworfenNachGutachten.map((b) => karteVerworfenNachGutachten(b, befunde)).join('\n') : '<p class="leer">Keine.</p>'}
</section>`);

  abschnitte.push(`<section class="karte">
  <h2>Verworfen vor der Umsetzung (${verworfenVorher.length})</h2>
  ${tabelle(
    ['Nr.', 'Befund', 'Verworfen', 'Grund'],
    verworfenVorher.map((b) => [
      `<span class="nr">${esc(b.id)}</span>`,
      `<strong>${esc(b.titel)}</strong><div class="angaben">${esc(b.ansicht)} · ${esc(TESTER_NAME[b.tester] ?? b.tester)}</div>`,
      esc(VERWORFEN_VON[b.verworfenVon] ?? '–'),
      esc(b.entscheidung?.grund ?? b.pruefung?.begruendung ?? '–'),
    ]),
    'Kein Befund wurde verworfen.',
  )}
</section>`);

  abschnitte.push(`<section class="karte">
  <h2>Zurückgestellt (${zurueck.length})</h2>
  ${tabelle(
    ['Nr.', 'Befund', 'Einstufung', 'Grund'],
    zurueck.map((b) => [
      `<span class="nr">${esc(b.id)}</span>`,
      `<strong>${esc(b.titel)}</strong><div class="angaben">${esc(b.ansicht)} · ${esc(TESTER_NAME[b.tester] ?? b.tester)}</div>`,
      esc(b.pruefung?.schwierigkeit ? `${b.pruefung.schwierigkeit} · Nutzen ${b.pruefung.nutzen} von 5` : '–'),
      esc(b.entscheidung?.grund ?? '–'),
    ]),
    'Kein Befund wurde zurückgestellt.',
  )}
</section>`);

  abschnitte.push(`<section class="karte">
  <h2>Iterationen (${iterationen.length})</h2>
  ${tabelle(
    ['Nr.', 'Zeit', 'Schwerpunkte der Tester', 'Ergebnis', 'Notiz des Chef-Agenten'],
    iterationen.map((it) => [
      `<span class="nr">${it.nr}</span>`,
      `${esc(uhr(it.beginn))}<br>bis ${esc(it.ende ? uhr(it.ende) : 'läuft')}`,
      TESTER.map((x) => `<div><span class="gedaempft">${esc(TESTER_NAME[x])}:</span> ${esc(gebietName(it.schwerpunkte?.[x] ?? '–'))}</div>`).join(''),
      it.zahlen
        ? esc(`${it.zahlen.gemeldet} gemeldet · ${it.zahlen.bestaetigt} bestätigt · ${it.zahlen.uebernommen} übernommen · ${it.zahlen.verworfen} verworfen · ${it.zahlen.zurueckgestellt} zurückgestellt`)
        : '–',
      esc(it.notiz || '–'),
    ]),
    'In diesem Zeitraum lief keine Iteration.',
  )}
</section>`);

  abschnitte.push(`<section class="karte">
  <h2>Gesamtstand seit Beginn</h2>
  <div class="kacheln klein">
    ${kachel('Iterationen', String(t.iterationen.length))}
    ${kachel('Befunde', String(befunde.length))}
    ${kachel('Übernommen', String(alle('uebernommen')))}
    ${kachel('Verworfen', String(alle('verworfen')))}
    ${kachel('Zurückgestellt', String(alle('zurueckgestellt')))}
    ${kachel('In Prüfung oder Arbeit', String(alle('gemeldet') + alle('geprueft') + alle('in-arbeit')))}
    ${kachel('Durchschnittsnote', gesamtSchnitt === null ? '–' : komma(gesamtSchnitt), gesamtSchnitt === null ? '' : noteWort(gesamtSchnitt))}
  </div>
  <h4>Getestete Gebiete – Zahl der Durchgänge</h4>
  <ul class="gebiete">${[...gebiete]
    .sort((a, b) => durchgaenge[b.id] - durchgaenge[a.id])
    .map((g) => `<li${durchgaenge[g.id] ? '' : ' class="offen"'}><span class="zahl">${durchgaenge[g.id]}×</span> ${esc(g.name)}</li>`)
    .join('')}</ul>
</section>`);

  abschnitte.push(`<section class="karte">
  <h2>Commits am Programm (${commits.length})</h2>
  ${tabelle(
    ['Commit', 'Beschreibung'],
    commits.map(([hash, text]) => [`<code>${esc(hash)}</code>`, esc(text)]),
    'In diesem Zeitraum gab es keinen Commit am Programm.',
  )}
  <p class="hinweis">Zweig <code>${esc(zweig)}</code>${repo ? ` · <a href="https://github.com/${esc(repo)}/compare/main...${esc(zweig)}">Vergleich mit main auf GitHub</a>` : ''} · auf main wird nichts geschrieben.</p>
</section>`);

  abschnitte.push(`<footer class="fuss">Erstellt am ${zeit(bis)} aus dem Stand der Agenten (<code>agenten/stand/</code>). Noten sind Schulnoten von 1 bis 6; übernommen wird eine Änderung nur mit einer Note bis ${komma(NOTE_GUT)} und bestandenen Pflichtprüfungen (Typprüfung, Build, vier Darstellungen, Dokumentation).</footer>`);

  return `<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>KaPlan – ${titel}${abschluss ? '' : ` ${datum(`${tag}T12:00:00Z`)}`}</title>
<style>${STIL}</style>
</head>
<body>
<main>
${abschnitte.join('\n')}
</main>
</body>
</html>
`;
}

const STIL = `
:root{--grund:#f2f2f4;--karte:#fff;--flaeche:#f7f7f8;--tinte:#1b1c20;--zweit:#62646d;--gedaempft:#74767e;--linie:#e6e6ea;--marke:#24456e;--marke-zart:#e8eef6;
--gut:#136c45;--gut-zart:#e3f6ec;--schlecht:#b4292e;--schlecht-zart:#fdecec;--warn:#8f4f0c;--warn-zart:#fdf0e2;--frage:#24456e;--frage-zart:#e8eef6;--schatten:0 1px 2px rgba(20,22,30,.04),0 8px 24px rgba(20,22,30,.06)}
@media (prefers-color-scheme:dark){:root{--grund:#121316;--karte:#1b1c20;--flaeche:#232429;--tinte:#f2f2f4;--zweit:#b1b3bb;--gedaempft:#9a9ca4;--linie:#2c2d33;--marke:#93bbee;--marke-zart:#22304a;
--gut:#6fd6a3;--gut-zart:#173326;--schlecht:#ff9a9d;--schlecht-zart:#3a1c1e;--warn:#f5b477;--warn-zart:#3a2a17;--frage:#93bbee;--frage-zart:#22304a;--schatten:none}}
*{box-sizing:border-box}
html{background:var(--grund);color:var(--tinte);font-family:Outfit,system-ui,-apple-system,"Segoe UI",sans-serif;font-size:15px;line-height:1.5;-webkit-text-size-adjust:100%}
body{margin:0}
main{max-width:1080px;margin:0 auto;padding:32px 20px 64px;display:grid;gap:16px}
h1{font-size:30px;font-weight:500;letter-spacing:-.02em;margin:2px 0 4px;line-height:1.15}
h2{font-size:19px;font-weight:500;letter-spacing:-.02em;margin:0 0 12px}
h2.frei{margin:16px 4px 12px}
h3{font-size:16px;font-weight:600;margin:0;display:inline}
h4{font-size:12.5px;font-weight:500;color:var(--gedaempft);margin:14px 0 4px}
p{margin:0 0 8px}
a{color:var(--marke)}
code{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12.5px;background:var(--flaeche);padding:1px 6px;border-radius:6px}
.kopf{padding:8px 4px 4px}
.kopf-o,.kopf-u{color:var(--gedaempft);font-size:13px}
.karte{background:var(--karte);border-radius:24px;padding:24px;box-shadow:var(--schatten);min-width:0}
.aenderung{margin-bottom:16px}
.aenderung header{display:flex;gap:12px;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;margin-bottom:6px}
.aenderung footer{color:var(--gedaempft);font-size:12.5px;margin-top:14px;padding-top:12px;border-top:1px solid var(--linie)}
.nr{color:var(--gedaempft);font-size:12.5px;font-variant-numeric:tabular-nums;margin-right:8px;white-space:nowrap}
.angaben{color:var(--gedaempft);font-size:12.5px}
.gedaempft{color:var(--gedaempft)}
.spalten{display:grid;grid-template-columns:1fr 1fr;gap:8px 24px;margin-top:4px}
.gutachten{background:var(--flaeche);border-radius:16px;padding:4px 16px 12px;margin-top:14px}
.kriterien{display:flex;flex-wrap:wrap;gap:6px 24px;margin:8px 0 0}
.kriterien div{display:flex;gap:6px;align-items:baseline}
.kriterien dt{color:var(--gedaempft);font-size:12.5px}
.kriterien dd{margin:0;font-weight:600;font-variant-numeric:tabular-nums}
.mit{margin-top:12px}.mit ul{margin:4px 0 0;padding:0;list-style:none}.mit li{margin:2px 0}
.bilder{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:12px;margin-top:14px}
figure{margin:0;min-width:0}
figure img{display:block;width:100%;height:auto;border-radius:12px;border:1px solid var(--linie);background:#fff}
figcaption{color:var(--gedaempft);font-size:12.5px;margin-top:4px}
.kacheln{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:16px}
.kachel{background:var(--karte);border-radius:24px;padding:18px 20px;box-shadow:var(--schatten)}
.kachel-b{color:var(--gedaempft);font-size:12.5px}
.kachel-w{font-size:30px;font-weight:600;letter-spacing:-.02em;line-height:1.2}
.kachel-z{color:var(--gedaempft);font-size:12px}
.kacheln.klein{gap:12px;grid-template-columns:repeat(auto-fit,minmax(120px,1fr))}
.kacheln.klein .kachel{background:var(--flaeche);box-shadow:none;border-radius:16px;padding:12px 14px}
.kacheln.klein .kachel-w{font-size:22px}
.abz{display:inline-flex;align-items:center;gap:6px;border-radius:999px;padding:3px 11px 3px 8px;font-size:12.5px;font-weight:500;white-space:nowrap}
.abz svg{width:14px;height:14px;flex:none}
.abz.gut{background:var(--gut-zart);color:var(--gut)}
.abz.schlecht{background:var(--schlecht-zart);color:var(--schlecht)}
.abz.warn{background:var(--warn-zart);color:var(--warn)}
.abz.frage{background:var(--frage-zart);color:var(--frage)}
h2 .abz{font-size:15px;padding:5px 14px 5px 10px}
.eintrag{border-top:1px solid var(--linie);padding:12px 0 4px}
.hinweis{color:var(--zweit);font-size:13px}
.hinweis.frei{margin:-6px 4px 12px}
.leer{color:var(--gedaempft);margin:0 4px}
.karte .leer{margin:0}
.tabelle{overflow-x:auto;margin:0 -24px;padding:0 24px}
table{border-collapse:collapse;width:100%;font-size:13.5px}
th{text-align:left;font-weight:500;color:var(--gedaempft);font-size:12.5px;padding:6px 12px 8px 0;border-bottom:1px solid var(--linie);white-space:nowrap}
td{padding:10px 12px 10px 0;border-bottom:1px solid var(--linie);vertical-align:top}
tr:last-child td{border-bottom:0}
td:last-child,th:last-child{padding-right:0}
.zahl{font-variant-numeric:tabular-nums}
ul{margin:0;padding-left:20px}
.gebiete{list-style:none;padding:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:4px 24px;font-size:13.5px}
.gebiete .zahl{display:inline-block;min-width:2.2em;font-weight:600}
.gebiete .offen{color:var(--gedaempft)}
.fuss{color:var(--gedaempft);font-size:12.5px;padding:8px 4px}
@media (max-width:640px){main{padding:20px 12px 48px}.karte{padding:16px;border-radius:20px}.spalten{grid-template-columns:1fr}.tabelle{margin:0 -16px;padding:0 16px}h1{font-size:24px}}
@media print{html{background:#fff}.karte,.kachel{box-shadow:none;border:1px solid var(--linie)}.aenderung{break-inside:avoid}}
`;

// ---------------------------------------------------------------- Aufruf

function argumente(roh) {
  const arg = {};
  for (let i = 0; i < roh.length; i++) {
    if (!roh[i].startsWith('--')) continue;
    const wert = roh[i + 1] !== undefined && !roh[i + 1].startsWith('--') ? roh[++i] : true;
    arg[roh[i].slice(2)] = wert;
  }
  return arg;
}

const arg = argumente(process.argv.slice(2));
const bis = new Date().toISOString();
const t = ladeTagebuch();
const abschluss = Boolean(arg.abschluss);
const tag = typeof arg.datum === 'string' ? arg.datum : tagVon(new Date());
if (!/^\d{4}-\d{2}-\d{2}$/.test(tag)) {
  console.error('Fehler: --datum als JJJJ-MM-TT');
  process.exit(1);
}

// Zeitraum: seit dem vorigen Bericht (ein zweiter Lauf am selben Tag behält den Anfang)
const vorhanden = t.berichte.find((b) => b.datum === tag);
const vorher = t.berichte.filter((b) => b.datum < tag).at(-1);
const von = abschluss ? (t.beginn ?? bis) : (vorhanden?.von ?? vorher?.bis ?? t.beginn ?? bis);

const html = bauen({ tag, von, bis, abschluss });
mkdirSync(BERICHTE, { recursive: true });
const name = abschluss ? 'abschlussbericht.html' : `${tag}.html`;
writeFileSync(join(BERICHTE, name), html);

if (!abschluss) {
  if (vorhanden) vorhanden.bis = bis;
  else t.berichte.push({ datum: tag, von, bis });
  t.berichte.sort((a, b) => a.datum.localeCompare(b.datum));
  schreiben('tagebuch.json', t);
}
console.log(`Bericht geschrieben: agenten/berichte/${name} (${Math.round(html.length / 1024)} KB, Zeitraum ${von} bis ${bis})`);
