export function Brand({ compact = false }) {
  return (
    <span className="flex items-center gap-2.5 text-lg font-extrabold tracking-tight">
      <img src="/favicon.svg" alt={compact ? 'PlacementIQ' : ''} className="size-8" />
      {!compact && 'PlacementIQ'}
    </span>
  );
}
