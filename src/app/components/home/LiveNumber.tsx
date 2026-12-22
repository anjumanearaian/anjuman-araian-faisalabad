import { useEffect, useRef, useState } from "react";

const ROLL_MS = 1_400;
const CHANGE_MS = 8_000;
const format = (value: number) => value.toLocaleString("en-US");

/**
 * Shows a number from the backend. It rolls up once when first seen, and rolls
 * from the old value to the new one, with a "+2" or "−1" mark, when the backend
 * value really changes. It always ends on the exact backend value.
 */
export default function LiveNumber({ value, active, ready = true, prefix = "" }: { value: number; active: boolean; ready?: boolean; prefix?: string }) {
  const [shown, setShown] = useState(value);
  const [change, setChange] = useState(0);
  const current = useRef(value);
  const target = useRef(value);
  const started = useRef(false);

  useEffect(() => {
    const show = (next: number) => { current.current = next; setShown(next); };
    const previous = target.current;
    target.current = value;
    // Before it is seen, or while the first backend answer is pending, there is nothing to compare with.
    if (!active || !ready) { show(value); return; }

    const first = !started.current;
    started.current = true;
    if (!first && previous !== value) setChange(value - previous);

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { show(value); return; }
    const from = first ? 0 : current.current;
    if (from === value) return;
    const begin = performance.now();
    let frame = 0;
    const step = (now: number) => {
      const progress = Math.min(1, Math.max(0, (now - begin) / ROLL_MS));
      show(progress === 1 ? value : Math.round(from + (value - from) * (1 - (1 - progress) ** 3)));
      if (progress < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    // Browsers pause frames in hidden tabs; this makes sure the exact value is shown in the end.
    const settle = window.setTimeout(() => { cancelAnimationFrame(frame); show(value); }, ROLL_MS + 200);
    return () => { cancelAnimationFrame(frame); window.clearTimeout(settle); };
  }, [value, active, ready]);

  useEffect(() => {
    if (!change) return;
    const timer = window.setTimeout(() => setChange(0), CHANGE_MS);
    return () => window.clearTimeout(timer);
  }, [change, value]);

  return <span className="home-live">
    <span aria-hidden="true">{prefix}{format(shown)}</span>
    <span className="home-live__exact">{prefix}{format(value)} </span>
    {change !== 0 && <span className={`home-live__change${change < 0 ? " home-live__change--down" : ""}`} key={`${value}`} aria-hidden="true">{change > 0 ? "+" : "−"}{format(Math.abs(change))}</span>}
  </span>;
}
