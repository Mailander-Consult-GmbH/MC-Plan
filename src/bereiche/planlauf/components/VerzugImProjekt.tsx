/**
 * Karte „Verzug im Projekt“ im Reiter „Planläufe“: die Terminnachweise der
 * aktuellen Planläufe eines Projekts zusammengefasst (domain/nachweis.ts,
 * `projektNachweis`) – Summen je Seite und der größte Verzug je Planpaket,
 * gegliedert je Seite, Planpaket, Gewerk und Firma (näherungsweise über die
 * Person, die die Funktion heute ausfüllt), nie je Person. Abgebrochene Läufe
 * zählen nur auf Wunsch mit („Abgebrochene Läufe einbeziehen“, Zustand der
 * Ansicht).
 *
 * Die Summe der Verzugstage ist kein Projektverzug; terminkritisch ist der
 * größte Verzug je Planpaket – das sagt die Karte ausdrücklich. Einen Lauf
 * nennt sie (wie Gruppenzeilen und Excel) nur, wenn er im Verzug ist; sonst
 * „im Plan“ oder „… früher“ mit „kein Planlauf im Verzug“.
 *
 * „Verzug im Projekt als Excel“ gibt die Blätter „Je Seite“ (mit der
 * Gliederung je Firma), „Je Planpaket“, „Je Gewerk“, „Je Planlauf“, „Posten“
 * und „Erinnerungen“ aus. Der Einzelnachweis (Terminnachweis.tsx) bleibt
 * unverändert; Zählweise und Einheit kommen aus domain/zaehlweise.ts.
 */
import { useMemo, useState, type ReactNode } from 'react';
import {
  POSTEN_ART_LABEL,
  projektNachweis,
  type ProjektNachweis,
  type VerzugGruppe,
  type VerzugSummen,
} from '../domain/nachweis';
import { basisVerzugText, tageEinheit, tageText } from '../domain/zaehlweise';
import { EMAIL_ANLASS_LABEL, RUN_STATUS_LABEL, SEITE_LABEL, type Project, type Seite } from '../domain/types';
import { useStore } from '../store/store';
import { useToast } from '../../../shared/toast';
import { today } from '../../../shared/dates';
import { dateiLaden, xlsxErzeugen, type Blatt, type Zelle } from '../../../shared/xlsx';
import { Callout, Card, CardHeader, Segmented } from '../../../shared/ui';
import { Icon } from '../../../shared/icons';
import { Kennzahl, WEG_LABEL, zeitpunktText } from './common';
import { eintragArt, emailWeg } from '../domain/vermerke';
import './planlauf.css';

const SEITEN = Object.keys(SEITE_LABEL) as Seite[];

type Gliederung = 'seite' | 'paket' | 'gewerk' | 'firma';

/** „Je Seite“ … – schmal (bis 640 px) ohne „Je“, damit alle vier Segmente in die Karte passen. */
const je = (wort: string) => (
  <>
    <span className="max-sm:hidden">Je </span>
    {wort}
  </>
);
const GLIEDERUNGEN: { value: Gliederung; label: ReactNode }[] = [
  { value: 'seite', label: je('Seite') },
  { value: 'paket', label: je('Planpaket') },
  { value: 'gewerk', label: je('Gewerk') },
  { value: 'firma', label: je('Firma') },
];

/** Beschriftung der Gliederung je Firma – sie ist eine Näherung. */
export const FIRMA_HINWEIS = 'näherungsweise: Firma der Person, die die Funktion des Schritts heute ausfüllt';

/**
 * Was die Gliederung je Firma zeigt: die Tage der Schritte, die Personen der
 * Firma heute bearbeiten – zugerechnet bleiben sie der Seite des Nachweises.
 */
export const FIRMA_ERKLAERUNG =
  'Die Tage stehen bei der Firma, die den Schritt heute bearbeitet – wem sie zuzurechnen sind, sagt „Je Seite“. Planerverzug bei einer Prüfstelle etwa stammt aus einer Prüfung, die auf eine Nachreichung des Planers wartet.';

/** Der Satz zur Summe – mit der Einheit des Projekts. */
function summenSatz(arbeitstage: boolean): string {
  const fuenf = tageText(5, arbeitstage);
  return `Die Summe der Verzugstage ist kein Projektverzug: Haben 10 parallel laufende Pläne je ${fuenf} Verzug, ergibt das in der Summe ${tageText(
    50,
    arbeitstage,
  )} – das Projekt verzögert sich aber nur um ${fuenf}. Terminkritisch ist der größte Verzug je Planpaket.`;
}

