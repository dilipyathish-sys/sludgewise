import type { ApiResponse } from './api';
import type {
  AuthUser,
  CharacterisationRecord,
  ComplianceRecord,
  DisposalRecord,
  ETPUnit,
  Industry,
  ProcessingRecord,
  SafetyInspection,
  SludgeRecord,
  StorageRecord,
  SystemSettings,
  TransportationRecord,
  AppNotification,
  UserRole,
} from '../types';

const STORAGE_KEY = 'sludgewise_static_db_v1';

interface StaticUser extends AuthUser {
  password?: string;
}

interface StaticDbState {
  users: StaticUser[];
  industries: Industry[];
  etpUnits: ETPUnit[];
  sludgeRecords: SludgeRecord[];
  characterisationRecords: CharacterisationRecord[];
  processingRecords: ProcessingRecord[];
  storageRecords: StorageRecord[];
  transportationRecords: TransportationRecord[];
  disposalRecords: DisposalRecord[];
  complianceRecords: ComplianceRecord[];
  safetyInspections: SafetyInspection[];
  notifications: AppNotification[];
  settings: SystemSettings;
  sim: {
    running: boolean;
    intervalSeconds: number;
    cycleCadence: 'per-day-24h' | 'fast-daily-60s';
    scenarioMode:
      | 'Steady ETP Operations'
      | 'Peak Dyeing Surge'
      | 'High-Solids Dewatering'
      | 'Compliance Stress Test';
    tickCount: number;
    lastTickAt: string | null;
    frames: Array<Record<string, unknown>>;
    inputParameters: {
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
      targetIndustryId: string;
    };
  };
}

