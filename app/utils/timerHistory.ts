/**
 * Timer history: local AsyncStorage for guests, API for authenticated users.
 * Fields: id, start_time, end_time, duration_ms, submitted_at?
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';
import { Alert } from 'react-native';
import type { TimelineEventProps } from 'react-native-calendars';
import { API_URL } from '@/constants/Config';
import type { DiaperMetadata } from '@/app/utils/diapers';

export const TIMER_HISTORY_CACHE_KEY = 'timer_history';

export type TimerRunType =
  | 'sleeping'
  | 'nursing_left'
  | 'nursing_right'
  | 'bottle'
  | 'diaper';

/** Metadata saved on an entry: bottle details or diaper details. */
export type TimerSessionMetadata = BottleMetadata & DiaperMetadata;

export type BottleMetadata = {
  feeding_type?: string;
  unit?: 'oz' | 'mL';
  amount?: number;
  notes?: string;
};

export type TimerSession = {
  id: string;
  start_time: string;
  end_time: string;
  duration_ms: number;
  submitted_at?: string;
  run_type?: TimerRunType;
  metadata?: TimerSessionMetadata;
};

export type TimerSubmitPayload = {
  start_time: string;
  end_time: string;
  duration_ms: number;
};

export type TimerRunApiRecord = {
  id: number;
  baby_id?: number | null;
  start_time: string;
  end_time: string | null;
  duration: number | null;
  submitted: boolean;
  active?: boolean;
  paused?: boolean;
  run_type?: TimerRunType;
  metadata?: TimerSessionMetadata;
};

export type CreateTimerRunOptions = {
  run_type?: TimerRunType;
  metadata?: TimerSessionMetadata;
};

export type FetchTimerRunsOptions = {
  run_type?: TimerRunType;
};

export type FetchActiveTimerRunOptions = FetchTimerRunsOptions & {
  /** Return the account's running timer whichever baby it belongs to. */
  allBabies?: boolean;
};

const authHeaders = (token: string) => ({
  Authorization: `Bearer ${token}`,
});

export const mapTimerRunToSession = (
  record: TimerRunApiRecord
): TimerSession | null => {
  if (
    !record.start_time ||
    !record.end_time ||
    record.duration == null ||
    !record.submitted
  ) {
    return null;
  }

  return {
    id: String(record.id),
    start_time: record.start_time,
    end_time: record.end_time,
    duration_ms: record.duration,
    submitted_at: record.end_time,
    run_type: record.run_type,
    metadata: record.metadata,
  };
};

export const fetchTimerRuns = async (
  token: string,
  options?: FetchTimerRunsOptions
): Promise<TimerSession[]> => {
  const response = await axios.get<{ timer_runs: TimerRunApiRecord[] }>(
    `${API_URL}/timer_runs`,
    {
      headers: authHeaders(token),
      params: options?.run_type ? { run_type: options.run_type } : undefined,
    }
  );

  const sessions = (response.data.timer_runs ?? [])
    .map(mapTimerRunToSession)
    .filter((session): session is TimerSession => session !== null);

  return sortNewestFirst(sessions);
};

export const fetchTimerRunsInRange = async (
  token: string,
  from: string,
  to: string,
  options?: FetchTimerRunsOptions
): Promise<TimerSession[]> => {
  const response = await axios.get<{ timer_runs: TimerRunApiRecord[] }>(
    `${API_URL}/timer_runs`,
    {
      headers: authHeaders(token),
      params: {
        from,
        to,
        ...(options?.run_type ? { run_type: options.run_type } : {}),
      },
    }
  );

  const sessions = (response.data.timer_runs ?? [])
    .map(mapTimerRunToSession)
    .filter((session): session is TimerSession => session !== null);

  return sessions;
};

/**
 * The latest saved version of one entry, or null if it's gone. The API has no
 * single-entry route, so ask for the minute around it and pick it out by id.
 */
export const fetchLatestTimerSession = async (
  token: string,
  session: Pick<TimerSession, 'id' | 'start_time' | 'end_time'>
): Promise<TimerSession | null> => {
  const from = new Date(Date.parse(session.start_time) - 60_000).toISOString();
  const to = new Date(Date.parse(session.end_time || session.start_time) + 60_000).toISOString();
  const sessions = await fetchTimerRunsInRange(token, from, to);
  return sessions.find((candidate) => candidate.id === session.id) ?? null;
};

/** Inclusive calendar-day lookback for sleep/feeding history panels (the last week). */
export const HISTORY_PANEL_LOOKBACK_DAYS = 7;
/** Most entries a history panel shows. */
export const HISTORY_PANEL_MAX_ENTRIES = 30;
/** Entries per history slide. */
export const HISTORY_PANEL_PAGE_SIZE = 5;

