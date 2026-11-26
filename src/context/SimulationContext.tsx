import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { api } from '../services/api';
import { useAuth } from './AuthContext';

export type ScenarioMode =
  | 'Steady ETP Operations'
  | 'Peak Dyeing Surge'
  | 'High-Solids Dewatering'
  | 'Compliance Stress Test';

export type CycleCadence = 'per-day-24h' | 'fast-daily-60s';

export interface SimulationFrame {
  tickNumber: number;
  simulatedDay?: number;
  simulatedDate?: string;
  cycleCadence?: CycleCadence;
  timestamp: string;
  scenarioMode: ScenarioMode;
  industryName: string;
  etpUnitCode: string;
  wastewaterFlowM3: number;
  sludgeGeneratedKg: number;
  moisturePct: number;
  generationRateKgPerM3: number;
  dewateredOutputKg: number;
  finalCakeMoisturePct: number;
  massReductionPct: number;
  estVolumeReductionPct: number;
  labSampleId: string;
  pH: number;
  codMgL: number;
  storageBayCode: string;
  storageUtilisationPct: number;
  dispatchedManifest?: string;
  disposalRefNo?: string;
  complianceStatus: 'Verified' | 'Pending' | 'Attention Required';
  notificationTitle: string;
  notificationMessage: string;
  severity: 'info' | 'warning' | 'critical';
  temperatureC?: number;
  toxicityIndex?: number;
}

export interface Ps3HeatmapCell {
  unitCode: string;
  shift: string;
  temperatureC: number;
  toxicityIndex: number;
  riskLevel: 'Low' | 'Moderate' | 'High' | 'Critical';
}

export interface Ps3OverviewData {
  dataMode: 'Template & Baseline' | 'Live Simulation';
  cycleLabel: string;
  updatedAt: string;
  dailyAnalysisPiePct: Array<{
    name: string;
    pct: number;
    category: 'Physical' | 'Chemical';
  }>;
  physicalCategory: {
    temperatureC: number;
    toxicityIndex: number;
    moisturePct: number;
    totalSolidsPct: number;
    densityKgM3: number;
    viscosityCps: number;
    colour: string;
    texture: string;
    odour: string;
    barMetrics: Array<{ parameter: string; value: number; unit: string; benchmark: number }>;
    heatmapMatrix: Ps3HeatmapCell[];
  };
  chemicalCategory: {
    pH: number;
    codMgL: number;
    oilAndGreaseMgKg: number;
    phenolMgKg: number;
    sulphideMgKg: number;
    chromiumMgKg: number;
    leadMgKg: number;
    flaggedParameters: string[];
    parameters: Array<{
      parameter: string;
      measured: number;
      limit: number;
      unit: string;
      pctOfLimit: number;
      status: 'Within Limit' | 'Attention Required';
    }>;
  };
  dailySolution: {
    crucialProblem: {
      title: string;
      category: string;
      severity: 'critical' | 'warning' | 'info';
      metricLabel: string;
      metricValue: string;
      summary: string;
    };
    recommendedSolution: {
      title: string;
      summary: string;
      actionSteps: string[];
      expectedReductionPct: number;
      estimatedSavingsInr: number;
    };
    potentialDifficulties: Array<{
      difficulty: string;
      impact: string;
      mitigation: string;
    }>;
  };
}

export interface SimulationInputParameters {
  wastewaterFlowM3: number;
  sludgeGenerationFactorKgM3: number;
  initialMoisturePct: number;
  targetCakeMoisturePct: number;
  chemicalDoseKgPerTon: number;
  treatmentCostRateInrPerKg: number;
  autoDispatchThresholdPct: number;
  sludgeTempC: number;
  toxicityIndex: number;
  feedPh: number;
  feedCodMgL: number;
  useCustomInputs: boolean;
  targetIndustryId?: string;
}

export const DEFAULT_SIMULATION_INPUTS: SimulationInputParameters = {
  wastewaterFlowM3: 350,
  sludgeGenerationFactorKgM3: 9.2,
  initialMoisturePct: 96.4,
  targetCakeMoisturePct: 68.5,
  chemicalDoseKgPerTon: 2.2,
  treatmentCostRateInrPerKg: 1.18,
  autoDispatchThresholdPct: 88,
  sludgeTempC: 34.5,
  toxicityIndex: 42,
  feedPh: 7.2,
  feedCodMgL: 1850,
  useCustomInputs: false,
  targetIndustryId: 'auto',
};

export interface SimulationStatusData {
  linkedAppId: string;
  linkedSimulationUrl: string;
  running: boolean;
  intervalSeconds: number;
  cycleCadence?: CycleCadence;
  scenarioMode: ScenarioMode;
  tickCount: number;
  lastTickAt: string | null;
  inputParameters: SimulationInputParameters;
  latestFrame: SimulationFrame | null;
  frames: SimulationFrame[];
  ps3Overview?: Ps3OverviewData;
}

