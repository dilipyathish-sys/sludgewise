import { Router } from 'express';
import { db } from '../db/repository.ts';
import {
  authenticateToken,
  requireRoles,
  uploadMiddleware,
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
import type { SystemSettingDoc } from '../types/index.ts';

const router = Router();
router.use(authenticateToken);

function evaluateCharacterisationFlags(
  payload: {
    pH: number;
    codMgL: number;
    oilAndGreaseMgKg: number;
    phenolMgKg: number;
    sulphideMgKg: number;
    heavyMetals?: { chromiumMgKg?: number; leadMgKg?: number };
  },
  settings: SystemSettingDoc | null
): string[] {
  if (!settings?.characterisationLimits) return [];
  const lim = settings.characterisationLimits;
  const flags: string[] = [];
  if (lim.pH.min !== undefined && payload.pH < lim.pH.min) {
    flags.push(`pH (${payload.pH} < ${lim.pH.min})`);
  }
  if (lim.pH.max !== undefined && payload.pH > lim.pH.max) {
    flags.push(`pH (${payload.pH} > ${lim.pH.max})`);
  }
  if (lim.codMgL.max !== undefined && payload.codMgL > lim.codMgL.max) {
    flags.push(`COD (${payload.codMgL} mg/L > ${lim.codMgL.max} mg/L)`);
  }
  if (lim.oilAndGreaseMgKg.max !== undefined && payload.oilAndGreaseMgKg > lim.oilAndGreaseMgKg.max) {
    flags.push(`Oil & Grease (${payload.oilAndGreaseMgKg} mg/kg > ${lim.oilAndGreaseMgKg.max} mg/kg)`);
  }
  if (lim.phenolMgKg.max !== undefined && payload.phenolMgKg > lim.phenolMgKg.max) {
    flags.push(`Phenol (${payload.phenolMgKg} mg/kg > ${lim.phenolMgKg.max} mg/kg)`);
  }
  if (lim.sulphideMgKg.max !== undefined && payload.sulphideMgKg > lim.sulphideMgKg.max) {
    flags.push(`Sulphide (${payload.sulphideMgKg} mg/kg > ${lim.sulphideMgKg.max} mg/kg)`);
  }
  if (
    lim.chromiumMgKg.max !== undefined &&
    payload.heavyMetals?.chromiumMgKg !== undefined &&
    payload.heavyMetals.chromiumMgKg > lim.chromiumMgKg.max
  ) {
    flags.push(`Chromium (${payload.heavyMetals.chromiumMgKg} mg/kg > ${lim.chromiumMgKg.max} mg/kg)`);
  }
  if (
    lim.leadMgKg.max !== undefined &&
    payload.heavyMetals?.leadMgKg !== undefined &&
    payload.heavyMetals.leadMgKg > lim.leadMgKg.max
  ) {
    flags.push(`Lead (${payload.heavyMetals.leadMgKg} mg/kg > ${lim.leadMgKg.max} mg/kg)`);
  }
  return flags;
}

// --- Dashboard Summary API ---
router.get('/dashboard/summary', async (req, res) => {
  try {
    const industryId = req.query.industryId ? String(req.query.industryId) : undefined;
    const filter = industryId && industryId !== 'all' ? { industryId } : {};

    const [
      sludge,
      chars,
      proc,
      stor,
      disp,
      comp,
      settings,
      etpUnits,
    ] = await Promise.all([
      db.sludgeRecords.find(filter),
      db.characterisationRecords.find(filter),
      db.processingRecords.find(filter),
      db.storageRecords.find(filter),
      db.disposalRecords.find(filter),
      db.complianceRecords.find(filter),
      db.systemSettings.findOne({ key: 'default' }),
      db.etpUnits.find(filter),
    ]);

    sludge.sort((a, b) => new Date(a.recordedAt).getTime() - new Date(b.recordedAt).getTime());

    const totalSludgeMonthKg = round2(sludge.reduce((acc, r) => acc + r.sludgeGeneratedKg, 0));
    const uniqueDays = new Set(sludge.map((r) => r.recordedAt.slice(0, 10))).size || 1;
    const latestDayKey = sludge.length ? sludge[sludge.length - 1].recordedAt.slice(0, 10) : '';
    const latestDaySludgeKg = round2(
      sludge
        .filter((r) => r.recordedAt.slice(0, 10) === latestDayKey)
        .reduce((acc, r) => acc + r.sludgeGeneratedKg, 0)
    );
    const avgDailySludgeKg = round2(totalSludgeMonthKg / uniqueDays);
    const avgMoisturePct = sludge.length
      ? round2(sludge.reduce((acc, r) => acc + r.moistureContentPct, 0) / sludge.length)
      : 0;

    const totalStoredKg = round2(stor.reduce((acc, s) => acc + s.currentQuantityKg, 0));
    const totalStorageCapacityKg = round2(stor.reduce((acc, s) => acc + s.capacityKg, 0));
    const totalProcessedInputKg = round2(proc.reduce((acc, p) => acc + p.inputSludgeKg, 0));
    const totalProcessedOutputKg = round2(proc.reduce((acc, p) => acc + p.outputSludgeKg, 0));
    const totalDisposedKg = round2(disp.reduce((acc, d) => acc + d.quantityDisposedKg, 0));

    const volumeReductionPct =
      totalProcessedInputKg > 0
        ? round2(((totalProcessedInputKg - totalProcessedOutputKg) / totalProcessedInputKg) * 100)
        : 0;

    const processingCostInr = round2(proc.reduce((acc, p) => acc + p.operationalCostInr, 0));
    const baselineDisposalRate = settings?.baselineDisposalCostPerKgInr ?? 14.5;
    const estimatedDisposalCostInr = round2(
      (totalDisposedKg + totalStoredKg) * baselineDisposalRate
    );
    const estimatedTotalCostInr = round2(processingCostInr + estimatedDisposalCostInr);

    // Daily trend (last 14 records grouped by date)
    const dailyMap = new Map<string, { date: string; sludgeKg: number; wastewaterM3: number; moistureSum: number; count: number }>();
    for (const r of sludge) {
      const day = r.recordedAt.slice(0, 10);
      const curr = dailyMap.get(day) || { date: day, sludgeKg: 0, wastewaterM3: 0, moistureSum: 0, count: 0 };
      curr.sludgeKg = round2(curr.sludgeKg + r.sludgeGeneratedKg);
      curr.wastewaterM3 = round2(curr.wastewaterM3 + r.wastewaterTreatedM3);
      curr.moistureSum += r.moistureContentPct;
      curr.count += 1;
      dailyMap.set(day, curr);
    }
    const dailyTrend = Array.from(dailyMap.values()).map((d) => ({
      date: d.date.slice(5),
      fullDate: d.date,
      sludgeKg: d.sludgeKg,
      wastewaterM3: d.wastewaterM3,
      avgMoisturePct: round2(d.moistureSum / d.count),
    }));

    // Monthly trend grouped by YYYY-MM
    const monthlyMap = new Map<string, { month: string; sludgeKg: number; wastewaterM3: number }>();
    for (const r of sludge) {
      const m = r.recordedAt.slice(0, 7);
      const curr = monthlyMap.get(m) || { month: m, sludgeKg: 0, wastewaterM3: 0 };
      curr.sludgeKg = round2(curr.sludgeKg + r.sludgeGeneratedKg);
      curr.wastewaterM3 = round2(curr.wastewaterM3 + r.wastewaterTreatedM3);
      monthlyMap.set(m, curr);
    }
    const monthlyTrend = Array.from(monthlyMap.values());

    // Processing efficiency by stage
    const processingEfficiency = proc.map((p) => ({
      batchId: p.batchId,
      stage: p.processStage.replace('Sludge ', ''),
      efficiencyPct: p.efficiencyScorePct ?? 0,
      moistureReductionPct: p.moistureReductionPct ?? 0,
      massReductionPct: p.massReductionPct ?? 0,
    }));

    // Storage capacity utilization
    const storageUtilisation = stor.map((s) => ({
      bayCode: s.bayCode,
      location: s.storageLocation,
      currentKg: s.currentQuantityKg,
      capacityKg: s.capacityKg,
      utilisationPct: calculateStorageUtilisation(s.currentQuantityKg, s.capacityKg),
      durationDays: calculateDaysBetween(s.storageDate),
    }));

    // Disposal distribution by method
    const dispMethodMap = new Map<string, number>();
    for (const d of disp) {
      dispMethodMap.set(
        d.disposalMethod,
        round2((dispMethodMap.get(d.disposalMethod) || 0) + d.quantityDisposedKg)
      );
    }
    const disposalDistribution = Array.from(dispMethodMap.entries()).map(([method, quantityKg]) => ({
      method,
      quantityKg,
    }));

    // Operational Alerts derived directly from DB state & configured thresholds
    const alerts: Array<{ id: string; severity: 'warning' | 'critical'; category: string; message: string; link: string }> = [];

    const spikeLimit = settings?.dailySludgeSpikeKg ?? 4200;
    if (latestDaySludgeKg > spikeLimit) {
      alerts.push({
        id: 'alert-high-gen',
        severity: 'warning',
        category: 'High Sludge Generation',
        message: `Latest day generation (${latestDaySludgeKg.toLocaleString()} kg) exceeded threshold (${spikeLimit.toLocaleString()} kg).`,
        link: '/generation',
      });
    }

    const moistureLimit = settings?.moistureAlertThresholdPct ?? 95;
    if (avgMoisturePct > moistureLimit) {
      alerts.push({
        id: 'alert-moisture',
        severity: 'warning',
        category: 'Excessive Moisture Content',
        message: `Average incoming sludge moisture (${avgMoisturePct}%) exceeds ${moistureLimit}% benchmark — thickening recommended.`,
        link: '/processing',
      });
    }

    const capLimit = settings?.storageCapacityAlertPct ?? 80;
    const durLimit = settings?.storageDurationWarningDays ?? 75;
    for (const s of stor) {
      const util = calculateStorageUtilisation(s.currentQuantityKg, s.capacityKg);
      const dur = calculateDaysBetween(s.storageDate);
      if (util >= capLimit) {
        alerts.push({
          id: `alert-stor-cap-${s._id}`,
          severity: util >= 90 ? 'critical' : 'warning',
          category: 'Storage Capacity Limit',
          message: `${s.bayCode} (${s.storageLocation}) is at ${util}% capacity (${s.currentQuantityKg.toLocaleString()} / ${s.capacityKg.toLocaleString()} kg).`,
          link: '/storage',
        });
      }
      if (dur >= durLimit) {
        alerts.push({
          id: `alert-stor-dur-${s._id}`,
          severity: dur >= s.maxAllowedDurationDays ? 'critical' : 'warning',
          category: 'Storage Duration Limit',
          message: `${s.bayCode} sludge stored for ${dur} days (max ${s.maxAllowedDurationDays} days).`,
          link: '/storage',
        });
      }
    }

    const pendingDisp = disp.filter((d) => d.verificationStatus !== 'Verified');
    if (pendingDisp.length > 0) {
      alerts.push({
        id: 'alert-pending-disp',
        severity: 'warning',
        category: 'Pending Disposal Verification',
        message: `${pendingDisp.length} disposal record(s) awaiting Environmental Officer verification or certificate upload.`,
        link: '/disposal',
      });
    }

    const unitsWithChar = new Set(chars.map((c) => c.etpUnitCode));
    const missingCharUnits = etpUnits.filter((u) => !unitsWithChar.has(u.unitCode));
    if (missingCharUnits.length > 0) {
      alerts.push({
        id: 'alert-missing-char',
        severity: 'warning',
        category: 'Missing Characterisation Records',
        message: `ETP unit(s) missing recent lab characterisation: ${missingCharUnits.map((u) => u.unitCode).join(', ')}.`,
        link: '/characterisation',
      });
    }

    const now = Date.now();
    for (const c of comp) {
      const expMs = new Date(c.expiryDate).getTime();
      const daysLeft = Math.ceil((expMs - now) / (1000 * 60 * 60 * 24));
      if (daysLeft <= 30 || c.status === 'Attention Required') {
        alerts.push({
          id: `alert-comp-${c._id}`,
          severity: daysLeft <= 15 || c.status === 'Attention Required' ? 'critical' : 'warning',
          category: 'Compliance Deadline',
          message: `${c.authority} record ${c.recordCode} (${c.title}) ${daysLeft <= 0 ? 'expired' : `due in ${daysLeft} days`} — status: ${c.status}.`,
          link: '/compliance',
        });
      }
    }

    res.json({
      success: true,
      data: {
        kpis: {
          dailySludgeKg: latestDaySludgeKg || avgDailySludgeKg,
          monthlySludgeKg: totalSludgeMonthKg,
          avgMoisturePct,
          totalStoredKg,
          totalStorageCapacityKg,
          totalProcessedKg: totalProcessedInputKg,
          totalDisposedKg,
          volumeReductionPct,
          estimatedCostInr: estimatedTotalCostInr,
        },
        charts: {
          dailyTrend,
          monthlyTrend,
          processingEfficiency,
          storageUtilisation,
          disposalDistribution,
        },
        alerts,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: (err as Error).message });
  }
});

// --- Sludge Generation API ---
router.get('/sludge-generation', async (req, res) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
    const search = String(req.query.search || '').trim().toLowerCase();
    const industryId = req.query.industryId ? String(req.query.industryId) : '';
    const period = String(req.query.period || 'daily');

    let records = await db.sludgeRecords.find(
      industryId && industryId !== 'all' ? { industryId } : {}
    );

    if (search) {
      records = records.filter(
        (r) =>
          r.industryName.toLowerCase().includes(search) ||
          r.etpUnitCode.toLowerCase().includes(search) ||
          r.generationSource.toLowerCase().includes(search)
      );
    }

    records.sort((a, b) => new Date(b.recordedAt).getTime() - new Date(a.recordedAt).getTime());

    // Aggregations for daily/weekly/monthly view
    const groupedMap = new Map<string, { label: string; totalWastewaterM3: number; totalSludgeKg: number; moistureSum: number; count: number }>();
    for (const r of records) {
      const d = new Date(r.recordedAt);
      let key = r.recordedAt.slice(0, 10);
      if (period === 'weekly') {
        const startOfYear = new Date(d.getFullYear(), 0, 1);
        const week = Math.ceil(((d.getTime() - startOfYear.getTime()) / 86400000 + startOfYear.getDay() + 1) / 7);
        key = `${d.getFullYear()}-W${String(week).padStart(2, '0')}`;
      } else if (period === 'monthly') {
        key = r.recordedAt.slice(0, 7);
      }
      const curr = groupedMap.get(key) || { label: key, totalWastewaterM3: 0, totalSludgeKg: 0, moistureSum: 0, count: 0 };
      curr.totalWastewaterM3 = round2(curr.totalWastewaterM3 + r.wastewaterTreatedM3);
      curr.totalSludgeKg = round2(curr.totalSludgeKg + r.sludgeGeneratedKg);
      curr.moistureSum += r.moistureContentPct;
      curr.count += 1;
      groupedMap.set(key, curr);
    }
    const summaryBuckets = Array.from(groupedMap.values()).map((b) => ({
      ...b,
      avgMoisturePct: round2(b.moistureSum / b.count),
      calculatedRateKgPerM3: b.totalWastewaterM3 > 0 ? round2(b.totalSludgeKg / b.totalWastewaterM3) : null,
    }));

    const total = records.length;
    const paginated = records.slice((page - 1) * limit, page * limit);

    res.json({
      success: true,
      data: paginated,
      summaryBuckets,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: (err as Error).message });
  }
});