/**
 * Newest entries first, capped at HISTORY_PANEL_MAX_ENTRIES, split into
 * slides of HISTORY_PANEL_PAGE_SIZE. Always at least one (possibly empty)
 * page, so the panel can show its empty or loading state.
 */
export const paginateHistory = (
  sessions: TimerSession[],
  pageSize: number = HISTORY_PANEL_PAGE_SIZE,
  maxEntries: number = HISTORY_PANEL_MAX_ENTRIES
): TimerSession[][] => {
  const shown = sortNewestFirst(sessions).slice(0, maxEntries);
  const pages: TimerSession[][] = [];
  for (let index = 0; index < shown.length; index += pageSize) {
    pages.push(shown.slice(index, index + pageSize));
  }
  return pages.length > 0 ? pages : [[]];
};

/**
 * Local-calendar lookback as ISO-8601 instants for the API.
 *
 * Date-only `YYYY-MM-DD` params are interpreted as UTC day boundaries on the
 * server, which drops evening local sessions (e.g. after 8pm EDT). Sending
 * ISO timestamps with `T` preserves the device's local day window:
 * `[startOf(fromDay), startOf(toDay + 1))`.
 */
export const getLastNDaysRange = (
  days: number,
  referenceDate: Date = new Date()
): { from: string; to: string } => {
  const startOfToDay = new Date(referenceDate);
  startOfToDay.setHours(0, 0, 0, 0);
  const startOfFromDay = new Date(startOfToDay);
  startOfFromDay.setDate(
    startOfFromDay.getDate() - Math.max(days - 1, 0)
  );
  const endExclusive = new Date(startOfToDay);
  endExclusive.setDate(endExclusive.getDate() + 1);
  return {
    from: startOfFromDay.toISOString(),
    to: endExclusive.toISOString(),
  };
};

/** Submitted runs for history panels — limited to the last N days. */
export const fetchHistoryPanelTimerRuns = async (
  token: string,
  options?: FetchTimerRunsOptions
): Promise<TimerSession[]> => {
  const { from, to } = getLastNDaysRange(HISTORY_PANEL_LOOKBACK_DAYS);
  const sessions = await fetchTimerRunsInRange(token, from, to, options);
  return sortNewestFirst(sessions);
};

export const TIMELINE_FIRST_DAY = 1;

export const formatDateParam = (date: Date): string => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export const getWeekStart = (
  date: Date,
  firstDay: number = TIMELINE_FIRST_DAY
): Date => {
  const normalized = startOfLocalDay(date);
  const day = normalized.getDay();
  const diff = (day - firstDay + 7) % 7;
  normalized.setDate(normalized.getDate() - diff);
  return normalized;
};

export const getWeekEnd = (
  date: Date,
  firstDay: number = TIMELINE_FIRST_DAY
): Date => {
  const weekStart = getWeekStart(date, firstDay);
  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekEnd.getDate() + 6);
  return weekEnd;
};

export const getWeekRangeForDate = (
  date: Date,
  firstDay: number = TIMELINE_FIRST_DAY
): { from: string; to: string } => {
  const weekStart = getWeekStart(date, firstDay);
  const endExclusive = new Date(weekStart);
  endExclusive.setDate(endExclusive.getDate() + 7);
  return {
    from: weekStart.toISOString(),
    to: endExclusive.toISOString(),
  };
};

export const getBufferedWeekRange = (
  date: Date,
  bufferWeeks: number = 1,
  firstDay: number = TIMELINE_FIRST_DAY
): { from: string; to: string } => {
  const weekStart = getWeekStart(date, firstDay);
  const rangeStart = new Date(weekStart);
  rangeStart.setDate(rangeStart.getDate() - bufferWeeks * 7);

  const rangeEndExclusive = new Date(weekStart);
  rangeEndExclusive.setDate(
    rangeEndExclusive.getDate() + 7 + bufferWeeks * 7
  );

  return {
    from: rangeStart.toISOString(),
    to: rangeEndExclusive.toISOString(),
  };
};

export const filterSessionsInRange = (
  sessions: TimerSession[],
  from: string,
  to: string
): TimerSession[] => {
  const rangeStart = from.includes('T')
    ? new Date(from)
    : startOfLocalDay(new Date(`${from}T00:00:00`));
  const rangeEnd = to.includes('T')
    ? new Date(to)
    : startOfLocalDay(new Date(`${to}T00:00:00`));
  if (!to.includes('T')) {
    rangeEnd.setDate(rangeEnd.getDate() + 1);
  }

  return sessions.filter((session) => {
    const start = new Date(session.start_time);
    const end = new Date(session.end_time);
    return start < rangeEnd && end >= rangeStart;
  });
};

