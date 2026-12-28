// The few drawn marks the site uses. All 16px, drawn in the text colour, hidden from screen readers.
const base = { width: 16, height: 16, viewBox: "0 0 16 16", fill: "none", stroke: "currentColor", strokeWidth: 1.5, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;

// The mark: a plane seen from low down, with its band of focus.
export const Mark = ({ size = 18 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
    <path d="M9.5 9h13L29 23H3z" fill="currentColor" opacity="0.28" />
    <path d="M7.1 14h17.8l2 4.5H5.1z" fill="currentColor" />
  </svg>
);
export const Copy = () => (<svg {...base}><rect x="5.5" y="5.5" width="8" height="8" rx="1.5" /><path d="M10.5 3.5v-.25A1.25 1.25 0 0 0 9.25 2H3.25A1.25 1.25 0 0 0 2 3.25v6A1.25 1.25 0 0 0 3.25 10.5h.25" /></svg>);
export const Check = () => (<svg {...base}><path d="m3 8.5 3.2 3.2L13 4.8" /></svg>);
export const Play = () => (<svg {...base} fill="currentColor" stroke="none"><path d="M4.5 2.9v10.2a.6.6 0 0 0 .92.5l8-5.1a.6.6 0 0 0 0-1L5.42 2.4a.6.6 0 0 0-.92.5Z" /></svg>);
export const Pause = () => (<svg {...base} fill="currentColor" stroke="none"><rect x="3.5" y="2.5" width="3.25" height="11" rx="0.8" /><rect x="9.25" y="2.5" width="3.25" height="11" rx="0.8" /></svg>);
export const SoundOn = () => (<svg {...base}><path d="M2 6.2v3.6h2.4L8 12.8V3.2L4.4 6.2z" fill="currentColor" stroke="none" /><path d="M10.4 5.6a3.4 3.4 0 0 1 0 4.8M12.3 3.7a6 6 0 0 1 0 8.6" /></svg>);
export const SoundOff = () => (<svg {...base}><path d="M2 6.2v3.6h2.4L8 12.8V3.2L4.4 6.2z" fill="currentColor" stroke="none" /><path d="m10.6 6 3.6 4M14.2 6l-3.6 4" /></svg>);
export const Left = () => (<svg {...base}><path d="M10 3 5 8l5 5" /></svg>);
export const Right = () => (<svg {...base}><path d="m6 3 5 5-5 5" /></svg>);
export const Close = () => (<svg {...base}><path d="m3.5 3.5 9 9M12.5 3.5l-9 9" /></svg>);
export const Arrow = () => (<svg {...base}><path d="M3 8h10M9 4l4 4-4 4" /></svg>);
