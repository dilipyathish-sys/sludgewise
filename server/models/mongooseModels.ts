import mongoose, { Schema } from 'mongoose';

const UserSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    role: {
      type: String,
      enum: ['Administrator', 'ETP Operator', 'Environmental Officer'],
      required: true,
    },
    department: { type: String, default: 'ETP Operations' },
    industryId: { type: String },
    active: { type: Boolean, default: true },
    isDemoProfile: { type: Boolean, default: false },
  },
  { timestamps: true }
);

const IndustrySchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    code: { type: String, required: true, trim: true },
    sector: { type: String, required: true },
    location: { type: String, required: true },
    pcbConsentNo: { type: String, required: true },
    consentValidUntil: { type: String, required: true },
    contactOfficer: { type: String, required: true },
    status: { type: String, enum: ['Active', 'Inactive'], default: 'Active' },
  },
  { timestamps: true }
);

const ETPUnitSchema = new Schema(
  {
    unitCode: { type: String, required: true, trim: true },
    name: { type: String, required: true },
    industryId: { type: String, required: true },
    industryName: { type: String, required: true },
    designCapacityM3Day: { type: Number, required: true, min: 0 },
    treatmentProcess: { type: String, required: true },
    status: { type: String, enum: ['Operational', 'Maintenance', 'Standby'], default: 'Operational' },
  },
  { timestamps: true }
);

const SludgeRecordSchema = new Schema(
  {
    industryId: { type: String, required: true },
    industryName: { type: String, required: true },
    etpUnitId: { type: String, required: true },
    etpUnitCode: { type: String, required: true },
    recordedAt: { type: String, required: true },
    wastewaterTreatedM3: { type: Number, required: true, min: 0 },
    sludgeGeneratedKg: { type: Number, required: true, min: 0 },
    moistureContentPct: { type: Number, required: true, min: 0, max: 100 },
    generationSource: { type: String, required: true },
    treatmentChemicalsUsed: { type: String, default: '' },
    operatorRemarks: { type: String, default: '' },
    generationRateKgPerM3: { type: Number, default: null },
    rateCalculationStatus: { type: String, enum: ['Calculated', 'Unavailable'], default: 'Calculated' },
    recordedBy: { type: String, required: true },
  },
  { timestamps: true }
);

const CharacterisationRecordSchema = new Schema(
  {
    sampleId: { type: String, required: true },
    industryId: { type: String, required: true },
    industryName: { type: String, required: true },
    etpUnitCode: { type: String, required: true },
    sampleDate: { type: String, required: true },
    laboratoryName: { type: String, required: true },
    wetSludgeMassKg: { type: Number },
    drySolidsMassKg: { type: Number },
    moistureContentPct: { type: Number, required: true },
    totalSolidsPct: { type: Number, required: true },
    solidsCalculationBasis: {
      type: String,
      enum: ['Calculated from Mass', 'Measured Lab Value'],
      required: true,
    },
    sludgeDensityKgM3: { type: Number, required: true },
    colour: { type: String, required: true },
    texture: { type: String, required: true },
    odour: { type: String, required: true },
    pH: { type: Number, required: true },
    codMgL: { type: Number, required: true },
    oilAndGreaseMgKg: { type: Number, required: true },
    phenolMgKg: { type: Number, required: true },
    sulphideMgKg: { type: Number, required: true },
    heavyMetals: { type: Schema.Types.Mixed, default: {} },
    reportFileUrl: { type: String },
    reportFileName: { type: String },
    flaggedParameters: { type: [String], default: [] },
    attentionRequired: { type: Boolean, default: false },
    recordedBy: { type: String, required: true },
  },
  { timestamps: true }
);

