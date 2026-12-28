import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { checkRateLimit, extractClientIp } from '@/lib/rate-limit';
import {
  getAuthenticatedUser,
  hashPassword,
  recordNextAuditLog,
  signAccessToken,
  verifyPassword,
} from '@/lib/server-auth';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  const rateLimited = checkRateLimit(request, 'auth:change-password', 5, 60_000);
  if (rateLimited) return rateLimited;

  const user = await getAuthenticatedUser(request.headers.get('authorization'));
  if (!user) {
    return NextResponse.json({ detail: 'Authentication required.' }, { status: 401 });
  }

  try {
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ detail: 'Invalid request payload.' }, { status: 422 });
    }

    const currentPassword = typeof body.current_password === 'string' ? body.current_password : '';
    const newPassword = typeof body.new_password === 'string' ? body.new_password : '';
    const newPasswordBytes = new TextEncoder().encode(newPassword).length;

    if (newPassword.length < 8 || newPasswordBytes > 72) {
      return NextResponse.json(
        { detail: 'New password must be at least 8 characters and at most 72 UTF-8 bytes.' },
        { status: 422 },
      );
    }

    const dbUser = await prisma.user.findUnique({
      where: { id: user.id },
      select: { id: true, email: true, hashedPassword: true, authProvider: true, tokenVersion: true },
    });
    if (!dbUser) {
      return NextResponse.json({ detail: 'User not found.' }, { status: 404 });
    }

    const passwordMatch = await verifyPassword(currentPassword, dbUser.hashedPassword);
    if (!passwordMatch) {
      return NextResponse.json({ detail: 'Current password is incorrect.' }, { status: 400 });
    }

    if (currentPassword === newPassword) {
      return NextResponse.json(
        { detail: 'New password must be different from your current password.' },
        { status: 422 },
      );
    }

    const updatedHash = await hashPassword(newPassword);
    const updated = await prisma.user.update({
      where: { id: dbUser.id },
      data: {
        hashedPassword: updatedHash,
        tokenVersion: { increment: 1 },
      },
      select: { email: true, tokenVersion: true },
    });

    await recordNextAuditLog({
      userId: dbUser.id,
      action: 'auth.change_password',
      resource: 'auth',
      detail: 'tokens_rotated=true',
      ipAddress: extractClientIp(request),
    });

    const accessToken = await signAccessToken(updated.email, updated.tokenVersion);
    return NextResponse.json({
      message: 'Password updated successfully. All other active sessions were signed out.',
      access_token: accessToken,
      token_type: 'bearer',
    });
  } catch (err) {
    console.error('Change password API error:', err);
    return NextResponse.json({ detail: 'Unable to update password right now.' }, { status: 500 });
  }
}
