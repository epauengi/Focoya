export function RainOverlay({ count = 16 }: { count?: number }) {
  const drops = Array.from({ length: count }, (_, i) => {
    const far = i % 2 === 1;
    const left = `${((i * 100) / count + ((i * 7) % 5)) % 98}%`;
    const delay = `${((i * 0.27) % 1.8).toFixed(2)}s`;
    const duration = far ? `${(1.75 + (i % 3) * 0.25).toFixed(2)}s` : `${(1.15 + (i % 3) * 0.18).toFixed(2)}s`;
    return { id: i, far, left, delay, duration };
  });

  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none">
      {drops.map((drop) => (
        <span
          key={drop.id}
          className={drop.far ? 'ambient-rain-line ambient-rain-line--far' : 'ambient-rain-line'}
          style={{
            left: drop.left,
            animationDelay: drop.delay,
            animationDuration: drop.duration,
          }}
        />
      ))}
    </div>
  );
}
