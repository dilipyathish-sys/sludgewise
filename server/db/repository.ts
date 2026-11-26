import crypto from 'crypto';
import fs from 'fs';
import mongoose from 'mongoose';
import path from 'path';
import bcrypt from 'bcryptjs';
import { MongooseModels } from '../models/mongooseModels.ts';
import type {
  AuditLogDoc,
  BaseDocument,
  CharacterisationRecordDoc,
  ComplianceRecordDoc,
  DisposalRecordDoc,
  ETPUnitDoc,
  IndustryDoc,
  NotificationDoc,
  ProcessingRecordDoc,
  SafetyInspectionDoc,
  SludgeRecordDoc,
  StorageRecordDoc,
  SystemSettingDoc,
  TransportationRecordDoc,
  UserDoc,
} from '../types/index.ts';

export interface DatabaseStore {
  users: UserDoc[];
  industries: IndustryDoc[];
  etpUnits: ETPUnitDoc[];
  sludgeRecords: SludgeRecordDoc[];
  characterisationRecords: CharacterisationRecordDoc[];
  processingRecords: ProcessingRecordDoc[];
  storageRecords: StorageRecordDoc[];
  transportationRecords: TransportationRecordDoc[];
  disposalRecords: DisposalRecordDoc[];
  complianceRecords: ComplianceRecordDoc[];
  safetyInspections: SafetyInspectionDoc[];
  notifications: NotificationDoc[];
  auditLogs: AuditLogDoc[];
  systemSettings: SystemSettingDoc[];
}

export type CollectionName = keyof DatabaseStore;

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'sludgewise-db.json');

let useMongo = false;
let memoryStore: DatabaseStore | null = null;

function emptyStore(): DatabaseStore {
  return {
    users: [],
    industries: [],
    etpUnits: [],
    sludgeRecords: [],
    characterisationRecords: [],
    processingRecords: [],
    storageRecords: [],
    transportationRecords: [],
    disposalRecords: [],
    complianceRecords: [],
    safetyInspections: [],
    notifications: [],
    auditLogs: [],
    systemSettings: [],
  };
}

/**
 * Prevents NoSQL operator injection by rejecting object keys beginning with '$' or containing '.'.
 */
export function sanitizePlainObject<T extends Record<string, unknown>>(obj: T): T {
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (k.startsWith('$') || k.includes('.')) continue;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      clean[k] = sanitizePlainObject(v as Record<string, unknown>);
    } else {
      clean[k] = v;
    }
  }
  return clean as T;
}

