/**
 * Bausteine des Reiters „Pflichtenheft“, die Seite und Assistent teilen:
 * verzögertes Speichern (`useEntwurf`, `EntwurfFeld`), die Sätze des
 * Änderungsindex (`SatzFeld`, `EntwurfSatz`), Text mit farbigen
 * Platzhaltern (`PlatzhalterText`, `usePlatzhalterBausteine`) samt Verweisen
 * auf Kapitel (grau, mit Nummer und Titel; „Kapitel …“ in der Leiste fügt
 * einen ein), Bildwahl und die Felder einer Unterschriftszeile.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  KAPITEL_ENTFALLEN,
  KAPITEL_PRAEFIX,
  PFLICHTENHEFT_GRUPPEN,
  PFLICHTENHEFT_PLATZHALTER,
  kapitelNummern,
  kapitelVerweise,
  type PflichtenheftPlatzhalterGruppe,
} from '../../../domain/pflichtenheft';
import type { Pflichtenheft, PflichtenheftArt, Unterschrift } from '../../../domain/types';
import { Icon } from '../../../../../shared/icons';
import { AufklappMenue } from '../../../../../shared/menue';
import { useToast } from '../../../../../shared/toast';
import {
  BausteinEditor,
  type BausteinEditorGriff,
  type BausteinTon,
  type BausteinVerzeichnis,
} from '../../../../../shared/bausteinEditor';
import { TextArea, TextInput, type TextInputProps } from '../../../../../shared/ui';

/* ------------------------------------------------------------------ */
/* Hilfen                                                              */
/* ------------------------------------------------------------------ */

/**
 * Eingabe mit verzögertem Speichern: Der Entwurf folgt jedem Tastendruck,
 * gespeichert wird nach einer kurzen Pause und spätestens beim Verlassen.
 * Ändert sich der gespeicherte Wert von außen, übernimmt ihn der Entwurf,
 * solange nichts ungespeichert ist.
 */
export function useEntwurf(wert: string, speichern: (v: string) => void, ms = 450): [string, (v: string) => void] {
  const [entwurf, setEntwurf] = useState(wert);
  const offen = useRef(false);
  const aktuell = useRef(wert);
  const speichernRef = useRef(speichern);
  speichernRef.current = speichern;
  useEffect(() => {
    if (!offen.current) {
      setEntwurf(wert);
      aktuell.current = wert;
    }
  }, [wert]);
  useEffect(() => {
    if (!offen.current) return;
    const t = setTimeout(() => {
      offen.current = false;
      speichernRef.current(aktuell.current);
    }, ms);
    return () => clearTimeout(t);
  }, [entwurf, ms]);
  useEffect(
    () => () => {
      if (offen.current) speichernRef.current(aktuell.current);
    },
    [],
  );
  return [
    entwurf,
    (v: string) => {
      offen.current = true;
      aktuell.current = v;
      setEntwurf(v);
    },
  ];
}

export const GRUPPEN_TON: Record<PflichtenheftPlatzhalterGruppe, BausteinTon> = {
  projekt: 'blau',
  station: 'gruen',
  auftraggeber: 'lila',
  anlagen: 'orange',
};

export const ART_LABEL: Record<PflichtenheftArt, string> = {
  text: 'Text',
  ansprechpartner: 'Ansprechpartner',
  plm: 'Planlaufmanagement',
  anlagen: 'Anlagenverzeichnis',
};

/** Ein Kapitel als Ziel eines Verweises. */
export interface KapitelZiel {
  schluessel: string;
  nummer: string;
  titel: string;
  ebene: 1 | 2;
}

/** Die Kapitel des Pflichtenhefts als Ziele für „Kapitel …“. */
export function kapitelZiele(ph: Pflichtenheft): KapitelZiel[] {
  const nummern = kapitelNummern(ph.abschnitte);
  return ph.abschnitte.map((a) => ({ schluessel: a.schluessel, nummer: nummern.get(a.id)!, titel: a.titel.trim() || 'Ohne Titel', ebene: a.ebene }));
}

