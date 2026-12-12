import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  TrendingUp,
  IndianRupee,
  Package,
  Users,
  Trophy,
  PlusCircle,
  UserPlus,
  Send,
  Landmark,
  Receipt,
  BarChart3,
  Clock,
  Loader2,
  Sparkles,
  AlertCircle,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useYear } from '../../context/YearContext';
import type { DashboardOverview, CategoryReportRow } from '../../types/reports';
import type { VolunteerFinancialSummary, VolunteerDepositRow } from '../../types/money';
import type { SaleSummaryRow } from '../../types/sales';

export function DashboardPage() {
  const navigate = useNavigate();
  const { selectedYear } = useYear();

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

  const { data: catReport = [] } = useQuery({
    queryKey: ['category_report', selectedYear?.id],
    enabled: Boolean(selectedYear?.id),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('v_category_report')
        .select('*')
        .eq('challenge_year_id', selectedYear!.id);
      if (error) throw error;
      return (data ?? []) as CategoryReportRow[];
    },
  });

  const { data: recentSales = [] } = useQuery({
    queryKey: ['dashboard_recent_sales', selectedYear?.id],
    enabled: Boolean(selectedYear?.id),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('v_sales_summary')
        .select('*')
        .eq('challenge_year_id', selectedYear!.id)
        .eq('status', 'active')
        .order('created_at', { ascending: false })
        .limit(6);
      if (error) throw error;
      return (data ?? []) as SaleSummaryRow[];
    },
  });

  const { data: pendingSales = [] } = useQuery({
    queryKey: ['dashboard_pending_sales', selectedYear?.id],
    enabled: Boolean(selectedYear?.id),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('v_sales_summary')
        .select('*')
        .eq('challenge_year_id', selectedYear!.id)
        .eq('status', 'active')
        .gt('pending_amount', 0)
        .order('pending_amount', { ascending: false })
        .limit(6);
      if (error) throw error;
      return (data ?? []) as SaleSummaryRow[];
    },
  });

  const { data: recentDeposits = [] } = useQuery({
    queryKey: ['dashboard_recent_deposits', selectedYear?.id],
    enabled: Boolean(selectedYear?.id),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('volunteer_deposits')
        .select('*, year_volunteer:year_volunteers(category, volunteer:volunteers(full_name, volunteer_code))')
        .eq('challenge_year_id', selectedYear!.id)
        .eq('is_void', false)
        .order('created_at', { ascending: false })
        .limit(5);
      if (error) throw error;
      return (data ?? []) as unknown as VolunteerDepositRow[];
    },
  });

  const highlights = useMemo(() => {
    const topSeller = [...volFin].sort((a, b) => Number(b.total_bill_value) - Number(a.total_bill_value))[0];
    const topExtra = [...volFin].sort((a, b) => Number(b.extra_contribution) - Number(a.extra_contribution))[0];
    const topCategory = [...catReport].sort((a, b) => Number(b.total_bill_value) - Number(a.total_bill_value))[0];
    return { topSeller, topExtra, topCategory };
  }, [volFin, catReport]);

  const fmtCur = (n: number | undefined) =>
    `₹${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
  const fmtQty = (n: number | undefined) =>
    Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });

  if (isLoading) {
    return (
      <div className="py-24 flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-emerald-700" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-emerald-950 via-emerald-900 to-emerald-800 text-white rounded-3xl p-5 sm:p-6 shadow-md">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <span className="inline-block px-2.5 py-0.5 rounded-full bg-emerald-700/80 text-emerald-100 text-xs font-semibold mb-1.5">
              {selectedYear?.year_name ?? 'Active Challenge'}
            </span>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
              Tea Challenge Overview
            </h1>
            <p className="text-xs sm:text-sm text-emerald-200 mt-0.5">
              Live financial, stock &amp; volunteer performance summary
            </p>
          </div>
          <div className="flex gap-3 bg-emerald-950/50 rounded-2xl p-3.5 border border-emerald-700/40">
            <div>
              <p className="text-[11px] text-emerald-300">Today&apos;s Sales</p>
              <p className="text-lg font-bold">{fmtCur(overview?.today_sales_value)}</p>
              <p className="text-[11px] text-emerald-200">{fmtQty(overview?.today_sales_qty)} qty</p>
            </div>
            <div className="w-px bg-emerald-700/50" />
            <div>
              <p className="text-[11px] text-emerald-300">Today&apos;s Collection</p>
              <p className="text-lg font-bold text-emerald-300">{fmtCur(overview?.today_collections)}</p>
              <p className="text-[11px] text-emerald-200">Customer payments</p>
            </div>
          </div>
        </div>
      </div>

      {/* Quick Actions */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
        {[
          { label: 'New Sale', icon: PlusCircle, to: '/sales', color: 'bg-emerald-700 text-white hover:bg-emerald-800' },
          { label: 'Add Customer', icon: UserPlus, to: '/people', color: 'bg-white text-slate-800 border border-slate-200 hover:bg-slate-50' },
          { label: 'Add Volunteer', icon: Users, to: '/people', color: 'bg-white text-slate-800 border border-slate-200 hover:bg-slate-50' },
          { label: 'Issue Stock', icon: Send, to: '/stock', color: 'bg-white text-slate-800 border border-slate-200 hover:bg-slate-50' },
          { label: 'Cust. Payment', icon: IndianRupee, to: '/money', color: 'bg-white text-slate-800 border border-slate-200 hover:bg-slate-50' },
          { label: 'Vol. Deposit', icon: Landmark, to: '/money', color: 'bg-white text-slate-800 border border-slate-200 hover:bg-slate-50' },
          { label: 'Add Expense', icon: Receipt, to: '/money', color: 'bg-white text-slate-800 border border-slate-200 hover:bg-slate-50' },
          { label: 'View Reports', icon: BarChart3, to: '/reports', color: 'bg-slate-900 text-white hover:bg-slate-800' },
        ].map(({ label, icon: Icon, to, color }) => (
          <button
            key={label}
            onClick={() => navigate(to)}
            className={`px-3 py-2.5 rounded-2xl text-xs font-semibold flex flex-col items-center justify-center gap-1.5 transition cursor-pointer shadow-xs ${color}`}
          >
            <Icon className="w-4 h-4" />
            <span className="truncate">{label}</span>
          </button>
        ))}
      </div>

      {/* 1.1 Financial Overview */}
      <section className="space-y-3">
        <h2 className="text-sm font-bold text-slate-800 uppercase tracking-wider flex items-center gap-2">
          <TrendingUp className="w-4 h-4 text-emerald-700" />
          Financial Overview
        </h2>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <p className="text-xs text-slate-500">Total Sales Value</p>
            <p className="text-xl font-bold text-slate-900 mt-1">{fmtCur(overview?.total_sales_value)}</p>
            <p className="text-[11px] text-slate-400 mt-0.5">{overview?.total_sales_count ?? 0} bills</p>
          </div>
          <div className="bg-emerald-50 rounded-2xl border border-emerald-200 p-4">
            <p className="text-xs text-emerald-800 font-medium">Customer Payments Received</p>
            <p className="text-xl font-bold text-emerald-900 mt-1">{fmtCur(overview?.total_customer_payments)}</p>
            <p className="text-[11px] text-emerald-700 mt-0.5">
              Direct Bank/UPI: {fmtCur(overview?.direct_institution_payments)}
            </p>
          </div>
          <div className="bg-amber-50 rounded-2xl border border-amber-200 p-4">
            <p className="text-xs text-amber-800 font-medium">Customer Outstanding</p>
            <p className="text-xl font-bold text-amber-900 mt-1">{fmtCur(overview?.total_customer_outstanding)}</p>
            <p className="text-[11px] text-amber-700 mt-0.5">Pending from buyers</p>
          </div>
          <div className="bg-emerald-900 text-white rounded-2xl p-4">
            <p className="text-xs text-emerald-200 font-medium">Net Challenge Profit</p>
            <p className="text-xl font-bold mt-1">{fmtCur(overview?.net_profit)}</p>
            <p className="text-[11px] text-emerald-300 mt-0.5">Std Profit + Extra − Expenses</p>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <p className="text-xs text-slate-500">Standard Profit</p>
            <p className="text-lg font-bold text-emerald-700 mt-1">{fmtCur(overview?.total_standard_profit)}</p>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <p className="text-xs text-slate-500">Extra Contributions</p>
            <p className="text-lg font-bold text-purple-700 mt-1">{fmtCur(overview?.total_extra_contribution)}</p>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <p className="text-xs text-slate-500">Total Expenses</p>
            <p className="text-lg font-bold text-red-600 mt-1">{fmtCur(overview?.total_expenses)}</p>
          </div>
          <div className="bg-blue-50 rounded-2xl border border-blue-200 p-4">
            <p className="text-xs text-blue-800 font-medium">Volunteer Deposits / Held</p>
            <p className="text-lg font-bold text-blue-900 mt-1">{fmtCur(overview?.total_volunteer_deposits)}</p>
            <p className="text-[11px] text-blue-700">
              Cash Held by Vols: {fmtCur(overview?.cash_held_by_volunteers)}
            </p>
          </div>
        </div>
      </section>

      {/* 1.2 Stock & 1.3 People Overview */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
          <h2 className="text-sm font-bold text-slate-800 uppercase tracking-wider flex items-center gap-2">
            <Package className="w-4 h-4 text-emerald-700" />
            Stock Overview
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-sm">
            <div className="p-3 rounded-xl bg-slate-50">
              <p className="text-[11px] text-slate-500">Purchased</p>
              <p className="font-bold text-slate-900">{fmtQty(overview?.total_stock_purchased)}</p>
            </div>
            <div className="p-3 rounded-xl bg-slate-50">
              <p className="text-[11px] text-slate-500">Distributed</p>
              <p className="font-bold text-blue-700">{fmtQty(overview?.total_stock_issued)}</p>
            </div>
            <div className="p-3 rounded-xl bg-slate-50">
              <p className="text-[11px] text-slate-500">Sold</p>
              <p className="font-bold text-emerald-700">{fmtQty(overview?.total_qty_sold)}</p>
            </div>
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-100">
              <p className="text-[11px] text-emerald-800">At Institution</p>
              <p className="font-bold text-emerald-900">{fmtQty(overview?.total_stock_at_institution)}</p>
            </div>
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-100">
              <p className="text-[11px] text-amber-800">With Volunteers</p>
              <p className="font-bold text-amber-900">{fmtQty(overview?.total_stock_with_volunteers)}</p>
            </div>
            <div className="p-3 rounded-xl bg-slate-50">
              <p className="text-[11px] text-slate-500">Returned / Damaged</p>
              <p className="font-bold text-slate-700">
                {fmtQty(overview?.total_qty_returned)} / <span className="text-red-600">{fmtQty(overview?.total_damaged_adjusted)}</span>
              </p>
            </div>
          </div>
        </section>

        <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
          <h2 className="text-sm font-bold text-slate-800 uppercase tracking-wider flex items-center gap-2">
            <Users className="w-4 h-4 text-emerald-700" />
            People &amp; Top Performers
          </h2>
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-center">
            <div className="p-2.5 rounded-xl bg-blue-50">
              <p className="text-[10px] text-blue-700">Students</p>
              <p className="font-bold text-blue-900">{overview?.total_students ?? 0}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-emerald-50">
              <p className="text-[10px] text-emerald-700">Teachers</p>
              <p className="font-bold text-emerald-900">{overview?.total_teachers ?? 0}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-purple-50">
              <p className="text-[10px] text-purple-700">Committee</p>
              <p className="font-bold text-purple-900">{overview?.total_committee ?? 0}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-amber-50">
              <p className="text-[10px] text-amber-700">Public</p>
              <p className="font-bold text-amber-900">{overview?.total_public ?? 0}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-900 text-white">
              <p className="text-[10px] text-slate-300">Active Vols</p>
              <p className="font-bold">{overview?.total_active_volunteers ?? 0}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-100">
              <p className="text-[10px] text-slate-600">Customers</p>
              <p className="font-bold text-slate-900">{overview?.total_customers ?? 0}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
            <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200/70">
              <p className="text-[11px] text-amber-800 font-semibold flex items-center gap-1">
                <Trophy className="w-3.5 h-3.5" /> Top Seller
              </p>
              <p className="font-bold text-slate-900 text-sm truncate mt-0.5">
                {highlights.topSeller && highlights.topSeller.total_bill_value > 0
                  ? highlights.topSeller.volunteer_name
                  : '—'}
              </p>
              <p className="text-[11px] text-slate-600">
                {highlights.topSeller && highlights.topSeller.total_bill_value > 0
                  ? `${fmtQty(highlights.topSeller.qty_sold)} qty • ${fmtCur(highlights.topSeller.total_bill_value)}`
                  : 'No sales yet'}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200/70">
              <p className="text-[11px] text-emerald-800 font-semibold">Top Category</p>
              <p className="font-bold text-slate-900 text-sm capitalize mt-0.5">
                {highlights.topCategory && highlights.topCategory.total_bill_value > 0
                  ? highlights.topCategory.category
                  : '—'}
              </p>
              <p className="text-[11px] text-slate-600">
                {highlights.topCategory && highlights.topCategory.total_bill_value > 0
                  ? fmtCur(highlights.topCategory.total_bill_value)
                  : 'No sales yet'}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-purple-50/70 border border-purple-200/70">
              <p className="text-[11px] text-purple-800 font-semibold flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5" /> Highest Extra
              </p>
              <p className="font-bold text-slate-900 text-sm truncate mt-0.5">
                {highlights.topExtra && highlights.topExtra.extra_contribution > 0
                  ? highlights.topExtra.volunteer_name
                  : '—'}
              </p>
              <p className="text-[11px] text-purple-700 font-semibold">
                {highlights.topExtra && highlights.topExtra.extra_contribution > 0
                  ? fmtCur(highlights.topExtra.extra_contribution)
                  : '₹0'}
              </p>
            </div>
          </div>
        </section>
      </div>

      {/* Live Feeds: Recent Sales, Pending Payments, Recent Deposits */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
            <span className="font-bold text-sm text-slate-900 flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-emerald-700" /> Recent Sales
            </span>
            <button onClick={() => navigate('/sales')} className="text-xs font-semibold text-emerald-700 cursor-pointer">
              View All
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {recentSales.length === 0 ? (
              <p className="p-5 text-xs text-slate-400 text-center">No sales recorded yet.</p>
            ) : (
              recentSales.map((s) => (
                <div key={s.id} className="px-4 py-3 flex justify-between items-center text-xs">
                  <div>
                    <p className="font-semibold text-slate-900">{s.customer_name}</p>
                    <p className="text-slate-400">
                      {s.sale_code} • By {s.seller_name} ({s.quantity} {s.unit})
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-bold text-slate-900">{fmtCur(s.final_bill_amount)}</p>
                    <p className={s.pending_amount > 0 ? 'text-amber-700' : 'text-emerald-700'}>
                      {s.pending_amount > 0 ? `Due ${fmtCur(s.pending_amount)}` : 'Paid'}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
            <span className="font-bold text-sm text-slate-900 flex items-center gap-1.5">
              <AlertCircle className="w-4 h-4 text-amber-600" /> Top Pending Payments
            </span>
            <button onClick={() => navigate('/money')} className="text-xs font-semibold text-emerald-700 cursor-pointer">
              Collect
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {pendingSales.length === 0 ? (
              <p className="p-5 text-xs text-slate-400 text-center">No pending customer dues!</p>
            ) : (
              pendingSales.map((s) => (
                <div key={s.id} className="px-4 py-3 flex justify-between items-center text-xs">
                  <div>
                    <p className="font-semibold text-slate-900">{s.customer_name}</p>
                    <p className="text-slate-400">
                      {s.sale_code} • {s.customer_phone || 'No phone'}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-bold text-amber-700">{fmtCur(s.pending_amount)}</p>
                    <p className="text-slate-400">of {fmtCur(s.final_bill_amount)}</p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
            <span className="font-bold text-sm text-slate-900 flex items-center gap-1.5">
              <Landmark className="w-4 h-4 text-blue-700" /> Recent Deposits
            </span>
            <button onClick={() => navigate('/money')} className="text-xs font-semibold text-emerald-700 cursor-pointer">
              View All
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {recentDeposits.length === 0 ? (
              <p className="p-5 text-xs text-slate-400 text-center">No deposits recorded yet.</p>
            ) : (
              recentDeposits.map((d) => (
                <div key={d.id} className="px-4 py-3 flex justify-between items-center text-xs">
                  <div>
                    <p className="font-semibold text-slate-900">{d.year_volunteer.volunteer.full_name}</p>
                    <p className="text-slate-400">
                      {d.deposit_code} • {d.deposit_date}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-bold text-emerald-700">{fmtCur(d.amount_deposited)}</p>
                    <p className="text-slate-400 uppercase">{d.payment_method}</p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}