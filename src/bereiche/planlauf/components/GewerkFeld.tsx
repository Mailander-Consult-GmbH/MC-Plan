/**
 * Feld „Gewerk“ der Planliste – im Eintragsdialog, im Paketdialog und in der
 * Sammelaktion „Gewerk/Planungsphase …“: ein freies Feld mit den Gewerken des
 * Projekts als Vorschlagsliste (gewerkeFuerProjekt).
 *
 * Nennt die Eingabe ein Gewerk, das das Projekt nicht führt
 * (gewerkNichtInListe), steht darunter ein Hinweis mit den vorhandenen
 * Gewerken – „Oberleitung“ statt „OLA“ fände sonst still keine Funktionen. Er
 * sperrt nichts und rät nichts: Ein neues Gewerk einzutragen bleibt möglich.
 *
 * Ein vorhandener Wert zeigt den Hinweis sofort. Beim Tippen erscheint er erst,
 * wenn die Eingabe kurz ruht – sonst blitzte er bei jedem von Hand getippten
 * Gewerk auf („KI“ auf dem Weg zu „KIB“). Steht er einmal da, bleibt er, bis
 * die Eingabe ein vorhandenes Gewerk nennt oder leer ist. Er hängt bewusst
 * nicht am Verlassen des Felds: Erschiene er in dem Augenblick, verschöbe er,
 * was darunter steht, unter dem Mauszeiger – der Klick ginge daneben.
 */
import { useEffect, useId, useState } from 'react';
import { gewerkNichtInListe } from '../domain/engine';
import { Icon } from '../../../shared/icons';

/** So lange muss die Eingabe ruhen, bevor der Hinweis erscheint (Millisekunden). */
const RUHE = 700;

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
  /** Der Hinweis darf erscheinen – nach einem Tastendruck erst wieder, wenn die Eingabe ruht. */
  const [zeigen, setZeigen] = useState(true);
  const sichtbar = zeigen && gewerkNichtInListe(gewerke, value);

  useEffect(() => {
    if (zeigen) return;
    const warten = window.setTimeout(() => setZeigen(true), RUHE);
    return () => window.clearTimeout(warten);
  }, [zeigen, value]);

  return (
    <>
      <input
        className="input"
        list={listeId}
        value={value}
        onChange={(e) => {
          // Ein sichtbarer Hinweis bleibt stehen, ein neuer wartet, bis die Eingabe ruht
          setZeigen(sichtbar);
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
            Das Projekt kennt kein Gewerk „{value.trim()}“{gewerke.length > 0 ? ` – vorhanden: ${gewerke.join(', ')}` : ''}.
            {ordnetNur
              ? null
              : ' Für ein neues Gewerk gibt es noch keine Funktionen: Schritte bleiben ohne Person, soweit keine übergreifende Funktion besetzt ist.'}
          </span>
        </div>
      ) : null}
    </>
  );
}
