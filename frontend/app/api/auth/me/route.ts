import { NextResponse } from 'next/server';
import { getAuthenticatedUser, serializeUser } from '@/lib/server-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const user = await getAuthenticatedUser(request.headers.get('authorization'));
  if (!user) {
    return NextResponse.json(
      { detail: 'Could not validate credentials' },
      { status: 401, headers: { 'WWW-Authenticate': 'Bearer' } },
    );
  }
  if (!user.isActive) {
    return NextResponse.json({ detail: 'Account is deactivated.' }, { status: 403 });
  }
  return NextResponse.json(serializeUser(user));
}
