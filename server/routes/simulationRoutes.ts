import { Router } from 'express';
import { db, resetDatabaseScope, type DashboardResetScope } from '../db/repository.ts';
import {
  authenticateToken,
  writeAuditLog,
  type AuthenticatedRequest,
} from '../middleware/auth.ts';
import {
  calculateDaysBetween,
  calculateProcessingMetrics,
  calculateSludgeGenerationRate,
  calculateStorageUtilisation,
  round2,
} from '../utils/calculations.ts';
import {
  compareDatasets,
  fetchExistingRows,
  type CompareDataset,
} from './datasheetRoutes.ts';

const router = Router();
router.use(authenticateToken);

export type ScenarioMode =
  | 'Steady ETP Operations'
  | 'Peak Dyeing Surge'
  | 'High-Solids Dewatering'
  | 'Compliance Stress Test';

export type CycleCadence = 'per-day-24h' | 'fast-daily-60s';

export interface SimulationFrame {
  tickNumber: number;
  simulatedDay: number;
  simulatedDate: string;
  cycleCadence: CycleCadence;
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
  temperatureC: number;
  toxicityIndex: number;
  oilAndGreaseMgKg: number;
  phenolMgKg: number;
  sulphideMgKg: number;
  chromiumMgKg: number;
  leadMgKg: number;
  flaggedParameters: string[];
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

const DEFAULT_INPUT_PARAMETERS: SimulationInputParameters = {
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

function clamp(val: unknown, min: number, max: number, fallback: number): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return round2(Math.min(max, Math.max(min, num)));
}

function sanitizeInputParameters(
  raw: Partial<SimulationInputParameters> | undefined,
  current: SimulationInputParameters
): SimulationInputParameters {
  if (!raw) return current;
  const initialMoisturePct = clamp(raw.initialMoisturePct, 75, 99, current.initialMoisturePct);
  const targetCakeMoisturePct = Math.min(
    initialMoisturePct - 2,
    clamp(raw.targetCakeMoisturePct, 30, 90, current.targetCakeMoisturePct)
  );
  return {
    wastewaterFlowM3: clamp(raw.wastewaterFlowM3, 10, 10000, current.wastewaterFlowM3),
    sludgeGenerationFactorKgM3: clamp(
      raw.sludgeGenerationFactorKgM3,
      0.5,
      100,
      current.sludgeGenerationFactorKgM3
    ),
    initialMoisturePct,
    targetCakeMoisturePct: round2(Math.max(30, targetCakeMoisturePct)),
    chemicalDoseKgPerTon: clamp(raw.chemicalDoseKgPerTon, 0.1, 25, current.chemicalDoseKgPerTon),
    treatmentCostRateInrPerKg: clamp(
      raw.treatmentCostRateInrPerKg,
      0.1,
      50,
      current.treatmentCostRateInrPerKg
    ),
    autoDispatchThresholdPct: clamp(
      raw.autoDispatchThresholdPct,
      50,
      99,
      current.autoDispatchThresholdPct
    ),
    sludgeTempC: clamp(raw.sludgeTempC, 15, 85, current.sludgeTempC),
    toxicityIndex: clamp(raw.toxicityIndex, 0, 100, current.toxicityIndex),
    feedPh: clamp(raw.feedPh, 2, 13, current.feedPh),
    feedCodMgL: clamp(raw.feedCodMgL, 100, 10000, current.feedCodMgL),
    useCustomInputs:
      typeof raw.useCustomInputs === 'boolean' ? raw.useCustomInputs : current.useCustomInputs,
    targetIndustryId:
      typeof raw.targetIndustryId === 'string' && raw.targetIndustryId.trim()
        ? raw.targetIndustryId.trim()
        : current.targetIndustryId || 'auto',
  };
}

const LINKED_SIMULATION_URL = 'https://ai.studio/apps/06ee2e14-6b5b-443d-8ccd-dd121b0aa864';
const LINKED_APP_ID = '06ee2e14-6b5b-443d-8ccd-dd121b0aa864';

const simState: {
  running: boolean;
  intervalSeconds: number;
  cycleCadence: CycleCadence;
  scenarioMode: ScenarioMode;
  tickCount: number;
  lastTickAt: string | null;
  frames: SimulationFrame[];
  inputParameters: SimulationInputParameters;
} = {
  running: false,
  intervalSeconds: 86400,
  cycleCadence: 'per-day-24h',
  scenarioMode: 'Steady ETP Operations',
  tickCount: 0,
  lastTickAt: null,
  frames: [],
  inputParameters: { ...DEFAULT_INPUT_PARAMETERS },
};

function getSimulatedDateIso(dayOffset: number): { dateOnly: string; fullIso: string } {
  const base = new Date();
  base.setUTCHours(12, 0, 0, 0);
  base.setUTCDate(base.getUTCDate() + dayOffset);
  const fullIso = base.toISOString();
  return { dateOnly: fullIso.slice(0, 10), fullIso };
}

function jitter(base: number, spread: number): number {
  return round2(base + (Math.random() * 2 - 1) * spread);
}

async function runSimulationCycle(
  actor?: AuthenticatedRequest['user'],
  exactInputs = false
): Promise<{
  frame: SimulationFrame;
  notification: Record<string, unknown>;
}> {
  const [industries, units, bays, settings] = await Promise.all([
    db.industries.find(),
    db.etpUnits.find(),
    db.storageRecords.find(),
    db.systemSettings.findOne({ key: 'default' }),
  ]);

  const idx = simState.tickCount;
  const targetIndId = simState.inputParameters.targetIndustryId;
  let industry =
    targetIndId && targetIndId !== 'auto' && targetIndId !== 'all'
      ? industries.find((i) => i._id === targetIndId)
      : undefined;
  let unit = industry
    ? units.find((u) => u.industryId === industry!._id) || units[0]
    : units[idx % Math.max(1, units.length)];
  if (!industry) {
    industry = industries.find((i) => i._id === unit?.industryId) || industries[0];
  }

  if (!industry || !unit) {
    throw new Error('Cannot run simulation tick without configured industries and ETP units.');
  }

  simState.tickCount += 1;
  const tickNumber = simState.tickCount;
  const simulatedDay = tickNumber;
  const { dateOnly: simulatedDate, fullIso: simIso } = getSimulatedDateIso(simulatedDay);
  const nowIso = new Date().toISOString();
  const mode = simState.scenarioMode;
  const params = simState.inputParameters;

  // Scenario-driven or user-configured daily (24h) input parameters
  let wastewaterFlowM3: number;
  let sludgeGeneratedKg: number;
  let moisturePct: number;

  if (params.useCustomInputs || exactInputs) {
    wastewaterFlowM3 = exactInputs
      ? params.wastewaterFlowM3
      : Math.max(10, jitter(params.wastewaterFlowM3, params.wastewaterFlowM3 * 0.02));
    const factor = exactInputs
      ? params.sludgeGenerationFactorKgM3
      : Math.max(0.5, jitter(params.sludgeGenerationFactorKgM3, params.sludgeGenerationFactorKgM3 * 0.02));
    sludgeGeneratedKg = Math.max(10, round2(wastewaterFlowM3 * factor));
    moisturePct = exactInputs
      ? params.initialMoisturePct
      : Math.min(99, Math.max(75, jitter(params.initialMoisturePct, 0.25)));
  } else {
    const wwBase =
      mode === 'Peak Dyeing Surge' ? 460 : mode === 'High-Solids Dewatering' ? 390 : 340;
    wastewaterFlowM3 = Math.max(80, jitter(wwBase, 35));
    const sludgeMultiplier =
      mode === 'Peak Dyeing Surge' ? 11.4 : mode === 'Compliance Stress Test' ? 10.6 : 9.1;
    sludgeGeneratedKg = Math.max(500, round2(wastewaterFlowM3 * jitter(sludgeMultiplier, 0.8)));
    moisturePct = Math.min(
      98.5,
      Math.max(
        91.0,
        mode === 'High-Solids Dewatering' ? jitter(94.1, 0.6) : jitter(96.6, 0.9)
      )
    );
  }
  const { rate, status: rateStatus } = calculateSludgeGenerationRate(sludgeGeneratedKg, wastewaterFlowM3);

  // 1. Update / log daily Sludge Generation record (1 cycle = 1 operational day)
  await db.sludgeRecords.create({
    industryId: industry._id,
    industryName: industry.name,
    etpUnitId: unit._id,
    etpUnitCode: unit.unitCode,
    recordedAt: simIso,
    wastewaterTreatedM3: wastewaterFlowM3,
    sludgeGeneratedKg,
    moistureContentPct: moisturePct,
    generationSource: `Daily Simulation (${mode})`,
    treatmentChemicalsUsed:
      mode === 'High-Solids Dewatering'
        ? 'High-MW Cationic Polymer + PAC'
        : 'Hydrated Lime, PAC, Anionic Polyelectrolyte',
    operatorRemarks: `Daily simulation cycle Day #${simulatedDay} (${simulatedDate} · ${LINKED_APP_ID.slice(0, 8)})`,
    generationRateKgPerM3: rate,
    rateCalculationStatus: rateStatus,
    recordedBy: 'Simulation Bridge',
  });

  // 2. Characterisation telemetry (physical temperature, toxicity + chemical profile)
  const pH =
    params.useCustomInputs || exactInputs
      ? exactInputs
        ? params.feedPh
        : Math.min(13, Math.max(2, jitter(params.feedPh, 0.2)))
      : mode === 'Compliance Stress Test'
      ? jitter(5.1, 0.4)
      : jitter(7.3, 0.5);
  const codMgL =
    params.useCustomInputs || exactInputs
      ? exactInputs
        ? params.feedCodMgL
        : Math.max(100, jitter(params.feedCodMgL, 90))
      : mode === 'Compliance Stress Test'
      ? jitter(2950, 260)
      : jitter(1780, 210);
  const temperatureC =
    params.useCustomInputs || exactInputs
      ? exactInputs
        ? params.sludgeTempC
        : Math.min(85, Math.max(15, jitter(params.sludgeTempC, 1.2)))
      : mode === 'Peak Dyeing Surge'
      ? jitter(44.5, 2.5)
      : mode === 'Compliance Stress Test'
      ? jitter(41.0, 2.0)
      : jitter(33.8, 1.8);
  const toxicityIndex =
    params.useCustomInputs || exactInputs
      ? exactInputs
        ? params.toxicityIndex
        : Math.min(100, Math.max(0, jitter(params.toxicityIndex, 3)))
      : mode === 'Compliance Stress Test'
      ? jitter(78, 6)
      : mode === 'Peak Dyeing Surge'
      ? jitter(58, 5)
      : jitter(38, 4);

  const oilAndGreaseMgKg = mode === 'Compliance Stress Test' ? jitter(5450, 320) : jitter(3100, 350);
  const phenolMgKg = mode === 'Compliance Stress Test' ? jitter(62, 8) : jitter(26, 6);
  const sulphideMgKg = mode === 'Compliance Stress Test' ? jitter(148, 15) : jitter(72, 12);
  const chromiumMgKg = round2(110 + toxicityIndex * 4.2);
  const leadMgKg = round2(28 + toxicityIndex * 1.4);
  const totalSolidsPct = round2(100 - moisturePct);

  const limits = settings?.characterisationLimits;
  const flagged: string[] = [];
  if (limits) {
    if (limits.pH.min !== undefined && pH < limits.pH.min) flagged.push(`pH (${pH} < ${limits.pH.min})`);
    if (limits.pH.max !== undefined && pH > limits.pH.max) flagged.push(`pH (${pH} > ${limits.pH.max})`);
    if (limits.codMgL.max !== undefined && codMgL > limits.codMgL.max)
      flagged.push(`COD (${codMgL} > ${limits.codMgL.max})`);
    if (limits.oilAndGreaseMgKg.max !== undefined && oilAndGreaseMgKg > limits.oilAndGreaseMgKg.max)
      flagged.push(`O&G (${oilAndGreaseMgKg} > ${limits.oilAndGreaseMgKg.max})`);
    if (limits.phenolMgKg.max !== undefined && phenolMgKg > limits.phenolMgKg.max)
      flagged.push(`Phenol (${phenolMgKg} > ${limits.phenolMgKg.max})`);
    if (limits.sulphideMgKg.max !== undefined && sulphideMgKg > limits.sulphideMgKg.max)
      flagged.push(`Sulphide (${sulphideMgKg} > ${limits.sulphideMgKg.max})`);
    if (limits.chromiumMgKg?.max !== undefined && chromiumMgKg > limits.chromiumMgKg.max)
      flagged.push(`Chromium (${chromiumMgKg} > ${limits.chromiumMgKg.max})`);
  }

  const labSampleId = `SIM-LAB-D${String(simulatedDay).padStart(3, '0')}`;
  await db.characterisationRecords.create({
    sampleId: labSampleId,
    industryId: industry._id,
    industryName: industry.name,
    etpUnitCode: unit.unitCode,
    sampleDate: simulatedDate,
    laboratoryName: 'Inline ETP Sensor + Lab Bridge',
    moistureContentPct: moisturePct,
    totalSolidsPct,
    solidsCalculationBasis: 'Measured Lab Value',
    sludgeDensityKgM3: round2(1000 + totalSolidsPct * 3.5),
    colour: mode === 'Peak Dyeing Surge' ? 'Deep Indigo-Slate' : 'Dark Grey-Brown',
    texture: 'Thickened Slurry',
    odour: sulphideMgKg > 120 ? 'Pungent Sulphide' : 'Mild Organic',
    pH,
    codMgL,
    oilAndGreaseMgKg,
    phenolMgKg,
    sulphideMgKg,
    heavyMetals: { chromiumMgKg, leadMgKg },
    flaggedParameters: flagged,
    attentionRequired: flagged.length > 0,
    recordedBy: 'Simulation Bridge',
  });

  // 3. Processing & Volume Reduction batch
  const finalCakeMoisturePct =
    params.useCustomInputs || exactInputs
      ? exactInputs
        ? params.targetCakeMoisturePct
        : Math.min(moisturePct - 2, Math.max(30, jitter(params.targetCakeMoisturePct, 0.5)))
      : mode === 'High-Solids Dewatering'
      ? jitter(62.5, 1.5)
      : jitter(68.5, 1.8);
  const dewateredOutputKg = round2(
    sludgeGeneratedKg * ((100 - moisturePct) / Math.max(10, 100 - finalCakeMoisturePct))
  );
  const costRate = params.useCustomInputs || exactInputs ? params.treatmentCostRateInrPerKg : jitter(1.18, 0.12);
  const chemDosePerKg = params.useCustomInputs || exactInputs ? params.chemicalDoseKgPerTon / 1000 : 0.0022;
  const opCost = round2(sludgeGeneratedKg * costRate);
  const procMetrics = calculateProcessingMetrics({
    inputSludgeKg: sludgeGeneratedKg,
    outputSludgeKg: dewateredOutputKg,
    initialMoisturePct: moisturePct,
    finalMoisturePct: finalCakeMoisturePct,
    operationalCostInr: opCost,
  });

  await db.processingRecords.create({
    batchId: `SIM-PRC-D${String(simulatedDay).padStart(3, '0')}`,
    industryId: industry._id,
    industryName: industry.name,
    etpUnitCode: unit.unitCode,
    processStage: mode === 'High-Solids Dewatering' ? 'Sludge Drying' : 'Sludge Dewatering',
    processedAt: simIso,
    inputSludgeKg: sludgeGeneratedKg,
    outputSludgeKg: dewateredOutputKg,
    initialMoisturePct: moisturePct,
    finalMoisturePct: finalCakeMoisturePct,
    equipmentUsed: 'Simulated Filter Press + Centrifuge Train',
    chemicalConsumptionKg: round2(sludgeGeneratedKg * chemDosePerKg),
    chemicalName: 'Cationic Flocculant',
    processingTimeHours: 24.0,
    operationalCostInr: opCost,
    operatorName: 'Simulation Bridge',
    ...procMetrics,
  });

  // 4. Storage Management update + auto-dispatch Transportation & Disposal when bay approaches capacity
  const targetBay = bays.find((b) => b.industryId === industry._id) || bays[0];
  let storageBayCode = 'STOR-BAY-01';
  let storageUtilisationPct = 0;
  let dispatchedManifest: string | undefined;
  let disposalRefNo: string | undefined;

  if (targetBay) {
    storageBayCode = targetBay.bayCode;
    let nextQty = round2(targetBay.currentQuantityKg + dewateredOutputKg);
    let nextUtil = calculateStorageUtilisation(nextQty, targetBay.capacityKg);

    const dispatchTrigger = params.useCustomInputs || exactInputs ? params.autoDispatchThresholdPct : 88;
    if (nextUtil >= dispatchTrigger) {
      const dispatchQty = round2(Math.min(nextQty, 3500));
      nextQty = round2(Math.max(0, nextQty - dispatchQty));
      nextUtil = calculateStorageUtilisation(nextQty, targetBay.capacityKg);
      dispatchedManifest = `FORM10-D${String(simulatedDay).padStart(3, '0')}`;
      disposalRefNo = `DISP-SIM-D${String(simulatedDay).padStart(3, '0')}`;

      const tr = await db.transportationRecords.create({
        manifestNumber: dispatchedManifest,
        industryId: industry._id,
        industryName: industry.name,
        storageBayCode: targetBay.bayCode,
        vehicleRegistration: 'KA-01-SIM-4092',
        transporterName: 'GreenHaul HazWaste Logistics Pvt Ltd',
        transporterAuthNo: 'KSPCB/TRANS/2025/092',
        driverName: 'Automated Dispatch',
        driverPhone: '+91 98450 22194',
        dispatchDateTime: simIso,
        sludgeQuantityKg: dispatchQty,
        destinationFacility: 'Dabaspet TSDF Secured Landfill (Ramky Enviro)',
        shipmentStatus: 'Delivered',
        deliveryConfirmedAt: simIso,
        deliveryRemarks: `Auto-dispatched on Day #${simulatedDay} (${simulatedDate}) when ${targetBay.bayCode} reached capacity threshold.`,
        recordedBy: 'Simulation Bridge',
      });

      await db.disposalRecords.create({
        disposalRefNo,
        industryId: industry._id,
        industryName: industry.name,
        transportationId: tr._id,
        manifestNumber: dispatchedManifest,
        disposalFacilityName: 'Dabaspet TSDF Secured Landfill (Ramky Enviro)',
        facilityAuthDetails: 'CPCB/KSPCB TSDF Auth #TSDF-KA-01/2024',
        disposalMethod: 'TSDF Secured Landfill',
        quantityDisposedKg: dispatchQty,
        disposalDate: simulatedDate,
        verificationStatus: 'Pending',
        remarks: `Daily cycle dispatch ${dispatchedManifest} (${simulatedDate}) awaiting Environmental Officer verification.`,
      });
    }

    storageUtilisationPct = nextUtil;
    const dur = calculateDaysBetween(targetBay.storageDate) + simulatedDay;
    const nextStatus =
      nextUtil >= 95 || dur >= targetBay.maxAllowedDurationDays
        ? 'Critical'
        : nextUtil >= (settings?.storageCapacityAlertPct ?? 80)
        ? 'Near Capacity'
        : dur >= (settings?.storageDurationWarningDays ?? 75)
        ? 'Duration Warning'
        : 'Normal';

    await db.storageRecords.findByIdAndUpdate(targetBay._id, {
      currentQuantityKg: nextQty,
      utilisationPct: nextUtil,
      storageDurationDays: dur,
      status: nextStatus,
      moistureContentPct: finalCakeMoisturePct,
    });
  }

  // 5. Safety & Compliance snapshot check
  const complianceRecords = await db.complianceRecords.find({ industryId: industry._id });
  const compStatus = complianceRecords.some((c) => c.status === 'Attention Required')
    ? 'Attention Required'
    : complianceRecords.some((c) => c.status === 'Pending')
    ? 'Pending'
    : 'Verified';

  if (tickNumber % 3 === 0 || mode === 'Compliance Stress Test') {
    await db.safetyInspections.create({
      inspectionCode: `SIM-EHS-D${String(simulatedDay).padStart(3, '0')}`,
      industryId: industry._id,
      industryName: industry.name,
      inspectionDate: simulatedDate,
      inspectorName: 'Simulation EHS Monitor',
      areaInspected: `${unit.unitCode} & ${storageBayCode}`,
      ppeCompliancePct: mode === 'Compliance Stress Test' ? 86 : 97,
      ppeVerified: mode !== 'Compliance Stress Test',
      leachateContainmentOk: mode !== 'Compliance Stress Test',
      ventilationOdourControlOk: sulphideMgKg <= 120,
      incidentReported: mode === 'Compliance Stress Test',
      incidentSummary:
        mode === 'Compliance Stress Test'
          ? `Elevated H2S/sulphide (${sulphideMgKg} mg/kg) detected during Day #${simulatedDay} stress cycle.`
          : undefined,
      correctiveAction:
        mode === 'Compliance Stress Test'
          ? 'Scrubber flow boosted & lime dosing increased.'
          : undefined,
      status:
        mode === 'Compliance Stress Test' || flagged.length > 0
          ? 'Attention Required'
          : 'Verified',
    });
  }

  const severity: 'info' | 'warning' | 'critical' =
    flagged.length > 0 || mode === 'Compliance Stress Test'
      ? 'critical'
      : storageUtilisationPct >= 80 || moisturePct > 96
      ? 'warning'
      : 'info';

  const notificationTitle = `Daily Simulation · Day #${simulatedDay} (${simulatedDate}) · ${unit.unitCode}`;
  const notificationMessage = `24h Cycle: ${sludgeGeneratedKg.toLocaleString()} kg/day (${moisturePct}% MC, ${rate ?? 0} kg/m³) · Dewatered to ${dewateredOutputKg.toLocaleString()} kg/day (-${procMetrics.massReductionPct ?? 0}% mass) · ${storageBayCode} at ${storageUtilisationPct}%${
    dispatchedManifest ? ` · Dispatched ${dispatchedManifest}` : ''
  }${flagged.length > 0 ? ` · Flags: ${flagged.join(', ')}` : ''}.`;

  const notification = await db.notifications.create({
    title: notificationTitle,
    message: notificationMessage,
    severity,
    module: 'Live Simulation',
    read: false,
    targetRoles: ['Administrator', 'ETP Operator', 'Environmental Officer'],
  });

  const frame: SimulationFrame = {
    tickNumber,
    simulatedDay,
    simulatedDate,
    cycleCadence: simState.cycleCadence,
    timestamp: nowIso,
    scenarioMode: mode,
    industryName: industry.name,
    etpUnitCode: unit.unitCode,
    wastewaterFlowM3,
    sludgeGeneratedKg,
    moisturePct,
    generationRateKgPerM3: rate ?? 0,
    dewateredOutputKg,
    finalCakeMoisturePct,
    massReductionPct: procMetrics.massReductionPct ?? 0,
    estVolumeReductionPct: procMetrics.estimatedVolumeReductionPct ?? 0,
    labSampleId,
    pH,
    codMgL,
    storageBayCode,
    storageUtilisationPct,
    dispatchedManifest,
    disposalRefNo,
    complianceStatus: compStatus,
    notificationTitle,
    notificationMessage,
    severity,
    temperatureC,
    toxicityIndex,
    oilAndGreaseMgKg,
    phenolMgKg,
    sulphideMgKg,
    chromiumMgKg,
    leadMgKg,
    flaggedParameters: flagged,
  };

  simState.lastTickAt = nowIso;
  simState.frames.unshift(frame);
  if (simState.frames.length > 25) simState.frames.length = 25;

  if (actor) {
    await writeAuditLog(
      actor,
      'SIMULATION_TICK',
      'Live Simulation',
      `Daily Cycle Day #${simulatedDay} (${simulatedDate}, ${mode}): ${sludgeGeneratedKg} kg/day generated, ${dewateredOutputKg} kg/day cake`
    );
  }

  return { frame, notification: notification as unknown as Record<string, unknown> };
}

function classifyHeatmapRisk(tempC: number, toxicity: number): 'Low' | 'Moderate' | 'High' | 'Critical' {
  const composite = tempC * 0.8 + toxicity * 0.7;
  if (composite >= 85 || toxicity >= 75 || tempC >= 55) return 'Critical';
  if (composite >= 66 || toxicity >= 55 || tempC >= 43) return 'High';
  if (composite >= 48 || toxicity >= 35 || tempC >= 35) return 'Moderate';
  return 'Low';
}

function buildPs3Overview(): Ps3OverviewData {
  const latest = simState.frames[0];
  const params = simState.inputParameters;
  const isLive = Boolean(latest);

  const moisturePct = latest ? latest.moisturePct : params.initialMoisturePct;
  const cakeMoisturePct = latest ? latest.finalCakeMoisturePct : params.targetCakeMoisturePct;
  const totalSolidsPct = round2(100 - moisturePct);
  const temperatureC = latest ? latest.temperatureC : params.sludgeTempC;
  const toxicityIndex = latest ? latest.toxicityIndex : params.toxicityIndex;
  const pH = latest ? latest.pH : params.feedPh;
  const codMgL = latest ? latest.codMgL : params.feedCodMgL;
  const oilAndGreaseMgKg = latest ? latest.oilAndGreaseMgKg : 3120;
  const phenolMgKg = latest ? latest.phenolMgKg : 32;
  const sulphideMgKg = latest ? latest.sulphideMgKg : 78;
  const chromiumMgKg = latest ? latest.chromiumMgKg : round2(110 + toxicityIndex * 4.2);
  const leadMgKg = latest ? latest.leadMgKg : round2(28 + toxicityIndex * 1.4);
  const sludgeKg = latest
    ? latest.sludgeGeneratedKg
    : round2(params.wastewaterFlowM3 * params.sludgeGenerationFactorKgM3);
  const dewateredKg = latest
    ? latest.dewateredOutputKg
    : round2(sludgeKg * ((100 - moisturePct) / Math.max(10, 100 - cakeMoisturePct)));
  const massRedPct =
    sludgeKg > 0 ? round2(((sludgeKg - dewateredKg) / sludgeKg) * 100) : 0;
  const storageUtil = latest ? latest.storageUtilisationPct : 82.1;

  // Daily Overall Sludge Analysis (% breakdown summing to 100%)
  const waterBurden = round2(Math.min(64, Math.max(32, (moisturePct - 75) * 1.9 + 14)));
  const organicLoad = round2(Math.min(24, Math.max(8, (codMgL / 2500) * 14)));
  const oilShare = round2(Math.min(14, Math.max(3, (oilAndGreaseMgKg / 5000) * 8.5)));
  const toxicFraction = round2(Math.min(18, Math.max(2, (toxicityIndex / 100) * 13)));
  const inorganicShare = round2(
    Math.max(4, 100 - (waterBurden + organicLoad + oilShare + toxicFraction))
  );
  const adjustedWater = round2(
    100 - (organicLoad + oilShare + toxicFraction + inorganicShare)
  );

  const dailyAnalysisPiePct: Ps3OverviewData['dailyAnalysisPiePct'] = [
    { name: 'Free & Capillary Water', pct: adjustedWater, category: 'Physical' },
    { name: 'Organic / Volatile Solids', pct: organicLoad, category: 'Chemical' },
    { name: 'Inorganic Mineral & Hydroxide', pct: inorganicShare, category: 'Physical' },
    { name: 'Trapped Oil & Hydrocarbons', pct: oilShare, category: 'Chemical' },
    { name: 'Toxic Metals & Phenols', pct: toxicFraction, category: 'Chemical' },
  ];

  // Temperature & Toxicity Heatmap across ETP units & daily cycles
  const units = ['ETP-KFC-A1', 'ETP-KFC-B2', 'ETP-DEA-01', 'ETP-SPI-01'];
  const shifts = ['Shift A · 06:00', 'Shift B · 14:00', 'Shift C · 22:00', isLive ? `Day #${latest!.simulatedDay}` : 'Daily Cycle'];
  const heatmapMatrix: Ps3HeatmapCell[] = [];
  units.forEach((uCode, uIdx) => {
    shifts.forEach((shift, sIdx) => {
      const tempOffset = (uIdx - 1) * 3.1 + (sIdx === 1 ? 3.5 : sIdx === 3 ? 0 : -1.8);
      const toxOffset = (uIdx === 2 ? 18 : uIdx === 3 ? 9 : -4) + (sIdx === 3 ? 0 : (sIdx - 1) * 4);
      const t = round2(Math.min(82, Math.max(20, temperatureC + tempOffset)));
      const tox = round2(Math.min(100, Math.max(8, toxicityIndex + toxOffset)));
      heatmapMatrix.push({
        unitCode: uCode,
        shift,
        temperatureC: t,
        toxicityIndex: tox,
        riskLevel: classifyHeatmapRisk(t, tox),
      });
    });
  });

  // Chemical parameters table & graph
  const chemDefs = [
    { parameter: 'pH (Deviation)', measured: pH, limit: 9.0, unit: 'pH', ok: pH >= 5.5 && pH <= 9.0 },
    { parameter: 'COD', measured: codMgL, limit: 2500, unit: 'mg/L', ok: codMgL <= 2500 },
    { parameter: 'Oil & Grease', measured: oilAndGreaseMgKg, limit: 5000, unit: 'mg/kg', ok: oilAndGreaseMgKg <= 5000 },
    { parameter: 'Phenol', measured: phenolMgKg, limit: 50, unit: 'mg/kg', ok: phenolMgKg <= 50 },
    { parameter: 'Sulphide', measured: sulphideMgKg, limit: 120, unit: 'mg/kg', ok: sulphideMgKg <= 120 },
    { parameter: 'Chromium', measured: chromiumMgKg, limit: 500, unit: 'mg/kg', ok: chromiumMgKg <= 500 },
    { parameter: 'Lead', measured: leadMgKg, limit: 250, unit: 'mg/kg', ok: leadMgKg <= 250 },
  ];

  const flagged = chemDefs.filter((c) => !c.ok).map((c) => `${c.parameter} (${c.measured} ${c.unit})`);

  // Crucial Problem -> Recommended Solution -> Potential Difficulties for the Day / Cycle
  let crucialProblem: Ps3OverviewData['dailySolution']['crucialProblem'];
  let recommendedSolution: Ps3OverviewData['dailySolution']['recommendedSolution'];
  let potentialDifficulties: Ps3OverviewData['dailySolution']['potentialDifficulties'];

  if (toxicityIndex >= 65 || chromiumMgKg > 500 || phenolMgKg > 50 || sulphideMgKg > 120) {
    crucialProblem = {
      title: 'Elevated Chemical Toxicity & Leachate Hazard in Daily Sludge Cycle',
      category: 'Chemical & Toxicity',
      severity: 'critical',
      metricLabel: 'Toxicity Index / Sulphide',
      metricValue: `${toxicityIndex}/100 · ${sulphideMgKg} mg/kg H₂S`,
      summary: `Composite toxicity (${toxicityIndex}/100) and hazardous chemical load (${flagged.join(', ') || `Cr ${chromiumMgKg} mg/kg`}) raise leachate contamination and H₂S gas risk during dewatering and bay storage.`,
    };
    recommendedSolution = {
      title: 'Chemical Stabilisation + Enclosed Membrane Filter Press + TSDF Encapsulation',
      summary:
        'Dose lime-bentonite binder prior to enclosed membrane squeeze dewatering, route filtrate back to ETP equalisation, and seal cake in HDPE-lined drums for TSDF secured landfill.',
      actionSteps: [
        'Pre-condition slurry with hydrated lime (pH 8.5–9.0) and ferrous/polymer flocculant to immobilise heavy metals and suppress H₂S off-gassing.',
        'Dewater via enclosed membrane filter press to ≤65% cake moisture with activated-carbon exhaust hood active.',
        'Transfer stabilised cake to covered sump-lined bay and trigger Form-10 dispatch to authorised TSDF before 90-day limit.',
      ],
      expectedReductionPct: Math.max(68, massRedPct),
      estimatedSavingsInr: round2((sludgeKg - dewateredKg) * params.treatmentCostRateInrPerKg * 2.4),
    };
    potentialDifficulties = [
      {
        difficulty: 'Added Chemical Mass from Lime Stabilisation',
        impact: 'Excess lime dosing increases final dry cake weight by 8–14%, partially offsetting TSDF tipping fee savings.',
        mitigation: 'Perform daily jar tests to lock optimal coagulant-to-solids stoichiometry.',
      },
      {
        difficulty: 'Filter Cloth Blinding & Residual Oil Fouling',
        impact: 'Trapped oil & grease coats polypropylene filter cloths, increasing cycle time and moisture retention.',
        mitigation: 'Schedule acid/surfactant cloth wash every 12 press cycles and install oil skimmer upstream.',
      },
      {
        difficulty: 'Operator H₂S & Thermal Vapour Exposure',
        impact: 'Warm toxic sludge (>40 °C) accelerates phenol/sulphide volatilisation during cake discharge.',
        mitigation: 'Mandate gas-cartridge respirators, continuous H₂S sensors, and enclosed screw conveyors.',
      },
    ];
  } else if (temperatureC >= 42 || codMgL > 2500) {
    crucialProblem = {
      title: 'High-Temperature & High-COD Organic Sludge Instability',
      category: 'Thermal & Chemical',
      severity: 'warning',
      metricLabel: 'Sludge Temp / COD',
      metricValue: `${temperatureC}°C · ${codMgL} mg/L COD`,
      summary: `Elevated sludge temperature (${temperatureC}°C) combined with high COD (${codMgL} mg/L) accelerates anaerobic septicity, foaming, and pungent odour in storage bays.`,
    };
    recommendedSolution = {
      title: 'Heat-Recovery Cooling + High-MW Cationic Conditioning + Thermal Paddle Drying',
      summary:
        'Cool feed slurry below 36 °C, dewater via decanter centrifuge/filter press, and thermally dry cake for cement kiln co-processing.',
      actionSteps: [
        'Pass hot clarifier underflow through plate heat exchanger to drop temperature below 36 °C before polymer mixing.',
        'Dose high-molecular-weight cationic polymer (2.0–3.5 kg/ton) to prevent thermal shear breakup of flocs.',
        'Feed dewatered cake into indirect paddle dryer to reach <30% moisture for cement kiln Alternative Fuel & Raw Material (AFR) reuse.',
      ],
      expectedReductionPct: Math.max(75, massRedPct),
      estimatedSavingsInr: round2((sludgeKg - dewateredKg) * params.treatmentCostRateInrPerKg * 2.1),
    };
    potentialDifficulties = [
      {
        difficulty: 'Polymer Degradation Above 40 °C',
        impact: 'Warm slurry hydrolyses polyacrylamide chains, causing poor flocculation and turbid centrate.',
        mitigation: 'Cool feed stream below 36 °C or switch to temperature-tolerant cross-linked polymer.',
      },
      {
        difficulty: 'High Thermal Dryer Energy Cost & VOC Release',
        impact: 'Evaporating residual moisture consumes steam/electricity and volatilises organic odour compounds.',
        mitigation: 'Use waste boiler flue heat and route dryer off-gas through wet alkali + carbon scrubber.',
      },
      {
        difficulty: 'Sticky Cake Bridging in Hoppers',
        impact: 'At 45–60% moisture transition phase, organic biosolids adhere to dryer paddles and chutes.',
        mitigation: 'Recycle 15% dried granules into dryer inlet to bypass the sticky plastic phase.',
      },
    ];
  } else if (storageUtil >= 80) {
    crucialProblem = {
      title: 'Storage Bay Capacity Pressure & 90-Day CPCB Holding Window',
      category: 'Storage & Logistics',
      severity: 'warning',
      metricLabel: 'Bay Utilisation',
      metricValue: `${storageUtil}% Filled`,
      summary: `Storage bay utilisation (${storageUtil}%) leaves limited buffer for incoming daily cake (${dewateredKg.toLocaleString()} kg/day), risking CPCB Rule 8 storage violations and leachate overflow.`,
    };
    recommendedSolution = {
      title: 'Priority Cake Desiccation & Scheduled Form-10 TSDF / Kiln Dispatch',
      summary:
        'Accelerate dewatering + solar/thermal volume cut and schedule immediate Form-10 manifests for oldest bays first (FIFO).',
      actionSteps: [
        'Prioritise oldest stored cake batches for immediate Form-10 manifest dispatch to Dabaspet TSDF or cement kiln.',
        'Lower target dewatering cake moisture from 72% to ≤65% to cut bay volume occupancy by ~22%.',
        'Inspect secondary containment sumps daily and return any collected leachate to ETP equalisation tank.',
      ],
      expectedReductionPct: Math.max(72, massRedPct),
      estimatedSavingsInr: round2((sludgeKg - dewateredKg) * params.treatmentCostRateInrPerKg * 1.9),
    };
    potentialDifficulties = [
      {
        difficulty: 'TSDF Transporter Slot Delays & Manifest Approvals',
        impact: 'Authorised hazardous-waste vehicle shortages can delay off-site dispatch beyond 90 days.',
        mitigation: 'Maintain two pre-approved KSPCB transporters and trigger dispatch alerts at 80% bay capacity.',
      },
      {
        difficulty: 'Monsoon Humidity Slowing Covered Drying Beds',
        impact: 'Ambient RH >80% stalls open/solar drying and increases leachate generation.',
        mitigation: 'Keep cake in sealed jumbo bags on elevated pallets inside roofed impervious bays.',
      },
      {
        difficulty: 'Weighbridge & Form-10 Reconciliation Discrepancies',
        impact: 'Moisture evaporation during transit alters net weight between plant dispatch and TSDF receipt.',
        mitigation: 'Log tare/gross weights immediately prior to tarpaulin sealing and attach moisture test slip.',
      },
    ];
  } else {
    crucialProblem = {
      title: 'High Influent Water Burden (95–98% Moisture) Driving Excess Hauling Mass',
      category: 'Physical & Cost Efficiency',
      severity: moisturePct >= 95 ? 'warning' : 'info',
      metricLabel: 'Slurry Moisture → Cake',
      metricValue: `${moisturePct}% → ${cakeMoisturePct}% MC`,
      summary: `Raw ETP slurry enters at ${moisturePct}% water (${round2(100 - moisturePct)}% dry solids), meaning hauling untreated or poorly thickened sludge wastes budget transporting trapped water.`,
    };
    recommendedSolution = {
      title: 'Gravity Pre-Thickening + Polymer Conditioning + Filter Press Dewatering',
      summary:
        'Concentrate slurry from 96%+ to ~92% in picket-fence thickener, dose cationic flocculant, and press to ≤68% cake moisture.',
      actionSteps: [
        `Maintain gravity thickener residence time (4–6 hrs) to double feed solids before pumping to filter press.`,
        `Dose ${params.chemicalDoseKgPerTon} kg/ton cationic polymer in flash-mix flocculator to release capillary water.`,
        `Operate membrane filter press at 12 bar squeeze to cut wet mass by ${massRedPct}% (down to ${dewateredKg.toLocaleString()} kg/day cake).`,
      ],
      expectedReductionPct: massRedPct,
      estimatedSavingsInr: round2((sludgeKg - dewateredKg) * params.treatmentCostRateInrPerKg * 1.85),
    };
    potentialDifficulties = [
      {
        difficulty: 'Inconsistent Feed Solids Causing Polymer Over/Under-Dosing',
        impact: 'Shock loads from batch production change slurry solids %, wasting polymer or producing wet cake.',
        mitigation: 'Install inline turbidity/solids sensor on thickener underflow to pace polymer metering pump.',
      },
      {
        difficulty: 'High Cake Moisture Residual (>70%) Under Short Press Cycles',
        impact: 'Rushing filtration cycles leaves bound water inside cake, raising TSDF disposal weight.',
        mitigation: 'Add a 15-minute air-blow / membrane squeeze step before opening filter plates.',
      },
      {
        difficulty: 'Filtrate Suspended Solids Returning to ETP',
        impact: 'Torn filter cloths recycle fine solids back to equalisation, overloading clarifiers.',
        mitigation: 'Monitor filtrate turbidity daily and replace damaged cloth segments promptly.',
      },
    ];
  }

  return {
    dataMode: isLive ? 'Live Simulation' : 'Template & Baseline',
    cycleLabel: isLive
      ? `Day #${latest!.simulatedDay} · ${latest!.simulatedDate} (24h Cycle · ${latest!.scenarioMode})`
      : 'Per-Day Baseline Template (24h Cycle)',
    updatedAt: latest ? latest.timestamp : new Date().toISOString(),
    dailyAnalysisPiePct,
    physicalCategory: {
      temperatureC,
      toxicityIndex,
      moisturePct,
      totalSolidsPct,
      densityKgM3: round2(1000 + totalSolidsPct * 3.5),
      viscosityCps: round2(120 + (100 - moisturePct) * 48),
      colour: temperatureC > 42 ? 'Deep Indigo-Slate' : 'Dark Grey-Brown',
      texture: cakeMoisturePct <= 68 ? 'Semi-Solid Dewatered Cake' : 'Thickened Viscous Slurry',
      odour: sulphideMgKg > 120 ? 'Pungent Sulphide' : 'Mild Organic',
      barMetrics: [
        { parameter: 'Moisture (%)', value: moisturePct, unit: '%', benchmark: 95 },
        { parameter: 'Total Solids (%)', value: totalSolidsPct, unit: '%', benchmark: 5 },
        { parameter: 'Temp (°C)', value: temperatureC, unit: '°C', benchmark: 40 },
        { parameter: 'Toxicity (/100)', value: toxicityIndex, unit: 'idx', benchmark: 60 },
        { parameter: 'Cake MC (%)', value: cakeMoisturePct, unit: '%', benchmark: 70 },
      ],
      heatmapMatrix,
    },
    chemicalCategory: {
      pH,
      codMgL,
      oilAndGreaseMgKg,
      phenolMgKg,
      sulphideMgKg,
      chromiumMgKg,
      leadMgKg,
      flaggedParameters: flagged,
      parameters: chemDefs.map((c) => ({
        parameter: c.parameter,
        measured: c.measured,
        limit: c.limit,
        unit: c.unit,
        pctOfLimit: round2((c.measured / c.limit) * 100),
        status: c.ok ? 'Within Limit' : 'Attention Required',
      })),
    },
    dailySolution: {
      crucialProblem,
      recommendedSolution,
      potentialDifficulties,
    },
  };
}

router.get('/status', (_req, res) => {
  res.json({
    success: true,
    data: {
      linkedAppId: LINKED_APP_ID,
      linkedSimulationUrl: LINKED_SIMULATION_URL,
      running: simState.running,
      intervalSeconds: simState.intervalSeconds,
      cycleCadence: simState.cycleCadence,
      scenarioMode: simState.scenarioMode,
      tickCount: simState.tickCount,
      lastTickAt: simState.lastTickAt,
      inputParameters: simState.inputParameters,
      latestFrame: simState.frames[0] || null,
      frames: simState.frames,
      ps3Overview: buildPs3Overview(),
    },
  });
});

router.put('/config', (req, res) => {
  const { running, scenarioMode, cycleCadence, inputParameters } = req.body as {
    running?: boolean;
    scenarioMode?: ScenarioMode;
    cycleCadence?: CycleCadence;
    inputParameters?: Partial<SimulationInputParameters>;
  };
  if (typeof running === 'boolean') simState.running = running;
  if (cycleCadence === 'per-day-24h' || cycleCadence === 'fast-daily-60s') {
    simState.cycleCadence = cycleCadence;
    simState.intervalSeconds = cycleCadence === 'per-day-24h' ? 86400 : 60;
  }
  if (
    scenarioMode &&
    [
      'Steady ETP Operations',
      'Peak Dyeing Surge',
      'High-Solids Dewatering',
      'Compliance Stress Test',
    ].includes(scenarioMode)
  ) {
    simState.scenarioMode = scenarioMode;
  }
  if (inputParameters) {
    simState.inputParameters = sanitizeInputParameters(inputParameters, simState.inputParameters);
  }
  res.json({
    success: true,
    data: {
      running: simState.running,
      intervalSeconds: simState.intervalSeconds,
      cycleCadence: simState.cycleCadence,
      scenarioMode: simState.scenarioMode,
      tickCount: simState.tickCount,
      lastTickAt: simState.lastTickAt,
      inputParameters: simState.inputParameters,
      ps3Overview: buildPs3Overview(),
    },
  });
});

router.post('/tick', async (req: AuthenticatedRequest, res) => {
  try {
    const result = await runSimulationCycle(req.user);
    res.json({ success: true, data: result });
  } catch (err) {
    res.status(500).json({ success: false, message: (err as Error).message });
  }
});

// Apply user-configured input parameters, enable per-day calculation cycle, and compute immediately
router.post('/start-calculation', async (req: AuthenticatedRequest, res) => {
  try {
    const { inputParameters, scenarioMode, cycleCadence, startAutoLoop } = req.body as {
      inputParameters?: Partial<SimulationInputParameters>;
      scenarioMode?: ScenarioMode;
      cycleCadence?: CycleCadence;
      startAutoLoop?: boolean;
    };

    if (cycleCadence === 'per-day-24h' || cycleCadence === 'fast-daily-60s') {
      simState.cycleCadence = cycleCadence;
      simState.intervalSeconds = cycleCadence === 'per-day-24h' ? 86400 : 60;
    }

    if (
      scenarioMode &&
      [
        'Steady ETP Operations',
        'Peak Dyeing Surge',
        'High-Solids Dewatering',
        'Compliance Stress Test',
      ].includes(scenarioMode)
    ) {
      simState.scenarioMode = scenarioMode;
    }

    simState.inputParameters = sanitizeInputParameters(
      { ...(inputParameters || {}), useCustomInputs: true },
      simState.inputParameters
    );
    simState.running = typeof startAutoLoop === 'boolean' ? startAutoLoop : true;

    const result = await runSimulationCycle(req.user, true);

    await writeAuditLog(
      req.user,
      'START_LIVE_CALCULATION',
      'Live Simulation',
      `Daily cycle started (${simState.cycleCadence}) with ${simState.inputParameters.wastewaterFlowM3} m³/day flow, ${simState.inputParameters.sludgeGenerationFactorKgM3} kg/m³ factor, ${simState.inputParameters.initialMoisturePct}% -> ${simState.inputParameters.targetCakeMoisturePct}% MC`
    );

    res.json({
      success: true,
      data: {
        ...result,
        inputParameters: simState.inputParameters,
        running: simState.running,
        intervalSeconds: simState.intervalSeconds,
        cycleCadence: simState.cycleCadence,
        scenarioMode: simState.scenarioMode,
        tickCount: simState.tickCount,
        lastTickAt: simState.lastTickAt,
        ps3Overview: buildPs3Overview(),
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: (err as Error).message });
  }
});

const VALID_RESET_SCOPES: DashboardResetScope[] = [
  'all',
  'simulation-records',
  'view-only',
  'generation',
  'characterisation',
  'processing',
  'storage',
  'transportation',
  'disposal',
  'compliance',
  'notifications',
  'settings',
];

function resetSimulationState() {
  simState.running = false;
  simState.intervalSeconds = 86400;
  simState.cycleCadence = 'per-day-24h';
  simState.tickCount = 0;
  simState.lastTickAt = null;
  simState.frames = [];
  simState.scenarioMode = 'Steady ETP Operations';
  simState.inputParameters = { ...DEFAULT_INPUT_PARAMETERS };
}

router.post('/reset', async (req: AuthenticatedRequest, res) => {
  try {
    const rawScope = (req.body as { scope?: string })?.scope;
    const scope: DashboardResetScope = VALID_RESET_SCOPES.includes(rawScope as DashboardResetScope)
      ? (rawScope as DashboardResetScope)
      : 'all';

    resetSimulationState();
    await resetDatabaseScope(scope);

    await writeAuditLog(
      req.user,
      'RESET_DASHBOARDS',
      'System',
      `Reset scope "${scope}" executed by ${req.user?.name || 'User'} (${req.user?.role || 'Session'}).`
    );

    res.json({
      success: true,
      data: {
        scope,
        linkedAppId: LINKED_APP_ID,
        linkedSimulationUrl: LINKED_SIMULATION_URL,
        running: simState.running,
        intervalSeconds: simState.intervalSeconds,
        cycleCadence: simState.cycleCadence,
        scenarioMode: simState.scenarioMode,
        tickCount: simState.tickCount,
        lastTickAt: simState.lastTickAt,
        inputParameters: simState.inputParameters,
        latestFrame: null,
        frames: [],
        ps3Overview: buildPs3Overview(),
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: (err as Error).message });
  }
});

// Optional external webhook ingest so external simulation can push telemetry directly
router.post('/ingest', async (req: AuthenticatedRequest, res) => {
  try {
    const payload = req.body as Partial<SimulationFrame>;
    if (payload.scenarioMode) {
      simState.scenarioMode = payload.scenarioMode;
    }
    const result = await runSimulationCycle(req.user);
    res.json({ success: true, data: result });
  } catch (err) {
    res.status(500).json({ success: false, message: (err as Error).message });
  }
});

// Live comparison between the active Simulation Telemetry Sheet and existing Database records
router.get('/live-compare', async (req, res) => {
  try {
    const dataset = (req.query.dataset as CompareDataset) || 'sludge-generation';
    const industryId = req.query.industryId ? String(req.query.industryId) : 'all';

    // Ensure at least 1 simulation frame exists for live comparison
    if (simState.frames.length === 0) {
      await runSimulationCycle();
    }

    const existingRows = await fetchExistingRows(dataset, industryId);

    // Build live simulation sheet rows representing incoming real-time sensor & simulation stream
    const sheetRows: Array<Record<string, unknown>> = [];

    if (dataset === 'sludge-generation') {
      // Include latest DB entries with simulated sensor calibration deltas + fresh simulation frames
      existingRows.slice(0, 4).forEach((r, i) => {
        const deltaFactor = i === 0 ? 1.0 : i === 1 ? 1.06 : 0.94;
        sheetRows.push({
          etpUnitCode: r.etpUnitCode,
          date: String(r.date || '').slice(0, 10),
          industryName: r.industryName,
          wastewaterTreatedM3: round2(Number(r.wastewaterTreatedM3) * deltaFactor),
          sludgeGeneratedKg: round2(Number(r.sludgeGeneratedKg) * (i === 0 ? 1.0 : 1.08)),
          moistureContentPct: round2(Number(r.moistureContentPct) + (i === 2 ? 0.8 : 0)),
          generationSource: r.generationSource,
          treatmentChemicalsUsed: r.treatmentChemicalsUsed,
        });
      });
      // Add fresh simulation candidate row not yet synced as its own daily probe entry
      const latest = simState.frames[0];
      if (latest) {
        sheetRows.push({
          etpUnitCode: `${latest.etpUnitCode}-SIM`,
          date: latest.simulatedDate || latest.timestamp.slice(0, 10),
          industryName: latest.industryName,
          wastewaterTreatedM3: latest.wastewaterFlowM3,
          sludgeGeneratedKg: latest.sludgeGeneratedKg,
          moistureContentPct: latest.moisturePct,
          generationSource: `Daily Cycle Day #${latest.simulatedDay} (${latest.scenarioMode})`,
          treatmentChemicalsUsed: 'Simulated Inline Dosing',
        });
      }
    } else if (dataset === 'characterisation') {
      existingRows.slice(0, 3).forEach((r, i) => {
        sheetRows.push({
          sampleId: r.sampleId,
          sampleDate: r.sampleDate,
          industryName: r.industryName,
          etpUnitCode: r.etpUnitCode,
          laboratoryName: r.laboratoryName,
          totalSolidsPct: r.totalSolidsPct,
          moistureContentPct: r.moistureContentPct,
          pH: i === 1 ? round2(Number(r.pH) + 0.3) : r.pH,
          codMgL: i === 1 ? round2(Number(r.codMgL) + 185) : r.codMgL,
          oilAndGreaseMgKg: r.oilAndGreaseMgKg,
          phenolMgKg: r.phenolMgKg,
          sulphideMgKg: r.sulphideMgKg,
        });
      });
      const latest = simState.frames[0];
      if (latest) {
        sheetRows.push({
          sampleId: `${latest.labSampleId}-PROBE`,
          sampleDate: latest.simulatedDate || latest.timestamp.slice(0, 10),
          industryName: latest.industryName,
          etpUnitCode: latest.etpUnitCode,
          laboratoryName: 'Live Simulation Probe',
          totalSolidsPct: round2(100 - latest.moisturePct),
          moistureContentPct: latest.moisturePct,
          pH: latest.pH,
          codMgL: latest.codMgL,
          oilAndGreaseMgKg: 3200,
          phenolMgKg: 29,
          sulphideMgKg: 78,
        });
      }
    } else if (dataset === 'processing') {
      existingRows.slice(0, 4).forEach((r, i) => {
        sheetRows.push({
          batchId: r.batchId,
          industryName: r.industryName,
          etpUnitCode: r.etpUnitCode,
          processStage: r.processStage,
          inputSludgeKg: r.inputSludgeKg,
          outputSludgeKg: i === 1 ? round2(Number(r.outputSludgeKg) * 0.93) : r.outputSludgeKg,
          initialMoisturePct: r.initialMoisturePct,
          finalMoisturePct: i === 1 ? round2(Number(r.finalMoisturePct) - 1.4) : r.finalMoisturePct,
          operationalCostInr: r.operationalCostInr,
          equipmentUsed: r.equipmentUsed,
        });
      });
      const latest = simState.frames[0];
      if (latest) {
        sheetRows.push({
          batchId: `SIM-LIVE-${String(latest.tickNumber).padStart(4, '0')}`,
          industryName: latest.industryName,
          etpUnitCode: latest.etpUnitCode,
          processStage: 'Sludge Dewatering',
          inputSludgeKg: latest.sludgeGeneratedKg,
          outputSludgeKg: latest.dewateredOutputKg,
          initialMoisturePct: latest.moisturePct,
          finalMoisturePct: latest.finalCakeMoisturePct,
          operationalCostInr: round2(
            latest.sludgeGeneratedKg * simState.inputParameters.treatmentCostRateInrPerKg
          ),
          equipmentUsed: 'Live Simulation Filter Press',
        });
      }
    } else if (dataset === 'storage') {
      existingRows.forEach((r, i) => {
        const latest = simState.frames[0];
        sheetRows.push({
          bayCode: r.bayCode,
          industryName: r.industryName,
          storageLocation: r.storageLocation,
          capacityKg: r.capacityKg,
          currentQuantityKg:
            i === 0 && latest ? round2(Number(r.currentQuantityKg) + 120) : r.currentQuantityKg,
          moistureContentPct: r.moistureContentPct,
          sludgeCategory: r.sludgeCategory,
          storageDate: r.storageDate,
        });
      });
    } else if (dataset === 'disposal') {
      existingRows.forEach((r, i) => {
        sheetRows.push({
          disposalRefNo: r.disposalRefNo,
          industryName: r.industryName,
          manifestNumber: r.manifestNumber,
          disposalFacilityName: r.disposalFacilityName,
          disposalMethod: r.disposalMethod,
          quantityDisposedKg: i === 0 ? round2(Number(r.quantityDisposedKg) + 45) : r.quantityDisposedKg,
          disposalDate: r.disposalDate,
        });
      });
    }

    const comparison = compareDatasets(dataset, sheetRows, existingRows);

    res.json({
      success: true,
      data: {
        simulationMeta: {
          linkedAppId: LINKED_APP_ID,
          linkedSimulationUrl: LINKED_SIMULATION_URL,
          tickCount: simState.tickCount,
          lastTickAt: simState.lastTickAt,
          intervalSeconds: simState.intervalSeconds,
          cycleCadence: simState.cycleCadence,
          scenarioMode: simState.scenarioMode,
          running: simState.running,
          inputParameters: simState.inputParameters,
        },
        comparison,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: (err as Error).message });
  }
});

export default router;
