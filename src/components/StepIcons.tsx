const base = {
  width: 22,
  height: 22,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.5,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};

export function IconKey() {
  return (
    <svg {...base}>
      <circle cx="8" cy="15" r="4" />
      <path d="M11 12l8-8M16 7l2 2M14 9l2 2" />
      <circle cx="8" cy="15" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
}
export function IconList() {
  return (
    <svg {...base}>
      <path d="M6 3h8l4 4v14H6z" />
      <path d="M14 3v4h4" />
      <path d="M9 13h6M9 16.5h4" />
      <path d="M3.5 9.5h3" strokeDasharray="1 2" />
    </svg>
  );
}
export function IconLock() {
  return (
    <svg {...base}>
      <rect x="5" y="10.5" width="14" height="10" rx="2" />
      <path d="M8 10.5V7.5a4 4 0 018 0v3" />
      <circle cx="12" cy="15.5" r="1.2" />
    </svg>
  );
}
export function IconSeal() {
  return (
    <svg {...base}>
      <path d="M12 2.8l7.8 4.5v9.4L12 21.2l-7.8-4.5V7.3z" />
      <circle cx="9" cy="10" r=".9" fill="currentColor" stroke="none" />
      <circle cx="12" cy="10" r=".9" fill="currentColor" stroke="none" />
      <circle cx="15" cy="10" r=".9" fill="currentColor" stroke="none" />
      <circle cx="10.5" cy="13" r=".9" fill="currentColor" stroke="none" />
      <circle cx="13.5" cy="13" r=".9" fill="currentColor" stroke="none" />
      <circle cx="12" cy="16" r=".9" fill="currentColor" stroke="none" />
    </svg>
  );
}
export function IconCheck() {
  return (
    <svg {...base}>
      <path d="M12 3l7 3v5c0 4.5-3 8.2-7 10-4-1.8-7-5.5-7-10V6z" />
      <path d="M8.8 12.2l2.2 2.2 4.4-4.6" />
    </svg>
  );
}
