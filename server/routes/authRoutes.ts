import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { db } from '../db/repository.ts';
import {
  authenticateToken,
  signAuthToken,
  writeAuditLog,
  type AuthenticatedRequest,
} from '../middleware/auth.ts';
import type { UserRole } from '../types/index.ts';

const router = Router();
const VALID_ROLES: UserRole[] = ['Administrator', 'ETP Operator', 'Environmental Officer'];

router.post('/register', async (req, res) => {
  try {
    const { username, name, email, employerCode, password, role, department } =
      req.body as Record<string, string>;

    const rawUsername = (username || '').trim().toLowerCase();
    const rawEmail = (email || '').trim().toLowerCase();
    const normalizedUsername =
      rawUsername || (rawEmail.includes('@') ? rawEmail.split('@')[0] : '');

    if (!normalizedUsername || normalizedUsername.length < 3) {
      res.status(400).json({
        success: false,
        message: 'Username (minimum 3 characters, as suggested by your employer) is required.',
      });
      return;
    }
    if (!password || password.length < 8) {
      res.status(400).json({ success: false, message: 'Password must be at least 8 characters.' });
      return;
    }

    const normalizedEmail = rawEmail || `${normalizedUsername}@sludgewise.in`;
    const displayName = name?.trim() || normalizedUsername;

    const allUsers = await db.users.find();
    const existing = allUsers.find(
      (u) =>
        (u.username && u.username.toLowerCase() === normalizedUsername) ||
        u.email.toLowerCase() === normalizedEmail
    );
    if (existing) {
      res.status(409).json({
        success: false,
        message: 'An account with this username or email already exists.',
      });
      return;
    }

    const chosenRole: UserRole = VALID_ROLES.includes(role as UserRole)
      ? (role as UserRole)
      : 'ETP Operator';

    const passwordHash = await bcrypt.hash(password, 10);
    const created = await db.users.create({
      username: normalizedUsername,
      employerCode: employerCode?.trim().toUpperCase() || undefined,
      name: displayName,
      email: normalizedEmail,
      passwordHash,
      role: chosenRole,
      department: department?.trim() || 'ETP Operations',
      active: true,
      isDemoProfile: false,
    });

    const authUser = {
      userId: created._id,
      name: created.name,
      email: created.email,
      role: created.role,
    };
    const token = signAuthToken(authUser);

    await writeAuditLog(
      authUser,
      'USER_REGISTER',
      'Authentication',
      `Registered user ${created.username || created.email} (${created.role})`,
      created._id
    );

    res.status(201).json({
      success: true,
      data: {
        token,
        user: {
          _id: created._id,
          username: created.username,
          employerCode: created.employerCode,
          name: created.name,
          email: created.email,
          role: created.role,
          department: created.department,
        },
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: (err as Error).message });
  }
});

router.post('/login', async (req, res) => {
  try {
    const { identifier, email, username, password } = req.body as Record<string, string>;
    const loginKey = (identifier || username || email || '').trim().toLowerCase();
    if (!loginKey || !password) {
      res.status(400).json({ success: false, message: 'Username/email and password are required.' });
      return;
    }
    const allUsers = await db.users.find();
    const user = allUsers.find(
      (u) =>
        (u.username && u.username.toLowerCase() === loginKey) ||
        u.email.toLowerCase() === loginKey
    );
    if (!user || !user.active) {
      res.status(401).json({ success: false, message: 'Invalid credentials or inactive account.' });
      return;
    }
    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      res.status(401).json({ success: false, message: 'Invalid username/email or password.' });
      return;
    }

    const authUser = {
      userId: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
    };
    const token = signAuthToken(authUser);

    await writeAuditLog(authUser, 'USER_LOGIN', 'Authentication', `Signed in as ${user.role}`, user._id);

    res.json({
      success: true,
      data: {
        token,
        user: {
          _id: user._id,
          username: user.username,
          employerCode: user.employerCode,
          name: user.name,
          email: user.email,
          role: user.role,
          department: user.department,
        },
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: (err as Error).message });
  }
});

router.post('/demo-login', async (req, res) => {
  try {
    const { role } = req.body as { role?: UserRole };
    if (!role || !VALID_ROLES.includes(role)) {
      res.status(400).json({ success: false, message: 'Specify a valid demo role.' });
      return;
    }
    const user = await db.users.findOne({ role, isDemoProfile: true, active: true });
    if (!user) {
      res.status(404).json({ success: false, message: 'Demo profile not available.' });
      return;
    }

    const authUser = {
      userId: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
    };
    const token = signAuthToken(authUser);

    await writeAuditLog(authUser, 'DEMO_LOGIN', 'Authentication', `Demo session started as ${user.role}`, user._id);

    res.json({
      success: true,
      data: {
        token,
        user: {
          _id: user._id,
          name: user.name,
          email: user.email,
          role: user.role,
          department: user.department,
        },
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: (err as Error).message });
  }
});

router.get('/me', authenticateToken, async (req: AuthenticatedRequest, res) => {
  try {
    const user = await db.users.findById(req.user!.userId);
    if (!user) {
      res.status(404).json({ success: false, message: 'User not found' });
      return;
    }
    res.json({
      success: true,
      data: {
        _id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        department: user.department,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: (err as Error).message });
  }
});

export default router;
