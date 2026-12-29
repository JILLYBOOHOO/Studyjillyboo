import { useMemo, useState } from 'react';
import { Activity, RotateCcw, TrendingUp } from 'lucide-react';
import type { CalculusPresetId } from '../lib/masteryLibraryCatalog';

interface CurvePreset {
  id: CalculusPresetId;
  label: string;
  formulaLabel: string;
  fn: (x: number) => number;
  deriv: (x: number) => number;
  antideriv: (x: number) => number;
  yMin: number;
  yMax: number;
}

const CURVE_PRESETS: CurvePreset[] = [
  {
    id: 'quadratic',
    label: 'Parabola x^2',
    formulaLabel: 'f(x) = 0.5x^2',
    fn: (x) => 0.5 * x * x,
    deriv: (x) => x,
    antideriv: (x) => (x * x * x) / 6,
    yMin: -1.5,
    yMax: 5.5,
  },
  {
    id: 'sine',
    label: 'Sine Wave',
    formulaLabel: 'f(x) = 2 sin(x)',
    fn: (x) => 2 * Math.sin(x),
    deriv: (x) => 2 * Math.cos(x),
    antideriv: (x) => -2 * Math.cos(x) + 2,
    yMin: -3,
    yMax: 3,
  },
  {
    id: 'cubic',
    label: 'Cubic Curve',
    formulaLabel: 'f(x) = 0.25x^3 - x',
    fn: (x) => 0.25 * x * x * x - x,
    deriv: (x) => 0.75 * x * x - 1,
    antideriv: (x) => (0.25 * Math.pow(x, 4)) / 4 - 0.5 * x * x,
    yMin: -3,
    yMax: 3.5,
  },
  {
    id: 'exponential',
    label: 'Exponential Growth',
    formulaLabel: 'f(x) = e^(0.45x)',
    fn: (x) => Math.exp(0.45 * x),
    deriv: (x) => 0.45 * Math.exp(0.45 * x),
    antideriv: (x) => (Math.exp(0.45 * x) - 1) / 0.45,
    yMin: -0.5,
    yMax: 4.5,
  },
  {
    id: 'bell',
    label: 'Bell Curve',
    formulaLabel: 'f(x) = 3 / (1 + x^2)',
    fn: (x) => 3 / (1 + x * x),
    deriv: (x) => (-6 * x) / Math.pow(1 + x * x, 2),
    antideriv: (x) => 3 * Math.atan(x),
    yMin: -0.5,
    yMax: 3.8,
  },
];

interface CalculusInteractiveGraphProps {
  initialPreset?: CalculusPresetId;
}

