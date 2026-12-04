import type { ReactNode } from "react";

const marks = {
  brand: <path d="M12 2 14.6 9.4 22 12l-7.4 2.6L12 22l-2.6-7.4L2 12l7.4-2.6z" />,
  current: <path d="M2.5 9.5c3-3 5.7-3 8.9 0 3.1 3 5.8 3 10.1 0m-19 5c3-3 5.7-3 8.9 0 3.1 3 5.8 3 10.1 0" />,
  journal: <path d="M5 3h14v18H5zM8 3v18m3-12h5m-5 4h5" />,
  guide: <path d="M3 4.5h6.5L12 7l2.5-2.5H21v14h-6.5L12 21l-2.5-2.5H3zM12 7v14" />,
  forward: <path d="M3 12h16m-7-7 7 7-7 7" />,
  radar: <><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="4.3" /><path d="m12 12 6-6" /><circle cx="12" cy="12" r=".7" fill="currentColor" /></>,
  collection: <><path d="m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5" /></>,
  track: <><path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5" /><path d="m12 7 1.4 3.6L17 12l-3.6 1.4L12 17l-1.4-3.6L7 12l3.6-1.4z" /></>,
  crosshair: <><path d="M8 3H5a2 2 0 0 0-2 2v3m13-5h3a2 2 0 0 1 2 2v3m0 8v3a2 2 0 0 1-2 2h-3m-8 0H5a2 2 0 0 1-2-2v-3m9-8v8m-4-4h8" /></>,
  left: <path d="m14 6-6 6 6 6" />,
  right: <path d="m10 6 6 6-6 6" />,
  plus: <path d="M12 5v14M5 12h14" />,
  check: <path d="m5 12 4 4L19 6" />,
  external: <><path d="M13 5h6v6m0-6-9 9m6 0v5H5V8h5" /></>,
  close: <path d="m6 6 12 12M18 6 6 18" />,
  wave: <path d="M2 12h4l2-6 4 12 4-12 2 6h4" />,
  map: <path d="m3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2V5Zm6-2v16m6-14v16" />,
  sound: <path d="M4 9h4l4-4v14l-4-4H4V9Zm12 0a4 4 0 0 1 0 6m2.5-8.5a7.5 7.5 0 0 1 0 11" />,
  mute: <path d="M4 9h4l4-4v14l-4-4H4V9Zm12 1 4 4m0-4-4 4" />,
  compass: <><circle cx="12" cy="12" r="9" /><path d="m15.5 8.5-2 5-5 2 2-5 5-2Z" /></>,
  laurel: <><path d="M12 21C5 18 2 13 4 6m8 15c7-3 10-8 8-15M5 11 2 8m4 7-4-1m6 4-3 1m14-8 3-3m-4 7 4-1m-6 4 3 1" /><path d="m12 3 1.2 3.1 3.3.2-2.5 2.1.8 3.2-2.8-1.8-2.8 1.8.8-3.2-2.5-2.1 3.3-.2Z" /></>,
  leaf: <path d="M20 4C11 3 4 8 4 14a6 6 0 0 0 6 6c6 0 11-7 10-16ZM4 20l11-11" />,
  refresh: <><path d="M20 9a8 8 0 1 0 0 6m0-11v5h-5" /></>,
} satisfies Record<string, ReactNode>;

export function Icon({ name, size = 20 }: { name: keyof typeof marks; size?: number }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24"
    fill="none" stroke="currentColor" strokeWidth={1.65} strokeLinecap="round" strokeLinejoin="round">
    {marks[name]}
  </svg>;
}
