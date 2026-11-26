"use client";

import React from "react";

interface CalorieRingProps {
  consumed: number;
  target: number | null;
  size?: number;
  strokeWidth?: number;
  labelRemaining?: string;
  labelOver?: string;
}

export function CalorieRing({
  consumed,
  target,
  size = 188,
  strokeWidth = 14,
  labelRemaining = "Remaining",
  labelOver = "Over target",
}: CalorieRingProps) {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const effectiveTarget = target && target > 0 ? target : 2000;
  const rawPct = target && target > 0 ? (consumed / target) * 100 : 0;
  const clampedPct = Math.min(100, Math.max(0, rawPct));
  const strokeDashoffset =
    circumference - (clampedPct / 100) * circumference;

  const isOver = target !== null && target > 0 && consumed > target;
  const delta = target !== null ? Math.abs(Math.round(target - consumed)) : 0;

  const strokeColor = isOver
    ? "var(--destructive)"
    : rawPct >= 85
      ? "#FF9F0A"
      : "var(--primary)";

  return (
    <div
      className="relative flex items-center justify-center select-none"
      style={{ width: size, height: size }}
    >
      <svg
        width={size}
        height={size}
        className="-rotate-90 transform"
        aria-label={`Calorie progress ${Math.round(rawPct)}%`}
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          className="text-muted/70"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={strokeColor}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={
            target && target > 0 ? strokeDashoffset : circumference
          }
          className="transition-all duration-700 ease-out"
        />
      </svg>

      <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-3">
        <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
          {target === null
            ? "No Target"
            : isOver
              ? labelOver
              : labelRemaining}
        </span>
        <span className="text-3xl font-bold tracking-tight tabular-nums mt-0.5">
          {target === null ? Math.round(consumed) : delta}
        </span>
        <span className="text-xs text-muted-foreground tabular-nums mt-0.5">
          {target === null
            ? "kcal logged"
            : `${Math.round(rawPct)}% · ${effectiveTarget} kcal`}
        </span>
      </div>
    </div>
  );
}