/**
 * Verzug, den die Terminnachweise keiner Seite zurechnen („Nicht erklärt“ –
 * etwa nach geänderten freien Tagen): Er steckt im größten Verzug, nicht in den
 * Summen. null, wenn es ihn nicht gibt.
 */
function nichtErklaertSatz(pn: Pick<ProjektNachweis, 'nichtErklaert' | 'arbeitstage'>): string | null {
  const { laeufe, tage } = pn.nichtErklaert;
  if (laeufe === 0) return null;
  const wo = laeufe === 1 ? 'In 1 Planlauf' : `In ${laeufe} Planläufen`;
  const um = laeufe === 1 ? 'um' : 'zusammen um';
  return `${wo} weicht der Gesamtverzug von den zugerechneten Tagen ab – ${um} ${tageText(tage, pn.arbeitstage)} („Nicht erklärt“ im Terminnachweis), etwa weil sich die Feiertage oder freien Tage des Projekts geändert haben. Der größte Verzug enthält diesen Unterschied, die Summen nicht – bis im Planlauf „Basis neu festlegen …“ gewählt wird.`;
}

/** Zahl in der Tabelle; Nullwerte treten zurück. */
const zahlKlasse = (n: number) => (n === 0 ? 'zahl leer' : 'zahl');

/** Verzug mit Vorzeichen als Klasse: rot bei Verzug, grün, wenn früher. */
const verzugKlasse = (v: number | null) => (v === null ? 'tertiary' : v > 0 ? 'text-rot-text font-semibold' : v < 0 ? 'text-gruen-text' : '');

