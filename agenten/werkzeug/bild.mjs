/**
 * Verkleinert ein Belegbild mit dem mitgelieferten Chromium – ohne eigene
 * Bildbibliothek. Der Tagesbericht bettet die Bilder ein; sie sollen deshalb
 * klein bleiben.
 */
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { extname } from 'node:path';

const require = createRequire(import.meta.url);

const TYP = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' };

/** Bild als `data:`-Adresse – so steht es ohne Nebendatei im Bericht. */
export function alsDatenUrl(datei) {
  const typ = TYP[extname(datei).toLowerCase()] ?? 'image/jpeg';
  return `data:${typ};base64,${readFileSync(datei).toString('base64')}`;
}

/** Schreibt `quelle` als JPEG nach `ziel`, höchstens `maxBreite` Pixel breit. */
export async function verkleinern(quelle, ziel, maxBreite = 1100, qualitaet = 60) {
  const { chromium } = require('playwright');
  const browser = await chromium.launch();
  try {
    const seite = await browser.newPage({ viewport: { width: maxBreite, height: 800 } });
    await seite.setContent(
      `<body style="margin:0;background:#fff"><img id="b" src="${alsDatenUrl(quelle)}" style="display:block;max-width:${maxBreite}px;height:auto"></body>`,
    );
    await seite.waitForFunction(() => document.getElementById('b').complete);
    await seite.locator('#b').screenshot({ path: ziel, type: 'jpeg', quality: qualitaet, scale: 'css' });
  } finally {
    await browser.close();
  }
}
