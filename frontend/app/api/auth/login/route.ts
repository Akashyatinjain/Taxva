import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { normalizeEmail, serializeUser, signAccessToken, verifyPassword } from '@/lib/server-auth';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  try {
    const contentType = request.headers.get('content-type') || '';
    let rawEmail = '';
    let password = '';

    if (contentType.includes('application/x-www-form-urlencoded')) {
      const text = await request.text();
      const params = new URLSearchParams(text);
      rawEmail = params.get('username') || params.get('email') || '';
      password = params.get('password') || '';
    } else {
      const body = await request.json().catch(() => null);
      if (body && typeof body === 'object') {
        rawEmail = typeof body.email === 'string' ? body.email : typeof body.username === 'string' ? body.username : '';
        password = typeof body.password === 'string' ? body.password : '';
      }
    }

    const email = normalizeEmail(rawEmail);
    if (!email || !password) {
      return NextResponse.json({ detail: 'Incorrect email or password' }, { status: 401 });
    }

    const user = await prisma.user.findFirst({
      where: { email: { equals: email, mode: 'insensitive' } },
      select: {
        id: true,
        email: true,
        fullName: true,
        hashedPassword: true,
        isActive: true,
        tokenVersion: true,
        createdAt: true,
      },
    });

    if (!user || !(await verifyPassword(password, user.hashedPassword))) {
      return NextResponse.json(
        { detail: 'Incorrect email or password' },
        { status: 401, headers: { 'WWW-Authenticate': 'Bearer' } },
      );
    }

    if (!user.isActive) {
      return NextResponse.json({ detail: 'Incorrect email or password' }, { status: 401 });
    }

    const accessToken = await signAccessToken(user.email, user.tokenVersion);
    return NextResponse.json({
      access_token: accessToken,
      token_type: 'bearer',
      user: serializeUser(user),
    });
  } catch (err) {
    console.error('Login API error:', err);
    return NextResponse.json({ detail: 'Authentication service is unavailable.' }, { status: 500 });
  }
}
