import { Suspense } from 'react';
import { Footer } from '@/components/layout/Footer';
import { MlaiLab } from '@/components/mlai/MlaiLab';
import { Navbar } from '@/components/layout/Navbar';
import { fetchScheduleGroupsSafe } from '@/lib/tstu/client';

async function MlaiContent() {
  const initialGroups = await fetchScheduleGroupsSafe();
  return <MlaiLab initialGroups={initialGroups} />;
}

export default function MlaiPage() {
  return (
    <div className="flex min-h-dvh flex-col bg-[#050303] text-white">
      <div className="mx-auto w-full max-w-[1440px] px-4 pt-6 md:px-10">
        <Navbar />
      </div>

      <main className="flex-1 pb-20">
        <Suspense
          fallback={
            <div className="mx-auto max-w-[1280px] px-8 py-20 text-[14px] text-[#9b9a9a]">
              Загрузка математической модели...
            </div>
          }
        >
          <MlaiContent />
        </Suspense>
      </main>

      <Footer />
    </div>
  );
}
