'use client';
import { lazy } from '@/platform';
import type { EChartProps } from './EChartImpl';

const Impl = lazy(() => import('./EChartImpl'));

export function EChart(props: EChartProps) {
  return <Impl {...props} />;
}
