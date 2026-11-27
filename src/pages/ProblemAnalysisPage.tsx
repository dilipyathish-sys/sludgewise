import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  ClipboardCheck,
  Droplets,
  Factory,
  FlaskConical,
  Scale,
  ShieldAlert,
  TrendingDown,
  Wrench,
  XCircle,
} from 'lucide-react';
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
import LiveCalculationPanel from '../components/LiveCalculationPanel';
import { KpiCard, LoadingSkeleton, PageHeader, SectionCard, StatusIndicator } from '../components/UI';
import { useAuth } from '../context/AuthContext';
import { useSimulation } from '../context/SimulationContext';
import { api } from '../services/api';

interface ProblemAnalysisData {
  scopeName: string;
  generationAnalysis: {
    totalWastewaterM3: number;
    totalSludgeKg: number;
    overallRateKgPerM3: number;
    avgSlurryMoisturePct: number;
    drySolidsEstimatedKg: number;
    recordCount: number;
    unitBreakdown: Array<{
      etpUnitCode: string;
      industryName: string;
      wastewaterM3: number;
      sludgeKg: number;
      rateKgPerM3: number;
      avgMoisturePct: number;
      sources: string;
      chemicals: string;
    }>;
  };
  characterisationAnalysis: {
    sampleCount: number;
    flaggedCount: number;
    avgMoisturePct: number;
    avgTotalSolidsPct: number;
    avgDensityKgM3: number;
    observedColours: string[];
    observedTextures: string[];
    observedOdours: string[];
    chemicalParameters: Array<{
      parameter: string;
      unit: string;
      avg: number;
      peak: number;
      range: string;
      limitText: string;
      exceedances: number;
    }>;
  };
  handlingDifficulties: {
    avgRawMoisturePct: number;
    avgFinalCakeMoisturePct: number;
    totalChemicalKg: number;
    totalProcCostInr: number;
    avgProcCostPerKg: number;
    estDisposalSpendInr: number;
    disposalRatePerKgInr: number;
    waterHaulingCostInr: number;
    storageUtilisationPct: number;
    totalStoredKg: number;
    totalCapacityKg: number;
    nearCapacityBaysCount: number;
    durationWarningBaysCount: number;
    maxStorageDays: number;
    leachateEvents: number;
    odourEvents: number;
    dryingBatchesCount: number;
  };
  complianceAnalysis: {
    totalRecords: number;
    verifiedCount: number;
    pendingCount: number;
    expiringSoonCount: number;
    inTransitShipmentsCount: number;
    pendingDisposalCount: number;
    durationBreachCount: number;
    avgPpePct: number;
    safetyIssuesCount: number;
  };
  volumeReductionAnalysis: {
    totalProcInputKg: number;
    totalProcOutputKg: number;
    massReducedKg: number;
    overallMassReductionPct: number;
    avgMoistureDropPts: number;
    avgVolumeReductionPct: number;
    netSavingsEstimateInr: number;
  };
  expectedOutcome: {
    gapsInCurrentPractice: Array<{
      id: string;
      area: string;
      severity: 'critical' | 'warning' | 'info';
      gapTitle: string;
      observedEvidence: string;
      riskImpact: string;
      recommendedAction: string;
    }>;
    systemComparison: Array<{
      id: string;
      name: string;
      category: string;
      achievableCakeMoisturePct: string;
      achievableMassReductionPct: string;
      technicalFeasibility: {
        score: number;
        summary: string;
        pros: string;
        cons: string;
      };
      costProfile: {
        score: number;
        capexTier: string;
        opexInrPerTonWet: string;
        summary: string;
      };
      environmentalCompliance: {
        score: number;
        odourControl: string;
        leachateControl: string;
        regulatoryFit: string;
      };
      plantFitNote: string;
    }>;
  };
}

const TOOLTIP_STYLE: React.CSSProperties = {
  backgroundColor: '#0F1D24',
  border: '1px solid #243B47',
  borderRadius: '6px',
  color: '#F1F4F6',
  fontSize: '12px',
  fontFamily: "'JetBrains Mono', monospace",
  padding: '8px 10px',
};

