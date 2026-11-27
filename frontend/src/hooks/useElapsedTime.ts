'use client';

import { useEffect, useState } from 'react';

export function useElapsedSeconds(startTimeIso: string | null | undefined): number {
  const computeElapsed = () => {
    if (!startTimeIso) return 0;
    const ms = Date.now() - new Date(startTimeIso).getTime();
    return Math.max(0, Math.floor(ms / 1000));
  };

  const [elapsed, setElapsed] = useState<number>(computeElapsed);

  useEffect(() => {
    if (!startTimeIso) {
      setElapsed(0);
      return;
    }

    setElapsed(computeElapsed());
    const interval = window.setInterval(() => {
      setElapsed(computeElapsed());
    }, 1000);

    return () => window.clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startTimeIso]);

  return elapsed;
}
