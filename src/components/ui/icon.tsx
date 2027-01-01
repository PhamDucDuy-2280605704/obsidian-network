export type IconName =
  | "dashboard"
  | "workspace"
  | "bell"
  | "users"
  | "layers"
  | "shield-check"
  | "megaphone"
  | "settings"
  | "clipboard-list"
  | "activity"
  | "grid"
  | "chevron-down"
  | "check";

type IconProps = {
  name: IconName;
  size?: number;
  strokeWidth?: number;
  className?: string;
};

const paths: Record<IconName, readonly string[]> = {
  dashboard: [
    "M3.5 3.5h7v7h-7z",
    "M13.5 3.5h7v4.5h-7z",
    "M13.5 10.5h7v10h-7z",
    "M3.5 13.5h7v7h-7z",
  ],
  workspace: [
    "M3.5 8.5 12 3.8l8.5 4.7v9L12 21l-8.5-3.5z",
    "M3.5 8.5 12 13l8.5-4.5",
    "M12 13v8",
  ],
  bell: [
    "M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9",
    "M10 21h4",
  ],
  users: [
    "M16 20v-1.5a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4V20",
    "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8",
    "M22 20v-1.5a4 4 0 0 0-3-3.87",
    "M16 3.13a4 4 0 0 1 0 7.75",
  ],
  layers: [
    "m12 3 9 5-9 5-9-5 9-5z",
    "m3 12 9 5 9-5",
    "m3 16 9 5 9-5",
  ],
  "shield-check": [
    "M12 3 19 6v5.2c0 4.4-2.8 7.8-7 9.8-4.2-2-7-5.4-7-9.8V6z",
    "m8.5 12 2.2 2.2 4.8-5",
  ],
  megaphone: [
    "m3 11 17-6v14L3 13z",
    "M7 14.4 9.5 21h4L11 15.8",
    "M20 10h1.5a1.5 1.5 0 0 1 0 3H20",
  ],
  settings: [
    "M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z",
    "M19.4 15a1.7 1.7 0 0 0 .34 1.88l.06.06-1.7 2.94-.08-.02a1.7 1.7 0 0 0-1.77.5l-.06.07h-3.4l-.04-.08a1.7 1.7 0 0 0-1.56-.98h-.1l-2.94-1.7.02-.08a1.7 1.7 0 0 0-.5-1.77l-.07-.06v-3.4l.08-.04a1.7 1.7 0 0 0 .98-1.56v-.1l1.7-2.94.08.02a1.7 1.7 0 0 0 1.77-.5l.06-.07h3.4l.04.08a1.7 1.7 0 0 0 1.56.98h.1l2.94 1.7-.02.08a1.7 1.7 0 0 0 .5 1.77l.07.06v3.4z",
  ],
  "clipboard-list": [
    "M9 4.5h6a2 2 0 0 1 2 2V21H7V6.5a2 2 0 0 1 2-2z",
    "M9 4.5V3h6v1.5",
    "M10 10h4M10 14h4M10 18h4",
  ],
  activity: ["M3 12h4l3-8 4 16 3-8h4"],
  grid: ["M4 4h6v6H4z", "M14 4h6v6h-6z", "M4 14h6v6H4z", "M14 14h6v6h-6z"],
  "chevron-down": ["m6 9 6 6 6-6"],
  check: ["m5 12 4.5 4.5L19 7"],
};

export function Icon({ name, size = 18, strokeWidth = 1.8, className }: IconProps) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths[name].map((path) => <path key={path} d={path} />)}
    </svg>
  );
}
