import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  ClipboardList,
  XCircle,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import EtpProcessFlow from '../components/EtpProcessFlow';
import LiveCalculationPanel from '../components/LiveCalculationPanel';
import Ps3SludgeHub from '../components/Ps3SludgeHub';
import { KpiCard, LoadingSkeleton, PageHeader, SectionCard } from '../components/UI';
import { useAuth } from '../context/AuthContext';
import { useSimulation } from '../context/SimulationContext';
import { api } from '../services/api';

interface DashboardSummary {
  kpis: {
    dailySludgeKg: number;
    monthlySludgeKg: number;
    avgMoisturePct: number;
    totalStoredKg: number;
    totalStorageCapacityKg: number;
    totalProcessedKg: number;
    totalDisposedKg: number;
    volumeReductionPct: number;
    estimatedCostInr: number;
  };
  charts: {
    dailyTrend: Array<{ date: string; fullDate: string; sludgeKg: number; wastewaterM3: number; avgMoisturePct: number }>;
    monthlyTrend: Array<{ month: string; sludgeKg: number; wastewaterM3: number }>;
    processingEfficiency: Array<{ batchId: string; stage: string; efficiencyPct: number; moistureReductionPct: number; massReductionPct: number }>;
    storageUtilisation: Array<{ bayCode: string; location: string; currentKg: number; capacityKg: number; utilisationPct: number; durationDays: number }>;
    disposalDistribution: Array<{ method: string; quantityKg: number }>;
  };
  alerts: Array<{
    id: string;
    severity: 'warning' | 'critical';
    category: string;
    message: string;
    link: string;
  }>;
}

const CHART_COLORS = ['#0A7B74', '#149B92', '#334854', '#D97706', '#64748B'];

const TOOLTIP_STYLE: React.CSSProperties = {
  backgroundColor: '#0F1D24',
  border: '1px solid #243B47',
  borderRadius: '6px',
  color: '#F1F4F6',
  fontSize: '12px',
  fontFamily: "'JetBrains Mono', monospace",
  padding: '8px 10px',
};

