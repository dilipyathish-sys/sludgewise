import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FileSpreadsheet, FileText } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { KpiCard, LoadingSkeleton, PageHeader, SectionCard } from '../components/UI';
import { useAuth } from '../context/AuthContext';
import { useSimulation } from '../context/SimulationContext';
import { api } from '../services/api';

const REPORT_TYPES = [
  { id: 'daily-sludge-generation', label: 'Daily Sludge Generation Report', desc: 'Shift-wise wastewater treated, sludge generated (kg), and calculated generation rate (kg/m³).' },
  { id: 'monthly-sludge-generation', label: 'Monthly Sludge Generation Report', desc: 'Monthly consolidated sludge output and wastewater volume across ETP units.' },
  { id: 'sludge-characterisation', label: 'Sludge Characterisation Report', desc: 'Physical and chemical lab analysis including Total Solids, pH, COD, phenols, sulphides, and metals.' },
  { id: 'moisture-content-analysis', label: 'Moisture Content Analysis', desc: 'Moisture trends across clarifiers and dewatering stages.' },
  { id: 'processing-efficiency', label: 'Processing Efficiency Report', desc: 'Stage-by-stage batch efficiency, chemical dosage, and cost per kg processed.' },
  { id: 'volume-reduction', label: 'Volume Reduction Report', desc: 'Mass reduction, moisture drop, and estimated volume reduction across batches.' },
  { id: 'storage', label: 'Storage Report', desc: 'Bay utilisation percentages, storage duration compliance, leachate and odour status.' },
  { id: 'transportation', label: 'Transportation Report', desc: 'Form-10 manifests, transporter authorisations, vehicle registrations, and delivery status.' },
  { id: 'disposal', label: 'Disposal Report', desc: 'Authorised TSDF / cement kiln disposal quantities and verification certificates.' },
  { id: 'compliance', label: 'Compliance Report', desc: 'CPCB / KSPCB consent authorisations, expiries, and checklist verification status.' },
  { id: 'cost-analysis', label: 'Cost Analysis Report', desc: 'Operational dewatering cost vs avoided disposal cost and net savings estimate.' },
] as const;

interface AnalyticsData {
  totals: {
    sludgeGeneratedKg: number;
    wastewaterTreatedM3: number;
    processedInputKg: number;
    processedOutputKg: number;
    processingCostInr: number;
    disposedKg: number;
    storedKg: number;
    verifiedComplianceCount: number;
    totalComplianceCount: number;
    flaggedLabSamples: number;
  };
  generationSeries: Array<{ date: string; sludgeKg: number; moisturePct: number; rateKgM3: number }>;
  processingSeries: Array<{ batchId: string; stage: string; massReductionPct: number; moistureReductionPct: number; costInr: number }>;
}

