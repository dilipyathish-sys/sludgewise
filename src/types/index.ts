export type UserRole = 'Administrator' | 'ETP Operator' | 'Environmental Officer';

export interface AuthUser {
  _id: string;
  username?: string;
  employerCode?: string;
  name: string;
  email: string;
  role: UserRole;
  department: string;
  active?: boolean;
}

export interface Industry {
  _id: string;
  name: string;
  code: string;
  sector: string;
  location: string;
  pcbConsentNo: string;
  consentValidUntil: string;
  contactOfficer: string;
  status: 'Active' | 'Inactive';
}

export interface ETPUnit {
  _id: string;
  unitCode: string;
  name: string;
  industryId: string;
  industryName: string;
  designCapacityM3Day: number;
  treatmentProcess: string;
  status: 'Operational' | 'Maintenance' | 'Standby';
}

export interface SludgeRecord {
  _id: string;
  industryId: string;
  industryName: string;
  etpUnitId: string;
  etpUnitCode: string;
  recordedAt: string;
  wastewaterTreatedM3: number;
  sludgeGeneratedKg: number;
  moistureContentPct: number;
  generationSource: string;
  treatmentChemicalsUsed: string;
  operatorRemarks: string;
  generationRateKgPerM3: number | null;
  rateCalculationStatus: 'Calculated' | 'Unavailable';
  recordedBy: string;
}

export interface CharacterisationRecord {
  _id: string;
  sampleId: string;
  industryId: string;
  industryName: string;
  etpUnitCode: string;
  sampleDate: string;
  laboratoryName: string;
  wetSludgeMassKg?: number;
  drySolidsMassKg?: number;
  moistureContentPct: number;
  totalSolidsPct: number;
  solidsCalculationBasis: 'Calculated from Mass' | 'Measured Lab Value';
  sludgeDensityKgM3: number;
  colour: string;
  texture: string;
  odour: string;
  pH: number;
  codMgL: number;
  oilAndGreaseMgKg: number;
  phenolMgKg: number;
  sulphideMgKg: number;
  heavyMetals: {
    chromiumMgKg?: number;
    leadMgKg?: number;
    nickelMgKg?: number;
    zincMgKg?: number;
    copperMgKg?: number;
  };
  reportFileUrl?: string;
  reportFileName?: string;
  flaggedParameters: string[];
  attentionRequired: boolean;
  recordedBy: string;
}

export interface ProcessingRecord {
  _id: string;
  batchId: string;
  industryId: string;
  industryName: string;
  etpUnitCode: string;
  processStage:
    | 'Sludge Thickening'
    | 'Sludge Dewatering'
    | 'Sludge Drying'
    | 'Chemical Conditioning'
    | 'Mechanical Processing';
  processedAt: string;
  inputSludgeKg: number;
  outputSludgeKg: number;
  initialMoisturePct: number;
  finalMoisturePct: number;
  equipmentUsed: string;
  chemicalConsumptionKg: number;
  chemicalName: string;
  processingTimeHours: number;
  operationalCostInr: number;
  operatorName: string;
  moistureReductionPct: number | null;
  massReductionPct: number | null;
  estimatedVolumeReductionPct: number | null;
  processingCostPerKg: number | null;
  efficiencyScorePct: number | null;
}

export interface StorageRecord {
  _id: string;
  bayCode: string;
  storageLocation: string;
  industryId: string;
  industryName: string;
  capacityKg: number;
  currentQuantityKg: number;
  storageDate: string;
  sludgeCategory: string;
  moistureContentPct: number;
  maxAllowedDurationDays: number;
  utilisationPct: number;
  storageDurationDays: number;
  leachateLogs: Array<{
    loggedAt: string;
    detected: boolean;
    phLevel?: number;
    actionTaken: string;
    loggedBy: string;
  }>;
  odourLogs: Array<{
    loggedAt: string;
    intensity: 'None' | 'Mild' | 'Moderate' | 'Severe';
    notes: string;
    loggedBy: string;
  }>;
  status: 'Normal' | 'Near Capacity' | 'Duration Warning' | 'Critical';
}

export interface TransportationRecord {
  _id: string;
  manifestNumber: string;
  industryId: string;
  industryName: string;
  storageBayCode?: string;
  vehicleRegistration: string;
  transporterName: string;
  transporterAuthNo: string;
  driverName: string;
  driverPhone: string;
  dispatchDateTime: string;
  sludgeQuantityKg: number;
  destinationFacility: string;
  shipmentStatus: 'Scheduled' | 'In Transit' | 'Delivered' | 'Verified';
  deliveryConfirmedAt?: string;
  deliveryRemarks?: string;
  documentUrl?: string;
  documentName?: string;
  recordedBy: string;
}

export interface DisposalRecord {
  _id: string;
  disposalRefNo: string;
  industryId: string;
  industryName: string;
  transportationId?: string;
  manifestNumber: string;
  disposalFacilityName: string;
  facilityAuthDetails: string;
  disposalMethod: string;
  quantityDisposedKg: number;
  disposalDate: string;
  certificateUrl?: string;
  certificateName?: string;
  verificationStatus: 'Pending' | 'Verified' | 'Attention Required';
  verifiedBy?: string;
  verifiedAt?: string;
  remarks?: string;
}

export interface ComplianceRecord {
  _id: string;
  recordCode: string;
  industryId: string;
  industryName: string;
  authority: 'CPCB' | 'KSPCB' | 'MOEFCC' | 'Internal EHS';
  category: string;
  title: string;
  referenceNumber: string;
  issueDate: string;
  expiryDate: string;
  documentUrl?: string;
  documentName?: string;
  checklistCompleted: boolean;
  requiredDocumentsPresent: boolean;
  status: 'Verified' | 'Pending' | 'Attention Required';
  notes: string;
  reviewedBy?: string;
}

export interface SafetyInspection {
  _id: string;
  inspectionCode: string;
  industryId: string;
  industryName: string;
  inspectionDate: string;
  inspectorName: string;
  areaInspected: string;
  ppeCompliancePct: number;
  ppeVerified: boolean;
  leachateContainmentOk: boolean;
  ventilationOdourControlOk: boolean;
  incidentReported: boolean;
  incidentSummary?: string;
  correctiveAction?: string;
  status: 'Verified' | 'Pending' | 'Attention Required';
}

export interface AppNotification {
  _id: string;
  title: string;
  message: string;
  severity: 'info' | 'warning' | 'critical';
  module: string;
  read: boolean;
  createdAt: string;
}

export interface AuditLog {
  _id: string;
  actorName: string;
  actorRole: UserRole;
  action: string;
  module: string;
  details: string;
  createdAt: string;
}

export interface SystemSettings {
  _id: string;
  configuredBy: string;
  storageDurationWarningDays: number;
  storageCapacityAlertPct: number;
  moistureAlertThresholdPct: number;
  dailySludgeSpikeKg: number;
  baselineDisposalCostPerKgInr: number;
  characterisationLimits: {
    pH: { min?: number; max?: number; unit: string; standardReference: string };
    codMgL: { max?: number; unit: string; standardReference: string };
    oilAndGreaseMgKg: { max?: number; unit: string; standardReference: string };
    phenolMgKg: { max?: number; unit: string; standardReference: string };
    sulphideMgKg: { max?: number; unit: string; standardReference: string };
    chromiumMgKg: { max?: number; unit: string; standardReference: string };
    leadMgKg: { max?: number; unit: string; standardReference: string };
  };
  complianceChecklistItems: string[];
}
