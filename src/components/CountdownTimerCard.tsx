import { useEffect, useState } from 'react';
import { CalendarClock, CheckCircle2, Radio } from 'lucide-react';
import {
  computeCountdownState,
  padCountdownUnit,
  resolveEventTimeWindow,
} from '../domain/countdownUtils';
import type { EditionSettings, ScheduleDay } from '../domain/types';

interface CountdownTimerCardProps {
  settings: EditionSettings;
  schedule: ScheduleDay[];
}

export function CountdownTimerCard({
  settings,
  schedule,
}: CountdownTimerCardProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const eventWindow = resolveEventTimeWindow(settings, schedule);

  useEffect(() => {
    setNowMs(Date.now());
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [eventWindow.startAtMs, eventWindow.endAtMs]);

  const countdown = computeCountdownState(
    nowMs,
    eventWindow.startAtMs,
    eventWindow.endAtMs,
  );
  const timeZone = settings.timeZone || 'Asia/Kolkata';

  const formattedStart = new Date(eventWindow.startAtMs).toLocaleString('en-IN', {
    timeZone,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const formattedEnd = new Date(eventWindow.endAtMs).toLocaleDateString('en-IN', {
    timeZone,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  return (
    <section
      aria-label="Event countdown timer"
      data-testid="homepage-countdown-card"
      className="bg-[#F8F7F4] border border-stone-200 rounded-xl p-5 sm:p-6 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="w-7 h-7 rounded-md bg-[#1B2A4A] text-white flex items-center justify-center shrink-0">
            <CalendarClock className="w-4 h-4" />
          </span>
          <div>
            <p className="text-[11px] font-semibold tracking-wider uppercase text-stone-500">
              {countdown.phase === 'UPCOMING'
                ? 'Official Event Countdown'
                : countdown.phase === 'LIVE'
                  ? 'Championship Status'
                  : 'Edition Status'}
            </p>
            <p className="text-xs font-mono text-stone-600">
              Starts {formattedStart} IST
            </p>
          </div>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-bold tracking-wider uppercase ${
            countdown.phase === 'LIVE'
              ? 'bg-[#7C1D26] text-white'
              : countdown.phase === 'COMPLETED'
                ? 'bg-[#1B2A4A] text-white'
                : 'bg-white border border-stone-200 text-[#1B2A4A]'
          }`}
        >
          {countdown.phase === 'LIVE' && (
            <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
          )}
          {countdown.phase === 'LIVE'
            ? 'LIVE'
            : countdown.phase === 'COMPLETED'
              ? 'COMPLETED'
              : 'UPCOMING'}
        </span>
      </div>

      {countdown.phase === 'UPCOMING' && (
        <div
          aria-live="off"
          className="grid grid-cols-4 gap-2 sm:gap-3"
        >
          {(
            [
              { label: 'Days', value: padCountdownUnit(countdown.days), accent: false },
              { label: 'Hours', value: padCountdownUnit(countdown.hours), accent: false },
              { label: 'Minutes', value: padCountdownUnit(countdown.minutes), accent: false },
              { label: 'Seconds', value: padCountdownUnit(countdown.seconds), accent: true },
            ] as const
          ).map((unit) => (
            <div
              key={unit.label}
              className="bg-white border border-stone-200/90 rounded-lg py-3 px-2 text-center shadow-2xs"
            >
              <p
                className={`font-display tabular-nums text-3xl sm:text-4xl font-bold leading-none ${
                  unit.accent ? 'text-[#7C1D26]' : 'text-[#1B2A4A]'
                }`}
              >
                {unit.value}
              </p>
              <p className="text-[11px] font-medium uppercase tracking-wider text-stone-500 mt-1.5">
                {unit.label}
              </p>
            </div>
          ))}
        </div>
      )}

      {countdown.phase === 'LIVE' && (
        <div className="bg-white border border-[#7C1D26]/25 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="w-9 h-9 rounded-full bg-[#FDF2F3] text-[#7C1D26] flex items-center justify-center shrink-0">
              <Radio className="w-5 h-5" />
            </span>
            <div>
              <p className="font-display text-2xl font-bold text-[#141413] leading-tight">
                LIVE · Championship Ongoing
              </p>
              <p className="text-xs text-stone-600 mt-0.5">
                {settings.displayTitle} runs through {formattedEnd} (IST).
              </p>
            </div>
          </div>
          <span className="self-start sm:self-center font-mono text-xs font-semibold text-[#7C1D26] uppercase tracking-wider">
            Ongoing
          </span>
        </div>
      )}

      {countdown.phase === 'COMPLETED' && (
        <div className="bg-white border border-stone-200 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="w-9 h-9 rounded-full bg-[#1B2A4A]/10 text-[#1B2A4A] flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-5 h-5" />
            </span>
            <div>
              <p className="font-display text-2xl font-bold text-[#141413] leading-tight">
                COMPLETED
              </p>
              <p className="text-xs text-stone-600 mt-0.5">
                {settings.displayTitle} concluded on {formattedEnd}.
              </p>
            </div>
          </div>
          <span className="self-start sm:self-center font-mono text-xs font-semibold text-[#1B2A4A] uppercase tracking-wider">
            Archive Ready
          </span>
        </div>
      )}
    </section>
  );
}