export const NAP_TIMELINE_EVENT_COLOR = '#ffffff';
export const NURSING_TIMELINE_EVENT_COLOR = '#ffffff';

export const TIMELINE_RUN_TYPES: TimerRunType[] = [
  'sleeping',
  'nursing_left',
  'nursing_right',
];

export const filterTimelineSessions = (
  sessions: TimerSession[]
): TimerSession[] =>
  sessions.filter(
    (session) =>
      session.run_type != null && TIMELINE_RUN_TYPES.includes(session.run_type)
  );

export const sessionToTimelineEvent = (
  session: TimerSession
): TimelineEventProps => {
  const isNursing =
    session.run_type === 'nursing_left' ||
    session.run_type === 'nursing_right';

  return {
    id: session.id,
    start: session.start_time,
    end: session.end_time,
    title: formatLabeledDuration(session.duration_ms),
    summary: isNursing
      ? session.run_type === 'nursing_left'
        ? 'Nursing · Left'
        : 'Nursing · Right'
      : 'Nap',
    color: isNursing ? NURSING_TIMELINE_EVENT_COLOR : NAP_TIMELINE_EVENT_COLOR,
  };
};

export const buildTimelineEventsByDate = (
  sessions: TimerSession[]
): Record<string, TimelineEventProps[]> => {
  const eventsByDate: Record<string, TimelineEventProps[]> = {};
  const maxTimelineDurationMs = 7 * 24 * 60 * 60 * 1000;

  for (const session of sessions) {
    const sessionStart = new Date(session.start_time);
    const sessionEnd = new Date(session.end_time);
    const duration = sessionEnd.getTime() - sessionStart.getTime();
    if (
      Number.isNaN(sessionStart.getTime()) ||
      Number.isNaN(sessionEnd.getTime()) ||
      duration <= 0 ||
      duration > maxTimelineDurationMs
    ) {
      continue;
    }

    let segmentStart = sessionStart;
    while (segmentStart < sessionEnd) {
      const nextDay = startOfLocalDay(segmentStart);
      nextDay.setDate(nextDay.getDate() + 1);
      const segmentEnd = nextDay < sessionEnd ? nextDay : sessionEnd;
      const dayKey = formatDateParam(segmentStart);
      const event = {
        ...sessionToTimelineEvent(session),
        start: segmentStart.toISOString(),
        end: segmentEnd.toISOString(),
      };
      const existing = eventsByDate[dayKey];
      if (existing) {
        existing.push(event);
      } else {
        eventsByDate[dayKey] = [event];
      }
      segmentStart = segmentEnd;
    }
  }

  return eventsByDate;
};

export const buildMarkedDatesFromEvents = (
  eventsByDate: Record<string, TimelineEventProps[]>
): Record<string, { marked: boolean }> => {
  const marked: Record<string, { marked: boolean }> = {};
  for (const dayKey of Object.keys(eventsByDate)) {
    if (eventsByDate[dayKey]?.length) {
      marked[dayKey] = { marked: true };
    }
  }
  return marked;
};

export const mergeTimelineEventsByDate = (
  current: Record<string, TimelineEventProps[]>,
  incoming: Record<string, TimelineEventProps[]>
): Record<string, TimelineEventProps[]> => {
  const merged = { ...current };

  for (const [dayKey, events] of Object.entries(incoming)) {
    const existing = merged[dayKey] ?? [];
    const byId = new Map(existing.map((event) => [event.id ?? event.start, event]));
    for (const event of events) {
      byId.set(event.id ?? event.start, event);
    }
    merged[dayKey] = [...byId.values()];
  }

  return merged;
};

export const mergeTimerSessions = (
  current: TimerSession[],
  incoming: TimerSession[]
): TimerSession[] => {
  const byId = new Map(current.map((session) => [session.id, session]));
  for (const session of incoming) {
    byId.set(session.id, session);
  }
  return [...byId.values()];
};

export const createTimerRun = async (
  token: string,
  startTime: string,
  options?: CreateTimerRunOptions
): Promise<TimerRunApiRecord> => {
  const response = await axios.post<{ timer_run: TimerRunApiRecord }>(
    `${API_URL}/timer_runs`,
    {
      start_time: startTime,
      ...(options?.run_type ? { run_type: options.run_type } : {}),
      ...(options?.metadata ? { metadata: options.metadata } : {}),
    },
    { headers: authHeaders(token) }
  );

  return response.data.timer_run;
};

