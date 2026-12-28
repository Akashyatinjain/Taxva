import { NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { checkRateLimit, extractClientIp } from '@/lib/rate-limit';
import { hashPassword, normalizeEmail, recordNextAuditLog, serializeUser, signAccessToken } from '@/lib/server-auth';

export const runtime = 'nodejs';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(request: Request) {
  const rateLimited = checkRateLimit(request, 'auth:register', 5, 60_000);
  if (rateLimited) return rateLimited;

  try {
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ detail: 'Invalid registration payload.' }, { status: 422 });
    }

    const rawEmail = typeof body.email === 'string' ? body.email : '';
    const email = normalizeEmail(rawEmail);
    if (!email || !EMAIL_RE.test(email)) {
      return NextResponse.json({ detail: 'Enter a valid email address.' }, { status: 422 });
    }

    const rawFullName = body.full_name;
    let fullName: string | null = null;
    if (rawFullName !== undefined && rawFullName !== null) {
      if (typeof rawFullName !== 'string' || rawFullName.trim().length < 2) {
        return NextResponse.json(
          { detail: 'Please enter your full name (at least 2 characters).' },
          { status: 422 },
        );
      }
      fullName = rawFullName.trim();
    }

    const password = typeof body.password === 'string' ? body.password : '';
    const passwordBytes = new TextEncoder().encode(password).length;
    if (password.length < 8 || passwordBytes > 72) {
      return NextResponse.json(
        { detail: 'Use at least 8 characters and at most 72 UTF-8 bytes for your password.' },
        { status: 422 },
      );
    }

    const existing = await prisma.user.findFirst({
      where: { email: { equals: email, mode: 'insensitive' } },
      select: { id: true },
    });
    if (existing) {
      return NextResponse.json({ detail: 'Email already registered' }, { status: 400 });
    }

    const hashedPassword = await hashPassword(password);
    const created = await prisma.user.create({
      data: {
        email,
        fullName,
        hashedPassword,
        isActive: true,
      },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        authProvider: true,
        emailVerified: true,
        isActive: true,
        createdAt: true,
      },
    });

    await recordNextAuditLog({
      userId: created.id,
      action: 'auth.register',
      resource: 'auth',
      detail: 'provider=email',
      ipAddress: extractClientIp(request),
    });

    const serialized = serializeUser(created);
    const accessToken = await signAccessToken(created.email);
    return NextResponse.json({
      ...serialized,
      access_token: accessToken,
      token_type: 'bearer',
      user: serialized,
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      return NextResponse.json({ detail: 'Email already registered' }, { status: 400 });
    }
    console.error('Register API error:', err);
    return NextResponse.json({ detail: 'Unable to create account right now.' }, { status: 500 });
  }
}
