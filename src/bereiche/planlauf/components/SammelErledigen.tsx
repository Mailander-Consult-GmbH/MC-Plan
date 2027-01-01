/**
 * Sammel-Erledigen („Schritte erledigen …“ im Reiter „Planläufe“ und in der
 * Fristenliste): schließt die anstehenden Schritte mehrerer Planläufe in einem
 * Zug ab – über `schritteAbschliessen` im Store, nacheinander auf dem jeweils
 * aktuellen Stand.
 *
 * Gemeinsam gelten Ist-Datum und Art (erledigt bzw. übersprungen). Kam etwas
 * an einem anderen Tag – etwa gesammelt nachgetragene Rückmeldungen –, hat jede
 * Zeile ihr eigenes Ist: Ohne Angabe folgt es dem gemeinsamen, ein anderes geht
 * vor und bleibt stehen, wenn sich das gemeinsame ändert (`istVon`). Solange das
 * Feld einer Zeile leer, halb getippt oder unmöglich ist (31.11.), fehlt ihr Ist,
 * und der Hauptknopf ist gesperrt; wer es ganz leert und verlässt, folgt wieder dem
 * gemeinsamen („Freigabe vom“ ebenso dem Ist der Zeile). Steht nur ein Schritt zur
 * Wahl, genügt das Feld oben. Je Lauf
 * stehen seine anstehenden Schritte zur Wahl – in parallelen Zweigen mehrere.
 * Mit `schritte` (Fristenliste) führt der Dialog nur die dort gewählten Schritte:
 * Was in einem Lauf parallel dazu ansteht, aber nicht gewählt wurde, steht nicht
 * zur Wahl und bleibt offen.
 * Gleichnamige Schritte lassen sich zusammen wählen und mit derselben Antwort
 * versehen; die Freigabe- bzw. Prüfbericht-Nr. wird je Zeile erfasst und lässt
 * sich auf alle gleichen Schritte übertragen, nicht aber das Ist. „Freigabe vom“ ist das
 * Datum auf der Freigabe (ohne Angabe das Ist der Zeile) und ändert keine Frist:
 * Weicht es vom Ist ab, sagt der Dialog es. Ein Ist vor dem Eingang ist nur
 * nach ausdrücklicher Bestätigung möglich – sie gilt für genau diese Zeilen mit
 * diesem Ist –, ein Ist nach heute gar nicht, wie beim einzelnen Erledigt-Haken
 * (ErledigenDialog). Was den Hauptknopf sperrt, steht neben ihm im Fuß
 * (`sperrText`), auch die Bestätigung – dort ist es bei jeder Länge der Liste zu
 * sehen. Die Vorschau rechnet den Abschluss auf dem aktuellen Stand durch („führt zurück zu …“, „schließt Planlauf ab“);
 * aus ihr nennt der Hauptknopf die Zahl der Schritte, die wirklich vermerkt
 * werden – ohne die ausgelassenen; wird keiner vermerkt, ist er gesperrt.
 * Danach meldet der Dialog das Ergebnis mit Zahlen und bietet den Dialog
 * „E-Mail senden“ an, wenn die E-Mail-Regeln der Workflows dafür E-Mails
 * vorsehen (domain/mailRegeln.ts). Wer vorher schließt, wird gefragt, wenn
 * Tage, Antworten oder Nummern eingetragen sind (Verwerfen.tsx) – nicht nach der
 * bloßen Auswahl der Schritte oder der Art.
 */
import { useMemo, useState, type FocusEvent } from 'react';
import { formatDate, today, type ISODate } from '../../../shared/dates';
import { verfolgen } from '../domain/ablauf';
import { braucheNachweis, nachweisVorbelegung } from '../domain/abschluss';
import { abschluesseAnwenden, type AbschlussErgebnis, type SchrittAbschluss } from '../domain/bestand';
import { istErsterSchritt } from '../domain/engine';
import { anstehendeSchritte } from '../domain/uebersicht';
import { NACHWEIS_LABEL, type ID, type PlanDocument, type PlanRun, type RunStep } from '../domain/types';
import { useStore } from '../store/store';
import { useToast } from '../../../shared/toast';
import { Callout, Field, Modal, Segmented, Select, TextInput } from '../../../shared/ui';
import { mailVorschlaege, type MailEreignis } from '../domain/mailRegeln';
import { NeuZustaendig, type Vorbereitet } from './NeuZustaendig';
import { vorEingangText } from './SchrittStatus';
import { jahrPlausibel } from './SollHinweise';
import { useAusgangsstand, useVerwerfenFrage } from './Verwerfen';
import './auswahl.css';

type Art = 'erledigt' | 'uebersprungen';

/** Ein anstehender Schritt eines gewählten Laufs. */
interface Zeile {
  /** `<runId>#<stepId>` */
  schluessel: string;
  run: PlanRun;
  doc: PlanDocument | undefined;
  step: RunStep;
}

/** „einem Schritt“ bzw. „3 Schritten“ – nach „bei“. */
const beiSchritten = (n: number) => (n === 1 ? 'einem Schritt' : `${n} Schritten`);