/**
 * Bottle feedings are instant events: the API allows end_time == start_time
 * (duration 0). Sleep and nursing require end_time strictly after start_time.
 */
export const createBottleFeeding = async (
  token: string,
  payload: { start_time: string; metadata?: BottleMetadata }
): Promise<TimerRunApiRecord> => {
  const response = await axios.post<{ timer_run: TimerRunApiRecord }>(
    `${API_URL}/timer_runs`,
    {
      start_time: payload.start_time,
      run_type: 'bottle',
      submitted: true,
      metadata: payload.metadata ?? {},
    },
    { headers: authHeaders(token) }
  );

  return response.data.timer_run;
};

/** Matches backend TimerRun rule: bottle may equal; all others need end after start. */
export const isValidTimerEndTime = (params: {
  startMs: number;
  endMs: number;
  runType?: TimerRunType;
}): boolean => {
  const { startMs, endMs, runType } = params;
  if (runType === 'bottle') {
    return endMs >= startMs;
  }
  return endMs > startMs;
};

export const START_TIME_FUTURE_MESSAGE = 'Start time cannot be in the future.';
const START_TIME_SKEW_MS = 60_000;

/** Matches backend: start may be up to ~60s ahead for clock skew / "now" presses. */
export const isValidTimerStartTime = (
  start: Date,
  now: Date = new Date()
): boolean => start.getTime() <= now.getTime() + START_TIME_SKEW_MS;

/** Save is clickable only when both Started at and Ended at are set and the timer is idle. */
export const isTimerSaveEnabled = (params: {
  startTime: Date | null;
  endTime: Date | null;
  isRunning: boolean;
  isSubmitting?: boolean;
}): boolean =>
  Boolean(params.startTime && params.endTime) &&
  !params.isRunning &&
  !params.isSubmitting;

export type TimerPlaySessionState = {
  startTime: Date;
  endTime: null;
  isRunning: true;
  elapsedMs: number;
  hasStoppedSession: false;
};

export type TimerStopSessionState = {
  endTime: Date;
  isRunning: false;
  elapsedMs: number;
  hasStoppedSession: true;
};

/**
 * Local state after pressing Start (TimerScreen / TimerScreenGuest).
 * Uses existing startTime when set (e.g. from picker); otherwise `now`.
 */
export const beginTimerSession = (
  startTime: Date | null,
  now: Date = new Date()
): TimerPlaySessionState => {
  const nextStart = startTime ?? now;
  return {
    startTime: nextStart,
    endTime: null,
    isRunning: true,
    elapsedMs: Math.max(0, now.getTime() - nextStart.getTime()),
    hasStoppedSession: false,
  };
};

/**
 * Local state after pressing Stop.
 * Sets Ended at to `now` and freezes elapsed from startTime.
 */
export const stopTimerSession = (
  startTime: Date | null,
  now: Date = new Date()
): TimerStopSessionState => ({
  endTime: now,
  isRunning: false,
  elapsedMs: startTime
    ? Math.max(0, now.getTime() - startTime.getTime())
    : 0,
  hasStoppedSession: true,
});

/**
 * Local state after pressing Resume (Start after a stopped session).
 * Keeps the original startTime, clears end, and runs again.
 */
export const resumeTimerSession = (
  startTime: Date,
  now: Date = new Date()
): TimerPlaySessionState => beginTimerSession(startTime, now);

const END_TIME_AFTER_START_MESSAGE = 'End time must be after start time.';

const normalizeKnownTimerApiMessage = (message: string): string => {
  if (/end time must be after start time/i.test(message)) {
    return END_TIME_AFTER_START_MESSAGE;
  }
  if (/start time cannot be in the future/i.test(message)) {
    return START_TIME_FUTURE_MESSAGE;
  }
  return message;
};

export const getTimerApiErrorMessage = (
  error: unknown,
  fallback: string
): string => {
  if (!axios.isAxiosError(error)) {
    return fallback;
  }

  const data = error.response?.data as
    | { errors?: unknown; error?: unknown }
    | undefined;

  const errors = data?.errors;
  if (Array.isArray(errors)) {
    const joined = errors
      .filter((item): item is string => typeof item === 'string')
      .join(' ');
    if (joined.length > 0) {
      return normalizeKnownTimerApiMessage(joined);
    }
  }

  if (typeof data?.error === 'string' && data.error.length > 0) {
    return normalizeKnownTimerApiMessage(data.error);
  }

  return fallback;
};

