/** A bar filling `fraction` of its space, at least 2px wide unless the fraction is 0. */
export function CohortBar({ fraction, color }: { fraction: number; color: string }) {
  return (
    <svg aria-hidden="true" className="block h-4 w-full">
      <rect width={`${fraction * 100}%`} height="16" rx="2" fill={color} style={{ minWidth: fraction > 0 ? 2 : 0 }} />
    </svg>
  );
}
