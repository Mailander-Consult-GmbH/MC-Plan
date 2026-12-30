/**
 * Feld „Gewerk“ der Planliste – im Eintragsdialog, im Paketdialog und in der
 * Sammelaktion „Gewerk/Planungsphase …“: ein freies Feld mit den Gewerken des
 * Projekts als Vorschlagsliste (gewerkeFuerProjekt).
 *
 * Nennt die Eingabe ein Gewerk, das das Projekt nicht führt
 * (gewerkNichtInListe), steht darunter ein Hinweis mit der Folge und den
 * vorhandenen Gewerken – „Oberleitung“ statt „OLA“ fände sonst still keine
 * Funktionen. Er sperrt nichts und rät nichts: Ein neues Gewerk einzutragen
 * bleibt möglich.
 *
 * Er erscheint, sobald die Eingabe kein Anfang eines Gewerks des Projekts mehr
 * ist – also schon beim Tippen: Wer gleich danach auf den Hauptknopf klickt,
 * hat ihn gesehen, und der Dialog wächst, solange die Hände im Feld sind. Nur
 * solange sie noch ein Anfang ist („K“ auf dem Weg zu „KIB“, „PT“), wartet er,
 * bis die Eingabe ruht – sonst blitzte er bei jedem von Hand getippten Gewerk
 * auf. Ein vorhandener Wert zeigt ihn sofort. Steht er einmal da, bleibt er,
 * bis die Eingabe ein vorhandenes Gewerk nennt oder leer ist, und sein Text
 * nennt die Eingabe nicht: So ändert er sich beim Weitertippen nicht (keine
 * wechselnde Höhe, Vorleseprogramme sagen ihn einmal an). Er hängt bewusst
 * nicht am Verlassen des Felds: Erschiene er in dem Augenblick, verschöbe er,
 * was darunter steht, unter dem Mauszeiger – der Klick ginge daneben.
 */
import { useEffect, useId, useState } from 'react';
import { gewerkNichtInListe, gleichesGewerk } from '../domain/engine';
import { Icon } from '../../../shared/icons';

/** So lange muss eine Eingabe ruhen, die noch ein Anfang eines Gewerks ist, bevor der Hinweis erscheint (Millisekunden). */
const RUHE = 1000;

/** Was ein neues Gewerk für die Schritte heißt – nicht beim Planpaket (`ordnetNur`). */
const FOLGE =
  ' – für ein neues Gewerk gibt es noch keine Funktionen, Schritte bleiben ohne Person, soweit keine übergreifende Funktion besetzt ist';

/** So viele vorhandene Gewerke nennt der Hinweis höchstens – alle bietet die Vorschlagsliste des Felds. */
const HINWEIS_GRENZE = 12;

/** Kann aus der Eingabe beim Weitertippen noch ein Gewerk des Projekts werden („K“ → „KIB“)? */
function istAnfangEinesGewerks(gewerke: readonly string[], eingabe: string): boolean {
  const text = eingabe.trim();
  return gewerke.some((g) => gleichesGewerk(g.trim().slice(0, text.length), text));
}

/** „Vorhanden: EEA, KIB, …“ – über der Grenze die ersten und die Zahl der übrigen; ohne Gewerke nichts. */
function vorhandenText(gewerke: readonly string[]): string {
  if (gewerke.length === 0) return '';
  const weitere = gewerke.length - HINWEIS_GRENZE;
  const genannt = gewerke.slice(0, HINWEIS_GRENZE).join(', ');
  return ` Vorhanden: ${genannt}${weitere > 0 ? ` … und ${weitere} ${weitere === 1 ? 'weiteres' : 'weitere'}` : ''}.`;
}

export function GewerkFeld({
  gewerke,
  value,
  onChange,
  placeholder,
  ordnetNur = false,
}: {
  /** Gewerke des Projekts (`gewerkeFuerProjekt`) – Vorschlagsliste und Maßstab des Hinweises. */
  gewerke: readonly string[];
  value: string;
  onChange: (gewerk: string) => void;
  placeholder?: string;
  /**
   * Das Gewerk ordnet nur (Planpaket) und bestimmt keine Zuständigkeit: Der
   * Hinweis nennt dann die Folge für die Schritte nicht.
   */
  ordnetNur?: boolean;
}) {
  const listeId = useId();
  const hinweisId = useId();
  /** Die Eingabe ruht (oder der Hinweis stand schon) – erst dann gibt es ihn auch zum Anfang eines Gewerks. */
  const [ruht, setRuht] = useState(true);
  const sichtbar = gewerkNichtInListe(gewerke, value) && (ruht || !istAnfangEinesGewerks(gewerke, value));

  useEffect(() => {
    if (ruht) return;
    const warten = window.setTimeout(() => setRuht(true), RUHE);
    return () => window.clearTimeout(warten);
  }, [ruht, value]);

  return (
    <>
      <input
        className="input"
        list={listeId}
        value={value}
        onChange={(e) => {
          // Ein sichtbarer Hinweis bleibt stehen; ein neuer wartet, solange die Eingabe ein Anfang ist und nicht ruht
          setRuht(sichtbar);
          onChange(e.target.value);
        }}
        placeholder={placeholder}
        aria-describedby={sichtbar ? hinweisId : undefined}
      />
      <datalist id={listeId}>
        {gewerke.map((g) => (
          <option key={g} value={g} />
        ))}
      </datalist>
      {sichtbar ? (
        <div id={hinweisId} className="flex items-start gap-1.5 text-[11.5px] text-orange-text" role="status">
          <span className="mt-px">
            <Icon name="warnung" size={13} />
          </span>
          <span className="min-w-0 [overflow-wrap:anywhere]">
            {`Dieses Gewerk führt das Projekt nicht${ordnetNur ? '' : FOLGE}.${vorhandenText(gewerke)}`}
          </span>
        </div>
      ) : null}
    </>
  );
}