/** Text mit farbigen Platzhaltern und der Leiste zum Einfügen; mit `kapitel` auch Verweise auf Kapitel. */
export function PlatzhalterText({
  wert,
  onChange,
  bausteine,
  label,
  zeilen = 6,
  einzeilig = false,
  leiste = true,
  kapitel,
}: {
  wert: string;
  onChange: (v: string) => void;
  bausteine: BausteinVerzeichnis;
  label: string;
  zeilen?: number;
  einzeilig?: boolean;
  leiste?: boolean;
  kapitel?: KapitelZiel[];
}) {
  const griff = useRef<BausteinEditorGriff>(null);
  const [entwurf, setEntwurf] = useEntwurf(wert, onChange);
  const verweisKnopf = useRef<HTMLButtonElement>(null);
  const [verweisMenue, setVerweisMenue] = useState(false);
  return (
    <div className="phe-text">
      <BausteinEditor
        griff={griff}
        wert={entwurf}
        onChange={setEntwurf}
        bausteine={bausteine}
        label={label}
        zeilen={zeilen}
        einzeilig={einzeilig}
        leer="Text eingeben …"
      />
      {leiste ? (
        <div className="phe-palette" role="group" aria-label={`Platzhalter in „${label}“ einfügen`}>
          {PFLICHTENHEFT_GRUPPEN.map((g) => (
            <div key={g.id} className="phe-palette-zeile">
              <span className="phe-palette-kat">{g.label}</span>
              <div className="row wrap" style={{ gap: 6 }}>
                {PFLICHTENHEFT_PLATZHALTER.filter((p) => p.gruppe === g.id).map((p) => (
                  <button
                    key={p.schluessel}
                    type="button"
                    className={`bst-knopf bst-ton-${GRUPPEN_TON[g.id]}`}
                    title={bausteine[p.schluessel]?.titel}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => griff.current?.einfuegen(p.schluessel)}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>
          ))}
          {kapitel && kapitel.length > 0 ? (
            <div className="phe-palette-zeile">
              <span className="phe-palette-kat">Verweis</span>
              <div className="row wrap" style={{ gap: 6 }}>
                <button
                  ref={verweisKnopf}
                  type="button"
                  className="bst-knopf bst-ton-grau"
                  aria-haspopup="menu"
                  aria-expanded={verweisMenue}
                  title="Verweis auf ein Kapitel einfügen – die Nummer passt sich an, wenn Kapitel verschoben, eingefügt oder entfernt werden"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => setVerweisMenue((o) => !o)}
                >
                  Kapitel …
                </button>
              </div>
              {verweisMenue ? (
                <AufklappMenue
                  anker={verweisKnopf}
                  titel="Verweis auf Kapitel"
                  eintraege={kapitel.map((k) => ({
                    key: k.schluessel,
                    inhalt: (
                      <span className={`flex items-baseline gap-2 ${k.ebene === 2 ? 'pl-4' : ''}`}>
                        <span className="num text-gedaempft">{k.nummer}</span>
                        {k.titel}
                      </span>
                    ),
                    onWaehle: () => {
                      setVerweisMenue(false);
                      griff.current?.einfuegen(`${KAPITEL_PRAEFIX}${k.schluessel}`);
                    },
                  }))}
                  onSchliessen={(fokusZurueck) => {
                    setVerweisMenue(false);
                    if (fokusZurueck) verweisKnopf.current?.focus();
                  }}
                />
              ) : null}
            </div>
          ) : null}
          <p className="small tertiary">Absätze durch eine Leerzeile trennen, **fett** mit zwei Sternchen.</p>
        </div>
      ) : null}
    </div>
  );
}

/** Eingabefeld mit verzögertem Speichern. */
export function EntwurfFeld({
  wert,
  onChange,
  ...rest
}: { wert: string; onChange: (v: string) => void } & Omit<TextInputProps, 'value' | 'onChange'>) {
  const [entwurf, setEntwurf] = useEntwurf(wert, onChange);
  return <TextInput value={entwurf} onChange={setEntwurf} {...rest} />;
}

type SatzFeldProps = { value: string; onChange: (v: string) => void; 'aria-label': string; 'aria-describedby'?: string };

/**
 * Ein Eintrag des Änderungsindex – ohne Zeilenumbruch, aber in einem Feld, das
 * mit ihm wächst (`.phe-aenderungen .textarea`): Wer eingetragen ist, steht
 * erst am Ende des Satzes und wäre in einem einzeiligen abgeschnitten.
 */
export function SatzFeld({ onChange, ...rest }: SatzFeldProps) {
  return (
    <TextArea
      rows={2}
      onChange={(v) => onChange(v.replace(/\s*\n\s*/g, ' '))}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.preventDefault();
      }}
      {...rest}
    />
  );
}

