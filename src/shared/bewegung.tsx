/**
 * Bewegungen des Koralle-Designs (framer-motion), wie sie die Vorlage
 * KoralleDashboard.jsx zeigt: Karten heben sich an, Zahlen zählen hoch, die
 * Fläche des aktiven Menüpunkts gleitet, Balken wachsen, Seiten blenden ein.
 * Fachfrei – hier stehen nur die Bausteine; wer sich bewegt, entscheiden die
 * Ansichten. Dazu Einträge einer Liste, die kommen, gehen und ihren Platz
 * wechseln (`listenEintrag`), ein Symbol, das bei einem Wechsel kurz
 * aufspringt (`Aufspringen`), ein Knopf, der beim Umordnen unter der Maus bleibt
 * (`mitrollen`), und Listen, die sich an einem Griff per Ziehen umsortieren
 * lassen (`SortierListe`, `SortierEintrag`). Wer im Betriebssystem „Bewegung
 * reduzieren“ gewählt hat, sieht die Endzustände ohne Bewegung (`MotionConfig
 * reducedMotion="user"` in main.tsx und `useReducedMotion` hier).
 */
import { useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent, ReactNode } from 'react';
import {
  Reorder,
  animate,
  cancelFrame,
  frame,
  motion,
  useAnimate,
  useDragControls,
  useMotionValue,
  useReducedMotion,
  useTransform,
} from 'framer-motion';

/** Die Kurve der Vorlage: schnell los, weich auslaufend (wie `--ease-koralle`). */
export const KURVE = [0.2, 0.8, 0.2, 1] as const;

/** Feder für das Anheben von Karten. */
export const FEDER = { type: 'spring', stiffness: 300, damping: 22 } as const;

/** Feder für Flächen, die zu einer neuen Wahl gleiten (Menüpunkt, Segment). */
export const FEDER_STRAFF = { type: 'spring', stiffness: 400, damping: 30 } as const;

/**
 * Anheben beim Überfahren: `<motion.div {...hoverLift}>`. Der Schatten kommt
 * aus dem Token, damit er dem dunklen Schema folgt. Elemente damit dürfen
 * keine CSS-Transition auf `transform` tragen (siehe `.bewegt` in global.css).
 */
export const hoverLift = {
  whileHover: { y: -5, boxShadow: 'var(--schatten-hoch)' },
  transition: FEDER,
};

/** Ganze Zahl, die beim Erscheinen und bei jeder Änderung zum Wert zählt. */
export function Zaehler({ wert }: { wert: number }) {
  const ruhig = useReducedMotion();
  const stand = useMotionValue(ruhig ? wert : 0);
  const text = useTransform(stand, (v) => Math.round(v).toLocaleString('de-DE'));
  useEffect(() => {
    if (ruhig) {
      stand.set(wert);
      return;
    }
    const lauf = animate(stand, wert, { duration: 0.9, ease: KURVE });
    return () => lauf.stop();
  }, [wert, ruhig, stand]);
  return <motion.span>{text}</motion.span>;
}

/**
 * Fläche hinter dem aktiven Menüpunkt der Seitenleiste. Es gibt sie nur am
 * aktiven Punkt; wechselt er, gleitet sie über die gemeinsame `layoutId`
 * dorthin. Die Seitenleiste selbst ist ein `motion.aside` mit `layoutScroll`,
 * damit die Lage auch stimmt, wenn sie gescrollt ist.
 */
export function NavAktiv() {
  return <motion.span layoutId="nav-aktiv" className="nav-aktiv" transition={FEDER_STRAFF} />;
}

/** Füllung eines Fortschrittsbalkens: wächst beim Erscheinen von null auf `prozent`. */
export function BalkenFuellung({ prozent, verzoegerung = 0 }: { prozent: number; verzoegerung?: number }) {
  const ruhig = useReducedMotion();
  const breite = `${Math.min(100, Math.max(0, prozent))}%`;
  return (
    <motion.div
      initial={ruhig ? false : { width: 0 }}
      animate={{ width: breite }}
      transition={{ duration: 0.8, delay: verzoegerung, ease: KURVE }}
    />
  );
}

/**
 * Blendet den Inhalt einer Ansicht ein, sobald `schluessel` wechselt. Nur über
 * die Deckkraft: Eine Verschiebung machte den Rahmen zum Bezug fest
 * positionierter Dialoge, die in der Ansicht stehen. Der Schlüssel ist die
 * Ansicht (nicht das Projekt) – wie bisher wird also nur neu eingehängt, was
 * ohnehin wechselt.
 */
export function Einblenden({ schluessel, children }: { schluessel: string; children: ReactNode }) {
  return (
    <motion.div key={schluessel} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.35, ease: KURVE }}>
      {children}
    </motion.div>
  );
}

