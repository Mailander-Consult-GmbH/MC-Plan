/**
 * Auswahl einer Funktion mit Suche – ein Kombifeld (ARIA „combobox“) statt
 * einer Auswahlliste mit weit über hundert Einträgen. Getippt wird ein
 * Suchbegriff (Bezeichnung, Gewerk, Art, Kürzel, eine gleichbedeutende
 * Bezeichnung des Funktionskatalogs wie „Prüfsachverständiger“ für
 * „Planprüfer“, `FUNKTIONS_SYNONYME` – mehrere Wörter müssen alle vorkommen);
 * die Liste darunter zeigt die passenden Funktionen nach ihrer Art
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
 * Ohne Suche stehen oben feste Einträge: „ohne“ (Wert leer), weitere mit
 * eigenem Wert (`feste`, etwa „Nächste Zuständige“ einer E-Mail-Regel) und
 * Vorschläge unter „Meinten Sie …“ (`vorschlaege`, Werte von Einträgen).
 *
 * Dient der Funktionsauswahl im Dialog „Person hinzufügen“ und in der Vorschau
 * des Funktionen-Imports (Werte: Kennungen der Funktionen des Projekts), im
 * Workflow-Editor – Schritt und E-Mail-Regel – und in „Schritt anpassen“ bzw.
 * „Schritt einfügen“ eines Planlaufs (Werte: Bezeichnungen).
 */
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent as ReactKeyboardEvent, ReactNode, RefObject } from 'react';
import { createPortal } from 'react-dom';
import { FUNKTIONS_SYNONYME, artText, nachArt } from '../../../gemeinsam/funktionskatalog';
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

/** Fester Eintrag der Liste mit eigenem Wert (siehe `feste`). */
export interface FesterEintrag {
  wert: string;
  text: string;
}

type Zeile =
  | { typ: 'ohne'; text: string }
  | { typ: 'fest'; wert: string; text: string }
  /** `vorschlag`: Eintrag der Gruppe „Meinten Sie …“ über den Arten. */
  | { typ: 'funktion'; f: FunktionsWahl; vorschlag?: boolean }
  | { typ: 'neu'; text: string };

/** Abstand zum Feld und zum Fensterrand, größte Höhe der Liste in Pixeln. */
const ABSTAND = 4;
const RAND = 8;
const HOEHE = 360;

const klein = (s: string) => s.toLocaleLowerCase('de');
const gewerkText = (g: string | null) => g ?? 'Übergreifend';
/** Gleichbedeutende Bezeichnungen des Funktionskatalogs zu einer Bezeichnung – die Suche findet sie mit. */
const synonyme = (name: string) =>
  FUNKTIONS_SYNONYME.filter((s) => klein(s.name) === klein(name.trim())).map((s) => s.text);

/**
 * Die Zeilen der Liste zu einem Suchtext: „ohne“, feste Einträge und
 * Vorschläge nur ohne Suche, „neu“ immer zuletzt.
 */
function zeilenBilden(
  eintraege: readonly FunktionsWahl[],
  suche: string,
  ohne: string | undefined,
  neu: string | undefined,
  feste: readonly FesterEintrag[] = [],
  vorschlaege: readonly string[] = [],
): Zeile[] {
  const begriffe = klein(suche).split(/\s+/).filter(Boolean);
  const ohneSuche = begriffe.length === 0;
  const treffer = ohneSuche
    ? eintraege
    : eintraege.filter((f) => {
        const text = klein(
          [f.name, f.anzeige ?? '', ...f.gewerke.map(gewerkText), artText(f.art), f.suche ?? '', ...synonyme(f.name)].join(' '),
        );
        return begriffe.every((b) => text.includes(b));
      });
  const vorgeschlagen = ohneSuche ? vorschlaege.flatMap((w) => eintraege.filter((f) => f.wert === w).slice(0, 1)) : [];
  return [
    ...(ohne !== undefined && ohneSuche ? [{ typ: 'ohne' as const, text: ohne }] : []),
    ...(ohneSuche ? feste.map((x) => ({ typ: 'fest' as const, wert: x.wert, text: x.text })) : []),
    ...vorgeschlagen.map((f) => ({ typ: 'funktion' as const, f, vorschlag: true })),
    ...nachArt(treffer).flatMap((g) => g.eintraege.map((f) => ({ typ: 'funktion' as const, f }))),
    ...(neu !== undefined ? [{ typ: 'neu' as const, text: neu }] : []),
  ];
}

export function FunktionsAuswahl({
  eintraege,
  wert,
  onWahl,
  ohne,
  feste,
  vorschlaege,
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
  /** Weitere feste Einträge mit eigenem Wert nach „ohne“; gewählt steht ihr Text im Feld. */
  feste?: readonly FesterEintrag[];
  /** Werte von Einträgen, die oben unter „Meinten Sie …“ stehen (ohne Suche). */
  vorschlaege?: readonly string[];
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
  const festGewaehlt = feste?.find((x) => x.wert === wert);
  // Ein Wert, den die Liste nicht führt (unbekannte Funktion eines älteren Bestands), steht, wie er ist
  const anzeige = gewaehlt ? (gewaehlt.anzeige ?? gewaehlt.name) : festGewaehlt ? festGewaehlt.text : wert;
  const bilden = (text: string) => zeilenBilden(eintraege, text, ohne, neu?.text, feste, vorschlaege);
  const zeilen = offen ? bilden(suche) : [];
  /** Die Zeile trägt den gewählten Wert. */
  const istGewaehlt = (z: Zeile) =>
    z.typ === 'funktion' ? z.f.wert === wert : z.typ === 'fest' ? z.wert === wert : z.typ === 'ohne' && wert === '';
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
      const i = z.findIndex(istGewaehlt);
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
    setAktiv(anfang(bilden(''), true));
  };
  const schliessen = () => {
    setOffen(false);
    setSuche('');
    setAktiv(-1);
  };
  const waehlen = (z: Zeile) => {
    schliessen();
    if (z.typ === 'neu') neu?.onWahl();
    else onWahl(z.typ === 'ohne' ? '' : z.typ === 'fest' ? z.wert : z.f.wert);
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
    const gewaehltZeile = istGewaehlt(z);
    return (
      <div
        key={z.typ === 'funktion' ? `${z.vorschlag ? 'v' : 'f'}:${z.f.wert}` : z.typ === 'fest' ? `fest:${z.wert}` : z.typ}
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

  // Gruppen der Liste: „ohne“ und feste Einträge, „Meinten Sie …“, je Art die Funktionen unter ihrer Überschrift, „neu“
  const inhalt = () => {
    const teile: ReactNode[] = [];
    /** Überschrift der Gruppe einer Funktionszeile; null = Zeile ohne Gruppe. */
    const gruppe = (x: Zeile) => (x.typ !== 'funktion' ? null : x.vorschlag ? 'Meinten Sie …' : artText(x.f.art));
    let i = 0;
    while (i < zeilen.length) {
      const z = zeilen[i];
      const kopf = gruppe(z);
      if (kopf === null) {
        teile.push(zeile(z, i));
        i += 1;
        continue;
      }
      const start = i;
      while (i < zeilen.length && gruppe(zeilen[i]) === kopf) i += 1;
      const kopfId = `${listeId}-art-${start}`;
      teile.push(
        <div key={`art:${start}`} role="group" aria-labelledby={kopfId} className="flex flex-col gap-px">
          <div id={kopfId} className="px-3 pb-1 pt-2 text-[11.5px] text-gedaempft">
            {kopf}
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
          setAktiv(anfang(bilden(text), false, text));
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