export function VerzugImProjekt({ project }: { project: Project }) {
  const { data } = useStore();
  const toast = useToast();
  const [gliederung, setGliederung] = useState<Gliederung>('paket');
  const [abgebrochene, setAbgebrochene] = useState(false);
  // Die Nachweise sind je Lauf zwischengespeichert; neu gerechnet wird die Zusammenfassung nur, wenn sich der Bestand ändert
  const { projects, roles, contacts, documents, runs } = data;
  const pn = useMemo(
    () => projektNachweis({ projects, roles, contacts, documents, runs }, project.id, { abgebrochene }),
    [projects, roles, contacts, documents, runs, project.id, abgebrochene],
  );
  if (pn.laeufe.length === 0 && pn.abgebrochene === 0) return null;
  // Gibt es keinen abgebrochenen Lauf (mehr), ist das Kästchen aus
  const mitAbgebrochenen = abgebrochene && pn.abgebrochene > 0;

  const at = pn.arbeitstage;
  const einheit = tageEinheit(at);

  const excel = () => {
    const blob = xlsxErzeugen(verzugImProjektBlaetter(project, pn, mitAbgebrochenen));
    const name = `Verzug im Projekt ${project.nummer || project.name} ${today()}.xlsx`.replace(/[\\/:*?"<>|]/g, '-');
    dateiLaden(blob, name);
    toast('Verzug im Projekt als Excel-Datei erstellt.');
  };

  return (
    <Card>
      <CardHeader
        titel="Verzug im Projekt"
        sub="Gegenüber dem Basisplan der aktuellen Planläufe – und welcher Seite er zuzurechnen ist"
        actions={
          <button type="button" className="btn btn-sm btn-outline" onClick={excel}>
            <Icon name="export" size={13} /> Verzug im Projekt als Excel
          </button>
        }
      />
      <div className="pl-nachweis-abschnitt">
        <div className="pl-summen">
          <Kennzahl
            label="Größter Verzug eines Planlaufs"
            wert={basisVerzugText(pn.groessterVerzug, at)}
            ton={pn.groessterVerzug !== null && pn.groessterVerzug > 0 ? 'rot' : ''}
            sub={
              pn.groessterLauf
                ? `${pn.groessterLauf.name} – terminkritisch`
                : pn.groessterVerzug !== null
                  ? 'kein Planlauf im Verzug'
                  : undefined
            }
          />
          <Kennzahl
            label="Summe der Verzugstage"
            wert={tageText(pn.verzugstage, at)}
            sub={`über ${pn.laeufe.length === 1 ? '1 Planlauf' : `${pn.laeufe.length} Planläufe`} – kein Projektverzug`}
          />
          {pn.summen.zeitgewinn > 0 ? (
            <Kennzahl label="Zeitgewinn" wert={`−${tageText(pn.summen.zeitgewinn, at)}`} ton="gruen" />
          ) : null}
        </div>
        <Callout icon="i">{summenSatz(at)}</Callout>
        {/* Seit sich freie Tage ändern lassen, kann ein Teil des Gesamtverzugs keiner Seite zugerechnet sein */}
        {nichtErklaertSatz(pn) ? (
          <Callout ton="warn" icon="!">
            {nichtErklaertSatz(pn)}
          </Callout>
        ) : null}
      </div>

      <div className="pl-nachweis-abschnitt">
        <div className="row-between wrap" style={{ gap: 10 }}>
          <Segmented value={gliederung} onChange={setGliederung} options={GLIEDERUNGEN} />
          <label className="row small" style={{ gap: 6 }}>
            <input
              type="checkbox"
              checked={mitAbgebrochenen}
              onChange={(e) => setAbgebrochene(e.target.checked)}
              disabled={pn.abgebrochene === 0}
            />
            {/* Gesperrt, solange es keinen abgebrochenen Lauf gibt – dann sagt es das */}
            Abgebrochene Läufe einbeziehen{pn.abgebrochene > 0 ? ` (${pn.abgebrochene})` : ' (keine im Projekt)'}
          </label>
        </div>
        {gliederung === 'paket' ? (
          <p className="small muted m-0">
            Der größte Verzug je Planpaket ist die terminkritische Zahl; die Summe zeigt nur, wie viel Verzug insgesamt
            angefallen ist.
          </p>
        ) : gliederung === 'firma' ? (
          <p className="small muted m-0">
            Je Firma {FIRMA_HINWEIS} – nicht je Person. {FIRMA_ERKLAERUNG}
          </p>
        ) : null}
      </div>
      {/* Die Tabelle steht mit dem Kartenrand in einer Flucht */}
      {gliederung === 'seite' ? (
        <SeitenTabelle summen={pn.summen} verzugstage={pn.verzugstage} einheit={einheit} />
      ) : (
        <GruppenTabelle
          titel={gliederung === 'paket' ? 'Planpaket' : gliederung === 'gewerk' ? 'Gewerk' : 'Firma'}
          gruppen={gliederung === 'paket' ? pn.jePaket : gliederung === 'gewerk' ? pn.jeGewerk : pn.jeFirma}
          mitGroesstem={gliederung !== 'firma'}
          einheit={einheit}
        />
      )}
    </Card>
  );
}

function SeitenTabelle({ summen, verzugstage, einheit }: { summen: VerzugSummen; verzugstage: number; einheit: string }) {
  return (
    <div className="table-scroll">
      <table className="table pl-verzugstabelle">
        <thead>
          <tr>
            <th>Seite</th>
            <th className="zahl">Verzug ({einheit})</th>
          </tr>
        </thead>
        <tbody>
          {SEITEN.map((s) => (
            <tr key={s}>
              <td>{SEITE_LABEL[s]}</td>
              <td className={zahlKlasse(summen.seiten[s])}>{summen.seiten[s]}</td>
            </tr>
          ))}
          <tr>
            <td>Seite fehlt</td>
            <td className={`${zahlKlasse(summen.seiteFehlt)} ${summen.seiteFehlt > 0 ? 'text-orange-text' : ''}`}>{summen.seiteFehlt}</td>
          </tr>
          <tr>
            <td>
              <strong>Summe der Verzugstage</strong>
            </td>
            <td className="zahl">{verzugstage}</td>
          </tr>
          {summen.zeitgewinn > 0 ? (
            <tr>
              <td>Zeitgewinn</td>
              <td className="zahl text-gruen-text">−{summen.zeitgewinn}</td>
            </tr>
          ) : null}
        </tbody>
      </table>
    </div>
  );
}

function GruppenTabelle({
  titel,
  gruppen,
  mitGroesstem,
  einheit,
}: {
  titel: string;
  gruppen: VerzugGruppe[];
  mitGroesstem: boolean;
  einheit: string;
}) {
  if (gruppen.length === 0) return <p className="card-pad small muted m-0">Kein Verzug, der sich zurechnen ließe.</p>;
  return (
    <div className="table-scroll">
      <table className="table pl-verzugstabelle">
        <thead>
          <tr>
            <th>{titel}</th>
            <th className="zahl col-optional">Planläufe</th>
            {/* Die Einheit in eigener Zeile – so bleiben beide Spalten bei 400 px Breite zu sehen */}
            {mitGroesstem ? (
              <th className="zahl">
                Größter Verzug
                <br />({einheit})
              </th>
            ) : null}
            <th className="zahl">
              Summe
              <br />({einheit})
            </th>
            <th className="col-optional">
              Je Seite
              <br />({einheit})
            </th>
          </tr>
        </thead>
        <tbody>
          {gruppen.map((g) => (
            <tr key={g.schluessel}>
              <td>
                <strong>{g.name}</strong>
                {mitGroesstem && g.groessterLauf ? <div className="small tertiary">{g.groessterLauf.name}</div> : null}
              </td>
              <td className="zahl col-optional">{g.laeufe}</td>
              {mitGroesstem ? (
                <td className={`${zahlKlasse(g.groessterVerzug ?? 0)} ${verzugKlasse(g.groessterVerzug)}`}>{g.groessterVerzug ?? '–'}</td>
              ) : null}
              <td className={zahlKlasse(g.verzugstage)}>{g.verzugstage}</td>
              <td className="small muted col-optional">{seitenText(g.summen) || '–'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** „Planer 11 · Prüfer 1“ – nur Seiten mit Tagen; dazu „Seite fehlt“ und der Zeitgewinn. */
function seitenText(s: VerzugSummen): string {
  return [
    ...SEITEN.filter((x) => s.seiten[x] !== 0).map((x) => `${SEITE_LABEL[x]} ${s.seiten[x]}`),
    ...(s.seiteFehlt ? [`Seite fehlt ${s.seiteFehlt}`] : []),
    ...(s.zeitgewinn ? [`Zeitgewinn −${s.zeitgewinn}`] : []),
  ].join(' · ');
}

/* ------------------------------------------------------------------ */
/* Excel                                                               */
/* ------------------------------------------------------------------ */

const fett = (wert: string): Zelle => ({ wert, stil: { fett: true } });
const datum = (iso: string | null | undefined): Zelle => (iso ? { wert: iso, datum: true } : '');

/** Spalten der Summen je Seite. */
const summenKopf = (e: string): Zelle[] => [
  ...SEITEN.map((s) => `${SEITE_LABEL[s]} (${e})`),
  `Seite fehlt (${e})`,
  `Zeitgewinn (${e})`,
  `Summe der Verzugstage (${e})`,
];
const summenZellen = (s: VerzugSummen, verzugstage: number): Zelle[] => [
  ...SEITEN.map((x) => s.seiten[x]),
  s.seiteFehlt,
  s.zeitgewinn ? -s.zeitgewinn : 0,
  verzugstage,
];

/**
 * Die Blätter „Verzug im Projekt“: Je Seite (mit der Gliederung je Firma),
 * Je Planpaket, Je Gewerk, Je Planlauf, Posten und Erinnerungen.
 */
export function verzugImProjektBlaetter(
  project: Pick<Project, 'name' | 'nummer'>,
  pn: ProjektNachweis,
  abgebrochene: boolean,
): Blatt[] {
  const e = tageEinheit(pn.arbeitstage);
  const laufName = new Map(pn.laeufe.map((l) => [l.run.id, l.run.name]));

  const jeSeite: Blatt = {
    name: 'Je Seite',
    kopfzeileFett: false,
    zeilen: [
      [fett('Verzug im Projekt'), [project.nummer, project.name].filter(Boolean).join(' · ')],
      ['Stand', datum(today())],
      ['Planläufe', pn.laeufe.length],
      ['Abgebrochene Läufe einbezogen', abgebrochene ? 'ja' : 'nein'],
      [`Größter Verzug eines Planlaufs (${e})`, pn.groessterVerzug ?? '', pn.groessterLauf?.name ?? ''],
      [`Summe der Verzugstage (${e})`, pn.verzugstage],
      [summenSatz(pn.arbeitstage)],
      ...(nichtErklaertSatz(pn) ? [[nichtErklaertSatz(pn) ?? '']] : []),
      [],
      [fett('Seite'), fett(`Verzug (${e})`)],
      ...SEITEN.map((s): Zelle[] => [SEITE_LABEL[s], pn.summen.seiten[s]]),
      ['Seite fehlt', pn.summen.seiteFehlt],
      ['Zeitgewinn', pn.summen.zeitgewinn ? -pn.summen.zeitgewinn : 0],
      [fett('Summe der Verzugstage'), pn.verzugstage],
      [],
      [fett(`Je Firma (${FIRMA_HINWEIS})`)],
      [FIRMA_ERKLAERUNG],
      [fett('Firma'), fett('Planläufe'), ...summenKopf(e).map((z) => fett(String(z)))],
      ...pn.jeFirma.map((g): Zelle[] => [g.name, g.laeufe, ...summenZellen(g.summen, g.verzugstage)]),
    ],
  };

  const gruppenBlatt = (name: string, spalte: string, gruppen: VerzugGruppe[]): Blatt => ({
    name,
    fixierteZeilen: 1,
    zeilen: [
      [spalte, 'Planläufe', `Größter Verzug (${e})`, 'Planlauf mit dem größten Verzug', ...summenKopf(e)],
      ...gruppen.map((g): Zelle[] => [
        g.name,
        g.laeufe,
        g.groessterVerzug ?? '',
        g.groessterLauf?.name ?? '',
        ...summenZellen(g.summen, g.verzugstage),
      ]),
    ],
  });

  const jePlanlauf: Blatt = {
    name: 'Je Planlauf',
    fixierteZeilen: 1,
    querformat: true,
    zeilen: [
      [
        'Eintrag',
        'Titel',
        'Planlauf',
        'Status',
        'Planpaket',
        'Gewerk',
        'Geplantes Ende (Basis)',
        'Ende bzw. voraussichtlich',
        `Gesamtverzug (${e})`,
        ...summenKopf(e),
        `Nicht erklärt (${e})`,
      ],
      ...pn.laeufe.map((l): Zelle[] => {
        const paket = pn.jePaket.find((g) => g.schluessel === (l.paketId ?? ''));
        return [
          l.doc?.nummer ?? '',
          l.doc?.titel ?? '',
          l.run.name,
          RUN_STATUS_LABEL[l.run.status],
          paket?.name ?? '',
          l.gewerk,
          datum(l.nw.basisEnde),
          datum(l.nw.ende),
          l.nw.gesamtverzug ?? '',
          ...SEITEN.map((s) => l.nw.summen[s]),
          l.nw.seiteFehlt,
          l.nw.zeitgewinn ? -l.nw.zeitgewinn : 0,
          SEITEN.reduce((n, s) => n + l.nw.summen[s], 0) + l.nw.seiteFehlt,
          l.nw.nichtErklaert ?? '',
        ];
      }),
    ],
  };

  const posten: Blatt = {
    name: 'Posten',
    fixierteZeilen: 1,
    querformat: true,
    zeilen: [
      ['Planlauf', 'Schritt', 'Durchlauf', 'Art', 'Beschreibung', `Tage (${e})`, 'davon gezählt', 'Seite (Vorgabe)', 'voraussichtlich'],
      ...pn.laeufe.flatMap((l) =>
        l.nw.posten.map((p): Zelle[] => {
          const a = l.nw.ausfuehrungen.find((x) => x.schluessel === p.schluessel);
          return [
            laufName.get(l.run.id) ?? '',
            a?.name ?? '',
            a?.durchlauf ?? '',
            POSTEN_ART_LABEL[p.art],
            p.text,
            p.art === 'zeitgewinn' ? -p.tage : p.tage,
            p.art === 'zeitgewinn' ? -p.gezaehlt : p.gezaehlt,
            p.seite ? SEITE_LABEL[p.seite] : p.art === 'zeitgewinn' ? '' : 'Seite fehlt',
            p.prognose ? 'ja' : '',
          ];
        }),
      ),
    ],
  };

  const erinnerungen: Blatt = {
    name: 'Erinnerungen',
    fixierteZeilen: 1,
    zeilen: [
      // E-Mails und Vermerke (Telefonat, Besprechung, Notiz) – dieselben Spalten wie im Terminnachweis
      ['Planlauf', 'Schritt', 'Durchlauf', 'Zeitpunkt', 'Art', 'Person', 'An', 'Betreff', 'Anlass', 'Weg', 'Tag', 'Text', 'Wiedervorlage'],
      ...pn.laeufe
        .flatMap((l) => l.run.steps.flatMap((s) => (s.erinnerungen ?? []).map((er) => ({ l, s, er }))))
        .sort((x, y) => x.er.zeitpunkt.localeCompare(y.er.zeitpunkt))
        .map(({ l, s, er }): Zelle[] => {
          const weg = emailWeg(er);
          return [
            l.run.name,
            s.name,
            er.durchlauf ?? '',
            zeitpunktText(er.zeitpunkt),
            eintragArt(er),
            er.kontaktName,
            er.an,
            er.betreff,
            er.anlass ? EMAIL_ANLASS_LABEL[er.anlass] : '',
            weg ? (WEG_LABEL[weg] ?? weg) : '',
            datum(er.datum),
            er.text ?? '',
            datum(er.wiedervorlage),
          ];
        }),
    ],
  };

  return [
    jeSeite,
    gruppenBlatt('Je Planpaket', 'Planpaket', pn.jePaket),
    gruppenBlatt('Je Gewerk', 'Gewerk', pn.jeGewerk),
    jePlanlauf,
    posten,
    erinnerungen,
  ];
}
