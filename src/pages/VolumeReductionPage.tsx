import React, { useEffect, useRef, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { KpiCard, LoadingSkeleton, PageHeader, SectionCard } from '../components/UI';
import { useAuth } from '../context/AuthContext';
import { useSimulation } from '../context/SimulationContext';
import { api } from '../services/api';
import type { ProcessingRecord } from '../types';

interface VolumeReductionResponse {
  summary: {
    totalInputKg: number;
    totalOutputKg: number;
    totalMassReducedKg: number;
    overallMassReductionPct: number;
    avgMoistureReductionPct: number;
    avgVolumeReductionPct: number;
    avgEfficiencyPct: number;
    grossDisposalSavingsInr: number;
    totalProcessingCostInr: number;
    netSavingsEstimateInr: number;
    disposalRatePerKgInr: number;
  };
  batches: ProcessingRecord[];
}

export default function VolumeReductionPage() {
  const { selectedIndustryId, notify } = useAuth();
  const { simulationVersion } = useSimulation();
  const hasLoadedRef = useRef(false);
  const [data, setData] = useState<VolumeReductionResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    if (!hasLoadedRef.current) setLoading(true);
    api
      .get<VolumeReductionResponse>(`/api/volume-reduction?industryId=${selectedIndustryId}`)
      .then((res) => {
        if (active) {
          setData(res.data);
          hasLoadedRef.current = true;
        }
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
        <PageHeader title="Volume & Mass Reduction" subtitle="Before-and-after processing comparison separating mass, moisture, and estimated volume reduction." />
        <LoadingSkeleton rows={5} />
      </div>
    );
  }

  if (!data || !data.summary) return null;
  const batches = Array.isArray(data.batches) ? data.batches : [];
  const summary = {
    totalInputKg: data.summary.totalInputKg ?? 0,
    totalOutputKg: data.summary.totalOutputKg ?? 0,
    totalMassReducedKg: data.summary.totalMassReducedKg ?? 0,
    overallMassReductionPct: data.summary.overallMassReductionPct ?? 0,
    avgMoistureReductionPct: data.summary.avgMoistureReductionPct ?? 0,
    avgVolumeReductionPct: data.summary.avgVolumeReductionPct ?? 0,
    avgEfficiencyPct: data.summary.avgEfficiencyPct ?? 0,
    grossDisposalSavingsInr: data.summary.grossDisposalSavingsInr ?? 0,
    totalProcessingCostInr: data.summary.totalProcessingCostInr ?? 0,
    netSavingsEstimateInr: data.summary.netSavingsEstimateInr ?? 0,
    disposalRatePerKgInr: data.summary.disposalRatePerKgInr ?? 14.5,
  };

  const chartData = batches.map((b) => ({
    batchId: b.batchId,
    inputKg: b.inputSludgeKg,
    outputKg: b.outputSludgeKg,
    massReductionPct: b.massReductionPct ?? 0,
    moistureReductionPct: b.moistureReductionPct ?? 0,
    volumeReductionPct: b.estimatedVolumeReductionPct ?? 0,
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Volume & Mass Reduction"
        subtitle="Quantifies dewatering and thermal drying impact across mass reduction, moisture reduction, estimated volume reduction, and avoided disposal cost."
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          label="Mass Reduction (Overall)"
          value={`${summary.overallMassReductionPct.toFixed(1)}%`}
          basis="Calculated"
          tone="teal"
          detail={`${summary.totalMassReducedKg.toLocaleString()} kg water/mass removed`}
        />
        <KpiCard
          label="Avg Moisture Reduction"
          value={`${summary.avgMoistureReductionPct.toFixed(1)} pts`}
          basis="Calculated"
          detail="Initial moisture (%) minus final cake moisture (%)"
        />
        <KpiCard
          label="Est. Volume Reduction"
          value={`${summary.avgVolumeReductionPct.toFixed(1)}%`}
          basis="Estimate"
          tone="teal"
          detail="Derived using slurry vs dewatered solids density model"
        />
        <KpiCard
          label="Net Cost Savings Estimate"
          value={`₹${summary.netSavingsEstimateInr.toLocaleString()}`}
          basis="Estimate"
          detail={`At ₹${summary.disposalRatePerKgInr}/kg disposal benchmark minus op cost`}
        />
      </div>

      {/* Explicit Metric Distinction Callout */}
      <SectionCard
        title="Metric Methodology: Mass vs Moisture vs Volume Reduction"
        subtitle="Clear engineering distinction between measured weighbridge mass and density-estimated volume"
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-xs leading-relaxed">
          <div>
            <p className="font-semibold text-[#17232B]">1. Mass Reduction (Calculated from Weighment)</p>
            <p className="text-[#52636D] mt-1">
              Computed directly from wet feed mass and dewatered cake mass: ((Initial Mass - Final Mass) / Initial Mass) × 100.
              Total reduced: <span className="font-mono-num font-semibold text-[#0A7B74]">{summary.totalMassReducedKg.toLocaleString()} kg</span>.
            </p>
          </div>
          <div>
            <p className="font-semibold text-[#17232B]">2. Moisture Reduction (Percentage Points)</p>
            <p className="text-[#52636D] mt-1">
              Computed as Initial Moisture (%) − Final Moisture (%). Tracks water removal efficiency across filter presses, centrifuges, and dryers.
            </p>
          </div>
          <div>
            <p className="font-semibold text-[#17232B]">3. Volume Reduction (Density-Estimated)</p>
            <p className="text-[#52636D] mt-1">
              Estimated from mass change adjusted for bulk density increase as solids rise from ~4% to 30–65% TS, directly governing storage bay and truck volume.
            </p>
          </div>
        </div>
      </SectionCard>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <SectionCard title="Before & After Sludge Mass (kg)" subtitle="Wet input feed vs dewatered/dried cake output per batch">
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E6EDF1" />
                <XAxis dataKey="batchId" tick={{ fontSize: 11, fill: '#52636D' }} />
                <YAxis tick={{ fontSize: 11, fill: '#52636D' }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="inputKg" name="Before Processing (kg)" fill="#A3DDD3" radius={[4, 4, 0, 0]} />
                <Bar dataKey="outputKg" name="After Processing (kg)" fill="#0A7B74" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>

        <SectionCard title="Reduction Trends Over Time" subtitle="Mass reduction %, moisture drop (pts), and estimated volume reduction %">
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E6EDF1" />
                <XAxis dataKey="batchId" tick={{ fontSize: 11, fill: '#52636D' }} />
                <YAxis tick={{ fontSize: 11, fill: '#52636D' }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Area type="monotone" dataKey="massReductionPct" name="Mass Reduction (%)" stroke="#0A7B74" fill="#E1F2EF" strokeWidth={2} />
                <Area type="monotone" dataKey="volumeReductionPct" name="Est. Volume Reduction (%)" stroke="#149B92" fill="transparent" strokeWidth={2} />
                <Area type="monotone" dataKey="moistureReductionPct" name="Moisture Drop (pts)" stroke="#D97706" fill="transparent" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>
      </div>
    </div>
  );
}