/**
 * Eintrag einer Liste – Tabellenzeile oder Karte –, der kommt, geht und seinen
 * Platz wechselt: in `<AnimatePresence initial={false}>` als
 * `<motion.tr key={…} {...listenEintrag}>`. Neue blenden ein, gehende blenden
 * aus, die übrigen gleiten an ihren neuen Platz (nur die Lage, `position` –
 * die Höhe springt, sonst verzerrte sich der Inhalt). Beim Gehen ohne
 * Verschiebung zur Seite: Schmal scrollen Tabellen quer, eine Verschiebung
 * ließe kurz einen Rollbalken erscheinen.
 */
export const listenEintrag = {
  layout: 'position',
  initial: { opacity: 0, y: -6 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, scale: 0.98, transition: { duration: 0.2, ease: KURVE } },
  transition: { duration: 0.3, ease: KURVE, layout: FEDER_STRAFF },
} as const;

/** Das laufende `mitrollen` – ein neues löst es ab. */
let rollt: (() => void) | null = null;

/**
 * Hält einen Knopf an seiner Stelle im Fenster, während sein Listeneintrag
 * (`listenEintrag`) an einen neuen Platz gleitet: `rahmen` rollt Bild für Bild
 * mit, so weit er kann. Der nächste Klick trifft damit wieder denselben Knopf.
 * Unmittelbar vor der Änderung aufrufen; ein Knopf außerhalb des Bilds kommt
 * zuerst hinein. Rollt jemand selbst, endet es.
 */
export function mitrollen(knopf: HTMLElement, rahmen: Element) {
  if (rollt) cancelFrame(rollt);
  knopf.scrollIntoView({ block: 'nearest' });
  const stelle = knopf.getBoundingClientRect().top;
  const ende = performance.now() + 800;
  let stand: number | null = null;
  // `postRender`: nachdem die Verschiebung dieses Bilds gesetzt ist – sonst hinkte das Rollen ein Bild nach
  const schritt = () => {
    if (!knopf.isConnected || performance.now() > ende || (stand !== null && Math.abs(rahmen.scrollTop - stand) > 1)) {
      cancelFrame(schritt);
      return;
    }
    rahmen.scrollTop += knopf.getBoundingClientRect().top - stelle;
    stand = rahmen.scrollTop;
  };
  rollt = schritt;
  frame.postRender(schritt, true);
}

/**
 * Lässt seinen Inhalt kurz aufspringen, sobald `wert` wechselt – etwa einen
 * Haken beim Erledigen oder einen Stern beim Markieren. Beim ersten Zeichnen
 * bleibt er ruhig.
 */
export function Aufspringen({ wert, children }: { wert: unknown; children: ReactNode }) {
  const ruhig = useReducedMotion();
  const [bereich, animieren] = useAnimate<HTMLSpanElement>();
  const vorher = useRef(wert);
  useEffect(() => {
    if (Object.is(vorher.current, wert)) return;
    vorher.current = wert;
    if (ruhig || !bereich.current) return;
    const lauf = animieren(bereich.current, { scale: [1, 1.4, 1] }, { duration: 0.35, ease: KURVE });
    return () => lauf.stop();
  }, [wert, ruhig, animieren, bereich]);
  return (
    <span ref={bereich} className="inline-flex">
      {children}
    </span>
  );
}

/**
 * Liste, deren Einträge sich per Ziehen umsortieren lassen (framer-motion
 * `Reorder`): Gezogen wird nur am Griff eines Eintrags (`SortierEintrag`), die
 * übrigen gleiten beiseite. `onSortiert` meldet die Reihenfolge schon während
 * des Ziehens – für die Anzeige; speichern sollte erst `onFertig` des
 * Eintrags beim Loslassen. Die Einträge dürfen in `AnimatePresence` stehen.
 */
export function SortierListe<T>({
  werte,
  onSortiert,
  className,
  children,
}: {
  werte: T[];
  onSortiert: (werte: T[]) => void;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Reorder.Group as="div" axis="y" values={werte} onReorder={onSortiert} className={className}>
      {children}
    </Reorder.Group>
  );
}

/**
 * Eintrag einer `SortierListe`. `children` erhält die Eigenschaften für den
 * Griff (an ein Element mit `touch-action: none` hängen) und ob gerade gezogen
 * wird. Ein- und ausgeblendet wird nur über die Deckkraft – die Lage gehört
 * während des Ziehens dem Zeiger.
 */
export function SortierEintrag<T>({
  wert,
  onFertig,
  children,
}: {
  wert: T;
  onFertig: () => void;
  children: (griff: { onPointerDown: (e: ReactPointerEvent) => void }, zieht: boolean) => ReactNode;
}) {
  const steuerung = useDragControls();
  const [zieht, setZieht] = useState(false);
  return (
    <Reorder.Item
      as="div"
      value={wert}
      dragListener={false}
      dragControls={steuerung}
      layout="position"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.2, ease: KURVE } }}
      transition={{ duration: 0.3, ease: KURVE, layout: FEDER_STRAFF }}
      onDragStart={() => setZieht(true)}
      onDragEnd={() => {
        setZieht(false);
        onFertig();
      }}
      style={{ position: 'relative', zIndex: zieht ? 5 : undefined }}
    >
      {children({ onPointerDown: (e) => steuerung.start(e) }, zieht)}
    </Reorder.Item>
  );
}
