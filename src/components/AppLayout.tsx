import { useState, type ReactNode } from 'react';
import { Menu, X } from 'lucide-react';

export type AppPage =
  | 'landing'
  | 'setup'
  | 'assessment'
  | 'tutor'
  | 'diagnosis'
  | 'map'
  | 'remedial'
  | 'progress';

interface AppLayoutProps {
  activePage: AppPage;
  onNavigate: (page: AppPage) => void;
  hasActiveSession: boolean;
  children: ReactNode;
}

const NAV_ITEMS: Array<{ id: AppPage; label: string; requiresSession?: boolean }> = [
  { id: 'landing', label: 'Beranda' },
  { id: 'assessment', label: 'Asesmen', requiresSession: true },
  { id: 'tutor', label: 'Tutor AI', requiresSession: true },
  { id: 'map', label: 'Peta Konsep', requiresSession: true },
  { id: 'progress', label: 'Progres' },
];

export function AppLayout({
  activePage,
  onNavigate,
  hasActiveSession,
  children,
}: AppLayoutProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleNav = (page: AppPage) => {
    setMobileMenuOpen(false);
    onNavigate(page);
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Three-zone Top Bar Contract: Brand wordmark — 4-5 concise links — 1 primary CTA */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => handleNav('landing')}
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-600"
          >
            ingat.ai
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600" aria-label="Navigasi utama">
            {NAV_ITEMS.map((item) => {
              const disabled = item.requiresSession && !hasActiveSession;
              const isActive = activePage === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => handleNav(item.id)}
                  className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-600 ${
                    isActive
                      ? 'border-blue-700 text-slate-900'
                      : disabled
                        ? 'border-transparent text-slate-300 cursor-not-allowed'
                        : 'border-transparent hover:text-slate-900 hover:border-slate-300'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => handleNav('setup')}
              className="px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 min-h-[40px]"
            >
              Mulai Diagnosis
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? 'Tutup menu' : 'Buka menu'}
              className="md:hidden p-2 rounded-lg text-slate-700 hover:bg-slate-100 min-h-[44px] min-w-[44px] flex items-center justify-center"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="md:hidden border-t border-slate-200 bg-white px-4 py-3 flex flex-col gap-1">
            {NAV_ITEMS.map((item) => {
              const disabled = item.requiresSession && !hasActiveSession;
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => handleNav(item.id)}
                  className={`w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium ${
                    activePage === item.id
                      ? 'bg-blue-50 text-blue-800'
                      : disabled
                        ? 'text-slate-300 cursor-not-allowed'
                        : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        )}
      </header>

      <main className="flex-1">{children}</main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-slate-500">
          <div className="space-y-1">
            <p className="font-display font-semibold text-slate-800 text-sm">ingat.ai</p>
            <p>
              Alat bantu diagnosis pemahaman belajar berbasis graf prasyarat · Bukan nilai akademik resmi.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <button type="button" onClick={() => handleNav('landing')} className="hover:text-slate-800">
              Beranda
            </button>
            <span aria-hidden="true">·</span>
            <button type="button" onClick={() => handleNav('setup')} className="hover:text-slate-800">
              Pengaturan Belajar
            </button>
            <span aria-hidden="true">·</span>
            <button type="button" onClick={() => handleNav('progress')} className="hover:text-slate-800">
              Dasbor Progres
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
