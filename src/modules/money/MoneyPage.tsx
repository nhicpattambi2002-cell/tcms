import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  IndianRupee,
  Receipt,
  Search,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Trash2,
  X,
  Plus,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useYear } from '../../context/YearContext';
import { useCustomerPlaceMap } from '../../utils/buyerPlace';

/* eslint-disable @typescript-eslint/no-explicit-any */

export function MoneyPage() {
  const { getPlace, formatBuyer } = useCustomerPlaceMap();
  const qc = useQueryClient();
  const { selectedYear, isReadOnlyYear } = useYear();

  const [tab, setTab] = useState<'pending' | 'delivery' | 'expenses'>('pending');
  const [search, setSearch] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [optimisticDelivered, setOptimisticDelivered] = useState<Record<string, boolean>>({});

  const { data: dbDelivered = {} } = useQuery({
    queryKey: ['delivered_sales', selectedYear?.id],
    enabled: Boolean(selectedYear?.id),
    queryFn: async () => {
      try {
        const raw = localStorage.getItem('tcms_delivered_sales_v1');
        if (raw) {
          const parsed = JSON.parse(raw) as Record<string, boolean>;
          const localIds = Object.keys(parsed).filter((k) => parsed[k]);
          if (localIds.length > 0) {
            const { error: syncErr } = await supabase
              .from('sales')
              .update({ is_delivered: true })
              .in('id', localIds);
            if (!syncErr) {
              localStorage.removeItem('tcms_delivered_sales_v1');
            }
          }
        }
      } catch {
        // ignore localStorage sync errors
      }
      const { data, error } = await supabase
        .from('sales')
        .select('id')
        .eq('challenge_year_id', selectedYear!.id)
        .eq('is_delivered', true);
      if (error) throw error;
      const map: Record<string, boolean> = {};
      for (const row of (data ?? []) as any[]) {
        map[String(row.id)] = true;
      }
      return map;
    },
  });

  const deliveredIds: Record<string, boolean> = { ...dbDelivered, ...optimisticDelivered };

  const [optimisticQty, setOptimisticQty] = useState<Record<string, number>>({});
  const { data: dbDeliveredQty = {} } = useQuery<Record<string, number>>({
    queryKey: ['sales_delivered_qty_v1'],
    queryFn: async () => {
      const { data } = await supabase.from('sales').select('id, delivered_qty');
      const map: Record<string, number> = {};
      for (const r of (data || []) as any[]) {
        if (r.delivered_qty != null && Number(r.delivered_qty) > 0) {
          map[String(r.id)] = Number(r.delivered_qty);
        }
      }
      return map;
    },
  });

  const getTotalPkts = (s: any) => {
    const is500 = /500|half/i.test(String(s.product_name || ''));
    const qty = Number(s.quantity ?? 0);
    return is500 ? Math.round(qty * 2) : qty;
  };

  const getDeliveredPkts = (s: any) => {
    const id = String(s.id);
    const total = getTotalPkts(s);
    if (optimisticQty[id] !== undefined) return Math.min(total, Math.max(0, optimisticQty[id]));
    if (dbDeliveredQty[id] !== undefined && dbDeliveredQty[id] > 0) return Math.min(total, dbDeliveredQty[id]);
    return deliveredIds[id] ? total : 0;
  };

  const handleDeliveryClick = async (s: any) => {
    const id = String(s.id);
    const is500 = /500|half/i.test(String(s.product_name || ''));
    const total = getTotalPkts(s);
    const current = getDeliveredPkts(s);
    let nextPkts = current >= total ? 0 : total;

    if (total > 1) {
      const unit = is500 ? 'packets (500g)' : 'KG';
      const input = window.prompt(
        `${s.buyer_name || formatBuyer(s, 'Customer')} - Total: ${total} ${unit}\nEthra ${unit} delivery aayi? (0 to ${total})`,
        String(current >= total ? total : total)
      );
      if (input === null) return;
      const parsed = Number(input);
      if (Number.isNaN(parsed) || parsed < 0) return;
      nextPkts = Math.min(total, Math.round(parsed));
    }

    const isFull = nextPkts >= total && total > 0;
    setOptimisticQty((prev) => ({ ...prev, [id]: nextPkts }));
    setOptimisticDelivered((prev) => ({ ...prev, [id]: isFull }));
    const { error } = await supabase
      .from('sales')
      .update({ delivered_qty: nextPkts, is_delivered: isFull })
      .eq('id', id);
    if (error) {
      alert('Delivery save error: ' + error.message);
    }
  };

  

  // Quick Collect Modal state
  const [collectTarget, setCollectTarget] = useState<any | null>(null);
  const [payDate, setPayDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('cash');
  const [payRef, setPayRef] = useState('');

  // Expense Form state
  const [expDate, setExpDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [expCategory, setExpCategory] = useState('Transport');
  const [expDesc, setExpDesc] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expMethod, setExpMethod] = useState('cash');

  const { data: activeSales = [], isLoading: salesLoading } = useQuery({
    queryKey: ['sales_summary_v2', selectedYear?.id],
    enabled: Boolean(selectedYear?.id),
    queryFn: async () => {
      const [{ data, error }, { data: rawSales }] = await Promise.all([
        supabase
          .from('v_sales_summary')
          .select('*')
          .eq('challenge_year_id', selectedYear!.id)
          .eq('status', 'active')
          .order('sale_date', { ascending: false }),
        supabase
          .from('sales')
          .select('id, sale_code, year_volunteer:year_volunteers(volunteer:volunteers(full_name)), customer:customers(full_name), sale_items(quantity, product:products(name, pack_size, unit))')
          .eq('challenge_year_id', selectedYear!.id),
      ]);
      if (error) throw error;

      const byId = new Map<string, any>();
      const byCode = new Map<string, any>();
      for (const rs of (rawSales ?? []) as any[]) {
        if (rs.id) byId.set(String(rs.id), rs);
        if (rs.sale_code) byCode.set(String(rs.sale_code), rs);
      }

      return ((data ?? []) as any[]).map((row) => {
        const match =
          byId.get(String(row.id ?? row.sale_id ?? '')) ||
          byCode.get(String(row.sale_code ?? '')) ||
          {};
        return {
          ...row,
          volunteer_name:
            row.volunteer_name ||
            row.seller_name ||
            match.year_volunteer?.volunteer?.full_name ||
            '',
          product_name:
            row.product_name ||
            match.sale_items?.[0]?.product?.name ||
            match.sale_items?.[0]?.product?.pack_size ||
            '',
          customer_name:
            row.customer_name ||
            match.customer?.full_name ||
            'Walk-in Customer',
        };
      });
    },
  });

  const { data: payments = [] } = useQuery({
    queryKey: ['payments', selectedYear?.id],
    enabled: Boolean(selectedYear?.id),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('payments')
        .select(
          '*, sale:sales(sale_code, final_bill_amount), customer:customers(full_name), year_volunteer:year_volunteers(volunteer:volunteers(full_name))'
        )
        .eq('challenge_year_id', selectedYear!.id)
        .eq('is_void', false).order('payment_date', { ascending: false })
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data ?? []) as any[];
    },
  });

  const { data: expenses = [] } = useQuery({
    queryKey: ['expenses', selectedYear?.id],
    enabled: Boolean(selectedYear?.id),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('expenses')
        .select('*')
        .eq('challenge_year_id', selectedYear!.id)
        .eq('is_void', false).order('expense_date', { ascending: false })
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data ?? []) as any[];
    },
  });

  const collectMutation = useMutation({
    mutationFn: async () => {
      if (!collectTarget) throw new Error('No sale selected');
      const amt = Number(payAmount);
      if (!amt || amt <= 0) throw new Error('Enter a valid amount');
      const { error } = await supabase.rpc('record_customer_payment', {
        p_sale_id: collectTarget.id,
        p_payment_date: payDate,
        p_amount_received: amt,
        p_payment_method: payMethod,
        p_collection_channel: 'institution',
        p_transaction_ref: payRef.trim() || null,
      });
      if (error) throw error;
    },
    onSuccess: async () => {
      setMsg('Payment collected & updated!');
      setErr(null);
      setCollectTarget(null);
      setPayAmount('');
      setPayRef('');
      qc.invalidateQueries();
    },
    onError: (e: Error) => {
      setErr(e.message);
      setMsg(null);
    },
  });

  const expenseMutation = useMutation({
    mutationFn: async () => {
      if (!selectedYear?.id) throw new Error('No active year');
      const amt = Number(expAmount);
      if (!amt || amt <= 0) throw new Error('Enter a valid expense amount');
      if (!expDesc.trim()) throw new Error('Enter expense description');
      const { error } = await supabase.rpc('record_expense', {
        p_challenge_year_id: selectedYear.id,
        p_expense_date: expDate,
        p_category: expCategory,
        p_description: expDesc.trim(),
        p_amount: amt,
        p_payment_method: expMethod,
      });
      if (error) throw error;
    },
    onSuccess: async () => {
      setMsg('Expense recorded!');
      setErr(null);
      setExpDesc('');
      setExpAmount('');
      qc.invalidateQueries();
    },
    onError: (e: Error) => {
      setErr(e.message);
      setMsg(null);
    },
  });

  const voidPaymentMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.rpc('void_customer_payment', {
        p_payment_id: id,
        p_reason: 'Voided by admin',
      });
      if (error) throw error;
    },
    onSuccess: async () => {
      setMsg('Payment voided.');
      qc.invalidateQueries();
    },
    onError: (e: Error) => setErr(e.message),
  });

  const voidExpenseMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.rpc('void_expense', {
        p_expense_id: id,
        p_reason: 'Voided by admin',
      });
      if (error) throw error;
    },
    onSuccess: async () => {
      setMsg('Expense removed.');
      qc.invalidateQueries();
    },
    onError: (e: Error) => setErr(e.message),
  });

  const pendingSales = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activeSales
      .filter((s) => Number(s.balance_due ?? s.pending_amount ?? 0) > 0)
      .filter((s) => {
        if (!q) return true;
        return [s.volunteer_name, s.customer_name, getPlace(s), s.sale_code, s.product_name]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(q));
      });
  }, [activeSales, search]);

  const totalCollected = useMemo(
    () => activeSales.reduce((acc, s) => acc + Number(s.amount_paid ?? s.total_paid ?? 0), 0),
    [activeSales]
  );
  const totalPending = useMemo(
    () => activeSales.reduce((acc, s) => acc + Number(s.balance_due ?? s.pending_amount ?? 0), 0),
    [activeSales]
  );
  const activeExpenses = useMemo(() => expenses.filter((e) => e.status !== 'voided'), [expenses]);
  const totalExpenses = useMemo(
    () => activeExpenses.reduce((acc, e) => acc + Number(e.amount ?? 0), 0),
    [activeExpenses]
  );

  const fmtCur = (n: number) => `₹${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-extrabold text-[#1e2952]">Transactions &amp; Credit Collection</h1>
        <p className="text-xs text-slate-500">Track pending credit sales and expenses easily</p>
      </div>

      {/* 3 Simple KPI Cards */}
      <div className="grid grid-cols-3 gap-2.5">
        <div className="bg-emerald-50/70 rounded-2xl p-3.5 border border-emerald-200">
          <p className="text-[11px] font-semibold text-emerald-800">Total Collected</p>
          <p className="text-xl font-black text-emerald-700 mt-0.5">{fmtCur(totalCollected)}</p>
        </div>
        <div className="bg-amber-50/70 rounded-2xl p-3.5 border border-amber-200">
          <p className="text-[11px] font-semibold text-amber-800">Credit / Pending</p>
          <p className="text-xl font-black text-amber-700 mt-0.5">{fmtCur(totalPending)}</p>
        </div>
        <div className="bg-white rounded-2xl p-3.5 border border-slate-200">
          <p className="text-[11px] font-semibold text-slate-500">Expenses</p>
          <p className="text-xl font-black text-red-600 mt-0.5">{fmtCur(totalExpenses)}</p>
        </div>
      </div>

      {/* 2 Simple Tabs */}
      <div className="inline-flex bg-white p-1 rounded-full border border-sky-200 shadow-2xs">
        <button
          onClick={() => setTab('pending')}
          className={`px-4 py-2 rounded-full text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
            tab === 'pending' ? 'bg-emerald-700 text-white' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <IndianRupee className="w-3.5 h-3.5" />
          Credit / Pending ({pendingSales.length})
        </button>
        <button
          onClick={() => setTab('delivery')}
          className={`px-4 py-2 rounded-full text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
            tab === 'delivery' ? 'bg-emerald-700 text-white' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <span>🚚</span>
          Delivery ({activeSales.length})
        </button>
        <button
          onClick={() => setTab('expenses')}
          className={`px-4 py-2 rounded-full text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
            tab === 'expenses' ? 'bg-emerald-700 text-white' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Receipt className="w-3.5 h-3.5" />
          Expenses ({activeExpenses.length})
        </button>
      </div>

      {msg && (
        <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" /> {msg}
        </div>
      )}
      {err && (
        <div className="p-3 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" /> {err}
        </div>
      )}

      {tab === 'pending' ? (
        <div className="space-y-4">
          {/* Pending Credit Sales List */}
          <div className="bg-white rounded-[24px] border border-sky-100 p-4 space-y-3 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-extrabold text-[#1e2952]">Pending Credit Sales</h2>
              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search C/O seller or buyer..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-sky-400"
                />
              </div>
            </div>

            {salesLoading ? (
              <div className="py-10 flex justify-center">
                <Loader2 className="w-6 h-6 animate-spin text-sky-600" />
              </div>
            ) : pendingSales.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400">
                No pending credit sales! All sales are fully paid.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-[10px] uppercase text-slate-500">
                    <tr>
                      <th className="py-2.5 px-3">Date / Code</th>
                      <th className="py-2.5 px-3">C/O Seller</th>
                      <th className="py-2.5 px-3">Buyer</th>
                      <th className="py-2.5 px-3">Item</th>
                      <th className="py-2.5 px-3 text-right">Bill</th>
                      <th className="py-2.5 px-3 text-right">Paid</th>
                      <th className="py-2.5 px-3 text-right">Pending</th>
                      <th className="py-2.5 px-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {pendingSales.map((s) => {
                      const pending = Number(s.balance_due ?? s.pending_amount ?? 0);
                      return (
                        <tr key={s.id}>
                          <td className="py-2.5 px-3">
                            <p className="font-bold text-slate-800">{s.sale_date}</p>
                            <p className="text-[10px] text-slate-400">{s.sale_code}</p>
                          </td>
                          <td className="py-2.5 px-3 font-bold text-slate-900">{s.volunteer_name}</td>
                          <td className="py-2.5 px-3 text-slate-600">
                            <p className="font-medium text-slate-700">{s.customer_name || 'Walk-in'}</p>
                            {getPlace(s) && <p className="text-[10px] text-slate-400">{getPlace(s)}</p>}
                          </td>
                          <td className="py-2.5 px-3">
                            {s.product_name || s.product_label} × <strong>{s.packet_quantity ?? s.quantity}</strong> <span className="text-slate-400 text-[11px]">({s.quantity} kg)</span>
                          </td>
                          <td className="py-2.5 px-3 text-right font-semibold">
                            {fmtCur(s.final_bill_amount ?? s.total_bill_value ?? 0)}
                          </td>
                          <td className="py-2.5 px-3 text-right text-emerald-700 font-semibold">
                            {fmtCur(s.amount_paid ?? s.total_paid ?? 0)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-extrabold text-amber-700">
                            {fmtCur(pending)}
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            {!isReadOnlyYear && (
                              <button
                                onClick={() => {
                                  setCollectTarget(s);
                                  setPayAmount(String(pending));
                                  setPayMethod('cash');
                                  setPayRef('');
                                  setErr(null);
                                }}
                                className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer"
                              >
                                Collect
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Recent Payment History */}
          {payments.length > 0 && (
            <div className="bg-white rounded-[24px] border border-sky-100 p-4 space-y-2.5 shadow-xs">
              <h2 className="text-sm font-extrabold text-[#1e2952]">Recent Payment History</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-[10px] uppercase text-slate-500">
                    <tr>
                      <th className="py-2 px-3">Date</th>
                      <th className="py-2 px-3">Sale / C/O</th>
                      <th className="py-2 px-3">Buyer</th>
                      <th className="py-2 px-3">Method</th>
                      <th className="py-2 px-3 text-right">Amount</th>
                      <th className="py-2 px-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {payments.slice(0, 20).map((p) => (
                      <tr key={p.id} className={p.status === 'voided' ? 'opacity-40 line-through' : ''}>
                        <td className="py-2 px-3 font-medium">{p.payment_date}</td>
                        <td className="py-2 px-3">
                          <span className="font-bold">{p.year_volunteer?.volunteer?.full_name || '—'}</span>
                          <span className="text-[10px] text-slate-400 ml-1.5">{p.sale?.sale_code}</span>
                        </td>
                        <td className="py-2 px-3 text-slate-600">{p.customer?.full_name || 'Walk-in'}</td>
                        <td className="py-2 px-3 uppercase text-[10px] font-bold text-slate-500">{p.payment_method}</td>
                        <td className="py-2 px-3 text-right font-extrabold text-emerald-700">
                          {fmtCur(p.amount_received)}
                        </td>
                        <td className="py-2 px-3 text-right">
                          {p.status !== 'voided' && !isReadOnlyYear && (
                            <button
                              onClick={() => {
                                if (confirm('Void this payment?')) voidPaymentMutation.mutate(p.id);
                              }}
                              className="p-1 text-red-500 hover:bg-red-50 rounded-lg cursor-pointer"
                              title="Void Payment"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      ) : tab === 'delivery' ? (
        /* Delivery Tab */
        <div className="bg-white rounded-[24px] border border-sky-100 p-4 space-y-3 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-extrabold text-[#1e2952]">Delivery Tracking</h2>
                            <p className="text-[11px] text-slate-500">
                Delivered: <strong className="text-emerald-700">{activeSales.filter((s: any) => deliveredIds[String(s.id)]).length}</strong> • Pending: <strong className="text-amber-700">{activeSales.filter((s: any) => !deliveredIds[String(s.id)]).length}</strong>
              </p>
              {(() => {
                const is500 = (s: any) => /500|half/i.test(String(s.product_name || ''));
                const isDonation = (s: any) => /donat/i.test(String(s.product_name || ''));
                let del1kg = 0, pen1kg = 0, del500 = 0, pen500 = 0;
                for (const s of activeSales as any[]) {
                  if (isDonation(s)) continue;
                  const qty = Number(s.quantity ?? 0);
                  const del = getDeliveredPkts(s);
                  if (is500(s)) {
                    const pkts = Math.round(qty * 2);
                    del500 += del;
                    pen500 += Math.max(0, pkts - del);
                  } else {
                    del1kg += del;
                    pen1kg += Math.max(0, qty - del);
                  }
                }
                return (
                  <div className="flex flex-wrap gap-1.5 mt-1.5">
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                      1 KG: {del1kg} Delivered • {pen1kg} Pending
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-50 text-sky-800 border border-sky-200">
                      500g: {del500} Delivered • {pen500} Pending
                    </span>
                  </div>
                );
              })()}
            </div>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search buyer, product or C/O..."
              className="w-full sm:w-64 px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-sky-400"
            />
          </div>

          {activeSales.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400">No sales recorded yet.</div>
          ) : (
            <div className="divide-y divide-slate-100">
              {activeSales
                .filter((s: any) => {
                  const q = search.trim().toLowerCase();
                  if (!q) return true;
                  return (
                    String(s.customer_name || '').toLowerCase().includes(q) || getPlace(s).toLowerCase().includes(q) ||
                    String(s.volunteer_name || '').toLowerCase().includes(q) ||
                    String(s.product_name || '').toLowerCase().includes(q)
                  );
                })
                .map((s: any) => {
                  const isDelivered = Boolean(deliveredIds[String(s.id)]);
                  return (
                    <div
                      key={s.id}
                      className={`py-3 flex items-center justify-between gap-3 ${isDelivered ? 'opacity-75' : ''}`}
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-xs sm:text-sm text-slate-900 truncate">
                          {s.customer_name || 'Walk-in Customer'}{getPlace(s) && <span className="ml-1.5 text-[11px] font-normal text-slate-500">({getPlace(s)})</span>}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {s.product_name || s.product_label || 'Product'} × {s.packet_quantity ?? s.quantity} ({s.quantity} kg) • C/O {s.volunteer_name || '—'} • {s.sale_date}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeliveryClick(s)}
                        className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-bold cursor-pointer transition-colors ${
                          isDelivered
                            ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                            : 'bg-sky-600 hover:bg-sky-700 text-white'
                        }`}
                      >
                        {isDelivered ? '✓ Delivered' : 'Mark Delivered'}
                      </button>
                    </div>
                  );
                })}
            </div>
          )}
        </div>
      ) : (
        /* Expenses Tab */
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
          {!isReadOnlyYear && (
            <div className="bg-white rounded-[24px] border border-sky-100 p-4 space-y-3 shadow-xs">
              <h2 className="text-sm font-extrabold text-[#1e2952] flex items-center gap-1.5">
                <Plus className="w-4 h-4 text-sky-600" /> Add Expense
              </h2>
              <div className="space-y-2.5 text-xs">
                <div>
                  <label className="block font-bold text-slate-600 mb-1">Date</label>
                  <input
                    type="date"
                    value={expDate}
                    onChange={(e) => setExpDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-600 mb-1">Category</label>
                  <select
                    value={expCategory}
                    onChange={(e) => setExpCategory(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200"
                  >
                    <option value="Transport">Transport</option>
                    <option value="Packing">Packing / Covers</option>
                    <option value="Printing">Printing / Posters</option>
                    <option value="Refreshment">Refreshment</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-600 mb-1">Description *</label>
                  <input
                    value={expDesc}
                    onChange={(e) => setExpDesc(e.target.value)}
                    placeholder="e.g. Auto charge / Covers"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-bold text-slate-600 mb-1">Amount (₹) *</label>
                    <input
                      type="number"
                      min="1"
                      value={expAmount}
                      onChange={(e) => setExpAmount(e.target.value)}
                      placeholder="0"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 font-bold"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-600 mb-1">Method</label>
                    <select
                      value={expMethod}
                      onChange={(e) => setExpMethod(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200"
                    >
                      <option value="cash">Cash</option>
                      <option value="upi">UPI</option>
                      <option value="bank">Bank</option>
                    </select>
                  </div>
                </div>
                <button
                  onClick={() => expenseMutation.mutate()}
                  disabled={expenseMutation.isPending}
                  className="w-full py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold cursor-pointer disabled:opacity-50"
                >
                  {expenseMutation.isPending ? 'Saving...' : 'Save Expense'}
                </button>
              </div>
            </div>
          )}

          <div className="lg:col-span-2 bg-white rounded-[24px] border border-sky-100 p-4 space-y-3 shadow-xs">
            <h2 className="text-sm font-extrabold text-[#1e2952]">Expense List</h2>
            {expenses.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400">No expenses recorded yet.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-[10px] uppercase text-slate-500">
                    <tr>
                      <th className="py-2 px-3">Date</th>
                      <th className="py-2 px-3">Category</th>
                      <th className="py-2 px-3">Description</th>
                      <th className="py-2 px-3 text-right">Amount</th>
                      <th className="py-2 px-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {expenses.map((e) => (
                      <tr key={e.id} className={e.status === 'voided' ? 'opacity-40 line-through' : ''}>
                        <td className="py-2 px-3">{e.expense_date}</td>
                        <td className="py-2 px-3 font-bold text-slate-700">{e.category}</td>
                        <td className="py-2 px-3 text-slate-600">{e.description}</td>
                        <td className="py-2 px-3 text-right font-extrabold text-red-600">
                          {fmtCur(e.amount)}
                        </td>
                        <td className="py-2 px-3 text-right">
                          {e.status !== 'voided' && !isReadOnlyYear && (
                            <button
                              onClick={() => {
                                if (confirm('Remove this expense?')) voidExpenseMutation.mutate(e.id);
                              }}
                              className="p-1 text-red-500 hover:bg-red-50 rounded-lg cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Quick Collect Modal */}
      {collectTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-[24px] w-full max-w-md p-5 space-y-4 shadow-2xl border border-sky-100">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-[#1e2952]">Collect Pending Payment</h3>
              <button onClick={() => setCollectTarget(null)} className="p-1.5 rounded-full hover:bg-slate-100 cursor-pointer">
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>

            <div className="p-3 rounded-xl bg-sky-50 border border-sky-100 text-xs space-y-1">
              <p className="font-extrabold text-slate-900">
                C/O: {collectTarget.volunteer_name}
              </p>
              <p className="text-slate-600">
                Buyer: {formatBuyer(collectTarget)} • {collectTarget.product_name || collectTarget.product_label} × {collectTarget.packet_quantity ?? collectTarget.quantity} ({collectTarget.quantity} kg)
              </p>
              <p className="font-bold text-amber-700">
                Pending Balance: {fmtCur(collectTarget.balance_due ?? collectTarget.pending_amount ?? 0)}
              </p>
            </div>

            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Amount Received (₹) *</label>
                  <input
                    type="number"
                    min="1"
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border-2 border-emerald-400 text-sm font-extrabold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Date</label>
                  <input
                    type="date"
                    value={payDate}
                    onChange={(e) => setPayDate(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Method</label>
                  <select
                    value={payMethod}
                    onChange={(e) => setPayMethod(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200"
                  >
                    <option value="cash">Cash</option>
                    <option value="upi">UPI / GPay</option>
                    <option value="bank">Bank Transfer</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Ref No (Optional)</label>
                  <input
                    value={payRef}
                    onChange={(e) => setPayRef(e.target.value)}
                    placeholder="Optional"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200"
                  />
                </div>
              </div>
            </div>

            <button
              onClick={() => collectMutation.mutate()}
              disabled={collectMutation.isPending}
              className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-sm cursor-pointer disabled:opacity-50"
            >
              {collectMutation.isPending ? 'Saving...' : 'Confirm & Save Payment'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}