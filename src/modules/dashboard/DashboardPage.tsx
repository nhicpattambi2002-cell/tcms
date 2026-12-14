import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Clock,
  ArrowLeftRight,
  Crown,
  BarChart3,
  Users,
  Trophy,
  Package,
  ClipboardCheck,
  Zap,
  Loader2,
  Award,
  Camera,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useYear } from '../../context/YearContext';
import {
  BrandingModal,
  DEFAULT_HERO_CONFIG,
  type BrandingData,
} from '../../components/BrandingModal';
import type { DashboardOverview } from '../../types/reports';
import type { VolunteerFinancialSummary } from '../../types/money';

export function DashboardPage() {
  const navigate = useNavigate();
  const { selectedYear } = useYear();

  const { data: totalKgSold = 0 } = useQuery({
    queryKey: ['dash_total_kg_sold', selectedYear?.id],
    enabled: !!selectedYear?.id,
    queryFn: async () => {
      const [{ data: salesData, error: sErr }, { data: prodData, error: pErr }] = await Promise.all([
        supabase
          .from('sales')
          .select('*')
          .eq('challenge_year_id', selectedYear!.id),
        supabase.from('products').select('*'),
      ]);
      if (sErr) throw sErr;
      if (pErr) throw pErr;

      const prodMap = new Map<string, any>();
      for (const pr of (prodData ?? []) as any[]) {
        prodMap.set(String(pr.id), pr);
      }

      let kg = 0;
      for (const row of (salesData ?? []) as any[]) {
        const st = String(row.status ?? row.sale_status ?? '').toLowerCase();
        if (st === 'cancelled' || st === 'canceled' || row.is_cancelled === true) continue;

        const qty = Number(row.quantity ?? row.qty ?? 0);
        const prod = prodMap.get(String(row.product_id)) || {};

        let unitKg = 1;
        if (Number(prod.weight_kg) > 0) {
          unitKg = Number(prod.weight_kg);
        } else if (Number(prod.weight_grams) > 0) {
          unitKg = Number(prod.weight_grams) / 1000;
        } else {
          const label = `${prod.pack_size || ''} ${prod.product_name || ''} ${prod.name || ''} ${prod.unit || ''}`.toLowerCase();
          const gMatch = label.match(/(\d+(?:\.\d+)?)\s*(?:g|gm|gram|grams)\b/);
          const kgMatch = label.match(/(\d+(?:\.\d+)?)\s*kg\b/);
          if (gMatch) unitKg = parseFloat(gMatch[1]) / 1000;
          else if (kgMatch) unitKg = parseFloat(kgMatch[1]);
          else if (label.includes('half') || label.includes('500')) unitKg = 0.5;
          else if (label.includes('250')) unitKg = 0.25;
        }
        kg += qty * unitKg;
      }
      return Number(kg.toFixed(2));
    },
  });
  const [showBranding, setShowBranding] = useState(false);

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

  const { data: overview, isLoading } = useQuery({
    queryKey: ['dashboard_overview', selectedYear?.id],
    enabled: Boolean(selectedYear?.id),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('v_dashboard_overview')
        .select('*')
        .eq('challenge_year_id', selectedYear!.id)
        .single();
      if (error) throw error;
      return data as DashboardOverview;
    },
  });

  const { data: volFin = [] } = useQuery({
    queryKey: ['vol_financial', selectedYear?.id],
    enabled: Boolean(selectedYear?.id),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('v_volunteer_financial_summary')
        .select('*')
        .eq('challenge_year_id', selectedYear!.id);
      if (error) throw error;
      return (data ?? []) as VolunteerFinancialSummary[];
    },
  });

  const topPerformers = useMemo(() => {
    return [...volFin]
      .filter((v) => Number(v.total_bill_value) > 0)
      .sort((a, b) => Number(b.total_bill_value) - Number(a.total_bill_value))
      .slice(0, 3);
  }, [volFin]);

  const heroCfg = { ...DEFAULT_HERO_CONFIG, ...(branding?.hero_config || {}) };

  const fmtCur = (n: number | undefined) =>
    `₹ ${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
  const fmtQty = (n: number | undefined) =>
    Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });

  if (isLoading) {
    return (
      <div className="py-24 flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-sky-600" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* 0. Hero Banner & Logo Section (Matches Preview 1:1) */}
      <div className="relative rounded-[28px] overflow-hidden bg-gradient-to-br from-[#dff3fd] via-white to-[#eef8ff] border border-sky-100 shadow-sm">
        {branding?.hero_image_url ? (
          <div
            className="relative w-full overflow-hidden bg-white"
            style={heroCfg.aspect === 'auto' ? undefined : { aspectRatio: heroCfg.aspect }}
          >
            <img
              src={branding.hero_image_url}
              alt="Campaign Banner"
              className={heroCfg.aspect === 'auto' ? 'w-full h-auto block' : 'w-full h-full object-cover'}
              style={
                heroCfg.aspect === 'auto'
                  ? undefined
                  : {
                      objectPosition: `${heroCfg.posX}% ${heroCfg.posY}%`,
                      transform: `scale(${heroCfg.zoom})`,
                      transformOrigin: `${heroCfg.posX}% ${heroCfg.posY}%`,
                    }
              }
            />
            {heroCfg.showOverlay && (branding.logo_url || branding.institution_name) && (
              <div className="absolute top-3 right-3 bg-white/90 backdrop-blur-sm rounded-2xl px-3 py-2 flex items-center gap-2 shadow-sm border border-sky-100 max-w-[70%]">
                {branding.logo_url && (
                  <img src={branding.logo_url} alt="Logo" className="w-9 h-9 object-contain shrink-0" />
                )}
                <div className="min-w-0">
                  <p className="font-black text-xs text-[#1e2952] truncate">
                    {branding.institution_name || 'TCMS'}
                  </p>
                  {branding.app_subtitle && (
                    <p className="text-[10px] text-slate-600 truncate">{branding.app_subtitle}</p>
                  )}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="px-5 py-6 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              {branding?.logo_url && (
                <img src={branding.logo_url} alt="Logo" className="w-12 h-12 object-contain rounded-xl bg-white p-1 border border-sky-100" />
              )}
              <div>
                <h1 className="text-lg font-black text-[#1e2952]">
                  {branding?.institution_name || 'Tea Challenge'}
                </h1>
                <p className="text-xs text-slate-500">
                  {branding?.app_subtitle || 'Tap Edit to add Banner Photo, Logo & App Icon'}
                </p>
              </div>
            </div>
          </div>
        )}

        <button
          onClick={() => setShowBranding(true)}
          title="Edit Banner / Logo"
          className="absolute bottom-2.5 right-2.5 p-2 rounded-full bg-white/85 hover:bg-white text-[#1e2952] shadow-md border border-sky-200 cursor-pointer"
        >
          <Camera className="w-4 h-4 text-sky-600" />
        </button>
      </div>

      {/* 1. Currently Rising Live Hero Card */}
      <div className="relative rounded-[28px] p-1.5 bg-gradient-to-b from-sky-200 via-sky-300/60 to-sky-200 shadow-lg shadow-sky-200/60">
        <div className="bg-gradient-to-br from-white via-[#f7fcff] to-[#e6f5ff] rounded-[23px] px-5 py-6 text-center space-y-2">
          <div className="inline-flex items-center gap-2 bg-white px-3.5 py-1 rounded-full shadow-2xs border border-sky-100">
            <span className="text-xs font-semibold text-slate-700">Currently Rising</span>
            <span className="px-2 py-0.5 rounded-full bg-red-600 text-white text-[10px] font-bold tracking-wide animate-pulse">
              Live
            </span>
          </div>

          <p className="text-4xl sm:text-5xl font-black tracking-tight text-slate-950 pt-1">{totalKgSold} kg</p>

          <p className="text-xs text-slate-500 font-medium">
            Total: <strong className="text-slate-900">{fmtCur(Number(overview?.total_customer_payments ?? 0) + Number(overview?.total_customer_outstanding ?? 0))}</strong> • Collected: <strong className="text-emerald-700">{fmtCur(overview?.total_customer_payments)}</strong>
            {' • '}
            Pending: <strong className="text-amber-700">{fmtCur(overview?.total_customer_outstanding)}</strong>
          </p>
        </div>
      </div>

      {/* 2. Cream & Gold Secondary Counter Pill */}
      <div className="flex flex-col items-center">
        <div className="-mb-3 z-10 px-4 py-1 rounded-full bg-sky-200/90 text-[#1e2952] text-xs font-bold shadow-2xs">
          {selectedYear?.year_name ?? 'Active Challenge'} • {totalKgSold} kg Sold
        </div>
        <div className="w-full rounded-[24px] bg-[#fffaf0] border border-amber-200/80 px-5 pt-5 pb-4 text-center shadow-sm">
          <p className="text-[11px] uppercase tracking-wider text-amber-800 font-semibold">
            Net Challenge Profit
          </p>
          <p className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-0.5">
            {fmtCur(overview?.net_profit)}
          </p>
        </div>
      </div>

      {/* 3. Top Performers */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-base font-extrabold text-amber-900">Top Performers</h2>
          <button
            onClick={() => navigate('/reports?tab=ranking')}
            className="px-3.5 py-1 rounded-full bg-amber-400 hover:bg-amber-500 text-slate-900 text-xs font-bold shadow-2xs cursor-pointer"
          >
            Tap to view
          </button>
        </div>

        {topPerformers.length === 0 ? (
          <div className="bg-white rounded-2xl border border-amber-100 p-4 text-center text-xs text-slate-400">
            No sales recorded yet in {selectedYear?.year_name}.
          </div>
        ) : (
          <div className="space-y-2">
            {topPerformers.map((v, idx) => (
              <div
                key={v.year_volunteer_id}
                onClick={() => navigate('/reports?tab=ranking')}
                className="bg-gradient-to-r from-[#fffcf4] to-white rounded-2xl border border-amber-100/90 px-4 py-3 flex items-center justify-between shadow-2xs cursor-pointer hover:border-amber-300 transition"
              >
                <div className="flex items-center gap-3">
                  <div
                    className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-sm ${
                      idx === 0
                        ? 'bg-amber-400 text-white'
                        : idx === 1
                        ? 'bg-slate-300 text-slate-800'
                        : 'bg-orange-300 text-white'
                    }`}
                  >
                    <Award className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="font-bold text-sm text-slate-900">{v.volunteer_name}</p>
                    <p className="text-[11px] uppercase tracking-wide text-slate-400 font-semibold">
                      {v.category} {v.class_name ? `• ${v.class_name}` : ''} • {fmtQty(v.qty_sold)} qty
                    </p>
                  </div>
                </div>
                <p className="font-extrabold text-base text-amber-600">
                  {fmtCur(v.total_bill_value)}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 4. Quick Access 3x2 Pastel Grid */}
      <div className="bg-white/95 rounded-[28px] border border-sky-100 p-5 shadow-sm space-y-4">
        <div className="text-center">
          <h2 className="text-lg font-extrabold text-slate-900 flex items-center justify-center gap-1.5">
            <Zap className="w-4 h-4 text-amber-400 fill-amber-400" />
            Quick Access
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Instant access to your most important tasks and reports.
          </p>
        </div>

        <div className="grid grid-cols-3 gap-3.5">
          {[
            { label: 'Sales', icon: Clock, to: '/sales', box: 'border-purple-200 bg-purple-50/40 text-purple-600' },
            { label: 'Transactions', icon: ArrowLeftRight, to: '/money', box: 'border-sky-200 bg-sky-50/40 text-sky-600', live: true },
            { label: 'Leader Board', icon: Crown, to: '/reports?tab=ranking', box: 'border-amber-200 bg-amber-50/40 text-amber-500' },
            { label: 'Top Reports', icon: BarChart3, to: '/reports?tab=top_reports', box: 'border-red-200 bg-red-50/40 text-red-500' },
            { label: 'Volunteer', icon: Users, to: '/people', box: 'border-pink-200 bg-pink-50/40 text-pink-500' },
            { label: 'Stock', icon: Package, to: '/stock', box: 'border-emerald-200 bg-emerald-50/40 text-emerald-600' },
          ].map(({ label, icon: Icon, to, box, live }) => (
            <button
              key={label}
              onClick={() => navigate(to)}
              className="flex flex-col items-center gap-2 group cursor-pointer"
            >
              <div
                className={`relative w-16 h-16 sm:w-20 sm:h-20 rounded-2xl border ${box} flex items-center justify-center shadow-2xs group-hover:scale-105 transition`}
              >
                {live && (
                  <span className="absolute -top-2 -right-2 px-2 py-0.5 rounded-full bg-gradient-to-r from-blue-600 to-fuchsia-600 text-white text-[9px] font-bold shadow">
                    Live
                  </span>
                )}
                <Icon className="w-7 h-7" />
              </div>
              <span className="text-xs font-bold text-slate-700">{label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* 5. Today & Stock Snapshot */}
      <div className="bg-white/95 rounded-[24px] border border-sky-100 p-4 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-sm font-extrabold text-slate-800 flex items-center gap-1.5">
            <Trophy className="w-4 h-4 text-amber-500" />
            Today &amp; Stock Snapshot
          </span>
          <button
            onClick={() => navigate('/settings')}
            className="text-xs font-bold text-sky-700 flex items-center gap-1 cursor-pointer"
          >
            <ClipboardCheck className="w-3.5 h-3.5" />
            Settlement
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
          <div className="p-2.5 rounded-2xl bg-sky-50/70 border border-sky-100">
            <p className="text-[10px] text-slate-500 font-semibold">Today Sales</p>
            <p className="font-extrabold text-sm text-slate-900">{fmtCur(overview?.today_sales_value)}</p>
          </div>
          <div className="p-2.5 rounded-2xl bg-emerald-50/70 border border-emerald-100">
            <p className="text-[10px] text-slate-500 font-semibold">At Institution</p>
            <p className="font-extrabold text-sm text-emerald-800">{fmtQty(overview?.total_stock_at_institution)}</p>
          </div>
          <div className="p-2.5 rounded-2xl bg-amber-50/70 border border-amber-100">
            <p className="text-[10px] text-slate-500 font-semibold">With Vols</p>
            <p className="font-extrabold text-sm text-amber-800">{fmtQty(overview?.total_stock_with_volunteers)}</p>
          </div>
          <div className="p-2.5 rounded-2xl bg-blue-50/70 border border-blue-100">
            <p className="text-[10px] text-slate-500 font-semibold">Cash Held</p>
            <p className="font-extrabold text-sm text-blue-900">{fmtCur(overview?.cash_held_by_volunteers)}</p>
          </div>
        </div>
      </div>

      {showBranding && (
        <BrandingModal initial={branding ?? null} onClose={() => setShowBranding(false)} />
      )}
    </div>
  );
}