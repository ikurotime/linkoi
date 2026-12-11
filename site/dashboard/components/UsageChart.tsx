import type { DailyPoint } from '../usage';

export function UsageChart({ points }: { points: DailyPoint[] }) {
  const max = Math.max(1, ...points.map((point) => point.requests));
  const width = 600;
  const height = 160;
  const padding = 12;
  const gap = 3;
  const barWidth = points.length > 0 ? (width - padding * 2 - gap * (points.length - 1)) / points.length : 0;

  return (
    <figure className="chart">
      <figcaption className="sr-only">Requests per day for the last {points.length} days.</figcaption>
      <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none">
        <line x1={padding} y1={height - 18} x2={width - padding} y2={height - 18} className="chart-baseline" />
        {points.map((point, index) => {
          const barHeight = Math.round((point.requests / max) * (height - 38));
          return (
            <rect
              key={point.day}
              x={padding + index * (barWidth + gap)}
              y={height - 18 - barHeight}
              width={barWidth}
              height={Math.max(barHeight, point.requests > 0 ? 2 : 0)}
              rx="2"
              className="chart-bar"
            >
              <title>
                {point.day}: {point.requests} requests
              </title>
            </rect>
          );
        })}
      </svg>
      <div className="chart-labels">
        <span>{points[0]?.day.slice(5) ?? ''}</span>
        <span>{points[points.length - 1]?.day.slice(5) ?? ''}</span>
      </div>
    </figure>
  );
}
