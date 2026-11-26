import { Router } from 'express';
import { db } from '../db/repository.ts';
import {
  authenticateToken,
  requireRoles,
  uploadMiddleware,
  writeAuditLog,
  type AuthenticatedRequest,
} from '../middleware/auth.ts';
import { calculateDaysBetween, calculateStorageUtilisation } from '../utils/calculations.ts';
import type { SystemSettingDoc } from '../types/index.ts';

const router = Router();
router.use(authenticateToken);

function computeStorageStatus(
  utilisationPct: number,
  durationDays: number,
  maxAllowedDays: number,
  settings: SystemSettingDoc | null
): 'Normal' | 'Near Capacity' | 'Duration Warning' | 'Critical' {
  const capWarn = settings?.storageCapacityAlertPct ?? 80;
  const durWarn = settings?.storageDurationWarningDays ?? 75;
  if (utilisationPct >= 95 || durationDays >= maxAllowedDays) return 'Critical';
  if (utilisationPct >= capWarn) return 'Near Capacity';
  if (durationDays >= durWarn) return 'Duration Warning';
  return 'Normal';
}

// --- Storage Management API ---
router.get('/storage', async (req, res) => {
  const industryId = req.query.industryId ? String(req.query.industryId) : '';
  const [bays, settings] = await Promise.all([
    db.storageRecords.find(industryId && industryId !== 'all' ? { industryId } : {}),
    db.systemSettings.findOne({ key: 'default' }),
  ]);

  const enriched = bays.map((b) => {
    const utilisationPct = calculateStorageUtilisation(b.currentQuantityKg, b.capacityKg);
    const storageDurationDays = calculateDaysBetween(b.storageDate);
    const status = computeStorageStatus(utilisationPct, storageDurationDays, b.maxAllowedDurationDays, settings);
    return { ...b, utilisationPct, storageDurationDays, status };
  });
  res.json({ success: true, data: enriched });
});

router.post(
  '/storage',
  requireRoles('Administrator', 'ETP Operator'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const body = req.body as Record<string, unknown>;
      const ind = await db.industries.findById(String(body.industryId || ''));
      if (!ind) {
        res.status(404).json({ success: false, message: 'Industry not found' });
        return;
      }
      const capacityKg = Number(body.capacityKg);
      const currentQuantityKg = Number(body.currentQuantityKg);
      if (!Number.isFinite(capacityKg) || capacityKg <= 0 || !Number.isFinite(currentQuantityKg) || currentQuantityKg < 0) {
        res.status(400).json({ success: false, message: 'Valid storage capacity and current quantity required.' });
        return;
      }

      const settings = await db.systemSettings.findOne({ key: 'default' });
      const storageDate = String(body.storageDate || new Date().toISOString().slice(0, 10));
      const maxAllowedDurationDays = Number(body.maxAllowedDurationDays) || 90;
      const utilisationPct = calculateStorageUtilisation(currentQuantityKg, capacityKg);
      const storageDurationDays = calculateDaysBetween(storageDate);
      const status = computeStorageStatus(utilisationPct, storageDurationDays, maxAllowedDurationDays, settings);

      const created = await db.storageRecords.create({
        bayCode: String(body.bayCode || `STOR-${Date.now().toString().slice(-4)}`),
        storageLocation: String(body.storageLocation || 'Covered Hazardous Shed'),
        industryId: ind._id,
        industryName: ind.name,
        capacityKg,
        currentQuantityKg,
        storageDate,
        sludgeCategory: (body.sludgeCategory as 'Chemical ETP Cake') || 'Chemical ETP Cake',
        moistureContentPct: Number(body.moistureContentPct) || 70,
        maxAllowedDurationDays,
        utilisationPct,
        storageDurationDays,
        leachateLogs: [],
        odourLogs: [],
        status,
      });

      await writeAuditLog(req.user, 'CREATE_STORAGE_BAY', 'Storage Management', `Added storage bay ${created.bayCode}`, created._id);
      res.status(201).json({ success: true, data: created });
    } catch (err) {
      res.status(500).json({ success: false, message: (err as Error).message });
    }
  }
);