export default function ProblemAnalysisPage() {
  const { selectedIndustryId, notify } = useAuth();
  const { simulationVersion, resetSignal } = useSimulation();
  const hasLoadedRef = useRef(false);
  const [data, setData] = useState<ProblemAnalysisData | null>(null);
  const [loading, setLoading] = useState(true);

  // Interactive decision criteria weights for sludge handling system selection
  const [techWeight, setTechWeight] = useState(40);
  const [costWeight, setCostWeight] = useState(30);
  const [compWeight, setCompWeight] = useState(30);

  useEffect(() => {
    if (resetSignal > 0) {
      setTechWeight(40);
      setCostWeight(30);
      setCompWeight(30);
    }
  }, [resetSignal]);

  useEffect(() => {
    let active = true;
    if (!hasLoadedRef.current) setLoading(true);
    api
      .get<ProblemAnalysisData>(`/api/problem-analysis?industryId=${selectedIndustryId}`)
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
        <PageHeader
          title="Problem Analysis & System Selection"
          subtitle="Comprehensive ETP sludge generation, characterisation, handling bottlenecks, CPCB/KSPCB compliance gaps, and sludge handling system comparison."
        />
        <LoadingSkeleton rows={6} />
      </div>
    );
  }

  if (!data || !data.generationAnalysis || !data.expectedOutcome) return null;

  const {
    scopeName = 'All Facilities',
    generationAnalysis: rawGen,
    characterisationAnalysis: rawChar,
    handlingDifficulties: hd,
    complianceAnalysis: comp,
    volumeReductionAnalysis: vr,
    expectedOutcome: rawOutcome,
  } = data;

  const gen = {
    ...rawGen,
    unitBreakdown: Array.isArray(rawGen?.unitBreakdown) ? rawGen.unitBreakdown : [],
  };
  const char = {
    ...rawChar,
    observedColours: Array.isArray(rawChar?.observedColours) ? rawChar.observedColours : [],
    observedTextures: Array.isArray(rawChar?.observedTextures) ? rawChar.observedTextures : [],
    observedOdours: Array.isArray(rawChar?.observedOdours) ? rawChar.observedOdours : [],
    chemicalParameters: Array.isArray(rawChar?.chemicalParameters) ? rawChar.chemicalParameters : [],
  };
  const expectedOutcome = {
    gapsInCurrentPractice: Array.isArray(rawOutcome?.gapsInCurrentPractice) ? rawOutcome.gapsInCurrentPractice : [],
    systemComparison: Array.isArray(rawOutcome?.systemComparison) ? rawOutcome.systemComparison : [],
  };

  const totalWeight = Math.max(1, techWeight + costWeight + compWeight);

  const rankedSystems = expectedOutcome.systemComparison
    .map((sys) => {
      const weightedScore = Number(
        (
          (sys.technicalFeasibility.score * techWeight +
            sys.costProfile.score * costWeight +
            sys.environmentalCompliance.score * compWeight) /
          totalWeight
        ).toFixed(1)
      );
      return { ...sys, weightedScore };
    })
    .sort((a, b) => b.weightedScore - a.weightedScore);

  const topSystem = rankedSystems[0];

  const comparisonChartData = rankedSystems.map((s) => ({
    system: s.name.split('+')[1]?.trim() || s.name,
    Technical: s.technicalFeasibility.score,
    Cost: s.costProfile.score,
    Compliance: s.environmentalCompliance.score,
    Weighted: s.weightedScore,
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Problem Analysis & Sludge Handling System Selection"
        subtitle={`Engineering evaluation for ${scopeName} — quantifying sludge generated per m³ of wastewater, physical/chemical characteristics, handling bottlenecks, CPCB/KSPCB compliance gaps, volume reduction, and system feasibility.`}
        action={
          <Link
            to="/analytics"
            className="px-3.5 py-2 rounded-md border border-[#D8E1E6] bg-white hover:bg-[#F7F9FA] text-xs font-semibold text-[#17232B] inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <span>Export Reports</span>
            <ArrowUpRight className="w-3.5 h-3.5 text-[#0A7B74]" />
          </Link>
        }
      />

      {/* Top Synthesis Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          label="1. Sludge Intensity"
          value={gen.overallRateKgPerM3.toFixed(2)}
          unit="kg / m³"
          basis="Calculated"
          tone="teal"
          detail={`${gen.totalSludgeKg.toLocaleString()} kg across ${gen.totalWastewaterM3.toLocaleString()} m³ treated`}
        />
        <KpiCard
          label="2. Lab Flagged Samples"
          value={`${char.flaggedCount} / ${char.sampleCount}`}
          basis="Measured"
          tone={char.flaggedCount > 0 ? 'red' : 'teal'}
          detail={`Avg ${char.avgTotalSolidsPct}% TS · ${char.avgMoisturePct}% MC · ${char.avgDensityKgM3} kg/m³`}
        />
        <KpiCard
          label="3. Detected Practice Gaps"
          value={expectedOutcome.gapsInCurrentPractice.length}
          basis="Calculated"
          tone={expectedOutcome.gapsInCurrentPractice.some((g) => g.severity === 'critical') ? 'amber' : 'teal'}
          detail={`Bay util ${hd.storageUtilisationPct}% · Max age ${hd.maxStorageDays}d`}
        />
        <KpiCard
          label="4. Top Ranked System"
          value={`${topSystem?.weightedScore ?? 0}`}
          unit="/ 100"
          basis="Calculated"
          tone="teal"
          detail={topSystem?.name || 'Configured comparison matrix'}
        />
      </div>

      {/* Input Parameters & Start Live Calculation (Connected to 06ee2e14) */}
      <LiveCalculationPanel />

      {/* SECTION 1: SLUDGE GENERATION (kg/m³) */}
      <SectionCard
        title="1. Sludge Generation — Mass per m³ of Wastewater Treated"
        subtitle="How much wet sludge and dry solids are generated across each ETP unit per cubic metre of effluent treated"
        rightSlot={
          <Link to="/generation" className="text-xs font-semibold text-[#0A7B74] hover:underline inline-flex items-center gap-1">
            <Droplets className="w-3.5 h-3.5" />
            <span>Open Generation Logbook</span>
          </Link>
        }
      >
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-5 p-3.5 rounded-md bg-[#F7F9FA] border border-[#D8E1E6] text-xs">
          <div>
            <div className="text-[#52636D]">Total Wastewater Treated</div>
            <div className="font-mono-num text-base font-bold text-[#17232B] mt-0.5">
              {gen.totalWastewaterM3.toLocaleString()} m³
            </div>
          </div>
          <div>
            <div className="text-[#52636D]">Total Wet Sludge Generated</div>
            <div className="font-mono-num text-base font-bold text-[#17232B] mt-0.5">
              {gen.totalSludgeKg.toLocaleString()} kg
            </div>
          </div>
          <div>
            <div className="text-[#52636D]">Specific Generation Rate</div>
            <div className="font-mono-num text-base font-bold text-[#0A7B74] mt-0.5">
              {gen.overallRateKgPerM3.toFixed(2)} kg / m³
            </div>
          </div>
          <div>
            <div className="text-[#52636D]">Est. Dry Solids @ {gen.avgSlurryMoisturePct}% MC</div>
            <div className="font-mono-num text-base font-bold text-[#17232B] mt-0.5">
              {gen.drySolidsEstimatedKg.toLocaleString()} kg DS
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr>
                <th className="py-2 pr-3">ETP Unit & Industry</th>
                <th className="py-2 px-3">Sludge Source & Conditioning Chemicals</th>
                <th className="py-2 px-3 text-right">Wastewater (m³)</th>
                <th className="py-2 px-3 text-right">Wet Sludge (kg)</th>
                <th className="py-2 px-3 text-right">Avg Moisture (%)</th>
                <th className="py-2 pl-3 text-right">Rate (kg/m³)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6EDF1]">
              {gen.unitBreakdown.map((u) => (
                <tr key={`${u.industryName}-${u.etpUnitCode}`} className="hover:bg-[#F7F9FA]">
                  <td className="py-2.5 pr-3">
                    <div className="font-mono-num font-semibold text-[#17232B]">{u.etpUnitCode}</div>
                    <div className="text-[#52636D]">{u.industryName}</div>
                  </td>
                  <td className="py-2.5 px-3 max-w-[280px]">
                    <div className="text-[#17232B] truncate">{u.sources || 'ETP Clarifier'}</div>
                    <div className="text-[#52636D] truncate">{u.chemicals || '—'}</div>
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono-num">{u.wastewaterM3.toLocaleString()}</td>
                  <td className="py-2.5 px-3 text-right font-mono-num font-medium">{u.sludgeKg.toLocaleString()}</td>
                  <td className={`py-2.5 px-3 text-right font-mono-num ${u.avgMoisturePct > 95 ? 'text-amber-700 font-semibold' : ''}`}>
                    {u.avgMoisturePct.toFixed(1)}%
                  </td>
                  <td className="py-2.5 pl-3 text-right font-mono-num font-bold text-[#0A7B74]">
                    {u.rateKgPerM3.toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>

      {/* SECTION 2: SLUDGE CHARACTERISATION */}
      <SectionCard
        title="2. Sludge Characterisation — Physical & Chemical Profile"
        subtitle="Laboratory-measured physical properties and chemical pollutant loads compared against administrator-configured limits"
        rightSlot={
          <Link to="/characterisation" className="text-xs font-semibold text-[#0A7B74] hover:underline inline-flex items-center gap-1">
            <FlaskConical className="w-3.5 h-3.5" />
            <span>Open Lab Records</span>
          </Link>
        }
      >
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="p-4 rounded-md bg-[#F7F9FA] border border-[#D8E1E6] space-y-3 text-xs">
            <div className="font-semibold text-[#17232B] border-b border-[#E6EDF1] pb-2">
              Physical Characteristics ({char.sampleCount} Lab Samples)
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="text-[#52636D]">Avg Moisture Content</div>
                <div className="font-mono-num font-bold text-[#17232B] text-sm">{char.avgMoisturePct}%</div>
              </div>
              <div>
                <div className="text-[#52636D]">Avg Total Solids</div>
                <div className="font-mono-num font-bold text-[#0A7B74] text-sm">{char.avgTotalSolidsPct}%</div>
              </div>
              <div>
                <div className="text-[#52636D]">Bulk Density</div>
                <div className="font-mono-num font-bold text-[#17232B] text-sm">{char.avgDensityKgM3} kg/m³</div>
              </div>
              <div>
                <div className="text-[#52636D]">Flagged Samples</div>
                <div className={`font-mono-num font-bold text-sm ${char.flaggedCount > 0 ? 'text-red-700' : 'text-emerald-700'}`}>
                  {char.flaggedCount} flagged
                </div>
              </div>
            </div>
            <div className="space-y-1.5 pt-2 border-t border-[#E6EDF1]">
              <div>
                <span className="text-[#52636D]">Colour: </span>
                <span className="text-[#17232B] font-medium">{char.observedColours.join(' · ') || '—'}</span>
              </div>
              <div>
                <span className="text-[#52636D]">Texture: </span>
                <span className="text-[#17232B] font-medium">{char.observedTextures.join(' · ') || '—'}</span>
              </div>
              <div>
                <span className="text-[#52636D]">Odour: </span>
                <span className="text-[#17232B] font-medium">{char.observedOdours.join(' · ') || '—'}</span>
              </div>
            </div>
          </div>

          <div className="lg:col-span-2 overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr>
                  <th className="py-2 pr-3">Chemical Parameter</th>
                  <th className="py-2 px-3 text-right">Measured Avg</th>
                  <th className="py-2 px-3 text-right">Observed Range</th>
                  <th className="py-2 px-3 text-right">Configured Limit</th>
                  <th className="py-2 pl-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6EDF1]">
                {char.chemicalParameters.map((cp) => (
                  <tr key={cp.parameter} className="hover:bg-[#F7F9FA]">
                    <td className="py-2.5 pr-3 font-medium text-[#17232B]">
                      {cp.parameter} <span className="text-[#52636D] font-normal">({cp.unit})</span>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono-num font-semibold">{cp.avg}</td>
                    <td className="py-2.5 px-3 text-right font-mono-num text-[#52636D]">{cp.range}</td>
                    <td className="py-2.5 px-3 text-right font-mono-num">{cp.limitText}</td>
                    <td className="py-2.5 pl-3 text-right">
                      {cp.exceedances > 0 ? (
                        <StatusIndicator status={`${cp.exceedances} Exceeded`} />
                      ) : (
                        <StatusIndicator status="Within Limits" />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </SectionCard>

      {/* SECTION 3 & 4: HANDLING DIFFICULTIES & CPCB/KSPCB COMPLIANCE */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <SectionCard
          title="3. Handling Difficulties — Thickening, Dewatering, Drying & Costs"
          subtitle="Operational bottlenecks across mechanical treatment, odour/leachate containment, storage capacity, and disposal fees"
        >
          <div className="space-y-3 text-xs">
            <div className="p-3 rounded-md bg-[#F7F9FA] border border-[#D8E1E6]">
              <div className="flex items-center justify-between font-semibold text-[#17232B]">
                <span>Thickening & Mechanical Dewatering</span>
                <span className="font-mono-num text-[#0A7B74]">
                  {hd.avgRawMoisturePct}% → {hd.avgFinalCakeMoisturePct}% MC
                </span>
              </div>
              <p className="text-[#52636D] mt-1 leading-relaxed">
                High water fraction (95–98% slurry) demands continuous flocculant dosing ({hd.totalChemicalKg.toLocaleString()} kg polymer consumed), while residual oil & grease blinds filter press cloths and slows filtration cycles.
              </p>
            </div>

            <div className="p-3 rounded-md bg-[#F7F9FA] border border-[#D8E1E6]">
              <div className="flex items-center justify-between font-semibold text-[#17232B]">
                <span>Cake Drying Constraints</span>
                <span className="font-mono-num text-amber-700">
                  {hd.dryingBatchesCount} Drying Batch(es) Logged
                </span>
              </div>
              <p className="text-[#52636D] mt-1 leading-relaxed">
                Dewatered cake at ~{hd.avgFinalCakeMoisturePct}% moisture remains sticky and heavy; reaching &lt;30% solids for cement kiln co-processing requires thermal heat or covered solar beds constrained by monsoon humidity.
              </p>
            </div>

            <div className="p-3 rounded-md bg-[#F7F9FA] border border-[#D8E1E6]">
              <div className="flex items-center justify-between font-semibold text-[#17232B]">
                <span>Odour, Leachate & Storage Space Pressure</span>
                <span className="font-mono-num text-[#17232B]">
                  {hd.odourEvents} Odour · {hd.leachateEvents} Leachate · {hd.storageUtilisationPct}% Bay Fill
                </span>
              </div>
              <p className="text-[#52636D] mt-1 leading-relaxed">
                Sulphide and phenol degradation generates H₂S/mercaptan odour ({hd.odourEvents} Moderate/Severe logs) and acidic/organic leachate ({hd.leachateEvents} seepage alerts). {hd.nearCapacityBaysCount} bay(s) are near capacity ({hd.totalStoredKg.toLocaleString()} / {hd.totalCapacityKg.toLocaleString()} kg).
              </p>
            </div>

            <div className="p-3 rounded-md bg-[#F7F9FA] border border-[#D8E1E6]">
              <div className="flex items-center justify-between font-semibold text-[#17232B]">
                <span>High Handling, Transport & Disposal Cost</span>
                <span className="font-mono-num text-red-700">
                  ₹{(hd.totalProcCostInr + hd.estDisposalSpendInr).toLocaleString()} Total
                </span>
              </div>
              <p className="text-[#52636D] mt-1 leading-relaxed">
                Processing operations cost ₹{hd.totalProcCostInr.toLocaleString()} (₹{hd.avgProcCostPerKg}/kg feed), and TSDF disposal at ₹{hd.disposalRatePerKgInr}/kg totals ₹{hd.estDisposalSpendInr.toLocaleString()} — of which ~₹{hd.waterHaulingCostInr.toLocaleString()} pays to haul & landfill trapped moisture.
              </p>
            </div>
          </div>
        </SectionCard>

        <SectionCard
          title="4. Compliance & Regulatory Issues (CPCB / KSPCB Rules)"
          subtitle="Evaluation against Hazardous & Other Wastes (Management and Transboundary Movement) Rules, 2016"
          rightSlot={
            <Link to="/compliance" className="text-xs font-semibold text-[#0A7B74] hover:underline inline-flex items-center gap-1">
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>Compliance Registry</span>
            </Link>
          }
        >
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-3 p-3 rounded-md bg-[#F7F9FA] border border-[#D8E1E6]">
              <div>
                <div className="text-[#52636D]">Verified Authorisations</div>
                <div className="font-mono-num text-base font-bold text-[#0A7B74]">
                  {comp.verifiedCount} / {comp.totalRecords}
                </div>
              </div>
              <div>
                <div className="text-[#52636D]">90-Day Storage Risk Bays</div>
                <div className={`font-mono-num text-base font-bold ${comp.durationBreachCount > 0 ? 'text-red-700' : 'text-emerald-700'}`}>
                  {comp.durationBreachCount} bay(s) (max {hd.maxStorageDays}d)
                </div>
              </div>
              <div>
                <div className="text-[#52636D]">Pending Form-10 / Disposal Certs</div>
                <div className="font-mono-num text-base font-bold text-[#17232B]">
                  {comp.inTransitShipmentsCount} transit · {comp.pendingDisposalCount} unverified
                </div>
              </div>
              <div>
                <div className="text-[#52636D]">EHS PPE & Containment Rate</div>
                <div className="font-mono-num text-base font-bold text-[#17232B]">
                  {comp.avgPpePct}% PPE · {comp.safetyIssuesCount} defect(s)
                </div>
              </div>
            </div>

            <div className="divide-y divide-[#E6EDF1] border border-[#D8E1E6] rounded-md px-3.5">
              <div className="py-2.5">
                <p className="font-semibold text-[#17232B]">Rule 8 — 90-Day Maximum On-Site Storage Limit</p>
                <p className="text-[#52636D] mt-0.5">
                  Occupiers cannot store Schedule-I/II hazardous ETP sludge beyond 90 days without prior SPCB extension; requires covered, impervious roofed bays with leachate collection sumps.
                </p>
              </div>
              <div className="py-2.5">
                <p className="font-semibold text-[#17232B]">Rule 18 & 19 — Form-10 Manifest & GPS Chain-of-Custody</p>
                <p className="text-[#52636D] mt-0.5">
                  Every off-site sludge movement requires authorised hazardous-waste transporters, signed 7-copy Form-10 manifests, and verified TSDF/cement kiln disposal certificates.
                </p>
              </div>
              <div className="py-2.5">
                <p className="font-semibold text-[#17232B]">CTO / Form-4 Annual Return & Chemical Thresholds</p>
                <p className="text-[#52636D] mt-0.5">
                  {comp.expiringSoonCount} record(s) expiring within 30 days and {comp.pendingCount} pending verification. Heavy metals, COD, phenols, and leachate pH must stay within SPCB CTO conditions.
                </p>
              </div>
            </div>
          </div>
        </SectionCard>
      </div>

      {/* SECTION 5: VOLUME REDUCTION & SAFER HANDLING */}
      <SectionCard
        title="5. Volume Reduction & Safer Handling Pathways"
        subtitle="Measured plant performance paired with engineering controls to cut volume, eliminate leachate/odour, and protect operators"
        rightSlot={
          <Link to="/volume-reduction" className="text-xs font-semibold text-[#0A7B74] hover:underline inline-flex items-center gap-1">
            <TrendingDown className="w-3.5 h-3.5" />
            <span>Volume Reduction Module</span>
          </Link>
        }
      >
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-5 p-3.5 rounded-md bg-[#F7F9FA] border border-[#D8E1E6] text-xs">
          <div>
            <div className="text-[#52636D]">Processed Input → Cake</div>
            <div className="font-mono-num font-bold text-[#17232B] mt-0.5">
              {vr.totalProcInputKg.toLocaleString()} → {vr.totalProcOutputKg.toLocaleString()} kg
            </div>
          </div>
          <div>
            <div className="text-[#52636D]">Overall Mass Reduction</div>
            <div className="font-mono-num font-bold text-[#0A7B74] mt-0.5">
              {vr.overallMassReductionPct}% ({vr.massReducedKg.toLocaleString()} kg)
            </div>
          </div>
          <div>
            <div className="text-[#52636D]">Avg Moisture Drop · Est. Volume Cut</div>
            <div className="font-mono-num font-bold text-[#17232B] mt-0.5">
              -{vr.avgMoistureDropPts} pts · {vr.avgVolumeReductionPct}% vol
            </div>
          </div>
          <div>
            <div className="text-[#52636D]">Net Avoided Disposal Savings</div>
            <div className="font-mono-num font-bold text-[#0A7B74] mt-0.5">
              ₹{vr.netSavingsEstimateInr.toLocaleString()}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          <div className="p-3.5 rounded-md border border-[#D8E1E6] bg-white space-y-1.5">
            <div className="font-semibold text-[#17232B] flex items-center gap-1.5">
              <Wrench className="w-3.5 h-3.5 text-[#0A7B74]" />
              <span>1. Pre-Thickening & Jar-Tested Conditioning</span>
            </div>
            <p className="text-[#52636D] leading-relaxed">
              Gravity thickening from ~96–98% to ~92% moisture halves hydraulic volume before dewatering; matched cationic polymer + lime/alum dosing improves cake release.
            </p>
          </div>
          <div className="p-3.5 rounded-md border border-[#D8E1E6] bg-white space-y-1.5">
            <div className="font-semibold text-[#17232B] flex items-center gap-1.5">
              <TrendingDown className="w-3.5 h-3.5 text-[#0A7B74]" />
              <span>2. High-Pressure Membrane / Centrifuge Dewatering</span>
            </div>
            <p className="text-[#52636D] leading-relaxed">
              Membrane squeeze cycles achieve 32–40% dry solids (60–68% moisture), shrinking sludge mass by 85–90% and stopping free-water dripping during transport.
            </p>
          </div>
          <div className="p-3.5 rounded-md border border-[#D8E1E6] bg-white space-y-1.5">
            <div className="font-semibold text-[#17232B] flex items-center gap-1.5">
              <Factory className="w-3.5 h-3.5 text-[#0A7B74]" />
              <span>3. Indirect Thermal / Solar Cake Drying</span>
            </div>
            <p className="text-[#52636D] leading-relaxed">
              Post-drying to 20–30% moisture cuts final TSDF weight by another ~55% and qualifies high-calorific cake for cement kiln co-processing.
            </p>
          </div>
          <div className="p-3.5 rounded-md border border-[#D8E1E6] bg-white space-y-1.5">
            <div className="font-semibold text-[#17232B] flex items-center gap-1.5">
              <ClipboardCheck className="w-3.5 h-3.5 text-[#0A7B74]" />
              <span>4. Safer Closed-Loop Containment & PPE</span>
            </div>
            <p className="text-[#52636D] leading-relaxed">
              Enclosed screw conveyors, HDPE-lined bays with leachate return sumps to ETP equalization, activated-carbon H₂S scrubbers, and chemical respirators protect workers.
            </p>
          </div>
        </div>
      </SectionCard>

      {/* SECTION 6A: EXPECTED OUTCOME — GAPS IN CURRENT PRACTICE */}
      <SectionCard
        title="6A. Expected Outcome — Detected Gaps in Current Practice"
        subtitle="Automatically diagnosed operational, characterisation, storage, and regulatory gaps from live plant data"
      >
        <div className="divide-y divide-[#E6EDF1]">
          {expectedOutcome.gapsInCurrentPractice.map((gap) => (
            <div key={gap.id} className="py-3.5 first:pt-0 last:pb-0 grid grid-cols-1 lg:grid-cols-12 gap-3 text-xs items-start">
              <div className="lg:col-span-4 flex items-start gap-2">
                {gap.severity === 'critical' ? (
                  <XCircle className="w-4 h-4 text-red-600 mt-0.5 shrink-0" />
                ) : gap.severity === 'warning' ? (
                  <AlertTriangle className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 text-[#0A7B74] mt-0.5 shrink-0" />
                )}
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[#52636D]">
                    {gap.area}
                  </div>
                  <div className="font-semibold text-[#17232B] mt-0.5">{gap.gapTitle}</div>
                </div>
              </div>
              <div className="lg:col-span-4 text-[#52636D]">
                <span className="font-semibold text-[#17232B]">Observed Evidence: </span>
                {gap.observedEvidence}
                <div className="mt-1">
                  <span className="font-semibold text-[#17232B]">Impact: </span>
                  {gap.riskImpact}
                </div>
              </div>
              <div className="lg:col-span-4 p-2.5 rounded-md bg-[#F7F9FA] border border-[#D8E1E6] text-[#17232B]">
                <span className="font-semibold text-[#0A7B74]">Remediation: </span>
                {gap.recommendedAction}
              </div>
            </div>
          ))}
        </div>
      </SectionCard>

      {/* SECTION 6B: EXPECTED OUTCOME — SLUDGE HANDLING SYSTEM SELECTION MATRIX */}
      <SectionCard
        title="6B. Expected Outcome — Criteria for Choosing a Suitable Sludge Handling System"
        subtitle="Compare alternative sludge handling architectures on Technical Feasibility, Cost, and Environmental Compliance with live priority weighting"
        rightSlot={
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0A7B74]">
            <Scale className="w-4 h-4" />
            <span>Recommended: {topSystem?.name}</span>
          </div>
        }
      >
        {/* Interactive Criteria Weight Controls */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 p-4 rounded-md bg-[#F7F9FA] border border-[#D8E1E6] mb-5 text-xs">
          <div>
            <div className="flex justify-between font-medium text-[#17232B] mb-1">
              <span>Technical Feasibility Weight</span>
              <span className="font-mono-num text-[#0A7B74] font-bold">
                {Math.round((techWeight / totalWeight) * 100)}%
              </span>
            </div>
            <input
              type="range"
              min="10"
              max="80"
              value={techWeight}
              onChange={(e) => setTechWeight(Number(e.target.value))}
              className="w-full accent-[#0A7B74]"
            />
          </div>
          <div>
            <div className="flex justify-between font-medium text-[#17232B] mb-1">
              <span>CAPEX & OPEX Cost Weight</span>
              <span className="font-mono-num text-[#0A7B74] font-bold">
                {Math.round((costWeight / totalWeight) * 100)}%
              </span>
            </div>
            <input
              type="range"
              min="10"
              max="80"
              value={costWeight}
              onChange={(e) => setCostWeight(Number(e.target.value))}
              className="w-full accent-[#0A7B74]"
            />
          </div>
          <div>
            <div className="flex justify-between font-medium text-[#17232B] mb-1">
              <span>Environmental Compliance Weight</span>
              <span className="font-mono-num text-[#0A7B74] font-bold">
                {Math.round((compWeight / totalWeight) * 100)}%
              </span>
            </div>
            <input
              type="range"
              min="10"
              max="80"
              value={compWeight}
              onChange={(e) => setCompWeight(Number(e.target.value))}
              className="w-full accent-[#0A7B74]"
            />
          </div>
        </div>

        {/* Visual Score Bar Comparison */}
        <div className="h-64 w-full mb-6">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={comparisonChartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E6EDF1" />
              <XAxis dataKey="system" tick={{ fontSize: 11, fill: '#52636D' }} />
              <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#52636D' }} />
              <Tooltip contentStyle={TOOLTIP_STYLE} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="Technical" name="Technical Feasibility" fill="#0A7B74" radius={[3, 3, 0, 0]} />
              <Bar dataKey="Cost" name="Cost Efficiency" fill="#334854" radius={[3, 3, 0, 0]} />
              <Bar dataKey="Compliance" name="Environmental Compliance" fill="#149B92" radius={[3, 3, 0, 0]} />
              <Bar dataKey="Weighted" name="Weighted Fit Score" fill="#D97706" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Detailed Comparison Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr>
                <th className="py-2.5 pr-3">Sludge Handling System</th>
                <th className="py-2.5 px-3">Technical Feasibility</th>
                <th className="py-2.5 px-3">Cost (CAPEX & OPEX)</th>
                <th className="py-2.5 px-3">Environmental Compliance</th>
                <th className="py-2.5 pl-3 text-right">Weighted Score</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6EDF1]">
              {rankedSystems.map((sys, idx) => (
                <tr key={sys.id} className={`align-top ${idx === 0 ? 'bg-[#E1F2EF]/35' : 'hover:bg-[#F7F9FA]'}`}>
                  <td className="py-3.5 pr-3 max-w-[240px]">
                    <div className="font-semibold text-[#17232B]">
                      {idx === 0 ? `Rank #1 · ${sys.name}` : `Rank #${idx + 1} · ${sys.name}`}
                    </div>
                    <div className="text-[#0A7B74] font-medium mt-0.5">{sys.category}</div>
                    <div className="mt-1 font-mono-num text-[#52636D]">
                      Cake MC: {sys.achievableCakeMoisturePct} · Mass Cut: {sys.achievableMassReductionPct}
                    </div>
                    <div className="mt-1.5 text-[11px] text-[#17232B] bg-white/80 p-2 rounded border border-[#D8E1E6]">
                      <span className="font-semibold">Plant Fit: </span>
                      {sys.plantFitNote}
                    </div>
                  </td>
                  <td className="py-3.5 px-3 max-w-[230px]">
                    <div className="font-mono-num font-bold text-[#17232B]">
                      Score: {sys.technicalFeasibility.score} / 100
                    </div>
                    <p className="text-[#52636D] mt-1">{sys.technicalFeasibility.summary}</p>
                    <p className="text-[11px] text-emerald-700 mt-1">+ {sys.technicalFeasibility.pros}</p>
                    <p className="text-[11px] text-amber-700 mt-0.5">− {sys.technicalFeasibility.cons}</p>
                  </td>
                  <td className="py-3.5 px-3 max-w-[210px]">
                    <div className="font-mono-num font-bold text-[#17232B]">
                      Score: {sys.costProfile.score} / 100
                    </div>
                    <div className="text-[#17232B] font-medium mt-1">{sys.costProfile.capexTier}</div>
                    <div className="font-mono-num text-[#0A7B74] font-semibold">
                      {sys.costProfile.opexInrPerTonWet}
                    </div>
                    <p className="text-[#52636D] mt-1">{sys.costProfile.summary}</p>
                  </td>
                  <td className="py-3.5 px-3 max-w-[220px]">
                    <div className="font-mono-num font-bold text-[#17232B]">
                      Score: {sys.environmentalCompliance.score} / 100
                    </div>
                    <p className="text-[#52636D] mt-1">
                      <span className="font-medium text-[#17232B]">Odour: </span>
                      {sys.environmentalCompliance.odourControl}
                    </p>
                    <p className="text-[#52636D] mt-0.5">
                      <span className="font-medium text-[#17232B]">Leachate: </span>
                      {sys.environmentalCompliance.leachateControl}
                    </p>
                    <p className="text-[#52636D] mt-0.5">{sys.environmentalCompliance.regulatoryFit}</p>
                  </td>
                  <td className="py-3.5 pl-3 text-right">
                    <span className={`font-mono-num text-lg font-bold ${idx === 0 ? 'text-[#0A7B74]' : 'text-[#17232B]'}`}>
                      {sys.weightedScore}
                    </span>
                    <div className="text-[10px] text-[#52636D] font-mono-num">/ 100</div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>
    </div>
  );
}
