// Fuel is only a placeholder for now: greyed out, no data, no clicks, no ops.
export function FuelPlaceholder() {
  return (
    <div
      data-testid="fuel-placeholder"
      title="Fuel is a placeholder. It does not read anything yet."
      className="pointer-events-none flex h-9 shrink-0 items-center gap-1.5 rounded-[6px] border border-dashed border-border bg-secondary/60 px-2 text-[11px] leading-none font-medium text-muted-foreground opacity-80 select-none"
    >
      <span aria-hidden className="block h-1.5 w-6 rounded-full bg-[var(--grid-line-major)]" />
      <span className="whitespace-nowrap">Fuel (placeholder)</span>
    </div>
  )
}