export function formatCycleCountdown(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}h ${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
  }
  return `${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
}

export type DashboardResetScope =
  | 'all'
  | 'simulation-records'
  | 'view-only'
  | 'generation'
  | 'characterisation'
  | 'processing'
  | 'storage'
  | 'transportation'
  | 'disposal'
  | 'compliance'
  | 'notifications'
  | 'settings';

interface SimulationContextValue {
  status: SimulationStatusData | null;
  secondsUntilNextTick: number;
  simulationVersion: number;
  resetSignal: number;
  ticking: boolean;
  resetting: boolean;
  resetModalOpen: boolean;
  openResetModal: () => void;
  closeResetModal: () => void;
  latestPopup: SimulationFrame | null;
  dismissPopup: () => void;
  toggleRunning: () => Promise<void>;
  changeScenario: (mode: ScenarioMode) => Promise<void>;
  changeCycleCadence: (cadence: CycleCadence) => Promise<void>;
  triggerTickNow: () => Promise<void>;
  startLiveCalculation: (
    params: SimulationInputParameters,
    scenarioMode?: ScenarioMode,
    cycleCadence?: CycleCadence
  ) => Promise<void>;
  resetDashboards: (scope: DashboardResetScope, label?: string) => Promise<void>;
}

const SimulationContext = createContext<SimulationContextValue | null>(null);

export function SimulationProvider({ children }: { children: React.ReactNode }) {
  const { token, notify, setSelectedIndustryId, refreshIndustries } = useAuth();
  const [status, setStatus] = useState<SimulationStatusData | null>(null);
  const [secondsUntilNextTick, setSecondsUntilNextTick] = useState(86400);
  const [simulationVersion, setSimulationVersion] = useState(0);
  const [resetSignal, setResetSignal] = useState(0);
  const [ticking, setTicking] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [latestPopup, setLatestPopup] = useState<SimulationFrame | null>(null);

  const tickingRef = useRef(false);

  const refreshStatus = useCallback(async () => {
    if (!token) return;
    try {
      const res = await api.get<SimulationStatusData>('/api/simulation/status');
      setStatus(res.data);
      setSecondsUntilNextTick((prev) =>
        prev > res.data.intervalSeconds ? res.data.intervalSeconds : prev
      );
    } catch {
      // Non-blocking status sync
    }
  }, [token]);

  const activeIntervalSeconds = status?.intervalSeconds || 86400;

  const triggerTickNow = useCallback(async () => {
    if (!token || tickingRef.current) return;
    tickingRef.current = true;
    setTicking(true);
    try {
      const res = await api.post<{ frame: SimulationFrame }>('/api/simulation/tick', {});
      const frame = res.data.frame;
      setLatestPopup(frame);
      setSimulationVersion((v) => v + 1);
      setSecondsUntilNextTick(activeIntervalSeconds);
      await refreshStatus();
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      tickingRef.current = false;
      setTicking(false);
    }
  }, [token, activeIntervalSeconds, refreshStatus, notify]);

  const startLiveCalculation = useCallback(
    async (
      params: SimulationInputParameters,
      scenarioMode?: ScenarioMode,
      cycleCadence?: CycleCadence
    ) => {
      if (!token || tickingRef.current) return;
      tickingRef.current = true;
      setTicking(true);
      try {
        const res = await api.post<{
          frame: SimulationFrame;
          inputParameters: SimulationInputParameters;
          running: boolean;
          intervalSeconds: number;
          cycleCadence: CycleCadence;
          scenarioMode: ScenarioMode;
        }>('/api/simulation/start-calculation', {
          inputParameters: { ...params, useCustomInputs: true },
          scenarioMode: scenarioMode || status?.scenarioMode,
          cycleCadence: cycleCadence || status?.cycleCadence || 'per-day-24h',
          startAutoLoop: true,
        });
        setLatestPopup(res.data.frame);
        setSimulationVersion((v) => v + 1);
        setSecondsUntilNextTick(res.data.intervalSeconds || 86400);
        await refreshStatus();
        const dayLabel = res.data.frame.simulatedDay || res.data.frame.tickNumber;
        const dateLabel = res.data.frame.simulatedDate || '';
        notify(
          'success',
          `Daily cycle Day #${dayLabel}${dateLabel ? ` (${dateLabel})` : ''} started: ${res.data.frame.sludgeGeneratedKg.toLocaleString()} kg/day → ${res.data.frame.dewateredOutputKg.toLocaleString()} kg/day cake.`
        );
      } catch (err) {
        notify('error', (err as Error).message);
      } finally {
        tickingRef.current = false;
        setTicking(false);
      }
    },
    [token, status?.scenarioMode, status?.cycleCadence, refreshStatus, notify]
  );

  const resetDashboards = useCallback(
    async (scope: DashboardResetScope, label?: string) => {
      if (!token) return;
      setResetting(true);
      try {
        const res = await api.post<SimulationStatusData & { scope: DashboardResetScope }>(
          '/api/simulation/reset',
          { scope }
        );
        setStatus(res.data);
        setLatestPopup(null);
        setSecondsUntilNextTick(res.data.intervalSeconds || 86400);
        setSelectedIndustryId('all');
        if (scope === 'all') {
          refreshIndustries();
        }
        setResetSignal((s) => s + 1);
        setSimulationVersion((v) => v + 1);
        setResetModalOpen(false);
        notify(
          'success',
          label
            ? `${label} reset to default state.`
            : scope === 'all'
            ? 'All dashboards and simulation inputs restored to baseline.'
            : 'Dashboard reset completed.'
        );
      } catch (err) {
        notify('error', (err as Error).message);
      } finally {
        setResetting(false);
      }
    },
    [token, setSelectedIndustryId, refreshIndustries, notify]
  );

  const toggleRunning = useCallback(async () => {
    if (!token || !status) return;
    try {
      const nextRunning = !status.running;
      await api.put('/api/simulation/config', { running: nextRunning });
      setStatus((prev) => (prev ? { ...prev, running: nextRunning } : prev));
      if (nextRunning) {
        setSecondsUntilNextTick(status.intervalSeconds || 86400);
      }
      const cadenceDesc =
        status.cycleCadence === 'fast-daily-60s' ? '60s/day preview' : '24h per-day cycle';
      notify(
        'info',
        nextRunning
          ? `Simulation resumed (${cadenceDesc}).`
          : 'Per-day simulation cycle paused.'
      );
    } catch (err) {
      notify('error', (err as Error).message);
    }
  }, [token, status, notify]);

  const changeScenario = useCallback(
    async (mode: ScenarioMode) => {
      if (!token) return;
      try {
        await api.put('/api/simulation/config', { scenarioMode: mode });
        setStatus((prev) => (prev ? { ...prev, scenarioMode: mode } : prev));
        notify('info', `Simulation scenario switched to ${mode}.`);
      } catch (err) {
        notify('error', (err as Error).message);
      }
    },
    [token, notify]
  );

  const changeCycleCadence = useCallback(
    async (cadence: CycleCadence) => {
      if (!token) return;
      try {
        const res = await api.put<{ intervalSeconds: number; cycleCadence: CycleCadence }>(
          '/api/simulation/config',
          { cycleCadence: cadence }
        );
        const nextInterval = res.data.intervalSeconds || (cadence === 'per-day-24h' ? 86400 : 60);
        setStatus((prev) =>
          prev ? { ...prev, cycleCadence: cadence, intervalSeconds: nextInterval } : prev
        );
        setSecondsUntilNextTick(nextInterval);
        notify(
          'info',
          cadence === 'per-day-24h'
            ? 'Cycle cadence set to Per Day (24h / cycle).'
            : 'Cycle cadence set to Fast Demo (1 simulated day every 60s).'
        );
      } catch (err) {
        notify('error', (err as Error).message);
      }
    },
    [token, notify]
  );

  // Hydrate simulation status when user logs in
  useEffect(() => {
    if (!token) {
      setStatus(null);
      setLatestPopup(null);
      setResetModalOpen(false);
      return;
    }
    refreshStatus();
  }, [token, refreshStatus]);

  // 1-second countdown driving automatic per-day (86400s) or fast-daily (60s) calculation cycles while active
  useEffect(() => {
    if (!token || !status?.running) return;
    const resetVal = status.intervalSeconds || 86400;
    const timer = setInterval(() => {
      setSecondsUntilNextTick((prev) => {
        if (prev <= 1) {
          void triggerTickNow();
          return resetVal;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [token, status?.running, status?.intervalSeconds, triggerTickNow]);

  return (
    <SimulationContext.Provider
      value={{
        status,
        secondsUntilNextTick,
        simulationVersion,
        resetSignal,
        ticking,
        resetting,
        resetModalOpen,
        openResetModal: () => setResetModalOpen(true),
        closeResetModal: () => setResetModalOpen(false),
        latestPopup,
        dismissPopup: () => setLatestPopup(null),
        toggleRunning,
        changeScenario,
        changeCycleCadence,
        triggerTickNow,
        startLiveCalculation,
        resetDashboards,
      }}
    >
      {children}
    </SimulationContext.Provider>
  );
}

export function useSimulation(): SimulationContextValue {
  const ctx = useContext(SimulationContext);
  if (!ctx) throw new Error('useSimulation must be used within SimulationProvider');
  return ctx;
}
