import type { ReactNode } from "react";

const marks = {
  brand: <><path d="M12 2v20M3.34 7l17.32 10M3.34 17 20.66 7" /><circle cx="12" cy="12" r="4" /></>,
  radar: <><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="4.3" /><path d="m12 12 6-6" /><circle cx="12" cy="12" r=".7" fill="currentColor" /></>,
  collection: <><path d="m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5" /></>,
  crosshair: <><path d="M8 3H5a2 2 0 0 0-2 2v3m13-5h3a2 2 0 0 1 2 2v3m0 8v3a2 2 0 0 1-2 2h-3m-8 0H5a2 2 0 0 1-2-2v-3m9-8v8m-4-4h8" /></>,
  left: <path d="m14 6-6 6 6 6" />,
  right: <path d="m10 6 6 6-6 6" />,
  plus: <path d="M12 5v14M5 12h14" />,
  check: <path d="m5 12 4 4L19 6" />,
  external: <><path d="M13 5h6v6m0-6-9 9m6 0v5H5V8h5" /></>,
  close: <path d="m6 6 12 12M18 6 6 18" />,
  wave: <path d="M2 12h4l2-6 4 12 4-12 2 6h4" />,
  refresh: <><path d="M20 9a8 8 0 1 0 0 6m0-11v5h-5" /></>,
} satisfies Record<string, ReactNode>;

export function Icon({ name, size = 20 }: { name: keyof typeof marks; size?: number }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24"
    fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
    {marks[name]}
  </svg>;
}
