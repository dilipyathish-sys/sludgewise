import React, { useEffect, useState } from 'react';
import {
  Calculator,
  ExternalLink,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  type CycleCadence,
  DEFAULT_SIMULATION_INPUTS,
  formatCycleCountdown,
  type ScenarioMode,
  type SimulationInputParameters,
  useSimulation,
} from '../context/SimulationContext';
import { api } from '../services/api';
import type { Industry } from '../types';
import AddIndustryModal from './AddIndustryModal';
import { SectionCard } from './UI';

const LINKED_SIM_URL =
  'https://ai.studio/apps/06ee2e14-6b5b-443d-8ccd-dd121b0aa864';

export function computeLivePreview(p: SimulationInputParameters) {
  const flow = Math.max(0, Number(p.wastewaterFlowM3) || 0);
  const factor = Math.max(0, Number(p.sludgeGenerationFactorKgM3) || 0);
  const mcIn = Math.min(99, Math.max(50, Number(p.initialMoisturePct) || 96.4));
  const mcOut = Math.min(mcIn - 1, Math.max(20, Number(p.targetCakeMoisturePct) || 68.5));
  const chemDose = Math.max(0, Number(p.chemicalDoseKgPerTon) || 0);
  const costRate = Math.max(0, Number(p.treatmentCostRateInrPerKg) || 0);

  const wetSludgeKg = Number((flow * factor).toFixed(2));
  const drySolidsKg = Number((wetSludgeKg * ((100 - mcIn) / 100)).toFixed(2));
  const dewateredCakeKg = Number(
    (wetSludgeKg * ((100 - mcIn) / Math.max(5, 100 - mcOut))).toFixed(2)
  );
  const waterRemovedKg = Number(Math.max(0, wetSludgeKg - dewateredCakeKg).toFixed(2));
  const massReductionPct =
    wetSludgeKg > 0 ? Number((((wetSludgeKg - dewateredCakeKg) / wetSludgeKg) * 100).toFixed(1)) : 0;
  const chemicalRequiredKg = Number(((wetSludgeKg / 1000) * chemDose).toFixed(2));
  const estimatedCostInr = Number((wetSludgeKg * costRate).toFixed(2));

  return {
    wetSludgeKg,
    drySolidsKg,
    dewateredCakeKg,
    waterRemovedKg,
    massReductionPct,
    chemicalRequiredKg,
    estimatedCostInr,
  };
}

