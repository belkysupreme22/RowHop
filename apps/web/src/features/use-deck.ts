import type { Model } from "@rowhop/contracts";
import { useCallback, useEffect, useRef, useState } from "react";

type Card = Model["Event"];
export function useDeck(cards: Card[]) {
  const [index, select] = useState(0);
  const [outgoing, deal] = useState<{ card: Card; direction: number } | null>(null);
  const [paused, pause] = useState(false);
  const [reduced, reduce] = useState(false);
  const [visible, show] = useState(false);
  const [touching, touch] = useState(false);
  const [hover, over] = useState(false);
  const stack = useRef<HTMLDivElement>(null);
  const current = cards[index] ?? cards[0];
  const size = cards.length;
  const playing = visible && !paused && !reduced && !touching && !hover && size > 1;
  useEffect(() => {
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const motion = () => reduce(media.matches);
    motion();
    media.addEventListener("change", motion);
    let inView = false;
    const visibility = () => show(inView && !document.hidden);
    const observer = new IntersectionObserver(
      ([entry]) => {
        inView = entry.intersectionRatio >= 0.45;
        visibility();
      },
      { threshold: [0, 0.45] },
    );
    if (stack.current) observer.observe(stack.current);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      observer.disconnect();
      media.removeEventListener("change", motion);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, []);
  const step = useCallback(
    (by: number) => {
      if (size < 2 || !by) return;
      if (!reduced) deal({ card: current, direction: Math.sign(by) });
      select((i) => ((i < size ? i : 0) + by + size) % size);
    },
    [current, size, reduced],
  );
  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(() => step(1), 6000);
    return () => clearTimeout(timer);
  }, [playing, step]);
  useEffect(() => {
    if (!outgoing) return;
    const timer = setTimeout(() => deal(null), 620);
    return () => clearTimeout(timer);
  }, [outgoing]);
  return {
    current,
    stack,
    outgoing,
    step,
    index,
    paused,
    pause,
    playing,
    reduced,
    touch,
    over,
    reset: () => {
      select(0);
      deal(null);
      over(false);
    },
  };
}
