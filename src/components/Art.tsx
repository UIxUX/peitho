/** Thin eight-point starburst, Peitho's mark. Inherits the text colour. */
export function Star({ size = 34 }: { size?: number }) {
  return (
    <svg className="star" width={size} height={size} viewBox="0 0 40 40" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
      {[0, 45, 90, 135].map((a) => (
        <line key={a} x1="20" y1="3" x2="20" y2="37" transform={`rotate(${a} 20 20)`} />
      ))}
    </svg>
  );
}

/** Soft animated gradient with film grain. Purely decorative. */
export function Mesh() {
  return (
    <div className="mesh" aria-hidden="true">
      <i />
      <i />
      <i />
      <i />
    </div>
  );
}

const PATHS: Record<string, string> = {
  dashboard: "M4 4h7v9H4zM13 4h7v5h-7zM13 11h7v9h-7zM4 15h7v5H4z",
  knowledge: "M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h11M9 8h6",
  autopilot: "M12 21a9 9 0 1 1 9-9M12 7v5l3 2M17 17l4 4M21 17l-4 4",
  connect: "M9 15l6-6M10.5 6.5l1-1a4.2 4.2 0 0 1 6 6l-1 1M13.5 17.5l-1 1a4.2 4.2 0 0 1-6-6l1-1",
  sparkle: "M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.7 2.3L22 19l-2.3.7L19 22l-.7-2.3L16 19l2.3-.7z",
  target: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 12h.01",
  shield: "M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.500-7-4.500-7-9V6zM9.500 12l2 2 3.500-4",
};

export function Icon({ name, size = 18 }: { name: keyof typeof PATHS | string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}
