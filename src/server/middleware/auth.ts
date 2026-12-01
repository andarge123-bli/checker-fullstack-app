import { eq } from 'drizzle-orm';
import type { NextFunction, Request, Response } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { db } from '../../db/index.ts';
import {
  localizationPreferences,
  playerProfiles,
  playerWallets,
  users,
  walletTransactions,
} from '../../db/schema.ts';
import { adminAuth } from '../../lib/firebase-admin.ts';

export type AppRole =
  | 'PLAYER'
  | 'MODERATOR'
  | 'SUPPORT'
  | 'TOURNAMENT_MANAGER'
  | 'ADMIN'
  | 'SUPER_ADMIN';

export interface AuthenticatedUserRecord {
  id: number;
  uid: string;
  email: string;
  role: AppRole;
  accountStatus: string;
  suspensionReason: string | null;
}

export interface AuthRequest extends Request {
  firebaseToken?: DecodedIdToken;
  currentUser?: AuthenticatedUserRecord;
}

const DEFAULT_AVATARS = [
  '/src/assets/images/avatar_grandmaster_1_1796123939039.jpg',
  '/src/assets/images/avatar_grandmaster_2_1796123939194.jpg',
];

function sanitizeUsernameBase(email: string, name?: string): string {
  const raw = (name || email.split('@')[0] || 'player')
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '')
    .slice(0, 14);
  return raw.length >= 3 ? raw : 'player';
}

export async function syncFirebaseUser(decoded: DecodedIdToken): Promise<AuthenticatedUserRecord> {
  const email = decoded.email || `${decoded.uid}@users.local`;
  const bootstrapAdminEmail = (process.env.ADMIN_BOOTSTRAP_EMAIL || 'girmaandarge47@gmail.com').toLowerCase();

  const existing = await db.select().from(users).where(eq(users.uid, decoded.uid)).limit(1);

  if (existing.length > 0) {
    const userRow = existing[0];
    if (userRow.email !== email) {
      await db.update(users).set({ email, updatedAt: new Date() }).where(eq(users.id, userRow.id));
    }
    return {
      id: userRow.id,
      uid: userRow.uid,
      email,
      role: userRow.role as AppRole,
      accountStatus: userRow.accountStatus,
      suspensionReason: userRow.suspensionReason,
    };
  }

  // Upsert safely under concurrent initial requests
  const assignedRole: AppRole = email.toLowerCase() === bootstrapAdminEmail ? 'SUPER_ADMIN' : 'PLAYER';

  const userRow = await db.transaction(async (tx) => {
    const inserted = await tx
      .insert(users)
      .values({
        uid: decoded.uid,
        email,
        role: assignedRole,
        accountStatus: 'ACTIVE',
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email, updatedAt: new Date() },
      })
      .returning();

    const user = inserted[0];

    const existingProfile = await tx
      .select()
      .from(playerProfiles)
      .where(eq(playerProfiles.userId, user.id))
      .limit(1);

    if (existingProfile.length === 0) {
      const base = sanitizeUsernameBase(email, decoded.name);
      const suffix = String(user.id).padStart(3, '0');
      const username = `${base}_${suffix}`;
      const displayName = decoded.name || base;
      const avatarUrl =
        decoded.picture || DEFAULT_AVATARS[user.id % DEFAULT_AVATARS.length];

      await tx
        .insert(playerProfiles)
        .values({
          userId: user.id,
          username,
          displayName,
          avatarUrl,
          preferredVariant: 'RUSSIAN',
          isOnline: true,
        })
        .onConflictDoNothing();
    }

    await tx
      .insert(localizationPreferences)
      .values({
        userId: user.id,
        language: 'am',
        theme: 'dark',
      })
      .onConflictDoNothing();

    const walletRows = await tx
      .insert(playerWallets)
      .values({
        userId: user.id,
        balance: 500,
      })
      .onConflictDoNothing()
      .returning();

    if (walletRows.length > 0) {
      await tx
        .insert(walletTransactions)
        .values({
          walletId: walletRows[0].id,
          userId: user.id,
          type: 'SYSTEM_ADJUSTMENT',
          amount: 500,
          previousBalance: 0,
          newBalance: 500,
          status: 'COMPLETED',
          idempotencyKey: `welcome-bonus:${user.id}`,
          referenceType: 'WELCOME_BONUS',
          referenceId: String(user.id),
          description: 'Welcome virtual credit allocation',
        })
        .onConflictDoNothing();
    }

    return user;
  });

  return {
    id: userRow.id,
    uid: userRow.uid,
    email: userRow.email,
    role: userRow.role as AppRole,
    accountStatus: userRow.accountStatus,
    suspensionReason: userRow.suspensionReason,
  };
}

export async function verifyBearerToken(token: string): Promise<AuthenticatedUserRecord> {
  const decoded = await adminAuth.verifyIdToken(token);
  return syncFirebaseUser(decoded);
}

export const requireAuth = async (req: AuthRequest, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized: Missing Bearer token' });
  }

  const token = authHeader.slice('Bearer '.length).trim();
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const currentUser = await syncFirebaseUser(decoded);

    if (currentUser.accountStatus === 'SUSPENDED') {
      return res.status(403).json({
        error: 'Account suspended',
        code: 'ACCOUNT_SUSPENDED',
        reason: currentUser.suspensionReason || 'Suspended by administrator',
      });
    }

    req.firebaseToken = decoded;
    req.currentUser = currentUser;
    next();
  } catch (error) {
    console.error('Token verification failed:', error);
    return res.status(401).json({ error: 'Unauthorized: Invalid token' });
  }
};

export const optionalAuth = async (req: AuthRequest, _res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next();
  }
  const token = authHeader.slice('Bearer '.length).trim();
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const currentUser = await syncFirebaseUser(decoded);
    if (currentUser.accountStatus !== 'SUSPENDED') {
      req.firebaseToken = decoded;
      req.currentUser = currentUser;
    }
  } catch {
    // Ignore invalid optional token
  }
  next();
};

export const requireRoles = (allowedRoles: AppRole[]) => {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.currentUser) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    if (!allowedRoles.includes(req.currentUser.role)) {
      return res.status(403).json({ error: 'Forbidden: Insufficient permissions' });
    }
    next();
  };
};