export const fetchActiveTimerRun = async (
  token: string,
  options?: FetchActiveTimerRunOptions
): Promise<TimerRunApiRecord | null> => {
  const params = {
    ...(options?.run_type ? { run_type: options.run_type } : {}),
    ...(options?.allBabies ? { all_babies: true } : {}),
  };
  const response = await axios.get<{ timer_run: TimerRunApiRecord | null }>(
    `${API_URL}/timer_runs/active`,
    {
      headers: authHeaders(token),
      params: Object.keys(params).length > 0 ? params : undefined,
    }
  );

  return response.data.timer_run ?? null;
};

export const formatActiveTimerLabel = (
  run: TimerRunApiRecord
): string => {
  switch (run.run_type) {
    case 'nursing_left':
      return 'nursing (left) timer';
    case 'nursing_right':
      return 'nursing (right) timer';
    case 'bottle':
      return 'bottle timer';
    case 'sleeping':
    default:
      return 'sleep timer';
  }
};

export type ConfirmReplaceActiveTimerOptions = {
  excludeRunId?: number | null;
};

/**
 * Returns true if the caller may proceed with starting a new timer.
 * Shows a confirmation when another active run would be stopped.
 */
export const confirmReplaceActiveTimer = async (
  token: string,
  options?: ConfirmReplaceActiveTimerOptions
): Promise<boolean> => {
  const activeRun = await fetchActiveTimerRun(token, { allBabies: true });
  if (!activeRun) {
    return true;
  }

  if (
    options?.excludeRunId != null &&
    activeRun.id === options.excludeRunId
  ) {
    return true;
  }

  const label = formatActiveTimerLabel(activeRun);

  return new Promise((resolve) => {
    Alert.alert(
      'Timer already running',
      `A ${label} is already running. Starting this one will stop it. Continue?`,
      [
        {
          text: 'Cancel',
          style: 'cancel',
          onPress: () => resolve(false),
        },
        {
          text: 'Continue',
          style: 'destructive',
          onPress: () => resolve(true),
        },
      ]
    );
  });
};

export const NURSING_RUN_TYPES: TimerRunType[] = ['nursing_left', 'nursing_right'];

export const FEEDING_RUN_TYPES: TimerRunType[] = [
  ...NURSING_RUN_TYPES,
  'bottle',
];

export const isFeedingSession = (session: TimerSession): boolean =>
  session.run_type != null && FEEDING_RUN_TYPES.includes(session.run_type);

export const filterFeedingSessions = (
  sessions: TimerSession[]
): TimerSession[] => sortNewestFirst(sessions.filter(isFeedingSession));

export const formatFeedingSessionTitle = (session: TimerSession): string => {
  switch (session.run_type) {
    case 'nursing_left':
      return 'Nursing · Left';
    case 'nursing_right':
      return 'Nursing · Right';
    case 'bottle':
      return 'Bottle';
    default:
      return 'Feeding';
  }
};

export const formatTimelineEventAlertTitle = (session: TimerSession): string => {
  if (
    session.run_type === 'nursing_left' ||
    session.run_type === 'nursing_right'
  ) {
    return formatFeedingSessionTitle(session);
  }

  return 'Nap';
};

export const formatFeedingSessionDetails = (session: TimerSession): string => {
  if (session.run_type !== 'bottle') {
    return '';
  }

  const meta = session.metadata;
  if (!meta) {
    return '';
  }

  const parts: string[] = [];
  if (meta.amount != null && meta.amount > 0) {
    parts.push(`${meta.amount} ${meta.unit ?? 'oz'}`);
  }
  if (meta.feeding_type) {
    parts.push(meta.feeding_type);
  }
  if (meta.notes?.trim()) {
    parts.push(meta.notes.trim());
  }

  return parts.join(' · ');
};

/**
 * A finished entry that shares time with [start, end] (mirrors the API's
 * overlap rule: touching edges and boundary bottle feedings are fine).
 */
export const findOverlappingSession = (
  sessions: TimerSession[],
  candidate: { id?: string; start: Date; end: Date; run_type?: TimerRunType }
): TimerSession | null => {
  // Diaper changes happen during naps and nights; they never overlap anything.
  if (candidate.run_type === 'diaper') return null;
  const start = candidate.start.getTime();
  const end = candidate.end.getTime();
  return (
    sessions
      .filter((session) => session.id !== candidate.id && session.run_type !== 'diaper')
      .sort((a, b) => Date.parse(a.start_time) - Date.parse(b.start_time))
      .find((session) => {
        const otherStart = Date.parse(session.start_time);
        const otherEnd = Date.parse(session.end_time);
        if (otherStart < end && otherEnd > start) return true;
        return otherStart === otherEnd && otherStart > start && otherStart < end;
      }) ?? null
  );
};

const formatOverlapDateTime = (iso: string): string => {
  const date = new Date(iso);
  return `${date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}, ${formatSessionClockTime(iso)}`;
};

