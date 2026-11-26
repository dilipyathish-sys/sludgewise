export type UserRole = 'Administrator' | 'ETP Operator' | 'Environmental Officer';

export interface BaseDocument {
  _id: string;
  createdAt: string;
  updatedAt: string;
}

export interface UserDoc extends BaseDocument {
  username?: string;
  employerCode?: string;
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  department: string;
  industryId?: string;
  active: boolean;
  isDemoProfile?: boolean;
}

export interface IndustryDoc extends BaseDocument {
  name: string;
  code: string;
  sector: string;
  location: string;
  pcbConsentNo: string;
  consentValidUntil: string;
  contactOfficer: string;
  status: 'Active' | 'Inactive';
}

export interface ETPUnitDoc extends BaseDocument {
  unitCode: string;
  name: string;
  industryId: string;
  industryName: string;
  designCapacityM3Day: number;
  treatmentProcess: string;
  status: 'Operational' | 'Maintenance' | 'Standby';
}

export interface SludgeRecordDoc extends BaseDocument {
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

export interface HeavyMetals {
  chromiumMgKg?: number;
  leadMgKg?: number;
  nickelMgKg?: number;
  zincMgKg?: number;
  copperMgKg?: number;
  arsenicMgKg?: number;
}

export interface CharacterisationRecordDoc extends BaseDocument {
  sampleId: string;
  industryId: string;
  industryName: string;
  etpUnitCode: string;
  sampleDate: string;
  laboratoryName: string;
  // Physical
  wetSludgeMassKg?: number;
  drySolidsMassKg?: number;
  moistureContentPct: number;
  totalSolidsPct: number;
  solidsCalculationBasis: 'Calculated from Mass' | 'Measured Lab Value';
  sludgeDensityKgM3: number;
  colour: string;
  texture: string;
  odour: string;
  // Chemical
  pH: number;
  codMgL: number;
  oilAndGreaseMgKg: number;
  phenolMgKg: number;
  sulphideMgKg: number;
  heavyMetals: HeavyMetals;
  reportFileUrl?: string;
  reportFileName?: string;
  flaggedParameters: string[];
  attentionRequired: boolean;
  recordedBy: string;
}

export interface ProcessingRecordDoc extends BaseDocument {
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
  // Calculated fields
  moistureReductionPct: number | null;
  massReductionPct: number | null;
  estimatedVolumeReductionPct: number | null;
  processingCostPerKg: number | null;
  efficiencyScorePct: number | null;
}

export interface LeachateLog {
  loggedAt: string;
  detected: boolean;
  phLevel?: number;
  actionTaken: string;
  loggedBy: string;
}

export interface OdourLog {
  loggedAt: string;
  intensity: 'None' | 'Mild' | 'Moderate' | 'Severe';
  notes: string;
  loggedBy: string;
}

export interface StorageRecordDoc extends BaseDocument {
  bayCode: string;
  storageLocation: string;
  industryId: string;
  industryName: string;
  capacityKg: number;
  currentQuantityKg: number;
  storageDate: string;
  sludgeCategory: 'Chemical ETP Cake' | 'Biological Dewatered' | 'Oily Sludge' | 'Heavy Metal Sludge';
  moistureContentPct: number;
  maxAllowedDurationDays: number;
  utilisationPct: number;
  storageDurationDays: number;
  leachateLogs: LeachateLog[];
  odourLogs: OdourLog[];
  status: 'Normal' | 'Near Capacity' | 'Duration Warning' | 'Critical';
}

export interface TransportationRecordDoc extends BaseDocument {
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

export interface DisposalRecordDoc extends BaseDocument {
  disposalRefNo: string;
  industryId: string;
  industryName: string;
  transportationId?: string;
  manifestNumber: string;
  disposalFacilityName: string;
  facilityAuthDetails: string;
  disposalMethod: 'TSDF Secured Landfill' | 'Co-processing in Cement Kiln' | 'Incineration' | 'Resource Recovery';
  quantityDisposedKg: number;
  disposalDate: string;
  certificateUrl?: string;
  certificateName?: string;
  verificationStatus: 'Pending' | 'Verified' | 'Attention Required';
  verifiedBy?: string;
  verifiedAt?: string;
  remarks?: string;
}

export interface ComplianceRecordDoc extends BaseDocument {
  recordCode: string;
  industryId: string;
  industryName: string;
  authority: 'CPCB' | 'KSPCB' | 'MOEFCC' | 'Internal EHS';
  category:
    | 'Hazardous Waste Authorisation'
    | 'Annual Return (Form-4)'
    | 'Transport Manifest (Form-10)'
    | 'Storage & Leachate Control'
    | 'Disposal Certificate Verification';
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

export interface SafetyInspectionDoc extends BaseDocument {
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

export interface NotificationDoc extends BaseDocument {
  title: string;
  message: string;
  severity: 'info' | 'warning' | 'critical';
  module: string;
  read: boolean;
  targetRoles: UserRole[];
}

export interface AuditLogDoc extends BaseDocument {
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  action: string;
  module: string;
  entityId?: string;
  details: string;
}

export interface ParameterThreshold {
  min?: number;
  max?: number;
  unit: string;
  standardReference: string;
}

export interface SystemSettingDoc extends BaseDocument {
  key: string;
  configuredBy: string;
  storageDurationWarningDays: number;
  storageCapacityAlertPct: number;
  moistureAlertThresholdPct: number;
  dailySludgeSpikeKg: number;
  baselineDisposalCostPerKgInr: number;
  characterisationLimits: {
    pH: ParameterThreshold;
    codMgL: ParameterThreshold;
    oilAndGreaseMgKg: ParameterThreshold;
    phenolMgKg: ParameterThreshold;
    sulphideMgKg: ParameterThreshold;
    chromiumMgKg: ParameterThreshold;
    leadMgKg: ParameterThreshold;
  };
  complianceChecklistItems: string[];
}