router.post(
  '/storage/:id/leachate',
  requireRoles('Administrator', 'ETP Operator', 'Environmental Officer'),
  async (req: AuthenticatedRequest, res) => {
    const bay = await db.storageRecords.findById(String(req.params.id));
    if (!bay) {
      res.status(404).json({ success: false, message: 'Storage bay not found' });
      return;
    }
    const { detected, phLevel, actionTaken } = req.body as {
      detected?: boolean;
      phLevel?: number;
      actionTaken?: string;
    };
    const nextLogs = [
      {
        loggedAt: new Date().toISOString(),
        detected: Boolean(detected),
        phLevel: phLevel !== undefined ? Number(phLevel) : undefined,
        actionTaken: String(actionTaken || 'Routine inspection logged'),
        loggedBy: req.user!.name,
      },
      ...(bay.leachateLogs || []),
    ];
    const updated = await db.storageRecords.findByIdAndUpdate(bay._id, { leachateLogs: nextLogs });
    await writeAuditLog(req.user, 'LOG_LEACHATE', 'Storage Management', `Logged leachate check on ${bay.bayCode}`, bay._id);
    res.json({ success: true, data: updated });
  }
);

router.post(
  '/storage/:id/odour',
  requireRoles('Administrator', 'ETP Operator', 'Environmental Officer'),
  async (req: AuthenticatedRequest, res) => {
    const bay = await db.storageRecords.findById(String(req.params.id));
    if (!bay) {
      res.status(404).json({ success: false, message: 'Storage bay not found' });
      return;
    }
    const { intensity, notes } = req.body as {
      intensity?: 'None' | 'Mild' | 'Moderate' | 'Severe';
      notes?: string;
    };
    const nextLogs = [
      {
        loggedAt: new Date().toISOString(),
        intensity: intensity || 'None',
        notes: String(notes || 'Routine perimeter check'),
        loggedBy: req.user!.name,
      },
      ...(bay.odourLogs || []),
    ];
    const updated = await db.storageRecords.findByIdAndUpdate(bay._id, { odourLogs: nextLogs });
    await writeAuditLog(req.user, 'LOG_ODOUR', 'Storage Management', `Logged odour check on ${bay.bayCode}`, bay._id);
    res.json({ success: true, data: updated });
  }
);

router.put(
  '/storage/:id',
  requireRoles('Administrator', 'ETP Operator'),
  async (req: AuthenticatedRequest, res) => {
    const bay = await db.storageRecords.findById(String(req.params.id));
    if (!bay) {
      res.status(404).json({ success: false, message: 'Storage bay not found' });
      return;
    }
    const settings = await db.systemSettings.findOne({ key: 'default' });
    const qty = req.body.currentQuantityKg !== undefined ? Number(req.body.currentQuantityKg) : bay.currentQuantityKg;
    const cap = req.body.capacityKg !== undefined ? Number(req.body.capacityKg) : bay.capacityKg;
    const utilisationPct = calculateStorageUtilisation(qty, cap);
    const storageDurationDays = calculateDaysBetween(req.body.storageDate || bay.storageDate);
    const status = computeStorageStatus(utilisationPct, storageDurationDays, bay.maxAllowedDurationDays, settings);

    const updated = await db.storageRecords.findByIdAndUpdate(bay._id, {
      ...req.body,
      currentQuantityKg: qty,
      capacityKg: cap,
      utilisationPct,
      storageDurationDays,
      status,
    });
    await writeAuditLog(req.user, 'UPDATE_STORAGE', 'Storage Management', `Updated ${bay.bayCode} quantity to ${qty} kg`, bay._id);
    res.json({ success: true, data: updated });
  }
);

// --- Transportation API ---
router.get('/transportation', async (req, res) => {
  const industryId = req.query.industryId ? String(req.query.industryId) : '';
  const records = await db.transportationRecords.find(
    industryId && industryId !== 'all' ? { industryId } : {}
  );
  records.sort((a, b) => new Date(b.dispatchDateTime).getTime() - new Date(a.dispatchDateTime).getTime());
  res.json({ success: true, data: records });
});

