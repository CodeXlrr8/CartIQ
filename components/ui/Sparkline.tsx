import { useId } from "react";
import { Area, AreaChart, ResponsiveContainer } from "recharts";

export interface SparklineProps {
  /** One value per point, oldest first. */
  points: (number | null)[];
  /** Line + gradient colour; defaults to the muted brand token. */
  color?: string;
  /** Read by screen readers in place of the decorative chart. */
  label: string;
  className?: string;
}

/**
 * The one sparkline style used across the app: 2px stroke, soft gradient
 * fade beneath it, no dots, no animation. Decorative — `role="img"` carries
 * the description instead.
 */
export function Sparkline({ points, color = "var(--cq-muted)", label, className = "h-8" }: SparklineProps) {
  const gradientId = `cq-spark-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  // A single sample draws nothing as an area, so repeat it into a flat line.
  const values = points.length === 1 ? [points[0], points[0]] : points;
  const data = values.map((value, index) => ({ index, value }));

  return (
    <div className={className} role="img" aria-label={label}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart accessibilityLayer={false} data={data} margin={{ top: 2, right: 0, bottom: 2, left: 0 }}>
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.26} />
              <stop offset="100%" stopColor={color} stopOpacity={0} />
            </linearGradient>
          </defs>
          <Area
            type="monotone"
            dataKey="value"
            stroke={color}
            strokeWidth={2}
            fill={`url(#${gradientId})`}
            dot={false}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
