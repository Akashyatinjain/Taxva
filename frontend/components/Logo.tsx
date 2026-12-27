import Image from 'next/image';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import { BRAND_NAME } from '@/lib/brand';
import wordmark from '@/public/taxva-wordmark.webp';
import fullLogo from '@/public/taxva-logo.jpeg';

interface LogoProps {
  className?: string;
  size?: 'sm' | 'md' | 'lg';
  href?: string;
  variant?: 'wordmark' | 'full';
  surface?: 'light' | 'dark';
}

const wordmarkSizes = {
  sm: 'w-24',
  md: 'w-30',
  lg: 'w-38',
};

const fullSizes = {
  sm: 'w-36',
  md: 'w-48',
  lg: 'w-56',
};

export function Logo({
  className,
  size = 'md',
  href = '/',
  variant = 'wordmark',
  surface = 'light',
}: LogoProps) {
  const isFull = variant === 'full';
  const image = isFull ? (
    <Image
      src={fullLogo}
      alt={`${BRAND_NAME} Tax & Compliance Services`}
      className={cn('block h-auto rounded-lg', fullSizes[size])}
      priority={size === 'lg'}
      unoptimized
    />
  ) : (
    <Image
      src={wordmark}
      alt={BRAND_NAME}
      className={cn('block h-auto', wordmarkSizes[size])}
      priority
      unoptimized
    />
  );

  const surfaceStyles =
    surface === 'dark' && !isFull
      ? 'rounded-lg bg-white px-2.5 py-1.5 shadow-xs'
      : '';

  const wrapper = cn('inline-flex min-h-[40px] shrink-0 items-center', surfaceStyles, className);

  if (href) {
    return (
      <Link
        href={href}
        aria-label={`${BRAND_NAME} home`}
        className={cn(
          wrapper,
          'rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#092645]',
        )}
      >
        {image}
      </Link>
    );
  }

  return <span className={wrapper}>{image}</span>;
}