router.post(
  '/transportation',
  requireRoles('Administrator', 'ETP Operator'),
  uploadMiddleware.single('document'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const body = req.body as Record<string, string>;
      const ind = await db.industries.findById(body.industryId);
      if (!ind) {
        res.status(404).json({ success: false, message: 'Industry not found' });
        return;
      }
      const qty = Number(body.sludgeQuantityKg);
      if (!Number.isFinite(qty) || qty <= 0) {
        res.status(400).json({ success: false, message: 'Sludge quantity must be greater than 0.' });
        return;
      }

      const created = await db.transportationRecords.create({
        manifestNumber: body.manifestNumber?.trim() || `FORM10-${Date.now().toString().slice(-6)}`,
        industryId: ind._id,
        industryName: ind.name,
        storageBayCode: body.storageBayCode || undefined,
        vehicleRegistration: body.vehicleRegistration?.trim() || 'KA-01-XX-0000',
        transporterName: body.transporterName?.trim() || 'Authorised HazWaste Carrier',
        transporterAuthNo: body.transporterAuthNo?.trim() || 'Pending Auth',
        driverName: body.driverName?.trim() || 'Assigned Driver',
        driverPhone: body.driverPhone?.trim() || '',
        dispatchDateTime: body.dispatchDateTime ? new Date(body.dispatchDateTime).toISOString() : new Date().toISOString(),
        sludgeQuantityKg: qty,
        destinationFacility: body.destinationFacility?.trim() || 'Authorised TSDF Facility',
        shipmentStatus: (body.shipmentStatus as 'Scheduled' | 'In Transit' | 'Delivered' | 'Verified') || 'In Transit',
        documentUrl: req.file ? `/api/uploads/${req.file.filename}` : undefined,
        documentName: req.file ? req.file.originalname : undefined,
        recordedBy: req.user!.name,
      });

      await writeAuditLog(
        req.user,
        'CREATE_TRANSPORT',
        'Transportation',
        `Dispatched manifest ${created.manifestNumber} (${qty} kg)`,
        created._id
      );

      res.status(201).json({ success: true, data: created });
    } catch (err) {
      res.status(500).json({ success: false, message: (err as Error).message });
    }
  }
);

router.patch(
  '/transportation/:id/status',
  requireRoles('Administrator', 'ETP Operator', 'Environmental Officer'),
  async (req: AuthenticatedRequest, res) => {
    const id = String(req.params.id);
    const { shipmentStatus, deliveryRemarks } = req.body as {
      shipmentStatus: 'Scheduled' | 'In Transit' | 'Delivered' | 'Verified';
      deliveryRemarks?: string;
    };
    const updated = await db.transportationRecords.findByIdAndUpdate(id, {
      shipmentStatus,
      ...(deliveryRemarks ? { deliveryRemarks } : {}),
      ...(shipmentStatus === 'Delivered' || shipmentStatus === 'Verified'
        ? { deliveryConfirmedAt: new Date().toISOString() }
        : {}),
    });
    if (!updated) {
      res.status(404).json({ success: false, message: 'Shipment not found' });
      return;
    }
    await writeAuditLog(req.user, 'UPDATE_SHIPMENT_STATUS', 'Transportation', `Manifest ${updated.manifestNumber} marked ${shipmentStatus}`, id);
    res.json({ success: true, data: updated });
  }
);

// --- Disposal Management API ---
router.get('/disposal', async (req, res) => {
  const industryId = req.query.industryId ? String(req.query.industryId) : '';
  const records = await db.disposalRecords.find(
    industryId && industryId !== 'all' ? { industryId } : {}
  );
  records.sort((a, b) => new Date(b.disposalDate).getTime() - new Date(a.disposalDate).getTime());
  res.json({ success: true, data: records });
});

router.post(
  '/disposal',
  requireRoles('Administrator', 'ETP Operator', 'Environmental Officer'),
  uploadMiddleware.single('certificate'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const body = req.body as Record<string, string>;
      const ind = await db.industries.findById(body.industryId);
      if (!ind) {
        res.status(404).json({ success: false, message: 'Industry not found' });
        return;
      }
      const qty = Number(body.quantityDisposedKg);
      if (!Number.isFinite(qty) || qty <= 0) {
        res.status(400).json({ success: false, message: 'Quantity disposed must be greater than 0.' });
        return;
      }

      const created = await db.disposalRecords.create({
        disposalRefNo: body.disposalRefNo?.trim() || `DISP-${Date.now().toString().slice(-6)}`,
        industryId: ind._id,
        industryName: ind.name,
        transportationId: body.transportationId || undefined,
        manifestNumber: body.manifestNumber?.trim() || 'UNLINKED',
        disposalFacilityName: body.disposalFacilityName?.trim() || 'Authorised TSDF Facility',
        facilityAuthDetails: body.facilityAuthDetails?.trim() || 'CPCB/KSPCB Authorised',
        disposalMethod: (body.disposalMethod as 'TSDF Secured Landfill') || 'TSDF Secured Landfill',
        quantityDisposedKg: qty,
        disposalDate: body.disposalDate || new Date().toISOString().slice(0, 10),
        certificateUrl: req.file ? `/api/uploads/${req.file.filename}` : undefined,
        certificateName: req.file ? req.file.originalname : undefined,
        verificationStatus: 'Pending',
        remarks: body.remarks || '',
      });

      await writeAuditLog(
        req.user,
        'CREATE_DISPOSAL',
        'Disposal Management',
        `Recorded disposal ${created.disposalRefNo} (${qty} kg)`,
        created._id
      );

      res.status(201).json({ success: true, data: created });
    } catch (err) {
      res.status(500).json({ success: false, message: (err as Error).message });
    }
  }
);

