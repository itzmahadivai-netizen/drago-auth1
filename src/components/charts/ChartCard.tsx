import React from 'react';
import { Card } from '@/src/components/ui/Card';

interface ChartCardProps {
  title: string;
  subtitle?: string;
  rightSlot?: React.ReactNode;
  children: React.ReactNode;
  heightClass?: string;
}

export function ChartCard({
  title,
  subtitle,
  rightSlot,
  children,
  heightClass = 'h-64',
}: ChartCardProps) {
  return (
    <Card padding="md" className="flex flex-col">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="font-display text-sm font-semibold text-white">{title}</h3>
          {subtitle && <p className="mt-0.5 text-xs text-zinc-400">{subtitle}</p>}
        </div>
        {rightSlot}
      </div>
      <div className={`w-full min-w-0 ${heightClass}`}>{children}</div>
    </Card>
  );
}

export const dragoChartTheme = {
  gridStroke: 'rgba(255, 255, 255, 0.06)',
  axisStroke: '#71717a',
  tooltipStyle: {
    backgroundColor: '#111111',
    border: '1px solid rgba(229, 9, 36, 0.45)',
    borderRadius: '8px',
    color: '#f4f4f5',
    fontSize: '12px',
  },
};
