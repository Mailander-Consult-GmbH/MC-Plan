/**
 * Einlesen von Plänen, Planpaketen und Planverzeichnissen aus einer Excel-Datei
 * (.xlsx) oder Textliste (.csv) – auch einer fortgeschriebenen Planliste.
 *
 * Abgleich: Jede Zeile wird über die Codierung mit dem Bestand verglichen
 * (`zeileAbgleichen` in domain/planlisteImport.ts) – „neu“, „ändert“ (Titel,
 * Gewerk, Planungsphase, Eingang Soll …), „neuer Index“ bzw. „neue Ausgabe“
 * (neuer Planlauf über `neuerIndexStarten`, mit dem Eingang Soll der Zeile)
 * oder „unverändert“. Führt die Liste den Index am Ende der Plancodierung mit
 * („ST-101_a“, dann „ST-101_b“), erkennt `indexAmEnde` den Plan wieder, und die
 * Codierung ändert sich mit dem Index; ist das nur zu vermuten, bleibt die Zeile
 * „neu“ und ein Hinweis sagt es. Ein Kästchen je Zeile entscheidet, was übernommen wird;
 * vorgewählt sind Neues und Änderungen, nicht ein älterer Stand (ein Index
 * früherer Planläufe oder ein niedrigerer als in KaPlan) und keine neue Zeile,
 * die vermutlich kein Plan ist (siehe Prüfungen). Der erste Index eines Plans,
 * der noch nicht eingegangen ist, zählt als Änderung („ändert – Index: ohne → a“,
 * `indexNachtragbar`): Der Planlauf läuft weiter. Wurde der Planlauf
 * eines Eintrags ersatzlos abgebrochen und nennt die Zeile einen neuen Index,
 * startet ein neuer Planlauf – abwählbar, dann gilt nur der Index. Ein nur
 * anders geschriebener Index („1“ statt „01“, `gleicherIndexStand`) ändert
 * nichts: Die Spalte „Abgleich“ nennt gedämpft beide Schreibweisen; ist es nur
 * vermutlich derselbe („A“ und „a“), steht es dazu einmal über der Tabelle.
 * „entfällt“ statt eines Index oder als Eingang Soll (`entfaellt`) wird nicht
 * übernommen und die Zeile nicht vorgewählt. Die Vorschau sagt auch, was ein neuer Index
 * kostet – Planläufe mit erledigten Schritten, die er abbricht –, und wie viele
 * mitlaufende Pläne mit ihrem Verzeichnis ein neues Eingang Soll bekommen
 * (`mitgehend`; nicht die, deren Datum in der Datei steht, `eigenesEingangSoll`).
 * Eine Codierung, die die Datei mehrfach nennt, wird nur einmal übernommen – aus der
 * Zeile mit dem höchsten Index (`geltendeZeile`; lassen sich die Indizes nicht
 * vergleichen, aus der ersten; eine Zeile mit „entfällt“ gilt nur, wenn es keine
 * andere gibt); nichts wird doppelt angelegt. Dasselbe gilt für eine Liste, die alle
 * Stände eines Plans mit dem Index am Ende der Codierung führt – dort ist ein früherer
 * Stand nichts Auffälliges und trägt keinen Hinweis, sobald KaPlan den Plan führt.
 *
 * Die Vorschau folgt dem Bestand: Sie wird aus der gelesenen Tabelle und dem
 * aktuellen Stand gerechnet (`auswertung`), auch wenn ein anderes Fenster ihn
 * ändert, während der Dialog offen ist – sonst legte „übernehmen“ an, was es
 * inzwischen gibt. Festgehalten ist nur, was jemand von Hand gewählt hat, je
 * Stelle in der Vorschau: die Haken, die von der Vorwahl abweichen (`vonHand`),
 * und „Neuen Planlauf starten“ (`ohneNeustart`).
 *
 * Was die Datei nicht nennt: Pläne und Planverzeichnisse mit laufendem Planlauf,
 * die in der Liste fehlen, obwohl sie zu ihr gehören (`nichtInDerDatei`), und
 * die, die sie mit „entfällt“ nennt, stehen über der Tabelle und in der
 * Abschlussmeldung. KaPlan bricht ihre Planläufe nicht ab und wählt nichts vor –
 * abgebrochen wird in der Planliste über „Planläufe abbrechen …“. Wählt jemand
 * eine Zeile mit „entfällt“ und neuem Index von Hand, steht ihr Plan dort nicht
 * mehr: Der neue Index ersetzt den Planlauf.
 *
 * Gewerk: Nennt eine neue Zeile keines, steht neben dem Workflow das Feld
 * „Gewerk für Einträge ohne Angabe“. Vorgewählt ist es nur, wenn die Datei
 * selbst es verrät (`gewerkDerDatei`). Welches Gewerk eine Zeile bekommt, sagt
 * allein `gewerkVon` – Vorschau, Schritte ohne Person, Eintrag, Planlauf und
 * die dabei angelegten Pakete und Verzeichnisse fragen danach. An vorhandenen
 * Einträgen ändert ein leeres Gewerk nichts.
 *
 * Beispiele der Vorlage: Eine Zeile, die in Codierung und Titel einer
 * Beispielzeile der Vorlage gleicht (`istPlanBeispiel` in domain/importVorlagen.ts),
 * ist nicht vorgewählt, bleibt aber wählbar. Sie trägt keine Hinweise, zählt in
 * der Zählzeile für sich und sagt nichts über die Datei – weder über ihr Gewerk
 * noch darüber, wie viele Angaben eine Zeile üblicherweise hat.
 *
 * Prüfungen je Zeile: unbekannte Art, unbekanntes Gewerk, unlesbares oder
 * ungültiges Datum und eine Codierung, die mehrfach vorkommt. Zu einem solchen
 * Datum sagt der Hinweis, was nötig ist, die orange Leiste einmal, was für neue
 * Einträge ohne Eingang Soll gilt (`terminAbHeute`). Gedeutet wird „KW 12“ nicht:
 * Am neuen Eintrag steht es im Wortlaut in der Bemerkung („Eingang Soll laut
 * Liste: KW 12“), wenn sie es nicht schon nennt. Dazu bei Zeilen, die einen
 * Eintrag anlegen würden („neu“):
 * - Auffällig wenig Angaben (`auffaelligWenigAngaben` in
 *   domain/planlisteImport.ts – gezählt werden die gefüllten Zellen der Zeile,
 *   alle Spalten der Datei, verglichen mit dem, was die Datei sonst führt), in
 *   zwei Stufen:
 *   `keinPlan` – vermutlich eine Zwischenüberschrift, Summen- oder Fußzeile der
 *   Planerliste. Die Zeile ist nicht vorgewählt, bleibt aber wählbar („Nur
 *   eine Angabe – vermutlich Zwischenüberschrift, Summen- oder Fußzeile; nicht
 *   vorgewählt“).
 *   `nurNummerUndTitel` – die Zeile nennt genau Plancodierung und Titel, ist
 *   der Form nach also ein Plan (etwa ein angekündigter): Sie bleibt vorgewählt
 *   und trägt nur den Hinweis „Nur Plancodierung und Titel – bitte prüfen, ob
 *   die Zeile ein Plan ist“ – ein still fehlender Plan wiegt schwerer als eine
 *   angelegte Summenzeile („Summe | 3 Pläne“ in genau diesen Spalten bleibt
 *   deshalb ebenfalls vorgewählt).
 *   Eine Liste, die nur Titel führt, hat keine auffällige Zeile.
 * - Keine Plancodierung, obwohl die Datei sonst eine führt: „Ohne Plancodierung
 *   – beim nächsten Einlesen nur am Titel wiedererkannt“; die Zeile bleibt
 *   vorgewählt.
 * Über der Tabelle stehen höchstens zwei Kästen (`Hinweiskasten`), damit sie in
 * Sicht bleibt: orange, was vor dem Übernehmen zu prüfen ist – zuerst die
 * Planläufe, die ein neuer Index abbricht, das lässt sich nicht zurücknehmen –,
 * grau, was man wissen sollte.
 * Die Hinweise stehen unter der Bezeichnung der Zeile. Die orange Leiste zählt
 * die Zeilen mit Hinweisen und nennt, wie viele wählbare Zeilen nicht
 * vorgewählt sind („… Zeilen sind nicht vorgewählt.“ – die Vorauswahl, nicht
 * die gesetzten Haken); die Zählzeile darunter zählt die Zeilen je Stand (dazu
 * „… mit auffällig wenig Angaben (nicht vorgewählt)“ und bei den neuen „davon
 * … ohne Plancodierung“, „… nur mit Plancodierung und Titel“). Die Vorschau
 * zeigt zuerst nur Zeilen, die etwas ändern oder einen Hinweis haben;
 * „Unveränderte Zeilen zeigen“ blendet die übrigen dazu.
 *
 * Besetzung: Schritte, für die der neue Planlauf keine Person fände
 * (`schritteOhnePerson`), sind kein Hinweis der Zeile – sie hängen an der
 * Besetzung des Projekts und träfen im neuen Projekt jede Zeile. Über der
 * Tabelle steht einmal, in wie vielen neuen Planläufen der gewählten Zeilen
 * für welche Funktionen die Person fehlt und dass sie sich danach im Reiter
 * „Funktion“ besetzen lassen (offene Schritte übernehmen die Person,
 * `zustaendigkeitenNachziehen`); an der Zeile steht „… ohne Person (…)“
 * gedämpft. Die Abschlussmeldung nennt die gestarteten Läufe mit Schritten
 * ohne Person (eigene – Planlaufmanagement – zählen nicht).
 *
 * Was nur für neue Einträge gilt: Planverzeichnis, Planpaket und Bemerkung eines
 * vorhandenen Eintrags ändert der Import nicht. Nennt die Liste sie anders
 * (`nurFuerNeue`), sagt er es: ein anderes Planverzeichnis an der Zeile – sie steht
 * dann auch da, wenn sonst nichts zu tun ist –, Planpaket und Bemerkung einmal in
 * Grau unter „Überschriften aus Zeile …“, mit den ersten drei Codierungen (wer eigene
 * Notizen führt, sähe sonst jede Woche dieselben Hinweise).
 *
 * Übergeordnete Einträge werden über die Spalten „Planpaket“ und
 * „Planverzeichnis“ zugeordnet. In welchem Verzeichnis und Paket ein neuer
 * Eintrag steht, welches Eingang Soll er hat und ob er selbst läuft, sagt allein
 * `importEinordnung` (domain/planlisteImport.ts) zu den gewählten Zeilen – die
 * Vorschau zeigt es, `eintragen` setzt es um. Ein neues Verzeichnis übernimmt
 * Planpaket und frühestes Eingang Soll seiner Pläne. Jeder neue Eintrag mit
 * eigenem Planlauf startet ihn beim Import – nach dem in der Datei genannten
 * Workflow (`workflowNachName`: Projektvarianten zuerst, bei mehreren gleichen
 * Namens keiner), sonst nach dem im Dialog gewählten. Pläne eines gebündelten
 * Verzeichnisses laufen in dessen Lauf mit; ein neues Verzeichnis startet seinen
 * Lauf ebenso. Läuft der Lauf eines vorhandenen Verzeichnisses nicht mehr und
 * startet die Liste ihm keinen neuen, bekommt ein neuer Plan einen eigenen
 * (`verzeichnisBeendet`) – sonst gälte er ungeprüft als abgeschlossen.
 * Das Gewerk steht in der Schreibweise der Gewerkeliste („lst“ wird „LST“).
 *
 * Blatt und Spalten (`domain/importTabelle.ts`): Die Liste darf auf einem
 * späteren Blatt der Mappe stehen – vorgewählt ist das erste, auf dem die
 * Kopfzeile an „Plancodierung“ oder „Titel“ erkannt ist und darunter Zeilen
 * stehen (`blattVorwahl`); hat die Mappe mehrere Blätter mit mehr als einer Zeile,
 * steht das Feld „Tabellenblatt“ (`BlattAuswahl`), und Zeile der Überschriften
 * und Meldung nennen das Blatt. Ein Blattwechsel liest wie eine neue Datei.
 * Die Überschriften dürfen unter Titelzeilen oder einem Kopfblock stehen –
 * `kopfzeileFinden` mit den Pflichtfeldern: die erste der ersten 15 Zeilen mit
 * mindestens zwei erkannten Überschriften, wenn sie ein Pflichtfeld nennt,
 * sonst die erste solche mit Pflichtfeld, sonst eine Vermutung. Ohne Rückfrage
 * gelesen wird nur eine so erkannte Kopfzeile: Ist sie nur vermutet
 * (`Tabelle.vermutet`), steht die Meldung statt der Vorschau – auch wenn die
 * vermutete Zeile ein Pflichtfeld nennt (`vermutetText`) –, bis „Zuordnung
 * übernehmen“ in „Spalten zuordnen“ die dort gewählte Zeile bestätigt; das
 * gilt für die gelesene Tabelle, ein anderes Blatt oder eine andere Datei wird
 * neu beurteilt. Welche Spalte welches Feld meint, sagt allein `planSpalten`
 * (domain/importVorlagen.ts): zuerst die bekannten Überschriften, für leer
 * gebliebene Felder weitere („Planbezeichnung“, „Liefertermin“); „Nummer“ nur,
 * wenn keine andere Spalte die Codierung nennt. Nicht erkannte Spalten nennt die
 * Vorschau in Grau – gingen dabei Titel oder Eingang Soll verloren
 * (`nichtErkannteAngaben`), stattdessen in einem orangen Kasten an derselben
 * Stelle; über „Spalten zuordnen …“ (`components/SpaltenZuordnen.tsx`) lassen
 * sie sich von Hand zuordnen. Die Langfassung eines Exports aus KaPlan ist keine
 * Planliste (`exportAusKaPlan`): Statt der Vorschau steht ein Satz. Die
 * Zuordnung gilt im Dialog sofort; das Projekt merkt sie sich erst, wenn der
 * Import übernommen wird, und nur für die Überschriften der übernommenen
 * Kopfzeile (`spaltenMerken`, `Project.importSpalten.plaene`) – ein
 * abgebrochener Import hinterlässt nichts. Sie gehört zu ihrer Kopfzeile: Für
 * ein anderes Blatt oder eine andere Datei im selben Dialog gilt sie nur
 * weiter, wenn deren Kopfzeile dieselben Überschriften hat, sonst liest der
 * Dialog wieder mit der Zuordnung des Projekts (`blattFuerDialog`).
 * Senkrecht verbundene Zellen (`datenZeilen`): Ein Gewerk, Datum oder
 * Planverzeichnis, das die Liste über mehrere Pläne verbindet, gilt für jeden
 * davon, ein Titel nur in Zeilen mit eigener Plancodierung; eine Plancodierung
 * gilt nie für weitere Zeilen. Ob eine Zeile auffällig wenig Angaben hat, sagen
 * ihre eigenen Zellen – eine Zwischenüberschrift mitten im Block bleibt eine –,
 * die verbundenen Werte können sie nur entlasten, wenn sie Plancodierung und Titel
 * hat. Abgewählt wird durch sie kein Plan, der es ohne sie nicht wäre – außer, der
 * verbundene Wert sagt es selbst (Index „entfällt“ oder ein älterer Stand). Ein
 * verbundener Index löst an einem Eintrag ohne Index keinen neuen Planlauf aus.
 * „Datum Ausgabe“ führen nur Planverzeichnisse (`PlanDocument.datum`): Das
 * Feld heißt in „Spalten zuordnen“ „Datum Ausgabe (nur Planverzeichnisse)“,
 * und hat die Spalte Werte bei Plänen oder Planpaketen, nennt die Vorschau
 * neben der Zeile der Überschriften, bei wie vielen sie nicht übernommen wird.
 */
