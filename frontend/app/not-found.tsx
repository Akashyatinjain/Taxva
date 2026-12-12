import Link from 'next/link';
import { ArrowLeft, FileQuestion } from 'lucide-react';
import { PublicFooter } from '@/components/PublicFooter';
import { PublicHeader } from '@/components/PublicHeader';

export default function NotFoundPage() {
  return (
    <div className="flex min-h-screen flex-col bg-white text-[#092645]">
      <PublicHeader />
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center px-4 py-20 text-center">
        <span className="grid size-14 place-items-center rounded-xl border border-[#E2E8F0] bg-[#FFF2E6] text-[#9A4A07]">
          <FileQuestion className="h-7 w-7" aria-hidden="true" />
        </span>
        <p className="mt-5 text-xs font-bold uppercase tracking-widest text-[#64748B]">Error 404</p>
        <h1 className="mt-2 font-heading text-3xl font-extrabold tracking-tight text-[#092645] sm:text-4xl">
          Page not found
        </h1>
        <p className="mt-3 max-w-md text-sm leading-relaxed text-[#475569] sm:text-base">
          The page you requested does not exist or may have moved. Return to the homepage or open your tax workspace.
        </p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <Link href="/" className="btn-primary">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to Home</span>
          </Link>
          <Link href="/dashboard" className="btn-secondary">
            Go to Dashboard
          </Link>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
