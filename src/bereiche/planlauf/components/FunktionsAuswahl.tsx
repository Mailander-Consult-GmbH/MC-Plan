/**
 * Auswahl einer Funktion mit Suche – ein Kombifeld (ARIA „combobox“) statt
 * einer Auswahlliste mit weit über hundert Einträgen. Getippt wird ein
 * Suchbegriff (Bezeichnung, Gewerk, Art, Kürzel – mehrere Wörter müssen alle
 * vorkommen); die Liste darunter zeigt die passenden Funktionen nach ihrer Art
 * gegliedert (Reihenfolge der Arten wie überall, `nachArt`), je Eintrag das
 * Gewerk – eines als Abzeichen, mehrere als Zeile –, auf Wunsch eine zweite
 * Zeile (etwa wer die Funktion ausfüllt) und das Kennzeichen „in Workflows
 * genannt“. Gewählt wird mit Klick oder Pfeiltasten und Eingabetaste; Escape
 * und Tab schließen die Liste, ohne zu wählen. Frei eingeben lässt sich
 * nichts: Ein Wert, den die Liste nicht führt (etwa die unbekannte Funktion
 * eines älteren Bestands), steht nur im Feld.
 *
 * Die Liste liegt wie `AufklappMenue` per Portal im `body` und ist fest
 * positioniert – Karten, Tabellen und Dialoge schneiden sie nicht ab; beim
 * Scrollen und bei einer Größenänderung des Fensters folgt sie dem Feld. Sie
 * schließt, wenn das Feld den Fokus verliert; der Fokus bleibt im Feld
 * (`aria-activedescendant`). Offen fängt das Feld Escape und die Eingabetaste
 * ab (`preventDefault`) – ein Dialog (`Modal`) schließt dann nicht, und der
 * Workflow-Editor lässt Escape einer offenen Auswahl durch
 * (`[role="combobox"][aria-expanded="true"]`). Geschlossen ruft die
 * Eingabetaste `onEnter` – etwa „Speichern“ des Dialogs.
 *
 * Dient der Funktionsauswahl im Dialog „Person hinzufügen“ (Werte: Kennungen
 * der Funktionen des Projekts) und im Workflow-Editor (Werte: Bezeichnungen).
 */
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent as ReactKeyboardEvent, ReactNode, RefObject } from 'react';
import { createPortal } from 'react-dom';
import { artText, nachArt } from '../../../gemeinsam/funktionskatalog';
import { GewerkAbzeichen } from '../../../gemeinsam/FunktionsArten';
import { Icon } from '../../../shared/icons';

/** Eine Funktion in der Auswahl. */
export interface FunktionsWahl {
  /** Wert, den `onWahl` liefert: Kennung der Funktion bzw. ihre Bezeichnung. */
  wert: string;
  /** Bezeichnung in der Liste (das Gewerk steht als Abzeichen dahinter). */
  name: string;
  /** Text im Feld, wenn sie gewählt ist – Vorgabe `name`. */
  anzeige?: string;
  /** Art der Funktion – sie gliedert die Liste. */
  art: string;
  /** Gewerke hinter der Bezeichnung (`null` = übergreifend). */
  gewerke: readonly (string | null)[];
  /** Zweite Zeile, etwa wer die Funktion ausfüllt. */
  zusatz?: string;
  /** Ein Workflow nennt die Funktion – Kennzeichen „in Workflows genannt“. */
  genannt?: boolean;
  /** Weitere Suchbegriffe, etwa Kürzel oder Namen der Personen. */
  suche?: string;
}

type Zeile = { typ: 'ohne'; text: string } | { typ: 'funktion'; f: FunktionsWahl } | { typ: 'neu'; text: string };

/** Abstand zum Feld und zum Fensterrand, größte Höhe der Liste in Pixeln. */
const ABSTAND = 4;
const RAND = 8;
const HOEHE = 360;

const klein = (s: string) => s.toLocaleLowerCase('de');
const gewerkText = (g: string | null) => g ?? 'Übergreifend';

