/**
 * „Vor der Ausgabe prüfen“ – oben im Reiter „Pflichtenheft“ und im Dialog der
 * Ausgabe (`AusgabeDialog`). Die Punkte liefert allein `pflichtenheftPruefen`
 * (domain/pflichtenheft.ts); jede Zeile springt zur Stelle, an der man die
 * Angabe nachträgt (`onSpringen`). Ausgeben bleibt trotzdem möglich.
 *
 * Eine besetzte Funktion ohne Abschnitt (A-21) nimmt im Reiter „Einem
 * Abschnitt hinzufügen …“ gleich in einen Abschnitt „Ansprechpartner“ auf
 * (oder in einen neuen); im Dialog springt die Zeile dorthin. Verschwindet die
 * Zeile danach, bleibt der Fokus in der Liste (`fokusInListeHalten`) – ebenso
 * nach einem Sprung, der einen Dialog öffnet („Zu „Angemeldet als““): Ist die
 * Angabe eingetragen, fehlt beim Schließen der Knopf, an den der Dialog den
 * Fokus zurückgäbe.
 */
import { useRef, useState } from 'react';
import type { PruefPunkt, PruefZiel } from '../../../domain/pflichtenheft';
import { AufklappMenue } from '../../../../../shared/menue';
import { fokusInListeHalten } from '../../../../../shared/fokus';
import { Callout } from '../../../../../shared/ui';

/** So viele Zeilen zeigt die Liste, bevor sie „Alle … zeigen“ anbietet. */
const SICHTBAR = 6;

const SPRUNG: Record<PruefZiel['art'], string> = {
  stammdaten: 'Zu den Stammdaten',
  projektdaten: 'Zu den Projektdaten',
  funktionen: 'Zu den Funktionen',
  angemeldet: 'Zu „Angemeldet als“',
  deckblatt: 'Zum Deckblatt',
  abschnitt: 'Zum Kapitel',
  anlagen: 'Zu den Planläufen',
  plancodierung: 'Zur Plancodierung',
  codierungshinweis: 'Zur Plancodierung',
  gewerk: 'Zu den Gewerken',
  luecke: 'Zur Stelle',
};

/** Ein Abschnitt „Ansprechpartner“ als Ziel von „Einem Abschnitt hinzufügen …“. */
export interface ZuordnungsZiel {
  id: string;
  nummer: string;
  titel: string;
}

export function PruefListe({
  punkte,
  onSpringen,
  zuordnen,
  klasse,
}: {
  punkte: PruefPunkt[];
  onSpringen: (ziel: PruefZiel) => void;
  /** Nur im Reiter: Abschnitte „Ansprechpartner“ und das Aufnehmen einer Funktion (`abschnittId` null = neuer Abschnitt). */
  zuordnen?: { abschnitte: ZuordnungsZiel[]; aufnehmen: (name: string, abschnittId: string | null) => void };
  klasse?: string;
}) {
  const [alle, setAlle] = useState(false);
  if (punkte.length === 0) return null;
  // Eine einzelne weitere Zeile zeigt sie gleich mit, statt dafür einen Knopf anzubieten
  const sichtbar = alle || punkte.length <= SICHTBAR + 1 ? punkte : punkte.slice(0, SICHTBAR);
  return (
    <div className={klasse}>
      <Callout icon="!" ton="warn">
        <div className="phe-pruef-kopf">
          <strong>Vor der Ausgabe prüfen</strong>
          <span className="small muted">Ausgeben lässt sich trotzdem.</span>
        </div>
        <ul className="phe-pruef" data-fokus-liste>
          {sichtbar.map((p) => (
            <li key={p.schluessel} data-phe-luecke={p.ziel.art === 'luecke' ? p.ziel.name : undefined}>
              <span>{p.text}</span>{' '}
              {p.ziel.art === 'luecke' && zuordnen ? (
                <ZuordnenKnopf name={p.ziel.name} zuordnen={zuordnen} />
              ) : (
                <button
                  type="button"
                  className="link-btn phe-link phe-pruef-knopf"
                  onClick={(e) => {
                    fokusInListeHalten(e.currentTarget, '.phe-pruef-knopf');
                    onSpringen(p.ziel);
                  }}
                >
                  {SPRUNG[p.ziel.art]}
                </button>
              )}
            </li>
          ))}
        </ul>
        {punkte.length > SICHTBAR + 1 ? (
          <button type="button" className="link-btn phe-link" aria-expanded={alle} onClick={() => setAlle((a) => !a)}>
            {alle ? 'Weniger zeigen' : `Alle ${punkte.length} Punkte zeigen`}
          </button>
        ) : null}
      </Callout>
    </div>
  );
}

function ZuordnenKnopf({
  name,
  zuordnen,
}: {
  name: string;
  zuordnen: { abschnitte: ZuordnungsZiel[]; aufnehmen: (name: string, abschnittId: string | null) => void };
}) {
  const knopf = useRef<HTMLButtonElement>(null);
  const [offen, setOffen] = useState(false);
  const aufnehmen = (abschnittId: string | null) => {
    setOffen(false);
    // Die Zeile verschwindet – der Fokus geht an den nächsten Knopf der Liste
    fokusInListeHalten(knopf.current, '.phe-pruef-knopf');
    zuordnen.aufnehmen(name, abschnittId);
  };
  return (
    <>
      <button
        ref={knopf}
        type="button"
        className="link-btn phe-link phe-pruef-knopf"
        aria-haspopup="menu"
        aria-expanded={offen}
        onClick={() => setOffen((o) => !o)}
      >
        Einem Abschnitt hinzufügen …
      </button>
      {offen ? (
        <AufklappMenue
          anker={knopf}
          titel={`„${name}“ aufnehmen in`}
          eintraege={[
            ...zuordnen.abschnitte.map((a) => ({
              key: a.id,
              inhalt: (
                <span className="flex items-baseline gap-2">
                  <span className="num text-gedaempft">{a.nummer}</span>
                  {a.titel}
                </span>
              ),
              onWaehle: () => aufnehmen(a.id),
            })),
            { key: 'neu', inhalt: `Neuer Abschnitt „${name}“`, onWaehle: () => aufnehmen(null) },
          ]}
          onSchliessen={(fokusZurueck) => {
            setOffen(false);
            if (fokusZurueck) knopf.current?.focus();
          }}
        />
      ) : null}
    </>
  );
}
