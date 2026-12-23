/** Time left, split for the countdown on the public form (tested in countdownTime.test.ts). */
export interface TimeLeft {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
}

/** Whole seconds from now to a moment, never below 0. Part of a second counts as one, so 0 means the moment has come. */
export const secondsLeft = (target: string, now: number) => Math.max(0, Math.ceil((Date.parse(target) - now) / 1000));

export const split = (total: number): TimeLeft => ({
  days: Math.floor(total / 86400),
  hours: Math.floor(total / 3600) % 24,
  minutes: Math.floor(total / 60) % 60,
  seconds: total % 60,
});

export const two = (n: number) => String(n).padStart(2, "0");

/** How far the server's clock is ahead of this device's (ms), from an answer asked for at `sent` and received at `received`. */
export const clockOffset = (serverTime: string, sent: number, received: number) => Date.parse(serverTime) - (sent + received) / 2;
