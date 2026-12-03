import { useServerTimer } from '../hooks/useServerTimer';

interface CountdownBarProps {
  deadlineMs: number | null;
  durationMs: number;
  active: boolean;
  label?: string;
}

export function CountdownBar({
  deadlineMs,
  durationMs,
  active,
  label,
}: CountdownBarProps) {
  const { remainingMs, progress } = useServerTimer(deadlineMs, durationMs, active);
  const secondsText = (remainingMs / 1000).toFixed(1).padStart(4, '0');

  let barColor = '#15803D'; // --status-safe
  if (remainingMs <= 2000) {
    barColor = '#DC2626'; // --status-danger
  } else if (remainingMs <= 4000) {
    barColor = '#D97706'; // --status-warn
  }

  return (
    <div className="w-full space-y-1.5">
      <div className="flex items-center justify-between text-xs font-semibold">
        <span className="uppercase tracking-wider text-[#5E5C54]">
          {label ?? 'Time Left'}
        </span>
        <span
          className="font-mono-tabular text-sm font-bold"
          style={{ color: active ? barColor : '#5E5C54' }}
        >
          {active ? `${secondsText}s` : '--.-s'}
        </span>
      </div>
      <div className="h-3 w-full overflow-hidden rounded-full border-2 border-[#141413] bg-[#EAE8E0]">
        <div
          className="h-full transition-colors duration-150"
          style={{
            width: `${Math.round(progress * 1000) / 10}%`,
            backgroundColor: barColor,
          }}
        />
      </div>
    </div>
  );
}
