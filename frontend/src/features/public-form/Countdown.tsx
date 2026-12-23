"use client";

import { useEffect, useState } from "react";
import type { Language } from "@/features/forms/component/formLogic";
import { formatDateTime } from "@/utils/date";
import { secondsLeft, split, two } from "./countdownTime";

const T = {
  closes: { en: "Closes in", am: "ለመዝጊያው የቀረው ጊዜ" },
  opens: { en: "Opens in", am: "ለመክፈቻው የቀረው ጊዜ" },
  closesOn: { en: "Closes on", am: "የሚዘጋው" },
  opensOn: { en: "Opens on", am: "የሚከፈተው" },
  days: { en: ["day", "days"], am: ["ቀን", "ቀን"] },
  hours: { en: ["hour", "hours"], am: ["ሰዓት", "ሰዓት"] },
  minutes: { en: ["minute", "minutes"], am: ["ደቂቃ", "ደቂቃ"] },
  seconds: { en: ["second", "seconds"], am: ["ሰከንድ", "ሰከንድ"] },
} as const;

interface Props {
  target: string;
  /** Server clock minus this device's clock (ms) */
  offset: number;
  kind: "closes" | "opens";
  language: Language;
}

/** Seconds left, refreshed while the page is open. Only the component using it redraws. */
function useSecondsLeft(target: string, offset: number) {
  const [left, setLeft] = useState(() => secondsLeft(target, Date.now() + offset));
  useEffect(() => {
    const tick = () => setLeft(secondsLeft(target, Date.now() + offset));
    tick();
    const timer = setInterval(tick, 250);
    return () => clearInterval(timer);
  }, [target, offset]);
  return left;
}

/** True once the moment has come (false without a moment). */
export function useReached(target: string | null, offset: number) {
  const past = () => !!target && secondsLeft(target, Date.now() + offset) === 0;
  const [reached, setReached] = useState(past);
  useEffect(() => {
    const tick = () => setReached(past());
    tick();
    if (!target) return;
    const timer = setInterval(tick, 250);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target, offset]);
  return reached;
}

/** The box at the top of the form. Red in the last hour before closing. */
export function CountdownBox({ target, offset, kind, language }: Props) {
  const left = useSecondsLeft(target, offset);
  const parts = split(left);
  const urgent = kind === "closes" && left <= 3600;
  return (
    <div lang={language} role="timer" className={`mt-4 rounded-xl px-4 py-4 text-center text-white ${urgent ? "bg-red-800" : "bg-primary"}`}>
      <p className="text-sm font-semibold">{T[kind][language]}</p>
      <div className="mx-auto mt-2 grid max-w-sm grid-cols-4 gap-2">
        {(["days", "hours", "minutes", "seconds"] as const).map((unit) => (
          <p key={unit}>
            <span className={`block text-3xl font-bold leading-tight tabular-nums sm:text-4xl ${urgent ? "text-white" : "text-golden-bright"}`}>{unit === "days" ? parts.days : two(parts[unit])}</span>
            <span className="text-xs sm:text-sm">{T[unit][language][parts[unit] === 1 ? 0 : 1]}</span>
          </p>
        ))}
      </div>
      <p className="mt-2 text-sm">
        {T[kind === "closes" ? "closesOn" : "opensOn"][language]} {formatDateTime(target)}
      </p>
    </div>
  );
}

/** The small line above the send button, always in view. */
export function CountdownLine({ target, offset, kind, language }: Props) {
  const left = useSecondsLeft(target, offset);
  const { days, hours, minutes, seconds } = split(left);
  return (
    <p lang={language} aria-hidden className={`mb-2 text-center text-sm font-semibold tabular-nums ${left <= 3600 ? "text-red-700" : "text-primary"}`}>
      {T[kind][language]} {days > 0 && `${days} ${T.days[language][days === 1 ? 0 : 1]} `}
      {two(hours)}:{two(minutes)}:{two(seconds)}
    </p>
  );
}
