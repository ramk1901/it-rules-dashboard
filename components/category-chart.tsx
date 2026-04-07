'use client';

import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { CATEGORY_CONFIG } from '@/lib/constants';

interface CategoryStat {
  category: string;
  count: number;
}

interface CategoryChartProps {
  data: CategoryStat[];
  className?: string;
}

const CustomTooltip = ({
  active,
  payload,
}: {
  active?: boolean;
  payload?: { name: string; value: number; payload: { color: string } }[];
}) => {
  if (!active || !payload?.length) return null;
  const item = payload[0];
  return (
    <div className="bg-card border border-border rounded-lg p-3 text-xs shadow-lg">
      <div className="flex items-center gap-2">
        <span className="w-2 h-2 rounded-full" style={{ backgroundColor: item.payload.color }} />
        <span className="text-foreground font-medium">{item.name}</span>
      </div>
      <div className="text-muted-foreground mt-1">{item.value} findings</div>
    </div>
  );
};

export function CategoryChart({ data, className }: CategoryChartProps) {
  if (!data.length) {
    return (
      <div className={`flex items-center justify-center h-48 text-muted-foreground text-sm ${className ?? ''}`}>
        No data yet
      </div>
    );
  }

  const chartData = data.map((d) => {
    const cfg = CATEGORY_CONFIG[d.category as keyof typeof CATEGORY_CONFIG];
    return {
      name: cfg?.label ?? d.category,
      value: d.count,
      color: cfg?.color ?? '#6b7280',
    };
  });

  const total = chartData.reduce((s, d) => s + d.value, 0);

  return (
    <div className={className}>
      <h3 className="text-sm font-medium text-muted-foreground uppercase tracking-wide mb-4">
        By Category
      </h3>
      <ResponsiveContainer width="100%" height={200}>
        <PieChart>
          <Pie
            data={chartData}
            cx="50%"
            cy="50%"
            innerRadius={55}
            outerRadius={80}
            paddingAngle={2}
            dataKey="value"
          >
            {chartData.map((entry, i) => (
              <Cell key={`cell-${i}`} fill={entry.color} strokeWidth={0} />
            ))}
          </Pie>
          <Tooltip content={<CustomTooltip />} />
        </PieChart>
      </ResponsiveContainer>
      {/* Legend below chart */}
      <div className="mt-2 space-y-1.5">
        {chartData.map((d) => (
          <div key={d.name} className="flex items-center justify-between text-xs">
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: d.color }} />
              <span className="text-muted-foreground truncate">{d.name}</span>
            </div>
            <span className="text-foreground font-mono ml-2">
              {Math.round((d.value / total) * 100)}%
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