router.post(
  '/sludge-generation',
  requireRoles('Administrator', 'ETP Operator'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const {
        industryId,
        etpUnitId,
        recordedAt,
        wastewaterTreatedM3,
        sludgeGeneratedKg,
        moistureContentPct,
        generationSource,
        treatmentChemicalsUsed,
        operatorRemarks,
      } = req.body as Record<string, unknown>;

      if (!industryId || !etpUnitId) {
        res.status(400).json({ success: false, message: 'Industry and ETP unit are required.' });
        return;
      }

      const [ind, unit] = await Promise.all([
        db.industries.findById(String(industryId)),
        db.etpUnits.findById(String(etpUnitId)),
      ]);
      if (!ind || !unit) {
        res.status(404).json({ success: false, message: 'Selected industry or ETP unit not found.' });
        return;
      }

      const ww = Number(wastewaterTreatedM3);
      const sg = Number(sludgeGeneratedKg);
      const mc = Number(moistureContentPct);

      if (!Number.isFinite(ww) || ww < 0 || !Number.isFinite(sg) || sg < 0 || !Number.isFinite(mc) || mc < 0 || mc > 100) {
        res.status(400).json({ success: false, message: 'Invalid numeric measurements for wastewater, sludge, or moisture %.' });
        return;
      }

      const { rate, status } = calculateSludgeGenerationRate(sg, ww);

      const created = await db.sludgeRecords.create({
        industryId: ind._id,
        industryName: ind.name,
        etpUnitId: unit._id,
        etpUnitCode: unit.unitCode,
        recordedAt: recordedAt ? new Date(String(recordedAt)).toISOString() : new Date().toISOString(),
        wastewaterTreatedM3: ww,
        sludgeGeneratedKg: sg,
        moistureContentPct: mc,
        generationSource: String(generationSource || 'Primary Clarifier Underflow'),
        treatmentChemicalsUsed: String(treatmentChemicalsUsed || ''),
        operatorRemarks: String(operatorRemarks || ''),
        generationRateKgPerM3: rate,
        rateCalculationStatus: status,
        recordedBy: req.user!.name,
      });

      await writeAuditLog(
        req.user,
        'CREATE_SLUDGE_GENERATION',
        'Sludge Generation',
        `Logged ${sg} kg sludge (${unit.unitCode})`,
        created._id
      );

      res.status(201).json({ success: true, data: created });
    } catch (err) {
      res.status(500).json({ success: false, message: (err as Error).message });
    }
  }
);

