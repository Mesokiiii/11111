import { Suspense } from 'react';
import { Footer } from '@/components/layout/Footer';
import { Navbar } from '@/components/layout/Navbar';
import { ScheduleTable } from '@/components/schedule/ScheduleTable';
import { fetchScheduleGroupsSafe } from '@/lib/tstu/client';

async function ScheduleContent() {
  const initialData = await fetchScheduleGroupsSafe();
  const initialError = initialData
    ? null
    : 'Сервер ТГТУ временно не отвечает — нажмите «Обновить» чуть позже.';

  return <ScheduleTable initialData={initialData} initialError={initialError} />;
}

export default function SchedulePage() {
  return (
    <div className="flex min-h-dvh flex-col bg-[#050303] text-white">
      <div className="mx-auto w-full max-w-[1440px] px-4 pt-6 md:px-10">
        <Navbar />
      </div>

      <main className="flex-1 pb-20">
        <Suspense
          fallback={
            <div className="mx-auto max-w-[1280px] px-8 py-20 font-mono-copy text-[14px] text-[#9b9a9a]">
              Загрузка расписания ТГТУ...
            </div>
          }
        >
          <ScheduleContent />
        </Suspense>
      </main>

      <Footer />
    </div>
  );
}
