export function LeavesOverlay({ count = 8 }: { count?: number }) {
  const leaves = Array.from({ length: count }, (_, i) => ({
    id: i,
    left: `${((i * 100) / count + ((i * 11) % 9)) % 95}%`,
    delay: `${(i * 1.15).toFixed(2)}s`,
    duration: `${(7.5 + (i % 4) * 1.4).toFixed(1)}s`,
    scale: (0.75 + (i % 3) * 0.25).toFixed(2),
  }));

  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none">
      {leaves.map((leaf) => (
        <span
          key={leaf.id}
          className="ambient-leaf"
          style={{
            left: leaf.left,
            animationDelay: leaf.delay,
            animationDuration: leaf.duration,
            width: `${Math.round(9 * Number(leaf.scale))}px`,
            height: `${Math.round(7 * Number(leaf.scale))}px`,
          }}
        />
      ))}
    </div>
  );
}