/** `SatzFeld` mit verzögertem Speichern. */
export function EntwurfSatz({ value, onChange, ...rest }: SatzFeldProps) {
  const [entwurf, setEntwurf] = useEntwurf(value, onChange);
  return <SatzFeld value={entwurf} onChange={setEntwurf} {...rest} />;
}

/** Verkleinert ein Bild auf höchstens 1600 px Breite (JPEG) – der Bestand liegt im localStorage. */
export function bildVerkleinern(datei: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const leser = new FileReader();
    leser.onerror = () => reject(new Error('Bild nicht lesbar'));
    leser.onload = () => {
      const bild = new Image();
      bild.onerror = () => reject(new Error('Bild nicht lesbar'));
      bild.onload = () => {
        const faktor = Math.min(1, 1600 / bild.width);
        const leinwand = document.createElement('canvas');
        leinwand.width = Math.round(bild.width * faktor);
        leinwand.height = Math.round(bild.height * faktor);
        const ctx = leinwand.getContext('2d');
        if (!ctx) return reject(new Error('Bild nicht lesbar'));
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, leinwand.width, leinwand.height);
        ctx.drawImage(bild, 0, 0, leinwand.width, leinwand.height);
        resolve(leinwand.toDataURL('image/jpeg', 0.8));
      };
      bild.src = String(leser.result);
    };
    leser.readAsDataURL(datei);
  });
}

/** Kürzt einen Titel für die Beschriftung eines Bausteins. */
const kurz = (titel: string) => (titel.length > 28 ? `${titel.slice(0, 27).trimEnd()}…` : titel);

/**
 * Platzhalter als farbige Bausteine; der Tooltip nennt den Wert im Projekt.
 * Verweise auf Kapitel stehen grau mit Nummer und Titel, ein Verweis auf ein
 * entfallenes Kapitel als „entfallenes Kapitel“ (gedruckt „?“).
 */
export function usePlatzhalterBausteine(werte: Record<string, string>, ph: Pflichtenheft | null): BausteinVerzeichnis {
  return useMemo(() => {
    const verzeichnis: BausteinVerzeichnis = Object.fromEntries(
      PFLICHTENHEFT_PLATZHALTER.map((p) => [
        p.schluessel,
        {
          label: p.label,
          ton: GRUPPEN_TON[p.gruppe],
          titel: `${p.beschreibung}\nIm Projekt: ${werte[p.schluessel]?.trim() ? werte[p.schluessel] : '(noch leer)'}`,
        },
      ]),
    );
    if (!ph) return verzeichnis;
    for (const k of kapitelZiele(ph)) {
      verzeichnis[`${KAPITEL_PRAEFIX}${k.schluessel}`] = {
        label: `${k.nummer} ${kurz(k.titel)}`,
        ton: 'grau',
        titel: `Verweis auf Kapitel ${k.nummer} „${k.titel}“ – gedruckt steht die Nummer; sie passt sich an, wenn Kapitel verschoben, eingefügt oder entfernt werden.`,
      };
    }
    const texte = [ph.titel, ph.deckblatt, ph.workflowHinweis, ...ph.abschnitte.map((a) => a.text)];
    for (const k of texte.flatMap(kapitelVerweise)) {
      verzeichnis[`${KAPITEL_PRAEFIX}${k}`] ??= {
        label: 'entfallenes Kapitel',
        ton: 'unbekannt',
        titel: `Das Kapitel, auf das hier verwiesen wird, gibt es nicht mehr – gedruckt steht „${KAPITEL_ENTFALLEN}“. Den Verweis entfernen oder ein anderes Kapitel wählen.`,
      };
    }
    return verzeichnis;
  }, [werte, ph]);
}

