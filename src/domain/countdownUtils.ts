import type { EditionSettings, ScheduleDay } from './types';

export type EventCountdownPhase = 'UPCOMING' | 'LIVE' | 'COMPLETED';

export interface CountdownBreakdown {
  phase: EventCountdownPhase;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  totalRemainingSeconds: number;
  statusBadge: 'COUNTDOWN' | 'ONGOING' | 'COMPLETED';
}

export interface EventTimeWindow {
  startAtIso: string;
  endAtIso: string;
  startAtMs: number;
  endAtMs: number;
}

const DEFAULT_START_ISO = '2026-12-02T09:00:00+05:30';
const DEFAULT_END_ISO = '2026-12-09T18:00:00+05:30';

export function padCountdownUnit(value: number): string {
  const safe = Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
  return String(safe).padStart(2, '0');
}

export function resolveEventTimeWindow(
  settings: Pick<
    EditionSettings,
    'eventStartAt' | 'eventEndAt' | 'closingCeremonyDate' | 'timeZone'
  >,
  schedule: Pick<ScheduleDay, 'date' | 'startTime' | 'endTime'>[] = [],
): EventTimeWindow {
  const sortedDates = [...schedule]
    .map((day) => day.date)
    .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
    .sort();

  const firstScheduleDay = schedule.find((d) => d.date === sortedDates[0]);
  const fallbackStartTime =
    firstScheduleDay?.startTime && /^\d{2}:\d{2}/.test(firstScheduleDay.startTime)
      ? `${firstScheduleDay.startTime.slice(0, 5)}:00`
      : '09:00:00';

  const fallbackStartIso = sortedDates[0]
    ? `${sortedDates[0]}T${fallbackStartTime}+05:30`
    : DEFAULT_START_ISO;

  const closingDate = /^\d{4}-\d{2}-\d{2}$/.test(settings.closingCeremonyDate)
    ? settings.closingCeremonyDate
    : sortedDates[sortedDates.length - 1] ?? '2026-12-09';
  const fallbackEndIso = `${closingDate}T18:00:00+05:30`;

  const candidateStartIso = settings.eventStartAt?.trim() || fallbackStartIso;
  const candidateEndIso = settings.eventEndAt?.trim() || fallbackEndIso;

  const parsedStart = Date.parse(candidateStartIso);
  const parsedEnd = Date.parse(candidateEndIso);

  const startAtIso = Number.isFinite(parsedStart)
    ? candidateStartIso
    : DEFAULT_START_ISO;
  const startAtMs = Number.isFinite(parsedStart)
    ? parsedStart
    : Date.parse(DEFAULT_START_ISO);

  const rawEndIso = Number.isFinite(parsedEnd)
    ? candidateEndIso
    : DEFAULT_END_ISO;
  const rawEndMs = Number.isFinite(parsedEnd)
    ? parsedEnd
    : Date.parse(DEFAULT_END_ISO);

  const endAtMs = rawEndMs >= startAtMs ? rawEndMs : startAtMs;
  const endAtIso = rawEndMs >= startAtMs ? rawEndIso : startAtIso;

  return {
    startAtIso,
    endAtIso,
    startAtMs,
    endAtMs,
  };
}

export function computeCountdownState(
  nowMs: number,
  startAtMs: number,
  endAtMs: number,
): CountdownBreakdown {
  if (!Number.isFinite(nowMs) || !Number.isFinite(startAtMs) || !Number.isFinite(endAtMs)) {
    return {
      phase: 'UPCOMING',
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
      totalRemainingSeconds: 0,
      statusBadge: 'COUNTDOWN',
    };
  }

  if (nowMs < startAtMs) {
    const totalRemainingSeconds = Math.max(
      0,
      Math.floor((startAtMs - nowMs) / 1000),
    );
    const days = Math.floor(totalRemainingSeconds / 86400);
    const hours = Math.floor((totalRemainingSeconds % 86400) / 3600);
    const minutes = Math.floor((totalRemainingSeconds % 3600) / 60);
    const seconds = totalRemainingSeconds % 60;

    return {
      phase: 'UPCOMING',
      days,
      hours,
      minutes,
      seconds,
      totalRemainingSeconds,
      statusBadge: 'COUNTDOWN',
    };
  }

  if (nowMs <= endAtMs) {
    return {
      phase: 'LIVE',
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
      totalRemainingSeconds: 0,
      statusBadge: 'ONGOING',
    };
  }

  return {
    phase: 'COMPLETED',
    days: 0,
    hours: 0,
    minutes: 0,
    seconds: 0,
    totalRemainingSeconds: 0,
    statusBadge: 'COMPLETED',
  };
}
