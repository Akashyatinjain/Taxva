import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { extractClientIp } from '@/lib/rate-limit';
import { getAuthenticatedUser, recordNextAuditLog } from '@/lib/server-auth';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  const user = await getAuthenticatedUser(request.headers.get('authorization'));
  if (!user) {
    return NextResponse.json({ detail: 'Authentication required.' }, { status: 401 });
  }

  try {
    await prisma.user.update({
      where: { id: user.id },
      data: { tokenVersion: { increment: 1 } },
    });
    await recordNextAuditLog({
      userId: user.id,
      action: 'auth.logout',
      resource: 'auth',
      detail: 'all_sessions_revoked=true',
      ipAddress: extractClientIp(request),
    });
    return NextResponse.json({ message: 'Logged out and active session tokens revoked.' });
  } catch (err) {
    console.error('Logout API error:', err);
    return NextResponse.json({ detail: 'Unable to revoke session right now.' }, { status: 500 });
  }
}
