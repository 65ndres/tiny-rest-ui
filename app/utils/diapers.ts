import axios from 'axios';
import { API_URL } from '@/constants/Config';
import type { TimerRunApiRecord, TimerSession } from '@/app/utils/timerHistory';

/** What was in the diaper. */
export type DiaperKind = 'pee' | 'poo' | 'mixed' | 'dry';
export type DiaperSize = 'little' | 'medium' | 'big';
export type DiaperColor = 'yellow' | 'brown' | 'black' | 'green' | 'red';
export type DiaperConsistency = 'solid' | 'loose' | 'runny' | 'mucusy';

/** Saved in the entry's metadata. Every field but `kind` is optional. */
export type DiaperMetadata = {
  kind?: DiaperKind;
  pee_size?: DiaperSize;
  poo_size?: DiaperSize;
  color?: DiaperColor;
  consistency?: DiaperConsistency;
  rash?: boolean;
  notes?: string;
};

export const DIAPER_KINDS: { value: DiaperKind; label: string }[] = [
  { value: 'pee', label: 'Pee' },
  { value: 'poo', label: 'Poo' },
  { value: 'mixed', label: 'Mixed' },
  { value: 'dry', label: 'Dry' },
];

export const DIAPER_SIZES: { value: DiaperSize; label: string }[] = [
  { value: 'little', label: 'Little' },
  { value: 'medium', label: 'Medium' },
  { value: 'big', label: 'Big' },
];

/** Swatch colors for poo, picked to read on the navy cards. */
export const DIAPER_COLORS: { value: DiaperColor; label: string; swatch: string }[] = [
  { value: 'yellow', label: 'Yellow', swatch: '#f2c94c' },
  { value: 'brown', label: 'Brown', swatch: '#8b5a2b' },
  { value: 'black', label: 'Black', swatch: '#2b2b2b' },
  { value: 'green', label: 'Green', swatch: '#4f7d2b' },
  { value: 'red', label: 'Red', swatch: '#d9483b' },
];

export const DIAPER_CONSISTENCIES: { value: DiaperConsistency; label: string }[] = [
  { value: 'solid', label: 'Solid' },
  { value: 'loose', label: 'Loose' },
  { value: 'runny', label: 'Runny' },
  { value: 'mucusy', label: 'Mucusy' },
];

export const diaperHasPee = (kind?: DiaperKind | null): boolean =>
  kind === 'pee' || kind === 'mixed';

export const diaperHasPoo = (kind?: DiaperKind | null): boolean =>
  kind === 'poo' || kind === 'mixed';

const labelOf = <T extends string>(list: { value: T; label: string }[], value?: T) =>
  list.find((item) => item.value === value)?.label;

/**
 * Only the details that fit the kind: no poo color on a pee-only diaper, even
 * if one was tapped before switching kinds. Empty notes are dropped.
 */
export const cleanDiaperMetadata = (details: DiaperMetadata): DiaperMetadata => {
  const kind = details.kind;
  const clean: DiaperMetadata = { kind };
  if (diaperHasPee(kind) && details.pee_size) clean.pee_size = details.pee_size;
  if (diaperHasPoo(kind)) {
    if (details.poo_size) clean.poo_size = details.poo_size;
    if (details.color) clean.color = details.color;
    if (details.consistency) clean.consistency = details.consistency;
  }
  if (details.rash) clean.rash = true;
  const notes = details.notes?.trim();
  if (notes) clean.notes = notes;
  return clean;
};

/** "Pee", "Poo", "Mixed" or "Dry" (or "Diaper" if it wasn't recorded). */
export const formatDiaperTitle = (session: Pick<TimerSession, 'metadata'>): string =>
  labelOf(DIAPER_KINDS, session.metadata?.kind) ?? 'Diaper';

/** Short summary for a list row, e.g. "Big pee · Little poo". */
export const formatDiaperSummary = (session: Pick<TimerSession, 'metadata'>): string => {
  const meta = session.metadata ?? {};
  const parts: string[] = [];
  if (diaperHasPee(meta.kind) && meta.pee_size) {
    parts.push(`${labelOf(DIAPER_SIZES, meta.pee_size)} pee`);
  }
  if (diaperHasPoo(meta.kind) && meta.poo_size) {
    parts.push(`${labelOf(DIAPER_SIZES, meta.poo_size)} poo`);
  }
  return parts.join(' · ');
};

/** Every saved detail of a diaper change, as label/value rows. */
export const diaperDetailRows = (
  session: Pick<TimerSession, 'metadata'>
): { label: string; value: string }[] => {
  const meta = session.metadata ?? {};
  const rows: { label: string; value: string }[] = [];
  if (diaperHasPee(meta.kind) && meta.pee_size) {
    rows.push({ label: 'Pee', value: labelOf(DIAPER_SIZES, meta.pee_size) ?? '' });
  }
  if (diaperHasPoo(meta.kind)) {
    if (meta.poo_size) rows.push({ label: 'Poo', value: labelOf(DIAPER_SIZES, meta.poo_size) ?? '' });
    if (meta.color) rows.push({ label: 'Color', value: labelOf(DIAPER_COLORS, meta.color) ?? '' });
    if (meta.consistency) {
      rows.push({ label: 'Consistency', value: labelOf(DIAPER_CONSISTENCIES, meta.consistency) ?? '' });
    }
  }
  if (meta.rash) rows.push({ label: 'Diaper rash', value: 'Yes' });
  if (meta.notes?.trim()) rows.push({ label: 'Notes', value: meta.notes.trim() });
  return rows;
};

/** Saves a diaper change as a single moment (the API needs submitted: true). */
export const createDiaperChange = async (
  token: string,
  payload: { start_time: string; metadata: DiaperMetadata }
): Promise<TimerRunApiRecord> => {
  const response = await axios.post<{ timer_run: TimerRunApiRecord }>(
    `${API_URL}/timer_runs`,
    {
      start_time: payload.start_time,
      run_type: 'diaper',
      submitted: true,
      metadata: cleanDiaperMetadata(payload.metadata),
    },
    { headers: { Authorization: `Bearer ${token}` } }
  );
  return response.data.timer_run;
};