import { Fragment, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  DOCUMENT_KIND_LABEL,
  INDEX_LABEL,
  hatEigenenPlanlauf,
  type DocumentKind,
  type ID,
  type PlanDocument,
  type ProcessTemplate,
  type Project,
} from '../../domain/types';
import {
  datumPruefen,
  nichtZugeordnet,
  tabelleLesen,
  type GeleseneTabelle,
  type GemerkteSpalten,
} from '../../../../shared/xlsxLesen';
import {
  PLAN_KOPFZEILE as KOPFZEILE,
  PLAN_SPALTEN as SPALTEN,
  exportAusKaPlan,
  istPlanBeispiel,
  nichtErkannteAngaben,
  ohneBeispielVermerk,
  planSpalten,
  planVorlageLaden,
} from '../../domain/importVorlagen';
import {
  gewerkWieInListe,
  gewerkeFuerProjekt,
  gleichesGewerk,
  kontaktFuerRolleUndGewerk,
  laufSchritteAusVorlage,
  planlaufAusWorkflow,
  vorlagenSchritte,
} from '../../domain/engine';
import { istErledigt } from '../../domain/ablauf';
import { plaeneMitEingangSoll } from '../../domain/planlisteAktionen';
import {
  aenderungenAlsEintrag,
  artLesen,
  auffaelligWenigAngaben,
  aktuellerEigenerLauf,
  entfaellt,
  geltendeZeile,
  gewerkDerDatei,
  importBestand,
  importEinordnung,
  indexAmEnde,
  indexKern,
  neuerIndexEingang,
  nichtInDerDatei,
  nurFuerNeue,
  schritteOhnePerson,
  verzeichnisseMitAndererAusgabe,
  zeileAbgleichen,
  type ImportZiel,
  type WenigAngaben,
  type ZeilenAbgleich,
  type ZeilenEintrag,
} from '../../domain/planlisteImport';
import {
  blaetterMitListe,
  blattFuerDialog,
  datenZeilen,
  desBlatts,
  keineDatenzeilenText,
  kopfSignatur,
  meldungsSchluss,
  spaltenMerken,
  vermutetText,
  zeilenNummer,
  type ImportTabelle as Tabelle,
} from '../../domain/importTabelle';
import { codierungGeprueft, codierungSchluessel, codierungsGruppen } from '../../domain/plancodierung';
import { formatDate, today } from '../../../../shared/dates';
import { frischeLauflaenge, importPlatz, lauflaenge, platzText } from '../../store/speicherplatz';
import { newId, useStore, type Sammlung } from '../../store/store';
import { Badge, Callout, Field, Modal, Select, alsKnopf } from '../../../../shared/ui';
import { Icon } from '../../../../shared/icons';
import { indexWorte } from '../../components/NeuerIndexDialog';
import { useErfolgsmeldung } from '../../components/useErfolgsmeldung';
import {
  workflowAnzeige,
  workflowNachName,
  workflowOptionen,
  zuletztVerwendeterWorkflow,
} from '../../components/workflowAuswahl';
import { BlattAuswahl, SpaltenZuordnen } from '../../components/SpaltenZuordnen';
import { useAusgangsstand, useVerwerfenFrage } from '../../components/Verwerfen';

interface Zeile {
  /** Stelle in der Vorschau – sie bleibt, wenn sich der Bestand ändert; an ihr hängt, was von Hand gewählt ist. */
  stelle: number;
  doc: Omit<PlanDocument, 'id' | 'parentId' | 'paketId'>;
  /** Die Angaben der Zeile, wie sie gelesen wurden – Grundlage des Abgleichs. */
  eintrag: ZeilenEintrag;
  parentNummer: string;
  /** Name des Planpakets; leer = keinem Paket zugeordnet. */
  paketName: string;
  /** Die Zelle „Bemerkung“ – ohne das, was KaPlan am neuen Eintrag dazuschreibt. */
  bemerkungRoh: string;
  /** Name des Workflows aus der Liste; leer = der im Dialog gewählte Workflow. */
  workflow: string;
  /** In der Liste genannter, hinterlegter Workflow; null = der im Dialog gewählte. */
  workflowId: string | null;
  /** Der genannte Workflow lässt sich nicht zuordnen: nicht hinterlegt, oder mehrere heißen so. */
  workflowUnklar: 'ist nicht hinterlegt' | 'gibt es mehrfach' | null;
  /**
   * Hinweise zur Zeile selbst (Lesefehler, doppelte Codierung, auffällig wenig Angaben …). Was an der Auswahl
   * hängt – Planpaket, Planverzeichnis, Workflow –, kommt in `hinweiseVon` dazu. „Schritte ohne Person“ gehört nicht
   * dazu: Es hängt an Besetzung und gewähltem Workflow, steht einmal über der Tabelle und an der Zeile gedämpft
   * (`ohnePerson`).
   */
  hinweise: string[];
  abgleich: ZeilenAbgleich;
  /** Lässt sich übernehmen – nicht „unverändert“ und nicht die Wiederholung einer Codierung der Datei. */
  waehlbar: boolean;
  /** Wiederholung einer Codierung der Datei, die nicht gilt: warum (Titel des gesperrten Kästchens). */
  wiederholung: string | null;
  /**
   * Vorauswahl: Neues und Änderungen, nicht ein älterer Stand der Liste und keine Zeile, die vermutlich
   * kein Plan ist (`wenigAngaben` der Stufe `keinPlan`).
   */
  vorgewaehlt: boolean;
  /**
   * Neue Zeile mit auffällig wenig Angaben (`auffaelligWenigAngaben`): `keinPlan` – vermutlich eine
   * Zwischenüberschrift, Summen- oder Fußzeile, nicht vorgewählt, aber wählbar; `nurNummerUndTitel` –
   * der Form nach ein Plan, vorgewählt und nur mit Hinweis. Sonst `null`.
   */
  wenigAngaben: WenigAngaben | null;
  /**
   * Beispielzeile der Vorlage (`istPlanBeispiel`) – nicht vorgewählt, aber wählbar. Ausnahme: Ein anderer Index als
   * an einem vorhandenen Eintrag ist von Hand geändert und gilt wie an jeder Zeile.
   */
  beispiel: boolean;
  /** Die Liste nennt den Plan entfallen („entfällt“ als Index oder Eingang Soll, `entfaellt`) – nicht vorgewählt. */
  entfallen: boolean;
  /** Neue Zeile ohne Plancodierung in einer Datei, die sonst eine führt – sie bleibt vorgewählt. */
  ohneCodierung: boolean;
  /** Die Zeile hat einen Wert in der Spalte „Datum Ausgabe“, ist aber kein Planverzeichnis – er wird nicht übernommen. */
  datumEntfaellt: boolean;
  /** Das Eingang Soll der Zeile ist kein Datum („KW 12“) – ob ihr Planlauf deshalb ab heute rechnet, sagt `terminAbHeute`. */
  ohneEingang: boolean;
}

const eintraege = (n: number) => `${n} ${n === 1 ? 'Eintrag' : 'Einträge'}`;

/** Gleichartige Hinweise in einem Kasten, je Hinweis ein Punkt – ohne Hinweis kein Kasten. */
function Hinweiskasten({ ton, icon, hinweise }: { ton?: 'warn'; icon: string; hinweise: ReactNode[] }) {
  const punkte = hinweise.filter(Boolean);
  if (punkte.length === 0) return null;
  return (
    <Callout ton={ton} icon={icon}>
      <ul className="grid gap-1.5">
        {punkte.map((p, i) => (
          <li key={i}>{p}</li>
        ))}
      </ul>
    </Callout>
  );
}

/**
 * Einträge mit laufendem Planlauf, mit denen die Liste nicht mehr rechnet: Sie fehlen in der Datei
 * (`nichtInDerDatei`) oder stehen dort als entfallen. KaPlan nennt sie nur.
 */
interface NichtMehrGefuehrt {
  fehlend: PlanDocument[];
  entfallen: PlanDocument[];
}

/** So viele nennt der Hinweis beim Namen, bevor „Alle zeigen“ die übrigen zeigt; die Abschlussmeldung nennt nur sie. */
const NAMEN_GRENZE = 5;

/** „2 Pläne mit laufendem Planlauf“ – je nachdem, welche Arten darunter sind. */
function mitLaufendemText(docs: PlanDocument[]): string {
  const art = (kind: DocumentKind) => docs.every((d) => d.kind === kind);
  const wort = art('plan') ? ['Plan', 'Pläne'] : art('verzeichnis') ? ['Planverzeichnis', 'Planverzeichnisse'] : ['', 'Einträge'];
  return `${docs.length} ${docs.length === 1 ? wort[0] : wort[1]} mit laufendem Planlauf`;
}

/** „ und 1 weiterer“, „ und 3 weitere“ – wie viele hinter den ersten `genannt` ungenannt bleiben; sonst nichts. */
function undWeitere(docs: readonly { kind: DocumentKind }[], genannt: number): string {
  const rest = docs.length - genannt;
  if (rest <= 0) return '';
  const einer = docs.every((d) => d.kind === 'verzeichnis') ? 'weiteres' : 'weiterer';
  return ` und ${rest} ${rest === 1 ? einer : 'weitere'}`;
}

/** Der Hinweis auf die Einträge, die die Liste nicht mehr führt – über der Tabelle. */
function NichtMehrGefuehrtHinweis({ fehlend, entfallen }: NichtMehrGefuehrt) {
  const [alle, setAlle] = useState(false);
  const docs = [...fehlend, ...entfallen];
  const einer = docs.length === 1;
  const [er, ihn, sind] = !einer ? ['sie', 'sie', 'Sind'] : docs[0].kind === 'verzeichnis' ? ['es', 'es', 'Ist'] : ['er', 'ihn', 'Ist'];
  const gezeigt = alle ? docs : docs.slice(0, NAMEN_GRENZE);
  const zusatz = (d: PlanDocument) =>
    [
      d.nummer.trim() && d.titel.trim() !== d.nummer.trim() ? d.titel.trim() : '',
      fehlend.length > 0 && entfallen.includes(d) ? 'laut Liste entfallen' : '',
    ]
      .filter(Boolean)
      .join(', ');
  return (
    <>
      {entfallen.length === 0
        ? `In der Datei ${einer ? 'fehlt' : 'fehlen'} `
        : fehlend.length === 0
          ? `Laut Liste ${einer ? 'entfällt' : 'entfallen'} `
          : 'In der Datei fehlen oder entfallen '}
      <strong>{mitLaufendemText(docs)}</strong>:{' '}
      {gezeigt.map((d, i) => (
        <Fragment key={d.id}>
          {i > 0 ? ', ' : null}
          {/* Die Codierung bleibt am Stück – sonst trennte der Umbruch sie am Bindestrich */}
          <span className="inline-block max-w-full">{d.nummer.trim() || d.titel}</span>
          {zusatz(d) ? ` (${zusatz(d)})` : null}
        </Fragment>
      ))}
      {docs.length > NAMEN_GRENZE ? (
        <>
          {alle ? '' : undWeitere(docs, NAMEN_GRENZE)} –{' '}
          <button type="button" className="link-btn text-marke-text underline" aria-expanded={alle} onClick={() => setAlle((a) => !a)}>
            {alle ? 'Weniger zeigen' : 'Alle zeigen'}
          </button>
        </>
      ) : null}
      . KaPlan lässt {ihn} weiterlaufen.{' '}
      {fehlend.length > 0 ? `${sind} ${er} entfallen, kreuzen` : 'Kreuzen'} Sie {ihn} in der Planliste an und wählen Sie
      „Planläufe abbrechen …“.
    </>
  );
}

/** Derselbe Hinweis für die Abschlussmeldung – der Dialog ist dann zu, ohne ihn wäre die Auskunft weg. */
function nichtMehrGefuehrtMeldung({ fehlend, entfallen }: NichtMehrGefuehrt): string {
  const docs = [...fehlend, ...entfallen];
  if (docs.length === 0) return '';
  const einer = docs.length === 1;
  const was =
    entfallen.length === 0
      ? `${einer ? 'fehlte' : 'fehlten'} in der Datei`
      : fehlend.length === 0
        ? `${einer ? 'entfällt' : 'entfallen'} laut Liste`
        : 'fehlten in der Datei oder entfallen laut Liste';
  const namen = docs.slice(0, NAMEN_GRENZE).map((d) => d.nummer.trim() || d.titel);
  return ` ${mitLaufendemText(docs)} ${was}: ${namen.join(', ')}${undWeitere(docs, NAMEN_GRENZE)}.`;
}

/** Abweichende Namen der Felder in „Spalten zuordnen“: Das Datum der Ausgabe führen nur Planverzeichnisse. */
const FELD_NAMEN = { datum: 'Datum Ausgabe (nur Planverzeichnisse)' };

/** Von diesen Feldern braucht die Kopfzeile eines – daran erkennt der Import Blatt und Kopfzeile der Liste. */
const PFLICHT = ['nummer', 'titel'];

/** Die Langfassung des Exports wird nicht gelesen (`exportAusKaPlan`). */
const LANGFASSUNG_TEXT =
  'Diese Datei ist die Langfassung eines Exports aus KaPlan – sie führt je Prozessschritt eine Zeile und ist keine Planliste.';