/** Die Zeilen der Liste zu einem Suchtext: „ohne“ nur ohne Suche, „neu“ immer zuletzt. */
function zeilenBilden(
  eintraege: readonly FunktionsWahl[],
  suche: string,
  ohne: string | undefined,
  neu: string | undefined,
): Zeile[] {
  const begriffe = klein(suche).split(/\s+/).filter(Boolean);
  const treffer =
    begriffe.length === 0
      ? eintraege
      : eintraege.filter((f) => {
          const text = klein([f.name, f.anzeige ?? '', ...f.gewerke.map(gewerkText), artText(f.art), f.suche ?? ''].join(' '));
          return begriffe.every((b) => text.includes(b));
        });
  return [
    ...(ohne !== undefined && begriffe.length === 0 ? [{ typ: 'ohne' as const, text: ohne }] : []),
    ...nachArt(treffer).flatMap((g) => g.eintraege.map((f) => ({ typ: 'funktion' as const, f }))),
    ...(neu !== undefined ? [{ typ: 'neu' as const, text: neu }] : []),
  ];
}

export function FunktionsAuswahl({
  eintraege,
  wert,
  onWahl,
  ohne,
  neu,
  platzhalter = 'Funktion wählen …',
  onEnter,
  eingabeRef,
  'aria-label': ariaLabel,
  'aria-describedby': ariaDescribedby,
}: {
  /** Die Funktionen, in der gewünschten Reihenfolge innerhalb ihrer Art. */
  eintraege: readonly FunktionsWahl[];
  /** Gewählter Wert; leer = keine Funktion. */
  wert: string;
  onWahl: (wert: string) => void;
  /** Eintrag „keine Funktion“ (Wert leer) am Anfang der Liste, etwa „– ohne Funktion –“. */
  ohne?: string;
  /** Eintrag am Ende der Liste, etwa „+ Neue Funktion anlegen …“. */
  neu?: { text: string; onWahl: () => void };
  /** Hinweis im leeren Feld (ohne `ohne`). */
  platzhalter?: string;
  /** Eingabetaste bei geschlossener Liste. */
  onEnter?: () => void;
  /** Zugriff auf das Feld, etwa um es zu fokussieren. */
  eingabeRef?: RefObject<HTMLInputElement | null>;
  'aria-label'?: string;
  'aria-describedby'?: string;
}) {
  const listeId = useId();
  const eigeneRef = useRef<HTMLInputElement | null>(null);
  const feld = eingabeRef ?? eigeneRef;
  const liste = useRef<HTMLDivElement>(null);
  const [offen, setOffen] = useState(false);
  const [suche, setSuche] = useState('');
  const [aktiv, setAktiv] = useState(-1);
  const [lage, setLage] = useState<CSSProperties>({ top: 0, left: 0, visibility: 'hidden' });

  const gewaehlt = eintraege.find((f) => f.wert === wert);
  // Ein Wert, den die Liste nicht führt (unbekannte Funktion eines älteren Bestands), steht, wie er ist
  const anzeige = gewaehlt ? (gewaehlt.anzeige ?? gewaehlt.name) : wert;
  const zeilen = offen ? zeilenBilden(eintraege, suche, ohne, neu?.text) : [];
  const optionId = (i: number) => `${listeId}-${i}`;

  /** Lage unter dem Feld, bei zu wenig Platz darüber – waagerecht im Fenster. */
  const lageBerechnen = useCallback(() => {
    const f = feld.current;
    const l = liste.current;
    if (!f || !l) return;
    const r = f.getBoundingClientRect();
    const fensterB = document.documentElement.clientWidth;
    const fensterH = window.innerHeight;
    const breite = Math.min(Math.max(r.width, 280), fensterB - 2 * RAND);
    const hoehe = Math.min(l.scrollHeight + 2, HOEHE);
    const unten = fensterH - r.bottom - ABSTAND - RAND;
    const oben = r.top - ABSTAND - RAND;
    let top: number;
    let maxHeight: number;
    if (hoehe <= unten || unten >= oben) {
      top = r.bottom + ABSTAND;
      maxHeight = Math.min(HOEHE, Math.max(unten, 120));
    } else {
      maxHeight = Math.min(HOEHE, oben);
      top = r.top - ABSTAND - Math.min(hoehe, maxHeight);
    }
    const left = Math.max(RAND, Math.min(r.left, fensterB - RAND - breite));
    setLage({ top, left, width: breite, maxHeight });
  }, [feld]);

  useLayoutEffect(() => {
    if (offen) lageBerechnen();
  }, [offen, zeilen.length, lageBerechnen]);

  // Scrollt die Seite oder ändert sich das Fenster (etwa die Bildschirmtastatur), folgt die Liste dem Feld
  useEffect(() => {
    if (!offen) return;
    const folgen = (e: Event) => {
      if (e.target instanceof Node && liste.current?.contains(e.target)) return;
      lageBerechnen();
    };
    window.addEventListener('scroll', folgen, true);
    window.addEventListener('resize', folgen);
    return () => {
      window.removeEventListener('scroll', folgen, true);
      window.removeEventListener('resize', folgen);
    };
  }, [offen, lageBerechnen]);

  // Der markierte Eintrag bleibt in Sicht
  useEffect(() => {
    if (offen && aktiv >= 0) document.getElementById(`${listeId}-${aktiv}`)?.scrollIntoView({ block: 'nearest' });
  }, [offen, aktiv, listeId]);

  /**
   * Zeile, die Enter wählen soll: beim Öffnen die gewählte Funktion; beim Suchen die erste, deren
   * Bezeichnung mit dem Suchtext beginnt („prüfer“ → „Prüfer“, nicht „Erdungsprüfer“), sonst die
   * erste Funktion; ohne Suche auch „ohne“.
   */
  const anfang = (z: Zeile[], mitAuswahl: boolean, text = '') => {
    if (mitAuswahl) {
      const i = z.findIndex((x) => (x.typ === 'funktion' ? x.f.wert === wert : x.typ === 'ohne' && wert === ''));
      if (i >= 0) return i;
    }
    const gesucht = klein(text.trim());
    if (gesucht) {
      const i = z.findIndex((x) => x.typ === 'funktion' && klein(x.f.anzeige ?? x.f.name).startsWith(gesucht));
      if (i >= 0) return i;
    }
    return z.findIndex((x) => x.typ !== 'neu');
  };

  const oeffnen = () => {
    setSuche('');
    setOffen(true);
    setLage((l) => ({ ...l, visibility: 'hidden' }));
    setAktiv(anfang(zeilenBilden(eintraege, '', ohne, neu?.text), true));
  };
  const schliessen = () => {
    setOffen(false);
    setSuche('');
    setAktiv(-1);
  };
  const waehlen = (z: Zeile) => {
    schliessen();
    if (z.typ === 'neu') neu?.onWahl();
    else onWahl(z.typ === 'ohne' ? '' : z.f.wert);
  };

  const taste = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!offen) {
        oeffnen();
        return;
      }
      if (zeilen.length === 0) return;
      const schritt = e.key === 'ArrowDown' ? 1 : -1;
      setAktiv((a) => (a < 0 ? (schritt > 0 ? 0 : zeilen.length - 1) : (a + schritt + zeilen.length) % zeilen.length));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (!offen) onEnter?.();
      else if (aktiv >= 0 && aktiv < zeilen.length) waehlen(zeilen[aktiv]);
    } else if (e.key === 'Escape') {
      if (!offen) return;
      // Nur die Liste schließen – nicht den Dialog oder den Editor darum herum
      e.preventDefault();
      schliessen();
    } else if (e.key === 'Tab') {
      if (offen) schliessen();
    }
  };

  /** Zeile der Liste; `i` ist ihre Stelle für Tastatur und `aria-activedescendant`. */
  const zeile = (z: Zeile, i: number) => {
    const gewaehltZeile = z.typ === 'funktion' ? z.f.wert === wert : z.typ === 'ohne' && wert === '';
    return (
      <div
        key={z.typ === 'funktion' ? `f:${z.f.wert}` : z.typ}
        id={optionId(i)}
        role="option"
        aria-selected={gewaehltZeile}
        className={[
          'flex cursor-pointer flex-col gap-0.5 rounded-[10px] px-3 py-2',
          i === aktiv ? 'bg-flaeche' : '',
          gewaehltZeile ? 'font-semibold' : '',
          z.typ === 'neu' ? 'text-marke-text' : '',
        ].join(' ')}
        onMouseMove={() => i !== aktiv && setAktiv(i)}
        onClick={() => waehlen(z)}
      >
        {z.typ === 'funktion' ? (
          <>
            <span className="flex flex-wrap items-center gap-1.5">
              <span>{z.f.name}</span>
              {z.f.gewerke.length === 1 ? <GewerkAbzeichen gewerk={z.f.gewerke[0]} /> : null}
              {z.f.genannt ? (
                <span className="inline-flex items-center gap-1 text-[11.5px] font-normal text-marke-text">
                  <Icon name="kette" size={12} /> in Workflows genannt
                </span>
              ) : null}
            </span>
            {z.f.gewerke.length > 1 ? (
              <span className="text-[11.5px] font-normal text-gedaempft">{z.f.gewerke.map(gewerkText).join(' · ')}</span>
            ) : null}
            {z.f.zusatz ? <span className="text-[11.5px] font-normal text-zweitrangig">{z.f.zusatz}</span> : null}
          </>
        ) : (
          <span>{z.text}</span>
        )}
      </div>
    );
  };

  // Gruppen der Liste: „ohne“, je Art die Funktionen unter ihrer Überschrift, „neu“
  const inhalt = () => {
    const teile: ReactNode[] = [];
    let i = 0;
    while (i < zeilen.length) {
      const z = zeilen[i];
      if (z.typ !== 'funktion') {
        teile.push(zeile(z, i));
        i += 1;
        continue;
      }
      const art = z.f.art;
      const start = i;
      while (i < zeilen.length) {
        const x = zeilen[i];
        if (x.typ !== 'funktion' || artText(x.f.art) !== artText(art)) break;
        i += 1;
      }
      const kopfId = `${listeId}-art-${start}`;
      teile.push(
        <div key={`art:${start}`} role="group" aria-labelledby={kopfId} className="flex flex-col gap-px">
          <div id={kopfId} className="px-3 pb-1 pt-2 text-[11.5px] text-gedaempft">
            {artText(art)}
          </div>
          {zeilen.slice(start, i).map((x, k) => zeile(x, start + k))}
        </div>,
      );
    }
    return teile;
  };
  const keinTreffer = offen && suche.trim() !== '' && !zeilen.some((z) => z.typ === 'funktion');

  return (
    <>
      <input
        ref={feld}
        className={`input select ${!offen && wert === '' && ohne !== undefined ? 'vorschlag' : ''}`}
        role="combobox"
        aria-label={ariaLabel}
        aria-describedby={ariaDescribedby}
        aria-expanded={offen}
        aria-controls={offen ? listeId : undefined}
        aria-autocomplete="list"
        aria-activedescendant={offen && aktiv >= 0 && aktiv < zeilen.length ? optionId(aktiv) : undefined}
        autoComplete="off"
        spellCheck={false}
        value={offen ? suche : anzeige}
        placeholder={offen ? anzeige || 'Suchen …' : wert === '' && ohne !== undefined ? ohne : platzhalter}
        onChange={(e) => {
          const text = e.target.value;
          setSuche(text);
          if (!offen) {
            setOffen(true);
            setLage((l) => ({ ...l, visibility: 'hidden' }));
          }
          setAktiv(anfang(zeilenBilden(eintraege, text, ohne, neu?.text), false, text));
        }}
        onClick={() => {
          if (!offen) oeffnen();
        }}
        onKeyDown={taste}
        onBlur={schliessen}
      />
      {offen
        ? createPortal(
            <div
              ref={liste}
              id={listeId}
              role="listbox"
              aria-label={ariaLabel}
              style={lage}
              className="fixed z-[160] flex flex-col gap-px overflow-y-auto overscroll-contain rounded-2xl border border-linie bg-karte p-1.5 text-left text-[13px] text-tinte shadow-schweben"
              // Der Fokus bleibt im Feld – ein Klick in die Liste nimmt ihn ihm nicht
              onMouseDown={(e) => e.preventDefault()}
            >
              {keinTreffer ? <div className="px-3 py-2 text-gedaempft">Keine Funktion gefunden</div> : null}
              {inhalt()}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
