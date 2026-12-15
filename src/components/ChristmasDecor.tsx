'use client';

import React, { useMemo } from 'react';
import { usePathname } from 'next/navigation';
import { useStore } from './StoreProvider';
import { generateSnowflakes, shouldShowSnowfall } from '@/lib/christmas';

export function ChristmasDecor() {
  const { hydrated, prefs } = useStore();
  const pathname = usePathname();

  const snowflakes = useMemo(() => generateSnowflakes(28), []);

  if (!hydrated || !prefs.christmasTheme) {
    return null;
  }

  if (!shouldShowSnowfall(prefs.christmasTheme, pathname)) {
    return null;
  }

  return (
    <>
      <div
        aria-hidden="true"
        className="pointer-events-none fixed left-0 right-0 top-16 z-20 h-28"
        style={{
          background:
            'radial-gradient(60% 100% at 20% 0%, rgba(224, 90, 71, 0.14), transparent 70%), radial-gradient(50% 100% at 50% 0%, rgba(52, 211, 153, 0.08), transparent 75%), radial-gradient(60% 100% at 85% 0%, rgba(245, 184, 65, 0.12), transparent 70%)',
        }}
      />

      <div
        data-christmas-snow="true"
        aria-hidden="true"
        className="christmas-snow-layer pointer-events-none fixed inset-0 z-30 overflow-hidden"
      >
        {snowflakes.map((flake) => (
          <span
            key={flake.id}
            className="christmas-snowflake pointer-events-none absolute top-0 select-none"
            style={
              {
                left: `${flake.leftPct}%`,
                opacity: flake.opacity,
                animationDuration: `${flake.durationSec}s`,
                animationDelay: `${flake.delaySec}s`,
                '--snow-drift': `${flake.driftPx}px`,
              } as React.CSSProperties
            }
          >
            {flake.symbol === 'flake' ? (
              <span
                className="block leading-none text-slate-100/90 drop-shadow-[0_0_6px_rgba(248,250,252,0.45)]"
                style={{ fontSize: `${flake.sizePx}px` }}
              >
                ❄
              </span>
            ) : (
              <span
                className="block rounded-full bg-slate-100/85 shadow-[0_0_6px_rgba(248,250,252,0.5)]"
                style={{
                  width: `${flake.sizePx}px`,
                  height: `${flake.sizePx}px`,
                }}
              />
            )}
          </span>
        ))}
      </div>
    </>
  );
}
