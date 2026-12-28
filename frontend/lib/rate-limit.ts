import { NextResponse } from 'next/server';

type BucketEntry = {
  timestamps: number[];
  windowMs: number;
};

const buckets = new Map<string, BucketEntry>();
let lastPruneMs = 0;
const PRUNE_INTERVAL_MS = 5 * 60 * 1000;
const MAX_BUCKETS = 2000;

function pruneBuckets(now: number) {
  if (now - lastPruneMs < PRUNE_INTERVAL_MS && buckets.size <= MAX_BUCKETS) {
    return;
  }
  for (const [key, entry] of buckets.entries()) {
    const cutoff = now - entry.windowMs;
    while (entry.timestamps.length > 0 && entry.timestamps[0] <= cutoff) {
      entry.timestamps.shift();
    }
    if (entry.timestamps.length === 0) {
      buckets.delete(key);
    }
  }
  lastPruneMs = now;
}

export function extractClientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first.slice(0, 64);
  }
  const realIp = request.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp.slice(0, 64);
  return 'unknown';
}

export function checkRateLimit(
  request: Request,
  bucketName: string,
  maxCalls: number,
  windowMs = 60_000,
): NextResponse | null {
  const now = Date.now();
  pruneBuckets(now);

  const ip = extractClientIp(request);
  const key = `${bucketName}:${ip}`;
  let entry = buckets.get(key);
  if (!entry) {
    entry = { timestamps: [], windowMs };
    buckets.set(key, entry);
  } else {
    entry.windowMs = windowMs;
  }

  const cutoff = now - windowMs;
  while (entry.timestamps.length > 0 && entry.timestamps[0] <= cutoff) {
    entry.timestamps.shift();
  }

  if (entry.timestamps.length >= maxCalls) {
    const retrySeconds = Math.max(1, Math.ceil((entry.timestamps[0] + windowMs - now) / 1000));
    return NextResponse.json(
      { detail: 'Too many requests. Please wait a moment and try again.' },
      {
        status: 429,
        headers: { 'Retry-After': String(retrySeconds) },
      },
    );
  }

  entry.timestamps.push(now);
  return null;
}
