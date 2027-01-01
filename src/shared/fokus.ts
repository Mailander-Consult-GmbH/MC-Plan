/**
 * Tastaturfokus in Listen, deren Zeile nach einer Aktion verschwindet – etwa
 * wenn ein Haken den Schritt erledigt und die Zeile die Liste verlässt.
 *
 * `fokusInListeHalten(ausloeser, gleichartige)` wird unmittelbar vor der
 * Aktion aufgerufen. Es merkt sich, welche Elemente derselben Liste (der
 * nächste Vorfahr mit `data-fokus-liste`) nach und vor dem Auslöser stehen –
 * `gleichartige` wählt sie aus, z. B. die Haken der anderen Zeilen. Verschwindet
 * der Auslöser danach aus dem Dokument und fiele der Fokus auf `body`, geht er
 * an das nächste dieser Elemente, sonst an das vorige, sonst an die erste
 * Überschrift der Liste bzw. an die Liste selbst (mit `tabindex="-1"`, solange
 * sie ihn hat). `Modal` und `AufklappMenue` geben den Fokus nur an ihren
 * Öffner zurück, sofern es ihn noch gibt – daher dieser Helfer. Steht der
 * Auslöser nicht in einer Zeile (ein Knopf der Leiste mit den Sammelaktionen),
 * hat er keine Nachbarn: Dann nennt `ziel` das Element, das den Fokus bekommt –
 * gefragt wird erst, wenn es so weit ist.
 *
 * Solange ein Dialog offen ist, wartet er (etwa „E-Mail senden“ nach dem
 * Erledigen) und greift erst, wenn der Dialog geschlossen ist. Bleibt der
 * Auslöser stehen, tut er nichts – außer er ist danach gesperrt und verlor so
 * den Fokus. Er endet, sobald der Fokus außerhalb von
 * Menüs und Dialogen an ein anderes Element geht, bei einem Klick außerhalb
 * (die Fläche neben einem offenen Dialog gehört zu ihm – er bleibt offen oder
 * schließt damit, und der Fokus gehört danach an den nächsten Haken),
 * nach dem Umsetzen des Fokus und mit dem nächsten Aufruf. Ohne Liste
 * (`data-fokus-liste`) tut er nichts.
 */

/** Beendet die laufende Beobachtung (höchstens eine zugleich). */
let laufend: (() => void) | null = null;

/** In einem Menü oder Dialog, auch auf der Fläche neben ihm (`.overlay`) – dort endet die Beobachtung nicht. */
function inMenueOderDialog(ziel: EventTarget | null): boolean {
  return ziel instanceof Element && ziel.closest('[role="menu"], [role="dialog"], .overlay') !== null;
}

function sichtbar(el: HTMLElement): boolean {
  return el.isConnected && el.getClientRects().length > 0;
}

/** Überschrift bzw. Liste als letzter Halt; ohne eigenen `tabindex` nur, solange sie den Fokus hat. */
function ersatzFokussieren(liste: HTMLElement, optionen?: FocusOptions) {
  const ziel = liste.querySelector<HTMLElement>('h1, h2, h3') ?? liste;
  if (!ziel.hasAttribute('tabindex')) {
    ziel.setAttribute('tabindex', '-1');
    ziel.addEventListener('blur', () => ziel.removeAttribute('tabindex'), { once: true });
  }
  ziel.focus(optionen);
}

/**
 * Sprung an einen Abschnitt derselben Seite, etwa von einer Kachel an eine
 * Karte: rollt sanft dorthin und gibt seiner ersten Überschrift den Fokus (wie
 * der letzte Halt oben, mit `tabindex="-1"`, solange sie ihn hat) – mit der
 * Tastatur geht es dort weiter. Solange sie ihn hat, trägt die Überschrift
 * `data-sprungziel`: Damit steht der Fokusrahmen auch nach einem Mausklick da
 * (global.css) – passt die Seite ins Fenster, rollt nichts, und der Klick sähe
 * sonst wirkungslos aus.
 */
export function zuAbschnitt(abschnitt: HTMLElement | null): void {
  if (!abschnitt) return;
  abschnitt.scrollIntoView({ behavior: 'smooth', block: 'start' });
  ersatzFokussieren(abschnitt, { preventScroll: true });
  const ziel = document.activeElement;
  if (!(ziel instanceof HTMLElement) || !abschnitt.contains(ziel)) return;
  ziel.setAttribute('data-sprungziel', '');
  ziel.addEventListener('blur', () => ziel.removeAttribute('data-sprungziel'), { once: true });
}

export function fokusInListeHalten(
  ausloeser: HTMLElement | null,
  gleichartige: string,
  ziel?: () => HTMLElement | null,
): void {
  laufend?.();
  const liste = ausloeser?.closest<HTMLElement>('[data-fokus-liste]');
  if (!ausloeser || !liste) return;
  const vorher = Array.from(liste.querySelectorAll<HTMLElement>(gleichartige));
  const stelle = vorher.indexOf(ausloeser);
  // Erst die folgenden (nächstes zuerst), dann die vorigen (nächstgelegenes zuerst)
  const kandidaten = stelle < 0 ? [] : [...vorher.slice(stelle + 1), ...vorher.slice(0, stelle).reverse()];

  const pruefen = () => {
    if (ausloeser.isConnected && !ausloeser.matches(':disabled')) return;
    // Ein offener Dialog hält den Fokus; nach seinem Schließen meldet sich der Beobachter wieder
    if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
    beenden();
    const aktiv = document.activeElement;
    if (aktiv && aktiv !== document.body) return;
    if (!liste.isConnected) return;
    // Hat die Liste ihre Zeilen neu aufgebaut, gilt die Stelle in der heutigen Liste
    const jetzt = Array.from(liste.querySelectorAll<HTMLElement>(gleichartige)).filter(sichtbar);
    const naechstes = ziel
      ? ziel()
      : (kandidaten.find(sichtbar) ?? (stelle >= 0 && jetzt.length > 0 ? jetzt[Math.min(stelle, jetzt.length - 1)] : undefined));
    if (naechstes) naechstes.focus();
    else ersatzFokussieren(liste);
  };

  const woanders = (e: FocusEvent) => {
    if (e.target !== ausloeser && !inMenueOderDialog(e.target)) beenden();
  };
  const geklickt = (e: PointerEvent) => {
    if (!inMenueOderDialog(e.target)) beenden();
  };
  const beobachter = new MutationObserver(pruefen);
  function beenden() {
    beobachter.disconnect();
    document.removeEventListener('focusin', woanders, true);
    document.removeEventListener('pointerdown', geklickt, true);
    if (laufend === beenden) laufend = null;
  }
  beobachter.observe(document.body, { childList: true, subtree: true });
  document.addEventListener('focusin', woanders, true);
  document.addEventListener('pointerdown', geklickt, true);
  laufend = beenden;
}
