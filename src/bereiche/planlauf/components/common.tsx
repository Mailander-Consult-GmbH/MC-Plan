/** Fachliche Anzeige-Bausteine, die in mehreren Ansichten gebraucht werden. */
import { Fragment, type CSSProperties, type ReactNode } from 'react';
import { emailArt } from '../domain/email';
import { AMPEL_LABEL, type Ampel } from '../domain/engine';
import {
  DOCUMENT_KIND_LABEL,
  RUN_STATUS_LABEL,
  SEITE_LABEL,
  STEP_TYPE_LABEL,
  type DocumentKind,
  type Erinnerung,
  type PlanDocument,
  type PlanRun,
  type Role,
  type RunStatus,
  type RunStep,
  type Seite,
  type StepType,
} from '../domain/types';
import { formatDate, toISO } from '../../../shared/dates';
import { Badge } from '../../../shared/ui';
import { Icon } from '../../../shared/icons';

const AMPEL_TON: Record<Ampel, '' | 'green' | 'orange' | 'red' | 'blue'> = {
  erledigt: 'green',
  ueberfaellig: 'red',
  faellig: 'orange',
  geplant: 'blue',
  neutral: '',
};

export function AmpelBadge({ ampel }: { ampel: Ampel }) {
  return <Badge ton={AMPEL_TON[ampel]}>{AMPEL_LABEL[ampel]}</Badge>;
}

/** Der Plan ist angekündigt: Der Eingang beim Planlaufmanagement steht aus. */
export function AngekuendigtBadge() {
  return <Badge ton="gelb">Angekündigt</Badge>;
}

export function AmpelPunkt({ ampel }: { ampel: Ampel }) {
  return <span className={`dot ${AMPEL_TON[ampel] || ''}`} title={AMPEL_LABEL[ampel]} />;
}

/**
 * Name eines Eintrags in Listen, Überschriften und Auswahlfeldern: „Nummer ·
 * Titel“ – ohne Plancodierung (sie ist freiwillig) nur der Titel, ohne losen
 * Punkt davor.
 */
export function eintragName(eintrag: Pick<PlanDocument, 'nummer' | 'titel'>): string {
  return [eintrag.nummer.trim(), eintrag.titel].filter(Boolean).join(' · ');
}

/**
 * Text mit der Codierung eines Eintrags („…_AP_EuC_KIB_… · Titel“) und Umbruchstellen
 * hinter den Unterstrichen, mit denen die Plancodierung ihre Teile verbindet: Ohne sie
 * macht eine lange Codierung ihre Spalte so breit, dass „Erinnern“ und der Haken am Ende
 * der Zeile aus dem Bild rücken (Fristenliste, „Meine To-Dos“).
 */
export function CodierungText({ text }: { text: string }) {
  return text.split('_').map((teil, i) =>
    i === 0 ? (
      teil
    ) : (
      <Fragment key={i}>
        _<wbr />
        {teil}
      </Fragment>
    ),
  );
}

const RUN_STATUS_TON: Record<RunStatus, '' | 'green' | 'orange' | 'red' | 'blue'> = {
  laufend: 'blue',
  abgeschlossen: 'green',
  // Ein Abbruch ist kein Fehler, sondern erledigte Vergangenheit – daher grau
  abgebrochen: '',
};

export function RunStatusBadge({ status }: { status: RunStatus }) {
  return <Badge ton={RUN_STATUS_TON[status]}>{RUN_STATUS_LABEL[status]}</Badge>;
}

const KIND_ICON: Record<DocumentKind, string> = {
  plan: 'plan',
  paket: 'paket',
  verzeichnis: 'verzeichnis',
};

export function DocKindIcon({ kind }: { kind: DocumentKind }) {
  return (
    <span className="tertiary" title={DOCUMENT_KIND_LABEL[kind]} style={{ display: 'flex' }}>
      <Icon name={KIND_ICON[kind]} size={16} />
    </span>
  );
}

export function StepTypBadge({ typ }: { typ: StepType }) {
  return <Badge ton={typ === 'entscheidung' ? 'purple' : ''}>{STEP_TYPE_LABEL[typ]}</Badge>;
}

export function RollenChips({ roles }: { roles: Role[] }) {
  if (roles.length === 0) return <span className="tertiary small">keine Funktion</span>;
  return (
    <span className="row wrap" style={{ gap: 5 }}>
      {roles.map((r) => (
        <span key={r.id} className="role-chip" style={{ '--chip-farbe': r.farbe } as CSSProperties}>
          {r.name}
        </span>
      ))}
    </span>
  );
}

/** Wie eine vorbereitete E-Mail auf den Weg gebracht wurde (`web` nur in Einträgen früherer Fassungen). */
export const WEG_LABEL: Record<Erinnerung['weg'], string> = {
  outlook: 'Outlook',
  web: 'Outlook im Web',
  kopie: 'kopiert',
  sammel: 'Sammel-E-Mail',
};

/** Zeitstempel als „TT.MM.JJJJ, hh:mm“. */
export function zeitpunktText(iso: string | null | undefined): string {
  if (!iso) return '–';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

/** Tag eines Zeitstempels als „TT.MM.JJJJ“ – zweistellig wie überall (formatDate). */
export function zeitpunktTag(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : formatDate(toISO(d));
}

/** „Mahnung vorbereitet am 12.03.2026 an Erika Muster“ – was die E-Mail war, sagt `emailArt` (domain/email.ts). */
export function erinnerungText(e: Erinnerung, run: Pick<PlanRun, 'steps'>, step: Pick<RunStep, 'id' | 'versandAnliegen'>): string {
  const an = e.kontaktName || e.an;
  return `${emailArt(e, run, step)} vorbereitet am ${zeitpunktTag(e.zeitpunkt)}${an ? ` an ${an}` : ''}`;
}

/** Seite, der ein Verzug zugerechnet wird; ohne Seite der Hinweis „Seite fehlt“. */
export function SeiteBadge({ seite }: { seite: Seite | null }) {
  return seite ? <Badge>{SEITE_LABEL[seite]}</Badge> : <Badge ton="gelb">Seite fehlt</Badge>;
}

/** Kennzahl im Kopf des Planlaufs bzw. im Terminnachweis (Gestaltung in planlauf.css). */
export function Kennzahl({
  label,
  wert,
  sub,
  ton = '',
  children,
}: {
  label: string;
  wert: ReactNode;
  sub?: ReactNode;
  ton?: '' | 'rot' | 'orange' | 'gruen';
  children?: ReactNode;
}) {
  return (
    <div className={`pl-kennzahl ${ton}`}>
      <span className="pl-kennzahl-label">{label}</span>
      <span className="pl-kennzahl-wert">{wert}</span>
      {children}
      {sub ? <span className="pl-kennzahl-sub">{sub}</span> : null}
    </div>
  );
}