const ProcessingRecordSchema = new Schema(
  {
    batchId: { type: String, required: true },
    industryId: { type: String, required: true },
    industryName: { type: String, required: true },
    etpUnitCode: { type: String, required: true },
    processStage: {
      type: String,
      enum: [
        'Sludge Thickening',
        'Sludge Dewatering',
        'Sludge Drying',
        'Chemical Conditioning',
        'Mechanical Processing',
      ],
      required: true,
    },
    processedAt: { type: String, required: true },
    inputSludgeKg: { type: Number, required: true },
    outputSludgeKg: { type: Number, required: true },
    initialMoisturePct: { type: Number, required: true },
    finalMoisturePct: { type: Number, required: true },
    equipmentUsed: { type: String, required: true },
    chemicalConsumptionKg: { type: Number, default: 0 },
    chemicalName: { type: String, default: '' },
    processingTimeHours: { type: Number, required: true },
    operationalCostInr: { type: Number, required: true },
    operatorName: { type: String, required: true },
    moistureReductionPct: { type: Number, default: null },
    massReductionPct: { type: Number, default: null },
    estimatedVolumeReductionPct: { type: Number, default: null },
    processingCostPerKg: { type: Number, default: null },
    efficiencyScorePct: { type: Number, default: null },
  },
  { timestamps: true }
);

const StorageRecordSchema = new Schema(
  {
    bayCode: { type: String, required: true },
    storageLocation: { type: String, required: true },
    industryId: { type: String, required: true },
    industryName: { type: String, required: true },
    capacityKg: { type: Number, required: true },
    currentQuantityKg: { type: Number, required: true },
    storageDate: { type: String, required: true },
    sludgeCategory: { type: String, required: true },
    moistureContentPct: { type: Number, required: true },
    maxAllowedDurationDays: { type: Number, default: 90 },
    utilisationPct: { type: Number, default: 0 },
    storageDurationDays: { type: Number, default: 0 },
    leachateLogs: { type: [Schema.Types.Mixed], default: [] },
    odourLogs: { type: [Schema.Types.Mixed], default: [] },
    status: { type: String, default: 'Normal' },
  },
  { timestamps: true }
);

const TransportationRecordSchema = new Schema(
  {
    manifestNumber: { type: String, required: true },
    industryId: { type: String, required: true },
    industryName: { type: String, required: true },
    storageBayCode: { type: String },
    vehicleRegistration: { type: String, required: true },
    transporterName: { type: String, required: true },
    transporterAuthNo: { type: String, required: true },
    driverName: { type: String, required: true },
    driverPhone: { type: String, required: true },
    dispatchDateTime: { type: String, required: true },
    sludgeQuantityKg: { type: Number, required: true },
    destinationFacility: { type: String, required: true },
    shipmentStatus: {
      type: String,
      enum: ['Scheduled', 'In Transit', 'Delivered', 'Verified'],
      default: 'Scheduled',
    },
    deliveryConfirmedAt: { type: String },
    deliveryRemarks: { type: String },
    documentUrl: { type: String },
    documentName: { type: String },
    recordedBy: { type: String, required: true },
  },
  { timestamps: true }
);

const DisposalRecordSchema = new Schema(
  {
    disposalRefNo: { type: String, required: true },
    industryId: { type: String, required: true },
    industryName: { type: String, required: true },
    transportationId: { type: String },
    manifestNumber: { type: String, required: true },
    disposalFacilityName: { type: String, required: true },
    facilityAuthDetails: { type: String, required: true },
    disposalMethod: { type: String, required: true },
    quantityDisposedKg: { type: Number, required: true },
    disposalDate: { type: String, required: true },
    certificateUrl: { type: String },
    certificateName: { type: String },
    verificationStatus: {
      type: String,
      enum: ['Pending', 'Verified', 'Attention Required'],
      default: 'Pending',
    },
    verifiedBy: { type: String },
    verifiedAt: { type: String },
    remarks: { type: String },
  },
  { timestamps: true }
);

const ComplianceRecordSchema = new Schema(
  {
    recordCode: { type: String, required: true },
    industryId: { type: String, required: true },
    industryName: { type: String, required: true },
    authority: { type: String, required: true },
    category: { type: String, required: true },
    title: { type: String, required: true },
    referenceNumber: { type: String, required: true },
    issueDate: { type: String, required: true },
    expiryDate: { type: String, required: true },
    documentUrl: { type: String },
    documentName: { type: String },
    checklistCompleted: { type: Boolean, default: false },
    requiredDocumentsPresent: { type: Boolean, default: false },
    status: { type: String, enum: ['Verified', 'Pending', 'Attention Required'], default: 'Pending' },
    notes: { type: String, default: '' },
    reviewedBy: { type: String },
  },
  { timestamps: true }
);

