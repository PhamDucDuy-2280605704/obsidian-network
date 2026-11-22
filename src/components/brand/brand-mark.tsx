type BrandMarkProps = {
  compact?: boolean;
};

export function BrandMark({ compact = false }: BrandMarkProps) {
  return (
    <span className={`brand-lockup${compact ? " brand-lockup--compact" : ""}`}>
      <span className="brand-symbol" aria-hidden="true">
        <svg viewBox="0 0 40 40" fill="none">
          <path d="M20 3.5 35.5 12.4v15.2L20 36.5 4.5 27.6V12.4L20 3.5Z" stroke="currentColor" strokeWidth="1.3" />
          <path d="m20 9.2 10.4 6v9.6L20 30.8 9.6 24.8v-9.6L20 9.2Z" stroke="currentColor" strokeWidth="1.1" opacity=".7" />
          <path d="m20 14.6 5.8 3.3v4.2L20 25.4l-5.8-3.3v-4.2l5.8-3.3Z" fill="currentColor" />
        </svg>
      </span>
      {!compact && (
        <span className="brand-name">
          <span>OBSIDIAN</span>
          <span>NETWORK</span>
        </span>
      )}
    </span>
  );
}