function dayIso(offsetDays: number): string {
  const d = new Date();
  d.setUTCHours(12, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() + offsetDays);
  return d.toISOString();
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function createInitialState(): StaticDbState {
  const ind1: Industry = {
    _id: 'ind-kfc-01',
    name: 'Kaveri Fine Chemicals Ltd.',
    code: 'IND-KFC-01',
    sector: 'Specialty Chemicals & Dyes',
    location: 'Peenya Industrial Area, Bengaluru',
    pcbConsentNo: 'KSPCB/CFO/HWM/2025/4812',
    consentValidUntil: dayIso(240),
    contactOfficer: 'Dr. Meera Nair',
    status: 'Active',
  };
  const ind2: Industry = {
    _id: 'ind-dea-02',
    name: 'Deccan Electroplating & Alloys',
    code: 'IND-DEA-02',
    sector: 'Metal Finishing & Surface Treatment',
    location: 'Bommasandra Phase II, Bengaluru',
    pcbConsentNo: 'KSPCB/CFO/HWM/2025/6190',
    consentValidUntil: dayIso(42),
    contactOfficer: 'Suresh Gowda',
    status: 'Active',
  };
  const ind3: Industry = {
    _id: 'ind-spi-03',
    name: 'Sahyadri Pharma Intermediates',
    code: 'IND-SPI-03',
    sector: 'Active Pharmaceutical Ingredients',
    location: 'Jigani Industrial Estate, Karnataka',
    pcbConsentNo: 'KSPCB/CFO/HWM/2026/1104',
    consentValidUntil: dayIso(410),
    contactOfficer: 'Kavitha Rao',
    status: 'Active',
  };
  const industries: Industry[] = [ind1, ind2, ind3];

  const etpUnits: ETPUnit[] = [
    {
      _id: 'etp-1',
      unitCode: 'ETP-KFC-A1',
      name: 'Primary Physico-Chemical Clarifier',
      industryId: ind1._id,
      industryName: ind1.name,
      designCapacityM3Day: 450,
      treatmentProcess: 'Lime-Alum Coagulation + Lamella Clarifier',
      status: 'Operational',
    },
    {
      _id: 'etp-2',
      unitCode: 'ETP-KFC-B2',
      name: 'Biological MBR & Secondary Clarifier',
      industryId: ind1._id,
      industryName: ind1.name,
      designCapacityM3Day: 320,
      treatmentProcess: 'Aeration + Membrane Bioreactor',
      status: 'Operational',
    },
    {
      _id: 'etp-3',
      unitCode: 'ETP-DEA-01',
      name: 'Chrome Reduction & Hydroxide Settler',
      industryId: ind2._id,
      industryName: ind2.name,
      designCapacityM3Day: 180,
      treatmentProcess: 'Metabisulphite Reduction + Hydroxide Precipitation',
      status: 'Operational',
    },
    {
      _id: 'etp-4',
      unitCode: 'ETP-SPI-01',
      name: 'Anaerobic UASB + Aerobic ETP',
      industryId: ind3._id,
      industryName: ind3.name,
      designCapacityM3Day: 350,
      treatmentProcess: 'UASB Reactor + Extended Aeration',
      status: 'Operational',
    },
  ];

  const sludgeSeed = [
    { days: -6, ind: ind1, unit: etpUnits[0], ww: 430, kg: 4380, mc: 96.8, src: 'Batch Dyeing Effluent Surge', chem: 'PAC + Lime + Polymer' },
    { days: -5, ind: ind2, unit: etpUnits[2], ww: 160, kg: 2050, mc: 95.3, src: 'Hydroxide Settling Cone', chem: 'NaOH + Polymer' },
    { days: -4, ind: ind1, unit: etpUnits[1], ww: 290, kg: 2610, mc: 97.6, src: 'Secondary Biological Clarifier', chem: 'Cationic Polyelectrolyte' },
    { days: -3, ind: ind3, unit: etpUnits[3], ww: 305, kg: 2980, mc: 96.5, src: 'UASB Excess Biosolids', chem: 'Ferric Chloride + Polymer' },
    { days: -2, ind: ind1, unit: etpUnits[0], ww: 415, kg: 3820, mc: 96.1, src: 'Primary Clarifier Underflow', chem: 'Hydrated Lime + PAC' },
    { days: -1, ind: ind2, unit: etpUnits[2], ww: 172, kg: 2490, mc: 95.9, src: 'Metal Hydroxide Thickener Feed', chem: 'Sodium Metabisulphite + Lime' },
    { days: 0, ind: ind1, unit: etpUnits[0], ww: 438, kg: 4460, mc: 97.2, src: 'Primary Clarifier Underflow', chem: 'PAC + Hydrated Lime + Polymer' },
  ];

  const sludgeRecords: SludgeRecord[] = sludgeSeed.map((s, idx) => ({
    _id: `sl-${idx + 1}`,
    industryId: s.ind._id,
    industryName: s.ind.name,
    etpUnitId: s.unit._id,
    etpUnitCode: s.unit.unitCode,
    recordedAt: dayIso(s.days),
    wastewaterTreatedM3: s.ww,
    sludgeGeneratedKg: s.kg,
    moistureContentPct: s.mc,
    generationSource: s.src,
    treatmentChemicalsUsed: s.chem,
    operatorRemarks: 'Baseline plant shift record.',
    generationRateKgPerM3: round2(s.kg / s.ww),
    rateCalculationStatus: 'Calculated',
    recordedBy: 'Rajesh Kulkarni',
  }));

  const characterisationRecords: CharacterisationRecord[] = [
    {
      _id: 'ch-1',
      sampleId: 'LAB-2026-1101',
      industryId: ind1._id,
      industryName: ind1.name,
      etpUnitCode: 'ETP-KFC-A1',
      sampleDate: dayIso(-4).slice(0, 10),
      laboratoryName: 'NABL Accredited EnviroLab Bengaluru',
      wetSludgeMassKg: 1.0,
      drySolidsMassKg: 0.28,
      moistureContentPct: 72.0,
      totalSolidsPct: 28.0,
      solidsCalculationBasis: 'Calculated from Mass',
      sludgeDensityKgM3: 1185,
      colour: 'Dark Grey-Brown',
      texture: 'Semi-solid Filter Cake',
      odour: 'Mild Organic',
      pH: 7.4,
      codMgL: 1840,
      oilAndGreaseMgKg: 3120,
      phenolMgKg: 34,
      sulphideMgKg: 82,
      heavyMetals: { chromiumMgKg: 210, leadMgKg: 48 },
      flaggedParameters: [],
      attentionRequired: false,
      recordedBy: 'Dr. Meera Nair',
    },
    {
      _id: 'ch-2',
      sampleId: 'LAB-2026-1102',
      industryId: ind2._id,
      industryName: ind2.name,
      etpUnitCode: 'ETP-DEA-01',
      sampleDate: dayIso(-1).slice(0, 10),
      laboratoryName: 'KSPCB Approved Central Lab',
      moistureContentPct: 68.5,
      totalSolidsPct: 31.5,
      solidsCalculationBasis: 'Measured Lab Value',
      sludgeDensityKgM3: 1320,
      colour: 'Olive-Green',
      texture: 'Dense Hydroxide Cake',
      odour: 'Metallic Earthy',
      pH: 8.6,
      codMgL: 1420,
      oilAndGreaseMgKg: 2640,
      phenolMgKg: 22,
      sulphideMgKg: 65,
      heavyMetals: { chromiumMgKg: 640, leadMgKg: 145 },
      flaggedParameters: ['Chromium (640 > 500)'],
      attentionRequired: true,
      recordedBy: 'Dr. Meera Nair',
    },
  ];

  const processingRecords: ProcessingRecord[] = [
    {
      _id: 'pr-1',
      batchId: 'PRC-2026-041',
      industryId: ind1._id,
      industryName: ind1.name,
      etpUnitCode: 'ETP-KFC-A1',
      processStage: 'Sludge Dewatering',
      processedAt: dayIso(-2),
      inputSludgeKg: 4380,
      outputSludgeKg: 1210,
      initialMoisturePct: 96.8,
      finalMoisturePct: 68.5,
      moistureReductionPct: 29.2,
      massReductionPct: 72.4,
      estimatedVolumeReductionPct: 72.4,
      efficiencyScorePct: 86.5,
      equipmentUsed: 'Recessed Plate Membrane Filter Press',
      chemicalConsumptionKg: 9.6,
      chemicalName: 'Cationic Polymer',
      processingTimeHours: 24,
      operationalCostInr: 5168,
      processingCostPerKg: 1.18,
      operatorName: 'Rajesh Kulkarni',
    },
    {
      _id: 'pr-2',
      batchId: 'PRC-2026-042',
      industryId: ind3._id,
      industryName: ind3.name,
      etpUnitCode: 'ETP-SPI-01',
      processStage: 'Sludge Drying',
      processedAt: dayIso(-1),
      inputSludgeKg: 2980,
      outputSludgeKg: 685,
      initialMoisturePct: 96.5,
      finalMoisturePct: 48.0,
      moistureReductionPct: 50.3,
      massReductionPct: 77.0,
      estimatedVolumeReductionPct: 77.0,
      efficiencyScorePct: 91.2,
      equipmentUsed: 'Indirect Steam Paddle Dryer',
      chemicalConsumptionKg: 6.4,
      chemicalName: 'Ferric + Polymer',
      processingTimeHours: 24,
      operationalCostInr: 4250,
      processingCostPerKg: 1.43,
      operatorName: 'Rajesh Kulkarni',
    },
  ];

  const storageRecords: StorageRecord[] = [
    {
      _id: 'st-1',
      bayCode: 'STOR-BAY-01',
      industryId: ind1._id,
      industryName: ind1.name,
      storageLocation: 'Peenya Shed A · Roofed Impervious Bay',
      capacityKg: 8000,
      currentQuantityKg: 6680,
      utilisationPct: 83.5,
      moistureContentPct: 68.5,
      sludgeCategory: 'Category 35.3 ETP Chemical Sludge',
      storageDate: dayIso(-48).slice(0, 10),
      storageDurationDays: 48,
      maxAllowedDurationDays: 90,
      status: 'Near Capacity',
      leachateLogs: [
        { loggedAt: dayIso(-2), detected: false, phLevel: 7.2, actionTaken: 'Sump dry', loggedBy: 'Rajesh Kulkarni' },
      ],
      odourLogs: [
        { loggedAt: dayIso(-2), intensity: 'Mild', notes: 'Carbon hood nominal', loggedBy: 'Rajesh Kulkarni' },
      ],
    },
    {
      _id: 'st-2',
      bayCode: 'STOR-BAY-02',
      industryId: ind2._id,
      industryName: ind2.name,
      storageLocation: 'Bommasandra Hazardous Containment Bay',
      capacityKg: 6000,
      currentQuantityKg: 4200,
      utilisationPct: 70.0,
      moistureContentPct: 66.0,
      sludgeCategory: 'Category 12.1 Metal Hydroxide Cake',
      storageDate: dayIso(-62).slice(0, 10),
      storageDurationDays: 62,
      maxAllowedDurationDays: 90,
      status: 'Normal',
      leachateLogs: [],
      odourLogs: [],
    },
  ];

  const transportationRecords: TransportationRecord[] = [
    {
      _id: 'tr-1',
      manifestNumber: 'FORM10-2026-881',
      industryId: ind1._id,
      industryName: ind1.name,
      storageBayCode: 'STOR-BAY-01',
      vehicleRegistration: 'KA-01-HG-4092',
      transporterName: 'GreenHaul HazWaste Logistics Pvt Ltd',
      transporterAuthNo: 'KSPCB/TRANS/2025/092',
      driverName: 'Mahesh Patil',
      driverPhone: '+91 98450 22194',
      dispatchDateTime: dayIso(-3),
      sludgeQuantityKg: 3200,
      destinationFacility: 'Dabaspet TSDF Secured Landfill (Ramky Enviro)',
      shipmentStatus: 'Delivered',
      deliveryConfirmedAt: dayIso(-3),
      recordedBy: 'Rajesh Kulkarni',
    },
  ];

  const disposalRecords: DisposalRecord[] = [
    {
      _id: 'dp-1',
      disposalRefNo: 'DISP-2026-501',
      industryId: ind1._id,
      industryName: ind1.name,
      transportationId: 'tr-1',
      manifestNumber: 'FORM10-2026-881',
      disposalFacilityName: 'Dabaspet TSDF Secured Landfill (Ramky Enviro)',
      facilityAuthDetails: 'CPCB/KSPCB TSDF Auth #TSDF-KA-01/2024',
      disposalMethod: 'TSDF Secured Landfill',
      quantityDisposedKg: 3200,
      disposalDate: dayIso(-3).slice(0, 10),
      verificationStatus: 'Verified',
      verifiedBy: 'Dr. Meera Nair',
      verifiedAt: dayIso(-2),
    },
  ];

  const complianceRecords: ComplianceRecord[] = [
    {
      _id: 'cmp-1',
      recordCode: 'KSPCB-HWM-2026-01',
      industryId: ind1._id,
      industryName: ind1.name,
      authority: 'KSPCB',
      category: 'Hazardous Waste Authorisation',
      title: 'Hazardous Waste Management Rules (Form-10 & Rule 8)',
      referenceNumber: 'KSPCB/CFO/HWM/2025/4812',
      issueDate: dayIso(-180).slice(0, 10),
      expiryDate: dayIso(180).slice(0, 10),
      checklistCompleted: true,
      requiredDocumentsPresent: true,
      status: 'Verified',
      notes: 'Compliant with KSPCB consent conditions.',
      reviewedBy: 'Dr. Meera Nair',
    },
  ];

  const safetyInspections: SafetyInspection[] = [
    {
      _id: 'ehs-1',
      inspectionCode: 'EHS-2026-091',
      industryId: ind1._id,
      industryName: ind1.name,
      inspectionDate: dayIso(-1).slice(0, 10),
      inspectorName: 'Dr. Meera Nair',
      areaInspected: 'ETP-KFC-A1 & STOR-BAY-01',
      ppeCompliancePct: 96,
      ppeVerified: true,
      leachateContainmentOk: true,
      ventilationOdourControlOk: true,
      incidentReported: false,
      status: 'Verified',
    },
  ];

  const notifications: AppNotification[] = [
    {
      _id: 'nt-1',
      title: 'Storage Bay Capacity Notice · STOR-BAY-01',
      message: 'Peenya Shed A bay reached 83.5% capacity (6,680 / 8,000 kg). Schedule Form-10 TSDF dispatch.',
      severity: 'warning',
      module: 'Storage Management',
      read: false,
      createdAt: dayIso(-1),
    },
    {
      _id: 'nt-2',
      title: 'Heavy Metal Threshold Flag · LAB-2026-1102',
      message: 'Chromium measured at 640 mg/kg (> 500 mg/kg limit) on Deccan Electroplating cake.',
      severity: 'critical',
      module: 'Sludge Characterisation',
      read: false,
      createdAt: dayIso(0),
    },
  ];

  const settings: SystemSettings = {
    _id: 'settings-default',
    configuredBy: 'System Initialization',
    storageDurationWarningDays: 75,
    storageCapacityAlertPct: 80,
    moistureAlertThresholdPct: 95,
    dailySludgeSpikeKg: 4200,
    baselineDisposalCostPerKgInr: 14.5,
    characterisationLimits: {
      pH: { min: 5.5, max: 9.0, unit: 'pH', standardReference: 'CPCB Schedule II' },
      codMgL: { max: 2500, unit: 'mg/L', standardReference: 'Plant Internal ETP Target' },
      oilAndGreaseMgKg: { max: 5000, unit: 'mg/kg', standardReference: 'Hazardous Waste Class Limit' },
      phenolMgKg: { max: 50, unit: 'mg/kg', standardReference: 'CPCB Leachate Guidance' },
      sulphideMgKg: { max: 120, unit: 'mg/kg', standardReference: 'Odour & Gas Safety Threshold' },
      chromiumMgKg: { max: 500, unit: 'mg/kg', standardReference: 'Heavy Metal Cap' },
      leadMgKg: { max: 250, unit: 'mg/kg', standardReference: 'Heavy Metal Cap' },
    },
    complianceChecklistItems: [
      'Valid KSPCB/CPCB Hazardous Waste Authorisation on file',
      'Form-10 Manifest signed by Generator, Transporter & TSDF',
      'Secondary containment & leachate sump inspection logged',
      'Annual Return (Form-4) filed prior to June 30 deadline',
      'Operator PPE & H2S/odour monitoring verified',
    ],
  };

  const users: StaticUser[] = [
    {
      _id: 'usr-admin',
      username: 'ananya_admin',
      name: 'Ananya Deshmukh',
      email: 'admin@sludgewise.in',
      employerCode: 'PEENYA-ETP-01',
      role: 'Administrator',
      department: 'Plant EHS & Administration',
      password: 'Password@123',
    },
    {
      _id: 'usr-operator',
      username: 'rajesh_etp',
      name: 'Rajesh Kulkarni',
      email: 'operator@sludgewise.in',
      employerCode: 'PEENYA-ETP-01',
      role: 'ETP Operator',
      department: 'ETP Operations Bay A',
      password: 'Password@123',
    },
    {
      _id: 'usr-officer',
      username: 'meera_ehs',
      name: 'Dr. Meera Nair',
      email: 'officer@sludgewise.in',
      employerCode: 'PEENYA-ETP-01',
      role: 'Environmental Officer',
      department: 'Environmental Compliance & Lab',
      password: 'Password@123',
    },
  ];

  return {
    users,
    industries,
    etpUnits,
    sludgeRecords,
    characterisationRecords,
    processingRecords,
    storageRecords,
    transportationRecords,
    disposalRecords,
    complianceRecords,
    safetyInspections,
    notifications,
    settings,
    sim: {
      running: false,
      intervalSeconds: 86400,
      cycleCadence: 'per-day-24h',
      scenarioMode: 'Steady ETP Operations',
      tickCount: 0,
      lastTickAt: null,
      frames: [],
      inputParameters: {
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
      },
    },
  };
}

function loadDb(): StaticDbState {
  const initial = createInitialState();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StaticDbState>;
      return {
        ...initial,
        ...parsed,
        users: Array.isArray(parsed.users) && parsed.users.length ? parsed.users : initial.users,
        industries: Array.isArray(parsed.industries) && parsed.industries.length ? parsed.industries : initial.industries,
        etpUnits: Array.isArray(parsed.etpUnits) && parsed.etpUnits.length ? parsed.etpUnits : initial.etpUnits,
        sludgeRecords: Array.isArray(parsed.sludgeRecords) ? parsed.sludgeRecords : initial.sludgeRecords,
        characterisationRecords: Array.isArray(parsed.characterisationRecords) ? parsed.characterisationRecords : initial.characterisationRecords,
        processingRecords: Array.isArray(parsed.processingRecords) ? parsed.processingRecords : initial.processingRecords,
        storageRecords: Array.isArray(parsed.storageRecords) ? parsed.storageRecords : initial.storageRecords,
        transportationRecords: Array.isArray(parsed.transportationRecords) ? parsed.transportationRecords : initial.transportationRecords,
        disposalRecords: Array.isArray(parsed.disposalRecords) ? parsed.disposalRecords : initial.disposalRecords,
        complianceRecords: Array.isArray(parsed.complianceRecords) ? parsed.complianceRecords : initial.complianceRecords,
        safetyInspections: Array.isArray(parsed.safetyInspections) ? parsed.safetyInspections : initial.safetyInspections,
        notifications: Array.isArray(parsed.notifications) ? parsed.notifications : initial.notifications,
        settings: parsed.settings ? { ...initial.settings, ...parsed.settings } : initial.settings,
        sim: {
          ...initial.sim,
          ...(parsed.sim || {}),
          frames: Array.isArray(parsed.sim?.frames) ? parsed.sim!.frames : initial.sim.frames,
          inputParameters: {
            ...initial.sim.inputParameters,
            ...(parsed.sim?.inputParameters || {}),
          },
        },
      };
    }
  } catch {
    // Ignore parse errors
  }
  saveDb(initial);
  return initial;
}

