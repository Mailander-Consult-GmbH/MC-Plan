/**
 * Leiste mit den Sammelaktionen der drei Listen mit Mehrfachauswahl – Planliste,
 * Planläufe, „Fristen & Erinnerungen“. Sie steht als letztes Element in der
 * Karte der Liste und haftet am unteren Rand des Fensters (`position: sticky`,
 * auswahl.css): Beim Anhaken verschiebt sie keine Zeile, und solange etwas
 * gewählt ist, sind Anzahl und Aktionen zu sehen, wo immer man in der Liste
 * steht. Ist zu wenig Platz für zwei Zeilen Knöpfe, bleibt es bei einer, die quer
 * rollt; „Auswahl aufheben“ steht deshalb gleich hinter der Anzahl.
 *
 * Die Karte trägt `data-fokus-liste`. Verschwindet die Leiste mit einer Aktion
 * (Auswahl aufgehoben, gewählte Zeilen nicht mehr in der Liste) oder ist der
 * gedrückte Knopf danach gesperrt, geht der Tastaturfokus an das Kästchen, an dem
 * zuletzt gewählt wurde, sonst an das nächste daneben, in der leeren Liste an ihre
 * Überschrift (`fokusInListeHalten`) – für alle Knöpfe hier, die Listen tun nichts
 * dazu.
 *
 * Die Leiste folgt im Dokument auf die Tabelle. Mit der Tastatur führt deshalb
 * hinter jedem gesetzten Kästchen ein Sprung zu ihr (`AuswahlSprung`), aus ihr
 * „Zurück zur Liste“ an die Stelle, von der man kam; beide sind nur zu sehen,
 * solange sie den Fokus haben. Bildschirmleser hören die Anzahl bei jeder Änderung
 * und finden die Leiste als Bereich „Aktionen für die Auswahl“.
 */
import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { fokusInListeHalten } from '../../../shared/fokus';
import './auswahl.css';

/** Die Auswahlkästchen einer Liste – je Zeile und in der Überschrift. */
const KAESTCHEN = ':is(td, th) input[type="checkbox"]';

/**
 * So viel Platz (px) brauchen umbrochene Kurzmeldungen zusätzlich zum unteren Abstand
 * des Inhalts: Endet die Karte höher, passen sie unter die Leiste.
 */
const PLATZ_FUER_MELDUNGEN = 60;