router.patch(
  '/disposal/:id/verify',
  requireRoles('Administrator', 'Environmental Officer'),
  async (req: AuthenticatedRequest, res) => {
    const id = String(req.params.id);
    const { verificationStatus, remarks } = req.body as {
      verificationStatus: 'Pending' | 'Verified' | 'Attention Required';
      remarks?: string;
    };
    const updated = await db.disposalRecords.findByIdAndUpdate(id, {
      verificationStatus,
      verifiedBy: req.user!.name,
      verifiedAt: new Date().toISOString(),
      ...(remarks !== undefined ? { remarks } : {}),
    });
    if (!updated) {
      res.status(404).json({ success: false, message: 'Disposal record not found' });
      return;
    }
    await writeAuditLog(req.user, 'VERIFY_DISPOSAL', 'Disposal Management', `${updated.disposalRefNo} marked ${verificationStatus}`, id);
    res.json({ success: true, data: updated });
  }
);

// --- Compliance & Safety API ---
router.get('/compliance', async (req, res) => {
  const industryId = req.query.industryId ? String(req.query.industryId) : '';
  const records = await db.complianceRecords.find(
    industryId && industryId !== 'all' ? { industryId } : {}
  );
  records.sort((a, b) => new Date(a.expiryDate).getTime() - new Date(b.expiryDate).getTime());
  res.json({ success: true, data: records });
});

router.post(
  '/compliance',
  requireRoles('Administrator', 'Environmental Officer'),
  uploadMiddleware.single('document'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const body = req.body as Record<string, string>;
      const ind = await db.industries.findById(body.industryId);
      if (!ind) {
        res.status(404).json({ success: false, message: 'Industry not found' });
        return;
      }
      const checklistCompleted = body.checklistCompleted === 'true';
      const requiredDocumentsPresent = Boolean(req.file) || body.requiredDocumentsPresent === 'true';
      const requestedStatus = body.status as 'Verified' | 'Pending' | 'Attention Required';

      // Enforce compliance integrity: never allow 'Verified' when records/checklists are incomplete
      let finalStatus: 'Verified' | 'Pending' | 'Attention Required' = requestedStatus || 'Pending';
      if (finalStatus === 'Verified' && (!checklistCompleted || !requiredDocumentsPresent)) {
        finalStatus = 'Pending';
      }

      const created = await db.complianceRecords.create({
        recordCode: body.recordCode?.trim() || `CMP-${Date.now().toString().slice(-5)}`,
        industryId: ind._id,
        industryName: ind.name,
        authority: (body.authority as 'CPCB' | 'KSPCB' | 'MOEFCC' | 'Internal EHS') || 'KSPCB',
        category: (body.category as 'Hazardous Waste Authorisation') || 'Hazardous Waste Authorisation',
        title: body.title?.trim() || 'Compliance Record',
        referenceNumber: body.referenceNumber?.trim() || 'REF-PENDING',
        issueDate: body.issueDate || new Date().toISOString().slice(0, 10),
        expiryDate: body.expiryDate || new Date().toISOString().slice(0, 10),
        documentUrl: req.file ? `/api/uploads/${req.file.filename}` : undefined,
        documentName: req.file ? req.file.originalname : undefined,
        checklistCompleted,
        requiredDocumentsPresent,
        status: finalStatus,
        notes: body.notes || '',
        reviewedBy: finalStatus === 'Verified' ? req.user!.name : undefined,
      });

      await writeAuditLog(req.user, 'CREATE_COMPLIANCE', 'Compliance & Safety', `Added ${created.authority} record ${created.recordCode}`, created._id);
      res.status(201).json({ success: true, data: created });
    } catch (err) {
      res.status(500).json({ success: false, message: (err as Error).message });
    }
  }
);

