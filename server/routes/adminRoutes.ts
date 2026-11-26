import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { db } from '../db/repository.ts';
import {
  authenticateToken,
  requireRoles,
  writeAuditLog,
  type AuthenticatedRequest,
} from '../middleware/auth.ts';
import type { UserRole } from '../types/index.ts';

const router = Router();
router.use(authenticateToken);

// --- Users (Administrator only for management) ---
router.get('/users', requireRoles('Administrator'), async (_req, res) => {
  const users = await db.users.find();
  const safeUsers = users.map(({ passwordHash: _ph, ...rest }) => rest);
  res.json({ success: true, data: safeUsers });
});

router.post('/users', requireRoles('Administrator'), async (req: AuthenticatedRequest, res) => {
  try {
    const { name, email, password, role, department } = req.body as Record<string, string>;
    if (!name?.trim() || !email?.trim() || !password || password.length < 8) {
      res.status(400).json({ success: false, message: 'Valid name, email, and 8+ char password required.' });
      return;
    }
    const exists = await db.users.findOne({ email: email.trim().toLowerCase() });
    if (exists) {
      res.status(409).json({ success: false, message: 'User email already registered.' });
      return;
    }
    const passwordHash = await bcrypt.hash(password, 10);
    const created = await db.users.create({
      name: name.trim(),
      email: email.trim().toLowerCase(),
      passwordHash,
      role: (role as UserRole) || 'ETP Operator',
      department: department?.trim() || 'ETP Operations',
      active: true,
    });
    await writeAuditLog(req.user, 'CREATE_USER', 'User Management', `Created user ${created.email}`, created._id);
    const { passwordHash: _ph, ...safeUser } = created;
    res.status(201).json({ success: true, data: safeUser });
  } catch (err) {
    res.status(500).json({ success: false, message: (err as Error).message });
  }
});

router.put('/users/:id', requireRoles('Administrator'), async (req: AuthenticatedRequest, res) => {
  try {
    const { name, role, department, active } = req.body as {
      name?: string;
      role?: UserRole;
      department?: string;
      active?: boolean;
    };
    const updated = await db.users.findByIdAndUpdate(String(req.params.id), {
      ...(name ? { name: name.trim() } : {}),
      ...(role ? { role } : {}),
      ...(department ? { department: department.trim() } : {}),
      ...(typeof active === 'boolean' ? { active } : {}),
    });
    if (!updated) {
      res.status(404).json({ success: false, message: 'User not found' });
      return;
    }
    await writeAuditLog(req.user, 'UPDATE_USER', 'User Management', `Updated user ${updated.email}`, updated._id);
    const { passwordHash: _ph, ...safeUser } = updated;
    res.json({ success: true, data: safeUser });
  } catch (err) {
    res.status(500).json({ success: false, message: (err as Error).message });
  }
});

router.delete('/users/:id', requireRoles('Administrator'), async (req: AuthenticatedRequest, res) => {
  const id = String(req.params.id);
  if (id === req.user?.userId) {
    res.status(400).json({ success: false, message: 'Cannot delete your own active admin account.' });
    return;
  }
  const ok = await db.users.findByIdAndDelete(id);
  if (!ok) {
    res.status(404).json({ success: false, message: 'User not found' });
    return;
  }
  await writeAuditLog(req.user, 'DELETE_USER', 'User Management', `Deleted user ID ${id}`, id);
  res.json({ success: true, message: 'User removed' });
});

// --- Industries ---
router.get('/industries', async (_req, res) => {
  const industries = await db.industries.find();
  res.json({ success: true, data: industries });
});

