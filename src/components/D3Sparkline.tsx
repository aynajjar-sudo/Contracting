import React, { useRef, useEffect, useState, useId } from 'react';
import * as d3 from 'd3';
import type { KPITrendPoint } from '../utils/kpiTrendData.ts';

export interface D3SparklineProps {
  data: KPITrendPoint[];
  color?: string;
  width?: number;
  height?: number;
  showTooltip?: boolean;
  showEndpointDot?: boolean;
  valueSuffix?: string;
  baselineValue?: number;
}

export const D3Sparkline: React.FC<D3SparklineProps> = ({
  data,
  color = '#dfb746',
  width = 160,
  height = 38,
  showTooltip = true,
  showEndpointDot = true,
  valueSuffix = '',
  baselineValue,
}) => {
  const pathRef = useRef<SVGPathElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const rawId = useId();
  const gradientId = `spark-grad-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;

  const [hoverIndex, setHoverIndex] = useState<number | null>(null);

  const paddingX = 5;
  const paddingTop = 6;
  const paddingBottom = 6;

  if (!data || data.length === 0) {
    return <div className="h-[38px] flex items-center justify-center text-[10px] text-neutral-500">No trend data</div>;
  }

  // D3 Scales
  const xScale = d3.scaleLinear()
    .domain([0, data.length - 1])
    .range([paddingX, width - paddingX]);

  const rawMin = d3.min(data, (d) => d.value) ?? 0;
  const rawMax = d3.max(data, (d) => d.value) ?? 1;
  const minVal = baselineValue !== undefined ? Math.min(rawMin, baselineValue) : rawMin;
  const maxVal = baselineValue !== undefined ? Math.max(rawMax, baselineValue) : rawMax;
  const spread = maxVal - minVal;
  const yBuffer = spread === 0 ? Math.max(1, maxVal * 0.2) : Math.max(1, spread * 0.18);

  const yScale = d3.scaleLinear()
    .domain([minVal - yBuffer, maxVal + yBuffer])
    .range([height - paddingBottom, paddingTop]);
  const baselineY = baselineValue !== undefined ? yScale(baselineValue) : null;

  // D3 Path & Area Generators with smooth natural monotonic curve
  const lineGenerator = d3.line<KPITrendPoint>()
    .x((_, i) => xScale(i))
    .y((d) => yScale(d.value))
    .curve(d3.curveMonotoneX);

  const areaGenerator = d3.area<KPITrendPoint>()
    .x((_, i) => xScale(i))
    .y0(height - paddingBottom)
    .y1((d) => yScale(d.value))
    .curve(d3.curveMonotoneX);

  const lineD = lineGenerator(data) || '';
  const areaD = areaGenerator(data) || '';

  // D3 transition effect on mount / data change
  useEffect(() => {
    if (pathRef.current) {
      try {
        const path = d3.select(pathRef.current);
        const length = pathRef.current.getTotalLength();
        if (length > 0) {
          path
            .attr('stroke-dasharray', `${length} ${length}`)
            .attr('stroke-dashoffset', length)
            .transition()
            .duration(650)
            .ease(d3.easeCubicOut)
            .attr('stroke-dashoffset', 0);
        }
      } catch {
        // Fallback gracefully in case getTotalLength is not available in test runners
      }
    }
  }, [data]);

  const lastPoint = data[data.length - 1];
  const lastX = xScale(data.length - 1);
  const lastY = yScale(lastPoint.value);

  const activePoint = hoverIndex !== null && data[hoverIndex] ? data[hoverIndex] : null;
  const activeX = activePoint && hoverIndex !== null ? xScale(hoverIndex) : lastX;
  const activeY = activePoint ? yScale(activePoint.value) : lastY;

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!showTooltip || !svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const clampedRatio = Math.max(0, Math.min(1, mouseX / rect.width));
    const rawIdx = Math.round(clampedRatio * (data.length - 1));
    const idx = Math.max(0, Math.min(data.length - 1, rawIdx));
    setHoverIndex(idx);
  };

  const handleMouseLeave = () => {
    setHoverIndex(null);
  };

  return (
    <div className="relative group/spark w-full select-none">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-[38px] overflow-visible block"
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
      >
        <defs>
          <linearGradient id={gradientId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor={color} stopOpacity="0.35" />
            <stop offset="60%" stopColor={color} stopOpacity="0.08" />
            <stop offset="100%" stopColor={color} stopOpacity="0.00" />
          </linearGradient>
        </defs>

        {/* Previous-Period Dashed Baseline Reference */}
        {baselineY !== null && (
          <line
            x1={paddingX}
            x2={width - paddingX}
            y1={baselineY}
            y2={baselineY}
            stroke="currentColor"
            strokeWidth="1"
            strokeDasharray="3 3"
            className="text-neutral-400/75 dark:text-neutral-500/75"
          />
        )}

        {/* Shaded Area under line */}
        <path
          d={areaD}
          fill={`url(#${gradientId})`}
          className="transition-opacity duration-300"
        />

        {/* Main Trend Line */}
        <path
          ref={pathRef}
          d={lineD}
          fill="none"
          stroke={color}
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Hover Crosshair Line */}
        {activePoint && hoverIndex !== null && (
          <line
            x1={activeX}
            x2={activeX}
            y1={paddingTop}
            y2={height - paddingBottom}
            stroke={color}
            strokeWidth="1"
            strokeDasharray="2 2"
            opacity="0.6"
          />
        )}

        {/* Current Endpoint Dot (when not hovering) */}
        {showEndpointDot && hoverIndex === null && (
          <g>
            <circle
              cx={lastX}
              cy={lastY}
              r="4.5"
              fill={color}
              opacity="0.22"
            />
            <circle
              cx={lastX}
              cy={lastY}
              r="2.5"
              fill={color}
              stroke="#111113"
              strokeWidth="1"
            />
          </g>
        )}

        {/* Active Hover Dot */}
        {activePoint && hoverIndex !== null && (
          <g>
            <circle
              cx={activeX}
              cy={activeY}
              r="5"
              fill={color}
              opacity="0.3"
            />
            <circle
              cx={activeX}
              cy={activeY}
              r="3"
              fill="#ffffff"
              stroke={color}
              strokeWidth="2"
            />
          </g>
        )}
      </svg>

      {/* Floating Interactive Tooltip */}
      {activePoint && hoverIndex !== null && (
        <div
          className="absolute z-20 pointer-events-none -top-8 px-2 py-0.5 rounded-md text-[10px] font-mono font-bold bg-neutral-900/95 dark:bg-black/95 text-white shadow-lg border border-[#c59b27]/40 flex items-center gap-1.5 whitespace-nowrap transform -translate-x-1/2 transition-all duration-75"
          style={{
            left: `${(activeX / width) * 100}%`,
          }}
        >
          <span className="text-neutral-400 font-sans text-[9px]">{activePoint.dayLabel}:</span>
          <span className="text-[#dfb746]">{activePoint.value}{valueSuffix}</span>
        </div>
      )}
    </div>
  );
};
