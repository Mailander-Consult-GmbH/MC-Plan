/**
 * Eine leise Zeile in Übersicht und Fristenliste: Beide zeigen nur die
 * markierten Projekte. Ist in einem aktiven Projekt ohne Stern etwas
 * überfällig, sagt sie das – mit Zahl und Projektnummern und dem Weg zum Stern.
 * Ist dort nichts überfällig oder kein Projekt markiert (dann werden alle
 * gezeigt), steht nichts da: Wer Projekte bewusst nicht markiert, soll sie nur
 * lesen, wenn es etwas zu tun gibt. Gezählt wird in domain/markierung.ts.
 */
import { useMemo } from 'react';
import { useArchivierte } from '../../../gemeinsam/ProjektBereiche';
import { today } from '../../../shared/dates';
import { kurzeListe, ueberfaelligOhneStern } from '../domain/markierung';
import type { Route } from '../lib/router';
import { useStore } from '../store/store';
import { AmpelPunkt } from './common';

export function OhneSternHinweis({ navigate, className = '' }: { navigate: (r: Route) => void; className?: string }) {
  const { data } = useStore();
  const archiviert = useArchivierte('planlauf');
  // Was überfällig ist, hängt am Tag (useHeute, src/shared/tag.ts)
  const heute = today();
  const fehlend = useMemo(() => ueberfaelligOhneStern(data, archiviert), [data, archiviert, heute]);
  if (fehlend.length === 0) return null;
  const schritte = fehlend.reduce((n, f) => n + f.schritte, 0);
  const projekte = kurzeListe(fehlend.map((f) => f.project.nummer.trim() || f.project.name));
  return (
    <div className={`flex flex-wrap items-center gap-x-3 gap-y-1.5 ${className}`}>
      {/* Der Punkt steht im Textfluss – schmal stünde er sonst allein in einer Zeile */}
      <p className="small muted min-w-0">
        <span className="mr-2">
          <AmpelPunkt ampel="ueberfaellig" />
        </span>
        Nicht enthalten: {fehlend.length} {fehlend.length === 1 ? 'Projekt' : 'Projekte'} ohne Stern mit {schritte}{' '}
        {schritte === 1 ? 'überfälligen Schritt' : 'überfälligen Schritten'} ({projekte}).
      </p>
      <button type="button" className="btn btn-sm btn-outline" onClick={() => navigate({ view: 'projekte' })}>
        Projekte öffnen
      </button>
    </div>
  );
}