export const formatOverlapMessage = (session: TimerSession): string => {
  const start = formatOverlapDateTime(session.start_time);
  const end = formatSessionClockTime(session.end_time);
  const description =
    session.run_type === 'bottle'
      ? `a bottle feeding at ${start}`
      : session.run_type && NURSING_RUN_TYPES.includes(session.run_type)
        ? `a nursing session from ${start} to ${end}`
        : `a sleep from ${start} to ${end}`;
  return `This overlaps ${description}. A baby can only sleep or feed at one time.`;
};

export const getLastNursingSide = (
  sessions: TimerSession[]
): 'left' | 'right' | null => {
  const nursing = sessions
    .filter(
      (s) =>
        s.run_type === 'nursing_left' || s.run_type === 'nursing_right'
    )
    .sort((a, b) => {
      const aTime = new Date(a.submitted_at ?? a.end_time).getTime();
      const bTime = new Date(b.submitted_at ?? b.end_time).getTime();
      return bTime - aTime;
    });

  if (nursing.length === 0) return null;
  return nursing[0].run_type === 'nursing_right' ? 'right' : 'left';
};

export const submitTimerRun = async (
  token: string,
  id: number,
  payload: TimerSubmitPayload
): Promise<TimerRunApiRecord> => {
  const response = await axios.patch<{ timer_run: TimerRunApiRecord }>(
    `${API_URL}/timer_runs/${id}`,
    {
      end_time: payload.end_time,
      duration: payload.duration_ms,
      submitted: true,
      ...(payload.start_time ? { start_time: payload.start_time } : {}),
    },
    { headers: authHeaders(token) }
  );

  return response.data.timer_run;
};

/**
 * Move the start of a timer that is still going (running or paused, not yet
 * saved). Only start_time is sent, so the run keeps going on the server.
 */
export const updateRunningTimerStart = async (
  token: string,
  id: number,
  startTime: string
): Promise<TimerRunApiRecord> => {
  const response = await axios.patch<{ timer_run: TimerRunApiRecord }>(
    `${API_URL}/timer_runs/${id}`,
    { start_time: startTime },
    { headers: authHeaders(token) }
  );

  return response.data.timer_run;
};

/**
 * Why a new start for a running timer can't be used, or null if it can: it
 * must not be in the future, and from it until now must not overlap a saved
 * entry (mirrors the API).
 */
export const runningStartEditError = (
  nextStart: Date,
  savedSessions: TimerSession[],
  now: Date = new Date()
): string | null => {
  if (!isValidTimerStartTime(nextStart, now)) {
    return START_TIME_FUTURE_MESSAGE;
  }
  const conflict = findOverlappingSession(savedSessions, {
    start: nextStart,
    end: now,
  });
  return conflict ? formatOverlapMessage(conflict) : null;
};

export const deleteTimerRun = async (
  token: string,
  id: number
): Promise<void> => {
  try {
    await axios.delete(`${API_URL}/timer_runs/${id}`, {
      headers: authHeaders(token),
      validateStatus: (status) =>
        (status >= 200 && status < 300) || status === 404,
    });
  } catch (error) {
    if (axios.isAxiosError(error) && error.response?.status === 404) {
      // Already gone — treat as success for reset/delete flows.
      return;
    }
    throw error;
  }
};

/** Locale-aware clock time; omits hour12 so the device chooses 12h/24h. */
const localeClockTimeFormat: Intl.DateTimeFormatOptions = {
  hour: 'numeric',
  minute: '2-digit',
};

/** Locale-aware date + time for history metadata rows. */
const localeDateTimeFormat: Intl.DateTimeFormatOptions = {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
};

const startOfLocalDay = (date: Date): Date => {
  const normalized = new Date(date);
  normalized.setHours(0, 0, 0, 0);
  return normalized;
};

export const isEpochAnchoredDate = (date: Date): boolean =>
  date.getFullYear() < 2000;

/** True when a picker result is safe to store (not invalid / Dec 31 epoch junk). */
export const isUsableTimerPickerDate = (
  date: Date | null | undefined
): date is Date =>
  !!date &&
  !Number.isNaN(date.getTime()) &&
  !isEpochAnchoredDate(date);

/**
 * Value for the date/time spinner only. Empty/invalid/epoch field values
 * fall back to `now` so Reset / empty Ended at match first-load (fields stay empty).
 */
export const resolveTimerPickerValue = (
  fieldValue: Date | null,
  now: Date = new Date()
): Date => {
  if (!isUsableTimerPickerDate(fieldValue)) {
    return now;
  }
  return fieldValue;
};

