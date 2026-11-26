import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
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
import type { Industry, ProcessingRecord } from '../types';

const STAGES = [
  'Sludge Thickening',
  'Chemical Conditioning',
  'Sludge Dewatering',
  'Mechanical Processing',
  'Sludge Drying',
] as const;

export default function ProcessingPage() {
  const { user, selectedIndustryId, notify } = useAuth();
  const { simulationVersion } = useSimulation();
  const hasLoadedRef = useRef(false);
  const canEdit = user?.role === 'Administrator' || user?.role === 'ETP Operator';

  const [records, setRecords] = useState<ProcessingRecord[]>([]);
  const [industries, setIndustries] = useState<Industry[]>([]);
  const [stageFilter, setStageFilter] = useState<string>('all');
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);

  // Form
  const [industryId, setIndustryId] = useState('');
  const [etpUnitCode, setEtpUnitCode] = useState('ETP-KFC-A1');
  const [processStage, setProcessStage] = useState<(typeof STAGES)[number]>('Sludge Dewatering');
  const [inputSludgeKg, setInputSludgeKg] = useState('8500');
  const [outputSludgeKg, setOutputSludgeKg] = useState('2100');
  const [initialMoisturePct, setInitialMoisturePct] = useState('94.0');
  const [finalMoisturePct, setFinalMoisturePct] = useState('68.5');
  const [equipmentUsed, setEquipmentUsed] = useState('Recessed Plate Filter Press FP-01');
  const [chemicalName, setChemicalName] = useState('Cationic Polyelectrolyte');
  const [chemicalConsumptionKg, setChemicalConsumptionKg] = useState('16');
  const [processingTimeHours, setProcessingTimeHours] = useState('5.5');
  const [operationalCostInr, setOperationalCostInr] = useState('11200');
  const [operatorName, setOperatorName] = useState(user?.name || 'ETP Operator');
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [procRes, indRes] = await Promise.all([
        api.get<ProcessingRecord[]>(`/api/processing?industryId=${selectedIndustryId}`),
        api.get<Industry[]>('/api/industries'),
      ]);
      setRecords(procRes.data);
      setIndustries(indRes.data);
      if (!industryId && indRes.data.length > 0) setIndustryId(indRes.data[0]._id);
      hasLoadedRef.current = true;
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [selectedIndustryId, notify, industryId]);

  useEffect(() => {
    loadData(hasLoadedRef.current);
  }, [loadData, simulationVersion]);

  const filtered = records.filter((r) => stageFilter === 'all' || r.processStage === stageFilter);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post('/api/processing', {
        industryId,
        etpUnitCode,
        processStage,
        inputSludgeKg: Number(inputSludgeKg),
        outputSludgeKg: Number(outputSludgeKg),
        initialMoisturePct: Number(initialMoisturePct),
        finalMoisturePct: Number(finalMoisturePct),
        equipmentUsed,
        chemicalName,
        chemicalConsumptionKg: Number(chemicalConsumptionKg),
        processingTimeHours: Number(processingTimeHours),
        operationalCostInr: Number(operationalCostInr),
        operatorName,
      });
      notify('success', 'Processing batch recorded with updated reduction & cost metrics.');
      setModalOpen(false);
      await loadData();
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await api.delete(`/api/processing/${id}`);
      notify('success', 'Processing record deleted.');
      await loadData();
    } catch (err) {
      notify('error', (err as Error).message);
    }
  };

  const avgEff = filtered.length
    ? (filtered.reduce((a, r) => a + (r.efficiencyScorePct ?? 0), 0) / filtered.length).toFixed(1)
    : '0.0';
  const totalIn = filtered.reduce((a, r) => a + r.inputSludgeKg, 0);
  const totalCost = filtered.reduce((a, r) => a + r.operationalCostInr, 0);
  const avgCostPerKg = totalIn > 0 ? (totalCost / totalIn).toFixed(2) : '0.00';

  return (
    <div className="space-y-6">
      <PageHeader
        title="Sludge Processing"
        subtitle="Track thickening, chemical conditioning, mechanical dewatering, and thermal drying performance."
        action={
          canEdit && (
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="px-4 py-2 rounded-lg bg-[#0A7B74] hover:bg-[#07635D] text-white text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Log Processing Batch</span>
            </button>
          )
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <KpiCard label="Total Input Processed" value={totalIn.toLocaleString()} unit="kg" basis="Measured" />
        <KpiCard label="Average Efficiency Score" value={avgEff} unit="%" basis="Calculated" tone="teal" />
        <KpiCard label="Total Operational Cost" value={`₹${totalCost.toLocaleString()}`} basis="Measured" />
        <KpiCard label="Avg Processing Cost / kg" value={`₹${avgCostPerKg}`} unit="/ kg" basis="Calculated" />
      </div>

      <SectionCard
        title="Historical Processing Performance"
        subtitle="Filter by treatment stage"
        rightSlot={
          <select
            value={stageFilter}
            onChange={(e) => setStageFilter(e.target.value)}
            className="text-xs bg-[#F7F9FA] border border-[#D8E1E6] rounded-lg px-3 py-1.5 text-[#17232B]"
          >
            <option value="all">All Processing Stages</option>
            {STAGES.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        }
      >
        <div className="h-64 w-full mb-6">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={[...filtered].reverse()}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E6EDF1" />
              <XAxis dataKey="batchId" tick={{ fontSize: 11, fill: '#52636D' }} />
              <YAxis tick={{ fontSize: 11, fill: '#52636D' }} />
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="initialMoisturePct" name="Initial Moisture (%)" fill="#C4D0D7" radius={[4, 4, 0, 0]} />
              <Bar dataKey="finalMoisturePct" name="Final Moisture (%)" fill="#0A7B74" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {loading ? (
          <LoadingSkeleton rows={4} />
        ) : filtered.length === 0 ? (
          <EmptyState
            title="No processing batches logged"
            description="Record thickening, dewatering, drying, or conditioning operations to measure efficiency and cost per kg."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#D8E1E6] text-[#52636D]">
                  <th className="py-2.5 pr-3 font-medium">Batch & Stage</th>
                  <th className="py-2.5 px-3 font-medium">Equipment & Chemicals</th>
                  <th className="py-2.5 px-3 font-medium text-right">Input → Output (kg)</th>
                  <th className="py-2.5 px-3 font-medium text-right">Moisture Shift (%)</th>
                  <th className="py-2.5 px-3 font-medium text-right">Efficiency</th>
                  <th className="py-2.5 px-3 font-medium text-right">Cost (INR)</th>
                  {canEdit && <th className="py-2.5 pl-3 font-medium text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6EDF1]">
                {filtered.map((r) => (
                  <tr key={r._id} className="hover:bg-[#F7F9FA]">
                    <td className="py-3 pr-3">
                      <div className="font-mono-num font-semibold text-[#17232B]">{r.batchId}</div>
                      <div className="text-[#0A7B74] font-medium">{r.processStage}</div>
                      <div className="text-[#52636D]">{r.processedAt.slice(0, 10)} · {r.operatorName}</div>
                    </td>
                    <td className="py-3 px-3 max-w-[240px]">
                      <div className="text-[#17232B] truncate">{r.equipmentUsed}</div>
                      <div className="text-[#52636D] truncate">
                        {r.chemicalName} ({r.chemicalConsumptionKg} kg) · {r.processingTimeHours}h
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right font-mono-num">
                      <div>{r.inputSludgeKg.toLocaleString()} → {r.outputSludgeKg.toLocaleString()}</div>
                      <div className="text-[#52636D]">Mass -{r.massReductionPct ?? 0}%</div>
                    </td>
                    <td className="py-3 px-3 text-right font-mono-num">
                      <div>{r.initialMoisturePct}% → {r.finalMoisturePct}%</div>
                      <div className="text-[#0A7B74]">-{r.moistureReductionPct ?? 0} pts</div>
                    </td>
                    <td className="py-3 px-3 text-right font-mono-num font-semibold text-[#0A7B74]">
                      {r.efficiencyScorePct ?? 0}%
                    </td>
                    <td className="py-3 px-3 text-right font-mono-num">
                      <div>₹{r.operationalCostInr.toLocaleString()}</div>
                      <div className="text-[#52636D]">₹{r.processingCostPerKg ?? 0}/kg</div>
                    </td>
                    {canEdit && (
                      <td className="py-3 pl-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleDelete(r._id)}
                          className="p-1.5 rounded text-[#52636D] hover:text-red-700 hover:bg-red-50"
                          title="Delete batch"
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

      <Modal open={modalOpen} title="Record Sludge Processing Operation" onClose={() => setModalOpen(false)}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Industry</label>
              <select
                value={industryId}
                onChange={(e) => setIndustryId(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-[#F7F9FA] border border-[#D8E1E6] rounded-lg"
              >
                {industries.map((ind) => (
                  <option key={ind._id} value={ind._id}>{ind.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Process Stage</label>
              <select
                value={processStage}
                onChange={(e) => setProcessStage(e.target.value as (typeof STAGES)[number])}
                className="w-full px-3 py-2 text-xs bg-[#F7F9FA] border border-[#D8E1E6] rounded-lg"
              >
                {STAGES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">ETP Unit Code</label>
              <input type="text" value={etpUnitCode} onChange={(e) => setEtpUnitCode(e.target.value)} className="w-full px-3 py-2 text-xs bg-[#F7F9FA] border border-[#D8E1E6] rounded-lg" />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Input Quantity (kg)</label>
              <input type="number" required value={inputSludgeKg} onChange={(e) => setInputSludgeKg(e.target.value)} className="w-full px-3 py-2 text-xs font-mono-num bg-[#F7F9FA] border border-[#D8E1E6] rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Output Quantity (kg)</label>
              <input type="number" required value={outputSludgeKg} onChange={(e) => setOutputSludgeKg(e.target.value)} className="w-full px-3 py-2 text-xs font-mono-num bg-[#F7F9FA] border border-[#D8E1E6] rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Initial Moisture (%)</label>
              <input type="number" step="0.1" required value={initialMoisturePct} onChange={(e) => setInitialMoisturePct(e.target.value)} className="w-full px-3 py-2 text-xs font-mono-num bg-[#F7F9FA] border border-[#D8E1E6] rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Final Moisture (%)</label>
              <input type="number" step="0.1" required value={finalMoisturePct} onChange={(e) => setFinalMoisturePct(e.target.value)} className="w-full px-3 py-2 text-xs font-mono-num bg-[#F7F9FA] border border-[#D8E1E6] rounded-lg" />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Equipment Used</label>
              <input type="text" required value={equipmentUsed} onChange={(e) => setEquipmentUsed(e.target.value)} className="w-full px-3 py-2 text-xs bg-[#F7F9FA] border border-[#D8E1E6] rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Operator Name</label>
              <input type="text" required value={operatorName} onChange={(e) => setOperatorName(e.target.value)} className="w-full px-3 py-2 text-xs bg-[#F7F9FA] border border-[#D8E1E6] rounded-lg" />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Chemical Used</label>
              <input type="text" value={chemicalName} onChange={(e) => setChemicalName(e.target.value)} className="w-full px-3 py-2 text-xs bg-[#F7F9FA] border border-[#D8E1E6] rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Chem Dose (kg)</label>
              <input type="number" step="0.1" value={chemicalConsumptionKg} onChange={(e) => setChemicalConsumptionKg(e.target.value)} className="w-full px-3 py-2 text-xs font-mono-num bg-[#F7F9FA] border border-[#D8E1E6] rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Time (hours)</label>
              <input type="number" step="0.5" value={processingTimeHours} onChange={(e) => setProcessingTimeHours(e.target.value)} className="w-full px-3 py-2 text-xs font-mono-num bg-[#F7F9FA] border border-[#D8E1E6] rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Op Cost (INR)</label>
              <input type="number" value={operationalCostInr} onChange={(e) => setOperationalCostInr(e.target.value)} className="w-full px-3 py-2 text-xs font-mono-num bg-[#F7F9FA] border border-[#D8E1E6] rounded-lg" />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-xs font-medium rounded-lg border border-[#D8E1E6]">Cancel</button>
            <button type="submit" disabled={saving} className="px-4 py-2 text-xs font-medium rounded-lg bg-[#0A7B74] hover:bg-[#07635D] text-white">
              {saving ? 'Saving...' : 'Save Batch'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