router.delete(
  '/sludge-generation/:id',
  requireRoles('Administrator', 'ETP Operator'),
  async (req: AuthenticatedRequest, res) => {
    const id = String(req.params.id);
    const ok = await db.sludgeRecords.findByIdAndDelete(id);
    if (!ok) {
      res.status(404).json({ success: false, message: 'Record not found' });
      return;
    }
    await writeAuditLog(req.user, 'DELETE_SLUDGE_GENERATION', 'Sludge Generation', `Deleted record ${id}`, id);
    res.json({ success: true, message: 'Deleted' });
  }
);

// --- Sludge Characterisation API ---
router.get('/characterisation', async (req, res) => {
  const industryId = req.query.industryId ? String(req.query.industryId) : '';
  const records = await db.characterisationRecords.find(
    industryId && industryId !== 'all' ? { industryId } : {}
  );
  records.sort((a, b) => new Date(b.sampleDate).getTime() - new Date(a.sampleDate).getTime());
  res.json({ success: true, data: records });
});

router.post(
  '/characterisation',
  requireRoles('Administrator', 'ETP Operator', 'Environmental Officer'),
  uploadMiddleware.single('reportFile'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const body = req.body as Record<string, string>;
      const ind = await db.industries.findById(body.industryId);
      if (!ind) {
        res.status(404).json({ success: false, message: 'Industry not found.' });
        return;
      }

      const solids = calculateSolidsAndMoisture({
        drySolidsMassKg: body.drySolidsMassKg ? Number(body.drySolidsMassKg) : undefined,
        wetSludgeMassKg: body.wetSludgeMassKg ? Number(body.wetSludgeMassKg) : undefined,
        measuredMoisturePct: body.moistureContentPct ? Number(body.moistureContentPct) : undefined,
        measuredTotalSolidsPct: body.totalSolidsPct ? Number(body.totalSolidsPct) : undefined,
      });

      const heavyMetals = {
        chromiumMgKg: body.chromiumMgKg ? Number(body.chromiumMgKg) : 0,
        leadMgKg: body.leadMgKg ? Number(body.leadMgKg) : 0,
        nickelMgKg: body.nickelMgKg ? Number(body.nickelMgKg) : 0,
        zincMgKg: body.zincMgKg ? Number(body.zincMgKg) : 0,
        copperMgKg: body.copperMgKg ? Number(body.copperMgKg) : 0,
      };

      const settings = await db.systemSettings.findOne({ key: 'default' });
      const chemPayload = {
        pH: Number(body.pH) || 7.0,
        codMgL: Number(body.codMgL) || 0,
        oilAndGreaseMgKg: Number(body.oilAndGreaseMgKg) || 0,
        phenolMgKg: Number(body.phenolMgKg) || 0,
        sulphideMgKg: Number(body.sulphideMgKg) || 0,
        heavyMetals,
      };
      const flaggedParameters = evaluateCharacterisationFlags(chemPayload, settings);

      const created = await db.characterisationRecords.create({
        sampleId: body.sampleId?.trim() || `LAB-${Date.now().toString().slice(-6)}`,
        industryId: ind._id,
        industryName: ind.name,
        etpUnitCode: body.etpUnitCode || 'ETP-UNIT-01',
        sampleDate: body.sampleDate || new Date().toISOString().slice(0, 10),
        laboratoryName: body.laboratoryName?.trim() || 'Internal ETP Lab',
        wetSludgeMassKg: body.wetSludgeMassKg ? Number(body.wetSludgeMassKg) : undefined,
        drySolidsMassKg: body.drySolidsMassKg ? Number(body.drySolidsMassKg) : undefined,
        moistureContentPct: solids.moistureContentPct,
        totalSolidsPct: solids.totalSolidsPct,
        solidsCalculationBasis: solids.basis,
        sludgeDensityKgM3: Number(body.sludgeDensityKgM3) || 1150,
        colour: body.colour?.trim() || 'Dark Grey',
        texture: body.texture?.trim() || 'Semi-solid Cake',
        odour: body.odour?.trim() || 'Mild Organic',
        ...chemPayload,
        reportFileUrl: req.file ? `/api/uploads/${req.file.filename}` : undefined,
        reportFileName: req.file ? req.file.originalname : undefined,
        flaggedParameters,
        attentionRequired: flaggedParameters.length > 0,
        recordedBy: req.user!.name,
      });

      if (flaggedParameters.length > 0) {
        await db.notifications.create({
          title: `Lab Parameter Alert: ${created.sampleId}`,
          message: `${created.industryName} exceeded configured thresholds: ${flaggedParameters.join(', ')}.`,
          severity: 'critical',
          module: 'Sludge Characterisation',
          read: false,
          targetRoles: ['Administrator', 'Environmental Officer', 'ETP Operator'],
        });
      }

      await writeAuditLog(
        req.user,
        'CREATE_CHARACTERISATION',
        'Sludge Characterisation',
        `Recorded lab sample ${created.sampleId} (${flaggedParameters.length} flags)`,
        created._id
      );

      res.status(201).json({ success: true, data: created });
    } catch (err) {
      res.status(500).json({ success: false, message: (err as Error).message });
    }
  }
);

