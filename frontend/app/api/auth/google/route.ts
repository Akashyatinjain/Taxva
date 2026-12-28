import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { prisma } from '@/lib/prisma';
import { checkRateLimit, extractClientIp } from '@/lib/rate-limit';
import { hashPassword, normalizeEmail, recordNextAuditLog, serializeUser, signAccessToken } from '@/lib/server-auth';

export const runtime = 'nodejs';

const GOOGLE_JWKS = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));
const GOOGLE_ISSUERS = ['accounts.google.com', 'https://accounts.google.com'];

function resolveGoogleClientId(): string {
  return (process.env.GOOGLE_CLIENT_ID || process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || '').trim();
}

export async function GET() {
  const clientId = resolveGoogleClientId();
  const isValid = Boolean(clientId && !clientId.includes('REPLACE_ME'));
  return NextResponse.json({
    enabled: isValid,
    client_id: isValid ? clientId : null,
  });
}

export async function POST(request: Request) {
  const rateLimited = checkRateLimit(request, 'auth:google', 15, 60_000);
  if (rateLimited) return rateLimited;

  try {
    const clientId = resolveGoogleClientId();
    if (!clientId || clientId.includes('REPLACE_ME')) {
      return NextResponse.json(
        {
          detail:
            'Google Sign-In is not configured on the server. Set GOOGLE_CLIENT_ID and NEXT_PUBLIC_GOOGLE_CLIENT_ID from Google Cloud Console.',
        },
        { status: 503 },
      );
    }

    const body = await request.json().catch(() => null);
    const idToken = body && typeof body.id_token === 'string' ? body.id_token.trim() : '';
    if (!idToken || idToken.length < 10) {
      return NextResponse.json({ detail: 'A valid Google ID token is required.' }, { status: 400 });
    }

    let claims: Record<string, unknown>;
    try {
      const { payload } = await jwtVerify(idToken, GOOGLE_JWKS, {
        issuer: GOOGLE_ISSUERS,
        audience: clientId,
      });
      claims = payload as Record<string, unknown>;
    } catch {
      return NextResponse.json(
        { detail: 'Invalid or expired Google authentication token. Please try again.' },
        { status: 401 },
      );
    }

    if (claims.email_verified !== true) {
      return NextResponse.json(
        { detail: 'Google sign-in requires a verified Google account email.' },
        { status: 401 },
      );
    }

    const rawEmail = typeof claims.email === 'string' ? claims.email : '';
    if (!rawEmail) {
      return NextResponse.json(
        { detail: 'Google account does not have an email address.' },
        { status: 400 },
      );
    }

    const email = normalizeEmail(rawEmail);
    const fullName =
      (typeof claims.name === 'string' ? claims.name.trim() : '') || 'Google User';

    let user = await prisma.user.findFirst({
      where: { email: { equals: email, mode: 'insensitive' } },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        isActive: true,
        authProvider: true,
        emailVerified: true,
        tokenVersion: true,
        createdAt: true,
      },
    });

    if (!user) {
      const randomPasswordHash = await hashPassword(crypto.randomBytes(32).toString('base64url'));
      user = await prisma.user.create({
        data: {
          email,
          fullName,
          hashedPassword: randomPasswordHash,
          authProvider: 'google',
          emailVerified: true,
          tokenVersion: 1,
          isActive: true,
        },
        select: {
          id: true,
          email: true,
          fullName: true,
          role: true,
          isActive: true,
          authProvider: true,
          emailVerified: true,
          tokenVersion: true,
          createdAt: true,
        },
      });
    } else {
      if (!user.isActive) {
        return NextResponse.json({ detail: 'Account is deactivated.' }, { status: 401 });
      }
      if (!user.emailVerified && user.authProvider === 'email') {
        const randomPasswordHash = await hashPassword(crypto.randomBytes(32).toString('base64url'));
        user = await prisma.user.update({
          where: { id: user.id },
          data: {
            hashedPassword: randomPasswordHash,
            authProvider: 'google',
            emailVerified: true,
            tokenVersion: { increment: 1 },
            fullName: user.fullName || fullName,
          },
          select: {
            id: true,
            email: true,
            fullName: true,
            role: true,
            isActive: true,
            authProvider: true,
            emailVerified: true,
            tokenVersion: true,
            createdAt: true,
          },
        });
      }
    }

    await recordNextAuditLog({
      userId: user.id,
      action: 'auth.google_login',
      resource: 'auth',
      detail: 'provider=google',
      ipAddress: extractClientIp(request),
    });

    const accessToken = await signAccessToken(user.email, user.tokenVersion);
    return NextResponse.json({
      access_token: accessToken,
      token_type: 'bearer',
      user: serializeUser(user),
    });
  } catch (err) {
    console.error('Google Auth API error:', err);
    return NextResponse.json({ detail: 'Google authentication service is unavailable.' }, { status: 500 });
  }
}