export function CalculusInteractiveGraph({
  initialPreset = 'cubic',
}: CalculusInteractiveGraphProps) {
  const [presetId, setPresetId] = useState<CalculusPresetId>(initialPreset);
  const [xVal, setXVal] = useState<number>(1.2);
  const [showTangent, setShowTangent] = useState<boolean>(true);
  const [showIntegral, setShowIntegral] = useState<boolean>(true);

  const preset = useMemo(
    () => CURVE_PRESETS.find((p) => p.id === presetId) || CURVE_PRESETS[0],
    [presetId],
  );

  const xMin = -3;
  const xMax = 3;
  const width = 560;
  const height = 270;
  const padX = 40;
  const padY = 24;

  const toSvgX = (x: number) =>
    padX + ((x - xMin) / (xMax - xMin)) * (width - 2 * padX);
  const toSvgY = (y: number) =>
    height - padY - ((y - preset.yMin) / (preset.yMax - preset.yMin)) * (height - 2 * padY);

  const curvePath = useMemo(() => {
    const pts: string[] = [];
    const steps = 96;
    for (let i = 0; i <= steps; i++) {
      const x = xMin + (i / steps) * (xMax - xMin);
      const y = preset.fn(x);
      pts.push(`${i === 0 ? 'M' : 'L'}${toSvgX(x).toFixed(1)},${toSvgY(y).toFixed(1)}`);
    }
    return pts.join(' ');
  }, [preset]);

  const integralPolygon = useMemo(() => {
    if (Math.abs(xVal) < 0.03) return '';
    const startX = Math.min(0, xVal);
    const endX = Math.max(0, xVal);
    const steps = 40;
    const pts: string[] = [`${toSvgX(startX).toFixed(1)},${toSvgY(0).toFixed(1)}`];
    for (let i = 0; i <= steps; i++) {
      const x = startX + (i / steps) * (endX - startX);
      const y = preset.fn(x);
      pts.push(`${toSvgX(x).toFixed(1)},${toSvgY(y).toFixed(1)}`);
    }
    pts.push(`${toSvgX(endX).toFixed(1)},${toSvgY(0).toFixed(1)}`);
    return pts.join(' ');
  }, [preset, xVal]);

  const fx = preset.fn(xVal);
  const slope = preset.deriv(xVal);
  const integralVal = preset.antideriv(xVal) - preset.antideriv(0);

  // Tangent line segment from xVal - 1 to xVal + 1
  const tx1 = xVal - 0.95;
  const tx2 = xVal + 0.95;
  const ty1 = fx + slope * (tx1 - xVal);
  const ty2 = fx + slope * (tx2 - xVal);

  const zeroX = toSvgX(0);
  const zeroY = toSvgY(0);

  const slopeStateLabel =
    Math.abs(slope) < 0.08
      ? 'FLAT CRITICAL POINT (slope ~ 0)'
      : slope > 0
        ? 'INCREASING (positive slope)'
        : 'DECREASING (negative slope)';

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
            <TrendingUp className="w-4 h-4 text-blue-600 dark:text-cyan-400" />
            Interactive Derivative &amp; Integral Curve Lab
          </p>
          <p className="text-[11px] text-slate-600 dark:text-slate-400">
            Drag x to pivot the live tangent slope f'(x) and shade the area from 0 to x.
          </p>
        </div>
        <div className="flex flex-wrap gap-1">
          {CURVE_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPresetId(p.id)}
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium border transition-colors whitespace-nowrap ${
                presetId === p.id
                  ? 'bg-blue-700 text-white border-blue-700'
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* Live SVG Plot */}
      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 overflow-hidden">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto block select-none"
          role="img"
          aria-label={`Interactive calculus graph of ${preset.formulaLabel}`}
        >
          {/* Coordinate Grid Lines */}
          {[-2, -1, 0, 1, 2].map((gx) => (
            <line
              key={`gx-${gx}`}
              x1={toSvgX(gx)}
              x2={toSvgX(gx)}
              y1={padY}
              y2={height - padY}
              stroke="currentColor"
              className="text-slate-200 dark:text-slate-800"
              strokeWidth={1}
            />
          ))}
          {/* X and Y Axes */}
          <line
            x1={padX}
            x2={width - padX}
            y1={zeroY}
            y2={zeroY}
            stroke="currentColor"
            className="text-slate-400 dark:text-slate-600"
            strokeWidth={1.5}
          />
          <line
            x1={zeroX}
            x2={zeroX}
            y1={padY}
            y2={height - padY}
            stroke="currentColor"
            className="text-slate-400 dark:text-slate-600"
            strokeWidth={1.5}
          />

          {/* Shaded Integral Area */}
          {showIntegral && integralPolygon && (
            <polygon
              points={integralPolygon}
              fill={integralVal >= 0 ? 'rgba(14, 165, 233, 0.22)' : 'rgba(217, 119, 6, 0.22)'}
              stroke={integralVal >= 0 ? '#0284c7' : '#d97706'}
              strokeWidth={1}
              strokeDasharray="3 3"
            />
          )}

          {/* Main Curve */}
          <path
            d={curvePath}
            fill="none"
            stroke="#2563eb"
            strokeWidth={2.75}
            strokeLinecap="round"
          />

          {/* Tangent Line */}
          {showTangent && (
            <line
              x1={toSvgX(tx1)}
              y1={toSvgY(ty1)}
              x2={toSvgX(tx2)}
              y2={toSvgY(ty2)}
              stroke="#059669"
              strokeWidth={2.25}
            />
          )}

          {/* Vertical Drop Line + Point Marker */}
          <line
            x1={toSvgX(xVal)}
            x2={toSvgX(xVal)}
            y1={zeroY}
            y2={toSvgY(fx)}
            stroke="#64748b"
            strokeWidth={1}
            strokeDasharray="4 4"
          />
          <circle
            cx={toSvgX(xVal)}
            cy={toSvgY(fx)}
            r={5.5}
            fill="#0f172a"
            stroke="#38bdf8"
            strokeWidth={2.5}
          />

          {/* Axis Labels */}
          <text
            x={width - padX - 8}
            y={zeroY - 6}
            className="fill-slate-500 dark:fill-slate-400 text-[10px] font-mono"
            textAnchor="end"
          >
            x
          </text>
          <text
            x={zeroX + 6}
            y={padY + 10}
            className="fill-slate-500 dark:fill-slate-400 text-[10px] font-mono"
          >
            {preset.formulaLabel}
          </text>
        </svg>
      </div>

      {/* Parameter Slider + Explicit Toggles */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
        <div className="md:col-span-6 space-y-1">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="calc-x-slider" className="font-semibold text-slate-800 dark:text-slate-200">
              Evaluation Point x: <span className="font-mono tabular-nums text-blue-700 dark:text-cyan-300">{xVal.toFixed(2)} units</span>
            </label>
            <button
              type="button"
              onClick={() => setXVal(1.2)}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:underline"
            >
              <RotateCcw className="w-3 h-3" />
              Reset
            </button>
          </div>
          <input
            id="calc-x-slider"
            type="range"
            min={-2.6}
            max={2.6}
            step={0.05}
            value={xVal}
            onChange={(e) => setXVal(Number(e.target.value))}
            className="w-full accent-blue-600 cursor-pointer"
          />
        </div>

        <div className="md:col-span-6 flex flex-wrap items-center gap-2 md:justify-end">
          <button
            type="button"
            onClick={() => setShowTangent((v) => !v)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
              showTangent
                ? 'bg-emerald-700 text-white border-emerald-700'
                : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700'
            }`}
          >
            {showTangent ? 'Tangent Slope: ON' : 'Tangent Slope: OFF'}
          </button>
          <button
            type="button"
            onClick={() => setShowIntegral((v) => !v)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
              showIntegral
                ? 'bg-sky-700 text-white border-sky-700'
                : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700'
            }`}
          >
            {showIntegral ? 'Integral Area: ON' : 'Integral Area: OFF'}
          </button>
        </div>
      </div>

      {/* Live Numeric Readout Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Curve Height f(x)</div>
          <div className="text-sm font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {fx.toFixed(3)}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2">
          <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
            <Activity className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
            Derivative Slope f'(x)
          </div>
          <div className="text-sm font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
            {slope >= 0 ? `+${slope.toFixed(3)}` : slope.toFixed(3)}
          </div>
          <div className="text-[10px] font-medium text-slate-600 dark:text-slate-400 mt-0.5">
            {slopeStateLabel}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            Net Area Integral (0 to {xVal.toFixed(1)})
          </div>
          <div className="text-sm font-bold font-mono tabular-nums text-sky-700 dark:text-sky-400">
            {integralVal.toFixed(3)}
          </div>
        </div>
      </div>
    </div>
  );
}
