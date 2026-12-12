import Link from 'next/link';
import {
  ArrowRight,
  Building2,
  CalendarDays,
  Clock,
  Cpu,
  Download,
  Network,
} from 'lucide-react';
import { Footer } from '@/components/layout/Footer';
import { Navbar } from '@/components/layout/Navbar';
import { MathFormula } from '@/components/ui/MathFormula';

const CAMPUS_FACTS = [
  {
    icon: Building2,
    label: 'Учебные корпуса',
    value: 'ХТ · Уч · Вц · Ц · М · Л',
    note: 'Уч ↔ ХТ 2 мин · Уч ↔ Вц 11 мин · Ц ↔ Вц 28 мин',
  },
  {
    icon: Clock,
    label: 'Сетка звонков',
    value: '08:30 — 20:05',
    note: '7 пар в день, учёт реальных перемен 10–40 мин',
  },
  {
    icon: CalendarDays,
    label: 'Двухнедельный цикл',
    value: 'Синяя и Красная',
    note: 'Синхронизация с сервером расписания ТвГТУ',
  },
  {
    icon: Download,
    label: 'Экспорт расписания',
    value: 'PDF · XLSX · ICS',
    note: 'Печатный макет, Excel и календарь (Google / Apple)',
  },
] as const;

export default function HomePage() {
  return (
    <div className="flex min-h-dvh flex-col bg-[#050303] text-white">
      <div className="mx-auto w-full max-w-[1440px] px-4 pt-6 md:px-10">
        <Navbar />
      </div>

      <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 pt-12 pb-20 md:px-10 md:pt-16">
        {/* Hero */}
        <section className="rounded-[var(--radius-frame)] border border-white/10 bg-[#0b0b0b] p-6 sm:p-10 md:p-12">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 rounded-[var(--radius-item)] border border-white/10 bg-[#181818] px-2.5 py-1 text-[11px] font-medium uppercase tracking-[0.06em] text-[#9b9a9a]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#ea2845]" />
              Тверской государственный технический университет
            </div>

            <h1 className="font-display mt-5 text-3xl font-semibold leading-[1.1] tracking-[-0.02em] text-white sm:text-5xl">
              Расписание занятий и аналитика ТвГТУ
            </h1>

            <p className="mt-4 max-w-2xl text-[15px] leading-[1.65] text-[#9b9a9a]">
              Актуальное расписание учебных групп и преподавателей напрямую с
              сервера ТвГТУ, экспорт в PDF, Excel и календарь, а также
              математическая лаборатория для оптимизации расписаний и графового
              анализа загрузки корпусов.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                href="/schedule"
                className="inline-flex h-11 items-center gap-2 rounded-[var(--radius-control)] bg-white px-5 text-[14px] font-medium text-black transition-opacity hover:opacity-90"
              >
                <CalendarDays className="h-4 w-4" aria-hidden="true" />
                <span>Открыть расписание</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>

              <Link
                href="/mlai"
                className="inline-flex h-11 items-center gap-2 rounded-[var(--radius-control)] border border-white/15 bg-[#181818] px-5 text-[14px] font-medium text-white transition-colors hover:border-white/30 hover:bg-[#1e1c1c]"
              >
                <Cpu className="h-4 w-4 text-[#ea2845]" aria-hidden="true" />
                <span>ML / AI Лаборатория</span>
              </Link>
            </div>
          </div>
        </section>

        {/* Primary workspaces */}
        <section className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Link
            href="/schedule"
            className="group flex flex-col justify-between rounded-[var(--radius-frame)] border border-white/10 bg-[#0b0b0b] p-6 transition-colors hover:border-white/25 sm:p-8"
          >
            <div>
              <div className="flex items-center justify-between gap-4">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-[var(--radius-control)] border border-white/10 bg-[#181818] text-white">
                  <CalendarDays className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="text-[12px] font-medium text-[#9b9a9a] transition-colors group-hover:text-white">
                  /schedule
                </span>
              </div>

              <h2 className="font-display mt-5 text-[22px] font-semibold tracking-[-0.015em] text-white">
                Расписание групп и преподавателей
              </h2>

              <p className="mt-2.5 text-[14px] leading-[1.65] text-[#9b9a9a]">
                Быстрый поиск по всем факультетам и группам ТвГТУ, переключение
                между Синей и Красной неделями, табличный и календарный режимы,
                сессия и экзамены, а также выгрузка оформленного расписания в
                PDF, XLSX и iCalendar (.ics).
              </p>
            </div>

            <div className="mt-6 flex items-center gap-2 border-t border-white/10 pt-5 text-[13px] font-medium text-white">
              <span>Перейти к расписанию</span>
              <ArrowRight
                className="h-4 w-4 transition-transform group-hover:translate-x-1"
                aria-hidden="true"
              />
            </div>
          </Link>

          <Link
            href="/mlai"
            className="group flex flex-col justify-between rounded-[var(--radius-frame)] border border-white/10 bg-[#0b0b0b] p-6 transition-colors hover:border-white/25 sm:p-8"
          >
            <div>
              <div className="flex items-center justify-between gap-4">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-[var(--radius-control)] border border-white/10 bg-[#181818] text-[#ea2845]">
                  <Network className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="text-[12px] font-medium text-[#9b9a9a] transition-colors group-hover:text-white">
                  /mlai
                </span>
              </div>

              <h2 className="font-display mt-5 text-[22px] font-semibold tracking-[-0.015em] text-white">
                ML / AI Оптимизатор и Граф университета
              </h2>

              <p className="mt-2.5 text-[14px] leading-[1.65] text-[#9b9a9a]">
                Совместная оптимизация двух недель (Simulated Annealing, Tabu
                Search, Genetic Algorithm, Парето-фронт) с учётом реальной
                логистики корпусов, ВУЦ и занятости преподавателей, плюс граф
                центральности <MathFormula tex="C_B(v)" /> и тепловая карта
                нагрузки всего ТвГТУ.
              </p>
            </div>

            <div className="mt-6 flex items-center gap-2 border-t border-white/10 pt-5 text-[13px] font-medium text-white">
              <span>Открыть лабораторию</span>
              <ArrowRight
                className="h-4 w-4 transition-transform group-hover:translate-x-1"
                aria-hidden="true"
              />
            </div>
          </Link>
        </section>

        {/* Campus reference facts */}
        <section className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {CAMPUS_FACTS.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.label}
                className="rounded-[var(--radius-frame)] border border-white/10 bg-[#0b0b0b] p-5"
              >
                <div className="flex items-center gap-2 text-[12px] font-medium text-[#9b9a9a]">
                  <Icon className="h-4 w-4 text-[#ea2845]" aria-hidden="true" />
                  <span>{item.label}</span>
                </div>
                <div className="font-display mt-2.5 text-[17px] font-semibold text-white">
                  {item.value}
                </div>
                <p className="mt-1.5 text-[12px] leading-[1.5] text-[#9b9a9a]">
                  {item.note}
                </p>
              </div>
            );
          })}
        </section>
      </main>

      <Footer />
    </div>
  );
}
