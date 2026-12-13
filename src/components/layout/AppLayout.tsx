import { useEffect } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ChevronLeft,
  Coffee,
  Settings,
  LogOut,
  Archive,
  Plus,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';
import { useYear } from '../../context/YearContext';
import { applyAppBranding } from '../../lib/brandingUtils';
import type { BrandingData } from '../BrandingModal';

const PAGE_TITLES: Record<string, string> = {
  '/people': 'Volunteers & Customers',
  '/stock': 'Stock & Distribution',
  '/sales': 'Sales & Billing',
  '/money': 'Transactions & Money',
  '/reports': 'Reports & Leader Board',
  '/settings': 'Settings & Settlement',
};

export function AppLayout() {
  const { profile, signOut } = useAuth();
  const { years, selectedYear, setSelectedYearId, isReadOnlyYear } = useYear();
  const location = useLocation();
  const navigate = useNavigate();

  const { data: branding } = useQuery({
    queryKey: ['institution_settings'],
    queryFn: async () => {
      const { data } = await supabase
        .from('institution_settings')
        .select('institution_name, app_subtitle, hero_image_url, logo_url, app_icon_url, hero_config')
        .eq('id', 1)
        .single();
      return data as BrandingData | null;
    },
  });

  useEffect(() => {
    if (branding) {
      applyAppBranding(
        branding.institution_name || 'TCMS',
        branding.app_icon_url || branding.logo_url
      );
    }
  }, [branding]);

  const isHome = location.pathname === '/';
  const pageTitle = PAGE_TITLES[location.pathname] ?? 'TCMS';

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#e8f6fd] via-[#f4faff] to-[#eef7fc] text-slate-900">
      <header className="print:hidden sticky top-0 z-30 bg-[#eef8fd]/90 backdrop-blur-md border-b border-sky-100/80">
        <div className="max-w-3xl mx-auto px-4 h-15 flex items-center justify-between gap-2">
          {isHome ? (
            <div className="flex items-center gap-2.5">
              {branding?.logo_url ? (
                <img
                  src={branding.logo_url}
                  alt="Logo"
                  className="w-9 h-9 rounded-xl object-contain bg-white p-0.5 border border-sky-100 shadow-2xs"
                />
              ) : (
                <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-[#1e2952] to-[#0284c7] flex items-center justify-center shadow-sm">
                  <Coffee className="w-5 h-5 text-white" />
                </div>
              )}
              <div>
                <p className="font-extrabold text-sm tracking-tight text-[#1e2952] leading-tight">
                  {branding?.institution_name || 'TCMS'}
                </p>
                <p className="text-[11px] text-sky-700 font-medium">
                  {profile?.full_name}
                </p>
              </div>
            </div>
          ) : (
            <button
              onClick={() => navigate('/')}
              className="flex items-center gap-1.5 text-slate-800 hover:text-sky-700 font-bold text-base cursor-pointer"
            >
              <ChevronLeft className="w-6 h-6" />
              <span>{pageTitle}</span>
            </button>
          )}

          <div className="flex items-center gap-1.5">
            <select
              value={selectedYear?.id ?? ''}
              onChange={(e) => setSelectedYearId(e.target.value)}
              className="max-w-[145px] truncate px-2.5 py-1.5 rounded-full bg-white text-[#1e2952] text-xs font-bold border border-sky-200 shadow-2xs focus:outline-none"
            >
              {years.map((y) => (
                <option key={y.id} value={y.id}>
                  {y.year_name}
                </option>
              ))}
            </select>

            <button
              onClick={() => navigate('/settings')}
              title="Settings"
              className="p-2 rounded-full bg-white border border-sky-100 text-slate-600 hover:text-sky-700 shadow-2xs cursor-pointer"
            >
              <Settings className="w-4 h-4" />
            </button>

            <button
              onClick={signOut}
              title="Sign Out"
              className="p-2 rounded-full bg-white border border-sky-100 text-slate-500 hover:text-red-600 shadow-2xs cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {isReadOnlyYear && (
        <div className="print:hidden bg-amber-100 border-b border-amber-200 px-4 py-1.5 text-xs font-semibold text-amber-900 flex items-center justify-center gap-1.5">
          <Archive className="w-3.5 h-3.5" />
          Archived Year ({selectedYear?.year_name}) â€” Read-Only Mode
        </div>
      )}

      <main className={`mx-auto px-4 pt-4 pb-24 ${isHome ? 'max-w-xl' : 'max-w-5xl'}`}>
        <Outlet />
      </main>

      {isHome && !isReadOnlyYear && (
        <div className="print:hidden fixed bottom-4 inset-x-0 z-30 flex justify-center px-4 pointer-events-none">
          <button
            onClick={() => navigate('/sales')}
            className="pointer-events-auto w-full max-w-md py-3.5 px-6 rounded-full bg-gradient-to-r from-[#262254] via-[#1c4b82] to-[#0284c7] text-white font-bold text-base shadow-xl shadow-sky-900/20 flex items-center justify-center gap-2.5 hover:brightness-110 active:scale-[0.99] transition cursor-pointer"
          >
            <span className="w-6 h-6 rounded-full bg-amber-400 text-[#1e2952] flex items-center justify-center">
              <Plus className="w-4 h-4 stroke-[3]" />
            </span>
            <span>Record New Sale</span>
          </button>
        </div>
      )}
    </div>
  );
}
