import React from 'react';
import { CalendarClock, Clock } from 'lucide-react';
import { Input } from '@/src/components/ui/Input';
import { previewExpiryDate, type DurationPayload } from '@/src/lib/duration';

interface DurationBuilderProps {
  value: DurationPayload;
  onChange: (next: DurationPayload) => void;
  allowLifetime?: boolean;
}

const MODE_OPTIONS: { id: DurationPayload['mode']; label: string }[] = [
  { id: 'hours', label: 'Hours' },
  { id: 'days', label: 'Days' },
  { id: 'months', label: 'Months' },
  { id: 'years', label: 'Years' },
  { id: 'custom', label: 'Y/D/H/M' },
  { id: 'exact', label: 'Date & Time' },
  { id: 'lifetime', label: 'Lifetime' },
];

function getDefaultExactDateTime() {
  const next = new Date(Date.now() + 7 * 86400 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${next.getFullYear()}-${pad(next.getMonth() + 1)}-${pad(next.getDate())}T${pad(next.getHours())}:${pad(next.getMinutes())}`;
}

export function DurationBuilder({
  value,
  onChange,
  allowLifetime = true,
}: DurationBuilderProps) {
  const modes = allowLifetime
    ? MODE_OPTIONS
    : MODE_OPTIONS.filter((m) => m.id !== 'lifetime');

  const previewDate = previewExpiryDate(value);

  const switchMode = (mode: DurationPayload['mode']) => {
    if (mode === 'lifetime') onChange({ mode: 'lifetime' });
    else if (mode === 'hours') onChange({ mode: 'hours', amount: 12 });
    else if (mode === 'days') onChange({ mode: 'days', amount: 30 });
    else if (mode === 'months') onChange({ mode: 'months', amount: 3 });
    else if (mode === 'years') onChange({ mode: 'years', amount: 1 });
    else if (mode === 'custom')
      onChange({ mode: 'custom', years: 0, days: 7, hours: 12, minutes: 0 });
    else onChange({ mode: 'exact', exactDateTime: getDefaultExactDateTime() });
  };

  return (
    <div className="space-y-3 rounded-xl border border-white/[0.08] bg-[#0c0c0d] p-3.5">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-200">
          <Clock className="h-3.5 w-3.5 text-[#FF233F]" />
          Access Duration & Expiry
        </span>
        <span className="text-[11px] text-zinc-500">Server-enforced UTC</span>
      </div>

      {/* Mode Switcher */}
      <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4">
        {modes.map((m) => {
          const active = value.mode === m.id;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => switchMode(m.id)}
              className={`drago-focus rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'border-[#E50924]/55 bg-[#26090D] text-white'
                  : 'border-white/10 bg-[#111111] text-zinc-400 hover:text-zinc-100'
              }`}
            >
              {m.label}
            </button>
          );
        })}
      </div>

      {/* Mode Specific Controls */}
      {value.mode === 'hours' && (
        <div className="space-y-2">
          <Input
            label="Duration in Hours (Example: 1, 6, 12, 24, 72)"
            type="number"
            min={1}
            max={87600}
            value={value.amount}
            onChange={(e) =>
              onChange({ mode: 'hours', amount: Math.max(1, Number(e.target.value) || 1) })
            }
          />
          <div className="flex flex-wrap gap-1.5">
            {[1, 6, 12, 24, 72].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => onChange({ mode: 'hours', amount: preset })}
                className="rounded border border-white/10 bg-[#111111] px-2.5 py-1 font-mono text-[11px] text-zinc-300 hover:border-[#E50924]/50 hover:text-white"
              >
                {preset}h
              </button>
            ))}
          </div>
        </div>
      )}

      {value.mode === 'days' && (
        <div className="space-y-2">
          <Input
            label="Duration in Days (Example: 1, 7, 14, 30, 90)"
            type="number"
            min={1}
            max={36500}
            value={value.amount}
            onChange={(e) =>
              onChange({ mode: 'days', amount: Math.max(1, Number(e.target.value) || 1) })
            }
          />
          <div className="flex flex-wrap gap-1.5">
            {[1, 7, 14, 30, 90].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => onChange({ mode: 'days', amount: preset })}
                className="rounded border border-white/10 bg-[#111111] px-2.5 py-1 font-mono text-[11px] text-zinc-300 hover:border-[#E50924]/50 hover:text-white"
              >
                {preset}d
              </button>
            ))}
          </div>
        </div>
      )}

      {value.mode === 'months' && (
        <div className="space-y-2">
          <Input
            label="Duration in Months (30 days/mo · Example: 1, 3, 6)"
            type="number"
            min={1}
            max={1200}
            value={value.amount}
            onChange={(e) =>
              onChange({ mode: 'months', amount: Math.max(1, Number(e.target.value) || 1) })
            }
          />
          <div className="flex flex-wrap gap-1.5">
            {[1, 3, 6, 12].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => onChange({ mode: 'months', amount: preset })}
                className="rounded border border-white/10 bg-[#111111] px-2.5 py-1 font-mono text-[11px] text-zinc-300 hover:border-[#E50924]/50 hover:text-white"
              >
                {preset} mo
              </button>
            ))}
          </div>
        </div>
      )}

      {value.mode === 'years' && (
        <div className="space-y-2">
          <Input
            label="Duration in Years (Example: 1, 2, 5)"
            type="number"
            min={1}
            max={100}
            value={value.amount}
            onChange={(e) =>
              onChange({ mode: 'years', amount: Math.max(1, Number(e.target.value) || 1) })
            }
          />
          <div className="flex flex-wrap gap-1.5">
            {[1, 2, 3, 5].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => onChange({ mode: 'years', amount: preset })}
                className="rounded border border-white/10 bg-[#111111] px-2.5 py-1 font-mono text-[11px] text-zinc-300 hover:border-[#E50924]/50 hover:text-white"
              >
                {preset} yr
              </button>
            ))}
          </div>
        </div>
      )}

      {value.mode === 'custom' && (
        <div className="space-y-2">
          <p className="text-[11px] text-zinc-400">
            Combine units (Example: 0 Years, 7 Days, 12 Hours, 30 Minutes)
          </p>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <Input
              label="Years"
              type="number"
              min={0}
              max={100}
              value={value.years ?? 0}
              onChange={(e) =>
                onChange({ ...value, years: Math.max(0, Number(e.target.value) || 0) })
              }
            />
            <Input
              label="Days"
              type="number"
              min={0}
              max={3650}
              value={value.days ?? 0}
              onChange={(e) =>
                onChange({ ...value, days: Math.max(0, Number(e.target.value) || 0) })
              }
            />
            <Input
              label="Hours"
              type="number"
              min={0}
              max={8760}
              value={value.hours ?? 0}
              onChange={(e) =>
                onChange({ ...value, hours: Math.max(0, Number(e.target.value) || 0) })
              }
            />
            <Input
              label="Minutes"
              type="number"
              min={0}
              max={59}
              value={value.minutes ?? 0}
              onChange={(e) =>
                onChange({ ...value, minutes: Math.max(0, Number(e.target.value) || 0) })
              }
            />
          </div>
        </div>
      )}

      {value.mode === 'exact' && (
        <div className="space-y-1.5">
          <Input
            label="Exact Expiration Date & Time (Local Time)"
            type="datetime-local"
            leftIcon={<CalendarClock className="h-4 w-4" />}
            value={value.exactDateTime}
            onChange={(e) =>
              onChange({ mode: 'exact', exactDateTime: e.target.value })
            }
            hint="Example: 2026-12-31 23:59 — expires at that exact clock time."
          />
        </div>
      )}

      {value.mode === 'lifetime' && (
        <p className="text-xs text-zinc-300">
          Lifetime access — account never expires unless suspended or banned by an operator.
        </p>
      )}

      {/* Live Preview Banner */}
      <div className="rounded-lg border border-white/[0.06] bg-[#080808] px-3 py-2 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-zinc-400">Computed Expiry:</span>
          <span className="font-mono font-medium text-white tabular-nums">
            {value.mode === 'lifetime'
              ? 'Never (Lifetime)'
              : previewDate
                ? `${previewDate.toLocaleString()} (${previewDate.toISOString().slice(0, 19).replace('T', ' ')} UTC)`
                : 'Enter a duration > 0'}
          </span>
        </div>
        <p className="mt-1 text-[11px] text-zinc-500">
          Examples: 12 Hours = short test · 30 Days = monthly plan · 1 Year = annual seat ·
          Exact Date & Time = fixed deadline
        </p>
      </div>
    </div>
  );
}