export const applyPickerTimeToBaseDate = (
  picked: Date,
  baseDate: Date
): Date => {
  const merged = new Date(baseDate);
  merged.setHours(
    picked.getHours(),
    picked.getMinutes(),
    picked.getSeconds(),
    0
  );
  return merged;
};

export const normalizePickedTimerDate = (
  picked: Date,
  baseDate: Date
): Date => {
  if (isEpochAnchoredDate(picked)) {
    return applyPickerTimeToBaseDate(picked, baseDate);
  }
  return picked;
};

export const normalizeTimerSessionTimes = (
  start: Date,
  end: Date
): { start: Date; end: Date } => {
  const today = startOfLocalDay(new Date());
  const normalizedStart = isEpochAnchoredDate(start)
    ? applyPickerTimeToBaseDate(start, today)
    : new Date(start);
  let normalizedEnd = isEpochAnchoredDate(end)
    ? applyPickerTimeToBaseDate(end, normalizedStart)
    : new Date(end);

  if (normalizedEnd.getTime() <= normalizedStart.getTime()) {
    normalizedEnd = new Date(normalizedEnd);
    normalizedEnd.setDate(normalizedEnd.getDate() + 1);
  }

  return { start: normalizedStart, end: normalizedEnd };
};

export const getLocalDayKey = (iso: string): string => {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return 'invalid';
  }

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export const getSessionDayKey = (session: TimerSession): string =>
  getLocalDayKey(session.submitted_at ?? session.end_time);

export const formatDayGroupLabel = (dayKey: string): string => {
  const [year, month, day] = dayKey.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  if (Number.isNaN(date.getTime())) {
    return dayKey;
  }

  const today = startOfLocalDay(new Date());
  const target = startOfLocalDay(date);
  const diffDays = Math.round(
    (today.getTime() - target.getTime()) / (24 * 60 * 60 * 1000)
  );

  if (diffDays === 0) {
    return 'Today';
  }
  if (diffDays === 1) {
    return 'Yesterday';
  }

  return date.toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  });
};

export const formatSessionClockTime = (iso: string): string => {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return 'Invalid time';
  }
  return date.toLocaleTimeString(undefined, localeClockTimeFormat);
};

export const formatSessionDateTime = (iso: string): string => {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return 'Invalid time';
  }
  return date.toLocaleString(undefined, localeDateTimeFormat);
};

export const formatClockTime = (date: Date | null): string => {
  if (!date) return '';
  return date.toLocaleTimeString(undefined, localeClockTimeFormat);
};

export type TimerSessionDayGroup = {
  dayKey: string;
  label: string;
  sessions: TimerSession[];
};

export const groupSessionsByDay = (
  sessions: TimerSession[]
): TimerSessionDayGroup[] => {
  const groups = new Map<string, TimerSession[]>();

  for (const session of sessions) {
    const dayKey = getSessionDayKey(session);
    const existing = groups.get(dayKey);
    if (existing) {
      existing.push(session);
    } else {
      groups.set(dayKey, [session]);
    }
  }

  return [...groups.keys()]
    .sort((a, b) => b.localeCompare(a))
    .map((dayKey) => ({
      dayKey,
      label: formatDayGroupLabel(dayKey),
      sessions: groups.get(dayKey) ?? [],
    }));
};

export type ElapsedParts = {
  hours: string;
  minutes: string;
  seconds: string;
};

export const splitElapsed = (ms: number): ElapsedParts => {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return {
    hours: String(hours).padStart(2, '0'),
    minutes: String(minutes).padStart(2, '0'),
    seconds: String(seconds).padStart(2, '0'),
  };
};

export const formatDuration = (ms: number): string => {
  const { hours, minutes, seconds } = splitElapsed(ms);
  return `${hours}:${minutes}:${seconds}`;
};

/** Human-readable duration for timeline / history, e.g. `3h : 0m : 34s`. */
export const formatLabeledDuration = (ms: number): string => {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return `${hours}h : ${minutes}m : ${seconds}s`;
};

export const formatReadableClockTime = (iso: string): string =>
  formatSessionClockTime(iso);

export const formatSessionTimeRange = (
  start: string,
  end?: string | null
): string => {
  const startLabel = formatReadableClockTime(start);
  if (!end) {
    return startLabel;
  }

  const endDate = new Date(end);
  if (Number.isNaN(endDate.getTime())) {
    return startLabel;
  }

  return `${startLabel} – ${formatReadableClockTime(end)}`;
};

export const formatHumanDuration = (ms: number): string => {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (hours > 0) {
    return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
  }
  if (minutes > 0) {
    return `${minutes} min`;
  }
  return `${seconds} sec`;
};