export default function AnalyticsReportsPage() {
  const { selectedIndustryId, notify } = useAuth();
  const { simulationVersion, resetSignal } = useSimulation();
  const hasLoadedRef = useRef(false);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState<string | null>(null);

  const loadAnalytics = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const qs = new URLSearchParams({ industryId: selectedIndustryId });
      if (from) qs.set('from', from);
      if (to) qs.set('to', to);
      const res = await api.get<AnalyticsData>(`/api/analytics?${qs.toString()}`);
      setData(res.data);
      hasLoadedRef.current = true;
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [selectedIndustryId, from, to, notify]);

  useEffect(() => {
    if (resetSignal > 0) {
      setFrom('');
      setTo('');
    }
  }, [resetSignal]);

  useEffect(() => {
    loadAnalytics(hasLoadedRef.current);
  }, [loadAnalytics, simulationVersion]);

  const handleDownload = async (reportType: string, format: 'pdf' | 'excel') => {
    const key = `${reportType}-${format}`;
    setDownloading(key);
    try {
      const qs = new URLSearchParams({
        reportType,
        format,
        industryId: selectedIndustryId,
      });
      if (from) qs.set('from', from);
      if (to) qs.set('to', to);
      const ext = format === 'pdf' ? 'pdf' : 'xlsx';
      await api.downloadFile(`/api/reports/export?${qs.toString()}`, `sludgewise_${reportType}.${ext}`);
      notify('success', `Downloaded ${reportType} (${ext.toUpperCase()}).`);
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setDownloading(null);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Analytics & Reports"
        subtitle="Filter environmental performance across date ranges and export audit-ready PDF and Excel (.xlsx) reports."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              aria-label="From date"
              className="px-2.5 py-1.5 text-xs bg-white border border-[#D8E1E6] rounded-lg"
            />
            <span className="text-xs text-[#52636D]">to</span>
            <input
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              aria-label="To date"
              className="px-2.5 py-1.5 text-xs bg-white border border-[#D8E1E6] rounded-lg"
            />
            {(from || to) && (
              <button
                type="button"
                onClick={() => {
                  setFrom('');
                  setTo('');
                }}
                className="px-2.5 py-1.5 text-xs font-medium text-[#0A7B74] hover:underline"
              >
                Clear
              </button>
            )}
          </div>
        }
      />

      {loading || !data ? (
        <LoadingSkeleton rows={4} />
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <KpiCard label="Sludge Generated (Filtered)" value={data.totals.sludgeGeneratedKg.toLocaleString()} unit="kg" basis="Measured" tone="teal" />
            <KpiCard label="Processing Expenditure" value={`₹${data.totals.processingCostInr.toLocaleString()}`} basis="Measured" />
            <KpiCard label="Sludge Disposed (Filtered)" value={data.totals.disposedKg.toLocaleString()} unit="kg" basis="Measured" />
            <KpiCard
              label="Verified Compliance"
              value={`${data.totals.verifiedComplianceCount} / ${data.totals.totalComplianceCount}`}
              basis="Measured"
              detail={`${data.totals.flaggedLabSamples} lab sample(s) flagged`}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <SectionCard title="Sludge Generation Rate Trend" subtitle="Daily sludge rate (kg/m³ of wastewater treated)">
              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={data.generationSeries}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E6EDF1" />
                    <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#52636D' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#52636D' }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Line type="monotone" dataKey="rateKgM3" name="Rate (kg/m³)" stroke="#0A7B74" strokeWidth={2} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </SectionCard>

            <SectionCard title="Batch Processing Cost vs Mass Reduction" subtitle="Cost (INR) & mass reduction (%) by batch">
              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.processingSeries}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E6EDF1" />
                    <XAxis dataKey="batchId" tick={{ fontSize: 11, fill: '#52636D' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#52636D' }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar dataKey="massReductionPct" name="Mass Reduction (%)" fill="#0A7B74" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="moistureReductionPct" name="Moisture Drop (pts)" fill="#7BD3C9" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </SectionCard>
          </div>
        </>
      )}

      <SectionCard title="Downloadable Compliance & Operational Reports" subtitle="Generate real-time PDF and Excel (.xlsx) exports for all 11 standard ETP reports">
        <div className="divide-y divide-[#E6EDF1]">
          {REPORT_TYPES.map((rep) => (
            <div key={rep.id} className="py-3.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium text-[#17232B]">{rep.label}</p>
                <p className="text-xs text-[#52636D] mt-0.5">{rep.desc}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={downloading === `${rep.id}-pdf`}
                  onClick={() => handleDownload(rep.id, 'pdf')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D8E1E6] bg-white hover:bg-[#F7F9FA] text-xs font-medium text-[#17232B] disabled:opacity-50"
                >
                  <FileText className="w-3.5 h-3.5 text-red-700" />
                  <span>{downloading === `${rep.id}-pdf` ? 'Generating...' : 'PDF'}</span>
                </button>
                <button
                  type="button"
                  disabled={downloading === `${rep.id}-excel`}
                  onClick={() => handleDownload(rep.id, 'excel')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0A7B74] hover:bg-[#07635D] text-xs font-medium text-white disabled:opacity-50"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>{downloading === `${rep.id}-excel` ? 'Generating...' : 'Excel'}</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      </SectionCard>
    </div>
  );
}
