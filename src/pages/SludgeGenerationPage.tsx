import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Plus, Search, Trash2 } from 'lucide-react';
import {
  EmptyState,
  KpiCard,
  LoadingSkeleton,
  Modal,
  PageHeader,
  SectionCard,
} from '../components/UI';
import { useAuth } from '../context/AuthContext';
import { useSimulation } from '../context/SimulationContext';
import { api } from '../services/api';
import type { ETPUnit, Industry, SludgeRecord } from '../types';

export default function SludgeGenerationPage() {
  const { user, selectedIndustryId, notify } = useAuth();
  const { simulationVersion, resetSignal } = useSimulation();
  const hasLoadedRef = useRef(false);
  const canEdit = user?.role === 'Administrator' || user?.role === 'ETP Operator';

  const [records, setRecords] = useState<SludgeRecord[]>([]);
  const [buckets, setBuckets] = useState<
    Array<{
      label: string;
      totalWastewaterM3: number;
      totalSludgeKg: number;
      avgMoisturePct: number;
      calculatedRateKgPerM3: number | null;
    }>
  >([]);
  const [industries, setIndustries] = useState<Industry[]>([]);
  const [etpUnits, setEtpUnits] = useState<ETPUnit[]>([]);
  const [period, setPeriod] = useState<'daily' | 'weekly' | 'monthly'>('daily');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);

  // Form state
  const [industryId, setIndustryId] = useState('');
  const [etpUnitId, setEtpUnitId] = useState('');
  const [recordedAt, setRecordedAt] = useState(() => new Date().toISOString().slice(0, 16));
  const [wastewaterTreatedM3, setWastewaterTreatedM3] = useState('350');
  const [sludgeGeneratedKg, setSludgeGeneratedKg] = useState('3100');
  const [moistureContentPct, setMoistureContentPct] = useState('96.4');
  const [generationSource, setGenerationSource] = useState('Primary Clarifier Underflow');
  const [treatmentChemicalsUsed, setTreatmentChemicalsUsed] = useState('Hydrated Lime, PAC, Anionic Polymer');
  const [operatorRemarks, setOperatorRemarks] = useState('');
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [genRes, indRes, unitRes] = await Promise.all([
        api.get<SludgeRecord[]>(
          `/api/sludge-generation?industryId=${selectedIndustryId}&period=${period}&search=${encodeURIComponent(search)}`
        ),
        api.get<Industry[]>('/api/industries'),
        api.get<ETPUnit[]>('/api/etp-units'),
      ]);
      setRecords(genRes.data);
      setBuckets(genRes.summaryBuckets || []);
      setIndustries(indRes.data);
      setEtpUnits(unitRes.data);
      if (!industryId && indRes.data.length > 0) {
        setIndustryId(indRes.data[0]._id);
      }
      if (!etpUnitId && unitRes.data.length > 0) {
        setEtpUnitId(unitRes.data[0]._id);
      }
      hasLoadedRef.current = true;
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [selectedIndustryId, period, search, notify, industryId, etpUnitId]);

  useEffect(() => {
    if (resetSignal > 0) {
      setPeriod('daily');
      setSearch('');
    }
  }, [resetSignal]);

  useEffect(() => {
    loadData(hasLoadedRef.current);
  }, [loadData, simulationVersion]);

  const filteredUnits = etpUnits.filter((u) => !industryId || u.industryId === industryId);

  const wwNum = Number(wastewaterTreatedM3);
  const sgNum = Number(sludgeGeneratedKg);
  const liveCalculatedRate =
    Number.isFinite(wwNum) && wwNum > 0 && Number.isFinite(sgNum) && sgNum >= 0
      ? (sgNum / wwNum).toFixed(2)
      : 'Unavailable (Wastewater m³ must be > 0)';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post('/api/sludge-generation', {
        industryId,
        etpUnitId,
        recordedAt,
        wastewaterTreatedM3: Number(wastewaterTreatedM3),
        sludgeGeneratedKg: Number(sludgeGeneratedKg),
        moistureContentPct: Number(moistureContentPct),
        generationSource,
        treatmentChemicalsUsed,
        operatorRemarks,
      });
      notify('success', 'Sludge generation record saved with calculated generation rate.');
      setModalOpen(false);
      setOperatorRemarks('');
      await loadData();
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await api.delete(`/api/sludge-generation/${id}`);
      notify('success', 'Sludge generation entry removed.');
      await loadData();
    } catch (err) {
      notify('error', (err as Error).message);
    }
  };

  const totalSludge = records.reduce((a, r) => a + r.sludgeGeneratedKg, 0);
  const totalWW = records.reduce((a, r) => a + r.wastewaterTreatedM3, 0);
  const avgRate = totalWW > 0 ? (totalSludge / totalWW).toFixed(2) : '0.00';

  return (
    <div className="space-y-6">
      <PageHeader
        title="Sludge Generation"
        subtitle="Record daily ETP sludge generation, wastewater treated, moisture content, and track calculated generation rates (kg/m³)."
        action={
          canEdit && (
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="px-4 py-2 rounded-lg bg-[#0A7B74] hover:bg-[#07635D] text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Record Sludge Generation</span>
            </button>
          )
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <KpiCard
          label="Logged Sludge Generated"
          value={totalSludge.toLocaleString()}
          unit="kg"
          basis="Measured"
        />
        <KpiCard
          label="Wastewater Treated"
          value={totalWW.toLocaleString()}
          unit="m³"
          basis="Measured"
        />
        <KpiCard
          label="Average Generation Rate"
          value={avgRate}
          unit="kg / m³"
          basis="Calculated"
          tone="teal"
          detail="Total sludge generated ÷ Wastewater treated"
        />
      </div>

      {/* Period Summary (Daily / Weekly / Monthly) */}
      <SectionCard
        title="Generation Summary by Period"
        subtitle="Switch between daily, weekly, and monthly rollups"
        rightSlot={
          <div className="flex items-center gap-1 p-1 bg-[#F1F4F6] rounded-lg">
            {(['daily', 'weekly', 'monthly'] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPeriod(p)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize transition-colors ${
                  period === p ? 'bg-white text-[#17232B] shadow-sm' : 'text-[#52636D] hover:text-[#17232B]'
                }`}
              >
                {p}
              </button>
            ))}
          </div>
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#D8E1E6] text-[#52636D]">
                <th className="py-2.5 pr-4 font-medium">Period</th>
                <th className="py-2.5 px-4 font-medium text-right">Wastewater (m³)</th>
                <th className="py-2.5 px-4 font-medium text-right">Sludge Generated (kg)</th>
                <th className="py-2.5 px-4 font-medium text-right">Avg Moisture (%)</th>
                <th className="py-2.5 pl-4 font-medium text-right">Calculated Rate (kg/m³)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6EDF1]">
              {buckets.slice(0, 8).map((b) => (
                <tr key={b.label} className="hover:bg-[#F7F9FA]">
                  <td className="py-2.5 pr-4 font-mono-num font-medium text-[#17232B]">{b.label}</td>
                  <td className="py-2.5 px-4 text-right font-mono-num">{b.totalWastewaterM3.toLocaleString()}</td>
                  <td className="py-2.5 px-4 text-right font-mono-num font-medium">{b.totalSludgeKg.toLocaleString()}</td>
                  <td className="py-2.5 px-4 text-right font-mono-num">{b.avgMoisturePct.toFixed(1)}%</td>
                  <td className="py-2.5 pl-4 text-right font-mono-num font-semibold text-[#0A7B74]">
                    {b.calculatedRateKgPerM3 !== null ? b.calculatedRateKgPerM3.toFixed(2) : 'Unavailable'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>

      {/* Detailed Log Table */}
      <SectionCard
        title="Sludge Generation Logbook"
        subtitle="Detailed shift & unit entries"
        rightSlot={
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#52636D] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search unit or source..."
              className="pl-8 pr-3 py-1.5 text-xs bg-[#F7F9FA] border border-[#D8E1E6] rounded-lg focus:outline-none focus:border-[#0A7B74]"
            />
          </div>
        }
      >
        {loading ? (
          <LoadingSkeleton rows={5} />
        ) : records.length === 0 ? (
          <EmptyState
            title="No sludge generation records found"
            description="Log your first daily ETP shift entry to compute sludge generation rates per m³ of wastewater treated."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#D8E1E6] text-[#52636D]">
                  <th className="py-2.5 pr-3 font-medium">Date & Time</th>
                  <th className="py-2.5 px-3 font-medium">Industry / ETP Unit</th>
                  <th className="py-2.5 px-3 font-medium">Source & Chemicals</th>
                  <th className="py-2.5 px-3 font-medium text-right">Wastewater (m³)</th>
                  <th className="py-2.5 px-3 font-medium text-right">Sludge (kg)</th>
                  <th className="py-2.5 px-3 font-medium text-right">Moisture (%)</th>
                  <th className="py-2.5 px-3 font-medium text-right">Rate (kg/m³)</th>
                  {canEdit && <th className="py-2.5 pl-3 font-medium text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6EDF1]">
                {records.map((r) => (
                  <tr key={r._id} className="hover:bg-[#F7F9FA]">
                    <td className="py-3 pr-3 font-mono-num whitespace-nowrap text-[#17232B]">
                      {new Date(r.recordedAt).toLocaleString()}
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-medium text-[#17232B]">{r.industryName}</div>
                      <div className="text-[#52636D] font-mono-num">{r.etpUnitCode}</div>
                    </td>
                    <td className="py-3 px-3 max-w-[240px]">
                      <div className="text-[#17232B] truncate">{r.generationSource}</div>
                      <div className="text-[#52636D] truncate">{r.treatmentChemicalsUsed || '—'}</div>
                    </td>
                    <td className="py-3 px-3 text-right font-mono-num">{r.wastewaterTreatedM3.toLocaleString()}</td>
                    <td className="py-3 px-3 text-right font-mono-num font-medium">{r.sludgeGeneratedKg.toLocaleString()}</td>
                    <td className={`py-3 px-3 text-right font-mono-num ${r.moistureContentPct > 95 ? 'text-amber-700 font-semibold' : ''}`}>
                      {r.moistureContentPct.toFixed(1)}%
                    </td>
                    <td className="py-3 px-3 text-right font-mono-num font-semibold text-[#0A7B74]">
                      {r.generationRateKgPerM3 !== null ? r.generationRateKgPerM3.toFixed(2) : 'N/A'}
                    </td>
                    {canEdit && (
                      <td className="py-3 pl-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleDelete(r._id)}
                          className="p-1.5 rounded text-[#52636D] hover:text-red-700 hover:bg-red-50 transition-colors"
                          title="Delete entry"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      {/* Record Generation Modal */}
      <Modal open={modalOpen} title="Log Sludge Generation Entry" onClose={() => setModalOpen(false)}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#17232B] mb-1">Industry Name</label>
              <select
                required
                value={industryId}
                onChange={(e) => {
                  const nextInd = e.target.value;
                  setIndustryId(nextInd);
                  const firstUnit = etpUnits.find((u) => u.industryId === nextInd);
                  if (firstUnit) setEtpUnitId(firstUnit._id);
                }}
                className="w-full px-3 py-2 text-xs bg-[#F7F9FA] border border-[#D8E1E6] rounded-lg"
              >
                {industries.map((ind) => (
                  <option key={ind._id} value={ind._id}>
                    {ind.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#17232B] mb-1">ETP Unit ID</label>
              <select
                required
                value={etpUnitId}
                onChange={(e) => setEtpUnitId(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-[#F7F9FA] border border-[#D8E1E6] rounded-lg"
              >
                {filteredUnits.map((u) => (
                  <option key={u._id} value={u._id}>
                    {u.unitCode} — {u.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#17232B] mb-1">Date & Time</label>
              <input
                type="datetime-local"
                required
                value={recordedAt}
                onChange={(e) => setRecordedAt(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-[#F7F9FA] border border-[#D8E1E6] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#17232B] mb-1">Sludge Generation Source</label>
              <input
                type="text"
                required
                value={generationSource}
                onChange={(e) => setGenerationSource(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-[#F7F9FA] border border-[#D8E1E6] rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#17232B] mb-1">Wastewater Treated (m³/day)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={wastewaterTreatedM3}
                onChange={(e) => setWastewaterTreatedM3(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono-num bg-[#F7F9FA] border border-[#D8E1E6] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#17232B] mb-1">Sludge Generated (kg/day)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={sludgeGeneratedKg}
                onChange={(e) => setSludgeGeneratedKg(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono-num bg-[#F7F9FA] border border-[#D8E1E6] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#17232B] mb-1">Moisture Content (%)</label>
              <input
                type="number"
                step="0.1"
                min="0"
                max="100"
                required
                value={moistureContentPct}
                onChange={(e) => setMoistureContentPct(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono-num bg-[#F7F9FA] border border-[#D8E1E6] rounded-lg"
              />
            </div>
          </div>

          <div className="p-3 rounded-lg bg-[#E1F2EF]/60 border border-[#0A7B74]/20 flex items-center justify-between text-xs">
            <span className="font-medium text-[#17232B]">Auto-Calculated Sludge Generation Rate:</span>
            <span className="font-mono-num font-semibold text-[#0A7B74]">
              {liveCalculatedRate} {Number(wwNum) > 0 ? 'kg/m³' : ''}
            </span>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#17232B] mb-1">Treatment Chemicals Used</label>
            <input
              type="text"
              value={treatmentChemicalsUsed}
              onChange={(e) => setTreatmentChemicalsUsed(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-[#F7F9FA] border border-[#D8E1E6] rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#17232B] mb-1">Operator Remarks</label>
            <textarea
              rows={2}
              value={operatorRemarks}
              onChange={(e) => setOperatorRemarks(e.target.value)}
              placeholder="Shift observations, flocculation quality, polymer dosing adjustments..."
              className="w-full px-3 py-2 text-xs bg-[#F7F9FA] border border-[#D8E1E6] rounded-lg"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 text-xs font-medium rounded-lg border border-[#D8E1E6] text-[#52636D] hover:bg-[#F7F9FA]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-xs font-medium rounded-lg bg-[#0A7B74] hover:bg-[#07635D] text-white disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save Generation Record'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
