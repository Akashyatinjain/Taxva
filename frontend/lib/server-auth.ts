import bcrypt from 'bcryptjs';
import { SignJWT, jwtVerify } from 'jose';
import { prisma } from './prisma';

const DEFAULT_EXPIRY_MINUTES = 60 * 24 * 7;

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
        isActive: true,
        tokenVersion: true,
        createdAt: true,
      },
    });
    if (!user) return null;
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
  isActive: boolean;
  createdAt: Date | null;
}) {
  return {
    id: user.id,
    email: user.email,
    full_name: user.fullName,
    is_active: user.isActive,
    created_at: user.createdAt ? user.createdAt.toISOString() : null,
  };
}
