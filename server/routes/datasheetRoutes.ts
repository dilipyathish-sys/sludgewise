import { Router } from 'express';
import ExcelJS from 'exceljs';
import multer from 'multer';
import path from 'path';
import { Readable } from 'stream';
import { db } from '../db/repository.ts';
import {
  authenticateToken,
  requireRoles,
  writeAuditLog,
  type AuthenticatedRequest,
} from '../middleware/auth.ts';
import {
  calculateDaysBetween,
  calculateProcessingMetrics,
  calculateSludgeGenerationRate,
  calculateSolidsAndMoisture,
  calculateStorageUtilisation,
  round2,
} from '../utils/calculations.ts';

const router = Router();
router.use(authenticateToken);

const sheetUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!['.xlsx', '.csv'].includes(ext)) {
      cb(new Error('Unsupported spreadsheet format. Please upload .xlsx or .csv files.'));
      return;
    }
    cb(null, true);
  },
});

export type CompareDataset =
  | 'sludge-generation'
  | 'characterisation'
  | 'processing'
  | 'storage'
  | 'disposal';

interface FieldSpec {
  key: string;
  label: string;
  type: 'string' | 'number';
}

interface DatasetConfig {
  label: string;
  keyHeader: string;
  fields: FieldSpec[];
}

const DATASET_CONFIGS: Record<CompareDataset, DatasetConfig> = {
  'sludge-generation': {
    label: 'Sludge Generation',
    keyHeader: 'etpUnitCode + date',
    fields: [
      { key: 'etpUnitCode', label: 'ETP Unit Code', type: 'string' },
      { key: 'date', label: 'Date (YYYY-MM-DD)', type: 'string' },
      { key: 'industryName', label: 'Industry Name', type: 'string' },
      { key: 'wastewaterTreatedM3', label: 'Wastewater Treated (m3)', type: 'number' },
      { key: 'sludgeGeneratedKg', label: 'Sludge Generated (kg)', type: 'number' },
      { key: 'moistureContentPct', label: 'Moisture Content (%)', type: 'number' },
      { key: 'generationSource', label: 'Generation Source', type: 'string' },
      { key: 'treatmentChemicalsUsed', label: 'Treatment Chemicals', type: 'string' },
    ],
  },
  characterisation: {
    label: 'Sludge Characterisation',
    keyHeader: 'sampleId',
    fields: [
      { key: 'sampleId', label: 'Sample ID', type: 'string' },
      { key: 'sampleDate', label: 'Sample Date', type: 'string' },
      { key: 'industryName', label: 'Industry Name', type: 'string' },
      { key: 'etpUnitCode', label: 'ETP Unit Code', type: 'string' },
      { key: 'laboratoryName', label: 'Laboratory Name', type: 'string' },
      { key: 'totalSolidsPct', label: 'Total Solids (%)', type: 'number' },
      { key: 'moistureContentPct', label: 'Moisture Content (%)', type: 'number' },
      { key: 'pH', label: 'pH', type: 'number' },
      { key: 'codMgL', label: 'COD (mg/L)', type: 'number' },
      { key: 'oilAndGreaseMgKg', label: 'Oil & Grease (mg/kg)', type: 'number' },
      { key: 'phenolMgKg', label: 'Phenol (mg/kg)', type: 'number' },
      { key: 'sulphideMgKg', label: 'Sulphide (mg/kg)', type: 'number' },
    ],
  },
  processing: {
    label: 'Sludge Processing',
    keyHeader: 'batchId',
    fields: [
      { key: 'batchId', label: 'Batch ID', type: 'string' },
      { key: 'industryName', label: 'Industry Name', type: 'string' },
      { key: 'etpUnitCode', label: 'ETP Unit Code', type: 'string' },
      { key: 'processStage', label: 'Process Stage', type: 'string' },
      { key: 'inputSludgeKg', label: 'Input Sludge (kg)', type: 'number' },
      { key: 'outputSludgeKg', label: 'Output Sludge (kg)', type: 'number' },
      { key: 'initialMoisturePct', label: 'Initial Moisture (%)', type: 'number' },
      { key: 'finalMoisturePct', label: 'Final Moisture (%)', type: 'number' },
      { key: 'operationalCostInr', label: 'Operational Cost (INR)', type: 'number' },
      { key: 'equipmentUsed', label: 'Equipment Used', type: 'string' },
    ],
  },
  storage: {
    label: 'Storage Management',
    keyHeader: 'bayCode',
    fields: [
      { key: 'bayCode', label: 'Bay Code', type: 'string' },
      { key: 'industryName', label: 'Industry Name', type: 'string' },
      { key: 'storageLocation', label: 'Storage Location', type: 'string' },
      { key: 'capacityKg', label: 'Capacity (kg)', type: 'number' },
      { key: 'currentQuantityKg', label: 'Current Quantity (kg)', type: 'number' },
      { key: 'moistureContentPct', label: 'Moisture (%)', type: 'number' },
      { key: 'sludgeCategory', label: 'Sludge Category', type: 'string' },
      { key: 'storageDate', label: 'Storage Date', type: 'string' },
    ],
  },
  disposal: {
    label: 'Disposal Management',
    keyHeader: 'disposalRefNo',
    fields: [
      { key: 'disposalRefNo', label: 'Disposal Ref No', type: 'string' },
      { key: 'industryName', label: 'Industry Name', type: 'string' },
      { key: 'manifestNumber', label: 'Manifest Number', type: 'string' },
      { key: 'disposalFacilityName', label: 'Disposal Facility', type: 'string' },
      { key: 'disposalMethod', label: 'Disposal Method', type: 'string' },
      { key: 'quantityDisposedKg', label: 'Quantity Disposed (kg)', type: 'number' },
      { key: 'disposalDate', label: 'Disposal Date', type: 'string' },
    ],
  },
};

