import React, { useEffect, useState } from 'react';
import { Clock } from 'lucide-react';

function getFormattedLagosTime(): string {
  const formattedTime = new Date()
    .toLocaleTimeString('en-NG', {
      timeZone: 'Africa/Lagos',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    })
    .replace(/\b(am|pm)\b/gi, (match) => match.toUpperCase());
  return `${formattedTime} - Lagos Time`;
}

export function LagosClockBar() {
  const [lagosTime, setLagosTime] = useState<string>(() =>
    getFormattedLagosTime()
  );

  useEffect(() => {
    setLagosTime(getFormattedLagosTime());
    const intervalId = window.setInterval(() => {
      setLagosTime(getFormattedLagosTime());
    }, 1000);
    return () => window.clearInterval(intervalId);
  }, []);

  return (
    <div className="bg-white pt-3 pb-1 px-4 flex justify-center">
      <div
        role="timer"
        aria-live="off"
        aria-label="Current Lagos Time"
        className="inline-flex items-center gap-2 bg-black text-[#FCD34D] border border-[#C9972C] rounded-full py-1.5 px-4 text-xs sm:text-sm font-bold tabular-nums shadow-xs whitespace-nowrap"
      >
        <Clock className="w-3.5 h-3.5 text-[#FCD34D] shrink-0" aria-hidden="true" />
        <span>{lagosTime}</span>
      </div>
    </div>
  );
}
