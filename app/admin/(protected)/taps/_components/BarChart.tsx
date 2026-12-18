"use client";

import { useEffect, useState } from "react";
import { ChartBarItem, getNiceYScale } from "../_lib/analytics";

interface BarChartProps {
  data: ChartBarItem[];
  color?: string;
  yAxisUnit?: string;
  xAxisTitle?: string;
  showValue?: boolean;
  onBarClick?: (index: number, item: ChartBarItem) => void;
  selectedIndex?: number | null;
}

export default function BarChart({
  data,
  color = "#525BB8",
  yAxisUnit = "Tap",
  xAxisTitle = "",
  showValue = true,
  onBarClick,
  selectedIndex,
}: BarChartProps) {
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const update = () => setIsMobile(window.innerWidth < 768);
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  const maxVal = Math.max(...data.map((d) => d.value), 0);
  const { niceMax, ticks } = getNiceYScale(maxVal);

  const hasSubLabels = data.some((d) => Boolean(d.subLabel));
  const showXAxisTitle = Boolean(xAxisTitle) && !isMobile;
  const isFewBars = data.length <= 8;
  const W = isMobile ? (isFewBars ? 400 : 520) : 1040;
  const PAD_L = isMobile ? 28 : 44;
  const PAD_R = isMobile ? 12 : 28;
  const PAD_T = isMobile ? 24 : 30;
  const PAD_B = showXAxisTitle ? (hasSubLabels ? 54 : 44) : 38;
  const chartH = isMobile ? 148 : 182;
  const H = PAD_T + chartH + PAD_B;

  const chartW = W - PAD_L - PAD_R;
  const y0 = PAD_T + chartH;

  const slotW = data.length > 0 ? chartW / data.length : chartW;
  const barW = Math.max(
    Math.min(
      Math.floor(slotW * 0.62),
      isMobile ? (isFewBars ? 26 : 14) : isFewBars ? 44 : 32
    ),
    8
  );

  const valFontSize = isMobile ? (isFewBars ? 12 : 9.5) : isFewBars ? 12.5 : 11;
  const xLabelFontSize = isMobile ? (isFewBars ? 10 : 9) : 11;
  const xSubLabelFontSize = isMobile ? 8 : isFewBars ? 9.5 : 8.5;

  return (
    <div className="w-full overflow-x-auto">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="block h-auto w-full min-w-[320px] font-sans"
        role="img"
        aria-label="Grafik Batang Aktivitas Tap"
      >

        {ticks.map((val) => {
          const y = y0 - (val / niceMax) * chartH;
          const isBaseline = val === 0;
          return (
            <g key={val}>
              {!isBaseline && (
                <line
                  x1={PAD_L}
                  y1={y}
                  x2={W - PAD_R}
                  y2={y}
                  stroke="rgba(255, 255, 255, 0.06)"
                  strokeDasharray="3 3"
                  strokeWidth={1}
                />
              )}
              <line
                x1={PAD_L - 4}
                y1={y}
                x2={PAD_L}
                y2={y}
                stroke="rgba(255,255,255,0.2)"
                strokeWidth={1}
              />
              <text
                x={PAD_L - 7}
                y={y + 3.5}
                fill="#9BA3B4"
                fontSize={isMobile ? 9.5 : 10.5}
                fontWeight={600}
                fontFamily="var(--font-sans, 'Inter'), Inter, system-ui, sans-serif"
                textAnchor="end"
              >
                {val}
              </text>
            </g>
          );
        })}

        <line
          x1={PAD_L}
          y1={PAD_T - 6}
          x2={PAD_L}
          y2={y0}
          stroke="rgba(255,255,255,0.2)"
          strokeWidth={1}
        />
        <text
          x={PAD_L - 6}
          y={PAD_T - 12}
          fill="#9BA3B4"
          fontSize={10}
          fontWeight={600}
          textAnchor="start"
        >
          {yAxisUnit}
        </text>

        <line
          x1={PAD_L}
          y1={y0}
          x2={W - PAD_R}
          y2={y0}
          stroke="rgba(255,255,255,0.2)"
          strokeWidth={1}
        />
        {showXAxisTitle && (
          <text
            x={PAD_L + chartW / 2}
            y={y0 + (hasSubLabels ? 46 : 36)}
            fill="#8B96AA"
            fontSize={10}
            fontWeight={600}
            textAnchor="middle"
          >
            {xAxisTitle}
          </text>
        )}

        {data.map((d, i) => {
          const cx = PAD_L + i * slotW + slotW / 2;
          const bx = cx - barW / 2;
          const barH = d.value > 0 ? Math.max((d.value / niceMax) * chartH, 4) : 2;
          const by = y0 - barH;
          const isHighlight = Boolean(d.highlight);
          const isMaxVal = maxVal > 0 && d.value === maxVal;
          const isHighlightOnly = isHighlight && !isMaxVal;
          const isSelected = selectedIndex === i;
          const isClickable = Boolean(onBarClick);
          const mobileWeekMatch = isMobile && d.label ? /^Minggu (\d+)$/.exec(d.label) : null;
          const isMobileCurrentWeek = isMobile && d.label === "Minggu ini";

          const barFill = isSelected
            ? "#818CF8"
            : isMaxVal
            ? "#10B981"
            : isHighlightOnly
            ? "#38BDF8"
            : d.value === 0
            ? "rgba(255, 255, 255, 0.05)"
            : color;

          return (
            <g
              key={i}
              role={isClickable ? "button" : undefined}
              tabIndex={isClickable ? 0 : undefined}
              aria-label={
                isClickable
                  ? d.tooltip || `${d.label || "Data"}: ${d.value} ${yAxisUnit.toLowerCase()}`
                  : undefined
              }
              onClick={() => {
                if (onBarClick) onBarClick(i, d);
              }}
              onKeyDown={(e) => {
                if (onBarClick && (e.key === "Enter" || e.key === " ")) {
                  e.preventDefault();
                  onBarClick(i, d);
                }
              }}
              className={isClickable ? "cursor-pointer outline-none" : undefined}
            >
              <title>
                {d.tooltip || `${d.label || "Data"}: ${d.value} ${yAxisUnit.toLowerCase()}`}
              </title>

              {isClickable && (
                <rect
                  x={cx - slotW / 2}
                  y={PAD_T}
                  width={slotW}
                  height={chartH + (hasSubLabels ? 34 : 24)}
                  fill="transparent"
                />
              )}

              <rect
                x={bx}
                y={by}
                width={barW}
                height={barH}
                rx={Math.min(barW / 2, 4)}
                fill={barFill}
                stroke={isSelected ? "#E6EAF2" : undefined}
                strokeWidth={isSelected ? 1.5 : 0}
              />

              {showValue && d.value > 0 && (
                <text
                  x={cx}
                  y={by - 6}
                  fill={
                    isSelected
                      ? "#A5B4FC"
                      : isMaxVal
                      ? "#34D399"
                      : isHighlightOnly
                      ? "#7DD3FC"
                      : "#E6EAF2"
                  }
                  fontSize={valFontSize}
                  fontWeight={isMaxVal || isHighlight ? 700 : 600}
                  fontFamily="var(--font-sans, 'Inter'), Inter, system-ui, sans-serif"
                  textAnchor="middle"
                >
                  {d.value}
                </text>
              )}

              {d.label && (
                <line
                  x1={cx}
                  y1={y0}
                  x2={cx}
                  y2={y0 + 4}
                  stroke={
                    isMaxVal
                      ? "#10B981"
                      : isHighlightOnly
                      ? "#38BDF8"
                      : "rgba(255,255,255,0.25)"
                  }
                  strokeWidth={1.25}
                />
              )}

              {mobileWeekMatch || isMobileCurrentWeek ? (
                <>
                  <text
                    x={cx}
                    y={y0 + 14}
                    fill={
                      isMaxVal
                        ? "#34D399"
                        : isHighlightOnly
                        ? "#7DD3FC"
                        : "#E6EAF2"
                    }
                    fontSize={10}
                    fontWeight={700}
                    textAnchor="middle"
                  >
                    {isMobileCurrentWeek ? "M. Ini" : `M${mobileWeekMatch![1]}`}
                  </text>
                  {d.subLabel && (
                    <text
                      x={cx}
                      y={y0 + 25}
                      fill="#8B96AA"
                      fontSize={8}
                      textAnchor="middle"
                    >
                      {d.mobileSubLabel || d.subLabel.split(" s/d ")[0] || d.subLabel}
                    </text>
                  )}
                </>
              ) : (
                <>
                  {d.label && (
                    <text
                      x={cx}
                      y={y0 + (hasSubLabels ? 15 : 17)}
                      fill={
                        isMaxVal
                          ? "#34D399"
                          : isHighlightOnly
                          ? "#7DD3FC"
                          : "#9BA3B4"
                      }
                      fontSize={xLabelFontSize}
                      fontWeight={isHighlight || isMaxVal ? 700 : 500}
                      textAnchor="middle"
                    >
                      {d.label}
                    </text>
                  )}
                  {d.subLabel && (
                    <text
                      x={cx}
                      y={y0 + 28}
                      fill="#8B96AA"
                      fontSize={xSubLabelFontSize}
                      textAnchor="middle"
                    >
                      {d.subLabel}
                    </text>
                  )}
                </>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