export function PlaeneImport({ project, onClose }: { project: Project; onClose: () => void }) {
  const { data, inEinerAenderung } = useStore();
  const melden = useErfolgsmeldung();
  const inputRef = useRef<HTMLInputElement>(null);
  const fehlerRef = useRef<HTMLDivElement>(null);
  const [over, setOver] = useState(false);
  /** Meldung des Lesens bzw. Übernehmens – was die Auswertung der Tabelle meldet, steht in `auswertung`. */
  const [meldung, setMeldung] = useState('');
  const [datei, setDatei] = useState('');
  /**
   * Haken der Person, je Stelle in der Vorschau – nur, wo sie von der Vorwahl abweichen. So bleiben sie stehen, wenn
   * sich der Bestand ändert, und alle übrigen Zeilen folgen ihrer neuen Vorwahl.
   */
  const [vonHand, setVonHand] = useState<ReadonlyMap<number, boolean>>(new Map());
  /** Auch die unveränderten Zeilen ohne Hinweis zeigen – sonst stehen nur Änderungen und Hinweise in der Vorschau. */
  const [unveraenderteZeigen, setUnveraenderteZeigen] = useState(false);
  /** Zeilen (ihre Stelle) mit ersatzlos abgebrochenem Planlauf, die keinen neuen starten – nur der Index wird übernommen. */
  const [ohneNeustart, setOhneNeustart] = useState<ReadonlySet<number>>(new Set());
  /** Blätter der Datei, die eine Liste enthalten können – bei mehreren steht das Feld „Tabellenblatt“. */
  const [blaetter, setBlaetter] = useState<GeleseneTabelle[]>([]);
  const [blattIndex, setBlattIndex] = useState(0);
  /** Das gelesene Blatt mit seiner Kopfzeile – gezeigt als `tabelle`, wenn es eine Planliste sein kann. */
  const [gelesen, setGelesen] = useState<Tabelle | null>(null);
  /**
   * Von Hand zugeordnete Spalten: die des Projekts samt dem, was „Spalten zuordnen“ in diesem Dialog geändert
   * hat. Das Projekt merkt sie sich erst mit dem Übernehmen (`spaltenMerken`) – ein abgebrochener Import
   * hinterlässt nichts.
   */
  const [gemerkt, setGemerkt] = useState<GemerkteSpalten>(() => project.importSpalten?.plaene ?? {});
  /**
   * Kopfzeile, für die in diesem Dialog „Zuordnung übernehmen“ gewählt wurde (`kopfSignatur`) – `null`, solange
   * nur die Zuordnung des Projekts gilt. Ein anderes Blatt oder eine andere Datei mit anderen Überschriften
   * liest wieder mit der Zuordnung des Projekts (`blattFuerDialog`).
   */
  const [zugeordnetFuer, setZugeordnetFuer] = useState<string | null>(null);
  const [zuordnen, setZuordnen] = useState(false);

  const vorhandene = data.documents.filter((d) => d.projectId === project.id);
  const vorlagen = data.templates.filter((t) => t.projectId === null || t.projectId === project.id);
  const rollen = data.roles.filter((r) => r.projectId === project.id);
  const kontakte = data.contacts.filter((c) => c.projectId === project.id);
  const gewerke = gewerkeFuerProjekt(data, project.id);

  const vorlage = planVorlageLaden;

  /** Der Workflow, den eine Zeile nennt, und wie ein Workflow in der Vorschau heißt – Namen können doppelt sein. */
  const genannterWorkflow = workflowNachName(vorlagen);
  const workflowName = workflowAnzeige(vorlagen);

  /** Workflow für Einträge, deren Zeile keinen (hinterlegten) Workflow nennt – vorgewählt der zuletzt verwendete. */
  const [standardId, setStandardId] = useState(() => zuletztVerwendeterWorkflow(data, project.id, vorlagen)?.id ?? '');
  // Löscht ein anderes Fenster den gewählten, gilt wieder die Vorwahl
  const standard = vorlagen.find((t) => t.id === standardId) ?? zuletztVerwendeterWorkflow(data, project.id, vorlagen);
  /** Der Workflow, nach dem der Planlauf einer Zeile startet. */
  const workflowVon = (z: Pick<Zeile, 'workflowId'>): ProcessTemplate | undefined =>
    vorlagen.find((t) => t.id === z.workflowId) ?? standard;
  /**
   * Workflow des neuen Index: der in der Zeile genannte, wenn er ein anderer
   * ist als der des bisherigen Laufs – sonst dieselben Schritte wie bisher
   * (samt den Anpassungen des Laufs), wie im Dialog „Neuer Index“.
   */
  const indexWorkflow = (z: Zeile): ProcessTemplate | undefined => {
    const wf = vorlagen.find((t) => t.id === z.workflowId);
    return wf && wf.id !== z.abgleich.indexLauf?.templateId ? wf : undefined;
  };

  /** Startet die Zeile nach einem ersatzlosen Abbruch einen neuen Planlauf (nicht abgewählt)? */
  const neustart = (z: Zeile) => Boolean(z.abgleich.abgebrochenerLauf) && !ohneNeustart.has(z.stelle);
  /**
   * Workflow des neuen Planlaufs nach einem ersatzlosen Abbruch: der in der
   * Zeile genannte, sonst der des abgebrochenen Laufs (wie beim neuen Index),
   * sonst der im Dialog gewählte.
   */
  const neustartWorkflow = (z: Zeile): ProcessTemplate | undefined =>
    vorlagen.find((t) => t.id === z.workflowId) ??
    vorlagen.find((t) => t.id === z.abgleich.abgebrochenerLauf?.templateId) ??
    standard;

  /** Startet die Zeile einen Planlauf – neuer Eintrag mit eigenem Lauf, vorhandener ohne Lauf, neuer Index? */
  const startetLauf = (z: Zeile): boolean =>
    (z.abgleich.stand === 'neu' && einordnungVon(z).laufArt(z) === 'eigen') || z.abgleich.laufStarten || z.abgleich.stand === 'index' || neustart(z);
  /** Workflow des neuen Laufs; beim neuen Index ohne anderen Workflow keiner – dann die Schritte des bisherigen. */
  const laufWorkflow = (z: Zeile): ProcessTemplate | undefined =>
    z.abgleich.stand === 'index' ? indexWorkflow(z) : neustart(z) ? neustartWorkflow(z) : workflowVon(z);

  /**
   * Schritte ohne Person, wenn die Zeile einen Planlauf startet: ein neuer
   * Eintrag mit eigenem Lauf, ein vorhandener ohne Lauf, ein neuer Index.
   * Maßgeblich sind der Workflow (beim neuen Index ohne anderen Workflow die
   * Schritte des bisherigen Laufs) und das Gewerk, das danach gilt. Dort von
   * Hand gesetzte Personen gehen nicht in den neuen Lauf mit
   * (schritteFuerNeuenLauf) – auch ihre Schritte folgen der Besetzung.
   */
  const ohnePerson = (z: Zeile) => {
    const { stand, vorhanden, indexLauf } = z.abgleich;
    if (!startetLauf(z)) return null;
    const workflow = laufWorkflow(z);
    const funktionen =
      stand === 'index' && !workflow
        ? (indexLauf?.steps ?? []).map((s) => s.roleName)
        : (workflow?.steps ?? []).map((s) => s.roleName);
    const gewerk = vorhanden && !z.abgleich.aenderungen.some((a) => a.feld === 'gewerk') ? vorhanden.gewerk : gewerkVon(z);
    const ergebnis = schritteOhnePerson(funktionen, gewerk, kontakte, rollen);
    return ergebnis.anzahl > 0 ? { ...ergebnis, ohneGewerk: !gewerk.trim() } : null;
  };
  const ohnePersonText = (o: { anzahl: number; funktionen: string[] }) =>
    `${o.anzahl} ${o.anzahl === 1 ? 'Schritt' : 'Schritte'} ohne Person (${o.funktionen.join(', ')})`;

  /** Auswahl und Umschalter beginnen neu – nach dem Lesen einer Datei oder eines Blatts und nach „Spalten zuordnen“. */
  const neuBeginnen = () => {
    setMeldung('');
    setVonHand(new Map());
    setOhneNeustart(new Set());
    setUnveraenderteZeigen(false);
  };

  const lies = async (f: File) => {
    neuBeginnen();
    setGelesen(null);
    setBlaetter([]);
    setBlattIndex(0);
    setDatei(f.name);
    try {
      const mitListe = blaetterMitListe(await tabelleLesen(f));
      if (mitListe.length === 0) {
        setMeldung('Die Datei enthält keine Datenzeilen.');
        return;
      }
      setBlaetter(mitListe);
      // Vorgewählt ist das erste Blatt mit erkannter Kopfzeile – ein Deckblatt vor der Liste wird übersprungen
      blattLesen(mitListe, null);
    } catch (e) {
      setMeldung(e instanceof Error ? e.message : 'Die Datei konnte nicht gelesen werden.');
    }
  };

  /**
   * Liest ein Blatt der Datei – nach dem Lesen der Datei (`wahl` `null`: das vorgewählte Blatt) und nach der
   * Wahl unter „Tabellenblatt“: Die Kopfzeile wird neu gesucht, Vorschau, Auswahl und Umschalter beginnen wie bei einer neuen Datei.
   * Was in diesem Dialog von Hand zugeordnet wurde, gilt dabei nur weiter, wenn die Kopfzeile dieselben
   * Überschriften hat – sonst gilt wieder die Zuordnung des Projekts (`blattFuerDialog`).
   */
  const blattLesen = (alle: GeleseneTabelle[], wahl: number | null) => {
    const blatt = blattFuerDialog(
      alle,
      wahl,
      SPALTEN,
      planSpalten,
      PFLICHT,
      gemerkt,
      zugeordnetFuer,
      project.importSpalten?.plaene ?? {},
    );
    if (blatt.verworfen) {
      setGemerkt(blatt.gemerkt);
      setZugeordnetFuer(null);
    }
    setGewerkWahl(null);
    setBlattIndex(blatt.index);
    setGelesen(blatt.tabelle);
    neuBeginnen();
  };

  /** Die Zeilen der Vorschau aus der gelesenen Tabelle – oder warum es keine gibt. */
  const auswerten = (t: Tabelle, zuordnung: GemerkteSpalten): { zeilen: Zeile[]; fehler?: string; keineListe?: boolean } => {
    try {
      const kopf = t.zeilen[t.kopfIndex] ?? [];
      if (exportAusKaPlan(kopf) === 'langfassung') {
        // Nur der Satz – ohne Zeile der Überschriften und „Spalten zuordnen …“, die zum Lesen einlüden
        return { zeilen: [], fehler: LANGFASSUNG_TEXT, keineListe: true };
      }
      const spalten = planSpalten(kopf, SPALTEN, zuordnung);
      // Verbundene Zellen gelten für jede Zeile ihres Blocks – nie die Plancodierung, der Titel nur neben einer eigenen
      const gilt = (spalte: number, zeile: readonly string[]) =>
        spalte !== spalten.nummer && (spalte !== spalten.titel || Boolean(zeile[spalten.nummer]));
      const eigene = new Map(datenZeilen(t, gilt).map((zeile, i) => [zeile, t.zeilen[t.kopfIndex + 1 + i]]));
      const zeilen = [...eigene.keys()];
      if (spalten.nummer === undefined && spalten.titel === undefined) {
        return {
          zeilen: [],
          fehler: `${t.blatt ? `Auf dem Blatt „${t.blatt}“ weder` : 'Weder'} „Plancodierung“ noch „Titel“ gefunden. Gelesene Überschriften (Zeile ${zeilenNummer(t, t.kopfIndex)}): ${
            kopf.filter((k) => k.trim()).join(', ') || '(keine)'
          }${meldungsSchluss(t)}`,
        };
      }
      // Eine nur vermutete Kopfzeile liest der Import nicht ohne Rückfrage – auch wenn sie ein Pflichtfeld nennt
      if (t.vermutet) {
        return { zeilen: [], fehler: vermutetText(t) };
      }
      if (zeilen.length === 0) {
        return { zeilen: [], fehler: keineDatenzeilenText(t) };
      }

      const wert = (zeile: string[], feld: string) =>
        spalten[feld] !== undefined ? (zeile[spalten[feld]] ?? '').trim() : '';
      // Zeilen ohne Codierung und Titel entfallen
      const mitInhalt = zeilen.filter((zeile) => wert(zeile, 'nummer') || wert(zeile, 'titel'));

      const inDatei = mitInhalt.map((zeile) => ({
        kind: artLesen(wert(zeile, 'art')).kind,
        nummer: wert(zeile, 'nummer'),
        titel: wert(zeile, 'titel'),
        index: wert(zeile, 'index'),
        entfaellt: entfaellt(wert(zeile, 'index')) || entfaellt(wert(zeile, 'eingangSoll')),
        // Die Beispiele der Vorlage gehören nicht zur Liste: Was die Datei sonst führt und mehrfach nennt, sagen die übrigen Zeilen
        beispiel: istPlanBeispiel(wert(zeile, 'nummer'), wert(zeile, 'titel')),
      }));
      // Codierungen, die auf ihren Index enden („ST-101_a“, in der nächsten Liste „ST-101_b“)
      const indexEnden = indexAmEnde(inDatei, vorhandene, data.runs);
      /** Schlüssel einer Zeile, um Wiederholungen in der Datei zu erkennen – Codierung (ohne einen Index an ihrem Ende), sonst Titel. */
      const dateiSchluessel = (i: number) => {
        const e = inDatei[i];
        if (indexEnden[i].gruppe) return `index:${indexEnden[i].gruppe}`;
        return `${e.beispiel ? 'beispiel' : e.kind === 'paket' ? 'paket' : 'eintrag'}:${codierungSchluessel(e.nummer) || `titel:${e.titel.trim().toLowerCase()}`}`;
      };
      /**
       * Nennt die Datei eine Codierung mehrfach, gilt die Zeile mit dem höchsten Index
       * (geltendeZeile); lassen sich die Indizes nicht vergleichen, die erste.
       */
      const zeilenJeSchluessel = new Map<string, number[]>();
      inDatei.forEach((_, i) => {
        const k = dateiSchluessel(i);
        zeilenJeSchluessel.set(k, [...(zeilenJeSchluessel.get(k) ?? []), i]);
      });
      const geltend = new Map<string, { stelle: number; nachIndex: boolean; auchEntfallen: boolean }>();
      for (const [k, stellen] of zeilenJeSchluessel) {
        if (stellen.length < 2) continue;
        const angaben = stellen.map((i) => inDatei[i]);
        const { stelle, nachIndex } = geltendeZeile(angaben, Boolean(indexEnden[stellen[0]].gruppe));
        // Die geltende Zeile nennt den Plan, eine andere nennt ihn entfallen
        const auchEntfallen = !angaben[stelle].entfaellt && angaben.some((a) => a.entfaellt);
        geltend.set(k, { stelle: stellen[stelle], nachIndex, auchEntfallen });
      }
      /** Führt die Liste alle Ausgaben eines Planverzeichnisses, meint die Spalte „Planverzeichnis“ mit jeder die geltende. */
      const geltendeAusgabe = new Map<string, string>();
      inDatei.forEach((e, i) => {
        const stelle = e.kind === 'verzeichnis' && indexEnden[i].gruppe ? geltend.get(dateiSchluessel(i))?.stelle : undefined;
        if (stelle !== undefined) geltendeAusgabe.set(codierungSchluessel(e.nummer), inDatei[stelle].nummer);
      });
      // Mehrfach vergebene Codierungen im Bestand: einmal gruppiert statt je Zeile über alle Einträge
      const gleicheCodierungVon = codierungsGruppen(vorhandene);
      // Zwischenüberschriften, Summen- und Fußzeilen: Zeilen mit auffällig wenig gefüllten Zellen –
      // gezählt über alle Spalten der Datei, auch die keinem Feld zugeordneten
      const angabenVon = (zeile: string[]) => zeile.filter((zelle) => zelle.trim()).length;
      const wenigVon = (gezaehlt: string[][]) => {
        const stufen = auffaelligWenigAngaben(
          gezaehlt
            .filter((_, i) => !inDatei[i].beispiel)
            .map((zeile) => {
              const art = wert(zeile, 'art');
              return {
                angaben: angabenVon(zeile),
                artGenannt: Boolean(art) && artLesen(art).bekannt,
                nummerUndTitel: Boolean(wert(zeile, 'nummer')) && Boolean(wert(zeile, 'titel')),
              };
            }),
        );
        return inDatei.map((e) => (e.beispiel ? null : (stufen.shift() ?? null)));
      };
      // Ob eine Zeile auffällt, sagen ihre eigenen Zellen: „Los 2“ mitten in einem Block bleibt eine Überschrift, und
      // gefüllte Nachbarzeilen machen keinen Plan verdächtig. Verbundene Werte entlasten nur, wer Codierung und Titel hat
      const selbstGenannt = mitInhalt.map((zeile) => eigene.get(zeile) ?? zeile);
      const mitVerbundenen = wenigVon(mitInhalt);
      const wenig = wenigVon(selbstGenannt).map((stufe, i) =>
        stufe && [spalten.nummer, spalten.titel].every((s) => s === undefined || mitInhalt[i][s]) ? mitVerbundenen[i] : stufe,
      );
      // Führt die Datei sonst eine Plancodierung? Nur dann ist eine Zeile ohne eine Auskunft wert
      const fuehrtCodierung = inDatei.some((e, i) => codierungGeprueft(e.kind) && Boolean(e.nummer) && !wenig[i] && !e.beispiel);

      const ergebnis: Zeile[] = mitInhalt.map((zeile, i) => {
        const artRoh = wert(zeile, 'art');
        const { kind: art, bekannt: artBekannt } = artLesen(artRoh);
        const nummer = wert(zeile, 'nummer');
        const parentRoh = wert(zeile, 'parent');
        const parentNummer = geltendeAusgabe.get(codierungSchluessel(parentRoh)) ?? parentRoh;
        const paketName = wert(zeile, 'paket');
        const workflow = wert(zeile, 'workflow');
        const gewerkRoh = wert(zeile, 'gewerk');
        const hinweise: string[] = [];

        if (!artBekannt) hinweise.push(`Art „${artRoh}“ unbekannt – als Plan gelesen`);
        if (gewerkRoh && !gewerke.some((g) => gleichesGewerk(g, gewerkRoh))) {
          hinweise.push(`Gewerk „${gewerkRoh}“ im Projekt unbekannt`);
        }
        /** Unlesbare und ungültige Datumsangaben der Zeile im Wortlaut der Datei. */
        const keinDatum: { label: string; roh: string }[] = [];
        /** Datum der Spalte – ein unlesbares oder ungültiges wird nicht übernommen. */
        const datum = (feld: string, label: string): string | null => {
          const roh = wert(zeile, feld);
          const gelesen = datumPruefen(roh);
          if (gelesen.fehler) {
            keinDatum.push({ label, roh: roh.replace(/\s+/g, ' ') });
            hinweise.push(`${label} „${roh}“ ${gelesen.fehler === 'ungueltig' ? 'gibt es nicht' : 'nicht lesbar – nötig ist TT.MM.JJJJ'}`);
          }
          return gelesen.datum;
        };
        // „entfällt“ statt eines Index oder Datums ist weder das eine noch das andere – als Index bräche es den
        // Planlauf ab und begänne einen neuen
        const indexRoh = wert(zeile, 'index');
        const sollEntfaellt = entfaellt(wert(zeile, 'eingangSoll'));
        const planEntfaellt = entfaellt(indexRoh) || sollEntfaellt;
        const eingangSoll = sollEntfaellt ? null : datum('eingangSoll', 'Eingang Soll');
        // „Datum Ausgabe“ führen nur Planverzeichnisse – bei Plänen und Paketen bleibt die Zelle ungelesen;
        // die Vorschau nennt über der Tabelle, bei wie vielen
        const ausgabe = art === 'verzeichnis' ? datum('datum', 'Datum Ausgabe') : null;
        const datumEntfaellt = art !== 'verzeichnis' && Boolean(wert(zeile, 'datum'));

        let eintrag: ZeilenEintrag = {
          kind: art,
          nummer,
          titel: wert(zeile, 'titel'),
          index: entfaellt(indexRoh) ? '' : indexRoh,
          // In der Schreibweise der Gewerkeliste: „lst“ wird „LST“
          gewerk: gewerkWieInListe(gewerke, gewerkRoh),
          planungsphase: wert(zeile, 'planungsphase'),
          eingangSoll,
          datum: ausgabe,
        };
        const amEnde = indexEnden[i];
        let abgleich = zeileAbgleichen(eintrag, vorhandene, data.runs, amEnde.eintrag);
        // Ein verbundener Index bricht keinen Planlauf ab und startet keinen an einem Eintrag, den KaPlan ohne Index
        // führt: Ob es sein erster oder ein neuer ist, sagt die Liste nicht – die Zelle selbst ist leer. Steht er auch
        // am Ende der Codierung, sagt sie es
        if (
          !amEnde.eintrag &&
          !wert(selbstGenannt[i], 'index') &&
          !indexKern(abgleich.vorhanden?.index ?? '') &&
          (abgleich.indexLauf || abgleich.abgebrochenerLauf)
        ) {
          eintrag = { ...eintrag, index: '' };
          abgleich = zeileAbgleichen(eintrag, vorhandene, data.runs);
        }
        // Eine Codierung, die die Datei mehrfach nennt, wird nur aus der geltenden Zeile übernommen
        const mehrfach = geltend.get(dateiSchluessel(i));
        const wiederholt = Boolean(mehrfach && mehrfach.stelle !== i);
        // Führt die Liste alle Stände eines Plans, ist ein früherer neben dem geltenden nichts Auffälliges
        if (wiederholt && amEnde.gruppe && abgleich.aelterStand) {
          abgleich = { ...abgleich, stand: 'gleich', aenderungen: [], hinweise: [] };
        }
        if (planEntfaellt) {
          const laeuft =
            abgleich.vorhanden && aktuellerEigenerLauf(abgleich.vorhanden, vorhandene, data.runs)?.status === 'laufend';
          hinweise.push(
            wiederholt
              ? 'Laut Liste entfallen'
              : `Laut Liste entfallen – ${abgleich.stand === 'gleich' ? 'KaPlan ändert nichts' : 'nicht vorgewählt'}${
                  laeuft ? '; den Planlauf brechen Sie in der Planliste ab' : ''
                }`,
          );
        }
        hinweise.push(...abgleich.hinweise);
        if (amEnde.hinweis) hinweise.push(amEnde.hinweis);
        // Nur für Zeilen, die einen Eintrag anlegen würden: Was KaPlan schon führt, hat der Anwender übernommen
        const wenigAngaben = abgleich.stand === 'neu' ? wenig[i] : null;
        const ohneCodierung =
          abgleich.stand === 'neu' && !wenigAngaben && codierungGeprueft(art) && !nummer && fuehrtCodierung;
        if (wenigAngaben === 'nurNummerUndTitel') {
          // Der Form nach ein Plan (etwa ein angekündigter): bleibt vorgewählt – ein fehlender Plan wiegt schwerer
          hinweise.unshift('Nur Plancodierung und Titel – bitte prüfen, ob die Zeile ein Plan ist');
        } else if (wenigAngaben === 'keinPlan') {
          hinweise.unshift(
            angabenVon(selbstGenannt[i]) === 1
              ? 'Nur eine Angabe – vermutlich Zwischenüberschrift, Summen- oder Fußzeile; nicht vorgewählt'
              : 'Nur zwei Angaben, deutlich weniger als in der Datei üblich – vermutlich Zwischenüberschrift, Summen- oder Fußzeile; nicht vorgewählt',
          );
        }
        if (ohneCodierung) hinweise.push('Ohne Plancodierung – beim nächsten Einlesen nur am Titel wiedererkannt');
        if (abgleich.vorhanden && gleicheCodierungVon(abgleich.vorhanden).length > 0) {
          hinweise.push(`Codierung in KaPlan mehrfach vergeben – abgeglichen mit „${abgleich.vorhanden.titel}“`);
        }

        const geltendeAngabe = mehrfach
          ? mehrfach.nachIndex
            ? `die Zeile mit ${art === 'verzeichnis' ? 'der höchsten Ausgabe' : 'dem höchsten Index'} (${wert(mitInhalt[mehrfach.stelle], 'index') || 'ohne'})`
            : 'die erste Zeile – die Angaben zu Index bzw. Ausgabe lassen sich nicht vergleichen'
          : '';
        if (amEnde.gruppe) {
          if (wiederholt && abgleich.stand !== 'gleich') {
            hinweise.push(
              `${art === 'verzeichnis' ? 'Weitere Ausgabe desselben Planverzeichnisses' : 'Weiterer Index desselben Plans'} – übernommen wird ${geltendeAngabe}`,
            );
          }
        } else if (mehrfach) {
          hinweise.push(
            wiederholt
              ? `Codierung kommt in der Datei mehrfach vor – übernommen wird ${geltendeAngabe}`
              : `Codierung kommt in der Datei mehrfach vor – diese Zeile gilt (${
                  !mehrfach.nachIndex ? 'die erste' : art === 'verzeichnis' ? 'höchste Ausgabe' : 'höchster Index'
                })${
                  mehrfach.auchEntfallen ? ', eine andere nennt den Plan entfallen' : ''
                }`,
          );
        }

        if (abgleich.stand === 'neu' && parentNummer && art !== 'plan') {
          hinweise.push('nur Pläne können einem Planverzeichnis zugeordnet werden');
        }

        const { vorlage, mehrdeutig } = workflow ? genannterWorkflow(workflow) : { vorlage: undefined, mehrdeutig: false };

        // „KW 12“ ginge am neuen Eintrag sonst verloren (die Bemerkung geht nur in neue Einträge)
        const bemerkung = ohneBeispielVermerk(wert(zeile, 'bemerkung'));
        const lautListe = keinDatum
          .filter(({ roh }) => /[\p{L}\d]/u.test(roh) && !bemerkung.toLowerCase().includes(roh.toLowerCase()))
          .map(({ label, roh }) => `${label} laut Liste: ${roh}`);

        const waehlbar = abgleich.stand !== 'gleich' && !wiederholt;
        const beispiel = inDatei[i].beispiel && abgleich.stand !== 'index';
        return {
          stelle: i,
          wiederholung: wiederholt ? `Wiederholung in der Datei – übernommen wird ${geltendeAngabe}` : null,
          doc: {
            projectId: project.id,
            kind: art,
            nummer,
            titel: eintrag.titel || nummer,
            index: eintrag.index,
            gewerk: eintrag.gewerk,
            planungsphase: eintrag.planungsphase,
            eingangSoll,
            datum: ausgabe,
            bemerkung: [bemerkung, ...lautListe].filter(Boolean).join('\n'),
          },
          eintrag,
          parentNummer: art === 'plan' ? parentNummer : '',
          paketName: art === 'paket' ? '' : paketName,
          bemerkungRoh: bemerkung,
          workflow,
          workflowId: vorlage?.id ?? null,
          workflowUnklar: !workflow || vorlage ? null : mehrdeutig ? 'gibt es mehrfach' : 'ist nicht hinterlegt',
          // An einem Beispiel ist nichts zu prüfen
          hinweise: beispiel ? [] : hinweise,
          abgleich,
          waehlbar,
          vorgewaehlt: waehlbar && !beispiel && !abgleich.aelterStand && wenigAngaben !== 'keinPlan' && !planEntfaellt,
          wenigAngaben,
          beispiel,
          entfallen: planEntfaellt,
          ohneCodierung,
          datumEntfaellt,
          ohneEingang: keinDatum.some(({ label }) => label === 'Eingang Soll'),
        };
      });

      return { zeilen: ergebnis };
    } catch (e) {
      return { zeilen: [], fehler: e instanceof Error ? e.message : 'Die Datei konnte nicht gelesen werden.' };
    }
  };

  /**
   * Die Vorschau folgt dem aktuellen Bestand – auch dem, den ein anderes Fenster speichert, während der Dialog offen
   * ist. Festgehalten legte „übernehmen“ sonst an, was es inzwischen gibt, und änderte, was es nicht mehr gibt.
   */
  const auswertung = useMemo(() => (gelesen ? auswerten(gelesen, gemerkt) : null), [gelesen, gemerkt, data]);
  const vorschau = useMemo(() => auswertung?.zeilen ?? [], [auswertung]);
  const tabelle = auswertung?.keineListe ? null : gelesen;
  const fehler = meldung || (auswertung?.fehler ?? '');
  /** Gewählte Zeilen (Stelle in der Vorschau): die vorgewählten, soweit niemand sie umgeschaltet hat. */
  const gewaehlt = useMemo(
    () => new Set(vorschau.flatMap((z, i) => (z.waehlbar && (vonHand.get(i) ?? z.vorgewaehlt) ? [i] : []))),
    [vorschau, vonHand],
  );

  const bestand = useMemo(() => {
    const geltende = vorschau.filter((z) => !z.beispiel && !z.wiederholung);
    return importBestand(vorhandene, data.runs, verzeichnisseMitAndererAusgabe(geltende, vorhandene, data.runs));
  }, [vorschau, data, project.id]);
  /**
   * Was für die neuen Einträge gilt (`importEinordnung`) – Vorschau und `eintragen` lesen dieselbe. Eine nicht gewählte
   * Zeile zeigt, was gälte, wenn man sie dazunähme.
   */
  const { einordnung, einordnungVon } = useMemo(() => {
    const einordnen = (zeilen: Zeile[]) => importEinordnung(zeilen, bestand, neustart, today());
    const gewaehlte = vorschau.filter((z) => gewaehlt.has(z.stelle));
    const einordnung = einordnen(gewaehlte);
    const dazu = new Map<Zeile, typeof einordnung>();
    const einordnungVon = (z: Zeile) => {
      if (gewaehlt.has(z.stelle) || z.abgleich.stand === 'gleich') return einordnung;
      if (!dazu.has(z)) dazu.set(z, einordnen([...einordnung.betrifft(z), z].sort((a, b) => a.stelle - b.stelle)));
      return dazu.get(z)!;
    };
    return { einordnung, einordnungVon };
  }, [vorschau, gewaehlt, ohneNeustart, bestand]);
  const eingangSollVon = (z: Zeile) => einordnungVon(z).eingangSollVon(z);
  /** Das Eingang Soll, das ein vorhandenes Planverzeichnis mit seinem ersten Planlauf von den neuen Plänen übernimmt. */
  const eingangSollVonPlaenen = (z: Zeile) =>
    z.abgleich.stand === 'aendern' && !z.eintrag.eingangSoll ? eingangSollVon(z) : null;

  /** Startet mit der Zeile ein Planlauf nach dem im Dialog gewählten Workflow – ihr eigener oder der ihres Verzeichnisses? */
  const startetNachDialog = (z: Zeile): boolean => {
    if (!standard || !z.waehlbar) return false;
    if (startetLauf(z)) return laufWorkflow(z) === standard;
    const verzeichnis = z.abgleich.stand === 'neu' ? einordnungVon(z).verzeichnisVon(z) : undefined;
    return verzeichnis?.lauf === 'erster' && !verzeichnis.zeile && !verzeichnis.startzeile && verzeichnis.plaene[0] === z;
  };

  /**
   * Das Planverzeichnis, das ein neuer Plan nennt, mit der Codierung, die es nach dem Übernehmen trägt – die Liste kann
   * es mit einer anderen Ausgabe am Ende nennen (`verzeichnisseMitAndererAusgabe`).
   */
  const verzeichnisName = (z: Zeile): string => {
    const doc = einordnungVon(z).verzeichnisVon(z)?.vorhanden;
    const genannt = codierungSchluessel(z.parentNummer);
    if (!doc || [doc.nummer, doc.titel].some((name) => codierungSchluessel(name) === genannt)) return z.parentNummer;
    const umbenannt = vorschau.find(
      (v) => v.abgleich.vorhanden === doc && gewaehlt.has(v.stelle) && v.abgleich.aenderungen.some((a) => a.feld === 'nummer'),
    );
    return umbenannt?.eintrag.nummer ?? doc.nummer;
  };

  /** Was die geltenden Zeilen zu vorhandenen Einträgen anders nennen und der Import nicht übernimmt (`nurFuerNeue`), je Stelle. */
  const nichtUebernommen = useMemo(
    () => vorschau.map((z) => (z.beispiel || z.wiederholung || z.entfallen ? null : nurFuerNeue(z, bestand))),
    [vorschau, bestand],
  );

  /** Alle Hinweise einer Zeile: die zur Zeile selbst und was mit Workflow, Planpaket und Planverzeichnis geschieht. */
  const hinweiseVon = (z: Zeile): string[] => {
    // An einem Beispiel ist nichts zu prüfen
    if (z.beispiel) return z.hinweise;
    const anders = nichtUebernommen[z.stelle]?.verzeichnis;
    const eigene = anders
      ? [
          ...z.hinweise,
          `Planverzeichnis laut Liste: ${anders.liste}, in KaPlan: ${anders.kaplan} – bleibt; ändern in der Planliste über „Planverzeichnis zuordnen …“`,
        ]
      : z.hinweise;
    if (z.abgleich.stand === 'gleich') return eigene;
    const workflow = z.workflowUnklar
      ? [`Workflow „${z.workflow}“ ${z.workflowUnklar}${startetNachDialog(z) ? ' – es gilt der im Dialog gewählte' : ''}`]
      : [];
    // Was nicht übernommen wird, legt nichts an
    if (!z.waehlbar || z.abgleich.stand !== 'neu') return [...eigene, ...workflow];
    const gilt = einordnungVon(z);
    const verzeichnis = gilt.verzeichnisVon(z);
    const genannt = gilt.genanntesPaket(z);
    const paket = gilt.paketVon(z);
    const entsteht = (ziel: ImportZiel<Zeile>) => !ziel.vorhanden && !ziel.zeile;
    const hinweise = [...z.hinweise];
    if (genannt && genannt !== paket) {
      hinweise.push(
        `Planpaket „${z.paketName}“ gilt nicht – der Plan folgt seinem Planverzeichnis (${paket ? `„${paket.name}“` : 'ohne Planpaket'})`,
      );
    } else if (genannt && entsteht(genannt)) {
      hinweise.push(`Planpaket „${genannt.name}“ wird angelegt`);
    }
    if (verzeichnis && z.parentNummer) {
      if (entsteht(verzeichnis)) {
        hinweise.push(`Planverzeichnis „${verzeichnis.name}“ wird angelegt`);
      } else if (verzeichnis.vorhanden && verzeichnis.lauf === 'erster') {
        hinweise.push(
          `Planverzeichnis „${verzeichnisName(z)}“ startet seinen Planlauf${
            verzeichnis.vonPlaenen && verzeichnis.eingangSoll ? ` mit Eingang Soll ${formatDate(verzeichnis.eingangSoll)}` : ''
          }`,
        );
      }
      const beendet = gilt.verzeichnisBeendet(z);
      if (beendet) hinweise.push(`Der Planlauf von „${verzeichnisName(z)}“ ist ${beendet} – der Plan bekommt einen eigenen`);
    }
    return [...hinweise, ...workflow];
  };
  /** Die Hinweise je Stelle in der Vorschau. */
  const hinweise = vorschau.map(hinweiseVon);
  /**
   * Die neue Zeile nennt als Eingang Soll kein Datum („KW 12“), und der Planlauf rechnet deshalb ab heute – ihr eigener
   * oder der, den ihr Planverzeichnis mit dieser Liste ohne Eingang Soll beginnt.
   */
  const terminAbHeute = (z: Zeile): boolean => {
    if (!z.ohneEingang || !z.waehlbar || z.abgleich.stand !== 'neu') return false;
    const gilt = einordnungVon(z);
    const art = gilt.laufArt(z);
    if (art === 'eigen') return !gilt.eingangSollVon(z);
    const verzeichnis = gilt.verzeichnisVon(z);
    return art === 'mit' && (verzeichnis?.lauf === 'erster' || verzeichnis?.lauf === 'neuer') && !verzeichnis.eingangSoll;
  };

  // Eine gelesene Datei allein ist schnell wieder gewählt – gefragt wird nach dem, was an der Vorschau von Hand gemacht ist:
  // andere Haken als die vorgewählten (alle abgewählt ist keine Auswahl) und zugeordnete Spalten
  const andereZeilen =
    gewaehlt.size > 0 && (ohneNeustart.size > 0 || vorschau.some((z, i) => gewaehlt.has(i) !== z.vorgewaehlt));
  const verwerfen = useVerwerfenFrage({
    geaendert: useAusgangsstand(gemerkt).geaendert || andereZeilen,
    text: 'Die Auswahl der Zeilen und die Zuordnung der Spalten gehen verloren.',
    onClose,
  });

  /**
   * Gewerk für neue Einträge, deren Zeile keines nennt: das im Dialog gewählte, solange nichts gewählt ist
   * (`null`) das der Datei (`gewerkDerDatei`). Die Wahl gilt für das gelesene Blatt.
   */
  const [gewerkWahl, setGewerkWahl] = useState<string | null>(null);
  const gewerkVorwahl = gewerkWieInListe(gewerke, gewerkDerDatei(vorschau.filter((z) => !z.beispiel)));
  /** Neue Zeile ohne Gewerk – für sie gilt das Feld. */
  const gewerkFehlt = (z: Zeile) => z.abgleich.stand === 'neu' && !z.wiederholung && !z.doc.gewerk;
  /** Gefragt wird nach dem Gewerk nur für Pläne und Planverzeichnisse, die der Import anlegen soll – ein Planpaket braucht keines. */
  const gewerkGefragt = vorschau.some(
    (z, i) => gewerkFehlt(z) && z.doc.kind !== 'paket' && (z.vorgewaehlt || gewaehlt.has(i)),
  );
  const standardGewerk = gewerkGefragt ? (gewerkWahl ?? gewerkVorwahl) : '';
  /** Das Gewerk, das mit einer Zeile gilt: das der Zeile, sonst – nur für neue Einträge – das im Dialog gewählte. */
  const gewerkVon = (z: Zeile): string => (gewerkFehlt(z) ? standardGewerk : z.doc.gewerk);

  /**
   * Vorhandene Einträge, deren Eingang Soll in der Datei steht – es gilt: Ändert sie zugleich das ihres
   * Verzeichnisses oder nennt für dieses eine neue Ausgabe, geht der Plan nicht mit. Sonst stünde er gegen seine
   * Zeile, und der nächste Import meldete eine Änderung. Eine abgewählte Zeile gilt nur, wenn sie das Datum
   * nennt, das schon am Plan steht.
   */
  const eigenesEingangSoll = new Set<ID>(
    vorschau.flatMap((z, i) => {
      const { vorhanden } = z.abgleich;
      const tag = z.wiederholung ? null : z.eintrag.eingangSoll;
      const gilt = (z.waehlbar && gewaehlt.has(i)) || vorhanden?.eingangSoll === tag;
      return vorhanden && tag && gilt ? [vorhanden.id] : [];
    }),
  );
  /**
   * Mitlaufende Pläne eines gebündelten Verzeichnisses, deren Eingang Soll sich mit der Zeile ändert, ohne dass
   * die Datei eines für sie nennt: bei der neuen Ausgabe alle (neuerIndexStarten), sonst die mit dem bisherigen
   * Datum des Verzeichnisses (updateDocument, `plaeneMitEingangSoll`). Vorschau und Kurzmeldung nennen ihre Zahl.
   */
  const mitgehend = (z: Zeile): PlanDocument[] => {
    const { stand, vorhanden, aenderungen } = z.abgleich;
    if (vorhanden?.kind !== 'verzeichnis') return [];
    const ausgabe = stand === 'index';
    if (!ausgabe && !aenderungen.some((a) => a.feld === 'eingangSoll')) return [];
    const neu = ausgabe ? neuerIndexEingang(z, today()) : z.eintrag.eingangSoll;
    const plaene = ausgabe
      ? vorhandene.filter((d) => d.kind === 'plan' && d.parentId === vorhanden.id && !hatEigenenPlanlauf(d, vorhandene))
      : plaeneMitEingangSoll(vorhandene, vorhanden);
    return plaene.filter((d) => !eigenesEingangSoll.has(d.id) && (d.eingangSoll ?? null) !== neu);
  };
  /** „neuer Index“ bzw. „neue Ausgabe“ in der Form, die der Satz braucht – je nachdem, welche Arten die Zeilen treffen. */
  const nachArt = (zeilen: Zeile[], index: string, ausgabe: string) => {
    const verzeichnisse = zeilen.filter((z) => z.abgleich.vorhanden?.kind === 'verzeichnis').length;
    return verzeichnisse === 0 ? index : verzeichnisse === zeilen.length ? ausgabe : `${index} bzw. ${ausgabe}`;
  };

  /**
   * Alles in einer Änderung: Je Zeile einzeln zog der Store jedes Mal alle Planläufe nach – das blockierte die
   * Seite. Ein unerwarteter Fehler ändert deshalb nichts (`inEinerAenderung`: ganz oder gar nicht); der Dialog
   * bleibt mit Datei und Auswahl offen und meldet ihn.
   */
  const uebernehmen = () => {
    setMeldung('');
    let ergebnis: string;
    try {
      ergebnis = inEinerAenderung(eintragen);
    } catch (e) {
      console.error(e);
      setMeldung('Die Zeilen ließen sich nicht übernehmen – die Planliste ist unverändert.');
      // Die Meldung steht oben, der Knopf unten: bei einer langen Liste wäre sie nicht zu sehen
      requestAnimationFrame(() => fehlerRef.current?.scrollIntoView({ block: 'center' }));
      return;
    }
    melden(ergebnis);
    onClose();
  };

  /** Überträgt die gewählten Zeilen in den Bestand; liefert die Abschlussmeldung. */
  const eintragen: Sammlung<string> = (
    { addDocument, updateDocument, eintragBerichtigen, addRun, updateRun, neuerIndexStarten, updateProject },
    zwischenstand,
  ) => {
    // Die Zuordnung von Hand merkt sich das Projekt erst jetzt, und nur für die Kopfzeile, die übernommen wird
    const merken = spaltenMerken(project.importSpalten?.plaene ?? {}, gemerkt, kopfDerTabelle);
    if (merken) {
      updateProject(project.id, {
        importSpalten: { ...project.importSpalten, plaene: Object.keys(merken).length > 0 ? merken : undefined },
      });
    }
    const auswahl = vorschau.filter((z, i) => z.waehlbar && gewaehlt.has(i));
    const neueZeilen = auswahl.filter((z) => z.abgleich.stand === 'neu');
    // Erst die übergeordneten Einträge, damit die Zuordnung greifen kann
    const reihenfolge = [...neueZeilen].sort((a, b) => (a.parentNummer ? 1 : 0) - (b.parentNummer ? 1 : 0));
    /** Neu angelegter Eintrag je Zeile – die Codierung kann fehlen. */
    const ids = new Map<Zeile, string>();
    for (const z of reihenfolge) {
      ids.set(
        z,
        addDocument({ ...z.doc, eingangSoll: eingangSollVon(z), gewerk: gewerkVon(z), parentId: null, paketId: null }),
      );
    }

    const gestartet = new Set<string>();
    /** Gestartete Läufe mit Schritten ohne Person – für die Abschlussmeldung. */
    const luecken: string[] = [];
    /** Startet den Planlauf eines Eintrags nach dem Workflow seiner Zeile – je Eintrag einmal. */
    const laufStarten = (
      documentId: string,
      eintrag: { kind: DocumentKind; nummer: string; titel: string; index: string; gewerk: string },
      workflow: ProcessTemplate | undefined,
      bemerkung?: string,
    ) => {
      if (!workflow || gestartet.has(documentId)) return;
      gestartet.add(documentId);
      const roh = planlaufAusWorkflow(
        workflow,
        { ...eintrag, projectId: project.id, documentId },
        kontakte,
        rollen,
        today(),
        () => newId('rs'),
      );
      const lauf = bemerkung ? { ...roh, bemerkung } : roh;
      const ohne = schritteOhnePerson(
        lauf.steps.filter((s) => !(s.contactManuell && s.contactId)).map((s) => s.roleName),
        eintrag.gewerk,
        kontakte,
        rollen,
      );
      if (ohne.anzahl > 0) luecken.push(eintrag.nummer || eintrag.titel);
      addRun(lauf);
    };
    /** Pakete und Verzeichnisse, die der Import anlegt, weil die Liste sie nur nennt. */
    const ergaenzt = new Map<ImportZiel<Zeile>, string>();
    /**
     * Die Kennung eines genannten Pakets bzw. Verzeichnisses. Eines, das es noch nicht gibt, entsteht jetzt – mit dem
     * Gewerk der ersten Zeile, die es nennt, damit die Zuordnung nicht verloren geht.
     */
    const kennung = (ziel: ImportZiel<Zeile>, z: Zeile, werte: Partial<PlanDocument> & Pick<PlanDocument, 'kind'>): string => {
      const schonDa = ziel.vorhanden?.id ?? (ziel.zeile && ids.get(ziel.zeile)) ?? ergaenzt.get(ziel);
      if (schonDa) return schonDa;
      const neu = {
        projectId: project.id,
        parentId: null,
        paketId: null,
        nummer: '',
        titel: ziel.name,
        index: '',
        gewerk: gewerkVon(z),
        planungsphase: '',
        eingangSoll: null,
        datum: null,
        bemerkung: 'beim Import angelegt',
        ...werte,
      };
      const id = addDocument(neu);
      ergaenzt.set(ziel, id);
      // Ein neues Verzeichnis läuft gebündelt und startet seinen Planlauf sofort – nach dem Workflow dieser Zeile
      if (neu.kind === 'verzeichnis') laufStarten(id, neu, workflowVon(z));
      return id;
    };

    for (const z of reihenfolge) {
      const eigeneId = ids.get(z)!;

      // Zuordnungen nachziehen; fehlende Pakete und Verzeichnisse entstehen dabei. Ein Plan steht im Planpaket seines
      // Verzeichnisses (`importEinordnung`)
      const paket = einordnung.paketVon(z);
      const paketId = paket ? kennung(paket, z, { kind: 'paket' }) : null;
      const verzeichnis = z.parentNummer ? einordnung.verzeichnisVon(z) : undefined;
      const parentId = verzeichnis
        ? kennung(verzeichnis, z, { kind: 'verzeichnis', nummer: verzeichnis.name, eingangSoll: verzeichnis.eingangSoll, paketId })
        : null;
      if (parentId || paketId) {
        updateDocument(eigeneId, { parentId, paketId, ...(einordnung.verzeichnisBeendet(z) ? { eigenerLauf: true } : {}) });
      }

      // Ein vorhandenes gebündeltes Verzeichnis ohne Planlauf startet ihn jetzt – sonst liefe der Plan nirgends mit.
      // Steht es selbst in der Liste, startet ihn seine Zeile (unten), nach dem Workflow, den sie nennt
      const eltern = verzeichnis?.vorhanden;
      if (verzeichnis && eltern && verzeichnis.lauf === 'erster' && !verzeichnis.startzeile && !gestartet.has(eltern.id)) {
        if (verzeichnis.vonPlaenen) updateDocument(eltern.id, { eingangSoll: verzeichnis.eingangSoll });
        laufStarten(eltern.id, eltern, workflowVon(z));
      }

      // Jeder Eintrag mit eigenem Planlauf startet ihn sofort
      if (einordnung.laufArt(z) === 'eigen') laufStarten(eigeneId, { ...z.doc, gewerk: gewerkVon(z) }, workflowVon(z));
    }

    // Neuer Index bzw. neue Ausgabe (unten): Ein neuer Index mitlaufender Pläne eines
    // Verzeichnisses mit neuer Ausgabe geht mit der Ausgabe – wie im Dialog „Neue Ausgabe“
    // (neuerIndexStarten vermerkt die Pläne im Protokoll des bisherigen Laufs)
    const mitIndex = auswahl.filter((z) => z.abgleich.stand === 'index');
    const neueAusgabe = new Set(mitIndex.map((z) => z.abgleich.vorhanden!.id));
    const planIndexMitAusgabe = new Map<string, Record<string, string>>();

    // Für sich gerechnet: Hat ein neuer Plan oben den Planlauf eines Verzeichnisses gestartet, das die Liste
    // zugleich ändert, steht das geänderte Eingang Soll als eigene Zeile im Protokoll dieses Laufs
    zwischenstand();

    // Eingang Soll aus der Datei gilt am Plan selbst (`eigenesEingangSoll`) – ebenso an den eben angelegten
    const bleiben = new Set([
      ...eigenesEingangSoll,
      ...neueZeilen.flatMap((z) => (z.eintrag.eingangSoll ? [ids.get(z)!] : [])),
    ]);
    /** Pläne, deren Eingang Soll mit ihrem Verzeichnis gegangen ist – für die Abschlussmeldung. */
    let mitgegangen = 0;

    // Vorhandene Einträge: geänderte Stammdaten übernehmen, einen fehlenden Planlauf starten
    const geaendert = auswahl.filter((z) => z.abgleich.stand === 'aendern');
    for (const z of geaendert) {
      const doc = z.abgleich.vorhanden!;
      let aenderungen = z.abgleich.aenderungen;
      const indexAenderung = aenderungen.find((a) => a.feld === 'index');
      if (
        indexAenderung &&
        doc.kind === 'plan' &&
        doc.parentId &&
        neueAusgabe.has(doc.parentId) &&
        !hatEigenenPlanlauf(doc, data.documents)
      ) {
        planIndexMitAusgabe.set(doc.parentId, { ...planIndexMitAusgabe.get(doc.parentId), [doc.id]: z.eintrag.index.trim() });
        aenderungen = aenderungen.filter((a) => a !== indexAenderung);
      }
      const patch = aenderungenAlsEintrag(aenderungen, z.eintrag);
      const vonPlaenen = eingangSollVonPlaenen(z);
      if (vonPlaenen) patch.eingangSoll = vonPlaenen;
      // Ersatzlos abgebrochen, neuer Index: Der abgebrochene Lauf behält das Eingang Soll seines Index
      // (Terminnachweis, wie beim neuen Index), dann startet der neue Planlauf
      const abgebrochen = neustart(z) ? z.abgleich.abgebrochenerLauf : undefined;
      if (abgebrochen && abgebrochen.eingangSollFest === undefined && 'eingangSoll' in patch) {
        updateRun(abgebrochen.id, { eingangSollFest: doc.eingangSoll ?? null });
      }
      // Der erste Index geht auch in den laufenden Planlauf – Name und Index wie nach „Nur berichtigen“
      const aendern = z.abgleich.indexNachtrag ? eintragBerichtigen : updateDocument;
      if (Object.keys(patch).length > 0) aendern(doc.id, patch, bleiben);
      mitgegangen += mitgehend(z).length;
      if (z.abgleich.laufStarten) laufStarten(doc.id, { ...doc, ...patch }, workflowVon(z));
      if (abgebrochen) {
        const vorher = (doc.index ?? '').trim();
        laufStarten(
          doc.id,
          { ...doc, ...patch },
          neustartWorkflow(z),
          `Neuer Planlauf mit ${INDEX_LABEL[doc.kind]} ${z.eintrag.index.trim()} laut Planliste „${datei}“ – „${abgebrochen.name}“${
            vorher ? ` (${INDEX_LABEL[doc.kind]} ${vorher})` : ''
          } war ersatzlos abgebrochen`,
        );
      }
    }

    // Neuer Index bzw. neue Ausgabe: neuer Planlauf wie über „Neuer Index …“
    let indexGestartet = 0;
    let abgebrochene = 0;
    for (const z of mitIndex) {
      const doc = z.abgleich.vorhanden!;
      const run = z.abgleich.indexLauf!;
      const patch = aenderungenAlsEintrag(
        z.abgleich.aenderungen.filter((a) => a.feld !== 'eingangSoll'),
        z.eintrag,
      );
      const gewerk = patch.gewerk ?? doc.gewerk;
      const wf = indexWorkflow(z);
      const ablauf = wf
        ? {
            templateId: wf.id,
            templateName: wf.name,
            steps: laufSchritteAusVorlage(
              wf,
              vorlagenSchritte(wf, newId),
              (rolle) => kontaktFuerRolleUndGewerk(kontakte, rollen, rolle, gewerk),
              () => newId('rs'),
            ),
          }
        : undefined;
      const id = neuerIndexStarten(run.id, {
        index: z.eintrag.index,
        grund: `${indexWorte(doc).neu} laut Planliste „${datei}“`,
        eingangSoll: neuerIndexEingang(z, today()),
        ablauf,
        eintrag: patch,
        plaene: planIndexMitAusgabe.get(doc.id),
        eigenesEingangSoll: bleiben,
      });
      if (!id) continue;
      indexGestartet += 1;
      if (run.status === 'laufend') abgebrochene += 1;
      mitgegangen += mitgehend(z).length;
      if (ohnePerson(z)) luecken.push((patch.nummer ?? doc.nummer) || doc.titel);
    }

    const teile: string[] = [];
    if (neueZeilen.length > 0) teile.push(`${eintraege(neueZeilen.length)} angelegt`);
    if (geaendert.length > 0) teile.push(`${geaendert.length} geändert`);
    if (indexGestartet > 0) {
      const laufende = abgebrochene === 1 ? '1 laufender Planlauf' : `${abgebrochene} laufende Planläufe`;
      teile.push(
        `${indexGestartet} mit ${nachArt(mitIndex, 'neuem Index', 'neuer Ausgabe')}${
          abgebrochene > 0 ? ` (${laufende} abgebrochen)` : ''
        }`,
      );
    }
    if (mitgegangen > 0) {
      teile.push(`${mitgegangen === 1 ? '1 mitlaufender Plan' : `${mitgegangen} mitlaufende Pläne`} mit geändertem Eingang Soll`);
    }
    if (ergaenzt.size > 0) {
      teile.push(`${ergaenzt.size === 1 ? '1 Paket bzw. Verzeichnis' : `${ergaenzt.size} Pakete bzw. Verzeichnisse`} ergänzt`);
    }
    const laeufe = gestartet.size + indexGestartet;
    if (laeufe > 0) teile.push(`${laeufe} ${laeufe === 1 ? 'Planlauf' : 'Planläufe'} gestartet`);
    const lueckenText =
      luecken.length > 0
        ? ` ${luecken.length === 1 ? 'Einer' : luecken.length} davon mit Schritten ohne Person: ${luecken
            .slice(0, 3)
            .join(', ')}${luecken.length > 3 ? ' …' : ''}.`
        : '';
    return `${teile.join(', ') || 'Nichts übernommen'}.${lueckenText}${nichtMehrGefuehrtMeldung(nichtMehrGefuehrt)}`;
  };

  /**
   * Einträge mit laufendem Planlauf, die die Liste nicht mehr führt. Als genannt zählt jeder Eintrag, den eine
   * Zeile meint – auch eine abgewählte oder doppelte –, und jedes Planverzeichnis, das die gleichnamige Spalte nennt.
   */
  const lautDatei = useMemo<NichtMehrGefuehrt>(() => {
    const genannt = new Set<ID>();
    const entfallen = new Set<PlanDocument>();
    for (const z of vorschau) {
      const { vorhanden } = z.abgleich;
      const eltern = z.parentNummer ? bestand.verzeichnis(z.parentNummer) : undefined;
      if (eltern) genannt.add(eltern.id);
      if (!vorhanden) continue;
      genannt.add(vorhanden.id);
      if (z.entfallen && !z.wiederholung && aktuellerEigenerLauf(vorhanden, vorhandene, data.runs)?.status === 'laufend') {
        entfallen.add(vorhanden);
      }
    }
    return { fehlend: nichtInDerDatei(genannt, vorhandene, data.runs), entfallen: [...entfallen] };
  }, [vorschau, data]);
  /** Einträge, für die eine gewählte Zeile einen neuen Index startet – ihr bisheriger Planlauf läuft nicht weiter. */
  const mitNeuemIndex = new Set(
    vorschau.filter((z, i) => z.waehlbar && gewaehlt.has(i) && z.abgleich.indexLauf).map((z) => z.abgleich.vorhanden),
  );
  /** Was nach dem Übernehmen gilt: ohne die, deren Zeile jemand trotz „entfällt“ mit neuem Index gewählt hat. */
  const nichtMehrGefuehrt = { ...lautDatei, entfallen: lautDatei.entfallen.filter((d) => !mitNeuemIndex.has(d)) };

  /** Unverändert und ohne Hinweis – erscheint erst mit „Unveränderte Zeilen zeigen“. */
  const ruhig = (z: Zeile) => z.abgleich.stand === 'gleich' && hinweise[z.stelle].length === 0;
  const anzahlRuhig = vorschau.filter(ruhig).length;
  /** Zeilen mit Hinweisen zur Zeile selbst – die Besetzung zählt hier nicht, sie steht einmal über der Tabelle. */
  const mitHinweis = hinweise.filter((h) => h.length > 0).length;
  /** Wählbare Zeilen, die die Vorschau nicht vorgewählt hat (auffällig wenig Angaben, älterer Stand) – die Leiste nennt sie, die Beispiele die Zählzeile. */
  const nichtVorgewaehlt = vorschau.filter((z) => z.waehlbar && !z.vorgewaehlt && !z.beispiel).length;
  const sichtbar = vorschau.flatMap((z, i) => (unveraenderteZeigen || !ruhig(z) ? [{ z, i }] : []));
  const anzahlGewaehlt = vorschau.filter((z, i) => z.waehlbar && gewaehlt.has(i)).length;
  /** Zeilen, deren Index nur vermutlich derselbe ist wie in KaPlan (`gleicherIndexStand`: „A“ und „a“) – einmal über der Tabelle genannt. */
  const vermutlichGleich = vorschau.filter((z) => z.abgleich.schreibweise === 'vermutlich' && !z.wiederholung);
  /** Gewählte Zeilen, deren neuer Index einen laufenden Planlauf mit erledigten Schritten abbricht – das lässt sich nicht zurücknehmen. */
  const brichtAb = vorschau.filter(
    (z, i) =>
      z.waehlbar &&
      gewaehlt.has(i) &&
      z.abgleich.indexLauf?.status === 'laufend' &&
      z.abgleich.indexLauf.steps.some(istErledigt),
  );
  /**
   * Besetzung: Planläufe der gewählten Zeilen, die Schritte ohne Person hätten, und die Funktionen,
   * die dafür noch zu besetzen sind – gezählt je Zeile mit `ohnePerson` (schritteOhnePerson).
   */
  const unbesetzt = vorschau.flatMap((z, i) => {
    const o = z.waehlbar && gewaehlt.has(i) ? ohnePerson(z) : null;
    return o ? [o] : [];
  });
  /** Neue Einträge der Auswahl, für die das Feld „Gewerk für Einträge ohne Angabe“ gilt. */
  const anzahlGewerkFehlt = vorschau.filter((z, i) => gewaehlt.has(i) && gewerkFehlt(z)).length;
  const unbesetzteFunktionen = [...new Set(unbesetzt.flatMap((o) => o.funktionen))];
  /**
   * Passen die gewählten Zeilen voraussichtlich nicht in den Speicher des Browsers: wie viele Planläufe sie
   * starten – samt denen der Verzeichnisse, deren Planlauf erst ein Plan startet – und für wie viele der Platz reicht.
   */
  const zuVoll = useMemo(() => {
    const zeilen = vorschau.filter((z, i) => z.waehlbar && gewaehlt.has(i));
    const neue = zeilen.filter((z) => z.abgleich.stand === 'neu');
    const je = new Map<ProcessTemplate, number>();
    const nachWorkflow = (w: ProcessTemplate) => {
      if (!je.has(w)) je.set(w, frischeLauflaenge(w, kontakte, rollen));
      return je.get(w)!;
    };
    const laeufe = zeilen.filter(startetLauf).map((z) => {
      const workflow = laufWorkflow(z);
      return workflow ? nachWorkflow(workflow) : z.abgleich.indexLauf ? lauflaenge(z.abgleich.indexLauf) : 0;
    });
    // Dazu die Verzeichnisse, deren Planlauf erst ein Plan startet – nach dem Workflow des ersten, der sie nennt
    const ohneZeile = einordnung.verzeichnisse.filter((v) => v.lauf === 'erster' && !v.zeile && !v.startzeile);
    for (const v of ohneZeile) {
      const workflow = workflowVon(v.plaene[0]);
      if (workflow) laeufe.push(nachWorkflow(workflow));
    }
    const platz = importPlatz({ eintraege: neue.length + ohneZeile.filter((v) => !v.vorhanden).length, laeufe });
    return platz === null ? null : { platz, laeufe: laeufe.length };
  }, [einordnung, standard?.id, data]);
  const waehlbarSichtbar = sichtbar.filter(({ z }) => z.waehlbar).map(({ i }) => i);
  /** Was „Alle übernehmbaren Zeilen wählen“ wählt: ohne die Beispiele der Vorlage – außer, die Datei führt nur sie. */
  const eigene = waehlbarSichtbar.filter((i) => !vorschau[i].beispiel);
  const alle = eigene.length > 0 ? eigene : waehlbarSichtbar;
  const alleSichtbarenGewaehlt = alle.length > 0 && alle.every((i) => gewaehlt.has(i));
  const umschalten = (stellen: number[], an: boolean) =>
    setVonHand((alt) => {
      const neu = new Map(alt);
      for (const i of stellen) {
        if (an === vorschau[i].vorgewaehlt) neu.delete(i);
        else neu.set(i, an);
      }
      return neu;
    });
  /**
   * Zeilen je Stand – Wiederholungen einer Codierung der Datei und neue Zeilen, die vermutlich kein Plan
   * sind, und die Beispiele der Vorlage (beides nicht vorgewählt) zählen für sich; „ohne Plancodierung“ und „nur mit Plancodierung und Titel“
   * sind Teile der neuen.
   */
  const wiederholt = (z: Zeile) => !z.waehlbar && z.abgleich.stand !== 'gleich';
  const auffaellig = (z: Zeile) => z.wenigAngaben === 'keinPlan' && !wiederholt(z);
  const beispiele = vorschau.filter((z) => z.beispiel && z.waehlbar).length;
  const zaehle = (stand: ZeilenAbgleich['stand']) =>
    vorschau.filter((z) => z.abgleich.stand === stand && !wiederholt(z) && !auffaellig(z) && !(z.beispiel && z.waehlbar)).length;
  const ohneCodierung = vorschau.filter((z) => z.ohneCodierung && !wiederholt(z)).length;
  const nurNummerUndTitel = vorschau.filter((z) => z.wenigAngaben === 'nurNummerUndTitel' && !wiederholt(z)).length;
  const davon = [
    ohneCodierung > 0 ? `${ohneCodierung} ohne Plancodierung` : '',
    nurNummerUndTitel > 0 ? `${nurNummerUndTitel} nur mit Plancodierung und Titel` : '',
  ].filter(Boolean);
  const stands = [
    { n: zaehle('neu'), text: `neu${davon.length > 0 ? `, davon ${davon.join(', ')}` : ''}` },
    { n: zaehle('aendern'), text: 'ändern' },
    { n: zaehle('index'), text: 'mit neuem Index bzw. neuer Ausgabe' },
    { n: zaehle('gleich'), text: 'unverändert' },
    { n: vorschau.filter(wiederholt).length, text: 'doppelt in der Datei' },
    { n: vorschau.filter(auffaellig).length, text: 'mit auffällig wenig Angaben (nicht vorgewählt)' },
    { n: beispiele, text: `${beispiele === 1 ? 'Beispielzeile' : 'Beispielzeilen'} der Vorlage (nicht vorgewählt)` },
  ].filter((s) => s.n > 0);

  // Spalten der gelesenen Kopfzeile, die kein Feld treffen – die Vorschau nennt sie
  const kopfDerTabelle = tabelle ? (tabelle.zeilen[tabelle.kopfIndex] ?? []) : [];
  const zugeordnet = tabelle ? planSpalten(kopfDerTabelle, SPALTEN, gemerkt) : {};
  const nichtErkannt = tabelle ? nichtZugeordnet(kopfDerTabelle, zugeordnet) : [];
  /** Titel bzw. Eingang Soll, die mit einer nicht erkannten Spalte verloren gingen – dann steht die Zeile der Überschriften im orangen Kasten. */
  const ohneSpalte = useMemo(
    () =>
      tabelle && vorschau.length > 0
        ? nichtErkannteAngaben(kopfDerTabelle, tabelle.zeilen.slice(tabelle.kopfIndex + 1), zugeordnet, gemerkt, today()).map(
            (feld) => `„${SPALTEN[feld][0]}“`,
          )
        : [],
    // Kopfzeile und Zuordnung folgen aus der Tabelle und der Zuordnung von Hand
    [tabelle, vorschau, gemerkt],
  );
  /**
   * „Datum Ausgabe“ führen nur Planverzeichnisse: Zeilen anderer Art, in denen die Spalte der Datei
   * einen Wert hat – er wird nicht übernommen, und das sagt die Vorschau.
   */
  const datumSpalte = zugeordnet.datum !== undefined ? (kopfDerTabelle[zugeordnet.datum] ?? '').trim() : '';
  const datumEntfaellt = (() => {
    const zeilen = vorschau.filter((z) => z.datumEntfaellt);
    const plaene = zeilen.filter((z) => z.doc.kind === 'plan').length;
    const pakete = zeilen.length - plaene;
    return [
      plaene > 0 ? (plaene === 1 ? '1 Plan' : `${plaene} Plänen`) : '',
      pakete > 0 ? (pakete === 1 ? '1 Planpaket' : `${pakete} Planpaketen`) : '',
    ]
      .filter(Boolean)
      .join(' und ');
  })();
  /** Planpaket und Bemerkung gelten nur für neue Einträge – einmal für die Liste, nicht an jeder Zeile (`nurFuerNeue`). */
  const nurNeueText = (() => {
    const anders = vorschau.filter((z) => nichtUebernommen[z.stelle]?.paket || nichtUebernommen[z.stelle]?.bemerkung);
    if (anders.length === 0) return null;
    const spalten = [
      anders.some((z) => nichtUebernommen[z.stelle]?.paket) ? 'Planpaket' : '',
      anders.some((z) => nichtUebernommen[z.stelle]?.bemerkung) ? 'Bemerkung' : '',
    ].filter(Boolean);
    return (
      <span className="block">
        {spalten.join(' und ')} {spalten.length > 1 ? 'gelten' : 'gilt'} nur für neue Einträge – bei{' '}
        {anders.length === 1 ? 'einem vorhandenen' : `${anders.length} vorhandenen`} weicht die Liste ab:{' '}
        {anders.slice(0, 3).map((z, i) => (
          <Fragment key={z.stelle}>
            {i > 0 ? ', ' : null}
            <span className="inline-block max-w-full">{z.eintrag.nummer.trim() || z.eintrag.titel.trim()}</span>
          </Fragment>
        ))}
        {undWeitere(anders.map((z) => z.doc), 3)}.
      </span>
    );
  })();
  /**
   * „Spalten zuordnen“ übernommen: Die Zuordnung gilt in diesem Dialog sofort, die Vorschau entsteht neu.
   * Das Projekt merkt sie sich erst, wenn der Import übernommen wird (siehe `uebernehmen`).
   */
  const zuordnungUebernehmen = (ergebnis: { kopfIndex: number; gemerkt: GemerkteSpalten }) => {
    setZuordnen(false);
    setGemerkt(ergebnis.gemerkt);
    neuBeginnen();
    if (tabelle) {
      // „Zuordnung übernehmen“ bestätigt die gewählte Zeile – auch eine, die der Import nur vermutet hat
      const t = { ...tabelle, kopfIndex: ergebnis.kopfIndex, vermutet: false };
      // Die Zuordnung gehört zu dieser Kopfzeile – für andere Überschriften gilt sie nicht weiter
      setZugeordnetFuer(kopfSignatur(t.zeilen[t.kopfIndex] ?? []));
      setGelesen(t);
    }
  };

  /** „Überschriften aus Zeile …“ mit den nicht erkannten Spalten – grau über der Vorschau oder im orangen Kasten (`ohneSpalte`). */
  const ueberschriftenZeile = (t: Tabelle) => (
    <>
      Überschriften aus Zeile {zeilenNummer(t, t.kopfIndex)}
      {desBlatts(t)}
      {nichtErkannt.length > 0 ? (
        <>
          {' '}
          · Nicht erkannte Spalten (nicht übernommen): <strong>{nichtErkannt.join(', ')}</strong>
        </>
      ) : (
        ' · alle Spalten erkannt'
      )}
      {datumEntfaellt ? (
        <span className="block">
          Spalte „{datumSpalte}“: gilt nur für Planverzeichnisse – bei {datumEntfaellt} nicht übernommen.
        </span>
      ) : null}
      {nurNeueText}
    </>
  );

  const indexInKaPlan = (z: Zeile) => (z.abgleich.vorhanden?.index ?? '').trim() || 'ohne';

  /** Zelle „Abgleich“: Stand der Zeile und was sich ändert. */
  const abgleichZelle = (z: Zeile) => {
    const { stand, vorhanden, aenderungen, indexLauf, laufStarten, schreibweise } = z.abgleich;
    // Gedämpft, kein Hinweis der Zeile: Eine umgestellte Liste hätte sonst an jeder Zeile eine Warnung
    const gleicherIndex =
      schreibweise && vorhanden ? (
        <div className="tertiary small">
          {INDEX_LABEL[vorhanden.kind]} {z.eintrag.index.trim()} – in KaPlan {indexInKaPlan(z)},{' '}
          {schreibweise === 'vermutlich' ? 'gilt als derselbe Stand' : 'derselbe Stand'}
        </div>
      ) : null;
    const beispiel = z.beispiel ? <div className="tertiary small">Beispielzeile der Vorlage</div> : null;
    if (stand === 'neu') {
      return (
        <>
          <Badge ton="blue">neu</Badge>
          {beispiel}
        </>
      );
    }
    if (stand === 'gleich') {
      return (
        <>
          <Badge>unverändert</Badge>
          {gleicherIndex ?? (vorhanden ? <div className="tertiary small">schon in der Planliste</div> : null)}
        </>
      );
    }
    const label = vorhanden ? INDEX_LABEL[vorhanden.kind] : 'Index';
    const eingang = neuerIndexEingang(z, today());
    const mitlaufende = mitgehend(z).length;
    const abgebrochen = z.abgleich.abgebrochenerLauf;
    const vonPlaenen = eingangSollVonPlaenen(z);
    return (
      <>
        <Badge ton={stand === 'index' ? 'purple' : 'orange'}>
          {stand === 'index' ? indexWorte(vorhanden).neuKlein : 'ändert'}
        </Badge>
        {z.abgleich.aelterStand ? <div className="tertiary small">älterer Stand – nicht vorgewählt</div> : beispiel}
        <div className="small" style={{ marginTop: 4 }}>
          {stand === 'index' ? (
            <div>
              {label} {indexInKaPlan(z)} → {z.eintrag.index.trim()} – neuer Planlauf
              {indexLauf?.status === 'laufend'
                ? `, der laufende (${indexLauf.steps.filter(istErledigt).length} von ${indexLauf.steps.length} Schritten erledigt) wird abgebrochen`
                : ', der bisherige bleibt abgeschlossen'}
            </div>
          ) : null}
          {aenderungen
            .filter((a) => stand !== 'index' || a.feld !== 'eingangSoll')
            .map((a) => (
              <div key={a.feld}>
                {a.label}: {a.alt} →{a.feld === 'nummer' ? '\u00a0' : ' '}
                {a.neu}
              </div>
            ))}
          {vonPlaenen ? <div>Eingang Soll: – → {formatDate(vonPlaenen)}</div> : null}
          {stand === 'index' ? (
            <div>Eingang Soll des neuen Planlaufs: {eingang ? formatDate(eingang) : 'ohne – Termine ab heute'}</div>
          ) : null}
          {mitlaufende > 0 ? (
            <div className="tertiary">
              {eingang
                ? `${mitlaufende === 1 ? '1 mitlaufender Plan übernimmt' : `${mitlaufende} mitlaufende Pläne übernehmen`} das neue Eingang Soll`
                : `${mitlaufende === 1 ? '1 mitlaufender Plan verliert' : `${mitlaufende} mitlaufende Pläne verlieren`} das bisherige Eingang Soll`}
            </div>
          ) : null}
          {laufStarten ? <div>Planlauf startet</div> : null}
        </div>
        {gleicherIndex}
        {abgebrochen ? (
          <label className="checkbox small" style={{ marginTop: 4 }}>
            <input
              type="checkbox"
              checked={neustart(z)}
              onChange={(e) =>
                setOhneNeustart((alt) => {
                  const neu = new Set(alt);
                  if (e.target.checked) neu.delete(z.stelle);
                  else neu.add(z.stelle);
                  return neu;
                })
              }
            />
            <span>
              Neuen Planlauf starten
              <span className="tertiary">
                {' '}
                – der bisherige wurde ersatzlos abgebrochen; ohne Haken gilt nur{' '}
                {vorhanden?.kind === 'verzeichnis' ? 'die Ausgabe' : 'der Index'}
              </span>
            </span>
          </label>
        ) : null}
      </>
    );
  };

  /** Zelle „Workflow“: nach dem Stand der Zeile. */
  const workflowZelle = (z: Zeile) => {
    const { stand, indexLauf, laufStarten } = z.abgleich;
    if (stand === 'index') {
      const wf = indexWorkflow(z);
      return wf ? workflowName(wf) : `wie bisher: ${indexLauf?.templateName ?? '–'}`;
    }
    const workflow = laufWorkflow(z);
    const name = workflow ? workflowName(workflow) : '–';
    if (neustart(z)) return name;
    const startet = stand === 'neu' ? einordnungVon(z).laufArt(z) : laufStarten ? 'eigen' : 'kein';
    if (stand === 'neu' && startet === 'mit') {
      return (
        <>
          läuft im Verzeichnis mit
          {z.parentNummer ? <div className="tertiary small">untergeordnet: {verzeichnisName(z)}</div> : null}
        </>
      );
    }
    if (startet !== 'eigen') return '–';
    // Nennt die Zeile eines neuen Verzeichnisses kein Planpaket, übernimmt es das seiner Pläne
    const paket = stand === 'neu' && !z.paketName ? einordnungVon(z).paketVon(z) : null;
    return (
      <>
        {name}
        {!vorlagen.some((t) => t.id === z.workflowId) ? <span className="tertiary small"> (gewählter Workflow)</span> : null}
        {paket && !z.parentNummer ? <div className="tertiary small">Planpaket: {paket.name}</div> : null}
        {z.parentNummer ? <div className="tertiary small">untergeordnet: {verzeichnisName(z)}</div> : null}
      </>
    );
  };

  return (
    <Modal
      titel="Pläne aus Excel einlesen"
      sub="Spaltenüberschriften in einer der ersten 15 Zeilen; .xlsx oder .csv"
      wide
      onClose={verwerfen.schliessen}
      klickDanebenSchliesst={false}
      footer={
        <>
          <button type="button" className="btn btn-outline" onClick={vorlage}>
            <Icon name="export" size={14} /> Vorlage
          </button>
          <span className="spacer" />
          <button type="button" className="btn" onClick={verwerfen.schliessen}>
            Abbrechen
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={uebernehmen}
            disabled={anzahlGewaehlt === 0 || !standard}
          >
            {anzahlGewaehlt > 0 ? `${eintraege(anzahlGewaehlt)} übernehmen` : 'Übernehmen'}
          </button>
        </>
      }
    >
      <div className="stack" style={{ gap: 14 }}>
        <div
          // Ist eine Datei gelesen, eine Zeile statt der großen Fläche – sonst läge die Tabelle außer Sicht
          className={`drop-zone ${over ? 'over' : ''} ${datei ? 'flex flex-wrap items-center justify-center gap-x-3 gap-y-0.5 py-3' : ''}`}
          {...alsKnopf(() => inputRef.current?.click())}
          onDragOver={(e) => {
            e.preventDefault();
            setOver(true);
          }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setOver(false);
            const f = e.dataTransfer.files[0];
            if (f) void lies(f);
          }}
        >
          {datei ? (
            <>
              <Icon name="importieren" size={18} strokeWidth={1.6} />
              <strong className="min-w-0 [overflow-wrap:anywhere]">{datei}</strong>
              <span className="small">Andere Datei wählen</span>
            </>
          ) : (
            <>
              <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 8 }}>
                <Icon name="importieren" size={26} strokeWidth={1.4} />
              </div>
              <strong>Excel- oder CSV-Datei hierher ziehen</strong>
              <div className="small">oder klicken, um eine Datei auszuwählen</div>
            </>
          )}
          <input
            ref={inputRef}
            type="file"
            accept=".xlsx,.csv,.txt"
            style={{ display: 'none' }}
            onChange={(e) => {
              const f = e.target.files?.[0];
              // Feld leeren: Sonst meldet der Browser keine Änderung, wenn dieselbe –
              // inzwischen berichtigte – Datei noch einmal gewählt wird
              e.target.value = '';
              if (f) void lies(f);
            }}
          />
        </div>

        <BlattAuswahl blaetter={blaetter} index={blattIndex} onWahl={(index) => blattLesen(blaetter, index)} />

        {fehler ? (
          <div ref={fehlerRef}>
            <Callout ton="error" icon="!" role="alert">
              {fehler}
            </Callout>
          </div>
        ) : null}

        {tabelle ? (
          <div className="row-between wrap" style={{ gap: 10 }}>
            {/* Der Knopf bleibt neben Zeile wie Kasten dasselbe Element – der Fokus kehrt nach „Spalten zuordnen“ zu ihm zurück */}
            {ohneSpalte.length > 0 ? (
              <div className="min-w-0 flex-1 basis-[260px]">
                <Callout ton="warn" icon="!">
                  <strong>
                    Für {ohneSpalte.join(' und ')} ist keine Spalte erkannt – {ohneSpalte.length === 1 ? 'diese Angabe wird' : 'diese Angaben werden'} nicht
                    übernommen.
                  </strong>
                  <div>{ueberschriftenZeile(tabelle)}</div>
                </Callout>
              </div>
            ) : (
              <span className="small muted min-w-0">{ueberschriftenZeile(tabelle)}</span>
            )}
            <button type="button" className="btn btn-sm" onClick={() => setZuordnen(true)}>
              Spalten zuordnen …
            </button>
          </div>
        ) : null}
        {zuordnen && tabelle ? (
          <SpaltenZuordnen
            zeilen={tabelle.zeilen}
            zeilenNummern={tabelle.nummern}
            kopfIndex={tabelle.kopfIndex}
            vermutet={tabelle.vermutet}
            blatt={tabelle.blatt}
            felder={SPALTEN}
            feldNamen={FELD_NAMEN}
            gemerkt={gemerkt}
            zuordnen={planSpalten}
            pflicht={{ felder: PFLICHT, text: 'Ordnen Sie „Plancodierung / Name“ oder „Titel“ einer Spalte zu.' }}
            onUebernehmen={zuordnungUebernehmen}
            onClose={() => setZuordnen(false)}
          />
        ) : null}

        <div className="form-grid">
          <Field
            label="Workflow für Einträge ohne Angabe"
            hint="Nach ihm startet der Planlauf neuer Einträge, deren Zeile keinen Workflow nennt. Vorgewählt ist der zuletzt im Projekt verwendete."
          >
            <Select
              value={standard?.id ?? ''}
              onChange={setStandardId}
              options={workflowOptionen(vorlagen)}
              aria-label="Workflow für Einträge ohne Angabe"
            />
          </Field>
          {gewerkGefragt ? (
            <Field
              label="Gewerk für Einträge ohne Angabe"
              hint={`Gilt für ${
                anzahlGewerkFehlt === 0 ? 'neue Einträge' : anzahlGewerkFehlt === 1 ? '1 neuen Eintrag' : `${anzahlGewerkFehlt} neue Einträge`
              } ohne Gewerk. ${
                gewerkVorwahl && standardGewerk === gewerkVorwahl
                  ? 'Vorgewählt ist das Gewerk der Einträge, die KaPlan aus dieser Datei schon führt.'
                  : 'Nach dem Gewerk findet KaPlan die zuständigen Personen.'
              }`}
            >
              <Select
                value={standardGewerk}
                onChange={setGewerkWahl}
                options={[
                  { value: '', label: '– ohne Gewerk –' },
                  // Das Gewerk der Datei darf eines sein, das das Projekt nicht führt
                  ...[...new Set([...gewerke, gewerkVorwahl])].filter(Boolean).map((g) => ({ value: g, label: g })),
                ]}
                aria-label="Gewerk für Einträge ohne Angabe"
              />
            </Field>
          ) : null}
        </div>

        {vorschau.length === 0 && !fehler ? (
          <Callout icon="i">
            Spalten: <strong>{KOPFZEILE.join(' · ')}</strong>. Pflicht ist nur die Plancodierung oder der Titel. Die{' '}
            <em>Vorlage</em> enthält genau diese Spalten. Was übernommen wird, zeigt danach die Vorschau.
          </Callout>
        ) : null}

        {vorschau.length > 0 ? (
          <>
            {/* Zwei Kästen statt eines je Hinweis – sonst läge die Tabelle bei 900 px Höhe außer Sicht */}
            <Hinweiskasten
              ton="warn"
              icon="!"
              hinweise={[
                // Zuerst das Einzige, was sich nach dem Übernehmen nicht zurücknehmen lässt
                brichtAb.length > 0 ? (
                  <>
                    <strong>
                      {brichtAb.length === 1 ? '1 laufender Planlauf' : `${brichtAb.length} laufende Planläufe`} mit erledigten
                      Schritten
                    </strong>{' '}
                    {brichtAb.length === 1 ? 'wird' : 'werden'} durch{' '}
                    {nachArt(brichtAb, 'den neuen Index', 'die neue Ausgabe')} abgebrochen.{' '}
                    {brichtAb.length === 1 ? 'Er lässt' : 'Sie lassen'} sich danach nur noch nachschlagen.
                  </>
                ) : null,
                mitHinweis > 0 ? (
                  <>
                    {mitHinweis === 1 ? 'Eine Zeile' : `${mitHinweis} Zeilen`} mit Hinweisen – bitte vor dem Übernehmen prüfen.
                    {vorschau.some(terminAbHeute) ? ' Für neue Einträge ohne gültiges Eingang Soll gelten Termine ab heute.' : null}
                    {/* Die Vorauswahl: Der Satz zählt nicht mit, wenn jemand Haken setzt */}
                    {nichtVorgewaehlt > 0
                      ? ` ${nichtVorgewaehlt === 1 ? 'Eine Zeile ist nicht vorgewählt.' : `${nichtVorgewaehlt} Zeilen sind nicht vorgewählt.`}`
                      : null}
                  </>
                ) : null,
                zuVoll ? (
                  <>
                    Die gewählten Einträge passen voraussichtlich nicht in den Speicher des Browsers – geschätzt ist{' '}
                    {platzText(zuVoll.platz)}
                    {zuVoll.laeufe > 0 ? `, neu wären ${zuVoll.laeufe}` : ''}. Übernehmen Sie weniger Zeilen, oder schaffen Sie
                    vorher Platz: Sicherung herunterladen und aufbewahren, dann abgeschlossene Projekte löschen. Sonst steht das
                    Ergebnis nur in diesem Fenster.
                  </>
                ) : null,
                nichtMehrGefuehrt.fehlend.length + nichtMehrGefuehrt.entfallen.length > 0 ? (
                  <NichtMehrGefuehrtHinweis {...nichtMehrGefuehrt} />
                ) : null,
              ]}
            />
            <Hinweiskasten
              icon="i"
              hinweise={[
                // Die Besetzung betrifft meist alle Zeilen gleich: einmal hier statt als Warnung an jeder Zeile
                unbesetzt.length > 0 ? (
                  <>
                    In {unbesetzt.length === 1 ? 'einem neuen Planlauf' : `${unbesetzt.length} neuen Planläufen`}{' '}
                    fehlt noch die Person für: <strong>{unbesetzteFunktionen.join(', ')}</strong>.{' '}
                    Sie können trotzdem übernehmen und die Funktionen danach im Reiter „Funktion“ besetzen.
                    {unbesetzt.some((o) => o.ohneGewerk) ? ' Ohne Gewerk findet KaPlan nur übergreifend besetzte Funktionen.' : ''}
                  </>
                ) : null,
                vermutlichGleich.length > 0 ? (
                  <>
                    In {vermutlichGleich.length === 1 ? 'einer Zeile' : `${vermutlichGleich.length} Zeilen`} gilt{' '}
                    {nachArt(vermutlichGleich, 'der Index', 'die Ausgabe')} als derselbe Stand wie in KaPlan:{' '}
                    <strong>
                      {vermutlichGleich
                        .slice(0, 3)
                        .map((z) => `${z.doc.nummer || z.doc.titel} (${z.eintrag.index.trim()}, in KaPlan ${indexInKaPlan(z)})`)
                        .join(', ')}
                    </strong>
                    {undWeitere(vermutlichGleich.map((z) => z.doc), 3)}. Ein laufender Planlauf läuft weiter. Ist{' '}
                    {nachArt(vermutlichGleich, 'ein neuer Index', 'eine neue Ausgabe')} gemeint, ändern Sie{' '}
                    {nachArt(vermutlichGleich, 'den Index', 'die Ausgabe')} am Eintrag in der Planliste.
                  </>
                ) : null,
              ]}
            />
            <div className="row-between wrap" style={{ gap: 10 }}>
              <span className="small muted">
                {vorschau.length === 1 ? '1 Zeile' : `${vorschau.length} Zeilen`}: {stands.map((s) => `${s.n} ${s.text}`).join(' · ')}
              </span>
              {anzahlRuhig > 0 ? (
                <label className="checkbox">
                  <input
                    type="checkbox"
                    checked={unveraenderteZeigen}
                    onChange={(e) => setUnveraenderteZeigen(e.target.checked)}
                  />
                  Unveränderte Zeilen zeigen ({anzahlRuhig})
                </label>
              ) : null}
            </div>
            {/* Ohne feste Höhe: Die Vorschau nutzt die Höhe des Dialogs, dessen Inhalt rollt.
                Quer rollt sie nur, wenn sie nicht passt (.table-scroll) – so bleibt die
                Kopfzeile beim Rollen des Dialogs stehen. */}
            <div className="card">
              <div className="table-scroll">
              <table className="table">
                <thead>
                  <tr>
                    <th className="pli-wahl">
                      <label className="pli-flaeche" title="Alle übernehmbaren Zeilen wählen">
                        <input
                          type="checkbox"
                          className="pli-kaestchen"
                          checked={alleSichtbarenGewaehlt}
                          disabled={waehlbarSichtbar.length === 0}
                          onChange={() => umschalten(alleSichtbarenGewaehlt ? waehlbarSichtbar : alle, !alleSichtbarenGewaehlt)}
                          aria-label="Alle übernehmbaren Zeilen wählen"
                        />
                      </label>
                    </th>
                    <th>Art</th>
                    {/* Mindestbreiten: Sonst bräche der Abgleich („Titel: … → …“) Wort für Wort um. Die
                        Hinweise stehen unter der Bezeichnung – als eigene Spalte lägen sie im breiten
                        Dialog jenseits des rechten Rands. */}
                    <th className="min-w-[220px]">Bezeichnung / Titel</th>
                    <th>Gewerk</th>
                    <th>Eingang Soll</th>
                    <th className="min-w-[230px]">Abgleich</th>
                    <th className="min-w-[130px]">Workflow</th>
                  </tr>
                </thead>
                <tbody>
                  {sichtbar.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="small muted">
                        Keine Zeile ändert etwas.
                      </td>
                    </tr>
                  ) : null}
                  {sichtbar.map(({ z, i }) => {
                    /** Schritte ohne Person, wenn die Zeile einen Planlauf startet – gedämpft unter den Hinweisen. */
                    const besetzung = z.beispiel ? null : ohnePerson(z);
                    const eingangSoll = eingangSollVon(z);
                    const titel = z.waehlbar
                      ? `${z.doc.nummer || z.doc.titel} übernehmen`
                      : z.abgleich.stand === 'gleich'
                        ? 'Unverändert – nichts zu übernehmen'
                        : (z.wiederholung ?? 'Wiederholung in der Datei');
                    return (
                      <tr key={i} className={z.waehlbar && gewaehlt.has(i) ? 'pli-gewaehlt' : undefined}>
                        <td className="pli-wahl">
                          <label className="pli-flaeche" title={titel}>
                            <input
                              type="checkbox"
                              className="pli-kaestchen"
                              checked={z.waehlbar && gewaehlt.has(i)}
                              disabled={!z.waehlbar}
                              onChange={(e) => umschalten([i], e.target.checked)}
                              aria-label={titel}
                            />
                          </label>
                        </td>
                        <td className="small muted">{DOCUMENT_KIND_LABEL[z.doc.kind]}</td>
                        <td>
                          <span className="num">{z.doc.nummer}</span>
                          <div>
                            <strong>{z.doc.titel}</strong>
                            {z.doc.index ? (
                              <span className="tertiary small">
                                {' '}
                                · {INDEX_LABEL[z.doc.kind]} {z.doc.index}
                              </span>
                            ) : null}
                          </div>
                          {hinweise[i].length > 0 ? (
                            <ul className="mt-1 grid gap-0.5 text-[12px] text-orange-text" aria-label="Hinweise">
                              {hinweise[i].map((h) => (
                                <li key={h} className="flex items-start gap-1.5">
                                  <span className="mt-px shrink-0">
                                    <Icon name="warnung" size={12} />
                                  </span>
                                  <span className="min-w-0">{h}</span>
                                </li>
                              ))}
                            </ul>
                          ) : null}
                          {/* Gedämpft: Die Besetzung ist kein Fehler der Zeile – sie steht einmal über der Tabelle */}
                          {besetzung ? <div className="tertiary small mt-1">{ohnePersonText(besetzung)}</div> : null}
                        </td>
                        <td className="small muted">
                          {gewerkVon(z) || '–'}
                          {gewerkFehlt(z) && standardGewerk ? <span className="tertiary"> (gewählt)</span> : null}
                        </td>
                        <td className="small">{eingangSoll ? formatDate(eingangSoll) : '–'}</td>
                        <td>{abgleichZelle(z)}</td>
                        <td className="small muted">{workflowZelle(z)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              </div>
            </div>
          </>
        ) : null}
      </div>
      {verwerfen.frage}
    </Modal>
  );
}
