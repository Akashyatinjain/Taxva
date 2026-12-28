import bcrypt from 'bcryptjs';
import { SignJWT, jwtVerify } from 'jose';
import { prisma } from './prisma';

const DEFAULT_EXPIRY_MINUTES = 60 * 24 * 7;
// Constant-time bcrypt dummy digest used when login email is unknown to avoid timing user enumeration
const DUMMY_PASSWORD_HASH = '$2a$12$R9h/cIPz0gi.URNNX3kh2OPST9/PgBkqquzi.Ss7KIUgO2t0jWMUW';

function getJwtSecretBytes(): Uint8Array {
  const secret = process.env.JWT_SECRET_KEY;
  if (!secret || secret === 'super_secret_jwt_key_for_development') {
    throw new Error('JWT_SECRET_KEY is not configured.');
  }
  return new TextEncoder().encode(secret);
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, 12);
}

export async function verifyPassword(plain: string, hashed: string): Promise<boolean> {
  return bcrypt.compare(plain, hashed);
}

export async function verifyDummyPassword(plain: string): Promise<void> {
  await bcrypt.compare(plain, DUMMY_PASSWORD_HASH).catch(() => {});
}

export async function signAccessToken(email: string, tokenVersion = 1): Promise<string> {
  const expiryMinutes = Number(process.env.ACCESS_TOKEN_EXPIRE_MINUTES || DEFAULT_EXPIRY_MINUTES);
  const expSeconds = Math.floor(Date.now() / 1000) + expiryMinutes * 60;
  return new SignJWT({ sub: email, tv: tokenVersion })
    .setProtectedHeader({ alg: 'HS256' })
    .setExpirationTime(expSeconds)
    .sign(getJwtSecretBytes());
}

export async function getAuthenticatedUser(authHeader: string | null) {
  if (!authHeader?.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  if (!token) return null;

  try {
    const { payload } = await jwtVerify(token, getJwtSecretBytes(), {
      algorithms: ['HS256'],
    });
    const email = typeof payload.sub === 'string' ? normalizeEmail(payload.sub) : '';
    if (!email) return null;

    const user = await prisma.user.findFirst({
      where: {
        email: { equals: email, mode: 'insensitive' },
      },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        authProvider: true,
        emailVerified: true,
        isActive: true,
        tokenVersion: true,
        createdAt: true,
      },
    });
    if (!user || !user.isActive) return null;
    if (typeof payload.tv === 'number' && payload.tv !== user.tokenVersion) {
      return null;
    }
    return user;
  } catch {
    return null;
  }
}

export function serializeUser(user: {
  id: number;
  email: string;
  fullName: string | null;
  role?: string | null;
  authProvider?: string | null;
  emailVerified?: boolean | null;
  isActive: boolean;
  createdAt: Date | null;
}) {
  return {
    id: user.id,
    email: user.email,
    full_name: user.fullName,
    role: user.role ?? 'user',
    auth_provider: user.authProvider ?? 'email',
    email_verified: Boolean(user.emailVerified),
    is_active: user.isActive,
    created_at: user.createdAt ? user.createdAt.toISOString() : null,
  };
}

export async function recordNextAuditLog(params: {
  userId?: number | null;
  action: string;
  resource?: string;
  detail?: string;
  ipAddress?: string;
}): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        userId: params.userId ?? null,
        action: params.action.slice(0, 80),
        resource: params.resource?.slice(0, 80) ?? null,
        detail: params.detail?.slice(0, 1000) ?? null,
        ipAddress: params.ipAddress?.slice(0, 64) ?? null,
      },
    });
  } catch {
    // Non-fatal observability guard
  }
}