export function AuswahlLeiste({
  anzahl,
  text,
  onAufheben,
  hinweis,
  children,
}: {
  /** Zahl der gewählten Zeilen – ohne Auswahl ist die Leiste nicht zu sehen. */
  anzahl: number;
  /** Die Anzahl in Worten, etwa „3 Einträge ausgewählt“. */
  text: string;
  onAufheben: () => void;
  /** Zeile unter den Knöpfen, etwa warum einer gesperrt ist. */
  hinweis?: ReactNode;
  /** Die Knöpfe der Sammelaktionen. */
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  /** Das Kästchen, das zuletzt bedient wurde. */
  const zuletzt = useRef<HTMLElement | null>(null);
  /** Nimmt den Platz zurück, den die Karte nach dem Verschwinden der Leiste noch freihält. */
  const platzZurueck = useRef<(() => void) | null>(null);
  const sichtbar = anzahl > 0;

  useEffect(() => {
    const liste = ref.current?.closest('[data-fokus-liste]');
    const merken = (e: Event) => {
      if (e.target instanceof HTMLElement && e.target.matches(KAESTCHEN)) zuletzt.current = e.target;
    };
    liste?.addEventListener('change', merken);
    return () => liste?.removeEventListener('change', merken);
  }, []);

  /*
   * `--auswahl-leiste-oben`: Abstand der Oberkante der Leiste vom unteren Rand des
   * Fensters – null, wenn eine kurze Liste weit darüber endet. Kurzmeldungen stehen
   * darüber (global.css), und eine mit Tab erreichte Zeile rollt so weit ins Bild,
   * dass sie nicht unter der Leiste liegt (auswahl.css).
   */
  useLayoutEffect(() => {
    const leiste = ref.current;
    const inhalt = leiste?.closest<HTMLElement>('.content');
    const karte = leiste?.parentElement;
    if (!sichtbar || !leiste || !inhalt || !karte) return;
    platzZurueck.current?.();
    const wurzel = document.documentElement.style;
    let gesetzt = '';
    let bild = 0;
    let hoehe = 0;
    const setzen = () => {
      bild = 0;
      const rand = inhalt.getBoundingClientRect().bottom;
      const { top, bottom } = leiste.getBoundingClientRect();
      hoehe = bottom - top;
      const abstand = parseFloat(getComputedStyle(inhalt).paddingBottom) + PLATZ_FUER_MELDUNGEN;
      const wert = rand - bottom < abstand ? `${Math.ceil(rand - top)}px` : '0px';
      if (wert !== gesetzt) wurzel.setProperty('--auswahl-leiste-oben', (gesetzt = wert));
    };
    const vormerken = () => {
      if (!bild) bild = requestAnimationFrame(setzen);
    };
    setzen();
    // Wer mit der Tastatur eine Zeile am unteren Rand anhakt, sieht sie weiter
    const aktiv = document.activeElement;
    if (aktiv?.matches(`${KAESTCHEN}:focus-visible`)) aktiv.scrollIntoView({ block: 'nearest' });
    // Höhe der Leiste, der Karte (letzte Zeilen, Zugeklapptes) und des Fensters, dazu die Stelle der Liste
    const beobachter = new ResizeObserver(vormerken);
    for (const el of [leiste, karte, inhalt]) beobachter.observe(el);
    inhalt.addEventListener('scroll', vormerken, { passive: true });
    return () => {
      cancelAnimationFrame(bild);
      beobachter.disconnect();
      inhalt.removeEventListener('scroll', vormerken);
      wurzel.removeProperty('--auswahl-leiste-oben');
      // Am Ende der Liste fehlte sonst ihre Höhe: Der Inhalt rollte zurück, und die Zeilen verschöben sich doch.
      // Der Platz bleibt unter der Karte frei, bis er nicht mehr im Bild ist
      karte.style.marginBottom = `${hoehe}px`;
      const pruefen = () => {
        if (inhalt.scrollTop <= Math.max(0, inhalt.scrollHeight - inhalt.clientHeight - hoehe)) platzZurueck.current?.();
      };
      const naechstesBild = requestAnimationFrame(pruefen);
      inhalt.addEventListener('scroll', pruefen, { passive: true });
      platzZurueck.current = () => {
        cancelAnimationFrame(naechstesBild);
        inhalt.removeEventListener('scroll', pruefen);
        karte.style.marginBottom = '';
        platzZurueck.current = null;
      };
    };
  }, [sichtbar]);
  useEffect(() => () => platzZurueck.current?.(), []);

  const kaestchen = () => [...(ref.current?.closest('[data-fokus-liste]')?.querySelectorAll<HTMLElement>(KAESTCHEN) ?? [])];
  /** Steht ein Kästchen im Bild – auch nicht unter der Leiste? */
  const imBild = (el: HTMLElement): boolean => {
    const leiste = ref.current;
    const rahmen = leiste?.closest('.content')?.getBoundingClientRect();
    if (!leiste || !rahmen) return false;
    const lage = el.getBoundingClientRect();
    const unten = leiste.offsetHeight > 0 ? leiste.getBoundingClientRect().top : rahmen.bottom;
    return lage.height > 0 && lage.top >= rahmen.top && lage.bottom <= unten;
  };
  /**
   * Wo es in der Liste weitergeht: am zuletzt bedienten Kästchen, sonst am nächsten darunter,
   * sonst am nächsten darüber. Die Reihe gilt vor der Aktion, gefragt wird danach, und nur, was
   * dann im Bild steht: Ist die Zeile nicht mehr da oder anderswo einsortiert, bleibt die Liste
   * so stehen, statt ihr nachzurollen. Das Kästchen der Überschrift (das erste) kommt zuletzt.
   */
  const weiter = (): (() => HTMLElement | null) => {
    const alle = kaestchen();
    const stelle = zuletzt.current ? alle.indexOf(zuletzt.current) : -1;
    const ab = stelle < 0 ? 1 : stelle;
    const reihe = [...alle.slice(ab), ...alle.slice(0, ab).reverse()];
    return () => reihe.find(imBild) ?? kaestchen().find(imBild) ?? null;
  };

  return (
    // Bleibt auch ohne Auswahl im Dokument: Bildschirmleser sagen nur an, was sich in einem vorhandenen Element ändert
    <div
      ref={ref}
      className={sichtbar ? 'pl-auswahl-leiste' : 'pl-auswahl-leer'}
      role={sichtbar ? 'region' : undefined}
      aria-label={sichtbar ? 'Aktionen für die Auswahl' : undefined}
      tabIndex={sichtbar ? -1 : undefined}
      onClickCapture={(e) => {
        const knopf = e.target instanceof Element ? e.target.closest<HTMLElement>('button') : null;
        if (knopf) fokusInListeHalten(knopf, KAESTCHEN, weiter());
      }}
    >
      <div className="pl-auswahl-flaeche">
        <div
          className="pl-auswahl-zeile"
          // Rollt die Zeile quer, kommt ein angeschnittener Knopf beim Tabben ganz ins Bild – nicht beim Anklicken:
          // Er liefe sonst unter dem Zeiger weg
          onFocus={(e) => {
            if (e.target.matches(':focus-visible')) e.target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
          }}
        >
          {sichtbar ? (
            <button type="button" className="btn btn-sm pl-auswahl-sprung" onClick={() => weiter()()?.focus()}>
              Zurück zur Liste
            </button>
          ) : null}
          <span role="status" className="pl-auswahl-anzahl">
            {sichtbar ? text : ''}
          </span>
          {sichtbar ? (
            <>
              <button type="button" className="btn btn-sm btn-ghost" onClick={onAufheben}>
                Auswahl aufheben
              </button>
              {children}
            </>
          ) : null}
        </div>
        {sichtbar ? hinweis : null}
      </div>
    </div>
  );
}

/**
 * Sprung vom gesetzten Kästchen zur Leiste – der nächste Halt nach dem Anhaken. Er
 * steht in der Zelle des Kästchens und zählt nur, solange der Fokus in ihr ist
 * (auswahl.css): Rückwärts und in den übrigen Zeilen kostet er keinen Halt.
 */
export function AuswahlSprung() {
  return (
    <button
      type="button"
      className="btn btn-sm pl-auswahl-sprung"
      onClick={(e) =>
        e.currentTarget
          .closest('[data-fokus-liste]')
          ?.querySelector<HTMLElement>('.pl-auswahl-leiste')
          ?.focus({ preventScroll: true })
      }
    >
      Zu den Aktionen
    </button>
  );
}