const SafetyInspectionSchema = new Schema(
  {
    inspectionCode: { type: String, required: true },
    industryId: { type: String, required: true },
    industryName: { type: String, required: true },
    inspectionDate: { type: String, required: true },
    inspectorName: { type: String, required: true },
    areaInspected: { type: String, required: true },
    ppeCompliancePct: { type: Number, required: true },
    ppeVerified: { type: Boolean, default: false },
    leachateContainmentOk: { type: Boolean, default: true },
    ventilationOdourControlOk: { type: Boolean, default: true },
    incidentReported: { type: Boolean, default: false },
    incidentSummary: { type: String },
    correctiveAction: { type: String },
    status: { type: String, enum: ['Verified', 'Pending', 'Attention Required'], default: 'Pending' },
  },
  { timestamps: true }
);

const NotificationSchema = new Schema(
  {
    title: { type: String, required: true },
    message: { type: String, required: true },
    severity: { type: String, enum: ['info', 'warning', 'critical'], default: 'info' },
    module: { type: String, required: true },
    read: { type: Boolean, default: false },
    targetRoles: { type: [String], default: ['Administrator', 'ETP Operator', 'Environmental Officer'] },
  },
  { timestamps: true }
);

const AuditLogSchema = new Schema(
  {
    actorId: { type: String, required: true },
    actorName: { type: String, required: true },
    actorRole: { type: String, required: true },
    action: { type: String, required: true },
    module: { type: String, required: true },
    entityId: { type: String },
    details: { type: String, required: true },
  },
  { timestamps: true }
);

const SystemSettingSchema = new Schema(
  {
    key: { type: String, required: true, unique: true },
    configuredBy: { type: String, required: true },
    storageDurationWarningDays: { type: Number, default: 75 },
    storageCapacityAlertPct: { type: Number, default: 80 },
    moistureAlertThresholdPct: { type: Number, default: 95 },
    dailySludgeSpikeKg: { type: Number, default: 4200 },
    baselineDisposalCostPerKgInr: { type: Number, default: 14.5 },
    characterisationLimits: { type: Schema.Types.Mixed, required: true },
    complianceChecklistItems: { type: [String], default: [] },
  },
  { timestamps: true }
);

export const MongooseModels = {
  users: mongoose.models.User || mongoose.model('User', UserSchema),
  industries: mongoose.models.Industry || mongoose.model('Industry', IndustrySchema),
  etpUnits: mongoose.models.ETPUnit || mongoose.model('ETPUnit', ETPUnitSchema),
  sludgeRecords: mongoose.models.SludgeRecord || mongoose.model('SludgeRecord', SludgeRecordSchema),
  characterisationRecords:
    mongoose.models.CharacterisationRecord ||
    mongoose.model('CharacterisationRecord', CharacterisationRecordSchema),
  processingRecords:
    mongoose.models.ProcessingRecord || mongoose.model('ProcessingRecord', ProcessingRecordSchema),
  storageRecords: mongoose.models.StorageRecord || mongoose.model('StorageRecord', StorageRecordSchema),
  transportationRecords:
    mongoose.models.TransportationRecord ||
    mongoose.model('TransportationRecord', TransportationRecordSchema),
  disposalRecords:
    mongoose.models.DisposalRecord || mongoose.model('DisposalRecord', DisposalRecordSchema),
  complianceRecords:
    mongoose.models.ComplianceRecord || mongoose.model('ComplianceRecord', ComplianceRecordSchema),
  safetyInspections:
    mongoose.models.SafetyInspection || mongoose.model('SafetyInspection', SafetyInspectionSchema),
  notifications: mongoose.models.Notification || mongoose.model('Notification', NotificationSchema),
  auditLogs: mongoose.models.AuditLog || mongoose.model('AuditLog', AuditLogSchema),
  systemSettings:
    mongoose.models.SystemSetting || mongoose.model('SystemSetting', SystemSettingSchema),
};