router.delete(
  '/characterisation/:id',
  requireRoles('Administrator', 'Environmental Officer'),
  async (req: AuthenticatedRequest, res) => {
    const id = String(req.params.id);
    const ok = await db.characterisationRecords.findByIdAndDelete(id);
    if (!ok) {
      res.status(404).json({ success: false, message: 'Sample record not found' });
      return;
    }
    await writeAuditLog(req.user, 'DELETE_CHARACTERISATION', 'Sludge Characterisation', `Deleted sample ${id}`, id);
    res.json({ success: true, message: 'Deleted' });
  }
);

// --- Sludge Processing API ---
router.get('/processing', async (req, res) => {
  const industryId = req.query.industryId ? String(req.query.industryId) : '';
  const records = await db.processingRecords.find(
    industryId && industryId !== 'all' ? { industryId } : {}
  );
  records.sort((a, b) => new Date(b.processedAt).getTime() - new Date(a.processedAt).getTime());
  res.json({ success: true, data: records });
});

router.post(
  '/processing',
  requireRoles('Administrator', 'ETP Operator'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const body = req.body as Record<string, unknown>;
      const ind = await db.industries.findById(String(body.industryId || ''));
      if (!ind) {
        res.status(404).json({ success: false, message: 'Industry not found.' });
        return;
      }

      const inputSludgeKg = Number(body.inputSludgeKg);
      const outputSludgeKg = Number(body.outputSludgeKg);
      const initialMoisturePct = Number(body.initialMoisturePct);
      const finalMoisturePct = Number(body.finalMoisturePct);
      const operationalCostInr = Number(body.operationalCostInr) || 0;

      if (
        !Number.isFinite(inputSludgeKg) ||
        inputSludgeKg <= 0 ||
        !Number.isFinite(outputSludgeKg) ||
        outputSludgeKg < 0
      ) {
        res.status(400).json({ success: false, message: 'Valid positive input sludge quantity and non-negative output quantity required.' });
        return;
      }

      const metrics = calculateProcessingMetrics({
        inputSludgeKg,
        outputSludgeKg,
        initialMoisturePct,
        finalMoisturePct,
        operationalCostInr,
      });

      const created = await db.processingRecords.create({
        batchId: String(body.batchId || `PRC-${Date.now().toString().slice(-6)}`),
        industryId: ind._id,
        industryName: ind.name,
        etpUnitCode: String(body.etpUnitCode || 'ETP-UNIT-01'),
        processStage: (body.processStage as
          | 'Sludge Thickening'
          | 'Sludge Dewatering'
          | 'Sludge Drying'
          | 'Chemical Conditioning'
          | 'Mechanical Processing') || 'Sludge Dewatering',
        processedAt: body.processedAt ? new Date(String(body.processedAt)).toISOString() : new Date().toISOString(),
        inputSludgeKg,
        outputSludgeKg,
        initialMoisturePct,
        finalMoisturePct,
        equipmentUsed: String(body.equipmentUsed || 'Filter Press'),
        chemicalConsumptionKg: Number(body.chemicalConsumptionKg) || 0,
        chemicalName: String(body.chemicalName || 'Polyelectrolyte'),
        processingTimeHours: Number(body.processingTimeHours) || 1,
        operationalCostInr,
        operatorName: String(body.operatorName || req.user!.name),
        ...metrics,
      });

      await writeAuditLog(
        req.user,
        'CREATE_PROCESSING',
        'Sludge Processing',
        `Recorded ${created.processStage} batch ${created.batchId} (${inputSludgeKg} kg -> ${outputSludgeKg} kg)`,
        created._id
      );

      res.status(201).json({ success: true, data: created });
    } catch (err) {
      res.status(500).json({ success: false, message: (err as Error).message });
    }
  }
);