function loadLocalStore(): DatabaseStore {
  if (memoryStore) return memoryStore;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (fs.existsSync(DB_FILE)) {
    try {
      const raw = fs.readFileSync(DB_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<DatabaseStore>;
      memoryStore = { ...emptyStore(), ...parsed };
      return memoryStore;
    } catch {
      memoryStore = emptyStore();
    }
  } else {
    memoryStore = emptyStore();
  }
  return memoryStore;
}

function persistLocalStore(): void {
  if (!memoryStore) return;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpFile = `${DB_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(memoryStore, null, 2), 'utf-8');
  fs.renameSync(tmpFile, DB_FILE);
}

function matchesFilter<T extends Record<string, unknown>>(doc: T, filter: Record<string, unknown>): boolean {
  for (const [key, val] of Object.entries(filter)) {
    if (val === undefined) continue;
    if (doc[key] !== val) return false;
  }
  return true;
}

function serializeMongoDoc<T>(doc: unknown): T {
  const plain = typeof (doc as { toObject?: () => unknown }).toObject === 'function'
    ? (doc as { toObject: () => Record<string, unknown> }).toObject()
    : (doc as Record<string, unknown>);
  return {
    ...plain,
    _id: String(plain._id),
    createdAt: plain.createdAt ? new Date(plain.createdAt as string).toISOString() : new Date().toISOString(),
    updatedAt: plain.updatedAt ? new Date(plain.updatedAt as string).toISOString() : new Date().toISOString(),
  } as unknown as T;
}

class CollectionRepo<K extends CollectionName, Doc extends DatabaseStore[K][number]> {
  constructor(private name: K) {}

  async find(filter: Record<string, unknown> = {}): Promise<Doc[]> {
    const safeFilter = sanitizePlainObject(filter);
    if (useMongo) {
      const model = MongooseModels[this.name] as mongoose.Model<unknown>;
      const docs = await model.find(safeFilter).lean();
      return docs.map((d) => serializeMongoDoc<Doc>(d));
    }
    const store = loadLocalStore();
    return (store[this.name] as unknown as Doc[]).filter((item) =>
      matchesFilter(item as unknown as Record<string, unknown>, safeFilter)
    );
  }

  async findOne(filter: Record<string, unknown>): Promise<Doc | null> {
    const safeFilter = sanitizePlainObject(filter);
    if (useMongo) {
      const model = MongooseModels[this.name] as mongoose.Model<unknown>;
      const doc = await model.findOne(safeFilter).lean();
      return doc ? serializeMongoDoc<Doc>(doc) : null;
    }
    const results = await this.find(safeFilter);
    return results[0] ?? null;
  }

  async findById(id: string): Promise<Doc | null> {
    if (!id || typeof id !== 'string') return null;
    if (useMongo) {
      if (!mongoose.Types.ObjectId.isValid(id)) return null;
      const model = MongooseModels[this.name] as mongoose.Model<unknown>;
      const doc = await model.findById(id).lean();
      return doc ? serializeMongoDoc<Doc>(doc) : null;
    }
    const store = loadLocalStore();
    return (store[this.name] as unknown as Doc[]).find((d) => d._id === id) ?? null;
  }

  async create(payload: Omit<Doc, keyof BaseDocument>): Promise<Doc> {
    const safePayload = sanitizePlainObject(payload as unknown as Record<string, unknown>);
    if (useMongo) {
      const model = MongooseModels[this.name] as mongoose.Model<unknown>;
      const created = await model.create(safePayload);
      return serializeMongoDoc<Doc>(created);
    }
    const store = loadLocalStore();
    const now = new Date().toISOString();
    const newDoc = {
      ...safePayload,
      _id: crypto.randomUUID(),
      createdAt: now,
      updatedAt: now,
    } as unknown as Doc;
    (store[this.name] as unknown as Doc[]).push(newDoc);
    persistLocalStore();
    return newDoc;
  }

  async findByIdAndUpdate(
    id: string,
    updates: Partial<Omit<Doc, '_id' | 'createdAt' | 'updatedAt'>>
  ): Promise<Doc | null> {
    const safeUpdates = sanitizePlainObject(updates as unknown as Record<string, unknown>);
    if (useMongo) {
      if (!mongoose.Types.ObjectId.isValid(id)) return null;
      const model = MongooseModels[this.name] as mongoose.Model<unknown>;
      const updated = await model
        .findByIdAndUpdate(id, { $set: safeUpdates }, { new: true, runValidators: true })
        .lean();
      return updated ? serializeMongoDoc<Doc>(updated) : null;
    }
    const store = loadLocalStore();
    const list = store[this.name] as unknown as Doc[];
    const idx = list.findIndex((d) => d._id === id);
    if (idx === -1) return null;
    const updated = {
      ...list[idx],
      ...safeUpdates,
      _id: list[idx]._id,
      createdAt: list[idx].createdAt,
      updatedAt: new Date().toISOString(),
    } as Doc;
    list[idx] = updated;
    persistLocalStore();
    return updated;
  }

  async findByIdAndDelete(id: string): Promise<boolean> {
    if (useMongo) {
      if (!mongoose.Types.ObjectId.isValid(id)) return false;
      const model = MongooseModels[this.name] as mongoose.Model<unknown>;
      const res = await model.findByIdAndDelete(id);
      return Boolean(res);
    }
    const store = loadLocalStore();
    const list = store[this.name] as unknown as Doc[];
    const idx = list.findIndex((d) => d._id === id);
    if (idx === -1) return false;
    list.splice(idx, 1);
    persistLocalStore();
    return true;
  }

  async deleteMany(filter: Record<string, unknown> = {}): Promise<number> {
    const safeFilter = sanitizePlainObject(filter);
    if (useMongo) {
      const model = MongooseModels[this.name] as mongoose.Model<unknown>;
      const res = await model.deleteMany(safeFilter);
      return res.deletedCount ?? 0;
    }
    const store = loadLocalStore();
    const list = store[this.name] as unknown as Doc[];
    if (Object.keys(safeFilter).length === 0) {
      const count = list.length;
      (store[this.name] as unknown as Doc[]) = [];
      persistLocalStore();
      return count;
    }
    const remaining = list.filter(
      (item) => !matchesFilter(item as unknown as Record<string, unknown>, safeFilter)
    );
    const removed = list.length - remaining.length;
    if (removed > 0) {
      (store[this.name] as unknown as Doc[]) = remaining;
      persistLocalStore();
    }
    return removed;
  }

  async countDocuments(filter: Record<string, unknown> = {}): Promise<number> {
    const items = await this.find(filter);
    return items.length;
  }
}

export const db = {
  users: new CollectionRepo<'users', UserDoc>('users'),
  industries: new CollectionRepo<'industries', IndustryDoc>('industries'),
  etpUnits: new CollectionRepo<'etpUnits', ETPUnitDoc>('etpUnits'),
  sludgeRecords: new CollectionRepo<'sludgeRecords', SludgeRecordDoc>('sludgeRecords'),
  characterisationRecords: new CollectionRepo<'characterisationRecords', CharacterisationRecordDoc>(
    'characterisationRecords'
  ),
  processingRecords: new CollectionRepo<'processingRecords', ProcessingRecordDoc>('processingRecords'),
  storageRecords: new CollectionRepo<'storageRecords', StorageRecordDoc>('storageRecords'),
  transportationRecords: new CollectionRepo<'transportationRecords', TransportationRecordDoc>(
    'transportationRecords'
  ),
  disposalRecords: new CollectionRepo<'disposalRecords', DisposalRecordDoc>('disposalRecords'),
  complianceRecords: new CollectionRepo<'complianceRecords', ComplianceRecordDoc>('complianceRecords'),
  safetyInspections: new CollectionRepo<'safetyInspections', SafetyInspectionDoc>('safetyInspections'),
  notifications: new CollectionRepo<'notifications', NotificationDoc>('notifications'),
  auditLogs: new CollectionRepo<'auditLogs', AuditLogDoc>('auditLogs'),
  systemSettings: new CollectionRepo<'systemSettings', SystemSettingDoc>('systemSettings'),
};

export async function initializeDatabase(): Promise<{ mode: 'mongodb' | 'local-store' }> {
  const mongoUri = process.env.MONGODB_URI?.trim();
  if (mongoUri) {
    try {
      await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 5000 });
      useMongo = true;
      await seedInitialDataIfEmpty();
      return { mode: 'mongodb' };
    } catch (err) {
      console.warn('MongoDB connection failed, falling back to local persistent store:', (err as Error).message);
      useMongo = false;
    }
  }
  loadLocalStore();
  await seedInitialDataIfEmpty();
  return { mode: 'local-store' };
}

function daysAgoIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString();
}

function daysFromNowIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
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

interface BaselineRefs {
  ind1: IndustryDoc;
  ind2: IndustryDoc;
  ind3: IndustryDoc;
  etp1: ETPUnitDoc;
  etp2: ETPUnitDoc;
  etp3: ETPUnitDoc;
  etp4: ETPUnitDoc;
}

async function seedDefaultSettings(): Promise<void> {
  const existingSettings = await db.systemSettings.countDocuments();
  if (existingSettings > 0) return;
  await db.systemSettings.create({
    key: 'default',
    configuredBy: 'System Initialization',
    storageDurationWarningDays: 75,
    storageCapacityAlertPct: 80,
    moistureAlertThresholdPct: 95,
    dailySludgeSpikeKg: 4200,
    baselineDisposalCostPerKgInr: 14.5,
    characterisationLimits: {
      pH: { min: 5.5, max: 9.0, unit: 'pH', standardReference: 'CPCB Schedule II (Admin Configured)' },
      codMgL: { max: 2500, unit: 'mg/L', standardReference: 'Plant Internal ETP Target' },
      oilAndGreaseMgKg: { max: 5000, unit: 'mg/kg', standardReference: 'Hazardous Waste Class Limit' },
      phenolMgKg: { max: 50, unit: 'mg/kg', standardReference: 'CPCB Leachate Guidance' },
      sulphideMgKg: { max: 120, unit: 'mg/kg', standardReference: 'Odour & Gas Safety Threshold' },
      chromiumMgKg: { max: 500, unit: 'mg/kg', standardReference: 'Heavy Metal Sludge Cap' },
      leadMgKg: { max: 250, unit: 'mg/kg', standardReference: 'Heavy Metal Sludge Cap' },
    },
    complianceChecklistItems: [
      'Valid KSPCB/CPCB Hazardous Waste Authorisation on file',
      'Form-10 Manifest signed by Generator, Transporter & TSDF',
      'Secondary containment & leachate sump inspection logged',
      'Annual Return (Form-4) filed prior to June 30 deadline',
      'Operator PPE & H2S/odour monitoring verified',
    ],
  });
}

async function seedDefaultUsers(): Promise<void> {
  const userCount = await db.users.countDocuments();
  if (userCount > 0) return;
  const demoSecret = await bcrypt.hash(crypto.randomBytes(24).toString('hex'), 10);
  await db.users.create({
    name: 'Ananya Deshmukh',
    email: 'admin@sludgewise.in',
    passwordHash: demoSecret,
    role: 'Administrator',
    department: 'Plant EHS & Administration',
    active: true,
    isDemoProfile: true,
  });
  await db.users.create({
    name: 'Rajesh Kulkarni',
    email: 'operator@sludgewise.in',
    passwordHash: demoSecret,
    role: 'ETP Operator',
    department: 'ETP Operations Bay A',
    active: true,
    isDemoProfile: true,
  });
  await db.users.create({
    name: 'Dr. Meera Nair',
    email: 'officer@sludgewise.in',
    passwordHash: demoSecret,
    role: 'Environmental Officer',
    department: 'Environmental Compliance & Lab',
    active: true,
    isDemoProfile: true,
  });
}

async function ensureBaselineIndustriesAndUnits(): Promise<BaselineRefs> {
  let ind1 = await db.industries.findOne({ code: 'IND-KFC-01' });
  if (!ind1) {
    ind1 = await db.industries.create({
      name: 'Kaveri Fine Chemicals Ltd.',
      code: 'IND-KFC-01',
      sector: 'Specialty Chemicals & Dyes',
      location: 'Peenya Industrial Area, Bengaluru',
      pcbConsentNo: 'KSPCB/CFO/HWM/2025/4812',
      consentValidUntil: daysFromNowIso(240),
      contactOfficer: 'Dr. Meera Nair',
      status: 'Active',
    });
  }

  let ind2 = await db.industries.findOne({ code: 'IND-DEA-02' });
  if (!ind2) {
    ind2 = await db.industries.create({
      name: 'Deccan Electroplating & Alloys',
      code: 'IND-DEA-02',
      sector: 'Metal Finishing & Surface Treatment',
      location: 'Bommasandra Phase II, Bengaluru',
      pcbConsentNo: 'KSPCB/CFO/HWM/2025/6190',
      consentValidUntil: daysFromNowIso(42),
      contactOfficer: 'Suresh Gowda',
      status: 'Active',
    });
  }

  let ind3 = await db.industries.findOne({ code: 'IND-SPI-03' });
  if (!ind3) {
    ind3 = await db.industries.create({
      name: 'Sahyadri Pharma Intermediates',
      code: 'IND-SPI-03',
      sector: 'Active Pharmaceutical Ingredients',
      location: 'Jigani Industrial Estate, Karnataka',
      pcbConsentNo: 'KSPCB/CFO/HWM/2026/1104',
      consentValidUntil: daysFromNowIso(410),
      contactOfficer: 'Kavitha Rao',
      status: 'Active',
    });
  }

  let etp1 = await db.etpUnits.findOne({ unitCode: 'ETP-KFC-A1' });
  if (!etp1) {
    etp1 = await db.etpUnits.create({
      unitCode: 'ETP-KFC-A1',
      name: 'Primary Physico-Chemical Clarifier',
      industryId: ind1._id,
      industryName: ind1.name,
      designCapacityM3Day: 450,
      treatmentProcess: 'Lime-Alum Coagulation + Lamella Clarifier',
      status: 'Operational',
    });
  }

  let etp2 = await db.etpUnits.findOne({ unitCode: 'ETP-KFC-B2' });
  if (!etp2) {
    etp2 = await db.etpUnits.create({
      unitCode: 'ETP-KFC-B2',
      name: 'Biological Aeration & MBR Line',
      industryId: ind1._id,
      industryName: ind1.name,
      designCapacityM3Day: 300,
      treatmentProcess: 'Activated Sludge + Membrane Bioreactor',
      status: 'Operational',
    });
  }

  let etp3 = await db.etpUnits.findOne({ unitCode: 'ETP-DEA-01' });
  if (!etp3) {
    etp3 = await db.etpUnits.create({
      unitCode: 'ETP-DEA-01',
      name: 'Heavy Metal Precipitation Unit',
      industryId: ind2._id,
      industryName: ind2.name,
      designCapacityM3Day: 180,
      treatmentProcess: 'Hexavalent Cr Reduction + Hydroxide Precipitation',
      status: 'Operational',
    });
  }

  let etp4 = await db.etpUnits.findOne({ unitCode: 'ETP-SPI-01' });
  if (!etp4) {
    etp4 = await db.etpUnits.create({
      unitCode: 'ETP-SPI-01',
      name: 'High-COD Solvent Stripper & UASB',
      industryId: ind3._id,
      industryName: ind3.name,
      designCapacityM3Day: 320,
      treatmentProcess: 'Anaerobic UASB + Secondary Clarifier',
      status: 'Operational',
    });
  }

  return { ind1, ind2, ind3, etp1, etp2, etp3, etp4 };
}

async function seedBaselineSludgeRecords({ ind1, ind2, ind3, etp1, etp2, etp3, etp4 }: BaselineRefs): Promise<void> {

  // 14 days of realistic daily sludge generation records
  const genSeed = [
    { days: 13, ind: ind1, unit: etp1, ww: 410, sludge: 3650, mc: 96.4, src: 'Primary Clarifier Underflow', chem: 'Hydrated Lime, PAC, Anionic Polyelectrolyte' },
    { days: 12, ind: ind2, unit: etp3, ww: 165, sludge: 2180, mc: 95.8, src: 'Hydroxide Settling Cone', chem: 'Sodium Metabisulphite, Caustic Soda, Polymer' },
    { days: 11, ind: ind3, unit: etp4, ww: 295, sludge: 2890, mc: 97.1, src: 'UASB Excess Biosolids', chem: 'Ferric Chloride, Cationic Flocculant' },
    { days: 10, ind: ind1, unit: etp2, ww: 280, sludge: 2420, mc: 97.4, src: 'Secondary MBR Waste Activated Sludge', chem: 'Cationic Polymer 0.15%' },
    { days: 9, ind: ind1, unit: etp1, ww: 425, sludge: 3910, mc: 96.2, src: 'Primary Clarifier Underflow', chem: 'Lime, Alum, Polyelectrolyte' },
    { days: 8, ind: ind2, unit: etp3, ww: 170, sludge: 2340, mc: 95.6, src: 'Chrome Reduction Tank Bottoms', chem: 'Ferrous Sulphate, Hydrated Lime' },
    { days: 7, ind: ind3, unit: etp4, ww: 310, sludge: 3120, mc: 96.9, src: 'Equalisation & Clarifier Sludge', chem: 'PAC, Cationic Polymer' },
    { days: 6, ind: ind1, unit: etp1, ww: 430, sludge: 4380, mc: 96.8, src: 'Batch Dyeing Effluent Surge', chem: 'High-dose PAC + Lime + Polymer' },
    { days: 5, ind: ind2, unit: etp3, ww: 160, sludge: 2050, mc: 95.3, src: 'Hydroxide Settling Cone', chem: 'NaOH, Polymer' },
    { days: 4, ind: ind1, unit: etp2, ww: 290, sludge: 2610, mc: 97.6, src: 'Secondary Biological Clarifier', chem: 'Cationic Polyelectrolyte' },
    { days: 3, ind: ind3, unit: etp4, ww: 305, sludge: 2980, mc: 96.5, src: 'UASB Excess Biosolids', chem: 'Ferric Chloride, Polymer' },
    { days: 2, ind: ind1, unit: etp1, ww: 415, sludge: 3820, mc: 96.1, src: 'Primary Clarifier Underflow', chem: 'Hydrated Lime, PAC' },
    { days: 1, ind: ind2, unit: etp3, ww: 172, sludge: 2490, mc: 95.9, src: 'Metal Hydroxide Thickener Feed', chem: 'Sodium Metabisulphite, Lime' },
    { days: 0, ind: ind1, unit: etp1, ww: 438, sludge: 4460, mc: 97.2, src: 'Primary Clarifier Underflow', chem: 'PAC, Hydrated Lime, Anionic Polymer' },
  ];

  for (const row of genSeed) {
    await db.sludgeRecords.create({
      industryId: row.ind._id,
      industryName: row.ind.name,
      etpUnitId: row.unit._id,
      etpUnitCode: row.unit.unitCode,
      recordedAt: daysAgoIso(row.days),
      wastewaterTreatedM3: row.ww,
      sludgeGeneratedKg: row.sludge,
      moistureContentPct: row.mc,
      generationSource: row.src,
      treatmentChemicalsUsed: row.chem,
      operatorRemarks: row.sludge > 4200 ? 'Elevated solids load from batch reactor washdown.' : 'Normal shift operation.',
      generationRateKgPerM3: Math.round((row.sludge / row.ww) * 100) / 100,
      rateCalculationStatus: 'Calculated',
      recordedBy: 'Rajesh Kulkarni',
    });
  }

  // Characterisation records
}

async function seedBaselineCharacterisation({ ind1, ind2, ind3, etp1, etp3, etp4 }: BaselineRefs): Promise<void> {
  await db.characterisationRecords.create({
    sampleId: 'LAB-2026-1101',
    industryId: ind1._id,
    industryName: ind1.name,
    etpUnitCode: etp1.unitCode,
    sampleDate: daysAgoIso(10).slice(0, 10),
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
    heavyMetals: { chromiumMgKg: 145, leadMgKg: 42, nickelMgKg: 68, zincMgKg: 210, copperMgKg: 95 },
    flaggedParameters: [],
    attentionRequired: false,
    recordedBy: 'Dr. Meera Nair',
  });

  await db.characterisationRecords.create({
    sampleId: 'LAB-2026-1108',
    industryId: ind2._id,
    industryName: ind2.name,
    etpUnitCode: etp3.unitCode,
    sampleDate: daysAgoIso(5).slice(0, 10),
    laboratoryName: 'Karnataka Analytical Testing Centre',
    wetSludgeMassKg: 1.0,
    drySolidsMassKg: 0.31,
    moistureContentPct: 69.0,
    totalSolidsPct: 31.0,
    solidsCalculationBasis: 'Calculated from Mass',
    sludgeDensityKgM3: 1240,
    colour: 'Greenish Slate',
    texture: 'Dense Hydroxide Paste',
    odour: 'Faint Metallic',
    pH: 8.6,
    codMgL: 1120,
    oilAndGreaseMgKg: 4250,
    phenolMgKg: 18,
    sulphideMgKg: 64,
    heavyMetals: { chromiumMgKg: 640, leadMgKg: 190, nickelMgKg: 310, zincMgKg: 420, copperMgKg: 185 },
    flaggedParameters: ['Chromium (640 mg/kg > 500 mg/kg)'],
    attentionRequired: true,
    recordedBy: 'Dr. Meera Nair',
  });

  await db.characterisationRecords.create({
    sampleId: 'LAB-2026-1114',
    industryId: ind3._id,
    industryName: ind3.name,
    etpUnitCode: etp4.unitCode,
    sampleDate: daysAgoIso(2).slice(0, 10),
    laboratoryName: 'NABL Accredited EnviroLab Bengaluru',
    moistureContentPct: 76.5,
    totalSolidsPct: 23.5,
    solidsCalculationBasis: 'Measured Lab Value',
    sludgeDensityKgM3: 1140,
    colour: 'Dark Amber-Black',
    texture: 'Viscous Wet Cake',
    odour: 'Pungent Sulphide',
    pH: 6.4,
    codMgL: 3180,
    oilAndGreaseMgKg: 5890,
    phenolMgKg: 68,
    sulphideMgKg: 158,
    heavyMetals: { chromiumMgKg: 88, leadMgKg: 29, nickelMgKg: 41, zincMgKg: 165, copperMgKg: 72 },
    flaggedParameters: [
      'COD (3180 mg/L > 2500 mg/L)',
      'Oil & Grease (5890 mg/kg > 5000 mg/kg)',
      'Phenol (68 mg/kg > 50 mg/kg)',
      'Sulphide (158 mg/kg > 120 mg/kg)',
    ],
    attentionRequired: true,
    recordedBy: 'Dr. Meera Nair',
  });

  // Processing records across all 5 stages
}

async function seedBaselineProcessing({ ind1, ind2, ind3, etp1, etp3, etp4 }: BaselineRefs): Promise<void> {
  const procSeed = [
    {
      batchId: 'PRC-2026-041',
      ind: ind1,
      unit: etp1,
      stage: 'Sludge Thickening' as const,
      days: 10,
      inKg: 18500,
      outKg: 8900,
      initMc: 97.0,
      finMc: 93.8,
      equip: 'Gravity Picket-Fence Thickener GT-01',
      chemKg: 14,
      chemName: 'Anionic Polyelectrolyte',
      hrs: 5.5,
      cost: 6200,
    },
    {
      batchId: 'PRC-2026-042',
      ind: ind1,
      unit: etp1,
      stage: 'Chemical Conditioning' as const,
      days: 9,
      inKg: 8900,
      outKg: 8750,
      initMc: 93.8,
      finMc: 92.5,
      equip: 'Flocculation Flash Mixer Tank FM-02',
      chemKg: 185,
      chemName: 'Hydrated Lime + Ferric Chloride',
      hrs: 2.0,
      cost: 8400,
    },
    {
      batchId: 'PRC-2026-043',
      ind: ind1,
      unit: etp1,
      stage: 'Sludge Dewatering' as const,
      days: 8,
      inKg: 8750,
      outKg: 2140,
      initMc: 92.5,
      finMc: 69.2,
      equip: 'Recessed Plate Filter Press FP-01 (12 bar)',
      chemKg: 12,
      chemName: 'Cationic Flocculant',
      hrs: 6.0,
      cost: 11800,
    },
    {
      batchId: 'PRC-2026-044',
      ind: ind2,
      unit: etp3,
      stage: 'Sludge Dewatering' as const,
      days: 6,
      inKg: 9400,
      outKg: 2480,
      initMc: 95.6,
      finMc: 66.5,
      equip: 'Membrane Squeeze Filter Press FP-02',
      chemKg: 22,
      chemName: 'PAC + Cationic Polymer',
      hrs: 5.0,
      cost: 12900,
    },
    {
      batchId: 'PRC-2026-045',
      ind: ind3,
      unit: etp4,
      stage: 'Mechanical Processing' as const,
      days: 4,
      inKg: 11200,
      outKg: 3150,
      initMc: 96.8,
      finMc: 74.0,
      equip: 'Horizontal Decanter Centrifuge DC-01',
      chemKg: 28,
      chemName: 'High-MW Cationic Polymer',
      hrs: 4.5,
      cost: 14500,
    },
    {
      batchId: 'PRC-2026-046',
      ind: ind1,
      unit: etp1,
      stage: 'Sludge Drying' as const,
      days: 2,
      inKg: 2140,
      outKg: 980,
      initMc: 69.2,
      finMc: 32.8,
      equip: 'Indirect Paddle Thermal Dryer TD-01',
      chemKg: 0,
      chemName: 'None (Thermal Evaporation)',
      hrs: 7.0,
      cost: 9600,
    },
  ];

  for (const p of procSeed) {
    const mRed = Math.round((p.initMc - p.finMc) * 100) / 100;
    const massRed = Math.round(((p.inKg - p.outKg) / p.inKg) * 10000) / 100;
    const rhoIn = 1000 + (100 - p.initMc) * 3.5;
    const rhoOut = 1000 + (100 - p.finMc) * 3.5;
    const volRed = Math.round(((p.inKg / rhoIn - p.outKg / rhoOut) / (p.inKg / rhoIn)) * 10000) / 100;
    const costPerKg = Math.round((p.cost / p.inKg) * 100) / 100;
    const eff = Math.round(Math.min(100, massRed * 0.7 + Math.max(0, mRed) * 0.3) * 100) / 100;

    await db.processingRecords.create({
      batchId: p.batchId,
      industryId: p.ind._id,
      industryName: p.ind.name,
      etpUnitCode: p.unit.unitCode,
      processStage: p.stage,
      processedAt: daysAgoIso(p.days),
      inputSludgeKg: p.inKg,
      outputSludgeKg: p.outKg,
      initialMoisturePct: p.initMc,
      finalMoisturePct: p.finMc,
      equipmentUsed: p.equip,
      chemicalConsumptionKg: p.chemKg,
      chemicalName: p.chemName,
      processingTimeHours: p.hrs,
      operationalCostInr: p.cost,
      operatorName: 'Rajesh Kulkarni',
      moistureReductionPct: mRed,
      massReductionPct: massRed,
      estimatedVolumeReductionPct: volRed,
      processingCostPerKg: costPerKg,
      efficiencyScorePct: eff,
    });
  }

  // Storage records
}

async function seedBaselineStorage({ ind1, ind2, ind3 }: BaselineRefs): Promise<void> {
  await db.storageRecords.create({
    bayCode: 'STOR-BAY-01',
    storageLocation: 'Covered Hazardous Shed A — Bay 1',
    industryId: ind1._id,
    industryName: ind1.name,
    capacityKg: 12000,
    currentQuantityKg: 9850,
    storageDate: daysAgoIso(45).slice(0, 10),
    sludgeCategory: 'Chemical ETP Cake',
    moistureContentPct: 68.5,
    maxAllowedDurationDays: 90,
    utilisationPct: 82.08,
    storageDurationDays: 45,
    leachateLogs: [
      { loggedAt: daysAgoIso(1), detected: false, phLevel: 7.2, actionTaken: 'Sump dry; containment intact', loggedBy: 'Rajesh Kulkarni' },
    ],
    odourLogs: [
      { loggedAt: daysAgoIso(1), intensity: 'Mild', notes: 'Lime cover intact on jumbo bags', loggedBy: 'Rajesh Kulkarni' },
    ],
    status: 'Near Capacity',
  });

  await db.storageRecords.create({
    bayCode: 'STOR-BAY-02',
    storageLocation: 'Covered Hazardous Shed A — Bay 2',
    industryId: ind2._id,
    industryName: ind2.name,
    capacityKg: 8000,
    currentQuantityKg: 5400,
    storageDate: daysAgoIso(81).slice(0, 10),
    sludgeCategory: 'Heavy Metal Sludge',
    moistureContentPct: 65.0,
    maxAllowedDurationDays: 90,
    utilisationPct: 67.5,
    storageDurationDays: 81,
    leachateLogs: [
      { loggedAt: daysAgoIso(2), detected: false, phLevel: 7.8, actionTaken: 'Routine check clear', loggedBy: 'Rajesh Kulkarni' },
    ],
    odourLogs: [
      { loggedAt: daysAgoIso(2), intensity: 'None', notes: 'Sealed HDPE drums', loggedBy: 'Rajesh Kulkarni' },
    ],
    status: 'Duration Warning',
  });

  await db.storageRecords.create({
    bayCode: 'STOR-BAY-03',
    storageLocation: 'Bio-Cake Storage Yard B',
    industryId: ind3._id,
    industryName: ind3.name,
    capacityKg: 10000,
    currentQuantityKg: 4920,
    storageDate: daysAgoIso(18).slice(0, 10),
    sludgeCategory: 'Biological Dewatered',
    moistureContentPct: 73.2,
    maxAllowedDurationDays: 90,
    utilisationPct: 49.2,
    storageDurationDays: 18,
    leachateLogs: [
      { loggedAt: daysAgoIso(1), detected: true, phLevel: 6.1, actionTaken: 'Pumped 140L leachate back to ETP equalisation tank', loggedBy: 'Rajesh Kulkarni' },
    ],
    odourLogs: [
      { loggedAt: daysAgoIso(1), intensity: 'Moderate', notes: 'Applied bio-enzyme mist & scheduled dispatch', loggedBy: 'Rajesh Kulkarni' },
    ],
    status: 'Normal',
  });

  // Transportation & Disposal traceability
}

async function seedBaselineTransportAndDisposal({ ind1, ind2, ind3 }: BaselineRefs): Promise<void> {
  const tr1 = await db.transportationRecords.create({
    manifestNumber: 'FORM10-KA-2026-0891',
    industryId: ind1._id,
    industryName: ind1.name,
    storageBayCode: 'STOR-BAY-01',
    vehicleRegistration: 'KA-01-HG-4821',
    transporterName: 'GreenHaul HazWaste Logistics Pvt Ltd',
    transporterAuthNo: 'KSPCB/TRANS/2025/092',
    driverName: 'Manjunath Reddy',
    driverPhone: '+91 98450 22194',
    dispatchDateTime: daysAgoIso(12),
    sludgeQuantityKg: 4200,
    destinationFacility: 'Dabaspet TSDF Secured Landfill (Ramky Enviro)',
    shipmentStatus: 'Verified',
    deliveryConfirmedAt: daysAgoIso(11),
    deliveryRemarks: 'Weighbridge slip WB-9921 matched',
    recordedBy: 'Rajesh Kulkarni',
  });

  const tr2 = await db.transportationRecords.create({
    manifestNumber: 'FORM10-KA-2026-0914',
    industryId: ind2._id,
    industryName: ind2.name,
    storageBayCode: 'STOR-BAY-02',
    vehicleRegistration: 'KA-51-AC-7734',
    transporterName: 'EcoTransit Industrial Carriers',
    transporterAuthNo: 'KSPCB/TRANS/2025/114',
    driverName: 'Prakash Shetty',
    driverPhone: '+91 97412 88310',
    dispatchDateTime: daysAgoIso(4),
    sludgeQuantityKg: 3100,
    destinationFacility: 'Dabaspet TSDF Secured Landfill (Ramky Enviro)',
    shipmentStatus: 'Delivered',
    deliveryConfirmedAt: daysAgoIso(3),
    deliveryRemarks: 'Awaiting TSDF final disposal certificate upload',
    recordedBy: 'Rajesh Kulkarni',
  });

  await db.transportationRecords.create({
    manifestNumber: 'FORM10-KA-2026-0928',
    industryId: ind3._id,
    industryName: ind3.name,
    storageBayCode: 'STOR-BAY-03',
    vehicleRegistration: 'KA-05-MJ-3109',
    transporterName: 'GreenHaul HazWaste Logistics Pvt Ltd',
    transporterAuthNo: 'KSPCB/TRANS/2025/092',
    driverName: 'Venkatesh Murthy',
    driverPhone: '+91 99001 44512',
    dispatchDateTime: daysAgoIso(0),
    sludgeQuantityKg: 2650,
    destinationFacility: 'Kalaburagi Cement Kiln Co-Processing Facility',
    shipmentStatus: 'In Transit',
    recordedBy: 'Rajesh Kulkarni',
  });

  await db.disposalRecords.create({
    disposalRefNo: 'DISP-TSDF-2026-441',
    industryId: ind1._id,
    industryName: ind1.name,
    transportationId: tr1._id,
    manifestNumber: tr1.manifestNumber,
    disposalFacilityName: 'Dabaspet TSDF Secured Landfill (Ramky Enviro)',
    facilityAuthDetails: 'CPCB/KSPCB TSDF Auth #TSDF-KA-01/2024',
    disposalMethod: 'TSDF Secured Landfill',
    quantityDisposedKg: 4200,
    disposalDate: daysAgoIso(11).slice(0, 10),
    verificationStatus: 'Verified',
    verifiedBy: 'Dr. Meera Nair',
    verifiedAt: daysAgoIso(10),
    remarks: 'Form-10 copy 4 and weighbridge receipt reconciled.',
  });

  await db.disposalRecords.create({
    disposalRefNo: 'DISP-TSDF-2026-459',
    industryId: ind2._id,
    industryName: ind2.name,
    transportationId: tr2._id,
    manifestNumber: tr2.manifestNumber,
    disposalFacilityName: 'Dabaspet TSDF Secured Landfill (Ramky Enviro)',
    facilityAuthDetails: 'CPCB/KSPCB TSDF Auth #TSDF-KA-01/2024',
    disposalMethod: 'TSDF Secured Landfill',
    quantityDisposedKg: 3100,
    disposalDate: daysAgoIso(3).slice(0, 10),
    verificationStatus: 'Pending',
    remarks: 'Pending TSDF stabilisation certificate upload for final verification.',
  });

  // Compliance records (never auto-mark compliant if incomplete)
}

async function seedBaselineComplianceAndSafety({ ind1, ind2, ind3 }: BaselineRefs): Promise<void> {
  await db.complianceRecords.create({
    recordCode: 'CMP-KSPCB-01',
    industryId: ind1._id,
    industryName: ind1.name,
    authority: 'KSPCB',
    category: 'Hazardous Waste Authorisation',
    title: 'Consent for Operation & HWM Rules 2016 Authorisation',
    referenceNumber: 'KSPCB/CFO/HWM/2025/4812',
    issueDate: daysAgoIso(125).slice(0, 10),
    expiryDate: daysFromNowIso(240),
    checklistCompleted: true,
    requiredDocumentsPresent: true,
    status: 'Verified',
    notes: 'All annexures verified for Category 35.3 ETP chemical sludge.',
    reviewedBy: 'Dr. Meera Nair',
  });

  await db.complianceRecords.create({
    recordCode: 'CMP-KSPCB-02',
    industryId: ind2._id,
    industryName: ind2.name,
    authority: 'KSPCB',
    category: 'Hazardous Waste Authorisation',
    title: 'HWM Authorisation Renewal — Electroplating Sludge',
    referenceNumber: 'KSPCB/CFO/HWM/2025/6190',
    issueDate: daysAgoIso(320).slice(0, 10),
    expiryDate: daysFromNowIso(22),
    checklistCompleted: false,
    requiredDocumentsPresent: true,
    status: 'Attention Required',
    notes: 'Renewal application due within 30 days; updated leachate sump drawing pending.',
    reviewedBy: 'Dr. Meera Nair',
  });

  await db.complianceRecords.create({
    recordCode: 'CMP-CPCB-03',
    industryId: ind3._id,
    industryName: ind3.name,
    authority: 'CPCB',
    category: 'Annual Return (Form-4)',
    title: 'Annual Hazardous Waste Return (Form-4) Filing',
    referenceNumber: 'CPCB/FORM4/2026/SPI-03',
    issueDate: daysAgoIso(15).slice(0, 10),
    expiryDate: daysFromNowIso(180),
    checklistCompleted: false,
    requiredDocumentsPresent: false,
    status: 'Pending',
    notes: 'Awaiting Q3 manifest reconciliation and signed TSDF acknowledgement.',
  });

  // Safety & PPE inspections
  await db.safetyInspections.create({
    inspectionCode: 'SAF-2026-081',
    industryId: ind1._id,
    industryName: ind1.name,
    inspectionDate: daysAgoIso(3).slice(0, 10),
    inspectorName: 'Dr. Meera Nair',
    areaInspected: 'Filter Press Bay & Storage Shed A',
    ppeCompliancePct: 96,
    ppeVerified: true,
    leachateContainmentOk: true,
    ventilationOdourControlOk: true,
    incidentReported: false,
    status: 'Verified',
  });

  await db.safetyInspections.create({
    inspectionCode: 'SAF-2026-084',
    industryId: ind3._id,
    industryName: ind3.name,
    inspectionDate: daysAgoIso(1).slice(0, 10),
    inspectorName: 'Dr. Meera Nair',
    areaInspected: 'Bio-Cake Storage Yard B',
    ppeCompliancePct: 84,
    ppeVerified: false,
    leachateContainmentOk: false,
    ventilationOdourControlOk: false,
    incidentReported: true,
    incidentSummary: 'Minor leachate seepage at Bay 3 drain lip; H2S odour noted during loading.',
    correctiveAction: 'Sump pumped immediately; gasket seal replacement scheduled.',
    status: 'Attention Required',
  });

  // Notifications
}

async function seedBaselineNotifications(): Promise<void> {
  await db.notifications.create({
    title: 'Storage Duration Approaching 90-Day Limit',
    message: 'STOR-BAY-02 (Deccan Electroplating) has held 5,400 kg of Heavy Metal Sludge for 81 days.',
    severity: 'warning',
    module: 'Storage Management',
    read: false,
    targetRoles: ['Administrator', 'ETP Operator', 'Environmental Officer'],
  });

  await db.notifications.create({
    title: 'Lab Characterisation Parameters Above Configured Limit',
    message: 'Sample LAB-2026-1114 exceeded configured thresholds for COD, Oil & Grease, Phenol, and Sulphide.',
    severity: 'critical',
    module: 'Sludge Characterisation',
    read: false,
    targetRoles: ['Administrator', 'Environmental Officer', 'ETP Operator'],
  });

  await db.notifications.create({
    title: 'KSPCB Authorisation Expiring in 22 Days',
    message: 'Deccan Electroplating & Alloys consent KSPCB/CFO/HWM/2025/6190 expires within 30 days.',
    severity: 'warning',
    module: 'Compliance & Safety',
    read: false,
    targetRoles: ['Administrator', 'Environmental Officer'],
  });
}

async function seedInitialDataIfEmpty(): Promise<void> {
  await seedDefaultSettings();
  await seedDefaultUsers();

  const industryCount = await db.industries.countDocuments();
  if (industryCount > 0) return;

  const refs = await ensureBaselineIndustriesAndUnits();
  await seedBaselineSludgeRecords(refs);
  await seedBaselineCharacterisation(refs);
  await seedBaselineProcessing(refs);
  await seedBaselineStorage(refs);
  await seedBaselineTransportAndDisposal(refs);
  await seedBaselineComplianceAndSafety(refs);
  await seedBaselineNotifications();

  await db.auditLogs.create({
    actorId: 'system',
    actorName: 'System Bootstrap',
    actorRole: 'Administrator',
    action: 'SEED_DATA',
    module: 'System',
    details: 'Initialized SludgeWise demonstration industrial ETP datasets and configurable limits.',
  });
}

export async function resetDatabaseScope(scope: DashboardResetScope): Promise<void> {
  if (scope === 'view-only') return;

  if (scope === 'all') {
    await Promise.all([
      db.industries.deleteMany({}),
      db.etpUnits.deleteMany({}),
      db.sludgeRecords.deleteMany({}),
      db.characterisationRecords.deleteMany({}),
      db.processingRecords.deleteMany({}),
      db.storageRecords.deleteMany({}),
      db.transportationRecords.deleteMany({}),
      db.disposalRecords.deleteMany({}),
      db.complianceRecords.deleteMany({}),
      db.safetyInspections.deleteMany({}),
      db.notifications.deleteMany({}),
      db.systemSettings.deleteMany({}),
    ]);
    await seedDefaultSettings();
    const refs = await ensureBaselineIndustriesAndUnits();
    await seedBaselineSludgeRecords(refs);
    await seedBaselineCharacterisation(refs);
    await seedBaselineProcessing(refs);
    await seedBaselineStorage(refs);
    await seedBaselineTransportAndDisposal(refs);
    await seedBaselineComplianceAndSafety(refs);
    await seedBaselineNotifications();
    return;
  }

  if (scope === 'simulation-records') {
    await Promise.all([
      db.sludgeRecords.deleteMany({ recordedBy: 'Simulation Bridge' }),
      db.characterisationRecords.deleteMany({ recordedBy: 'Simulation Bridge' }),
      db.processingRecords.deleteMany({ operatorName: 'Simulation Bridge' }),
      db.transportationRecords.deleteMany({ recordedBy: 'Simulation Bridge' }),
      db.safetyInspections.deleteMany({ inspectorName: 'Simulation EHS Monitor' }),
      db.notifications.deleteMany({ module: 'Live Simulation' }),
    ]);
    const simDisposals = await db.disposalRecords.find();
    for (const d of simDisposals) {
      if (d.disposalRefNo.startsWith('DISP-SIM-')) {
        await db.disposalRecords.findByIdAndDelete(d._id);
      }
    }
    // Restore baseline storage bays to initial state while preserving any custom-added bays
    await Promise.all([
      db.storageRecords.deleteMany({ bayCode: 'STOR-BAY-01' }),
      db.storageRecords.deleteMany({ bayCode: 'STOR-BAY-02' }),
      db.storageRecords.deleteMany({ bayCode: 'STOR-BAY-03' }),
    ]);
    const refs = await ensureBaselineIndustriesAndUnits();
    await seedBaselineStorage(refs);
    return;
  }

  const refs = await ensureBaselineIndustriesAndUnits();
  switch (scope) {
    case 'generation':
      await db.sludgeRecords.deleteMany({});
      await seedBaselineSludgeRecords(refs);
      break;
    case 'characterisation':
      await db.characterisationRecords.deleteMany({});
      await seedBaselineCharacterisation(refs);
      break;
    case 'processing':
      await db.processingRecords.deleteMany({});
      await seedBaselineProcessing(refs);
      break;
    case 'storage':
      await db.storageRecords.deleteMany({});
      await seedBaselineStorage(refs);
      break;
    case 'transportation':
    case 'disposal':
      await db.disposalRecords.deleteMany({});
      await db.transportationRecords.deleteMany({});
      await seedBaselineTransportAndDisposal(refs);
      break;
    case 'compliance':
      await db.complianceRecords.deleteMany({});
      await db.safetyInspections.deleteMany({});
      await seedBaselineComplianceAndSafety(refs);
      break;
    case 'notifications':
      await db.notifications.deleteMany({});
      await seedBaselineNotifications();
      break;
    case 'settings':
      await db.systemSettings.deleteMany({});
      await seedDefaultSettings();
      break;
  }
}
