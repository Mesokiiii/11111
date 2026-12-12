'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowUpRight, CalendarDays, Cpu, Home, Menu, X } from 'lucide-react';
import { ThemeToggle } from './ThemeToggle';

const NAV_LINKS = [
  { label: 'Главная', href: '/', icon: Home },
  { label: 'Расписание', href: '/schedule', icon: CalendarDays },
  { label: 'ML / AI Оптимизатор', href: '/mlai', icon: Cpu },
] as const;

export function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const pathname = usePathname();

  const isActive = (href: string) =>
    href === '/' ? pathname === '/' : pathname.startsWith(href);

  return (
    <header className="relative z-20 w-full">
      <nav
        aria-label="Основная навигация ТвГТУ"
        className="flex h-16 w-full items-center justify-between rounded-[var(--radius-frame)] border border-white/[0.12] bg-[#0b0b0b]/85 px-4 backdrop-blur-md sm:px-5"
      >
        <Link
          href="/"
          className="flex items-center gap-3 text-white transition-opacity hover:opacity-90"
        >
          <span
            aria-hidden="true"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--radius-control)] border border-white/15 bg-[#181818]"
          >
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                d="M4 6.5H14M9 6.5V18"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="square"
              />
              <path
                d="M14.5 11.5H20M14.5 11.5V18"
                stroke="#ea2845"
                strokeWidth="2"
                strokeLinecap="square"
              />
              <rect x="17.5" y="5.5" width="2.5" height="2.5" fill="#ea2845" />
            </svg>
          </span>
          <span className="flex flex-col leading-tight">
            <span className="font-display text-[15px] font-semibold tracking-[-0.01em] text-white">
              ТвГТУ
            </span>
            <span className="text-[11px] font-normal text-[#9b9a9a]">
              Тверской политех · Расписание
            </span>
          </span>
        </Link>

        <ul className="hidden items-center gap-1 lg:flex">
          {NAV_LINKS.map((item) => {
            const active = isActive(item.href);
            const Icon = item.icon;
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={`inline-flex items-center gap-2 rounded-[var(--radius-control)] px-3.5 py-2 text-[14px] font-medium transition-colors ${
                    active
                      ? 'bg-white/[0.08] text-white'
                      : 'text-[#9b9a9a] hover:bg-white/[0.04] hover:text-white'
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 ${active ? 'text-[#ea2845]' : 'text-[#9b9a9a]'}`}
                    aria-hidden="true"
                  />
                  <span>{item.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>

        <div className="flex items-center gap-2.5">
          <a
            href="https://www.tstu.tver.ru"
            target="_blank"
            rel="noreferrer"
            className="hidden h-9 items-center gap-1.5 rounded-[var(--radius-control)] border border-white/[0.12] px-3 text-[13px] font-medium text-[#9b9a9a] transition-colors hover:border-white/25 hover:text-white sm:inline-flex"
          >
            <span>tstu.tver.ru</span>
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </a>

          <ThemeToggle />

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-label="Открыть меню навигации"
            className="inline-flex h-9 w-9 items-center justify-center rounded-[var(--radius-control)] border border-white/[0.12] text-white transition-colors hover:bg-white/10 lg:hidden"
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </nav>

      {mobileOpen ? (
        <div className="mt-2 rounded-[var(--radius-frame)] border border-white/[0.12] bg-[#0b0b0b] p-3 shadow-[0_16px_40px_rgba(0,0,0,0.45)] lg:hidden">
          <ul className="flex flex-col gap-1">
            {NAV_LINKS.map((item) => {
              const active = isActive(item.href);
              const Icon = item.icon;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    aria-current={active ? 'page' : undefined}
                    className={`flex items-center gap-2.5 rounded-[var(--radius-control)] px-3 py-2.5 text-[14px] font-medium transition-colors ${
                      active
                        ? 'bg-white/[0.08] text-white'
                        : 'text-[#9b9a9a] hover:bg-white/[0.04] hover:text-white'
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 ${active ? 'text-[#ea2845]' : 'text-[#9b9a9a]'}`}
                      aria-hidden="true"
                    />
                    <span>{item.label}</span>
                  </Link>
                </li>
              );
            })}
            <li className="mt-1 border-t border-white/10 pt-2">
              <a
                href="https://www.tstu.tver.ru"
                target="_blank"
                rel="noreferrer"
                onClick={() => setMobileOpen(false)}
                className="flex items-center justify-between rounded-[var(--radius-control)] px-3 py-2 text-[13px] font-medium text-[#9b9a9a] hover:text-white"
              >
                <span>Официальный сайт ТвГТУ</span>
                <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              </a>
            </li>
          </ul>
        </div>
      ) : null}
    </header>
  );
}