router.delete(
  '/processing/:id',
  requireRoles('Administrator', 'ETP Operator'),
  async (req: AuthenticatedRequest, res) => {
    const id = String(req.params.id);
    const ok = await db.processingRecords.findByIdAndDelete(id);
    if (!ok) {
      res.status(404).json({ success: false, message: 'Processing batch not found' });
      return;
    }
    await writeAuditLog(req.user, 'DELETE_PROCESSING', 'Sludge Processing', `Deleted batch ${id}`, id);
    res.json({ success: true, message: 'Deleted' });
  }
);

// --- Volume Reduction Analytics API ---
router.get('/volume-reduction', async (req, res) => {
  try {
    const industryId = req.query.industryId ? String(req.query.industryId) : '';
    const [records, settings] = await Promise.all([
      db.processingRecords.find(industryId && industryId !== 'all' ? { industryId } : {}),
      db.systemSettings.findOne({ key: 'default' }),
    ]);
    records.sort((a, b) => new Date(a.processedAt).getTime() - new Date(b.processedAt).getTime());

    const totalInputKg = round2(records.reduce((acc, r) => acc + r.inputSludgeKg, 0));
    const totalOutputKg = round2(records.reduce((acc, r) => acc + r.outputSludgeKg, 0));
    const totalMassReducedKg = round2(Math.max(0, totalInputKg - totalOutputKg));
    const overallMassReductionPct = totalInputKg > 0 ? round2((totalMassReducedKg / totalInputKg) * 100) : 0;

    const avgMoistureReductionPct = records.length
      ? round2(records.reduce((acc, r) => acc + (r.moistureReductionPct ?? 0), 0) / records.length)
      : 0;
    const avgVolumeReductionPct = records.length
      ? round2(records.reduce((acc, r) => acc + (r.estimatedVolumeReductionPct ?? 0), 0) / records.length)
      : 0;
    const avgEfficiencyPct = records.length
      ? round2(records.reduce((acc, r) => acc + (r.efficiencyScorePct ?? 0), 0) / records.length)
      : 0;

    const disposalRate = settings?.baselineDisposalCostPerKgInr ?? 14.5;
    const grossDisposalSavingsInr = round2(totalMassReducedKg * disposalRate);
    const totalProcessingCostInr = round2(records.reduce((acc, r) => acc + r.operationalCostInr, 0));
    const netSavingsEstimateInr = round2(grossDisposalSavingsInr - totalProcessingCostInr);

    res.json({
      success: true,
      data: {
        summary: {
          totalInputKg,
          totalOutputKg,
          totalMassReducedKg,
          overallMassReductionPct,
          avgMoistureReductionPct,
          avgVolumeReductionPct,
          avgEfficiencyPct,
          grossDisposalSavingsInr,
          totalProcessingCostInr,
          netSavingsEstimateInr,
          disposalRatePerKgInr: disposalRate,
        },
        batches: records,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: (err as Error).message });
  }
});

export default router;