/** Zahlen des Ergebnisses. */
interface Zahlen {
  erledigt: number;
  ruecksprung: number;
  abgeschlossen: number;
  ausgelassen: number;
  neuAnstehend: number;
  /** Die Abschlüsse samt neu anstehenden Schritten – für den Dialog „E-Mail senden“. */
  ereignisse: MailEreignis[];
  art: Art;
  /** Ist-Daten der vermerkten Schritte, aufsteigend – der Dialog nennt den ersten und den letzten Tag. */
  istDaten: ISODate[];
}

export function SammelErledigen({
  runIds: gewaehlteLaeufe = [],
  schritte,
  hinweise = [],
  onErledigt,
  onClose,
}: {
  /** Die gewählten Planläufe (aus der Auswahl aufgelöst, ohne Dubletten). */
  runIds?: ID[];
  /**
   * Nur diese Schritte (Fristenliste) – was davon nicht mehr ansteht, entfällt;
   * die übrigen anstehenden Schritte ihrer Läufe bleiben außen vor.
   */
  schritte?: { runId: ID; stepId: ID }[];
  /** Hinweise zur Auflösung – etwa „wirkt auf den Planlauf von …“. */
  hinweise?: string[];
  /** Nach dem Abschließen, wenn mindestens ein Schritt vermerkt wurde – etwa, um die Auswahl der Liste aufzuheben. */
  onErledigt?: () => void;
  onClose: () => void;
}) {
  const { data, schritteAbschliessen } = useStore();
  const toast = useToast();
  const heute = today();
  /** Gemeinsames Ist – es gilt für jede Zeile ohne eigenes. */
  const [istDatum, setIstDatum] = useState<ISODate>(heute);
  /** Eigenes Ist je Schritt, wo es vom gemeinsamen abweicht; '' = im Feld der Zeile steht kein gültiges. */
  const [istDaten, setIstDaten] = useState<Record<string, string>>({});
  const [art, setArt] = useState<Art>('erledigt');
  /** Abgewählte Schritte – zunächst sind alle anstehenden gewählt. */
  const [aus, setAus] = useState<Set<string>>(() => new Set());
  /** Gewählte Antwort je Entscheidung (Antwort-ID). */
  const [antworten, setAntworten] = useState<Record<string, ID>>({});
  /** Hier eingetragene Freigabe- bzw. Prüfbericht-Nr. je Schritt – gelesen wird `nummerVon`. */
  const [nachweise, setNachweise] = useState<Record<string, string>>({});
  /**
   * Hier eingetragenes Freigabedatum je Schritt mit Freigabe-Nr. – null: wie das Ist, '': im Feld steht kein
   * gültiges; gelesen wird `freigabeVon`.
   */
  const [freigabeDaten, setFreigabeDaten] = useState<Record<string, string | null>>({});
  /** Bestätigtes Ist vor dem Eingang: genau diese Zeilen mit diesem Ist (`bestaetigung`). */
  const [bestaetigt, setBestaetigt] = useState<Set<string>>(() => new Set());
  const [ergebnis, setErgebnis] = useState<Zahlen | null>(null);
  const [neuOffen, setNeuOffen] = useState(false);
  // „E-Mail senden …“ lässt sich hier mehrmals öffnen: Was schon vorbereitet ist, bleibt über das Schließen hinweg stehen
  const mailStand = useState<Vorbereitet>({});

  // Läufe und Schritte frisch aus dem Bestand – mit `schritte` nur die dort gewählten
  const nurSchritte = schritte !== undefined;
  const gewaehlteSchritte = new Set((schritte ?? []).map((s) => `${s.runId}#${s.stepId}`));
  const runIds = nurSchritte ? [...new Set((schritte ?? []).map((s) => s.runId))] : gewaehlteLaeufe;
  const zeilen: Zeile[] = runIds.flatMap((id) => {
    const run = data.runs.find((r) => r.id === id);
    if (!run || run.status !== 'laufend') return [];
    const doc = data.documents.find((d) => d.id === run.documentId);
    return anstehendeSchritte(run)
      .map((step) => ({ schluessel: `${run.id}#${step.id}`, run, doc, step }))
      .filter((z) => !nurSchritte || gewaehlteSchritte.has(z.schluessel));
  });
  const laufIds = [...new Set(zeilen.map((z) => z.run.id))];

  const gewaehlt = (z: Zeile) => !aus.has(z.schluessel);
  /** Vorbelegte Antwort einer Entscheidung: die im Lauf gewählte, sonst die erste. */
  const vorbelegteAntwort = (z: Zeile): ID | null =>
    z.step.typ === 'entscheidung' ? (z.step.gewaehlteAntwortId ?? z.step.antworten[0]?.id ?? null) : null;
  /** Antwort einer Entscheidung: hier gewählt, sonst die vorbelegte. */
  const antwortVon = (z: Zeile): ID | null =>
    z.step.typ === 'entscheidung' ? (antworten[z.schluessel] ?? vorbelegteAntwort(z)) : null;
  /** Verlangt der Schritt beim Erledigen eine Freigabe- bzw. Prüfbericht-Nr.? */
  const nachweisNoetig = (z: Zeile) =>
    art === 'erledigt' && braucheNachweis({ ...z.step, gewaehlteAntwortId: antwortVon(z) }, 'erledigt');
  /** Nummer einer Zeile: die eingetragene, sonst die Vorbelegung (nach „Wieder öffnen“ als Korrektur steht sie am Schritt). */
  const nummerVon = (z: Zeile) => nachweise[z.schluessel] ?? nachweisVorbelegung(z.step).nummer;
  /** Hat die Zeile „Freigabe vom“? */
  const mitFreigabe = (z: Zeile) => nachweisNoetig(z) && z.step.nachweis === 'freigabe';
  /** Freigabedatum einer Zeile ebenso – null: wie das Ist. */
  const freigabeVon = (z: Zeile) => {
    const eigenes = freigabeDaten[z.schluessel];
    return eigenes === undefined ? nachweisVorbelegung(z.step).freigabeDatum || null : eigenes;
  };

  /** Steht nur ein Schritt zur Wahl, ist das gemeinsame Ist seines – ein Feld genügt. */
  const istJeZeile = zeilen.length > 1 || Object.keys(istDaten).length > 0;
  const eigenesIst = (z: Zeile) => istDaten[z.schluessel] !== undefined;
  /** Ist einer Zeile: das eigene, sonst das gemeinsame. */
  const istVon = (z: Zeile) => istDaten[z.schluessel] ?? istDatum;
  /** null oder gleich dem gemeinsamen heißt: keine eigene Angabe – die Zeile folgt dann wieder dem Feld oben. */
  const istSetzen = (z: Zeile, wert: string | null) =>
    setIstDaten(({ [z.schluessel]: _bisher, ...rest }) =>
      wert === null || (wert && wert === istDatum) ? rest : { ...rest, [z.schluessel]: wert },
    );
  const freigabeSetzen = (z: Zeile, wert: string | null) => setFreigabeDaten((alt) => ({ ...alt, [z.schluessel]: wert }));
  /**
   * Datumsfeld einer Zeile ohne gültiges Datum verlassen: Ganz geleert entfällt die eigene Angabe; halb getippt oder
   * unmöglich (`badInput` – auch dann meldet der Browser einen leeren Wert) bleibt es stehen und fehlt. Erst nach dem
   * Fokuswechsel, denn die Meldung an der Zeile kommt oder geht dabei: Entfällt etwas im Dialog, solange kein Feld den
   * Fokus hat, holt `Modal` ihn zu sich, und das angeklickte Feld bekäme ihn nicht.
   */
  const ohneDatumVerlassen = ({ currentTarget: f }: FocusEvent<HTMLInputElement>, setzen: (wert: string | null) => void) => {
    if (f.value) return;
    const wert = f.validity.badInput ? '' : null;
    setTimeout(() => setzen(wert));
  };
  const istVorEingang = (z: Zeile) =>
    Boolean(jahrPlausibel(istVon(z)) && z.step.eingangIst && istVon(z) < z.step.eingangIst);
  /** Am ersten Schritt im ersten Durchlauf ist der Eingang nur der geplante Beginn (wie `vorEingangText`). */
  const geplanterBeginn = (z: Zeile) => istErsterSchritt(z.step, verfolgen(z.run.steps));

  const eintraege: SchrittAbschluss[] = zeilen.filter(gewaehlt).map((z) => {
    // Nur, was die Zeile zeigt: Bei einer anderen Antwort bzw. „Übersprungen“ zählt eine vorher getippte Nummer nicht mit
    const nummer = nachweisNoetig(z) ? nummerVon(z).trim() : '';
    const freigabe = mitFreigabe(z) ? freigabeVon(z) : null;
    return {
      runId: z.run.id,
      stepId: z.step.id,
      status: art,
      istDatum: jahrPlausibel(istVon(z)) ? istVon(z) : undefined,
      nachweisNummer: nummer || undefined,
      antwortId: antwortVon(z) ?? undefined,
      // Gleich dem Ist heißt: keine eigene Angabe
      ...(freigabe && jahrPlausibel(freigabe) ? { freigabeDatum: freigabe !== istVon(z) ? freigabe : null } : {}),
    };
  });

  // Vorschau: derselbe Abschluss auf dem aktuellen Stand – nur gerechnet, nicht
  // gespeichert. Neu gerechnet wird nur, wenn sich Bestand oder Eingaben ändern
  // (die Liste entsteht bei jedem Rendern neu, darum über ihren Inhalt).
  const eintraegeText = JSON.stringify(eintraege);
  const vorschau = useMemo(() => {
    const karte = new Map<string, AbschlussErgebnis>();
    const liste = JSON.parse(eintraegeText) as SchrittAbschluss[];
    if (liste.length === 0) return karte;
    const { ergebnisse } = abschluesseAnwenden(data, liste, {
      zeitpunkt: new Date().toISOString(),
      bearbeiter: data.bearbeiter?.name ?? '',
      heute,
    });
    ergebnisse.forEach((e) => karte.set(`${e.runId}#${e.stepId}`, e));
    return karte;
  }, [data, eintraegeText, heute]);

  /** Vorschau-Text einer Zeile. */
  const vorschauText = (z: Zeile): { text: string; klasse: string } | null => {
    if (!gewaehlt(z)) return null;
    const e = vorschau.get(z.schluessel)?.ergebnis;
    if (e === undefined) return null;
    if (e === null) return { text: 'steht dann nicht mehr an – wird ausgelassen', klasse: 'pll-fehlt' };
    if (e.art === 'nachweis') return { text: `${NACHWEIS_LABEL[z.step.nachweis]} fehlt – wird ausgelassen`, klasse: 'pll-fehlt' };
    if (e.abgeschlossen) return { text: 'schließt den Planlauf ab', klasse: 'pll-vorschau' };
    if (e.ruecksprung) {
      const ziel = z.run.steps.find((s) => s.id === e.ruecksprung!.zielId);
      return { text: `führt zurück zu „${ziel?.name ?? 'früherem Schritt'}“`, klasse: 'pll-vorschau' };
    }
    return null;
  };

  // Gleichnamige Schritte – gemeinsam wählen, Antwort für alle setzen
  const namen = [...new Set(zeilen.map((z) => z.step.name))];
  const gruppen = namen.map((name) => {
    const glieder = zeilen.filter((z) => z.step.name === name);
    const texte = glieder[0].step.typ === 'entscheidung' ? [...new Set(glieder.flatMap((z) => z.step.antworten.map((a) => a.text)))] : [];
    const gewaehlteTexte = new Set(
      glieder.map((z) => z.step.antworten.find((a) => a.id === antwortVon(z))?.text ?? ''),
    );
    return {
      name,
      glieder,
      texte,
      antwortText: gewaehlteTexte.size === 1 ? [...gewaehlteTexte][0] : '',
      alle: glieder.every(gewaehlt),
      einige: glieder.some(gewaehlt),
    };
  });
  const mitGruppen = gruppen.some((g) => g.glieder.length > 1 || g.texte.length > 0);

  const schalten = (schluessel: string[], an: boolean) =>
    setAus((alt) => {
      const neu = new Set(alt);
      schluessel.forEach((k) => (an ? neu.delete(k) : neu.add(k)));
      return neu;
    });

  /** Setzt die Antwort mit diesem Text bei allen gleichnamigen Entscheidungen. */
  const antwortFuerAlle = (name: string, text: string) =>
    setAntworten((alt) => {
      const neu = { ...alt };
      for (const z of zeilen.filter((x) => x.step.name === name)) {
        const a = z.step.antworten.find((x) => x.text === text);
        if (a) neu[z.schluessel] = a.id;
      }
      return neu;
    });

  /** Überträgt die Nachweis-Nr. einer Zeile – samt dem gezeigten Freigabedatum, nicht ihr Ist – auf alle gleichnamigen Schritte. */
  const nachweisFuerAlle = (z: Zeile) => {
    const wert = nummerVon(z);
    const datum = freigabeVon(z) ?? istVon(z);
    const gleiche = zeilen.filter((y) => y.step.name === z.step.name);
    setNachweise((alt) => {
      const neu = { ...alt };
      for (const x of gleiche) neu[x.schluessel] = wert;
      return neu;
    });
    if (z.step.nachweis === 'freigabe') {
      setFreigabeDaten((alt) => {
        const neu = { ...alt };
        for (const x of gleiche) if (x.step.nachweis === 'freigabe') neu[x.schluessel] = datum === istVon(x) ? null : datum;
        return neu;
      });
    }
  };

  const aktiv = zeilen.filter(gewaehlt);
  /**
   * Was der Abschluss wirklich vermerkt – laut Vorschau, also ohne Schritte, denen die Nachweis-Nr. fehlt oder die
   * nach einem früheren Abschluss nicht mehr anstehen (dieselbe Zählung wie `erledigt` im Ergebnis).
   */
  const wirksam = aktiv.filter((z) => vorschau.get(z.schluessel)?.ergebnis?.art === 'aenderung');
  /** Zu bestätigen ist nur, was auch vermerkt wird. */
  const vorEingang = wirksam.filter(istVorEingang);
  const bestaetigung = (z: Zeile) => `${z.schluessel}@${istVon(z)}`;
  const alleBestaetigt = vorEingang.every((z) => bestaetigt.has(bestaetigung(z)));
  const ersteVorBeginn = vorEingang.filter(geplanterBeginn).length;
  // Was am gemeinsamen Feld liegt, zählt nur, solange eine Zeile ihm folgt
  const gemeinsamesGilt = aktiv.length === 0 || aktiv.some((z) => !eigenesIst(z));
  const mitAnderemIst = aktiv.filter((z) => istVon(z) !== istDatum).length;
  const eigenesFehlt = aktiv.filter((z) => eigenesIst(z) && !jahrPlausibel(istVon(z)));
  /** Ist nach heute – gesperrt wie beim einzelnen Haken; `max` am Feld hält nur den Kalender zurück, nicht das Tippen. */
  const eigenesKuenftig = aktiv.filter((z) => eigenesIst(z) && istVon(z) > heute);
  const ohneNachweis = aktiv.filter((z) => nachweisNoetig(z) && !nummerVon(z).trim());
  const freigabeFehlt = aktiv.filter((z) => mitFreigabe(z) && !jahrPlausibel(freigabeVon(z) ?? heute));
  const freigabeKuenftig = aktiv.filter((z) => mitFreigabe(z) && (freigabeVon(z) ?? '') > heute);
  const freigabeAbweichend = eintraege.filter((e) => e.freigabeDatum && e.istDatum).length;
  /** Was den Hauptknopf sperrt, bis es berichtigt ist: das Erste davon – neben ihm im Fuß. */
  const sperrText =
    gemeinsamesGilt && !jahrPlausibel(istDatum)
      ? 'Bitte das Ist-Datum angeben.'
      : gemeinsamesGilt && istDatum > heute
        ? 'Das Ist-Datum darf nicht in der Zukunft liegen.'
        : eigenesFehlt.length > 0
          ? `Bei ${beiSchritten(eigenesFehlt.length)} fehlt ein gültiges Ist.`
          : eigenesKuenftig.length > 0
            ? `Bei ${beiSchritten(eigenesKuenftig.length)} liegt das Ist in der Zukunft.`
            : freigabeFehlt.length > 0
              ? `Bei ${beiSchritten(freigabeFehlt.length)} fehlt ein gültiges Freigabedatum.`
              : freigabeKuenftig.length > 0
                ? `Bei ${beiSchritten(freigabeKuenftig.length)} liegt das Freigabedatum in der Zukunft.`
                : '';
  const sperre = wirksam.length === 0 || sperrText !== '' || !alleBestaetigt;

  // Gefragt wird nach Eingetragenem – Auswahl und Art sind mit einem Klick wiederholt
  const { geaendert: gemeinsamesGeaendert } = useAusgangsstand(istDatum);
  const verwerfen = useVerwerfenFrage({
    geaendert:
      !ergebnis &&
      (gemeinsamesGeaendert ||
        zeilen.some(
          (z) =>
            eigenesIst(z) ||
            antwortVon(z) !== vorbelegteAntwort(z) ||
            // Was vom letzten Abschluss vorbelegt ist, hat hier niemand eingetragen
            nummerVon(z).trim() !== nachweisVorbelegung(z.step).nummer ||
            (freigabeVon(z) ?? istVon(z)) !== (nachweisVorbelegung(z.step).freigabeDatum || istVon(z)),
        )),
    text: 'Die Angaben zu diesen Schritten gehen verloren.',
    onClose,
  });

  const ausfuehren = () => {
    if (sperre) return;
    const ergebnisse = schritteAbschliessen(eintraege);
    const zahlen: Zahlen = { erledigt: 0, ruecksprung: 0, abgeschlossen: 0, ausgelassen: 0, neuAnstehend: 0, ereignisse: [], art, istDaten: [] };
    for (const { runId, stepId, ergebnis: e } of ergebnisse) {
      if (!e || e.art !== 'aenderung') {
        zahlen.ausgelassen += 1;
        continue;
      }
      zahlen.erledigt += 1;
      if (e.ruecksprung) zahlen.ruecksprung += 1;
      if (e.abgeschlossen) zahlen.abgeschlossen += 1;
      zahlen.neuAnstehend += e.naechste.length;
      const eintrag = eintraege.find((x) => x.runId === runId && x.stepId === stepId);
      if (eintrag?.istDatum) zahlen.istDaten.push(eintrag.istDatum);
      zahlen.ereignisse.push({
        runId,
        stepId,
        status: art,
        antwortId: eintrag?.antwortId ?? null,
        neu: e.naechste.map((s) => s.id),
      });
    }
    zahlen.istDaten.sort();
    setErgebnis(zahlen);
    if (zahlen.erledigt > 0) onErledigt?.();
    toast(
      `${zahlen.erledigt} ${zahlen.erledigt === 1 ? 'Schritt' : 'Schritte'} ${
        art === 'erledigt' ? 'erledigt' : 'übersprungen'
      }${zahlen.ausgelassen ? `, ${zahlen.ausgelassen} ausgelassen` : ''}.`,
    );
  };

  /** Kopfzeile: was der Dialog führt – die anstehenden Schritte der Läufe bzw. die gewählten (`schritte`). */
  const schritteText = nurSchritte
    ? zeilen.length === 1
      ? 'gewählter Schritt'
      : 'gewählte Schritte'
    : zeilen.length === 1
      ? 'anstehender Schritt'
      : 'anstehende Schritte';

  if (ergebnis && neuOffen) {
    return <NeuZustaendig ereignisse={ergebnis.ereignisse} stand={mailStand} onClose={() => setNeuOffen(false)} />;
  }

  if (ergebnis) {
    // E-Mails, die die Workflows nach diesen Abschlüssen vorsehen (frisch aus dem Bestand)
    const vorgesehen = mailVorschlaege(data, ergebnis.ereignisse).length;
    const istTage = [...new Set([ergebnis.istDaten[0], ergebnis.istDaten[ergebnis.istDaten.length - 1]])].filter(Boolean);
    const kachel = (wert: number, text: string) => (
      <div className="pll-zahl">
        <b>{wert}</b>
        <span>{text}</span>
      </div>
    );
    return (
      <Modal
        titel={ergebnis.art === 'erledigt' ? 'Schritte erledigt' : 'Schritte übersprungen'}
        sub={istTage.length > 0 ? `Ist-Datum ${istTage.map((d) => formatDate(d)).join(' bis ')}` : undefined}
        onClose={onClose}
        // „E-Mail senden …“ gibt es danach nicht mehr – ein Klick daneben nimmt es nicht weg
        klickDanebenSchliesst={vorgesehen === 0}
        footer={
          <>
            {vorgesehen > 0 ? (
              <button type="button" className="btn btn-outline" onClick={() => setNeuOffen(true)}>
                E-Mail senden …
              </button>
            ) : null}
            <button type="button" className="btn btn-primary" onClick={onClose}>
              Schließen
            </button>
          </>
        }
      >
        <div className="stack" style={{ gap: 14 }}>
          <div className="pll-zahlen">
            {kachel(ergebnis.erledigt, ergebnis.art === 'erledigt' ? 'erledigt' : 'übersprungen')}
            {kachel(ergebnis.ruecksprung, ergebnis.ruecksprung === 1 ? 'Rücksprung' : 'Rücksprünge')}
            {kachel(ergebnis.abgeschlossen, ergebnis.abgeschlossen === 1 ? 'Planlauf abgeschlossen' : 'Planläufe abgeschlossen')}
            {kachel(ergebnis.ausgelassen, 'ausgelassen')}
          </div>
          {ergebnis.neuAnstehend > 0 ? (
            <p className="small muted">
              {ergebnis.neuAnstehend === 1 ? 'Ein Schritt steht' : `${ergebnis.neuAnstehend} Schritte stehen`} jetzt neu an.
            </p>
          ) : null}
          {vorgesehen > 0 ? (
            <p className="small muted">
              {vorgesehen === 1 ? 'Der Workflow sieht dazu eine E-Mail vor' : `Die Workflows sehen dazu ${vorgesehen} E-Mails vor`} –
              vorzubereiten unter „E-Mail senden …“.
            </p>
          ) : null}
          {ergebnis.ausgelassen > 0 ? (
            <Callout ton="warn" icon="!">
              Ausgelassen wurden Schritte ohne erforderliche Nachweis-Nr. und Schritte, die nach einem vorherigen Abschluss
              nicht mehr anstanden. Sie bleiben unverändert.
            </Callout>
          ) : null}
        </div>
      </Modal>
    );
  }

  return (
    <Modal
      titel="Schritte erledigen"
      sub={`${laufIds.length} ${laufIds.length === 1 ? 'Planlauf' : 'Planläufe'} · ${zeilen.length} ${schritteText}`}
      wide
      onClose={verwerfen.schliessen}
      // Ein Klick daneben verwirft Auswahl, Antworten und Nachweise nicht
      klickDanebenSchliesst={false}
      footer={
        <>
          {sperrText ? (
            <span className="pll-fehlt pll-sperrgrund">{sperrText}</span>
          ) : vorEingang.length > 0 ? (
            <label className="checkbox pll-sperrgrund">
              <input
                type="checkbox"
                checked={alleBestaetigt}
                onChange={(e) => setBestaetigt(new Set(e.target.checked ? [...bestaetigt, ...vorEingang.map(bestaetigung)] : []))}
              />
              Ist-Datum vor dem{' '}
              {ersteVorBeginn === 0
                ? 'Eingang'
                : ersteVorBeginn === vorEingang.length
                  ? 'geplanten Beginn'
                  : 'Eingang bzw. dem geplanten Beginn'}{' '}
              bei {beiSchritten(vorEingang.length)} bestätigen
            </label>
          ) : null}
          <button type="button" className="btn" onClick={verwerfen.schliessen}>
            Abbrechen
          </button>
          {/* Gesperrt nimmt er keinen Klick an: Füllt sich beim Drücken erst ein geleertes Feld, gilt der nächste */}
          <button type="button" className="btn btn-primary disabled:pointer-events-none" onClick={ausfuehren} disabled={sperre}>
            {wirksam.length === 1 ? '1 Schritt' : `${wirksam.length} Schritte`} {art === 'erledigt' ? 'erledigen' : 'überspringen'}
          </button>
        </>
      }
    >
      <div className="stack" style={{ gap: 14 }}>
        {hinweise.length > 0 ? (
          <div className="pll-hinweise">
            {hinweise.map((h) => (
              <Callout key={h}>{h}</Callout>
            ))}
          </div>
        ) : null}

        <div className="pll-kopf">
          <Field label={istJeZeile ? 'Ist-Datum für alle' : 'Ist-Datum'}>
            <TextInput
              type="date"
              value={istDatum}
              onChange={setIstDatum}
              max={heute}
              aria-label={istJeZeile ? 'Ist-Datum für alle' : 'Ist-Datum'}
            />
          </Field>
          <Field label="Vermerken als">
            <Segmented<Art>
              value={art}
              onChange={setArt}
              options={[
                { value: 'erledigt', label: 'Erledigt' },
                { value: 'uebersprungen', label: 'Übersprungen' },
              ]}
            />
          </Field>
          {istJeZeile ? (
            <p className="pll-kopf-hinweis">
              Ein anderes Ist in der Zeile geht vor{mitAnderemIst > 0 ? ` – zurzeit bei ${beiSchritten(mitAnderemIst)}` : ''}.
            </p>
          ) : null}
        </div>

        {zeilen.length === 0 ? (
          <Callout ton="warn" icon="!">
            {nurSchritte ? 'Von den gewählten Schritten steht keiner mehr an.' : 'In den gewählten Planläufen steht kein Schritt an.'}
          </Callout>
        ) : (
          <>
            {mitGruppen ? (
              <div>
                <div className="small muted" style={{ marginBottom: 6 }}>
                  Gleiche Schritte gemeinsam wählen bzw. beantworten
                </div>
                <div className="pll-gruppen">
                  {gruppen.map((g) => (
                    <div key={g.name} className="pll-gruppe">
                      <label className="pll-gruppe-name">
                        <input
                          type="checkbox"
                          className="pll-kaestchen"
                          checked={g.alle}
                          ref={(el) => {
                            if (el) el.indeterminate = g.einige && !g.alle;
                          }}
                          onChange={() => schalten(g.glieder.map((z) => z.schluessel), !g.alle)}
                        />
                        <span style={{ minWidth: 0 }}>
                          <strong>{g.name}</strong>
                          <span className="small tertiary"> · {g.glieder.length}×</span>
                        </span>
                      </label>
                      {g.texte.length > 0 ? (
                        <Select
                          value={g.antwortText}
                          onChange={(text) => text && antwortFuerAlle(g.name, text)}
                          placeholder={g.antwortText ? undefined : '– unterschiedlich –'}
                          options={g.texte.map((t) => ({ value: t, label: `Antwort: ${t}` }))}
                        />
                      ) : null}
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            <div className="pll-laeufe">
              {laufIds.map((runId) => {
                const eigene = zeilen.filter((z) => z.run.id === runId);
                const { run, doc } = eigene[0];
                // Mit `schritte`: Was im Lauf parallel dazu ansteht, aber nicht gewählt wurde, bleibt offen – der Kopf sagt es
                const anstehend = nurSchritte ? anstehendeSchritte(run).length : eigene.length;
                return (
                  <div key={runId} className="pll-lauf">
                    <div className="pll-lauf-kopf">
                      {doc?.nummer ? <span className="num">{doc.nummer} </span> : null}
                      <strong>{doc?.titel ?? run.name}</strong>
                      {anstehend > eigene.length ? (
                        <span className="tertiary">
                          {' '}
                          · {eigene.length} von {anstehend} parallelen Schritten gewählt
                        </span>
                      ) : eigene.length > 1 ? (
                        <span className="tertiary"> · {eigene.length} Schritte parallel</span>
                      ) : null}
                    </div>
                    {eigene.map((z) => {
                      const an = gewaehlt(z);
                      const kontakt = data.contacts.find((c) => c.id === z.step.contactId);
                      const meldung = vorschauText(z);
                      const mitEntscheidung = z.step.typ === 'entscheidung';
                      // Der Grund steht auch an der Zeile, wenn er an ihren Feldern liegt
                      const fehler = [
                        eigenesFehlt.includes(z) ? 'Gültiges Ist fehlt' : '',
                        eigenesKuenftig.includes(z) ? 'Ist liegt in der Zukunft' : '',
                        freigabeFehlt.includes(z) ? 'Gültiges Freigabedatum fehlt' : '',
                        freigabeKuenftig.includes(z) ? 'Freigabedatum liegt in der Zukunft' : '',
                      ].filter(Boolean);
                      return (
                        <div key={z.schluessel} className={`pll-schritt ${an ? '' : 'pll-aus'}`}>
                          <label className="pll-schritt-info">
                            <input
                              type="checkbox"
                              className="pll-kaestchen"
                              checked={an}
                              onChange={() => schalten([z.schluessel], !an)}
                            />
                            <span style={{ minWidth: 0 }}>
                              <div>{z.step.name}</div>
                              <span className="small tertiary">
                                {z.step.roleName || 'ohne Funktion'}
                                {kontakt ? ` · ${kontakt.vorname} ${kontakt.nachname}` : ''} ·{' '}
                                {geplanterBeginn(z) ? 'geplanter Beginn' : 'Eingang'}{' '}
                                {formatDate(z.step.eingangIst ?? z.step.eingangDatum)} · Soll {formatDate(z.step.sollDatum)}
                              </span>
                            </span>
                          </label>
                          {an && (mitEntscheidung || istJeZeile) ? (
                            <div className="pll-schritt-felder">
                              {mitEntscheidung ? (
                                <Select
                                  value={antwortVon(z) ?? ''}
                                  onChange={(id) => setAntworten((alt) => ({ ...alt, [z.schluessel]: id }))}
                                  options={z.step.antworten.map((a) => ({ value: a.id, label: `Antwort: ${a.text}` }))}
                                />
                              ) : null}
                              {istJeZeile ? (
                                <label className="pll-feld">
                                  <span>Ist</span>
                                  <TextInput
                                    type="date"
                                    value={istVon(z)}
                                    max={heute}
                                    onChange={(v) => istSetzen(z, v)}
                                    onBlur={(e) => ohneDatumVerlassen(e, (wert) => istSetzen(z, wert))}
                                    title="Tag der Erledigung – ohne eigene Angabe das Ist-Datum für alle"
                                  />
                                </label>
                              ) : null}
                            </div>
                          ) : null}
                          {an && nachweisNoetig(z) ? (
                            // Eigene Zeile: „Freigabe vom“ steht bei der Freigabe-Nr., nicht neben dem Ist
                            <div className="pll-schritt-felder pll-schritt-nachweis">
                              <TextInput
                                value={nummerVon(z)}
                                onChange={(v) => setNachweise((alt) => ({ ...alt, [z.schluessel]: v }))}
                                placeholder={NACHWEIS_LABEL[z.step.nachweis]}
                                aria-label={NACHWEIS_LABEL[z.step.nachweis]}
                                // Solange die vorbelegte Nummer dasteht: markiert – lostippen ersetzt sie
                                onFocus={(e) => nummerVon(z) === nachweisVorbelegung(z.step).nummer && e.currentTarget.select()}
                              />
                              {z.step.nachweis === 'freigabe' ? (
                                // Leer zeigt das Feld das Ist der Zeile – ohne Wirkung auf den Ablauf
                                <label className="pll-feld">
                                  <span>Freigabe vom</span>
                                  <TextInput
                                    type="date"
                                    value={freigabeVon(z) ?? istVon(z)}
                                    max={heute}
                                    onChange={(v) => freigabeSetzen(z, v)}
                                    onBlur={(e) => ohneDatumVerlassen(e, (wert) => freigabeSetzen(z, wert))}
                                    title="Datum auf der Freigabe – ohne Angabe das Ist; ändert nichts am Ablauf"
                                  />
                                </label>
                              ) : null}
                              {zeilen.filter((x) => x.step.name === z.step.name).length > 1 ? (
                                <button
                                  type="button"
                                  className="btn btn-sm btn-ghost"
                                  disabled={!nummerVon(z).trim() || (mitFreigabe(z) && !jahrPlausibel(freigabeVon(z) ?? istVon(z)))}
                                  onClick={() => nachweisFuerAlle(z)}
                                  title={`Diese ${NACHWEIS_LABEL[z.step.nachweis]}${
                                    z.step.nachweis === 'freigabe' ? ' samt Freigabedatum' : ''
                                  } bei allen Schritten „${z.step.name}“ eintragen`}
                                >
                                  für alle gleichen Schritte
                                </button>
                              ) : null}
                            </div>
                          ) : null}
                          {an && (fehler.length > 0 || istVorEingang(z) || meldung) ? (
                            <div className="pll-schritt-meldungen">
                              {fehler.map((f) => (
                                <span key={f} className="pll-fehlt">
                                  {f}
                                </span>
                              ))}
                              {istVorEingang(z) ? (
                                <span className="pll-warnung">Ist liegt {vorEingangText(z.run, z.step)}</span>
                              ) : null}
                              {meldung ? <span className={meldung.klasse}>{meldung.text}</span> : null}
                            </div>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>

            {ohneNachweis.length > 0 ? (
              <span className="pll-fehlt">
                Bei {ohneNachweis.length === 1 ? 'einem Schritt fehlt' : `${ohneNachweis.length} Schritten fehlt`} die
                Nachweis-Nr. – {ohneNachweis.length === 1 ? 'er wird' : 'sie werden'} ausgelassen.
              </span>
            ) : null}
            {freigabeKuenftig.length === 0 && freigabeAbweichend > 0 ? (
              <span className="pll-vorschau">
                Bei {beiSchritten(freigabeAbweichend)} weicht das Freigabedatum vom Ist ab – die Fristen danach zählen ab dem Ist.
              </span>
            ) : null}
          </>
        )}
      </div>
      {verwerfen.frage}
    </Modal>
  );
}
