import React, { useEffect, useState } from 'react';
import { formatCountdown, formatOfferCountdown } from '../utils/engine';

interface LiveCountdownProps {
  targetMs: number;
  className?: string;
  zeroLabel?: string;
}

/**
 * Isolated 1-second timer components prevent full-application re-renders.
 */
export const LiveMarketCountdown: React.FC<LiveCountdownProps> = ({
  targetMs,
  className = '',
  zeroLabel = '00:00',
}) => {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => {
      if (!document.hidden) setNow(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, []);
  const remaining = Math.max(0, targetMs - now);
  return (
    <span className={className}>
      {remaining > 0 ? formatCountdown(remaining) : zeroLabel}
    </span>
  );
};

export const LiveMatchCountdown: React.FC<LiveCountdownProps> = ({
  targetMs,
  className = '',
  zeroLabel = 'BAŞLAMAYA HAZIR',
}) => {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => {
      if (!document.hidden) setNow(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, []);
  const remaining = Math.max(0, targetMs - now);
  return (
    <span className={className}>
      {remaining > 0 ? formatOfferCountdown(remaining) : zeroLabel}
    </span>
  );
};

export const LiveOfferCountdown: React.FC<LiveCountdownProps> = ({
  targetMs,
  className = '',
  zeroLabel = '00:00:00',
}) => {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => {
      if (!document.hidden) setNow(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, []);
  const remaining = Math.max(0, targetMs - now);
  return (
    <span className={className}>
      {remaining > 0 ? formatOfferCountdown(remaining) : zeroLabel}
    </span>
  );
};
