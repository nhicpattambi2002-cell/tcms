import { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Printer,
  Download,
  FileText,
  Search,
  Trophy,
  Loader2,
  TrendingUp,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useYear } from '../../context/YearContext';
import { exportToExcel, exportToPdf } from '../../lib/exportUtils';
import { VOLUNTEER_CATEGORIES, type VolunteerCategory, type InstitutionSettings } from '../../types/people';
import type { SaleSummaryRow } from '../../types/sales';
import type { InstitutionStockSummary } from '../../types/stock';
import type {
  VolunteerFinancialSummary,
  PaymentRow,
  VolunteerDepositRow,
  ExpenseRow,
} from '../../types/money';
import type { CategoryReportRow, CustomerFinancialSummary } from '../../types/reports';
import type { SettlementReportRow } from '../../types/settlement';

type ReportTab =
  | 'sales'
  | 'volunteer'
  | 'category'
  | 'customer'
  | 'payment'
  | 'deposit'
  | 'stock'
  | 'contribution'
  | 'profit'
  | 'settlement'
  | 'ranking';

const REPORT_TABS: { id: ReportTab; label: string }[] = [
  { id: 'sales', label: '1. Sales' },
  { id: 'volunteer', label: '2. Volunteer' },
  { id: 'category', label: '3. Category' },
  { id: 'customer', label: '4. Customer' },
  { id: 'payment', label: '5. Payments' },
  { id: 'deposit', label: '6. Deposits' },
  { id: 'stock', label: '7. Stock' },
  { id: 'contribution', label: '8. Extra Contrib.' },
  { id: 'profit', label: '9. Expense & Profit' },
  { id: 'settlement', label: '10. Final Settlement' },
  { id: 'ranking', label: '11. Ranking' },
];