export default function LiveCalculationPanel() {
  const { user, industryVersion, selectedIndustryId } = useAuth();
  const {
    status,
    ticking,
    resetting,
    resetSignal,
    secondsUntilNextTick,
    startLiveCalculation,
    changeScenario,
    changeCycleCadence,
    toggleRunning,
    triggerTickNow,
    resetDashboards,
  } = useSimulation();
  const canAddIndustry = user?.role === 'Administrator' || user?.role === 'ETP Operator';

  const [industries, setIndustries] = useState<Industry[]>([]);
  const [addIndOpen, setAddIndOpen] = useState(false);

  const [params, setParams] = useState<SimulationInputParameters>(
    status?.inputParameters || DEFAULT_SIMULATION_INPUTS
  );
  const [scenario, setScenario] = useState<ScenarioMode>(
    status?.scenarioMode || 'Steady ETP Operations'
  );
  const [cadence, setCadence] = useState<CycleCadence>(
    status?.cycleCadence || 'per-day-24h'
  );
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    let active = true;
    api
      .get<Industry[]>('/api/industries')
      .then((res) => {
        if (active) setIndustries(res.data);
      })
      .catch(() => {
        // Non-blocking
      });
    return () => {
      active = false;
    };
  }, [industryVersion]);

  useEffect(() => {
    if (status?.inputParameters && !dirty) {
      setParams(status.inputParameters);
    }
    if (status?.scenarioMode && !dirty) {
      setScenario(status.scenarioMode);
    }
    if (status?.cycleCadence && !dirty) {
      setCadence(status.cycleCadence);
    }
  }, [status?.inputParameters, status?.scenarioMode, status?.cycleCadence, dirty]);

  useEffect(() => {
    if (selectedIndustryId !== 'all' && !dirty) {
      setParams((prev) => ({ ...prev, targetIndustryId: selectedIndustryId }));
    }
  }, [selectedIndustryId, dirty]);

  useEffect(() => {
    if (resetSignal > 0) {
      setDirty(false);
      setParams({ ...DEFAULT_SIMULATION_INPUTS });
      setScenario('Steady ETP Operations');
      setCadence('per-day-24h');
    }
  }, [resetSignal]);

  const preview = computeLivePreview(params);

  const updateField = (key: keyof SimulationInputParameters, val: string) => {
    setDirty(true);
    const num = parseFloat(val);
    setParams((prev) => ({
      ...prev,
      [key]: Number.isFinite(num) ? num : 0,
    }));
  };

  const handleStart = async (e: React.FormEvent) => {
    e.preventDefault();
    setDirty(false);
    await startLiveCalculation({ ...params, useCustomInputs: true }, scenario, cadence);
  };

  const handleReset = async () => {
    setDirty(false);
    setParams({ ...DEFAULT_SIMULATION_INPUTS });
    setScenario('Steady ETP Operations');
    setCadence('per-day-24h');
    await resetDashboards('view-only', 'Live calculation inputs');
  };

  const currentDayLabel = status?.latestFrame?.simulatedDay
    ? `Day #${status.latestFrame.simulatedDay} (${status.latestFrame.simulatedDate})`
    : 'Day #0 · Baseline';

  return (
    <SectionCard
      title="Input Parameters & Per-Day Simulation Engine"
      subtitle="Configure ETP daily operating parameters (1 cycle = 24h / +1 simulated day) synced with the external simulation model"
      rightSlot={
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="px-2.5 py-1.5 rounded-md bg-[#F7F9FA] border border-[#D8E1E6] font-mono-num text-[11px] font-semibold text-[#17232B] whitespace-nowrap">
            {currentDayLabel}
          </span>
          <a
            href={status?.linkedSimulationUrl || LINKED_SIM_URL}
            target="_blank"
            rel="noreferrer"
            className="px-2.5 py-1.5 rounded-md border border-[#D8E1E6] bg-white hover:bg-[#F7F9FA] text-xs font-medium text-[#17232B] inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <span>Open Simulation Model</span>
            <ExternalLink className="w-3.5 h-3.5 text-[#0A7B74]" />
          </a>
          {status && (
            <>
              <button
                type="button"
                onClick={toggleRunning}
                className="px-2.5 py-1.5 rounded-md border border-[#D8E1E6] bg-white hover:bg-[#F7F9FA] text-xs font-medium text-[#17232B] inline-flex items-center gap-1 whitespace-nowrap"
              >
                {status.running ? (
                  <Pause className="w-3.5 h-3.5 text-[#0A7B74]" />
                ) : (
                  <Play className="w-3.5 h-3.5 text-[#0A7B74]" />
                )}
                <span className="font-mono-num">
                  {status.running ? `Next Day · ${formatCycleCountdown(secondsUntilNextTick)}` : 'Paused'}
                </span>
              </button>
              <button
                type="button"
                disabled={ticking}
                onClick={triggerTickNow}
                title="Advance simulation by +1 operational day now"
                className="px-2.5 py-1.5 rounded-md border border-[#D8E1E6] bg-white hover:bg-[#F7F9FA] text-xs font-semibold text-[#0A7B74] inline-flex items-center gap-1 whitespace-nowrap disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${ticking ? 'animate-spin' : ''}`} />
                <span>+1 Day</span>
              </button>
            </>
          )}
        </div>
      }
    >
      <form onSubmit={handleStart} className="space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          <div className="col-span-2 sm:col-span-1">
            <div className="flex items-center justify-between mb-1">
              <label className="block text-[11px] font-semibold uppercase tracking-wide text-[#52636D]">
                Target Industry
              </label>
              {canAddIndustry && (
                <button
                  type="button"
                  onClick={() => setAddIndOpen(true)}
                  className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#0A7B74] hover:underline"
                >
                  <Plus className="w-3 h-3" />
                  <span>New</span>
                </button>
              )}
            </div>
            <select
              value={params.targetIndustryId || 'auto'}
              onChange={(e) => {
                setDirty(true);
                setParams((prev) => ({ ...prev, targetIndustryId: e.target.value }));
              }}
              className="w-full px-2.5 py-2 text-xs bg-[#F7F9FA] border border-[#D8E1E6] rounded-md text-[#17232B]"
            >
              <option value="auto">Auto-Rotate All ({industries.length})</option>
              {industries.map((ind) => (
                <option key={ind._id} value={ind._id}>
                  {ind.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wide text-[#52636D] mb-1">
              Wastewater (m³/d)
            </label>
            <input
              type="number"
              step="1"
              min="10"
              max="10000"
              required
              value={params.wastewaterFlowM3}
              onChange={(e) => updateField('wastewaterFlowM3', e.target.value)}
              className="w-full px-2.5 py-2 text-xs font-mono-num bg-[#F7F9FA] border border-[#D8E1E6] rounded-md text-[#17232B]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wide text-[#52636D] mb-1">
              Sludge Rate (kg/m³)
            </label>
            <input
              type="number"
              step="0.1"
              min="0.5"
              max="100"
              required
              value={params.sludgeGenerationFactorKgM3}
              onChange={(e) => updateField('sludgeGenerationFactorKgM3', e.target.value)}
              className="w-full px-2.5 py-2 text-xs font-mono-num bg-[#F7F9FA] border border-[#D8E1E6] rounded-md text-[#17232B]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wide text-[#52636D] mb-1">
              Initial Moisture (%)
            </label>
            <input
              type="number"
              step="0.1"
              min="75"
              max="99"
              required
              value={params.initialMoisturePct}
              onChange={(e) => updateField('initialMoisturePct', e.target.value)}
              className="w-full px-2.5 py-2 text-xs font-mono-num bg-[#F7F9FA] border border-[#D8E1E6] rounded-md text-[#17232B]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wide text-[#52636D] mb-1">
              Target Cake MC (%)
            </label>
            <input
              type="number"
              step="0.1"
              min="30"
              max="90"
              required
              value={params.targetCakeMoisturePct}
              onChange={(e) => updateField('targetCakeMoisturePct', e.target.value)}
              className="w-full px-2.5 py-2 text-xs font-mono-num bg-[#F7F9FA] border border-[#D8E1E6] rounded-md text-[#17232B]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wide text-[#52636D] mb-1">
              Polymer (kg/ton)
            </label>
            <input
              type="number"
              step="0.1"
              min="0.1"
              max="25"
              required
              value={params.chemicalDoseKgPerTon}
              onChange={(e) => updateField('chemicalDoseKgPerTon', e.target.value)}
              className="w-full px-2.5 py-2 text-xs font-mono-num bg-[#F7F9FA] border border-[#D8E1E6] rounded-md text-[#17232B]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wide text-[#52636D] mb-1">
              Cost Rate (₹/kg)
            </label>
            <input
              type="number"
              step="0.05"
              min="0.1"
              max="50"
              required
              value={params.treatmentCostRateInrPerKg}
              onChange={(e) => updateField('treatmentCostRateInrPerKg', e.target.value)}
              className="w-full px-2.5 py-2 text-xs font-mono-num bg-[#F7F9FA] border border-[#D8E1E6] rounded-md text-[#17232B]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wide text-[#52636D] mb-1">
              Dispatch Bay (%)
            </label>
            <input
              type="number"
              step="1"
              min="50"
              max="99"
              required
              value={params.autoDispatchThresholdPct}
              onChange={(e) => updateField('autoDispatchThresholdPct', e.target.value)}
              className="w-full px-2.5 py-2 text-xs font-mono-num bg-[#F7F9FA] border border-[#D8E1E6] rounded-md text-[#17232B]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wide text-[#52636D] mb-1">
              Sludge Temp (°C)
            </label>
            <input
              type="number"
              step="0.5"
              min="15"
              max="85"
              required
              value={params.sludgeTempC}
              onChange={(e) => updateField('sludgeTempC', e.target.value)}
              className="w-full px-2.5 py-2 text-xs font-mono-num bg-[#F7F9FA] border border-[#D8E1E6] rounded-md text-[#17232B]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wide text-[#52636D] mb-1">
              Toxicity (0–100)
            </label>
            <input
              type="number"
              step="1"
              min="0"
              max="100"
              required
              value={params.toxicityIndex}
              onChange={(e) => updateField('toxicityIndex', e.target.value)}
              className="w-full px-2.5 py-2 text-xs font-mono-num bg-[#F7F9FA] border border-[#D8E1E6] rounded-md text-[#17232B]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wide text-[#52636D] mb-1">
              Feed pH
            </label>
            <input
              type="number"
              step="0.1"
              min="2"
              max="13"
              required
              value={params.feedPh}
              onChange={(e) => updateField('feedPh', e.target.value)}
              className="w-full px-2.5 py-2 text-xs font-mono-num bg-[#F7F9FA] border border-[#D8E1E6] rounded-md text-[#17232B]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wide text-[#52636D] mb-1">
              Feed COD (mg/L)
            </label>
            <input
              type="number"
              step="50"
              min="100"
              max="10000"
              required
              value={params.feedCodMgL}
              onChange={(e) => updateField('feedCodMgL', e.target.value)}
              className="w-full px-2.5 py-2 text-xs font-mono-num bg-[#F7F9FA] border border-[#D8E1E6] rounded-md text-[#17232B]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wide text-[#52636D] mb-1">
              Scenario Mode
            </label>
            <select
              value={scenario}
              onChange={(e) => {
                const next = e.target.value as ScenarioMode;
                setScenario(next);
                void changeScenario(next);
              }}
              className="w-full px-2.5 py-2 text-xs bg-[#F7F9FA] border border-[#D8E1E6] rounded-md text-[#17232B]"
            >
              <option value="Steady ETP Operations">Steady ETP</option>
              <option value="Peak Dyeing Surge">Dyeing Surge</option>
              <option value="High-Solids Dewatering">High-Solids</option>
              <option value="Compliance Stress Test">Stress Test</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wide text-[#52636D] mb-1">
              Cycle Cadence
            </label>
            <select
              value={cadence}
              onChange={(e) => {
                const next = e.target.value as CycleCadence;
                setCadence(next);
                void changeCycleCadence(next);
              }}
              className="w-full px-2.5 py-2 text-xs bg-[#F7F9FA] border border-[#D8E1E6] rounded-md text-[#17232B]"
            >
              <option value="per-day-24h">Per Day (24h Cycle)</option>
              <option value="fast-daily-60s">Fast Preview (60s/Day)</option>
            </select>
          </div>
        </div>

        {/* Live Per-Day Formula Calculation Strip */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 px-4 py-3 rounded-md bg-[#F7F9FA] border border-[#D8E1E6]">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 flex-1 text-xs">
            <div>
              <div className="text-[11px] text-[#52636D] flex items-center gap-1">
                <Calculator className="w-3 h-3 text-[#0A7B74]" />
                <span>Wet Sludge / Day</span>
              </div>
              <div className="font-mono-num font-bold text-[#17232B] mt-0.5">
                {preview.wetSludgeKg.toLocaleString()} kg/d
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#52636D]">Dry Solids / Day</div>
              <div className="font-mono-num font-bold text-[#17232B] mt-0.5">
                {preview.drySolidsKg.toLocaleString()} kg/d
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#52636D]">Dewatered Cake / Day</div>
              <div className="font-mono-num font-bold text-[#0A7B74] mt-0.5">
                {preview.dewateredCakeKg.toLocaleString()} kg/d
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#52636D]">Water Removed / Day</div>
              <div className="font-mono-num font-bold text-[#17232B] mt-0.5">
                {preview.waterRemovedKg.toLocaleString()} kg/d
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#52636D]">Mass Reduction</div>
              <div className="font-mono-num font-bold text-[#0A7B74] mt-0.5">
                {preview.massReductionPct}%
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#52636D]">Polymer · Daily Cost</div>
              <div className="font-mono-num font-bold text-[#17232B] mt-0.5">
                {preview.chemicalRequiredKg} kg · ₹{preview.estimatedCostInr.toLocaleString()}/d
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={resetting}
              onClick={handleReset}
              className="px-3 py-2 rounded-md border border-[#D8E1E6] bg-white hover:bg-[#F1F4F6] text-xs font-medium text-[#52636D] inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-60"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Inputs</span>
            </button>
            <button
              type="submit"
              disabled={ticking}
              className="px-4 py-2 rounded-md bg-[#0A7B74] hover:bg-[#07635D] text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-60 transition-colors"
            >
              <Play className="w-3.5 h-3.5" />
              <span>{ticking ? 'Calculating Day...' : 'Start Daily Cycle'}</span>
            </button>
          </div>
        </div>
      </form>

      <AddIndustryModal
        open={addIndOpen}
        onClose={() => setAddIndOpen(false)}
        onCreated={(created) => {
          setDirty(true);
          setParams((prev) => ({ ...prev, targetIndustryId: created._id }));
        }}
      />
    </SectionCard>
  );
}