const joinHistoryParts = (parts: string[]): string =>
  parts.filter((part) => part.length > 0).join(' · ');

export const formatSessionTimeAndDuration = (session: TimerSession): string => {
  const parts: string[] = [
    formatSessionTimeRange(session.start_time, session.end_time ?? undefined),
  ];
  if (session.duration_ms > 0) {
    parts.push(formatHumanDuration(session.duration_ms));
  }
  return joinHistoryParts(parts);
};

export const formatFeedingHistoryPrimary = (session: TimerSession): string => {
  const parts: string[] = [formatFeedingSessionTitle(session)];
  const details = formatFeedingSessionDetails(session);
  if (details) {
    parts.push(details);
  }
  return joinHistoryParts(parts);
};

export const formatTimerHistoryLine = (session: TimerSession): string =>
  formatSessionTimeAndDuration(session);

export const formatFeedingHistoryLine = (session: TimerSession): string => {
  const primary = formatFeedingHistoryPrimary(session);
  const timeAndDuration = formatSessionTimeAndDuration(session);
  return joinHistoryParts([primary, timeAndDuration]);
};

export const formatSessionTime = (iso: string): string =>
  formatSessionDateTime(iso);

const sortNewestFirst = (sessions: TimerSession[]): TimerSession[] => {
  return [...sessions].sort((a, b) => {
    const aTime = new Date(a.submitted_at ?? a.end_time).getTime();
    const bTime = new Date(b.submitted_at ?? b.end_time).getTime();
    return bTime - aTime;
  });
};

const normalizeSession = (raw: Record<string, unknown>): TimerSession | null => {
  const start_time = raw.start_time;
  const end_time = raw.end_time;
  const duration_ms = raw.duration_ms;

  if (
    typeof start_time !== 'string' ||
    typeof end_time !== 'string' ||
    typeof duration_ms !== 'number'
  ) {
    return null;
  }

  const id =
    raw.id != null ? String(raw.id) : `local-${start_time}-${end_time}`;
  const runType = [
    'sleeping',
    'nursing_left',
    'nursing_right',
    'bottle',
  ].includes(raw.run_type as TimerRunType)
    ? (raw.run_type as TimerRunType)
    : 'sleeping';

  return {
    id,
    start_time,
    end_time,
    duration_ms,
    submitted_at:
      typeof raw.submitted_at === 'string' ? raw.submitted_at : undefined,
    run_type: runType,
  };
};

const parseSessionsFromStorage = (data: unknown): TimerSession[] => {
  const list = Array.isArray(data)
    ? data
    : data &&
        typeof data === 'object' &&
        Array.isArray((data as { timers?: unknown }).timers)
      ? (data as { timers: unknown[] }).timers
      : [];

  return sortNewestFirst(
    list
      .map((item) =>
        item && typeof item === 'object'
          ? normalizeSession(item as Record<string, unknown>)
          : null
      )
      .filter((session): session is TimerSession => session !== null)
  );
};

export const createLocalTimerSession = (
  payload: TimerSubmitPayload
): TimerSession => ({
  id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
  start_time: payload.start_time,
  end_time: payload.end_time,
  duration_ms: payload.duration_ms,
  submitted_at: new Date().toISOString(),
  run_type: 'sleeping',
});

export const loadTimerHistoryFromCache = async (): Promise<TimerSession[]> => {
  try {
    const raw = await AsyncStorage.getItem(TIMER_HISTORY_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return parseSessionsFromStorage(parsed);
  } catch {
    return [];
  }
};

export const saveTimerHistoryToCache = async (
  sessions: TimerSession[]
): Promise<void> => {
  await AsyncStorage.setItem(
    TIMER_HISTORY_CACHE_KEY,
    JSON.stringify(sortNewestFirst(sessions))
  );
};

export const removeTimerSessionFromCache = async (
  id: string
): Promise<void> => {
  const sessions = await loadTimerHistoryFromCache();
  const next = sessions.filter((session) => session.id !== id);
  await saveTimerHistoryToCache(next);
};

export const replaceTimerSessionInCache = async (
  session: TimerSession
): Promise<void> => {
  const sessions = await loadTimerHistoryFromCache();
  if (!sessions.some((item) => item.id === session.id)) return;
  await saveTimerHistoryToCache(
    sessions.map((item) => (item.id === session.id ? session : item))
  );
};

export const prependTimerSession = (
  sessions: TimerSession[],
  session: TimerSession
): TimerSession[] => {
  const withoutDuplicate = sessions.filter((s) => s.id !== session.id);
  return sortNewestFirst([session, ...withoutDuplicate]);
};
