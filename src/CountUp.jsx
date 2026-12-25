import { useEffect, useRef, useState } from 'react';

// Splits "INR 1,250.5 min" into prefix, number and suffix; anything without a number is shown as is.
const NUMBER = /^(\D*?)(\d[\d,]*(?:\.\d+)?)(.*)$/s;
const DURATION_MS = 350;

function parse(text) {
  const match = NUMBER.exec(text);
  if (!match) return null;
  const [, prefix, digits, suffix] = match;
  const decimals = digits.includes('.') ? digits.split('.')[1].length : 0;
  return { prefix, suffix, decimals, grouped: digits.includes(','), pad: digits.split('.')[0].replace(/,/g, '').length, target: Number(digits.replace(/,/g, '')) };
}

function format(value, parts) {
  let text = value.toFixed(parts.decimals);
  if (parts.grouped) text = Number(text).toLocaleString('en', { minimumFractionDigits: parts.decimals, maximumFractionDigits: parts.decimals });
  else text = text.padStart(parts.pad + (parts.decimals ? parts.decimals + 1 : 0), '0');
  return `${parts.prefix}${text}${parts.suffix}`;
}

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * Counts a metric up from its previous value (zero at first). Screen readers and text
 * selection get the final value straight away; the animated copy is aria-hidden.
 */
export function CountUp({ value }) {
  const text = String(value ?? '');
  const parts = parse(text);
  const from = useRef(0);
  const [display, setDisplay] = useState(() => (parts && !reducedMotion() ? format(0, parts) : text));

  useEffect(() => {
    const current = parse(text);
    if (!current || reducedMotion() || typeof window.requestAnimationFrame !== 'function') {
      setDisplay(text);
      return undefined;
    }
    const start = performance.now();
    const origin = from.current;
    let frame = 0;
    const step = (now) => {
      const progress = Math.min(1, (now - start) / DURATION_MS);
      const eased = 1 - (1 - progress) ** 3;
      setDisplay(progress < 1 ? format(origin + (current.target - origin) * eased, current) : text);
      if (progress < 1) frame = window.requestAnimationFrame(step);
    };
    frame = window.requestAnimationFrame(step);
    from.current = current.target;
    return () => window.cancelAnimationFrame(frame);
  }, [text]);

  if (!parts) return text;
  return <><span aria-hidden="true">{display}</span><span className="visually-hidden">{text}</span></>;
}