router.post(
  '/industries',
  requireRoles('Administrator', 'ETP Operator'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const {
        name,
        code,
        sector,
        location,
        pcbConsentNo,
        consentValidUntil,
        contactOfficer,
        etpUnitCode,
        etpUnitName,
        designCapacityM3Day,
        treatmentProcess,
        storageBayCode,
        storageCapacityKg,
      } = req.body as Record<string, string | number | undefined>;

      const trimmedName = String(name || '').trim();
      const trimmedCode = String(code || '').trim().toUpperCase();

      if (!trimmedName || !trimmedCode) {
        res.status(400).json({ success: false, message: 'Industry name and code are required.' });
        return;
      }

      const existing = await db.industries.find();
      const duplicate = existing.find(
        (i) =>
          i.code.toUpperCase() === trimmedCode ||
          i.name.toLowerCase() === trimmedName.toLowerCase()
      );
      if (duplicate) {
        res.status(409).json({
          success: false,
          message: `An industry with code "${trimmedCode}" or name "${trimmedName}" already exists.`,
        });
        return;
      }

      const cleanSlug = trimmedCode.replace(/[^A-Z0-9]/g, '').slice(0, 6) || 'IND';
      const defaultExpiry = new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10);

      const created = await db.industries.create({
        name: trimmedName,
        code: trimmedCode,
        sector: String(sector || '').trim() || 'Industrial Manufacturing',
        location: String(location || '').trim() || 'Karnataka Industrial Area',
        pcbConsentNo: String(pcbConsentNo || '').trim() || `KSPCB/CFO/${cleanSlug}/2026`,
        consentValidUntil: String(consentValidUntil || '').trim() || defaultExpiry,
        contactOfficer: String(contactOfficer || '').trim() || req.user!.name,
        status: 'Active',
      });

      const resolvedUnitCode =
        String(etpUnitCode || '').trim().toUpperCase() || `ETP-${cleanSlug}-01`;
      const resolvedUnitName =
        String(etpUnitName || '').trim() || `${trimmedName} Primary ETP`;
      const resolvedDesignCap = Math.max(10, Number(designCapacityM3Day) || 350);

      const etpUnit = await db.etpUnits.create({
        unitCode: resolvedUnitCode,
        name: resolvedUnitName,
        industryId: created._id,
        industryName: created.name,
        designCapacityM3Day: resolvedDesignCap,
        treatmentProcess:
          String(treatmentProcess || '').trim() || 'Physico-Chemical + Biological + Filter Press',
        status: 'Operational',
      });

      const resolvedBayCode =
        String(storageBayCode || '').trim().toUpperCase() || `STOR-${cleanSlug}-01`;
      const resolvedBayCap = Math.max(500, Number(storageCapacityKg) || 12000);

      const storageBay = await db.storageRecords.create({
        bayCode: resolvedBayCode,
        industryId: created._id,
        industryName: created.name,
        storageLocation: `${created.location} — Covered Hazardous Shed`,
        capacityKg: resolvedBayCap,
        currentQuantityKg: 0,
        storageDate: new Date().toISOString().slice(0, 10),
        sludgeCategory: 'Chemical ETP Cake',
        moistureContentPct: 68,
        storageDurationDays: 0,
        maxAllowedDurationDays: 90,
        utilisationPct: 0,
        status: 'Normal',
        leachateLogs: [],
        odourLogs: [],
      });

      await writeAuditLog(
        req.user,
        'CREATE_INDUSTRY',
        'Settings',
        `Added industry ${created.name} (${created.code}) with unit ${etpUnit.unitCode} & bay ${storageBay.bayCode}`,
        created._id
      );

      res.status(201).json({
        success: true,
        data: {
          ...created,
          etpUnit,
          storageBay,
        },
      });
    } catch (err) {
      res.status(500).json({ success: false, message: (err as Error).message });
    }
  }
);

router.delete('/industries/:id', requireRoles('Administrator'), async (req: AuthenticatedRequest, res) => {
  const id = String(req.params.id);
  const ok = await db.industries.findByIdAndDelete(id);
  if (!ok) {
    res.status(404).json({ success: false, message: 'Industry not found' });
    return;
  }
  await writeAuditLog(req.user, 'DELETE_INDUSTRY', 'Settings', `Removed industry ${id}`, id);
  res.json({ success: true, message: 'Industry deleted' });
});