export function ReportsPage() {
  const { selectedYear } = useYear();
  const [tab, setTab] = useState<ReportTab>('sales');
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState<string>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [rankBy, setRankBy] = useState<'total_bill_value' | 'qty_sold' | 'extra_contribution'>('total_bill_value');
  const [exporting, setExporting] = useState(false);

  const yearId = selectedYear?.id;

  const { data: instSettings } = useQuery({
    queryKey: ['institution_settings'],
    queryFn: async () => {
      const { data } = await supabase.from('institution_settings').select('*').eq('id', 1).single();
      return data as InstitutionSettings | null;
    },
  });

  const { data: sales = [], isLoading: lSales } = useQuery({
    queryKey: ['rep_sales', yearId],
    enabled: Boolean(yearId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('v_sales_summary')
        .select('*')
        .eq('challenge_year_id', yearId!)
        .eq('status', 'active')
        .order('sale_date', { ascending: false });
      if (error) throw error;
      return (data ?? []) as SaleSummaryRow[];
    },
  });

  const { data: volFin = [], isLoading: lVol } = useQuery({
    queryKey: ['vol_financial', yearId],
    enabled: Boolean(yearId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('v_volunteer_financial_summary')
        .select('*')
        .eq('challenge_year_id', yearId!)
        .order('total_bill_value', { ascending: false });
      if (error) throw error;
      return (data ?? []) as VolunteerFinancialSummary[];
    },
  });

  const { data: settlements = [] } = useQuery({
    queryKey: ['settlement_report', yearId],
    enabled: Boolean(yearId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('v_settlement_report')
        .select('*')
        .eq('challenge_year_id', yearId!)
        .order('volunteer_name');
      if (error) throw error;
      return (data ?? []) as SettlementReportRow[];
    },
  });

  const { data: catReport = [] } = useQuery({
    queryKey: ['category_report', yearId],
    enabled: Boolean(yearId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('v_category_report')
        .select('*')
        .eq('challenge_year_id', yearId!);
      if (error) throw error;
      return (data ?? []) as CategoryReportRow[];
    },
  });

  const { data: custFin = [] } = useQuery({
    queryKey: ['cust_financial', yearId],
    enabled: Boolean(yearId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('v_customer_financial_summary')
        .select('*')
        .eq('challenge_year_id', yearId!)
        .order('total_bill_value', { ascending: false });
      if (error) throw error;
      return (data ?? []) as CustomerFinancialSummary[];
    },
  });

  const { data: payments = [] } = useQuery({
    queryKey: ['payments_list', yearId],
    enabled: Boolean(yearId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('payments')
        .select(
          '*, sale:sales(sale_code, final_bill_amount), customer:customers(full_name, customer_code, phone), year_volunteer:year_volunteers(category, volunteer:volunteers(full_name, volunteer_code))'
        )
        .eq('challenge_year_id', yearId!)
        .eq('is_void', false)
        .order('payment_date', { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as PaymentRow[];
    },
  });

  const { data: deposits = [] } = useQuery({
    queryKey: ['deposits_list', yearId],
    enabled: Boolean(yearId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('volunteer_deposits')
        .select(
          '*, year_volunteer:year_volunteers(category, class_name, volunteer:volunteers(full_name, volunteer_code, phone)), receiver:profiles!volunteer_deposits_received_by_fkey(full_name)'
        )
        .eq('challenge_year_id', yearId!)
        .eq('is_void', false)
        .order('deposit_date', { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as VolunteerDepositRow[];
    },
  });

  const { data: instStock = [] } = useQuery({
    queryKey: ['inst_stock', yearId],
    enabled: Boolean(yearId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('v_institution_stock_summary')
        .select('*')
        .eq('challenge_year_id', yearId!)
        .order('product_name');
      if (error) throw error;
      return (data ?? []) as InstitutionStockSummary[];
    },
  });

  const { data: expenses = [] } = useQuery({
    queryKey: ['expenses_list', yearId],
    enabled: Boolean(yearId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('expenses')
        .select('*')
        .eq('challenge_year_id', yearId!)
        .eq('is_void', false)
        .order('expense_date', { ascending: false });
      if (error) throw error;
      return (data ?? []) as ExpenseRow[];
    },
  });

  const q = search.trim().toLowerCase();
  const inDate = (d: string) => (!dateFrom || d >= dateFrom) && (!dateTo || d <= dateTo);

  const filteredSales = useMemo(
    () =>
      sales.filter(
        (s) =>
          inDate(s.sale_date) &&
          (catFilter === 'all' || s.seller_category === catFilter) &&
          (!q || s.sale_code.toLowerCase().includes(q) || s.customer_name.toLowerCase().includes(q) || s.seller_name.toLowerCase().includes(q))
      ),
    [sales, dateFrom, dateTo, catFilter, q]
  );

  const filteredVols = useMemo(
    () =>
      volFin.filter(
        (v) =>
          (catFilter === 'all' || v.category === catFilter) &&
          (!q || v.volunteer_name.toLowerCase().includes(q) || v.volunteer_code.toLowerCase().includes(q) || (v.class_name ?? '').toLowerCase().includes(q))
      ),
    [volFin, catFilter, q]
  );

  const filteredSettlements = useMemo(
    () =>
      settlements.filter(
        (s) =>
          (catFilter === 'all' || s.category === catFilter) &&
          (!q || s.volunteer_name.toLowerCase().includes(q) || s.volunteer_code.toLowerCase().includes(q))
      ),
    [settlements, catFilter, q]
  );

  const filteredCusts = useMemo(
    () =>
      custFin.filter(
        (c) => !q || c.customer_name.toLowerCase().includes(q) || c.customer_code.toLowerCase().includes(q) || (c.customer_phone ?? '').toLowerCase().includes(q)
      ),
    [custFin, q]
  );

  const filteredPayments = useMemo(
    () =>
      payments.filter(
        (p) => inDate(p.payment_date) && (!q || p.payment_code.toLowerCase().includes(q) || p.customer.full_name.toLowerCase().includes(q) || p.sale.sale_code.toLowerCase().includes(q))
      ),
    [payments, dateFrom, dateTo, q]
  );

  const filteredDeposits = useMemo(
    () =>
      deposits.filter(
        (d) => inDate(d.deposit_date) && (catFilter === 'all' || d.year_volunteer.category === catFilter) && (!q || d.deposit_code.toLowerCase().includes(q) || d.year_volunteer.volunteer.full_name.toLowerCase().includes(q))
      ),
    [deposits, dateFrom, dateTo, catFilter, q]
  );

  const filteredExpenses = useMemo(
    () => expenses.filter((e) => inDate(e.expense_date) && (!q || e.description.toLowerCase().includes(q) || e.category.toLowerCase().includes(q))),
    [expenses, dateFrom, dateTo, q]
  );

  const contribSales = useMemo(() => filteredSales.filter((s) => Number(s.extra_contribution) > 0), [filteredSales]);

  const profitSummary = useMemo(() => {
    const stdSales = filteredSales.reduce((a, s) => a + Number(s.standard_sales_value), 0);
    const stdProfit = filteredSales.reduce((a, s) => a + Number(s.standard_profit_total), 0);
    const extra = filteredSales.reduce((a, s) => a + Number(s.extra_contribution), 0);
    const finalBills = filteredSales.reduce((a, s) => a + Number(s.final_bill_amount), 0);
    const pending = filteredSales.reduce((a, s) => a + Number(s.pending_amount), 0);
    const cashReceived = filteredPayments.reduce((a, p) => a + Number(p.amount_received), 0);
    const depTotal = filteredDeposits.reduce((a, d) => a + Number(d.amount_deposited), 0);
    const expTotal = filteredExpenses.reduce((a, e) => a + Number(e.amount), 0);
    const grossProfit = stdProfit + extra;
    const netProfit = grossProfit - expTotal;
    return { stdSales, stdProfit, extra, finalBills, pending, cashReceived, depTotal, expTotal, grossProfit, netProfit };
  }, [filteredSales, filteredPayments, filteredDeposits, filteredExpenses]);

  const rankedVolunteers = useMemo(
    () => [...filteredVols].sort((a, b) => Number(b[rankBy]) - Number(a[rankBy])),
    [filteredVols, rankBy]
  );

  const topByCategory = useMemo(() => {
    const cats: VolunteerCategory[] = ['student', 'teacher', 'committee', 'public'];
    return cats.map((cat) => {
      const winner = [...volFin]
        .filter((v) => v.category === cat && Number(v[rankBy]) > 0)
        .sort((a, b) => Number(b[rankBy]) - Number(a[rankBy]))[0];
      return { category: cat, winner };
    });
  }, [volFin, rankBy]);

  const fmtCur = (n: number) => `₹${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
  const fmtQty = (n: number) => Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 3 });

  const buildReportData = (): { title: string; headers: string[]; rows: (string | number)[][] } => {
    if (tab === 'sales') {
      return {
        title: 'Sales Report',
        headers: ['Sale ID', 'Date', 'Seller', 'Category', 'Customer', 'Product', 'Qty', 'Std Value', 'Extra', 'Final Bill', 'Paid', 'Pending'],
        rows: filteredSales.map((s) => [s.sale_code, s.sale_date, s.seller_name, s.seller_category, s.customer_name, s.product_label, s.quantity, s.standard_sales_value, s.extra_contribution, s.final_bill_amount, s.amount_paid, s.pending_amount]),
      };
    }
    if (tab === 'volunteer' || tab === 'ranking') {
      return {
        title: tab === 'ranking' ? 'Volunteer Ranking Report' : 'Volunteer-wise Report',
        headers: ['Code', 'Volunteer', 'Category', 'Issued', 'Sold', 'Returned', 'Rem Stock', 'Total Bill', 'Std Profit', 'Extra', 'Collected', 'Deposited', 'Cust Due', 'Cash Held'],
        rows: (tab === 'ranking' ? rankedVolunteers : filteredVols).map((v) => [
          v.volunteer_code, v.volunteer_name, v.category, v.qty_issued, v.qty_sold,
          Number(v.qty_returned_good) + Number(v.qty_returned_damaged), v.remaining_stock,
          v.total_bill_value, v.standard_profit_total, v.extra_contribution,
          v.total_customer_payments, v.total_deposited, v.customer_outstanding, v.cash_held_by_volunteer,
        ]),
      };
    }
    if (tab === 'settlement') {
      return {
        title: 'Final Settlement Report',
        headers: ['Code', 'Volunteer', 'Category', 'Issued', 'Sold', 'Rem Stock', 'Sales', 'Cust Due', 'Deposited', 'Cash Held', 'Status'],
        rows: filteredSettlements.map((s) => [
          s.volunteer_code, s.volunteer_name, s.category, s.qty_issued, s.qty_sold,
          s.remaining_stock, s.total_bill_value, s.customer_outstanding,
          s.total_deposited, s.cash_held_by_volunteer, s.settlement_status.toUpperCase(),
        ]),
      };
    }
    if (tab === 'category') {
      return {
        title: 'Category-wise Comparison Report',
        headers: ['Category', 'Volunteers', 'Qty Sold', 'Total Bill', 'Std Profit', 'Extra', 'Collected', 'Deposits', 'Cash Held'],
        rows: catReport.map((c) => [c.category, c.volunteer_count, c.qty_sold, c.total_bill_value, c.standard_profit_total, c.extra_contribution, c.payments_collected, c.deposits_made, c.cash_held]),
      };
    }
    if (tab === 'customer') {
      return {
        title: 'Customer Report',
        headers: ['Code', 'Customer', 'Phone', 'Place', 'Purchases', 'Qty', 'Total Bill', 'Paid', 'Outstanding'],
        rows: filteredCusts.map((c) => [c.customer_code, c.customer_name, c.customer_phone ?? '', c.customer_place ?? '', c.total_purchases, c.total_quantity, c.total_bill_value, c.total_paid, c.outstanding_balance]),
      };
    }
    if (tab === 'payment') {
      return {
        title: 'Customer Payment Report',
        headers: ['Payment ID', 'Date', 'Sale', 'Customer', 'Method', 'Channel', 'Amount'],
        rows: filteredPayments.map((p) => [p.payment_code, p.payment_date, p.sale.sale_code, p.customer.full_name, p.payment_method, p.collection_channel, p.amount_received]),
      };
    }
    if (tab === 'deposit') {
      return {
        title: 'Volunteer Deposit Report',
        headers: ['Deposit ID', 'Date', 'Volunteer', 'Category', 'Method', 'Amount', 'Received By'],
        rows: filteredDeposits.map((d) => [d.deposit_code, d.deposit_date, d.year_volunteer.volunteer.full_name, d.year_volunteer.category, d.payment_method, d.amount_deposited, d.receiver?.full_name ?? '']),
      };
    }
    if (tab === 'stock') {
      return {
        title: 'Stock Report',
        headers: ['Product', 'Pack', 'Purchased', 'Issued', 'Sold', 'Returned Good', 'Damaged/Lost', 'Inst Usable', 'With Vols'],
        rows: instStock.map((s) => [s.product_name, s.pack_size, s.purchased_qty, s.issued_qty, s.sold_qty, s.returned_good_qty, s.damaged_lost_qty, s.institution_usable_stock, s.volunteer_holding_stock]),
      };
    }
    if (tab === 'contribution') {
      return {
        title: 'Extra Contribution Report',
        headers: ['Sale ID', 'Date', 'Customer', 'Seller', 'Category', 'Extra Contribution'],
        rows: contribSales.map((s) => [s.sale_code, s.sale_date, s.customer_name, s.seller_name, s.seller_category, s.extra_contribution]),
      };
    }
    return {
      title: 'Expense & Profit Report',
      headers: ['Metric', 'Amount (INR)'],
      rows: [
        ['Total Sales Value', profitSummary.finalBills],
        ['Total Standard Profit', profitSummary.stdProfit],
        ['Total Extra Contributions', profitSummary.extra],
        ['Total Expenses', profitSummary.expTotal],
        ['Net Profit', profitSummary.netProfit],
        ['Actual Cash Received', profitSummary.cashReceived],
        ['Volunteer Deposits', profitSummary.depTotal],
        ['Customer Pending', profitSummary.pending],
      ],
    };
  };

  const handleExport = async (kind: 'xlsx' | 'pdf') => {
    setExporting(true);
    try {
      const { title, headers, rows } = buildReportData();
      const base = `TCMS_${tab}_${selectedYear?.year_name ?? 'year'}`;
      if (kind === 'xlsx') {
        await exportToExcel(base, title, headers, rows);
      } else {
        await exportToPdf(
          base,
          `${instSettings?.institution_name || 'TCMS'} — ${title}`,
          `Challenge Year: ${selectedYear?.year_name ?? ''} | Generated: ${new Date().toLocaleDateString('en-IN')}`,
          headers,
          rows
        );
      }
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">06. Reports &amp; Ranking</h1>
          <p className="text-sm text-slate-500">Complete verified analytics, Excel &amp; PDF exports ({selectedYear?.year_name})</p>
        </div>

        <div className="print:hidden flex flex-wrap gap-2">
          <button
            disabled={exporting}
            onClick={() => handleExport('xlsx')}
            className="px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <Download className="w-4 h-4" />
            Excel (.xlsx)
          </button>
          <button
            disabled={exporting}
            onClick={() => handleExport('pdf')}
            className="px-3.5 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <FileText className="w-4 h-4" />
            Download PDF
          </button>
          <button
            onClick={() => window.print()}
            className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            Print
          </button>
        </div>
      </div>

      {/* Report Tabs */}
      <div className="print:hidden bg-white rounded-2xl border border-slate-200 p-1.5 flex flex-wrap gap-1 shadow-xs">
        {REPORT_TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition ${
              tab === t.id ? 'bg-emerald-700 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Filters */}
      <div className="print:hidden bg-white rounded-2xl border border-slate-200 p-3.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, code, sale ID..." className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs" />
        </div>
        <select value={catFilter} onChange={(e) => setCatFilter(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white">
          <option value="all">All Categories</option>
          {VOLUNTEER_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
        </select>
        <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
        <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
      </div>

      {lSales || lVol ? (
        <div className="py-16 flex justify-center"><Loader2 className="w-7 h-7 animate-spin text-emerald-700" /></div>
      ) : (
        <>
          {tab === 'sales' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div className="bg-white p-3.5 rounded-2xl border border-slate-200"><p className="text-xs text-slate-500">Total Qty Sold</p><p className="text-lg font-bold">{fmtQty(filteredSales.reduce((a, s) => a + Number(s.quantity), 0))}</p></div>
                <div className="bg-white p-3.5 rounded-2xl border border-slate-200"><p className="text-xs text-slate-500">Standard Sales</p><p className="text-lg font-bold">{fmtCur(filteredSales.reduce((a, s) => a + Number(s.standard_sales_value), 0))}</p></div>
                <div className="bg-white p-3.5 rounded-2xl border border-slate-200"><p className="text-xs text-slate-500">Extra Contribution</p><p className="text-lg font-bold text-purple-700">{fmtCur(filteredSales.reduce((a, s) => a + Number(s.extra_contribution), 0))}</p></div>
                <div className="bg-emerald-50 p-3.5 rounded-2xl border border-emerald-200"><p className="text-xs text-emerald-800">Amount Received</p><p className="text-lg font-bold text-emerald-900">{fmtCur(filteredSales.reduce((a, s) => a + Number(s.amount_paid), 0))}</p></div>
                <div className="bg-amber-50 p-3.5 rounded-2xl border border-amber-200"><p className="text-xs text-amber-800">Pending</p><p className="text-lg font-bold text-amber-900">{fmtCur(filteredSales.reduce((a, s) => a + Number(s.pending_amount), 0))}</p></div>
              </div>
              <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                    <tr><th className="py-3 px-4">Sale &amp; Date</th><th className="py-3 px-4">Seller</th><th className="py-3 px-4">Customer</th><th className="py-3 px-4 text-right">Qty</th><th className="py-3 px-4 text-right">Final Bill</th><th className="py-3 px-4 text-right">Paid</th><th className="py-3 px-4 text-right">Pending</th></tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredSales.map((s) => (
                      <tr key={s.id}>
                        <td className="py-2.5 px-4 font-medium">{s.sale_code}<div className="text-[11px] text-slate-400">{s.sale_date}</div></td>
                        <td className="py-2.5 px-4">{s.seller_name} <span className="text-[11px] text-slate-400 capitalize">({s.seller_category})</span></td>
                        <td className="py-2.5 px-4">{s.customer_name}</td>
                        <td className="py-2.5 px-4 text-right">{fmtQty(s.quantity)}</td>
                        <td className="py-2.5 px-4 text-right font-semibold">{fmtCur(s.final_bill_amount)}</td>
                        <td className="py-2.5 px-4 text-right text-emerald-700">{fmtCur(s.amount_paid)}</td>
                        <td className="py-2.5 px-4 text-right text-amber-700 font-semibold">{fmtCur(s.pending_amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'volunteer' && (
            <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 uppercase text-slate-500">
                  <tr>
                    <th className="py-3 px-3">Volunteer</th><th className="py-3 px-3 text-right">Issued</th><th className="py-3 px-3 text-right">Sold</th><th className="py-3 px-3 text-right">Ret.</th><th className="py-3 px-3 text-right">Rem. Stk</th><th className="py-3 px-3 text-right">Sales</th><th className="py-3 px-3 text-right">Std Profit</th><th className="py-3 px-3 text-right">Extra</th><th className="py-3 px-3 text-right">Collected</th><th className="py-3 px-3 text-right">Deposited</th><th className="py-3 px-3 text-right">Cust. Due</th><th className="py-3 px-3 text-right">Cash Held</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredVols.map((v) => (
                    <tr key={v.year_volunteer_id}>
                      <td className="py-2.5 px-3"><div className="font-semibold">{v.volunteer_name}</div><div className="text-[11px] text-slate-400 capitalize">{v.volunteer_code} • {v.category}</div></td>
                      <td className="py-2.5 px-3 text-right">{fmtQty(v.qty_issued)}</td>
                      <td className="py-2.5 px-3 text-right font-semibold text-emerald-700">{fmtQty(v.qty_sold)}</td>
                      <td className="py-2.5 px-3 text-right">{fmtQty(Number(v.qty_returned_good) + Number(v.qty_returned_damaged))}</td>
                      <td className="py-2.5 px-3 text-right font-semibold text-amber-800">{fmtQty(v.remaining_stock)}</td>
                      <td className="py-2.5 px-3 text-right font-semibold">{fmtCur(v.total_bill_value)}</td>
                      <td className="py-2.5 px-3 text-right">{fmtCur(v.standard_profit_total)}</td>
                      <td className="py-2.5 px-3 text-right text-purple-700">{fmtCur(v.extra_contribution)}</td>
                      <td className="py-2.5 px-3 text-right">{fmtCur(v.total_customer_payments)}</td>
                      <td className="py-2.5 px-3 text-right text-emerald-700 font-semibold">{fmtCur(v.total_deposited)}</td>
                      <td className="py-2.5 px-3 text-right text-amber-700">{fmtCur(v.customer_outstanding)}</td>
                      <td className="py-2.5 px-3 text-right font-bold text-blue-900 bg-blue-50/40">{fmtCur(v.cash_held_by_volunteer)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'category' && (
            <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                  <tr><th className="py-3 px-4">Category</th><th className="py-3 px-4 text-right">Volunteers</th><th className="py-3 px-4 text-right">Qty Sold</th><th className="py-3 px-4 text-right">Sales Value</th><th className="py-3 px-4 text-right">Std Profit</th><th className="py-3 px-4 text-right">Extra</th><th className="py-3 px-4 text-right">Collected</th><th className="py-3 px-4 text-right">Deposited</th><th className="py-3 px-4 text-right">Cash Held</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {catReport.map((c) => (
                    <tr key={c.category}>
                      <td className="py-3 px-4 font-bold capitalize">{c.category}</td>
                      <td className="py-3 px-4 text-right">{c.volunteer_count}</td>
                      <td className="py-3 px-4 text-right font-semibold">{fmtQty(c.qty_sold)}</td>
                      <td className="py-3 px-4 text-right font-bold">{fmtCur(c.total_bill_value)}</td>
                      <td className="py-3 px-4 text-right text-emerald-700">{fmtCur(c.standard_profit_total)}</td>
                      <td className="py-3 px-4 text-right text-purple-700">{fmtCur(c.extra_contribution)}</td>
                      <td className="py-3 px-4 text-right">{fmtCur(c.payments_collected)}</td>
                      <td className="py-3 px-4 text-right text-emerald-800 font-semibold">{fmtCur(c.deposits_made)}</td>
                      <td className="py-3 px-4 text-right text-blue-800 font-semibold">{fmtCur(c.cash_held)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'customer' && (
            <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                  <tr><th className="py-3 px-4">Customer</th><th className="py-3 px-4">Phone / Place</th><th className="py-3 px-4 text-right">Bills</th><th className="py-3 px-4 text-right">Qty</th><th className="py-3 px-4 text-right">Total Bill</th><th className="py-3 px-4 text-right">Paid</th><th className="py-3 px-4 text-right">Outstanding</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredCusts.map((c) => (
                    <tr key={c.customer_id}>
                      <td className="py-2.5 px-4 font-semibold">{c.customer_name}<div className="text-xs text-slate-400">{c.customer_code}</div></td>
                      <td className="py-2.5 px-4 text-xs text-slate-600">{c.customer_phone || '—'}<div>{c.customer_place || ''}</div></td>
                      <td className="py-2.5 px-4 text-right">{c.total_purchases}</td>
                      <td className="py-2.5 px-4 text-right">{fmtQty(c.total_quantity)}</td>
                      <td className="py-2.5 px-4 text-right font-semibold">{fmtCur(c.total_bill_value)}</td>
                      <td className="py-2.5 px-4 text-right text-emerald-700">{fmtCur(c.total_paid)}</td>
                      <td className="py-2.5 px-4 text-right text-amber-700 font-bold">{fmtCur(c.outstanding_balance)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'payment' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {(['cash', 'upi', 'bank', 'other'] as const).map((m) => (
                  <div key={m} className="bg-white p-3.5 rounded-2xl border border-slate-200">
                    <p className="text-xs text-slate-500 uppercase">{m} Collections</p>
                    <p className="text-lg font-bold text-emerald-800">{fmtCur(filteredPayments.filter((p) => p.payment_method === m).reduce((a, p) => a + Number(p.amount_received), 0))}</p>
                  </div>
                ))}
              </div>
              <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                    <tr><th className="py-3 px-4">ID &amp; Date</th><th className="py-3 px-4">Customer &amp; Sale</th><th className="py-3 px-4">Method / Channel</th><th className="py-3 px-4 text-right">Amount</th></tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredPayments.map((p) => (
                      <tr key={p.id}>
                        <td className="py-2.5 px-4 font-semibold">{p.payment_code}<div className="text-xs text-slate-400">{p.payment_date}</div></td>
                        <td className="py-2.5 px-4">{p.customer.full_name} <span className="text-xs text-slate-400">({p.sale.sale_code})</span></td>
                        <td className="py-2.5 px-4 text-xs uppercase">{p.payment_method} • {p.collection_channel === 'institution_direct' ? 'Direct' : 'Volunteer'}</td>
                        <td className="py-2.5 px-4 text-right font-bold text-emerald-800">{fmtCur(p.amount_received)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'deposit' && (
            <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                  <tr><th className="py-3 px-4">Deposit ID &amp; Date</th><th className="py-3 px-4">Volunteer</th><th className="py-3 px-4">Method &amp; Received By</th><th className="py-3 px-4 text-right">Amount</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredDeposits.map((d) => (
                    <tr key={d.id}>
                      <td className="py-2.5 px-4 font-semibold">{d.deposit_code}<div className="text-xs text-slate-400">{d.deposit_date}</div></td>
                      <td className="py-2.5 px-4">{d.year_volunteer.volunteer.full_name} <span className="text-xs text-slate-400 capitalize">({d.year_volunteer.category})</span></td>
                      <td className="py-2.5 px-4 text-xs uppercase">{d.payment_method} • {d.receiver?.full_name || 'Admin'}</td>
                      <td className="py-2.5 px-4 text-right font-bold text-emerald-800">{fmtCur(d.amount_deposited)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'stock' && (
            <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                  <tr><th className="py-3 px-4">Product</th><th className="py-3 px-4 text-right">Purchased</th><th className="py-3 px-4 text-right">Issued</th><th className="py-3 px-4 text-right">Sold</th><th className="py-3 px-4 text-right">Returned (Good)</th><th className="py-3 px-4 text-right">Damaged / Adj</th><th className="py-3 px-4 text-right">Closing Inst.</th><th className="py-3 px-4 text-right">Vol. Balance</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {instStock.map((s) => (
                    <tr key={s.product_id}>
                      <td className="py-3 px-4 font-semibold">{s.product_name} ({s.pack_size})</td>
                      <td className="py-3 px-4 text-right">{fmtQty(s.purchased_qty)}</td>
                      <td className="py-3 px-4 text-right">{fmtQty(s.issued_qty)}</td>
                      <td className="py-3 px-4 text-right text-emerald-700 font-semibold">{fmtQty(s.sold_qty)}</td>
                      <td className="py-3 px-4 text-right">{fmtQty(s.returned_good_qty)}</td>
                      <td className="py-3 px-4 text-right text-red-600">{fmtQty(s.damaged_lost_qty)}</td>
                      <td className="py-3 px-4 text-right font-bold text-emerald-900 bg-emerald-50/40">{fmtQty(s.institution_usable_stock)}</td>
                      <td className="py-3 px-4 text-right font-semibold text-amber-800">{fmtQty(s.volunteer_holding_stock)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'contribution' && (
            <div className="space-y-4">
              <div className="bg-purple-50 border border-purple-200 rounded-2xl p-4 flex justify-between items-center">
                <span className="text-sm font-semibold text-purple-900">Total Explicitly Recorded Extra Contributions</span>
                <span className="text-2xl font-bold text-purple-900">{fmtCur(contribSales.reduce((a, s) => a + Number(s.extra_contribution), 0))}</span>
              </div>
              <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                    <tr><th className="py-3 px-4">Sale &amp; Date</th><th className="py-3 px-4">Customer</th><th className="py-3 px-4">Volunteer &amp; Category</th><th className="py-3 px-4 text-right">Extra Contribution</th></tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {contribSales.map((s) => (
                      <tr key={s.id}>
                        <td className="py-2.5 px-4 font-semibold">{s.sale_code} <span className="text-xs text-slate-400">({s.sale_date})</span></td>
                        <td className="py-2.5 px-4">{s.customer_name}</td>
                        <td className="py-2.5 px-4">{s.seller_name} <span className="text-xs text-slate-400 capitalize">({s.seller_category})</span></td>
                        <td className="py-2.5 px-4 text-right font-bold text-purple-800">{fmtCur(s.extra_contribution)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'profit' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                <h2 className="font-bold text-slate-900 flex items-center gap-2"><TrendingUp className="w-4 h-4 text-emerald-700" /> Verified Profit Statement</h2>
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between py-1.5 border-b border-slate-100"><span className="text-slate-600">Standard Sales Revenue</span><span className="font-semibold">{fmtCur(profitSummary.stdSales)}</span></div>
                  <div className="flex justify-between py-1.5 border-b border-slate-100"><span className="text-slate-600">Standard Profit Earned</span><span className="font-bold text-emerald-700">{fmtCur(profitSummary.stdProfit)}</span></div>
                  <div className="flex justify-between py-1.5 border-b border-slate-100"><span className="text-slate-600">+ Extra Contributions</span><span className="font-bold text-purple-700">{fmtCur(profitSummary.extra)}</span></div>
                  <div className="flex justify-between py-1.5 border-b border-slate-100 bg-slate-50 px-2 rounded"><span className="font-semibold">Total Profit Before Expenses</span><span className="font-bold">{fmtCur(profitSummary.grossProfit)}</span></div>
                  <div className="flex justify-between py-1.5 border-b border-slate-100"><span className="text-red-700">− Expenses</span><span className="font-bold text-red-700">{fmtCur(profitSummary.expTotal)}</span></div>
                  <div className="flex justify-between py-3 px-3 rounded-xl bg-emerald-900 text-white text-base font-bold"><span>NET CHALLENGE PROFIT</span><span>{fmtCur(profitSummary.netProfit)}</span></div>
                </div>
              </div>
              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                <h2 className="font-bold text-slate-900">Cash Flow vs Sales Distinction</h2>
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between py-1.5 border-b border-slate-100"><span className="text-slate-600">Final Billed Sales Value</span><span className="font-semibold">{fmtCur(profitSummary.finalBills)}</span></div>
                  <div className="flex justify-between py-1.5 border-b border-slate-100"><span className="text-slate-600">Actual Customer Cash Received</span><span className="font-bold text-emerald-700">{fmtCur(profitSummary.cashReceived)}</span></div>
                  <div className="flex justify-between py-1.5 border-b border-slate-100"><span className="text-slate-600">Customer Outstanding Dues</span><span className="font-bold text-amber-700">{fmtCur(profitSummary.pending)}</span></div>
                  <div className="flex justify-between py-1.5 border-b border-slate-100"><span className="text-slate-600">Volunteer Deposits Handed to Institution</span><span className="font-bold text-blue-700">{fmtCur(profitSummary.depTotal)}</span></div>
                </div>
              </div>
            </div>
          )}

          {tab === 'settlement' && (
            <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 uppercase text-slate-500">
                  <tr>
                    <th className="py-3 px-3">Volunteer</th><th className="py-3 px-3 text-right">Issued</th><th className="py-3 px-3 text-right">Sold</th><th className="py-3 px-3 text-right">Rem. Stock</th><th className="py-3 px-3 text-right">Sales</th><th className="py-3 px-3 text-right">Cust. Due</th><th className="py-3 px-3 text-right">Deposited</th><th className="py-3 px-3 text-right">Cash Held</th><th className="py-3 px-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredSettlements.map((s) => (
                    <tr key={s.year_volunteer_id}>
                      <td className="py-2.5 px-3 font-semibold">{s.volunteer_name}<div className="text-[11px] text-slate-400 capitalize">{s.volunteer_code} • {s.category}</div></td>
                      <td className="py-2.5 px-3 text-right">{fmtQty(s.qty_issued)}</td>
                      <td className="py-2.5 px-3 text-right text-emerald-700 font-semibold">{fmtQty(s.qty_sold)}</td>
                      <td className="py-2.5 px-3 text-right font-bold">{fmtQty(s.remaining_stock)}</td>
                      <td className="py-2.5 px-3 text-right">{fmtCur(s.total_bill_value)}</td>
                      <td className="py-2.5 px-3 text-right text-amber-700">{fmtCur(s.customer_outstanding)}</td>
                      <td className="py-2.5 px-3 text-right text-emerald-700 font-semibold">{fmtCur(s.total_deposited)}</td>
                      <td className="py-2.5 px-3 text-right font-bold text-blue-900">{fmtCur(s.cash_held_by_volunteer)}</td>
                      <td className="py-2.5 px-3">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${s.settlement_status === 'completed' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                          {s.settlement_status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'ranking' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200">
                <span className="font-bold text-sm text-slate-900 flex items-center gap-2"><Trophy className="w-4 h-4 text-amber-500" /> Leaderboard Ranking Criteria</span>
                <div className="flex gap-1.5">
                  {[
                    { id: 'total_bill_value', label: 'Total Sales (₹)' },
                    { id: 'qty_sold', label: 'Quantity Sold' },
                    { id: 'extra_contribution', label: 'Extra Contribution' },
                  ].map((opt) => (
                    <button key={opt.id} onClick={() => setRankBy(opt.id as typeof rankBy)} className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${rankBy === opt.id ? 'bg-emerald-700 text-white' : 'bg-slate-100 text-slate-600'}`}>
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {topByCategory.map(({ category, winner }) => (
                  <div key={category} className="bg-gradient-to-br from-amber-50 to-white rounded-2xl border border-amber-200 p-4">
                    <p className="text-xs font-bold uppercase text-amber-800">Top {category}</p>
                    <p className="font-bold text-slate-900 text-base mt-1 truncate">{winner ? winner.volunteer_name : 'No sales yet'}</p>
                    {winner && <p className="text-xs text-slate-600 mt-0.5">{fmtQty(winner.qty_sold)} qty • {fmtCur(winner.total_bill_value)}</p>}
                  </div>
                ))}
              </div>
              <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                    <tr><th className="py-3 px-4">Rank</th><th className="py-3 px-4">Volunteer</th><th className="py-3 px-4">Category</th><th className="py-3 px-4 text-right">Qty Sold</th><th className="py-3 px-4 text-right">Total Sales</th><th className="py-3 px-4 text-right">Extra Contribution</th></tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {rankedVolunteers.map((v, idx) => (
                      <tr key={v.year_volunteer_id} className={idx < 3 ? 'bg-amber-50/30' : ''}>
                        <td className="py-3 px-4 font-bold">#{idx + 1}</td>
                        <td className="py-3 px-4 font-semibold">{v.volunteer_name}<div className="text-xs text-slate-400">{v.class_name || v.volunteer_code}</div></td>
                        <td className="py-3 px-4 capitalize text-xs font-semibold text-slate-600">{v.category}</td>
                        <td className="py-3 px-4 text-right font-semibold">{fmtQty(v.qty_sold)}</td>
                        <td className="py-3 px-4 text-right font-bold text-emerald-800">{fmtCur(v.total_bill_value)}</td>
                        <td className="py-3 px-4 text-right font-semibold text-purple-700">{fmtCur(v.extra_contribution)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}