router.patch(
  '/compliance/:id/status',
  requireRoles('Administrator', 'Environmental Officer'),
  async (req: AuthenticatedRequest, res) => {
    const id = String(req.params.id);
    const rec = await db.complianceRecords.findById(id);
    if (!rec) {
      res.status(404).json({ success: false, message: 'Compliance record not found' });
      return;
    }
    const { status, checklistCompleted, requiredDocumentsPresent, notes } = req.body as {
      status?: 'Verified' | 'Pending' | 'Attention Required';
      checklistCompleted?: boolean;
      requiredDocumentsPresent?: boolean;
      notes?: string;
    };

    const nextChecklist = checklistCompleted ?? rec.checklistCompleted;
    const nextDocs = requiredDocumentsPresent ?? rec.requiredDocumentsPresent;
    let nextStatus = status ?? rec.status;
    if (nextStatus === 'Verified' && (!nextChecklist || !nextDocs)) {
      res.status(400).json({
        success: false,
        message: 'Cannot mark Verified until both checklist items and required authorisation documents are complete.',
      });
      return;
    }

    const updated = await db.complianceRecords.findByIdAndUpdate(id, {
      checklistCompleted: nextChecklist,
      requiredDocumentsPresent: nextDocs,
      status: nextStatus,
      ...(notes !== undefined ? { notes } : {}),
      reviewedBy: req.user!.name,
    });
    await writeAuditLog(req.user, 'UPDATE_COMPLIANCE', 'Compliance & Safety', `Updated ${rec.recordCode} -> ${nextStatus}`, id);
    res.json({ success: true, data: updated });
  }
);

// --- Safety & PPE Inspections API ---
router.get('/safety-inspections', async (req, res) => {
  const industryId = req.query.industryId ? String(req.query.industryId) : '';
  const records = await db.safetyInspections.find(
    industryId && industryId !== 'all' ? { industryId } : {}
  );
  records.sort((a, b) => new Date(b.inspectionDate).getTime() - new Date(a.inspectionDate).getTime());
  res.json({ success: true, data: records });
});

router.post(
  '/safety-inspections',
  requireRoles('Administrator', 'Environmental Officer', 'ETP Operator'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const body = req.body as Record<string, unknown>;
      const ind = await db.industries.findById(String(body.industryId || ''));
      if (!ind) {
        res.status(404).json({ success: false, message: 'Industry not found' });
        return;
      }

      const ppePct = Number(body.ppeCompliancePct) || 0;
      const ppeVerified = Boolean(body.ppeVerified);
      const leachateOk = Boolean(body.leachateContainmentOk);
      const ventOk = Boolean(body.ventilationOdourControlOk);
      const incidentReported = Boolean(body.incidentReported);

      const status: 'Verified' | 'Pending' | 'Attention Required' =
        incidentReported || !leachateOk || !ventOk || ppePct < 90
          ? 'Attention Required'
          : ppeVerified
          ? 'Verified'
          : 'Pending';

      const created = await db.safetyInspections.create({
        inspectionCode: String(body.inspectionCode || `SAF-${Date.now().toString().slice(-5)}`),
        industryId: ind._id,
        industryName: ind.name,
        inspectionDate: String(body.inspectionDate || new Date().toISOString().slice(0, 10)),
        inspectorName: String(body.inspectorName || req.user!.name),
        areaInspected: String(body.areaInspected || 'ETP Dewatering & Storage Bay'),
        ppeCompliancePct: ppePct,
        ppeVerified,
        leachateContainmentOk: leachateOk,
        ventilationOdourControlOk: ventOk,
        incidentReported,
        incidentSummary: body.incidentSummary ? String(body.incidentSummary) : undefined,
        correctiveAction: body.correctiveAction ? String(body.correctiveAction) : undefined,
        status,
      });

      await writeAuditLog(req.user, 'CREATE_SAFETY_INSPECTION', 'Compliance & Safety', `Logged safety inspection ${created.inspectionCode}`, created._id);
      res.status(201).json({ success: true, data: created });
    } catch (err) {
      res.status(500).json({ success: false, message: (err as Error).message });
    }
  }
);

export default router;