// --- ETP Units ---
router.get('/etp-units', async (_req, res) => {
  const units = await db.etpUnits.find();
  res.json({ success: true, data: units });
});

router.post(
  '/etp-units',
  requireRoles('Administrator', 'ETP Operator'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const { unitCode, name, industryId, designCapacityM3Day, treatmentProcess, status } = req.body as {
        unitCode?: string;
        name?: string;
        industryId?: string;
        designCapacityM3Day?: number;
        treatmentProcess?: string;
        status?: 'Operational' | 'Maintenance' | 'Standby';
      };
      if (!unitCode?.trim() || !name?.trim() || !industryId) {
        res.status(400).json({ success: false, message: 'Unit code, name, and industry are required.' });
        return;
      }
      const ind = await db.industries.findById(industryId);
      if (!ind) {
        res.status(404).json({ success: false, message: 'Selected industry not found.' });
        return;
      }
      const created = await db.etpUnits.create({
        unitCode: unitCode.trim().toUpperCase(),
        name: name.trim(),
        industryId: ind._id,
        industryName: ind.name,
        designCapacityM3Day: Number(designCapacityM3Day) || 100,
        treatmentProcess: treatmentProcess?.trim() || 'Physico-Chemical + Biological',
        status: status || 'Operational',
      });
      await writeAuditLog(req.user, 'CREATE_ETP_UNIT', 'Settings', `Added ETP unit ${created.unitCode}`, created._id);
      res.status(201).json({ success: true, data: created });
    } catch (err) {
      res.status(500).json({ success: false, message: (err as Error).message });
    }
  }
);

// --- System Settings & Configurable Limits ---
router.get('/settings', async (_req, res) => {
  const settings = await db.systemSettings.findOne({ key: 'default' });
  res.json({ success: true, data: settings });
});

router.put('/settings', requireRoles('Administrator'), async (req: AuthenticatedRequest, res) => {
  try {
    const existing = await db.systemSettings.findOne({ key: 'default' });
    if (!existing) {
      res.status(404).json({ success: false, message: 'Settings record not initialized.' });
      return;
    }
    const updated = await db.systemSettings.findByIdAndUpdate(existing._id, {
      ...req.body,
      configuredBy: req.user!.name,
    });
    await writeAuditLog(
      req.user,
      'UPDATE_SETTINGS',
      'Settings',
      'Updated configurable regulatory thresholds and alert rules',
      existing._id
    );
    res.json({ success: true, data: updated });
  } catch (err) {
    res.status(500).json({ success: false, message: (err as Error).message });
  }
});

// --- Notifications ---
router.get('/notifications', async (req: AuthenticatedRequest, res) => {
  const all = await db.notifications.find();
  const role = req.user!.role;
  const filtered = all
    .filter((n) => n.targetRoles.includes(role))
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  res.json({ success: true, data: filtered });
});

router.put('/notifications/:id/read', async (req, res) => {
  const updated = await db.notifications.findByIdAndUpdate(String(req.params.id), { read: true });
  if (!updated) {
    res.status(404).json({ success: false, message: 'Notification not found' });
    return;
  }
  res.json({ success: true, data: updated });
});

router.put('/notifications/read-all', async (req: AuthenticatedRequest, res) => {
  const all = await db.notifications.find();
  const role = req.user!.role;
  for (const n of all) {
    if (n.targetRoles.includes(role) && !n.read) {
      await db.notifications.findByIdAndUpdate(n._id, { read: true });
    }
  }
  res.json({ success: true, message: 'All notifications marked as read' });
});

// --- Audit Logs ---
router.get('/audit-logs', requireRoles('Administrator', 'Environmental Officer'), async (_req, res) => {
  const logs = await db.auditLogs.find();
  logs.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  res.json({ success: true, data: logs.slice(0, 150) });
});

export default router;