function normalizeHeader(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

const HEADER_ALIASES: Record<string, string> = {
  etpunitcode: 'etpUnitCode',
  etpunit: 'etpUnitCode',
  unitcode: 'etpUnitCode',
  date: 'date',
  recordedat: 'date',
  industryname: 'industryName',
  industry: 'industryName',
  wastewatertreatedm3: 'wastewaterTreatedM3',
  wastewaterm3: 'wastewaterTreatedM3',
  wastewater: 'wastewaterTreatedM3',
  sludgegeneratedkg: 'sludgeGeneratedKg',
  sludgekg: 'sludgeGeneratedKg',
  moisturecontentpct: 'moistureContentPct',
  moisturepct: 'moistureContentPct',
  moisture: 'moistureContentPct',
  generationsource: 'generationSource',
  source: 'generationSource',
  treatmentchemicalssed: 'treatmentChemicalsUsed',
  treatmentchemicalsused: 'treatmentChemicalsUsed',
  chemicals: 'treatmentChemicalsUsed',
  sampleid: 'sampleId',
  sampledate: 'sampleDate',
  laboratoryname: 'laboratoryName',
  labname: 'laboratoryName',
  totalsolidspct: 'totalSolidsPct',
  totalsolids: 'totalSolidsPct',
  ph: 'pH',
  codmgl: 'codMgL',
  cod: 'codMgL',
  oilandgreasemgkg: 'oilAndGreaseMgKg',
  oilgrease: 'oilAndGreaseMgKg',
  phenolmgkg: 'phenolMgKg',
  phenol: 'phenolMgKg',
  sulphidemgkg: 'sulphideMgKg',
  sulphide: 'sulphideMgKg',
  batchid: 'batchId',
  processstage: 'processStage',
  stage: 'processStage',
  inputsludgekg: 'inputSludgeKg',
  inputkg: 'inputSludgeKg',
  outputsludgekg: 'outputSludgeKg',
  outputkg: 'outputSludgeKg',
  initialmoisturepct: 'initialMoisturePct',
  initialmoisture: 'initialMoisturePct',
  finalmoisturepct: 'finalMoisturePct',
  finalmoisture: 'finalMoisturePct',
  operationalcostinr: 'operationalCostInr',
  costinr: 'operationalCostInr',
  equipmentused: 'equipmentUsed',
  equipment: 'equipmentUsed',
  baycode: 'bayCode',
  storagelocation: 'storageLocation',
  location: 'storageLocation',
  capacitykg: 'capacityKg',
  currentquantitykg: 'currentQuantityKg',
  currentqtykg: 'currentQuantityKg',
  sludgecategory: 'sludgeCategory',
  storagedate: 'storageDate',
  disposalrefno: 'disposalRefNo',
  manifestnumber: 'manifestNumber',
  disposalfacilityname: 'disposalFacilityName',
  disposalfacility: 'disposalFacilityName',
  disposalmethod: 'disposalMethod',
  quantitydisposedkg: 'quantityDisposedKg',
  disposaldate: 'disposalDate',
};

function cellToString(val: unknown): string {
  if (val === null || val === undefined) return '';
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  if (typeof val === 'object') {
    const obj = val as { result?: unknown; text?: string };
    if (obj.result !== undefined) return String(obj.result);
    if (obj.text !== undefined) return String(obj.text);
  }
  return String(val).trim();
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

async function parseSpreadsheetBuffer(
  buffer: Buffer,
  ext: string
): Promise<Array<Record<string, unknown>>> {
  const rows: Array<Record<string, unknown>> = [];

  if (ext === '.csv') {
    const text = buffer.toString('utf-8').replace(/^\uFEFF/, '');
    const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length < 2) return [];
    const headers = parseCsvLine(lines[0]).map((h) => HEADER_ALIASES[normalizeHeader(h)] || h.trim());
    for (let i = 1; i < lines.length; i++) {
      const cols = parseCsvLine(lines[i]);
      const row: Record<string, unknown> = {};
      headers.forEach((key, idx) => {
        if (!key || key.startsWith('$') || key === '__proto__' || key === 'constructor') return;
        row[key] = cols[idx] ?? '';
      });
      if (Object.values(row).some((v) => String(v).trim() !== '')) {
        rows.push(row);
      }
    }
    return rows;
  }

  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
  const sheet = workbook.worksheets[0];
  if (!sheet) return [];

  let headers: string[] = [];
  sheet.eachRow((row, rowNumber) => {
    const values = (row.values as unknown[]).slice(1).map(cellToString);
    if (rowNumber === 1) {
      headers = values.map((h) => HEADER_ALIASES[normalizeHeader(h)] || h);
      return;
    }
    const obj: Record<string, unknown> = {};
    headers.forEach((key, idx) => {
      if (!key || key.startsWith('$') || key === '__proto__' || key === 'constructor') return;
      obj[key] = values[idx] ?? '';
    });
    if (Object.values(obj).some((v) => String(v).trim() !== '')) {
      rows.push(obj);
    }
  });

  return rows;
}

function normalizeRowByDataset(
  raw: Record<string, unknown>,
  dataset: CompareDataset
): Record<string, string | number> {
  const cfg = DATASET_CONFIGS[dataset];
  const normalized: Record<string, string | number> = {};
  for (const field of cfg.fields) {
    const v = raw[field.key];
    if (field.type === 'number') {
      const n = Number(String(v ?? '').replace(/,/g, '').trim());
      normalized[field.key] = Number.isFinite(n) ? round2(n) : 0;
    } else {
      normalized[field.key] = String(v ?? '').trim();
    }
  }
  return normalized;
}

function buildMatchKey(dataset: CompareDataset, row: Record<string, unknown>): string {
  switch (dataset) {
    case 'sludge-generation': {
      const unit = String(row.etpUnitCode || '').trim().toUpperCase();
      const dateStr = String(row.date || row.recordedAt || '').slice(0, 10);
      return `${unit} | ${dateStr}`;
    }
    case 'characterisation':
      return String(row.sampleId || '').trim().toUpperCase();
    case 'processing':
      return String(row.batchId || '').trim().toUpperCase();
    case 'storage':
      return String(row.bayCode || '').trim().toUpperCase();
    case 'disposal':
      return String(row.disposalRefNo || '').trim().toUpperCase();
  }
}

export async function fetchExistingRows(
  dataset: CompareDataset,
  industryId?: string
): Promise<Array<Record<string, unknown> & { _id: string }>> {
  const filter = industryId && industryId !== 'all' ? { industryId } : {};
  switch (dataset) {
    case 'sludge-generation': {
      const list = await db.sludgeRecords.find(filter);
      return list.map((r) => ({
        ...r,
        date: r.recordedAt.slice(0, 10),
      }));
    }
    case 'characterisation':
      return (await db.characterisationRecords.find(filter)) as unknown as Array<
        Record<string, unknown> & { _id: string }
      >;
    case 'processing':
      return (await db.processingRecords.find(filter)) as unknown as Array<
        Record<string, unknown> & { _id: string }
      >;
    case 'storage':
      return (await db.storageRecords.find(filter)) as unknown as Array<
        Record<string, unknown> & { _id: string }
      >;
    case 'disposal':
      return (await db.disposalRecords.find(filter)) as unknown as Array<
        Record<string, unknown> & { _id: string }
      >;
  }
}

export function compareDatasets(
  dataset: CompareDataset,
  sheetRowsRaw: Array<Record<string, unknown>>,
  existingRows: Array<Record<string, unknown> & { _id: string }>
) {
  const cfg = DATASET_CONFIGS[dataset];
  const dbMap = new Map<string, Record<string, unknown> & { _id: string }>();
  for (const dbRow of existingRows) {
    const key = buildMatchKey(dataset, dbRow);
    if (key && !dbMap.has(key)) dbMap.set(key, dbRow);
  }

  const seenDbKeys = new Set<string>();
  const comparisons: Array<{
    rowIndex: number;
    matchKey: string;
    status: 'New Record' | 'Modified' | 'Matched (Unchanged)' | 'Missing in Sheet';
    dbId?: string;
    sheetRow?: Record<string, string | number>;
    dbRow?: Record<string, string | number>;
    fieldDiffs: Array<{
      field: string;
      label: string;
      type: 'string' | 'number';
      dbValue: string | number;
      sheetValue: string | number;
      delta?: number;
      deltaPct?: number | null;
    }>;
  }> = [];

  sheetRowsRaw.forEach((raw, idx) => {
    const sheetRow = normalizeRowByDataset(raw, dataset);
    const matchKey = buildMatchKey(dataset, sheetRow);
    const dbMatch = dbMap.get(matchKey);

    if (!dbMatch) {
      comparisons.push({
        rowIndex: idx + 1,
        matchKey: matchKey || `ROW-${idx + 1}`,
        status: 'New Record',
        sheetRow,
        fieldDiffs: [],
      });
      return;
    }

    seenDbKeys.add(matchKey);
    const normalizedDb = normalizeRowByDataset(dbMatch, dataset);
    const fieldDiffs: Array<{
      field: string;
      label: string;
      type: 'string' | 'number';
      dbValue: string | number;
      sheetValue: string | number;
      delta?: number;
      deltaPct?: number | null;
    }> = [];

    for (const f of cfg.fields) {
      const dbVal = normalizedDb[f.key];
      const shVal = sheetRow[f.key];
      if (f.type === 'number') {
        const dNum = Number(dbVal) || 0;
        const sNum = Number(shVal) || 0;
        if (Math.abs(dNum - sNum) > 0.01) {
          const delta = round2(sNum - dNum);
          const deltaPct = dNum !== 0 ? round2((delta / dNum) * 100) : null;
          fieldDiffs.push({
            field: f.key,
            label: f.label,
            type: 'number',
            dbValue: dNum,
            sheetValue: sNum,
            delta,
            deltaPct,
          });
        }
      } else {
        const dStr = String(dbVal ?? '').trim();
        const sStr = String(shVal ?? '').trim();
        if (sStr && dStr.toLowerCase() !== sStr.toLowerCase()) {
          fieldDiffs.push({
            field: f.key,
            label: f.label,
            type: 'string',
            dbValue: dStr,
            sheetValue: sStr,
          });
        }
      }
    }

    comparisons.push({
      rowIndex: idx + 1,
      matchKey,
      status: fieldDiffs.length > 0 ? 'Modified' : 'Matched (Unchanged)',
      dbId: dbMatch._id,
      sheetRow,
      dbRow: normalizedDb,
      fieldDiffs,
    });
  });

  // Records present in DB but absent from uploaded sheet
  for (const [key, dbRow] of dbMap.entries()) {
    if (!seenDbKeys.has(key)) {
      comparisons.push({
        rowIndex: 0,
        matchKey: key,
        status: 'Missing in Sheet',
        dbId: dbRow._id,
        dbRow: normalizeRowByDataset(dbRow, dataset),
        fieldDiffs: [],
      });
    }
  }

  // Aggregate numeric totals for side-by-side summary chart
  const numericFields = cfg.fields.filter((f) => f.type === 'number').slice(0, 4);
  const numericComparison = numericFields.map((nf) => {
    const dbTotal = round2(
      existingRows.reduce((acc, r) => acc + (Number(r[nf.key]) || 0), 0)
    );
    const sheetTotal = round2(
      comparisons
        .filter((c) => c.sheetRow)
        .reduce((acc, c) => acc + (Number(c.sheetRow?.[nf.key]) || 0), 0)
    );
    return {
      metric: nf.label,
      dbTotal,
      sheetTotal,
      variance: round2(sheetTotal - dbTotal),
    };
  });

  return {
    dataset,
    datasetLabel: cfg.label,
    keyHeader: cfg.keyHeader,
    fields: cfg.fields,
    summary: {
      sheetRowCount: sheetRowsRaw.length,
      dbRecordCount: existingRows.length,
      matchedCount: comparisons.filter((c) => c.status === 'Matched (Unchanged)').length,
      modifiedCount: comparisons.filter((c) => c.status === 'Modified').length,
      newCount: comparisons.filter((c) => c.status === 'New Record').length,
      missingInSheetCount: comparisons.filter((c) => c.status === 'Missing in Sheet').length,
    },
    numericComparison,
    rows: comparisons,
  };
}

// Download a ready-to-compare sample template based on current DB records + synthetic deltas
router.get('/template', async (req, res) => {
  try {
    const dataset = (req.query.dataset as CompareDataset) || 'sludge-generation';
    const format = String(req.query.format || 'xlsx').toLowerCase();
    const cfg = DATASET_CONFIGS[dataset];
    if (!cfg) {
      res.status(400).json({ success: false, message: 'Invalid dataset type' });
      return;
    }

    const existing = await fetchExistingRows(dataset);
    const sampleRows: Array<Record<string, string | number>> = [];

    if (existing[0]) {
      sampleRows.push(normalizeRowByDataset(existing[0], dataset));
    }
    if (existing[1]) {
      const modified = normalizeRowByDataset(existing[1], dataset);
      const firstNum = cfg.fields.find((f) => f.type === 'number');
      if (firstNum) {
        modified[firstNum.key] = round2((Number(modified[firstNum.key]) || 100) * 1.12);
      }
      sampleRows.push(modified);
    }

    // Synthetic new row not yet in DB
    const newRow: Record<string, string | number> = {};
    for (const f of cfg.fields) {
      if (f.key === 'etpUnitCode') newRow[f.key] = 'ETP-KFC-A1';
      else if (f.key === 'date') newRow[f.key] = new Date().toISOString().slice(0, 10);
      else if (f.key === 'sampleId') newRow[f.key] = 'LAB-2026-NEW1';
      else if (f.key === 'batchId') newRow[f.key] = 'PRC-2026-NEW1';
      else if (f.key === 'bayCode') newRow[f.key] = 'STOR-BAY-04';
      else if (f.key === 'disposalRefNo') newRow[f.key] = 'DISP-TSDF-NEW1';
      else if (f.key === 'industryName') newRow[f.key] = existing[0]?.industryName ? String(existing[0].industryName) : 'Kaveri Fine Chemicals Ltd.';
      else if (f.type === 'number') newRow[f.key] = f.key.toLowerCase().includes('moisture') ? 95.2 : 1250;
      else newRow[f.key] = 'New Sheet Entry';
    }
    sampleRows.push(newRow);

    if (format === 'csv') {
      const headerLine = cfg.fields.map((f) => f.key).join(',');
      const dataLines = sampleRows.map((r) =>
        cfg.fields.map((f) => `"${String(r[f.key] ?? '').replace(/"/g, '""')}"`).join(',')
      );
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="sludgewise_${dataset}_template.csv"`);
      res.send([headerLine, ...dataLines].join('\n'));
      return;
    }

    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet(cfg.label);
    const headerRow = sheet.addRow(cfg.fields.map((f) => f.key));
    headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    headerRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF087F78' } };
    sampleRows.forEach((r) => {
      sheet.addRow(cfg.fields.map((f) => r[f.key] ?? ''));
    });
    sheet.columns.forEach((c) => {
      c.width = 22;
    });

    const buf = await workbook.xlsx.writeBuffer();
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader('Content-Disposition', `attachment; filename="sludgewise_${dataset}_template.xlsx"`);
    res.send(Buffer.from(buf));
  } catch (err) {
    res.status(500).json({ success: false, message: (err as Error).message });
  }
});

// Upload .xlsx or .csv file OR pass raw CSV text to compare against existing DB
router.post('/compare', sheetUpload.single('file'), async (req: AuthenticatedRequest, res) => {
  try {
    const dataset = (req.body.dataset as CompareDataset) || 'sludge-generation';
    const industryId = req.body.industryId ? String(req.body.industryId) : 'all';
    if (!DATASET_CONFIGS[dataset]) {
      res.status(400).json({ success: false, message: 'Invalid dataset selected.' });
      return;
    }

    let parsedRows: Array<Record<string, unknown>> = [];
    if (req.file) {
      const ext = path.extname(req.file.originalname).toLowerCase();
      parsedRows = await parseSpreadsheetBuffer(req.file.buffer, ext);
    } else if (typeof req.body.csvText === 'string' && req.body.csvText.trim()) {
      parsedRows = await parseSpreadsheetBuffer(Buffer.from(req.body.csvText, 'utf-8'), '.csv');
    } else {
      res.status(400).json({ success: false, message: 'Please upload a .xlsx/.csv file or paste CSV data.' });
      return;
    }

    if (parsedRows.length === 0) {
      res.status(400).json({
        success: false,
        message: 'No data rows detected. Ensure row 1 contains column headers and row 2+ contain values.',
      });
      return;
    }

    const existingRows = await fetchExistingRows(dataset, industryId);
    const result = compareDatasets(dataset, parsedRows, existingRows);

    await writeAuditLog(
      req.user,
      'COMPARE_DATASHEET',
      'Data Sheet Compare',
      `Compared ${parsedRows.length} sheet rows against ${existingRows.length} ${dataset} DB records`
    );

    res.json({ success: true, data: result });
  } catch (err) {
    res.status(400).json({ success: false, message: (err as Error).message });
  }
});

// Sync selected New or Modified rows into the database
router.post(
  '/sync',
  requireRoles('Administrator', 'ETP Operator', 'Environmental Officer'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const { dataset, rows } = req.body as {
        dataset: CompareDataset;
        rows: Array<{
          status: 'New Record' | 'Modified';
          dbId?: string;
          sheetRow: Record<string, string | number>;
        }>;
      };

      if (!DATASET_CONFIGS[dataset] || !Array.isArray(rows) || rows.length === 0) {
        res.status(400).json({ success: false, message: 'Valid dataset and selected rows required.' });
        return;
      }

      const [industries, etpUnits] = await Promise.all([db.industries.find(), db.etpUnits.find()]);
      const defaultIndustry = industries[0];
      if (!defaultIndustry) {
        res.status(400).json({ success: false, message: 'No registered industries available.' });
        return;
      }

      let inserted = 0;
      let updated = 0;
      let industriesCreated = 0;

      for (const item of rows) {
        const s = item.sheetRow;
        const rawIndName = String(s.industryName || '').trim();
        let matchedInd = rawIndName
          ? industries.find((i) => i.name.toLowerCase() === rawIndName.toLowerCase())
          : undefined;

        if (!matchedInd && rawIndName) {
          const slug =
            rawIndName
              .replace(/[^A-Za-z0-9]/g, '')
              .toUpperCase()
              .slice(0, 5) || 'IND';
          const newCode = `IND-${slug}-${String(industries.length + 1).padStart(2, '0')}`;
          matchedInd = await db.industries.create({
            name: rawIndName,
            code: newCode,
            sector: 'Industrial Manufacturing',
            location: 'Auto-Registered from Data Sheet',
            pcbConsentNo: `KSPCB/CFO/${slug}/2026`,
            consentValidUntil: new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10),
            contactOfficer: req.user!.name,
            status: 'Active',
          });
          industries.push(matchedInd);
          industriesCreated++;

          const unitCode = String(s.etpUnitCode || `ETP-${slug}-01`).trim().toUpperCase();
          const newUnit = await db.etpUnits.create({
            unitCode,
            name: `${matchedInd.name} Primary ETP`,
            industryId: matchedInd._id,
            industryName: matchedInd.name,
            designCapacityM3Day: 350,
            treatmentProcess: 'Physico-Chemical + Biological',
            status: 'Operational',
          });
          etpUnits.push(newUnit);
        }

        if (!matchedInd) {
          matchedInd = defaultIndustry;
        }

        if (dataset === 'sludge-generation') {
          const unit =
            etpUnits.find((u) => u.unitCode.toUpperCase() === String(s.etpUnitCode || '').toUpperCase()) ||
            etpUnits.find((u) => u.industryId === matchedInd._id) ||
            etpUnits[0];
          const ww = Number(s.wastewaterTreatedM3) || 0;
          const sg = Number(s.sludgeGeneratedKg) || 0;
          const mc = Number(s.moistureContentPct) || 0;
          const { rate, status } = calculateSludgeGenerationRate(sg, ww);

          if (item.status === 'Modified' && item.dbId) {
            await db.sludgeRecords.findByIdAndUpdate(item.dbId, {
              wastewaterTreatedM3: ww,
              sludgeGeneratedKg: sg,
              moistureContentPct: mc,
              generationSource: String(s.generationSource || 'Sheet Import'),
              treatmentChemicalsUsed: String(s.treatmentChemicalsUsed || ''),
              generationRateKgPerM3: rate,
              rateCalculationStatus: status,
            });
            updated++;
          } else {
            await db.sludgeRecords.create({
              industryId: matchedInd._id,
              industryName: matchedInd.name,
              etpUnitId: unit?._id || 'unit-1',
              etpUnitCode: String(s.etpUnitCode || unit?.unitCode || 'ETP-KFC-A1'),
              recordedAt: s.date ? new Date(String(s.date)).toISOString() : new Date().toISOString(),
              wastewaterTreatedM3: ww,
              sludgeGeneratedKg: sg,
              moistureContentPct: mc,
              generationSource: String(s.generationSource || 'Data Sheet Import'),
              treatmentChemicalsUsed: String(s.treatmentChemicalsUsed || ''),
              operatorRemarks: 'Imported from Data Sheet Comparison',
              generationRateKgPerM3: rate,
              rateCalculationStatus: status,
              recordedBy: req.user!.name,
            });
            inserted++;
          }
        } else if (dataset === 'characterisation') {
          const solids = calculateSolidsAndMoisture({
            measuredTotalSolidsPct: s.totalSolidsPct ? Number(s.totalSolidsPct) : undefined,
            measuredMoisturePct: s.moistureContentPct ? Number(s.moistureContentPct) : undefined,
          });
          if (item.status === 'Modified' && item.dbId) {
            await db.characterisationRecords.findByIdAndUpdate(item.dbId, {
              totalSolidsPct: solids.totalSolidsPct,
              moistureContentPct: solids.moistureContentPct,
              pH: Number(s.pH) || 7,
              codMgL: Number(s.codMgL) || 0,
              oilAndGreaseMgKg: Number(s.oilAndGreaseMgKg) || 0,
              phenolMgKg: Number(s.phenolMgKg) || 0,
              sulphideMgKg: Number(s.sulphideMgKg) || 0,
            });
            updated++;
          } else {
            await db.characterisationRecords.create({
              sampleId: String(s.sampleId || `LAB-${Date.now().toString().slice(-5)}`),
              industryId: matchedInd._id,
              industryName: matchedInd.name,
              etpUnitCode: String(s.etpUnitCode || 'ETP-KFC-A1'),
              sampleDate: String(s.sampleDate || new Date().toISOString().slice(0, 10)),
              laboratoryName: String(s.laboratoryName || 'External Lab Sheet'),
              moistureContentPct: solids.moistureContentPct,
              totalSolidsPct: solids.totalSolidsPct,
              solidsCalculationBasis: solids.basis,
              sludgeDensityKgM3: 1150,
              colour: 'Not specified',
              texture: 'Not specified',
              odour: 'Not specified',
              pH: Number(s.pH) || 7,
              codMgL: Number(s.codMgL) || 0,
              oilAndGreaseMgKg: Number(s.oilAndGreaseMgKg) || 0,
              phenolMgKg: Number(s.phenolMgKg) || 0,
              sulphideMgKg: Number(s.sulphideMgKg) || 0,
              heavyMetals: {},
              flaggedParameters: [],
              attentionRequired: false,
              recordedBy: req.user!.name,
            });
            inserted++;
          }
        } else if (dataset === 'processing') {
          const inKg = Number(s.inputSludgeKg) || 0;
          const outKg = Number(s.outputSludgeKg) || 0;
          const initMc = Number(s.initialMoisturePct) || 95;
          const finMc = Number(s.finalMoisturePct) || 70;
          const cost = Number(s.operationalCostInr) || 0;
          const metrics = calculateProcessingMetrics({
            inputSludgeKg: inKg,
            outputSludgeKg: outKg,
            initialMoisturePct: initMc,
            finalMoisturePct: finMc,
            operationalCostInr: cost,
          });
          if (item.status === 'Modified' && item.dbId) {
            await db.processingRecords.findByIdAndUpdate(item.dbId, {
              inputSludgeKg: inKg,
              outputSludgeKg: outKg,
              initialMoisturePct: initMc,
              finalMoisturePct: finMc,
              operationalCostInr: cost,
              ...metrics,
            });
            updated++;
          } else {
            await db.processingRecords.create({
              batchId: String(s.batchId || `PRC-${Date.now().toString().slice(-5)}`),
              industryId: matchedInd._id,
              industryName: matchedInd.name,
              etpUnitCode: String(s.etpUnitCode || 'ETP-KFC-A1'),
              processStage: 'Sludge Dewatering',
              processedAt: new Date().toISOString(),
              inputSludgeKg: inKg,
              outputSludgeKg: outKg,
              initialMoisturePct: initMc,
              finalMoisturePct: finMc,
              equipmentUsed: String(s.equipmentUsed || 'Filter Press'),
              chemicalConsumptionKg: 0,
              chemicalName: 'Polyelectrolyte',
              processingTimeHours: 4,
              operationalCostInr: cost,
              operatorName: req.user!.name,
              ...metrics,
            });
            inserted++;
          }
        } else if (dataset === 'storage') {
          const cap = Number(s.capacityKg) || 10000;
          const qty = Number(s.currentQuantityKg) || 0;
          const storDate = String(s.storageDate || new Date().toISOString().slice(0, 10));
          const util = calculateStorageUtilisation(qty, cap);
          const dur = calculateDaysBetween(storDate);
          const allowedCategories = [
            'Chemical ETP Cake',
            'Biological Dewatered',
            'Oily Sludge',
            'Heavy Metal Sludge',
          ] as const;
          const rawCat = String(s.sludgeCategory || '');
          const sludgeCategory: (typeof allowedCategories)[number] = (
            allowedCategories as readonly string[]
          ).includes(rawCat)
            ? (rawCat as (typeof allowedCategories)[number])
            : 'Chemical ETP Cake';

          if (item.status === 'Modified' && item.dbId) {
            await db.storageRecords.findByIdAndUpdate(item.dbId, {
              capacityKg: cap,
              currentQuantityKg: qty,
              moistureContentPct: Number(s.moistureContentPct) || 70,
              utilisationPct: util,
              storageDurationDays: dur,
              sludgeCategory,
            });
            updated++;
          } else {
            await db.storageRecords.create({
              bayCode: String(s.bayCode || `STOR-${Date.now().toString().slice(-4)}`),
              storageLocation: String(s.storageLocation || 'Storage Shed'),
              industryId: matchedInd._id,
              industryName: matchedInd.name,
              capacityKg: cap,
              currentQuantityKg: qty,
              storageDate: storDate,
              sludgeCategory,
              moistureContentPct: Number(s.moistureContentPct) || 70,
              maxAllowedDurationDays: 90,
              utilisationPct: util,
              storageDurationDays: dur,
              leachateLogs: [],
              odourLogs: [],
              status: util >= 80 ? 'Near Capacity' : 'Normal',
            });
            inserted++;
          }
        } else if (dataset === 'disposal') {
          const qty = Number(s.quantityDisposedKg) || 0;
          const allowedMethods = [
            'TSDF Secured Landfill',
            'Co-processing in Cement Kiln',
            'Incineration',
            'Resource Recovery',
          ] as const;
          const rawMethod = String(s.disposalMethod || '');
          const disposalMethod: (typeof allowedMethods)[number] = (
            allowedMethods as readonly string[]
          ).includes(rawMethod)
            ? (rawMethod as (typeof allowedMethods)[number])
            : 'TSDF Secured Landfill';

          if (item.status === 'Modified' && item.dbId) {
            await db.disposalRecords.findByIdAndUpdate(item.dbId, {
              quantityDisposedKg: qty,
              disposalFacilityName: String(s.disposalFacilityName || 'Authorised TSDF'),
              disposalMethod,
            });
            updated++;
          } else {
            await db.disposalRecords.create({
              disposalRefNo: String(s.disposalRefNo || `DISP-${Date.now().toString().slice(-5)}`),
              industryId: matchedInd._id,
              industryName: matchedInd.name,
              manifestNumber: String(s.manifestNumber || 'SHEET-IMPORT'),
              disposalFacilityName: String(s.disposalFacilityName || 'Authorised TSDF'),
              facilityAuthDetails: 'Imported via Data Sheet',
              disposalMethod,
              quantityDisposedKg: qty,
              disposalDate: String(s.disposalDate || new Date().toISOString().slice(0, 10)),
              verificationStatus: 'Pending',
            });
            inserted++;
          }
        }
      }

      await writeAuditLog(
        req.user,
        'SYNC_DATASHEET',
        'Data Sheet Compare',
        `Synchronized ${inserted} new and ${updated} modified ${dataset} records from uploaded sheet`
      );

      res.json({
        success: true,
        data: { inserted, updated, industriesCreated },
        message: `Synchronized ${inserted} new and ${updated} modified record(s)${
          industriesCreated > 0 ? ` and registered ${industriesCreated} new industry facility(ies)` : ''
        }.`,
      });
    } catch (err) {
      res.status(500).json({ success: false, message: (err as Error).message });
    }
  }
);

// Export comparison diff workbook
router.post('/export-diff', async (req, res) => {
  try {
    const { datasetLabel, rows } = req.body as {
      datasetLabel: string;
      rows: Array<{
        matchKey: string;
        status: string;
        fieldDiffs: Array<{ label: string; dbValue: string | number; sheetValue: string | number; delta?: number }>;
      }>;
    };
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Comparison Diff');
    sheet.addRow([`SludgeWise Data Sheet Comparison — ${datasetLabel}`]);
    sheet.addRow([`Generated: ${new Date().toISOString()}`]);
    sheet.addRow([]);
    const header = sheet.addRow(['Match Key', 'Comparison Status', 'Changed Fields (Database -> New Sheet)']);
    header.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    header.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF087F78' } };

    for (const r of rows || []) {
      const diffSummary =
        r.fieldDiffs && r.fieldDiffs.length > 0
          ? r.fieldDiffs
              .map(
                (d) =>
                  `${d.label}: ${d.dbValue} -> ${d.sheetValue}${d.delta !== undefined ? ` (${d.delta > 0 ? '+' : ''}${d.delta})` : ''}`
              )
              .join('; ')
          : r.status === 'New Record'
          ? 'Present only in new sheet'
          : r.status === 'Missing in Sheet'
          ? 'Present only in database'
          : 'All compared fields match';
      sheet.addRow([r.matchKey, r.status, diffSummary]);
    }
    sheet.columns.forEach((c) => {
      c.width = 36;
    });
    const stream = new Readable();
    stream.push(Buffer.from(await workbook.xlsx.writeBuffer()));
    stream.push(null);
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader('Content-Disposition', 'attachment; filename="sludgewise_comparison_diff.xlsx"');
    stream.pipe(res);
  } catch (err) {
    res.status(500).json({ success: false, message: (err as Error).message });
  }
});

export default router;
