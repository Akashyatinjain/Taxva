import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return NextResponse.json({
      status: 'healthy',
      orm: 'prisma',
      database: 'postgresql',
    });
  } catch (err) {
    console.error('Prisma DB health check failed:', err);
    return NextResponse.json(
      { status: 'unhealthy', detail: 'Database connection check failed.' },
      { status: 503 },
    );
  }
}
