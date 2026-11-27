import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  FlaskConical,
  Lightbulb,
  Thermometer,
  XCircle,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { type Ps3HeatmapCell, useSimulation } from '../context/SimulationContext';
import { SectionCard, StatusIndicator } from './UI';

const PIE_COLORS = ['#0A7B74', '#149B92', '#334854', '#D97706', '#DC2626'];

const TOOLTIP_STYLE: React.CSSProperties = {
  backgroundColor: '#0F1D24',
  border: '1px solid #243B47',
  borderRadius: '6px',
  color: '#F1F4F6',
  fontSize: '12px',
  fontFamily: "'JetBrains Mono', monospace",
  padding: '8px 10px',
};

function heatmapCellStyle(risk: Ps3HeatmapCell['riskLevel']): string {
  switch (risk) {
    case 'Critical':
      return 'bg-red-100 border-red-300 text-red-900';
    case 'High':
      return 'bg-amber-100 border-amber-300 text-amber-900';
    case 'Moderate':
      return 'bg-[#E1F2EF] border-[#99D5CD] text-[#0F3F3C]';
    default:
      return 'bg-[#F1F6F5] border-[#D8E1E6] text-[#17232B]';
  }
}

export default function Ps3SludgeHub() {
  const { status, resetSignal } = useSimulation();
  const [activeOption, setActiveOption] = useState<'physical' | 'chemical' | 'solution'>('physical');

  useEffect(() => {
    if (resetSignal > 0) {
      setActiveOption('physical');
    }
  }, [resetSignal]);

  const ps3 = status?.ps3Overview;
  if (!ps3) return null;

  const {
    dailyAnalysisPiePct = [],
    physicalCategory,
    chemicalCategory,
    dailySolution,
  } = ps3;
  const heatmapMatrix = physicalCategory?.heatmapMatrix ?? [];
  const barMetrics = physicalCategory?.barMetrics ?? [];
  const chemParams = chemicalCategory?.parameters ?? [];
  const actionSteps = dailySolution?.recommendedSolution?.actionSteps ?? [];
  const potentialDifficulties = dailySolution?.potentialDifficulties ?? [];

  const units = Array.from(new Set(heatmapMatrix.map((c) => c.unitCode)));
  const shifts = Array.from(new Set(heatmapMatrix.map((c) => c.shift)));

  return (
    <div className="space-y-6">
      {/* Daily Overall Sludge Analysis (% Pie Chart) + 3-Option Navigator */}
      <SectionCard
        title="Daily Overall Sludge Analysis (%) & Category Explorer"
        subtitle={`${ps3.dataMode} · ${ps3.cycleLabel} — Template-ready structure synced with live simulation telemetry`}
        rightSlot={
          <span className="text-xs font-mono-num text-[#52636D]">
            Total Matrix: 100.0%
          </span>
        }
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          {/* Pie Chart (Daily Percentage Breakdown) */}
          <div className="lg:col-span-5 h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={dailyAnalysisPiePct}
                  dataKey="pct"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  outerRadius={88}
                  innerRadius={46}
                  paddingAngle={2}
                >
                  {dailyAnalysisPiePct.map((entry, idx) => (
                    <Cell key={entry.name} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={TOOLTIP_STYLE}
                  formatter={(val) => `${Number(val ?? 0).toFixed(1)}%`}
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>

          {/* Daily Percentage Table + 3 Navigation Options */}
          <div className="lg:col-span-7 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              {dailyAnalysisPiePct.map((item, idx) => (
                <div
                  key={item.name}
                  className="flex items-center justify-between px-3 py-2.5 rounded-md bg-[#F7F9FA] border border-[#D8E1E6]"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-sm shrink-0"
                      style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }}
                    />
                    <span className="font-medium text-[#17232B] truncate">{item.name}</span>
                  </div>
                  <span className="font-mono-num font-bold text-[#0A7B74] shrink-0 ml-2">
                    {item.pct.toFixed(1)}%
                  </span>
                </div>
              ))}
            </div>

            {/* Three Navigation Options */}
            <div className="pt-2 border-t border-[#E6EDF1]">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#52636D] mb-2">
                Select Sludge Analysis View (3 Core Modules)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <button
                  type="button"
                  onClick={() => setActiveOption('physical')}
                  className={`p-3 rounded-md border text-left transition-colors ${
                    activeOption === 'physical'
                      ? 'bg-[#0A7B74] border-[#0A7B74] text-white'
                      : 'bg-white border-[#D8E1E6] hover:bg-[#F7F9FA] text-[#17232B]'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span>1. Physical Category</span>
                    <Thermometer className="w-3.5 h-3.5 shrink-0" />
                  </div>
                  <p
                    className={`text-[11px] mt-1 ${
                      activeOption === 'physical' ? 'text-white/85' : 'text-[#52636D]'
                    }`}
                  >
                    Data, bar graph & temp/toxicity heatmap
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveOption('chemical')}
                  className={`p-3 rounded-md border text-left transition-colors ${
                    activeOption === 'chemical'
                      ? 'bg-[#0A7B74] border-[#0A7B74] text-white'
                      : 'bg-white border-[#D8E1E6] hover:bg-[#F7F9FA] text-[#17232B]'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span>2. Chemical Category</span>
                    <FlaskConical className="w-3.5 h-3.5 shrink-0" />
                  </div>
                  <p
                    className={`text-[11px] mt-1 ${
                      activeOption === 'chemical' ? 'text-white/85' : 'text-[#52636D]'
                    }`}
                  >
                    Chemical parameters & limit graph
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveOption('solution')}
                  className={`p-3 rounded-md border text-left transition-colors ${
                    activeOption === 'solution'
                      ? 'bg-[#0A7B74] border-[#0A7B74] text-white'
                      : 'bg-white border-[#D8E1E6] hover:bg-[#F7F9FA] text-[#17232B]'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span>3. Daily / Cycle Solution</span>
                    <Lightbulb className="w-3.5 h-3.5 shrink-0" />
                  </div>
                  <p
                    className={`text-[11px] mt-1 ${
                      activeOption === 'solution' ? 'text-white/85' : 'text-[#52636D]'
                    }`}
                  >
                    Crucial problem, solution & difficulties
                  </p>
                </button>
              </div>
            </div>
          </div>
        </div>
      </SectionCard>

      {/* OPTION 1: PHYSICAL CATEGORY (Data + Bar Graph + Temperature & Toxicity Heatmap) */}
      {activeOption === 'physical' && (
        <SectionCard
          title="Option 1 · Physical Category — Data, Bar Graph & Temperature/Toxicity Heatmap"
          subtitle="Structured template & live telemetry for physical sludge properties, thermal stress, and toxicity risk"
          rightSlot={
            <Link
              to="/characterisation"
              className="text-xs font-semibold text-[#0A7B74] hover:underline inline-flex items-center gap-1 whitespace-nowrap"
            >
              <span>Full Lab Records</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          }
        >
          <div className="space-y-6">
            {/* Physical Data Template Grid + Bar Graph */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-5 overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr>
                      <th className="py-2 pr-3">Physical Property</th>
                      <th className="py-2 px-3 text-right">Current Reading</th>
                      <th className="py-2 pl-3 text-right">Category Basis</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E6EDF1]">
                    <tr>
                      <td className="py-2 pr-3 font-medium">Moisture Content</td>
                      <td className="py-2 px-3 text-right font-mono-num font-semibold text-[#0A7B74]">
                        {physicalCategory.moisturePct}%
                      </td>
                      <td className="py-2 pl-3 text-right text-[#52636D]">Slurry Water</td>
                    </tr>
                    <tr>
                      <td className="py-2 pr-3 font-medium">Total Solids (TS)</td>
                      <td className="py-2 px-3 text-right font-mono-num font-semibold">
                        {physicalCategory.totalSolidsPct}%
                      </td>
                      <td className="py-2 pl-3 text-right text-[#52636D]">Dry Matter</td>
                    </tr>
                    <tr>
                      <td className="py-2 pr-3 font-medium">Sludge Temperature</td>
                      <td className="py-2 px-3 text-right font-mono-num font-semibold">
                        {physicalCategory.temperatureC} °C
                      </td>
                      <td className="py-2 pl-3 text-right text-[#52636D]">Thermal</td>
                    </tr>
                    <tr>
                      <td className="py-2 pr-3 font-medium">Toxicity Index</td>
                      <td className="py-2 px-3 text-right font-mono-num font-semibold text-amber-700">
                        {physicalCategory.toxicityIndex} / 100
                      </td>
                      <td className="py-2 pl-3 text-right text-[#52636D]">Hazard Score</td>
                    </tr>
                    <tr>
                      <td className="py-2 pr-3 font-medium">Bulk Density</td>
                      <td className="py-2 px-3 text-right font-mono-num">
                        {physicalCategory.densityKgM3} kg/m³
                      </td>
                      <td className="py-2 pl-3 text-right text-[#52636D]">Gravimetric</td>
                    </tr>
                    <tr>
                      <td className="py-2 pr-3 font-medium">Viscosity</td>
                      <td className="py-2 px-3 text-right font-mono-num">
                        {physicalCategory.viscosityCps} cPs
                      </td>
                      <td className="py-2 pl-3 text-right text-[#52636D]">Rheology</td>
                    </tr>
                    <tr>
                      <td className="py-2 pr-3 font-medium">Colour · Texture · Odour</td>
                      <td colSpan={2} className="py-2 pl-3 text-right text-[#17232B]">
                        {physicalCategory.colour} · {physicalCategory.texture} · {physicalCategory.odour}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <div className="lg:col-span-7 h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={barMetrics}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E6EDF1" />
                    <XAxis dataKey="parameter" tick={{ fontSize: 11, fill: '#52636D' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#52636D' }} />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar dataKey="value" name="Measured / Simulated" fill="#0A7B74" radius={[3, 3, 0, 0]} />
                    <Bar dataKey="benchmark" name="Target Benchmark" fill="#334854" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Temperature & Toxicity Heatmap */}
            <div className="pt-5 border-t border-[#E6EDF1] space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-[#17232B]">
                    Temperature (°C) & Toxicity Index Heatmap
                  </h3>
                  <p className="text-xs text-[#52636D]">
                    Cross-unit daily cycle matrix mapping thermal excursion against toxicity intensity
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#52636D]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-xs bg-[#F1F6F5] border border-[#D8E1E6]" />
                    <span>Low</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-xs bg-[#E1F2EF] border border-[#99D5CD]" />
                    <span>Moderate</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-xs bg-amber-100 border border-amber-300" />
                    <span>High</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-xs bg-red-100 border border-red-300" />
                    <span>Critical</span>
                  </span>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-separate border-spacing-1.5 text-xs">
                  <thead>
                    <tr>
                      <th className="py-1.5 px-2 text-[#52636D]">ETP Unit</th>
                      {shifts.map((shift) => (
                        <th key={shift} className="py-1.5 px-2 text-center text-[#52636D]">
                          {shift}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {units.map((uCode) => (
                      <tr key={uCode}>
                        <td className="py-2 px-2 font-mono-num font-semibold text-[#17232B] whitespace-nowrap">
                          {uCode}
                        </td>
                        {shifts.map((shift) => {
                          const cell = heatmapMatrix.find(
                            (c) => c.unitCode === uCode && c.shift === shift
                          );
                          if (!cell) return <td key={shift} />;
                          return (
                            <td key={shift}>
                              <div
                                className={`px-3 py-2 rounded-md border text-center ${heatmapCellStyle(
                                  cell.riskLevel
                                )}`}
                              >
                                <div className="font-mono-num font-bold">
                                  {cell.temperatureC}°C · Tox {cell.toxicityIndex}
                                </div>
                                <div className="text-[10px] font-semibold uppercase tracking-wide mt-0.5">
                                  {cell.riskLevel} Risk
                                </div>
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </SectionCard>
      )}

      {/* OPTION 2: CHEMICAL CATEGORY (Data + Graph) */}
      {activeOption === 'chemical' && (
        <SectionCard
          title="Option 2 · Chemical Category — Laboratory Data & Threshold Graph"
          subtitle="Chemical composition template & live simulation concentrations plotted as % of configured regulatory limit"
          rightSlot={
            <Link
              to="/characterisation"
              className="text-xs font-semibold text-[#0A7B74] hover:underline inline-flex items-center gap-1 whitespace-nowrap"
            >
              <span>Log Chemical Sample</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          }
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-6 overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr>
                    <th className="py-2 pr-3">Chemical Parameter</th>
                    <th className="py-2 px-3 text-right">Measured</th>
                    <th className="py-2 px-3 text-right">Limit</th>
                    <th className="py-2 px-3 text-right">% of Limit</th>
                    <th className="py-2 pl-3 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6EDF1]">
                  {chemParams.map((cp) => (
                    <tr key={cp.parameter} className="hover:bg-[#F7F9FA]">
                      <td className="py-2.5 pr-3 font-medium text-[#17232B]">
                        {cp.parameter} <span className="text-[#52636D] font-normal">({cp.unit})</span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono-num font-semibold">
                        {cp.measured}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono-num text-[#52636D]">
                        {cp.limit}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono-num font-semibold">
                        {cp.pctOfLimit}%
                      </td>
                      <td className="py-2.5 pl-3 text-right">
                        <StatusIndicator status={cp.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="lg:col-span-6 h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chemParams}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E6EDF1" />
                  <XAxis dataKey="parameter" tick={{ fontSize: 10, fill: '#52636D' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#52636D' }} unit="%" />
                  <Tooltip
                    contentStyle={TOOLTIP_STYLE}
                    formatter={(val) => `${Number(val ?? 0)}% of Limit`}
                  />
                  <ReferenceLine y={100} stroke="#DC2626" strokeDasharray="4 4" />
                  <Bar dataKey="pctOfLimit" name="% of Configured Limit" radius={[3, 3, 0, 0]}>
                    {chemParams.map((entry) => (
                      <Cell
                        key={entry.parameter}
                        fill={
                          entry.status === 'Attention Required'
                            ? '#DC2626'
                            : entry.pctOfLimit >= 80
                            ? '#D97706'
                            : '#0A7B74'
                        }
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </SectionCard>
      )}

      {/* OPTION 3: DAILY / CYCLE SOLUTION (Top: Crucial Problem -> Next: Solution -> End: Difficulties) */}
      {activeOption === 'solution' && (
        <SectionCard
          title="Option 3 · Sludge Management Solution for Current Day / Cycle"
          subtitle="Structured decision workflow: Crucial Problem Identified → Recommended Engineering Solution → Potential Difficulties"
          rightSlot={
            <Link
              to="/problem-analysis"
              className="text-xs font-semibold text-[#0A7B74] hover:underline inline-flex items-center gap-1 whitespace-nowrap"
            >
              <span>Full Engineering Matrix</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          }
        >
          <div className="space-y-5 text-xs">
            {/* 1. TOP: CRUCIAL PROBLEM ARISEN */}
            <div className="p-4 rounded-md bg-[#F7F9FA] border border-[#D8E1E6]">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-[#E6EDF1]">
                <div className="flex items-center gap-2">
                  {dailySolution.crucialProblem.severity === 'critical' ? (
                    <XCircle className="w-4 h-4 text-red-600 shrink-0" />
                  ) : dailySolution.crucialProblem.severity === 'warning' ? (
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 text-[#0A7B74] shrink-0" />
                  )}
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#52636D]">
                    Step 1 · Crucial Problem Arisen ({dailySolution.crucialProblem.category})
                  </span>
                </div>
                <span className="font-mono-num font-bold text-[#17232B]">
                  {dailySolution.crucialProblem.metricLabel}: {dailySolution.crucialProblem.metricValue}
                </span>
              </div>
              <h3 className="text-sm font-bold text-[#17232B] mt-3">
                {dailySolution.crucialProblem.title}
              </h3>
              <p className="text-[#52636D] mt-1 leading-relaxed">
                {dailySolution.crucialProblem.summary}
              </p>
            </div>

            {/* 2. NEXT: RECOMMENDED SOLUTION */}
            <div className="p-4 rounded-md bg-[#E1F2EF]/40 border border-[#99D5CD]">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-[#99D5CD]/60">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#0A7B74]">
                  Step 2 · Recommended Sludge Management Solution
                </span>
                <span className="font-mono-num font-bold text-[#0A7B74]">
                  Est. {dailySolution.recommendedSolution.expectedReductionPct}% Mass Reduction · Save ₹
                  {dailySolution.recommendedSolution.estimatedSavingsInr.toLocaleString()}/cycle
                </span>
              </div>
              <h3 className="text-sm font-bold text-[#17232B] mt-3">
                {dailySolution.recommendedSolution.title}
              </h3>
              <p className="text-[#334854] mt-1 leading-relaxed">
                {dailySolution.recommendedSolution.summary}
              </p>
              <ol className="mt-3 space-y-1.5 list-decimal list-inside text-[#17232B]">
                {actionSteps.map((step, idx) => (
                  <li key={idx} className="leading-relaxed">
                    {step}
                  </li>
                ))}
              </ol>
            </div>

            {/* 3. END: DIFFICULTIES THAT MAY ARISE FOR THAT SOLUTION */}
            <div className="space-y-2.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#52636D]">
                Step 3 · Difficulties That May Arise While Implementing This Solution
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {potentialDifficulties.map((d) => (
                  <div
                    key={d.difficulty}
                    className="p-3.5 rounded-md bg-white border border-[#D8E1E6] space-y-1.5"
                  >
                    <div className="font-semibold text-[#17232B]">{d.difficulty}</div>
                    <p className="text-[#52636D] leading-relaxed">{d.impact}</p>
                    <p className="text-[#0A7B74] font-medium pt-1 border-t border-[#E6EDF1]">
                      Mitigation: {d.mitigation}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </SectionCard>
      )}
    </div>
  );
}