/** Bild für das Deckblatt wählen, ersetzen oder entfernen. */
export function BildWahl({ wert, onChange }: { wert: string; onChange: (url: string) => void }) {
  const toast = useToast();
  const datei = useRef<HTMLInputElement>(null);
  const waehlen = async (f: File | undefined) => {
    if (!f) return;
    try {
      onChange(await bildVerkleinern(f));
    } catch {
      toast('Das Bild ließ sich nicht lesen.');
    }
  };
  return (
    <div className="row wrap" style={{ gap: 12, alignItems: 'center' }}>
      {wert ? <img className="phe-bild" src={wert} alt="Bild auf dem Deckblatt" /> : null}
      <button type="button" className="btn btn-outline btn-sm" onClick={() => datei.current?.click()}>
        <Icon name="bild" size={13} /> {wert ? 'Bild ersetzen' : 'Bild wählen'}
      </button>
      {wert ? (
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => onChange('')}>
          Bild entfernen
        </button>
      ) : null}
      <input
        ref={datei}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          void waehlen(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
    </div>
  );
}

/**
 * Ort, Datum, Funktion (OE) und Name einer Unterschriftszeile; die Vorbelegung steht als
 * Vorschlag in Schriftfarbe im leeren Feld (`vorschlag`) – sie gilt, solange nichts eingetragen ist.
 */
export function UnterschriftFelder({
  label,
  wert,
  vorgabe,
  onChange,
  sofort = false,
}: {
  label: string;
  wert: Unterschrift;
  vorgabe: Unterschrift;
  onChange: (patch: Partial<Unterschrift>) => void;
  /**
   * Jede Eingabe gleich melden (Assistent: Dort geht sie nur in den Dialog, und wer ihn gleich danach schließt,
   * wird gefragt) – sonst mit `useEntwurf` verzögert, weil die Seite den ganzen Bestand speichert.
   */
  sofort?: boolean;
}) {
  const feld = (k: 'ort' | 'funktion' | 'name', bezeichnung: string) => {
    const rest = { vorschlag: vorgabe[k], placeholder: bezeichnung, 'aria-label': `${label}: ${bezeichnung}` };
    const aendern = (v: string) => onChange({ [k]: v });
    return sofort ? (
      <TextInput value={wert[k]} onChange={aendern} {...rest} />
    ) : (
      <EntwurfFeld wert={wert[k]} onChange={aendern} {...rest} />
    );
  };
  return (
    <div className="phe-unterschrift">
      <div className="phe-unterschrift-titel">{label}</div>
      <div className="phe-unterschrift-felder">
        {feld('ort', 'Ort')}
        <TextInput
          type="date"
          value={wert.datum ?? ''}
          onChange={(v) => onChange({ datum: v || null })}
          aria-label={`${label}: Datum`}
          title={!wert.datum && vorgabe.datum ? 'Leer: Datum der ersten Ausgabe' : undefined}
        />
        {feld('funktion', 'Funktion (OE)')}
        {feld('name', 'Name')}
      </div>
    </div>
  );
}
