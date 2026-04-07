'use client';

import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';

interface MonthlyData {
  month: string;
  count: number;
  sonnet_count: number;
  opus_count: number;
}

interface TimelineChartProps {
  data: MonthlyData[];
  className?: string;
}

const CustomTooltip = ({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: { value: number; name: string; fill: string }[];
  label?: string;
}) => {
  if (!active || !payload?.length) return null;
  const total = payload.reduce((s, p) => s + p.value, 0);
  return (
    <div className="bg-card border border-border rounded-lg p-3 text-xs shadow-lg">
      <div className="font-mono text-muted-foreground mb-2">{label}</div>
      {payload.map((p) => (
        <div key={p.name} className="flex items-center gap-2 py-0.5">
          <span className="w-2 h-2 rounded-full inline-block" style={{ backgroundColor: p.fill }} />
          <span className="text-foreground">{p.name}:</span>
          <span className="font-semibold text-foreground">{p.value}</span>
        </div>
      ))}
      <div className="border-t border-border mt-2 pt-2 flex justify-between">
        <span className="text-muted-foreground">Total</span>
        <span className="font-semibold text-foreground">{total}</span>
      </div>
    </div>
  );
};

export function TimelineChart({ data, className }: TimelineChartProps) {
  if (!data.length) {
    return (
      <div className={`flex items-center justify-center h-48 text-muted-foreground text-sm ${className ?? ''}`}>
        No data yet
      </div>
    );
  }

  // Format month labels: "2026-04" → "Apr '26"
  const formatted = data.map((d) => {
    const [year, month] = d.month.split('-');
    const date = new Date(Number(year), Number(month) - 1);
    return {
      ...d,
      label: date.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' }),
    };
  });

  return (
    <div className={className}>
      <h3 className="text-sm font-medium text-muted-foreground uppercase tracking-wide mb-4">
        Monthly Activity
      </h3>
      <ResponsiveContainer width="100%" height={240}>
        <BarChart data={formatted} margin={{ top: 0, right: 0, bottom: 0, left: -20 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
          <XAxis
            dataKey="label"
            tick={{ fill: '#71717a', fontSize: 11, fontFamily: 'monospace' }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            tick={{ fill: '#71717a', fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            allowDecimals={false}
          />
          <Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(255,255,255,0.04)' }} />
          <Legend
            wrapperStyle={{ fontSize: 11, paddingTop: 12, color: '#71717a' }}
            formatter={(value: string) =>
              value === 'sonnet_count' ? 'Sonnet (daily)' : 'Opus (weekly)'
            }
          />
          <Bar
            dataKey="sonnet_count"
            stackId="a"
            fill="#3b82f6"
            radius={[0, 0, 0, 0]}
            name="sonnet_count"
          />
          <Bar
            dataKey="opus_count"
            stackId="a"
            fill="#8b5cf6"
            radius={[3, 3, 0, 0]}
            name="opus_count"
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