export default function DashboardPage() {
  const { selectedIndustryId, notify } = useAuth();
  const { simulationVersion } = useSimulation();
  const [data, setData] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    if (!data) setLoading(true);
    api
      .get<DashboardSummary>(`/api/dashboard/summary?industryId=${selectedIndustryId}`)
      .then((res) => {
        if (active) setData(res.data);
      })
      .catch((err) => notify('error', (err as Error).message))
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedIndustryId, simulationVersion, notify]);

  if (loading && !data) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Operations Dashboard"
          subtitle="Real-time ETP sludge generation, dewatering, storage, and compliance telemetry."
        />
        <LoadingSkeleton rows={6} />
      </div>
    );
  }

  if (!data || !data.kpis) return null;

  const kpis = data.kpis;
  const alerts = Array.isArray(data.alerts) ? data.alerts : [];
  const charts = {
    dailyTrend: Array.isArray(data.charts?.dailyTrend) ? data.charts.dailyTrend : [],
    monthlyTrend: Array.isArray(data.charts?.monthlyTrend) ? data.charts.monthlyTrend : [],
    processingEfficiency: Array.isArray(data.charts?.processingEfficiency) ? data.charts.processingEfficiency : [],
    storageUtilisation: Array.isArray(data.charts?.storageUtilisation) ? data.charts.storageUtilisation : [],
    disposalDistribution: Array.isArray(data.charts?.disposalDistribution) ? data.charts.disposalDistribution : [],
  };

  const waterRemovedEstKg = Math.round(
    kpis.totalProcessedKg * (Math.max(0, kpis.volumeReductionPct) / 100)
  );
  const unprocessedEstKg = Math.max(0, Math.round(kpis.monthlySludgeKg - kpis.totalProcessedKg));
  const aggregateLifecyclePie = [
    { name: 'Water Removed (Dewatering)', value: waterRemovedEstKg },
    { name: 'Currently Stored Cake', value: Math.round(kpis.totalStoredKg) },
    { name: 'Disposed (TSDF / Kiln)', value: Math.round(kpis.totalDisposedKg) },
    { name: 'Unprocessed / In-Plant', value: unprocessedEstKg },
  ].filter((item) => item.value > 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Operations Dashboard"
        subtitle="Real-time overview of ETP sludge generation, moisture reduction, storage utilisation, disposal traceability, and compliance alerts."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Link
              to="/problem-analysis"
              className="px-3.5 py-2 rounded-md border border-[#D8E1E6] bg-white hover:bg-[#F7F9FA] text-[#17232B] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <ClipboardList className="w-3.5 h-3.5 text-[#0A7B74]" />
              <span>Problem & System Analysis</span>
            </Link>
            <Link
              to="/generation"
              className="px-4 py-2 rounded-md bg-[#0A7B74] hover:bg-[#07635D] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shadow-sm"
            >
              <span>Log Sludge Entry</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        }
      />

      {/* Daily Overall Sludge Analysis (% Pie Chart) & 3-Option Category Explorer */}
      <Ps3SludgeHub />

      {/* 8 Required KPI Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          label="Total Sludge Generated (Latest Day)"
          value={kpis.dailySludgeKg.toLocaleString()}
          unit="kg/day"
          basis="Measured"
          tone="teal"
          detail="Latest logged 24-hour clarifier & ETP output"
        />
        <KpiCard
          label="Total Sludge Generated (Period)"
          value={kpis.monthlySludgeKg.toLocaleString()}
          unit="kg/month"
          basis="Measured"
          detail="Cumulative logged generation across units"
        />
        <KpiCard
          label="Average Moisture Content"
          value={kpis.avgMoisturePct.toFixed(1)}
          unit="%"
          basis="Measured"
          tone={kpis.avgMoisturePct > 95 ? 'amber' : 'teal'}
          detail="Raw ETP slurry moisture prior to dewatering"
        />
        <KpiCard
          label="Total Sludge Currently Stored"
          value={kpis.totalStoredKg.toLocaleString()}
          unit="kg"
          basis="Measured"
          detail={`Of ${kpis.totalStorageCapacityKg.toLocaleString()} kg total bay capacity`}
        />
        <KpiCard
          label="Sludge Processed"
          value={kpis.totalProcessedKg.toLocaleString()}
          unit="kg"
          basis="Measured"
          detail="Total feed processed through thickening/dewatering/drying"
        />
        <KpiCard
          label="Sludge Disposed"
          value={kpis.totalDisposedKg.toLocaleString()}
          unit="kg"
          basis="Measured"
          detail="Verified & pending TSDF / co-processing dispatches"
        />
        <KpiCard
          label="Mass & Volume Reduction"
          value={kpis.volumeReductionPct.toFixed(1)}
          unit="%"
          basis="Calculated"
          tone="teal"
          detail="Calculated from input vs dewatered/dried cake mass"
        />
        <KpiCard
          label="Estimated Management Cost"
          value={`₹${kpis.estimatedCostInr.toLocaleString()}`}
          basis="Estimate"
          detail="Processing operational cost + disposal rate estimate"
        />
      </div>

      {/* Live 5-Stage ETP Process Train Mimic */}
      <EtpProcessFlow
        kpis={kpis}
        activeAlertsCount={alerts.length}
      />

      {/* Input Parameters & Start Live Calculation */}
      <LiveCalculationPanel />

      {/* Operational Alerts Panel */}
      <SectionCard
        title="Active Operational & Compliance Alerts"
        subtitle="Automatically evaluated from database records and administrator-configured thresholds"
        rightSlot={
          <span className="text-xs font-mono-num font-semibold text-[#52636D]">
            {alerts.length} active alert{alerts.length === 1 ? '' : 's'}
          </span>
        }
      >
        {alerts.length === 0 ? (
          <div className="flex items-center gap-2 text-sm text-emerald-700 py-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>
              All monitored sludge generation, storage, lab, and compliance parameters are within configured thresholds.
            </span>
          </div>
        ) : (
          <div className="divide-y divide-[#E6EDF1]">
            {alerts.map((alert) => (
              <div
                key={alert.id}
                className="py-3 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="flex items-start gap-2.5">
                  {alert.severity === 'critical' ? (
                    <XCircle className="w-4 h-4 text-red-600 mt-0.5 shrink-0" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
                  )}
                  <div>
                    <p className="text-xs font-semibold text-[#17232B]">{alert.category}</p>
                    <p className="text-xs text-[#52636D] mt-0.5">{alert.message}</p>
                  </div>
                </div>
                <Link
                  to={alert.link}
                  className="text-xs font-semibold text-[#0A7B74] hover:underline whitespace-nowrap shrink-0 self-start sm:self-center"
                >
                  Inspect Module
                </Link>
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      {/* 6 Required Interactive Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <SectionCard
          title="Daily Sludge Generation Trend"
          subtitle="Daily wet sludge mass (kg) vs wastewater treated (m³)"
        >
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={charts.dailyTrend}>
                <defs>
                  <linearGradient id="sludgeFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0A7B74" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#0A7B74" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E6EDF1" />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#52636D' }} />
                <YAxis tick={{ fontSize: 11, fill: '#52636D' }} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Area
                  type="monotone"
                  dataKey="sludgeKg"
                  name="Sludge (kg)"
                  stroke="#0A7B74"
                  strokeWidth={2}
                  fill="url(#sludgeFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>

        <SectionCard
          title="Monthly Sludge Generation"
          subtitle="Aggregated monthly sludge output (kg) & wastewater volume"
        >
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.monthlyTrend}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E6EDF1" />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#52636D' }} />
                <YAxis tick={{ fontSize: 11, fill: '#52636D' }} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="sludgeKg" name="Sludge (kg)" fill="#0A7B74" radius={[3, 3, 0, 0]} />
                <Bar dataKey="wastewaterM3" name="Wastewater (m³)" fill="#334854" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>

        <SectionCard
          title="Moisture Content Trends"
          subtitle="Incoming ETP sludge moisture percentage over logged shifts"
        >
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={charts.dailyTrend}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E6EDF1" />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#52636D' }} />
                <YAxis domain={[90, 100]} tick={{ fontSize: 11, fill: '#52636D' }} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Line
                  type="monotone"
                  dataKey="avgMoisturePct"
                  name="Moisture (%)"
                  stroke="#D97706"
                  strokeWidth={2}
                  dot={{ r: 3, fill: '#D97706' }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>

        <SectionCard
          title="Sludge Processing Efficiency"
          subtitle="Calculated efficiency & mass reduction per processing batch"
        >
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.processingEfficiency}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E6EDF1" />
                <XAxis dataKey="batchId" tick={{ fontSize: 11, fill: '#52636D' }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#52636D' }} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="massReductionPct" name="Mass Reduction (%)" fill="#0A7B74" radius={[3, 3, 0, 0]} />
                <Bar dataKey="efficiencyPct" name="Efficiency Score (%)" fill="#149B92" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>

        <SectionCard
          title="Storage Capacity Utilisation"
          subtitle="Current stored sludge vs bay capacity (%)"
        >
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.storageUtilisation} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="#E6EDF1" />
                <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 11, fill: '#52636D' }} />
                <YAxis dataKey="bayCode" type="category" width={95} tick={{ fontSize: 11, fill: '#17232B' }} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Bar dataKey="utilisationPct" name="Utilisation (%)" radius={[0, 3, 3, 0]}>
                  {charts.storageUtilisation.map((entry) => (
                    <Cell
                      key={entry.bayCode}
                      fill={entry.utilisationPct >= 80 ? '#D97706' : '#0A7B74'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>

        <SectionCard
          title="Disposal Method Distribution"
          subtitle="Final disposal quantities (kg) by authorised treatment route"
        >
          <div className="h-64 w-full">
            {charts.disposalDistribution.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-[#52636D]">
                No disposal records logged yet.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={charts.disposalDistribution}
                    dataKey="quantityKg"
                    nameKey="method"
                    cx="50%"
                    cy="50%"
                    outerRadius={82}
                    innerRadius={45}
                    paddingAngle={3}
                  >
                    {charts.disposalDistribution.map((entry, idx) => (
                      <Cell key={entry.method} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </SectionCard>
      </div>

      {/* Aggregate Total Lifecycle Pie Chart */}
      <SectionCard
        title="Aggregate Total Sludge Balance (Pie Chart)"
        subtitle="Plant-wide aggregate distribution across water removed, stored cake, disposed mass, and unprocessed slurry (kg)"
      >
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-center">
          <div className="lg:col-span-2 h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={aggregateLifecyclePie}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  outerRadius={92}
                  innerRadius={48}
                  paddingAngle={3}
                >
                  {aggregateLifecyclePie.map((entry, idx) => (
                    <Cell key={entry.name} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={TOOLTIP_STYLE}
                  formatter={(val) => `${Number(val ?? 0).toLocaleString()} kg`}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="space-y-2.5 text-xs">
            {aggregateLifecyclePie.map((item, idx) => (
              <div
                key={item.name}
                className="flex items-center justify-between p-3 rounded-md bg-[#F7F9FA] border border-[#D8E1E6]"
              >
                <div className="flex items-center gap-2">
                  <span
                    className="w-2.5 h-2.5 rounded-sm shrink-0"
                    style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                  />
                  <span className="font-medium text-[#17232B]">{item.name}</span>
                </div>
                <span className="font-mono-num font-bold text-[#0A7B74]">
                  {item.value.toLocaleString()} kg
                </span>
              </div>
            ))}
          </div>
        </div>
      </SectionCard>
    </div>
  );
}
