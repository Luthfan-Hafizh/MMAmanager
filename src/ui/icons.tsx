// Line icons (24px grid, stroke 1.8), drawn for this game.

import type { ReactNode } from "react";

const I = ({ children, size = 18 }: { children: ReactNode; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {children}
  </svg>
);

export const Icons = {
  home: () => <I><path d="M3 11.5 12 4l9 7.5" /><path d="M5.5 10v9.5h13V10" /><path d="M10 19.5v-5h4v5" /></I>,
  inbox: () => <I><path d="M3 13.5 5.5 5h13l2.5 8.5" /><path d="M3 13.5V19h18v-5.5h-5.5a3.5 3.5 0 0 1-7 0H3Z" /></I>,
  user: () => <I><circle cx="12" cy="8" r="4" /><path d="M4.5 20c1.2-3.6 4-5.5 7.5-5.5s6.3 1.9 7.5 5.5" /></I>,
  training: () => <I><path d="M6.5 7v10M17.5 7v10M3.5 9.5v5M20.5 9.5v5M6.5 12h11" /></I>,
  glove: () => <I><path d="M7 11V7.5A3.5 3.5 0 0 1 10.5 4h3A4.5 4.5 0 0 1 18 8.5V13a5 5 0 0 1-5 5H9.5A2.5 2.5 0 0 1 7 15.5V11Z" /><path d="M7 11H5.5A1.5 1.5 0 0 0 4 12.5v0A2.5 2.5 0 0 0 6.5 15H7" /><path d="M9 18v2.5h6V18" /><path d="M11 8h4" /></I>,
  contract: () => <I><path d="M14 3.5H7A1.5 1.5 0 0 0 5.5 5v14A1.5 1.5 0 0 0 7 20.5h10a1.5 1.5 0 0 0 1.5-1.5V8L14 3.5Z" /><path d="M14 3.5V8h4.5M8.5 12.5h7M8.5 16h4" /></I>,
  money: () => <I><rect x="3" y="6" width="18" height="12" rx="2" /><circle cx="12" cy="12" r="2.6" /><path d="M6.5 9.5v.01M17.5 14.5v.01" /></I>,
  calendar: () => <I><rect x="3.5" y="5" width="17" height="15.5" rx="2" /><path d="M3.5 10h17M8 3v4M16 3v4" /></I>,
  trophy: () => <I><path d="M8 4h8v5a4 4 0 0 1-8 0V4Z" /><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8.5 20.5h7M9.5 17h5" /></I>,
  belt: () => <I><rect x="2.5" y="9" width="19" height="6" rx="1.5" /><circle cx="12" cy="12" r="3.6" /><path d="M12 10.3v3.4" /></I>,
  news: () => <I><path d="M5 5.5h11v13H6.5A1.5 1.5 0 0 1 5 17V5.5Z" /><path d="M16 9h3v8a1.5 1.5 0 0 1-3 0" /><path d="M8 9h5M8 12h5M8 15h3" /></I>,
  search: () => <I><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4.2-4.2" /></I>,
  building: () => <I><path d="M4 20.5V8l8-4.5L20 8v12.5" /><path d="M8 20.5v-5h8v5M8 11h.01M12 11h.01M16 11h.01" /></I>,
  settings: () => <I><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V21a2 2 0 0 1-4 0v-.1a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3a2 2 0 0 1 0-4h.1a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3h.1a1.6 1.6 0 0 0 1-1.5V3a2 2 0 0 1 4 0v.1a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8v.1a1.6 1.6 0 0 0 1.5 1H21a2 2 0 0 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1Z" /></I>,
  users: () => <I><circle cx="9" cy="8" r="3.5" /><path d="M2.5 19.5c.9-3 3.4-4.8 6.5-4.8s5.6 1.8 6.5 4.8" /><path d="M15.5 4.8a3.5 3.5 0 0 1 0 6.5M18 14.9c1.7.6 3 2.2 3.5 4.6" /></I>,
  binoculars: () => <I><circle cx="6.5" cy="15.5" r="3.5" /><circle cx="17.5" cy="15.5" r="3.5" /><path d="M10 15.5h4M5 12l2-7h3v10.5M19 12l-2-7h-3v10.5" /></I>,
  briefcase: () => <I><rect x="3" y="7" width="18" height="12.5" rx="2" /><path d="M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7M3 12.5h18" /></I>,
  play: () => <I><path d="M7 5v14l11-7L7 5Z" /></I>,
  bolt: () => <I><path d="M13 3 5 13.5h6L10 21l8-10.5h-6L13 3Z" /></I>,
  heart: () => <I><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z" /></I>,
  alert: () => <I><path d="M12 4 2.5 20h19L12 4Z" /><path d="M12 10v4.5M12 17.5v.01" /></I>,
  check: () => <I><path d="m5 12.5 4.5 4.5L19 7.5" /></I>,
  x: () => <I><path d="M6 6l12 12M18 6 6 18" /></I>,
  arrow: () => <I><path d="M5 12h14M13 6l6 6-6 6" /></I>,
  up: () => <I size={14}><path d="M12 19V5M6 11l6-6 6 6" /></I>,
  down: () => <I size={14}><path d="M12 5v14M6 13l6 6 6-6" /></I>,
  pen: () => <I><path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4Z" /><path d="m13.5 6.5 4 4" /></I>,
  book: () => <I><path d="M12 6.5C10 5 7.5 4.5 4 4.5v13c3.5 0 6 .5 8 2 2-1.5 4.5-2 8-2v-13c-3.5 0-6 .5-8 2Z" /><path d="M12 6.5v13" /></I>,
  full: () => <I><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" /></I>,
  unfull: () => <I><path d="M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5" /></I>,
  menu: () => <I><path d="M4 7h16M4 12h16M4 17h16" /></I>,
  help: () => <I><circle cx="12" cy="12" r="8.8" /><path d="M9.6 9.4a2.5 2.5 0 0 1 4.9.7c0 1.7-2.5 2.1-2.5 3.9M12 17v.01" /></I>,
  chevron: () => <I size={14}><path d="m6.5 9.5 5.5 5.5 5.5-5.5" /></I>,
  star: () => <I><path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.8L12 3.5Z" /></I>,
  medkit: () => <I><rect x="3.5" y="7" width="17" height="12.5" rx="2" /><path d="M9 7V5h6v2M12 10.5v5.5M9.2 13.2h5.6" /></I>,
  mic: () => <I><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7" /></I>,
  rail: () => <I><rect x="3.5" y="4.5" width="17" height="15" rx="2" /><path d="M9.5 4.5v15M15.5 10l-2 2 2 2" /></I>,
  medal: () => <I><path d="M8 3.5h8l-2.2 6.2M8 3.5l2.2 6.2" /><circle cx="12" cy="15" r="5.2" /><path d="m12 12.4 .8 1.6 1.8.3-1.3 1.2.3 1.8-1.6-.9-1.6.9.3-1.8-1.3-1.2 1.8-.3.8-1.6Z" /></I>,
  camp: () => <I><path d="M12 4.5 3 19.5h18L12 4.5Z" /><path d="M12 11.5 8 19.5M12 11.5l4 8M10.5 2.8 12 4.5l1.5-1.7" /></I>,
  target: () => <I><circle cx="12" cy="12" r="7.5" /><circle cx="12" cy="12" r="2.6" /><path d="M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4" /></I>,
  plan: () => <I><rect x="5" y="5" width="14" height="15.5" rx="2" /><path d="M9 5a3 3 0 0 1 6 0" /><path d="m8.5 11 3 3M11.5 11l-3 3M13.5 16.5c1.8 0 2.8-1 2.8-3" /></I>,
  chat: () => <I><path d="M4 5.5h12.5v9H9.5L6 17.5v-3H4v-9Z" /><path d="M19 9.5h1.5v8H18.5V20l-3-2.5h-3.5" /></I>,
  ranks: () => <I><path d="M10 6h10.5M10 12h10.5M10 18h10.5" /><path d="M4 4.5 5.5 4v4M3.8 11a1.3 1.3 0 0 1 2.5.4c0 1-2.5 1.6-2.5 2.6h2.6M4 16.5h2.2L5 18a1.2 1.2 0 1 1-1.2 1.6" strokeWidth="1.5" /></I>,
  versus: () => <I><path d="M4 7.5h11M11.5 4 15 7.5 11.5 11" /><path d="M20 16.5H9M12.5 13 9 16.5l3.5 3.5" /></I>,
  bank: () => <I><path d="M3.5 9.5 12 4.5l8.5 5h-17Z" /><path d="M6 12.5V17M10 12.5V17M14 12.5V17M18 12.5V17M4 20h16" /></I>,
  scale: () => <I><path d="M12 4v16M6 20h12M5 8h14" /><path d="M5 8 2.5 13.5a3 3 0 0 0 5 0L5 8ZM19 8l-2.5 5.5a3 3 0 0 0 5 0L19 8Z" /></I>,
  cage: () => <I><path d="M8.3 3.5h7.4l5 5v7l-5 5H8.3l-5-5v-7l5-5Z" /><path d="M10 8h4l2 2v4l-2 2h-4l-2-2v-4l2-2Z" /></I>,
  pin: () => <I size={16}><path d="M9 3.5h6l-1 6 3.500 3.500v1.500h-11V13L10 9.500l-1-6Z" /><path d="M12 14.500v6" /></I>,
  skip: () => <I size={16}><path d="M5 6v12l7-6-7-6ZM12.500 6v12l7-6-7-6Z" /></I>,
  shield: () => <I><path d="M12 3.500 5 6v5.500c0 4.300 2.800 7.300 7 9 4.200-1.700 7-4.700 7-9V6l-7-2.500Z" /><path d="m9 11.800 2.200 2.200 3.800-4" /></I>,
  lock: () => <I><rect x="5" y="10.500" width="14" height="10" rx="2" /><path d="M8 10.500V8a4 4 0 0 1 8 0v2.500" /></I>,
};

export function Logo({ size = 30 }: { size?: number }) {
  return (
    // A title-belt plate on its strap: the app icon (public/favicon.svg) without its dark tile.
    <svg width={size} height={size} viewBox="2 6 60 52" aria-hidden="true">
      <rect x="2" y="25" width="60" height="14" fill="#3a3a3a" />
      <polygon points="8,22 16,11 48,11 56,22 56,42 48,53 16,53 8,42" fill="var(--accent)" />
      <polygon points="12,23.5 18.5,15 45.5,15 52,23.5 52,40.5 45.5,49 18.5,49 12,40.5" fill="none" stroke="#fff" strokeOpacity="0.55" strokeWidth="1.4" />
      <polygon points="19.5,42.3 19.5,22 25.8,22 32,30.6 38.2,22 44.5,22 44.5,42.3 39,42.3 39,31.4 32,40.1 25,31.4 25,42.3" fill="#fff" />
    </svg>
  );
}
