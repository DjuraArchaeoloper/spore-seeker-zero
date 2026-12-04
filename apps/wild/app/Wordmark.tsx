export function SporeSeal({ size = 30 }: { size?: number }) {
  return <svg className="spore-seal" width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
    <path d="M2 2h26l10 10v26H12L2 28z" stroke="currentColor" strokeWidth="1.5" />
    <path d="M20 7c-3.9 9.6-4.2 9.9-13 13 8.8 3.1 9.1 3.4 13 13 3.4-9.5 3.9-10 13-13-9.1-3-9.6-3.5-13-13z" fill="currentColor" />
    <path d="m14.5 25.5 11-11" stroke="var(--seal-stock, #090e2d)" strokeWidth="1.7" strokeLinecap="square" />
  </svg>;
}

export function Wordmark() {
  return <span className="wordmark" aria-hidden="true">SPØR <span>WILD</span></span>;
}