function saveDb(state: StaticDbState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

function classifyHeatmapRisk(tempC: number, toxicity: number): 'Low' | 'Moderate' | 'High' | 'Critical' {
  const composite = tempC * 0.8 + toxicity * 0.7;
  if (composite >= 85 || toxicity >= 75 || tempC >= 55) return 'Critical';
  if (composite >= 66 || toxicity >= 55 || tempC >= 43) return 'High';
  if (composite >= 48 || toxicity >= 35 || tempC >= 35) return 'Moderate';
  return 'Low';
}

function buildPs3Overview(state: StaticDbState) {
  const latest = state.sim.frames[0] as Record<string, unknown> | undefined;
  const params = state.sim.inputParameters;
  const isLive = Boolean(latest);

  const moisturePct = isLive ? Number(latest!.moisturePct) : params.initialMoisturePct;
  const cakeMoisturePct = isLive ? Number(latest!.finalCakeMoisturePct) : params.targetCakeMoisturePct;
  const totalSolidsPct = round2(100 - moisturePct);
  const temperatureC = isLive ? Number(latest!.temperatureC) : params.sludgeTempC;
  const toxicityIndex = isLive ? Number(latest!.toxicityIndex) : params.toxicityIndex;
  const pH = isLive ? Number(latest!.pH) : params.feedPh;
  const codMgL = isLive ? Number(latest!.codMgL) : params.feedCodMgL;
  const oilAndGreaseMgKg = isLive ? Number(latest!.oilAndGreaseMgKg) : 3120;
  const phenolMgKg = isLive ? Number(latest!.phenolMgKg) : 32;
  const sulphideMgKg = isLive ? Number(latest!.sulphideMgKg) : 78;
  const chromiumMgKg = isLive ? Number(latest!.chromiumMgKg) : round2(110 + toxicityIndex * 4.2);
  const leadMgKg = isLive ? Number(latest!.leadMgKg) : round2(28 + toxicityIndex * 1.4);
  const sludgeKg = isLive
    ? Number(latest!.sludgeGeneratedKg)
    : round2(params.wastewaterFlowM3 * params.sludgeGenerationFactorKgM3);
  const dewateredKg = isLive
    ? Number(latest!.dewateredOutputKg)
    : round2(sludgeKg * ((100 - moisturePct) / Math.max(10, 100 - cakeMoisturePct)));
  const massRedPct = sludgeKg > 0 ? round2(((sludgeKg - dewateredKg) / sludgeKg) * 100) : 0;
  const storageUtil = isLive ? Number(latest!.storageUtilisationPct) : 82.1;

  const waterBurden = round2(Math.min(64, Math.max(32, (moisturePct - 75) * 1.9 + 14)));
  const organicLoad = round2(Math.min(24, Math.max(8, (codMgL / 2500) * 14)));
  const oilShare = round2(Math.min(14, Math.max(3, (oilAndGreaseMgKg / 5000) * 8.5)));
  const toxicFraction = round2(Math.min(18, Math.max(2, (toxicityIndex / 100) * 13)));
  const inorganicShare = round2(Math.max(4, 100 - (waterBurden + organicLoad + oilShare + toxicFraction)));
  const adjustedWater = round2(100 - (organicLoad + oilShare + toxicFraction + inorganicShare));

  const dailyAnalysisPiePct = [
    { name: 'Free & Capillary Water', pct: adjustedWater, category: 'Physical' },
    { name: 'Organic / Volatile Solids', pct: organicLoad, category: 'Chemical' },
    { name: 'Inorganic Mineral & Hydroxide', pct: inorganicShare, category: 'Physical' },
    { name: 'Trapped Oil & Hydrocarbons', pct: oilShare, category: 'Chemical' },
    { name: 'Toxic Metals & Phenols', pct: toxicFraction, category: 'Chemical' },
  ];

  const units = ['ETP-KFC-A1', 'ETP-KFC-B2', 'ETP-DEA-01', 'ETP-SPI-01'];
  const shifts = [
    'Shift A · 06:00',
    'Shift B · 14:00',
    'Shift C · 22:00',
    isLive ? `Day #${latest!.simulatedDay}` : 'Daily Cycle',
  ];
  const heatmapMatrix: Array<Record<string, unknown>> = [];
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

  let crucialProblem;
  let recommendedSolution;
  let potentialDifficulties;

  if (toxicityIndex >= 65 || chromiumMgKg > 500 || phenolMgKg > 50 || sulphideMgKg > 120) {
    crucialProblem = {
      title: 'Elevated Chemical Toxicity & Leachate Hazard in Daily Sludge Cycle',
      category: 'Chemical & Toxicity',
      severity: 'critical',
      metricLabel: 'Toxicity Index / Sulphide',
      metricValue: `${toxicityIndex}/100 · ${sulphideMgKg} mg/kg H₂S`,
      summary: `Composite toxicity (${toxicityIndex}/100) and hazardous load raise leachate contamination and H₂S gas risk during dewatering and bay storage.`,
    };
    recommendedSolution = {
      title: 'Chemical Stabilisation + Enclosed Membrane Filter Press + TSDF Encapsulation',
      summary: 'Dose lime-bentonite binder prior to enclosed membrane squeeze dewatering and seal cake in HDPE-lined drums for TSDF.',
      actionSteps: [
        'Pre-condition slurry with hydrated lime (pH 8.5–9.0) and polymer to immobilise heavy metals.',
        'Dewater via enclosed membrane filter press to ≤65% cake moisture with carbon exhaust active.',
        'Transfer cake to sump-lined bay and trigger Form-10 TSDF dispatch before 90-day limit.',
      ],
      expectedReductionPct: Math.max(68, massRedPct),
      estimatedSavingsInr: round2((sludgeKg - dewateredKg) * params.treatmentCostRateInrPerKg * 2.4),
    };
    potentialDifficulties = [
      { difficulty: 'Added Chemical Mass from Lime Stabilisation', impact: 'Increases dry cake weight by 8–14%.', mitigation: 'Run daily jar tests to optimise stoichiometry.' },
      { difficulty: 'Filter Cloth Blinding', impact: 'Oil & grease fouls filter cloths and raises cake moisture.', mitigation: 'Acid/surfactant cloth wash every 12 press cycles.' },
      { difficulty: 'Operator H₂S Exposure', impact: 'Warm toxic sludge accelerates gas release at cake discharge.', mitigation: 'Enforce H₂S sensors and gas-cartridge respirators.' },
    ];
  } else if (temperatureC >= 42 || codMgL > 2500) {
    crucialProblem = {
      title: 'High-Temperature & High-COD Organic Sludge Instability',
      category: 'Thermal & Chemical',
      severity: 'warning',
      metricLabel: 'Sludge Temp / COD',
      metricValue: `${temperatureC}°C · ${codMgL} mg/L COD`,
      summary: `Elevated temperature (${temperatureC}°C) and COD (${codMgL} mg/L) accelerate septicity and odour in storage bays.`,
    };
    recommendedSolution = {
      title: 'Heat-Recovery Cooling + High-MW Cationic Conditioning + Thermal Paddle Drying',
      summary: 'Cool feed slurry below 36 °C, dewater via filter press, and dry cake for cement kiln co-processing.',
      actionSteps: [
        'Pass hot clarifier underflow through plate heat exchanger below 36 °C.',
        'Dose high-MW cationic polymer (2.0–3.5 kg/ton) to maintain floc shear strength.',
        'Dry dewatered cake to <30% moisture for cement kiln AFR reuse.',
      ],
      expectedReductionPct: Math.max(75, massRedPct),
      estimatedSavingsInr: round2((sludgeKg - dewateredKg) * params.treatmentCostRateInrPerKg * 2.1),
    };
    potentialDifficulties = [
      { difficulty: 'Polymer Degradation Above 40 °C', impact: 'Warm slurry weakens flocs and causes turbid centrate.', mitigation: 'Cool slurry below 36 °C before dosing.' },
      { difficulty: 'Thermal Dryer Energy & VOCs', impact: 'Drying consumes steam and releases organic vapours.', mitigation: 'Recover boiler flue heat and scrub off-gas.' },
      { difficulty: 'Sticky Cake Bridging', impact: 'Organic cake sticks to paddles at 45–60% moisture.', mitigation: 'Back-mix 15% dried granules into dryer feed.' },
    ];
  } else if (storageUtil >= 80) {
    crucialProblem = {
      title: 'Storage Bay Capacity Pressure & 90-Day CPCB Holding Window',
      category: 'Storage & Logistics',
      severity: 'warning',
      metricLabel: 'Bay Utilisation',
      metricValue: `${storageUtil}% Filled`,
      summary: `Storage bay utilisation (${storageUtil}%) leaves limited buffer for incoming daily cake (${dewateredKg.toLocaleString()} kg/day).`,
    };
    recommendedSolution = {
      title: 'Priority Cake Desiccation & Scheduled Form-10 TSDF / Kiln Dispatch',
      summary: 'Accelerate dewatering moisture cut and schedule immediate FIFO Form-10 manifests.',
      actionSteps: [
        'Dispatch oldest stored cake batches via Form-10 manifest to Dabaspet TSDF.',
        'Lower target cake moisture to ≤65% to free ~22% bay volume.',
        'Inspect secondary sumps daily and return leachate to ETP equalisation.',
      ],
      expectedReductionPct: Math.max(72, massRedPct),
      estimatedSavingsInr: round2((sludgeKg - dewateredKg) * params.treatmentCostRateInrPerKg * 1.9),
    };
    potentialDifficulties = [
      { difficulty: 'TSDF Transporter Slot Delays', impact: 'Vehicle shortages can delay dispatch near 90 days.', mitigation: 'Maintain two pre-approved KSPCB transporters.' },
      { difficulty: 'Monsoon Humidity', impact: 'High humidity slows solar/covered drying.', mitigation: 'Store sealed jumbo bags on elevated pallets.' },
      { difficulty: 'Weighbridge Reconciliation', impact: 'Moisture loss alters net weight in transit.', mitigation: 'Log gross/tare immediately before sealing.' },
    ];
  } else {
    crucialProblem = {
      title: 'High Influent Water Burden (95–98% Moisture) Driving Excess Hauling Mass',
      category: 'Physical & Cost Efficiency',
      severity: moisturePct >= 95 ? 'warning' : 'info',
      metricLabel: 'Slurry Moisture → Cake',
      metricValue: `${moisturePct}% → ${cakeMoisturePct}% MC`,
      summary: `Raw ETP slurry enters at ${moisturePct}% water (${totalSolidsPct}% solids), wasting disposal cost hauling water.`,
    };
    recommendedSolution = {
      title: 'Gravity Pre-Thickening + Polymer Conditioning + Filter Press Dewatering',
      summary: 'Concentrate slurry in picket-fence thickener, dose cationic flocculant, and press to ≤68% cake moisture.',
      actionSteps: [
        'Maintain thickener residence time (4–6 hrs) to double feed solids.',
        `Dose ${params.chemicalDoseKgPerTon} kg/ton cationic polymer in flash-mix flocculator.`,
        `Operate membrane filter press at 12 bar to cut wet mass by ${massRedPct}%.`,
      ],
      expectedReductionPct: massRedPct,
      estimatedSavingsInr: round2((sludgeKg - dewateredKg) * params.treatmentCostRateInrPerKg * 1.85),
    };
    potentialDifficulties = [
      { difficulty: 'Feed Solids Fluctuation', impact: 'Batch surges cause polymer over/under-dosing.', mitigation: 'Pace polymer pump using inline solids meter.' },
      { difficulty: 'High Residual Cake Moisture', impact: 'Short press cycles leave >70% moisture.', mitigation: 'Add 15-minute membrane air-blow squeeze.' },
      { difficulty: 'Filtrate Solids Carryover', impact: 'Torn filter cloths recycle fines to ETP.', mitigation: 'Inspect filtrate turbidity and replace worn cloths.' },
    ];
  }

  return {
    dataMode: isLive ? 'Live Simulation' : 'Template & Baseline',
    cycleLabel: isLive
      ? `Day #${latest!.simulatedDay} · ${latest!.simulatedDate} (24h Cycle · ${latest!.scenarioMode})`
      : 'Per-Day Baseline Template (24h Cycle)',
    updatedAt: isLive ? String(latest!.timestamp) : new Date().toISOString(),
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

function runStaticSimDay(state: StaticDbState, exactInputs = false) {
  state.sim.tickCount += 1;
  const day = state.sim.tickCount;
  const simIso = dayIso(day);
  const simulatedDate = simIso.slice(0, 10);
  const params = state.sim.inputParameters;
  const mode = state.sim.scenarioMode;

  const industry =
    params.targetIndustryId && params.targetIndustryId !== 'auto' && params.targetIndustryId !== 'all'
      ? state.industries.find((i) => i._id === params.targetIndustryId) || state.industries[0]
      : state.industries[(day - 1) % state.industries.length];
  const unit = state.etpUnits.find((u) => u.industryId === industry._id) || state.etpUnits[0];

  const wastewaterFlowM3 = params.wastewaterFlowM3;
  const sludgeGeneratedKg = round2(wastewaterFlowM3 * params.sludgeGenerationFactorKgM3);
  const moisturePct = params.initialMoisturePct;
  const finalCakeMoisturePct = params.targetCakeMoisturePct;
  const dewateredOutputKg = round2(
    sludgeGeneratedKg * ((100 - moisturePct) / Math.max(10, 100 - finalCakeMoisturePct))
  );
  const massReductionPct = sludgeGeneratedKg > 0
    ? round2(((sludgeGeneratedKg - dewateredOutputKg) / sludgeGeneratedKg) * 100)
    : 0;
  const temperatureC = exactInputs ? params.sludgeTempC : round2(params.sludgeTempC + (day % 3) - 1);
  const toxicityIndex = exactInputs ? params.toxicityIndex : Math.min(100, Math.max(5, params.toxicityIndex + (day % 4)));
  const pH = params.feedPh;
  const codMgL = params.feedCodMgL;

  state.sludgeRecords.push({
    _id: uid('sl'),
    industryId: industry._id,
    industryName: industry.name,
    etpUnitId: unit._id,
    etpUnitCode: unit.unitCode,
    recordedAt: simIso,
    wastewaterTreatedM3: wastewaterFlowM3,
    sludgeGeneratedKg,
    moistureContentPct: moisturePct,
    generationSource: `Daily Simulation (${mode})`,
    treatmentChemicalsUsed: 'Hydrated Lime, PAC, Cationic Polymer',
    operatorRemarks: `Daily simulation cycle Day #${day} (${simulatedDate})`,
    generationRateKgPerM3: round2(sludgeGeneratedKg / wastewaterFlowM3),
    rateCalculationStatus: 'Calculated',
    recordedBy: 'Simulation Bridge',
  });

  const bay = state.storageRecords.find((b) => b.industryId === industry._id) || state.storageRecords[0];
  let storageUtilisationPct = 80;
  if (bay) {
    bay.currentQuantityKg = round2(bay.currentQuantityKg + dewateredOutputKg);
    bay.storageDurationDays += 1;
    bay.utilisationPct = round2((bay.currentQuantityKg / bay.capacityKg) * 100);
    storageUtilisationPct = bay.utilisationPct;
  }

  const frame = {
    tickNumber: day,
    simulatedDay: day,
    simulatedDate,
    cycleCadence: state.sim.cycleCadence,
    timestamp: new Date().toISOString(),
    scenarioMode: mode,
    industryName: industry.name,
    etpUnitCode: unit.unitCode,
    wastewaterFlowM3,
    sludgeGeneratedKg,
    moisturePct,
    generationRateKgPerM3: round2(sludgeGeneratedKg / wastewaterFlowM3),
    dewateredOutputKg,
    finalCakeMoisturePct,
    massReductionPct,
    estVolumeReductionPct: massReductionPct,
    labSampleId: `SIM-LAB-D${String(day).padStart(3, '0')}`,
    pH,
    codMgL,
    storageBayCode: bay?.bayCode || 'STOR-BAY-01',
    storageUtilisationPct,
    complianceStatus: 'Verified',
    notificationTitle: `Daily Simulation · Day #${day} (${simulatedDate}) · ${unit.unitCode}`,
    notificationMessage: `24h Cycle: ${sludgeGeneratedKg.toLocaleString()} kg/day → ${dewateredOutputKg.toLocaleString()} kg/day cake (-${massReductionPct}% mass).`,
    severity: toxicityIndex >= 65 ? 'critical' : 'info',
    temperatureC,
    toxicityIndex,
    oilAndGreaseMgKg: 3120,
    phenolMgKg: 32,
    sulphideMgKg: 78,
    chromiumMgKg: round2(110 + toxicityIndex * 4.2),
    leadMgKg: round2(28 + toxicityIndex * 1.4),
    flaggedParameters: [],
  };

  state.sim.lastTickAt = String(frame.timestamp);
  state.sim.frames.unshift(frame);
  if (state.sim.frames.length > 25) state.sim.frames.length = 25;

  state.notifications.unshift({
    _id: uid('nt'),
    title: String(frame.notificationTitle),
    message: String(frame.notificationMessage),
    severity: frame.severity as 'info' | 'warning' | 'critical',
    module: 'Live Simulation',
    read: false,
    createdAt: String(frame.timestamp),
  });

  saveDb(state);
  return frame;
}

export async function handleStaticFallback<T>(
  rawPath: string,
  options: RequestInit = {}
): Promise<ApiResponse<T>> {
  const state = loadDb();
  const method = (options.method || 'GET').toUpperCase();
  const [pathname, queryStr] = rawPath.split('?');
  const params = new URLSearchParams(queryStr || '');
  const industryId = params.get('industryId') || 'all';
  const filterByInd = <R extends { industryId?: string }>(rows: R[]) =>
    industryId && industryId !== 'all' ? rows.filter((r) => r.industryId === industryId) : rows;

  let body: Record<string, unknown> = {};
  if (typeof options.body === 'string' && options.body.trim()) {
    try {
      body = JSON.parse(options.body) as Record<string, unknown>;
    } catch {
      body = {};
    }
  }

  // AUTH
  if (pathname === '/api/auth/demo-login' && method === 'POST') {
    const role = (body.role as UserRole) || 'Administrator';
    const user = state.users.find((u) => u.role === role) || state.users[0];
    return { success: true, data: { token: `static-jwt-${user._id}`, user } as unknown as T };
  }
  if (pathname === '/api/auth/login' && method === 'POST') {
    const identifier = String(body.identifier || body.username || body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const user = state.users.find(
      (u) =>
        (u.username?.toLowerCase() === identifier || u.email.toLowerCase() === identifier) &&
        (!u.password || u.password === password)
    );
    if (!user) throw new Error('Invalid username or password.');
    return { success: true, data: { token: `static-jwt-${user._id}`, user } as unknown as T };
  }
  if (pathname === '/api/auth/register' && method === 'POST') {
    const username = String(body.username || '').trim();
    const password = String(body.password || '');
    if (username.length < 3 || password.length < 8) {
      throw new Error('Username (min 3 chars) and password (min 8 chars) are required.');
    }
    if (state.users.some((u) => u.username?.toLowerCase() === username.toLowerCase())) {
      throw new Error('Username already registered.');
    }
    const newUser: StaticUser = {
      _id: uid('usr'),
      username,
      name: String(body.name || username),
      email: String(body.email || `${username.toLowerCase()}@sludgewise.in`),
      employerCode: body.employerCode ? String(body.employerCode) : undefined,
      role: (body.role as UserRole) || 'ETP Operator',
      department: String(body.department || 'ETP Operations'),
      password,
    };
    state.users.push(newUser);
    saveDb(state);
    return { success: true, data: { token: `static-jwt-${newUser._id}`, user: newUser } as unknown as T };
  }

  // INDUSTRIES & ETP UNITS
  if (pathname === '/api/industries' && method === 'GET') {
    return { success: true, data: state.industries as unknown as T };
  }
  if (pathname === '/api/industries' && method === 'POST') {
    const created: Industry = {
      _id: uid('ind'),
      name: String(body.name || 'New Industrial Plant'),
      code: String(body.code || `IND-${Date.now().toString().slice(-4)}`),
      sector: String(body.sector || 'Manufacturing'),
      location: String(body.location || 'Industrial Area'),
      pcbConsentNo: String(body.pcbConsentNo || 'KSPCB/CFO/2026/001'),
      consentValidUntil: String(body.consentValidUntil || dayIso(365)),
      contactOfficer: String(body.contactOfficer || 'Plant Officer'),
      status: 'Active',
    };
    state.industries.push(created);
    saveDb(state);
    return { success: true, data: created as unknown as T };
  }
  if (pathname === '/api/etp-units' && method === 'GET') {
    return { success: true, data: state.etpUnits as unknown as T };
  }

  // SIMULATION
  if (pathname === '/api/simulation/status' && method === 'GET') {
    return {
      success: true,
      data: {
        linkedAppId: '06ee2e14-6b5b-443d-8ccd-dd121b0aa864',
        linkedSimulationUrl: 'https://ai.studio/apps/06ee2e14-6b5b-443d-8ccd-dd121b0aa864',
        running: state.sim.running,
        intervalSeconds: state.sim.intervalSeconds,
        cycleCadence: state.sim.cycleCadence,
        scenarioMode: state.sim.scenarioMode,
        tickCount: state.sim.tickCount,
        lastTickAt: state.sim.lastTickAt,
        inputParameters: state.sim.inputParameters,
        latestFrame: state.sim.frames[0] || null,
        frames: state.sim.frames,
        ps3Overview: buildPs3Overview(state),
      } as unknown as T,
    };
  }
  if (pathname === '/api/simulation/config' && method === 'PUT') {
    if (typeof body.running === 'boolean') state.sim.running = body.running;
    if (body.scenarioMode) state.sim.scenarioMode = body.scenarioMode as StaticDbState['sim']['scenarioMode'];
    if (body.cycleCadence === 'per-day-24h' || body.cycleCadence === 'fast-daily-60s') {
      state.sim.cycleCadence = body.cycleCadence;
      state.sim.intervalSeconds = body.cycleCadence === 'per-day-24h' ? 86400 : 60;
    }
    saveDb(state);
    return {
      success: true,
      data: {
        running: state.sim.running,
        intervalSeconds: state.sim.intervalSeconds,
        cycleCadence: state.sim.cycleCadence,
        scenarioMode: state.sim.scenarioMode,
        ps3Overview: buildPs3Overview(state),
      } as unknown as T,
    };
  }
  if (pathname === '/api/simulation/tick' && method === 'POST') {
    const frame = runStaticSimDay(state, false);
    return { success: true, data: { frame } as unknown as T };
  }
  if (pathname === '/api/simulation/start-calculation' && method === 'POST') {
    if (body.inputParameters && typeof body.inputParameters === 'object') {
      state.sim.inputParameters = {
        ...state.sim.inputParameters,
        ...(body.inputParameters as Partial<StaticDbState['sim']['inputParameters']>),
        useCustomInputs: true,
      };
    }
    if (body.scenarioMode) state.sim.scenarioMode = body.scenarioMode as StaticDbState['sim']['scenarioMode'];
    if (body.cycleCadence === 'per-day-24h' || body.cycleCadence === 'fast-daily-60s') {
      state.sim.cycleCadence = body.cycleCadence;
      state.sim.intervalSeconds = body.cycleCadence === 'per-day-24h' ? 86400 : 60;
    }
    state.sim.running = true;
    const frame = runStaticSimDay(state, true);
    return {
      success: true,
      data: {
        frame,
        inputParameters: state.sim.inputParameters,
        running: state.sim.running,
        intervalSeconds: state.sim.intervalSeconds,
        cycleCadence: state.sim.cycleCadence,
        scenarioMode: state.sim.scenarioMode,
        ps3Overview: buildPs3Overview(state),
      } as unknown as T,
    };
  }
  if (pathname === '/api/simulation/reset' && method === 'POST') {
    const scope = String(body.scope || 'all');
    const fresh = createInitialState();
    if (scope === 'view-only') {
      state.sim = fresh.sim;
      saveDb(state);
    } else {
      fresh.users = state.users;
      saveDb(fresh);
      Object.assign(state, fresh);
    }
    return {
      success: true,
      data: {
        scope,
        linkedAppId: '06ee2e14-6b5b-443d-8ccd-dd121b0aa864',
        linkedSimulationUrl: 'https://ai.studio/apps/06ee2e14-6b5b-443d-8ccd-dd121b0aa864',
        running: state.sim.running,
        intervalSeconds: state.sim.intervalSeconds,
        cycleCadence: state.sim.cycleCadence,
        scenarioMode: state.sim.scenarioMode,
        tickCount: state.sim.tickCount,
        lastTickAt: state.sim.lastTickAt,
        inputParameters: state.sim.inputParameters,
        latestFrame: null,
        frames: [],
        ps3Overview: buildPs3Overview(state),
      } as unknown as T,
    };
  }

  // DASHBOARD SUMMARY
  if (pathname === '/api/dashboard/summary' && method === 'GET') {
    const sludge = filterByInd(state.sludgeRecords);
    const proc = filterByInd(state.processingRecords);
    const stor = filterByInd(state.storageRecords);
    const disp = filterByInd(state.disposalRecords);

    const monthlySludgeKg = round2(sludge.reduce((a, r) => a + r.sludgeGeneratedKg, 0));
    const latestDay = sludge.length ? sludge[sludge.length - 1].recordedAt.slice(0, 10) : '';
    const dailySludgeKg = round2(
      sludge.filter((r) => r.recordedAt.slice(0, 10) === latestDay).reduce((a, r) => a + r.sludgeGeneratedKg, 0)
    );
    const avgMoisturePct = sludge.length
      ? round2(sludge.reduce((a, r) => a + r.moistureContentPct, 0) / sludge.length)
      : 0;
    const totalStoredKg = round2(stor.reduce((a, s) => a + s.currentQuantityKg, 0));
    const totalStorageCapacityKg = round2(stor.reduce((a, s) => a + s.capacityKg, 0));
    const totalProcessedKg = round2(proc.reduce((a, p) => a + p.inputSludgeKg, 0));
    const totalOutKg = round2(proc.reduce((a, p) => a + p.outputSludgeKg, 0));
    const totalDisposedKg = round2(disp.reduce((a, d) => a + d.quantityDisposedKg, 0));
    const volumeReductionPct = totalProcessedKg > 0 ? round2(((totalProcessedKg - totalOutKg) / totalProcessedKg) * 100) : 72;

    const dailyMap = new Map<string, { date: string; fullDate: string; sludgeKg: number; wastewaterM3: number; avgMoisturePct: number }>();
    sludge.forEach((r) => {
      const d = r.recordedAt.slice(0, 10);
      const prev = dailyMap.get(d);
      if (prev) {
        prev.sludgeKg = round2(prev.sludgeKg + r.sludgeGeneratedKg);
        prev.wastewaterM3 = round2(prev.wastewaterM3 + r.wastewaterTreatedM3);
      } else {
        dailyMap.set(d, {
          date: d.slice(5),
          fullDate: d,
          sludgeKg: r.sludgeGeneratedKg,
          wastewaterM3: r.wastewaterTreatedM3,
          avgMoisturePct: r.moistureContentPct,
        });
      }
    });

    return {
      success: true,
      data: {
        kpis: {
          dailySludgeKg,
          monthlySludgeKg,
          avgMoisturePct,
          totalStoredKg,
          totalStorageCapacityKg,
          totalProcessedKg,
          totalDisposedKg,
          volumeReductionPct,
          estimatedCostInr: round2((totalStoredKg + totalDisposedKg) * 14.5 + 9418),
        },
        charts: {
          dailyTrend: Array.from(dailyMap.values()),
          monthlyTrend: [{ month: latestDay.slice(0, 7) || '2026-11', sludgeKg: monthlySludgeKg, wastewaterM3: 2070 }],
          processingEfficiency: proc.map((p) => ({
            batchId: p.batchId,
            stage: p.processStage.replace('Sludge ', ''),
            efficiencyPct: p.efficiencyScorePct || 86,
            moistureReductionPct: p.moistureReductionPct || 30,
            massReductionPct: p.massReductionPct || 72,
          })),
          storageUtilisation: stor.map((s) => ({
            bayCode: s.bayCode,
            location: s.storageLocation,
            currentKg: s.currentQuantityKg,
            capacityKg: s.capacityKg,
            utilisationPct: s.utilisationPct,
            durationDays: s.storageDurationDays,
          })),
          disposalDistribution: [{ method: 'TSDF Secured Landfill', quantityKg: totalDisposedKg }],
        },
        alerts: stor
          .filter((s) => s.utilisationPct >= 80)
          .map((s) => ({
            id: `al-${s._id}`,
            severity: 'warning',
            category: 'Storage Capacity',
            message: `${s.bayCode} is at ${s.utilisationPct}% capacity (${s.currentQuantityKg.toLocaleString()} kg).`,
            link: '/storage',
          })),
      } as unknown as T,
    };
  }

  // MODULE COLLECTIONS
  if (pathname === '/api/sludge-generation') {
    if (method === 'GET') return { success: true, data: filterByInd(state.sludgeRecords) as unknown as T };
    if (method === 'POST') {
      const ind = state.industries.find((i) => i._id === body.industryId) || state.industries[0];
      const unit = state.etpUnits.find((u) => u._id === body.etpUnitId) || state.etpUnits[0];
      const ww = Number(body.wastewaterTreatedM3) || 300;
      const kg = Number(body.sludgeGeneratedKg) || 2800;
      const rec: SludgeRecord = {
        _id: uid('sl'),
        industryId: ind._id,
        industryName: ind.name,
        etpUnitId: unit._id,
        etpUnitCode: unit.unitCode,
        recordedAt: String(body.recordedAt || new Date().toISOString()),
        wastewaterTreatedM3: ww,
        sludgeGeneratedKg: kg,
        moistureContentPct: Number(body.moistureContentPct) || 96.2,
        generationSource: String(body.generationSource || 'Clarifier Underflow'),
        treatmentChemicalsUsed: String(body.treatmentChemicalsUsed || 'PAC + Polymer'),
        operatorRemarks: String(body.operatorRemarks || 'Logged via ETP dashboard.'),
        generationRateKgPerM3: round2(kg / ww),
        rateCalculationStatus: 'Calculated',
        recordedBy: 'Operator',
      };
      state.sludgeRecords.push(rec);
      saveDb(state);
      return { success: true, data: rec as unknown as T };
    }
  }
  if (pathname === '/api/characterisation' && method === 'GET') {
    return { success: true, data: filterByInd(state.characterisationRecords) as unknown as T };
  }
  if (pathname === '/api/processing' && method === 'GET') {
    return { success: true, data: filterByInd(state.processingRecords) as unknown as T };
  }
  if (pathname === '/api/volume-reduction' && method === 'GET') {
    const proc = filterByInd(state.processingRecords);
    const totalInput = round2(proc.reduce((a, p) => a + p.inputSludgeKg, 0));
    const totalOutput = round2(proc.reduce((a, p) => a + p.outputSludgeKg, 0));
    const totalMassReduced = round2(Math.max(0, totalInput - totalOutput));
    const totalProcCost = round2(proc.reduce((a, p) => a + p.operationalCostInr, 0));
    const rate = state.settings.baselineDisposalCostPerKgInr || 14.5;
    const grossSavings = round2(totalMassReduced * rate);
    const avgMoistureRed = proc.length
      ? round2(proc.reduce((a, p) => a + (p.moistureReductionPct ?? 30), 0) / proc.length)
      : 0;
    const avgVolRed = proc.length
      ? round2(proc.reduce((a, p) => a + (p.estimatedVolumeReductionPct ?? 72), 0) / proc.length)
      : 0;
    const avgEff = proc.length
      ? round2(proc.reduce((a, p) => a + (p.efficiencyScorePct ?? 86), 0) / proc.length)
      : 0;
    return {
      success: true,
      data: {
        summary: {
          totalInputKg: totalInput,
          totalOutputKg: totalOutput,
          totalMassReducedKg: totalMassReduced,
          overallMassReductionPct: totalInput > 0 ? round2((totalMassReduced / totalInput) * 100) : 0,
          avgMoistureReductionPct: avgMoistureRed,
          avgVolumeReductionPct: avgVolRed,
          avgEfficiencyPct: avgEff,
          grossDisposalSavingsInr: grossSavings,
          totalProcessingCostInr: totalProcCost,
          netSavingsEstimateInr: round2(grossSavings - totalProcCost),
          disposalRatePerKgInr: rate,
        },
        batches: proc,
      } as unknown as T,
    };
  }
  if (pathname === '/api/storage' && method === 'GET') {
    return { success: true, data: filterByInd(state.storageRecords) as unknown as T };
  }
  if (pathname === '/api/transportation' && method === 'GET') {
    return { success: true, data: filterByInd(state.transportationRecords) as unknown as T };
  }
  if (pathname === '/api/disposal' && method === 'GET') {
    return { success: true, data: filterByInd(state.disposalRecords) as unknown as T };
  }
  if (pathname === '/api/compliance' && method === 'GET') {
    return { success: true, data: filterByInd(state.complianceRecords) as unknown as T };
  }
  if (pathname === '/api/safety-inspections' && method === 'GET') {
    return { success: true, data: filterByInd(state.safetyInspections) as unknown as T };
  }
  if (pathname === '/api/audit-logs' && method === 'GET') {
    return { success: true, data: [] as unknown as T };
  }
  if (pathname === '/api/notifications' && method === 'GET') {
    return { success: true, data: state.notifications as unknown as T };
  }
  if (pathname === '/api/notifications/read-all' && method === 'PUT') {
    state.notifications.forEach((n) => (n.read = true));
    saveDb(state);
    return { success: true, data: { updated: state.notifications.length } as unknown as T };
  }
  if (pathname === '/api/settings' && method === 'GET') {
    return { success: true, data: state.settings as unknown as T };
  }
  if (pathname === '/api/settings' && method === 'PUT') {
    state.settings = { ...state.settings, ...(body as Partial<SystemSettings>) };
    saveDb(state);
    return { success: true, data: state.settings as unknown as T };
  }
  if (pathname === '/api/users' && method === 'GET') {
    return { success: true, data: state.users as unknown as T };
  }
  if (pathname === '/api/simulation/live-compare' && method === 'GET') {
    const dataset = params.get('dataset') || 'sludge-generation';
    const sludge = filterByInd(state.sludgeRecords);
    const totalWw = round2(sludge.reduce((a, r) => a + r.wastewaterTreatedM3, 0));
    const totalKg = round2(sludge.reduce((a, r) => a + r.sludgeGeneratedKg, 0));
    const rows = sludge.slice(-5).map((r, idx) => ({
      rowIndex: idx + 1,
      matchKey: `${r.etpUnitCode} | ${r.recordedAt.slice(0, 10)}`,
      status: 'Matched (Unchanged)' as const,
      dbId: r._id,
      sheetRow: {
        etpUnitCode: r.etpUnitCode,
        date: r.recordedAt.slice(0, 10),
        industryName: r.industryName,
        wastewaterTreatedM3: r.wastewaterTreatedM3,
        sludgeGeneratedKg: r.sludgeGeneratedKg,
        moistureContentPct: r.moistureContentPct,
      },
      dbRow: {
        etpUnitCode: r.etpUnitCode,
        date: r.recordedAt.slice(0, 10),
        industryName: r.industryName,
        wastewaterTreatedM3: r.wastewaterTreatedM3,
        sludgeGeneratedKg: r.sludgeGeneratedKg,
        moistureContentPct: r.moistureContentPct,
      },
      fieldDiffs: [],
    }));
    return {
      success: true,
      data: {
        simulationMeta: {
          linkedAppId: '06ee2e14-6b5b-443d-8ccd-dd121b0aa864',
          linkedSimulationUrl: 'https://ai.studio/apps/06ee2e14-6b5b-443d-8ccd-dd121b0aa864',
          tickCount: state.sim.tickCount,
          lastTickAt: state.sim.lastTickAt,
          intervalSeconds: state.sim.intervalSeconds,
          cycleCadence: state.sim.cycleCadence,
          scenarioMode: state.sim.scenarioMode,
          running: state.sim.running,
          inputParameters: state.sim.inputParameters,
        },
        comparison: {
          dataset,
          datasetLabel: 'Live Simulation Feed (Static Mode)',
          keyHeader: 'etpUnitCode + date',
          fields: [
            { key: 'etpUnitCode', label: 'ETP Unit', type: 'string' },
            { key: 'wastewaterTreatedM3', label: 'Wastewater (m³)', type: 'number' },
            { key: 'sludgeGeneratedKg', label: 'Sludge (kg)', type: 'number' },
            { key: 'moistureContentPct', label: 'Moisture (%)', type: 'number' },
          ],
          summary: {
            sheetRowCount: rows.length,
            dbRecordCount: sludge.length,
            matchedCount: rows.length,
            modifiedCount: 0,
            newCount: 0,
            missingInSheetCount: Math.max(0, sludge.length - rows.length),
          },
          numericComparison: [
            { metric: 'Wastewater (m³)', dbTotal: totalWw, sheetTotal: totalWw, variance: 0 },
            { metric: 'Sludge (kg)', dbTotal: totalKg, sheetTotal: totalKg, variance: 0 },
          ],
          rows,
        },
      } as unknown as T,
    };
  }

  if (pathname === '/api/datasheet/compare' && method === 'POST') {
    const dataset = String(body.dataset || 'sludge-generation');
    const sludge = filterByInd(state.sludgeRecords);
    const totalWw = round2(sludge.reduce((a, r) => a + r.wastewaterTreatedM3, 0));
    const totalKg = round2(sludge.reduce((a, r) => a + r.sludgeGeneratedKg, 0));
    return {
      success: true,
      data: {
        dataset,
        datasetLabel: 'Sludge Generation (Static Comparison)',
        keyHeader: 'etpUnitCode + date',
        fields: [
          { key: 'etpUnitCode', label: 'ETP Unit', type: 'string' },
          { key: 'wastewaterTreatedM3', label: 'Wastewater (m³)', type: 'number' },
          { key: 'sludgeGeneratedKg', label: 'Sludge (kg)', type: 'number' },
        ],
        summary: {
          sheetRowCount: sludge.length,
          dbRecordCount: sludge.length,
          matchedCount: sludge.length,
          modifiedCount: 0,
          newCount: 0,
          missingInSheetCount: 0,
        },
        numericComparison: [
          { metric: 'Wastewater (m³)', dbTotal: totalWw, sheetTotal: totalWw, variance: 0 },
          { metric: 'Sludge (kg)', dbTotal: totalKg, sheetTotal: totalKg, variance: 0 },
        ],
        rows: sludge.map((r, idx) => ({
          rowIndex: idx + 1,
          matchKey: `${r.etpUnitCode} | ${r.recordedAt.slice(0, 10)}`,
          status: 'Matched (Unchanged)',
          dbId: r._id,
          sheetRow: {
            etpUnitCode: r.etpUnitCode,
            wastewaterTreatedM3: r.wastewaterTreatedM3,
            sludgeGeneratedKg: r.sludgeGeneratedKg,
          },
          dbRow: {
            etpUnitCode: r.etpUnitCode,
            wastewaterTreatedM3: r.wastewaterTreatedM3,
            sludgeGeneratedKg: r.sludgeGeneratedKg,
          },
          fieldDiffs: [],
        })),
      } as unknown as T,
    };
  }

  if (pathname === '/api/datasheet/sync' && method === 'POST') {
    return {
      success: true,
      data: { inserted: 0, updated: 0, industriesCreated: 0 } as unknown as T,
      message: 'Static preview mode: records remain synced in browser storage.',
    };
  }

  if (pathname === '/api/analytics' && method === 'GET') {
    const sludge = filterByInd(state.sludgeRecords);
    const proc = filterByInd(state.processingRecords);
    const stor = filterByInd(state.storageRecords);
    const disp = filterByInd(state.disposalRecords);
    const comp = filterByInd(state.complianceRecords);
    const chars = filterByInd(state.characterisationRecords);
    return {
      success: true,
      data: {
        totals: {
          sludgeGeneratedKg: round2(sludge.reduce((a, r) => a + r.sludgeGeneratedKg, 0)),
          wastewaterTreatedM3: round2(sludge.reduce((a, r) => a + r.wastewaterTreatedM3, 0)),
          processedInputKg: round2(proc.reduce((a, p) => a + p.inputSludgeKg, 0)),
          processedOutputKg: round2(proc.reduce((a, p) => a + p.outputSludgeKg, 0)),
          processingCostInr: round2(proc.reduce((a, p) => a + p.operationalCostInr, 0)),
          disposedKg: round2(disp.reduce((a, d) => a + d.quantityDisposedKg, 0)),
          storedKg: round2(stor.reduce((a, s) => a + s.currentQuantityKg, 0)),
          verifiedComplianceCount: comp.filter((c) => c.status === 'Verified').length,
          totalComplianceCount: comp.length,
          flaggedLabSamples: chars.filter((c) => c.attentionRequired).length,
        },
        generationSeries: sludge.map((r) => ({
          date: r.recordedAt.slice(5, 10),
          sludgeKg: r.sludgeGeneratedKg,
          moisturePct: r.moistureContentPct,
          rateKgM3: r.generationRateKgPerM3 || 0,
        })),
        processingSeries: proc.map((p) => ({
          batchId: p.batchId,
          stage: p.processStage.replace('Sludge ', ''),
          massReductionPct: p.massReductionPct || 0,
          moistureReductionPct: p.moistureReductionPct || 0,
          costInr: p.operationalCostInr,
        })),
      } as unknown as T,
    };
  }

  if (pathname === '/api/problem-analysis' && method === 'GET') {
    const sludge = filterByInd(state.sludgeRecords);
    const proc = filterByInd(state.processingRecords);
    const stor = filterByInd(state.storageRecords);
    const chars = filterByInd(state.characterisationRecords);
    const scopeName =
      industryId && industryId !== 'all'
        ? state.industries.find((i) => i._id === industryId)?.name || 'Selected Facility'
        : 'All Facilities';
    const totalWw = round2(sludge.reduce((a, r) => a + r.wastewaterTreatedM3, 0));
    const totalSl = round2(sludge.reduce((a, r) => a + r.sludgeGeneratedKg, 0));
    const avgMc = sludge.length ? round2(sludge.reduce((a, r) => a + r.moistureContentPct, 0) / sludge.length) : 96.4;
    const totalIn = round2(proc.reduce((a, p) => a + p.inputSludgeKg, 0));
    const totalOut = round2(proc.reduce((a, p) => a + p.outputSludgeKg, 0));
    const totalStor = round2(stor.reduce((a, s) => a + s.currentQuantityKg, 0));
    const totalCap = round2(stor.reduce((a, s) => a + s.capacityKg, 0));
    return {
      success: true,
      data: {
        scopeName,
        generationAnalysis: {
          totalWastewaterM3: totalWw,
          totalSludgeKg: totalSl,
          overallRateKgPerM3: totalWw > 0 ? round2(totalSl / totalWw) : 0,
          avgSlurryMoisturePct: avgMc,
          drySolidsEstimatedKg: round2(totalSl * ((100 - avgMc) / 100)),
          recordCount: sludge.length,
          unitBreakdown: state.etpUnits.map((u) => {
            const rows = sludge.filter((r) => r.etpUnitCode === u.unitCode);
            const ww = round2(rows.reduce((a, r) => a + r.wastewaterTreatedM3, 0));
            const kg = round2(rows.reduce((a, r) => a + r.sludgeGeneratedKg, 0));
            return {
              etpUnitCode: u.unitCode,
              industryName: u.industryName,
              wastewaterM3: ww,
              sludgeKg: kg,
              rateKgPerM3: ww > 0 ? round2(kg / ww) : 0,
              avgMoisturePct: rows.length ? round2(rows.reduce((a, r) => a + r.moistureContentPct, 0) / rows.length) : 96,
              sources: rows[0]?.generationSource || 'Clarifier Underflow',
              chemicals: rows[0]?.treatmentChemicalsUsed || 'PAC + Polymer',
            };
          }),
        },
        characterisationAnalysis: {
          sampleCount: chars.length,
          flaggedCount: chars.filter((c) => c.attentionRequired).length,
          avgMoisturePct: 70.2,
          avgTotalSolidsPct: 29.8,
          avgDensityKgM3: 1252,
          observedColours: ['Dark Grey-Brown', 'Olive-Green'],
          observedTextures: ['Semi-solid Filter Cake'],
          observedOdours: ['Mild Organic'],
          chemicalParameters: [
            { parameter: 'pH', unit: 'pH', avg: 8.0, peak: 8.6, range: '7.4 – 8.6', limitText: '5.5 – 9.0', exceedances: 0 },
            { parameter: 'COD', unit: 'mg/L', avg: 1630, peak: 1840, range: '1420 – 1840', limitText: '≤ 2500', exceedances: 0 },
            { parameter: 'Chromium', unit: 'mg/kg', avg: 425, peak: 640, range: '210 – 640', limitText: '≤ 500', exceedances: 1 },
          ],
        },
        handlingDifficulties: {
          avgRawMoisturePct: avgMc,
          avgFinalCakeMoisturePct: 62.5,
          totalChemicalKg: 16.0,
          totalProcCostInr: 9418,
          avgProcCostPerKg: 1.28,
          estDisposalSpendInr: round2(totalStor * 14.5),
          disposalRatePerKgInr: 14.5,
          waterHaulingCostInr: round2(totalStor * 0.65 * 14.5),
          storageUtilisationPct: totalCap > 0 ? round2((totalStor / totalCap) * 100) : 78,
          totalStoredKg: totalStor,
          totalCapacityKg: totalCap,
          nearCapacityBaysCount: stor.filter((s) => s.utilisationPct >= 80).length,
          durationWarningBaysCount: 0,
          maxStorageDays: stor.length ? Math.max(...stor.map((s) => s.storageDurationDays)) : 48,
          leachateEvents: 0,
          odourEvents: 1,
          dryingBatchesCount: 1,
        },
        complianceAnalysis: {
          totalRecords: state.complianceRecords.length,
          verifiedCount: 1,
          pendingCount: 0,
          expiringSoonCount: 1,
          inTransitShipmentsCount: 0,
          pendingDisposalCount: 0,
          durationBreachCount: 0,
          avgPpePct: 96,
          safetyIssuesCount: 0,
        },
        volumeReductionAnalysis: {
          totalProcInputKg: totalIn,
          totalProcOutputKg: totalOut,
          massReducedKg: round2(totalIn - totalOut),
          overallMassReductionPct: totalIn > 0 ? round2(((totalIn - totalOut) / totalIn) * 100) : 74,
          avgMoistureDropPts: 36.2,
          avgVolumeReductionPct: 74.7,
          netSavingsEstimateInr: round2((totalIn - totalOut) * 14.5 - 9418),
        },
        expectedOutcome: {
          gapsInCurrentPractice: [
            {
              id: 'gap-1',
              area: 'Storage & Logistics',
              severity: 'warning',
              gapTitle: 'Storage Bay Capacity Pressure (>80% Utilisation)',
              observedEvidence: 'STOR-BAY-01 at 83.5% capacity.',
              riskImpact: 'Approaching 90-day CPCB Rule 8 storage threshold.',
              recommendedAction: 'Trigger Form-10 manifest dispatch to Dabaspet TSDF.',
            },
          ],
          systemComparison: [
            {
              id: 'sys-fp',
              name: 'Recessed Membrane Filter Press',
              category: 'Mechanical Dewatering',
              achievableCakeMoisturePct: '60–68%',
              achievableMassReductionPct: '72–78%',
              technicalFeasibility: { score: 88, summary: 'High solids capture', pros: 'Low filtrate SS', cons: 'Batch cloth washing' },
              costProfile: { score: 84, capexTier: 'Medium', opexInrPerTonWet: '₹1,150/ton', summary: 'Fast payback via TSDF weight cut' },
              environmentalCompliance: { score: 86, odourControl: 'Enclosed hood ready', leachateControl: 'Contained filtrate', regulatoryFit: 'CPCB compliant' },
              plantFitNote: 'Recommended baseline dewatering train.',
            },
          ],
        },
      } as unknown as T,
    };
  }

  return { success: true, data: [] as unknown as T };
}
