import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';

export function Footer() {
  return (
    <footer className="w-full overflow-hidden rounded-t-[32px] border-t border-[#373535] bg-[#181818] film-grain">
      <div className="mx-auto max-w-[1440px] px-5 pt-12 pb-10 md:px-10">
        <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-12">
          {/* Brand block */}
          <div className="lg:col-span-4">
            <Link
              href="/"
              className="inline-flex items-center gap-2.5 text-white transition-opacity hover:opacity-90"
            >
              <span
                aria-hidden="true"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[var(--radius-control)] border border-white/15 bg-[#0b0b0b]"
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                >
                  <path
                    d="M4 6.5H14M9 6.5V18"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="square"
                  />
                  <path
                    d="M14.5 11.5H20M14.5 11.5V18"
                    stroke="#ea2845"
                    strokeWidth="2.2"
                    strokeLinecap="square"
                  />
                  <rect x="17.5" y="5.5" width="2.5" height="2.5" fill="#ea2845" />
                </svg>
              </span>
              <span className="font-display text-[15px] font-semibold tracking-[-0.01em] text-white">
                ТвГТУ · Расписание и ML-аналитика
              </span>
            </Link>

            <p className="mt-3 max-w-sm text-[13px] leading-[1.6] text-[#9b9a9a]">
              Тверской государственный технический университет. Актуальное
              расписание групп и преподавателей, экспорт PDF / Excel / iCalendar
              и математическая оптимизация нагрузки учебных корпусов.
            </p>
          </div>

          {/* Navigation */}
          <div className="lg:col-span-2">
            <h3 className="text-[11px] font-medium uppercase tracking-[0.06em] text-[#9b9a9a]">
              Разделы
            </h3>
            <ul className="mt-3 flex flex-col gap-2 text-[13px]">
              <li>
                <Link
                  href="/"
                  className="text-white/80 transition-colors hover:text-white"
                >
                  Главная
                </Link>
              </li>
              <li>
                <Link
                  href="/schedule"
                  className="text-white/80 transition-colors hover:text-white"
                >
                  Расписание занятий
                </Link>
              </li>
              <li>
                <Link
                  href="/mlai"
                  className="text-white/80 transition-colors hover:text-white"
                >
                  ML / AI Оптимизатор
                </Link>
              </li>
            </ul>
          </div>

          {/* Buildings & schedule reference */}
          <div className="lg:col-span-3">
            <h3 className="text-[11px] font-medium uppercase tracking-[0.06em] text-[#9b9a9a]">
              Корпуса и звонки
            </h3>
            <ul className="mt-3 flex flex-col gap-2 text-[13px] text-[#9b9a9a]">
              <li className="flex items-center justify-between gap-3">
                <span>Уч ↔ ХТ</span>
                <span className="tabular-nums text-white/80">2 мин пешком</span>
              </li>
              <li className="flex items-center justify-between gap-3">
                <span>Уч / ХТ ↔ Вц</span>
                <span className="tabular-nums text-white/80">11 мин пешком</span>
              </li>
              <li className="flex items-center justify-between gap-3">
                <span>Ц ↔ Вц</span>
                <span className="tabular-nums text-white/80">28 мин транспорт</span>
              </li>
              <li className="flex items-center justify-between gap-3">
                <span>Сетка звонков</span>
                <span className="tabular-nums text-white/80">08:30 — 20:05</span>
              </li>
            </ul>
          </div>

          {/* Official TSTU resources */}
          <div className="lg:col-span-3">
            <h3 className="text-[11px] font-medium uppercase tracking-[0.06em] text-[#9b9a9a]">
              Ресурсы ТвГТУ
            </h3>
            <ul className="mt-3 flex flex-col gap-2 text-[13px]">
              <li>
                <a
                  href="https://www.tstu.tver.ru"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-white/80 transition-colors hover:text-white"
                >
                  <span>Официальный сайт ТвГТУ</span>
                  <ArrowUpRight className="h-3.5 w-3.5 text-[#9b9a9a]" aria-hidden="true" />
                </a>
              </li>
              <li>
                <a
                  href="https://new.tstu.tver.ru"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-white/80 transition-colors hover:text-white"
                >
                  <span>Портал расписания ТвГТУ</span>
                  <ArrowUpRight className="h-3.5 w-3.5 text-[#9b9a9a]" aria-hidden="true" />
                </a>
              </li>
              <li className="pt-1 text-[12px] text-[#9b9a9a]">
                Экспорт: PDF · Excel (.xlsx) · iCalendar (.ics)
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-8 flex flex-col items-start justify-between gap-3 border-t border-white/10 pt-5 text-[12px] text-[#9b9a9a] sm:flex-row sm:items-center">
          <span>Тверской государственный технический университет (ТвГТУ)</span>
          <span>Корпуса: ХТ · Уч · Вц · Ц · М · Л · Синяя и Красная недели</span>
        </div>
      </div>
    </footer>
  );
}
