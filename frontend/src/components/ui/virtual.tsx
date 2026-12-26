import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { cx } from ".";

interface Props<T> {
  items: T[];
  row: number;
  render: (item: T) => ReactNode;
  id: (item: T) => string;
  label: string;
  className?: string;
  /** Called when the reader reaches the top, so a "new messages" note can clear. */
  onTop?: (atTop: boolean) => void;
  jump?: number;
}

/** Draws only the rows in view, and holds the reader's place when rows arrive above. */
export function VirtualList<T>({ items, row, render, id, label, className, onTop, jump }: Props<T>) {
  const box = useRef<HTMLDivElement>(null);
  const [top, setTop] = useState(0);
  const [height, setHeight] = useState(600);
  const first = useRef<string | undefined>(undefined);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const watch = new ResizeObserver(() => setHeight(el.clientHeight));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  useLayoutEffect(() => {
    const el = box.current;
    const before = first.current;
    first.current = items[0] && id(items[0]);
    if (!el || !before || el.scrollTop < row / 2) return;
    const moved = items.findIndex((x) => id(x) === before);
    if (moved > 0) el.scrollTop += moved * row;
  }, [items, row, id]);

  useLayoutEffect(() => {
    if (jump) box.current?.scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [jump]);

  const from = Math.max(0, Math.floor(top / row) - 6);
  const to = Math.min(items.length, Math.ceil((top + height) / row) + 6);
  return (
    <div
      ref={box}
      className={cx("scroll [overflow-anchor:none]", className)}
      onScroll={(e) => {
        setTop(e.currentTarget.scrollTop);
        onTop?.(e.currentTarget.scrollTop < row / 2);
      }}
    >
      <ul aria-label={label} className="relative" style={{ height: items.length * row }}>
        {items.slice(from, to).map((item, n) => (
          <li key={id(item)} aria-setsize={items.length} aria-posinset={from + n + 1} className="absolute inset-x-0" style={{ top: (from + n) * row, height: row }}>
            {render(item)}
          </li>
        ))}
      </ul>
    </div>
  );
}
