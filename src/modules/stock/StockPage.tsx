import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Package,
  Truck,
  ArrowLeftRight,
  Search,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Pencil,
  Trash2,
  X,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useYear } from '../../context/YearContext';

/* eslint-disable @typescript-eslint/no-explicit-any */

export function StockPage() {
  const qc = useQueryClient();
  const { selectedYear, isReadOnlyYear } = useYear();

  const [tab, setTab] = useState<'summary' | 'purchase' | 'movement'>('summary');
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [volSearch, setVolSearch] = useState('');

  // Purchase form
  const [pProdId, setPProdId] = useState('');
  const [pDate, setPDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [pQty, setPQty] = useState('');
  const [pRate, setPRate] = useState('200');
  const [pSupplier, setPSupplier] = useState('');

  // Issue / Return form
  const [mMode, setMMode] = useState<'issue' | 'return'>('issue');
  const [mProdId, setMProdId] = useState('');
  const [mVolId, setMVolId] = useState('');
  const [mVolSearch, setMVolSearch] = useState('');
  const [showVolDrop, setShowVolDrop] = useState(false);
  const [mQty, setMQty] = useState('');
  const [mDate, setMDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [mRemarks, setMRemarks] = useState('');

  // Edit modals
  const [editPurchase, setEditPurchase] = useState<any | null>(null);
  const [editMovement, setEditMovement] = useState<any | null>(null);

  const { data: instStock = [] } = useQuery({
    queryKey: ['inst_stock', selectedYear?.id],
    enabled: Boolean(selectedYear?.id),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('v_institution_stock_summary')
        .select('*')
        .eq('challenge_year_id', selectedYear!.id)
        .order('product_name');
      if (error) throw error;
      return (data ?? []) as any[];
    },
  });

  const { data: volStock = [] } = useQuery({
    queryKey: ['vol_stock', selectedYear?.id],
    enabled: Boolean(selectedYear?.id),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('v_volunteer_stock_summary')
        .select('*')
        .eq('challenge_year_id', selectedYear!.id)
        .order('volunteer_name');
      if (error) throw error;
      return (data ?? []) as any[];
    },
  });

  const { data: volunteers = [] } = useQuery({
    queryKey: ['year_volunteers', selectedYear?.id],
    enabled: Boolean(selectedYear?.id),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('year_volunteers')
        .select('*, volunteer:volunteers(*)')
        .eq('challenge_year_id', selectedYear!.id)
        .eq('is_active', true);
      if (error) throw error;
      return (data ?? []) as any[];
    },
  });

  const { data: purchases = [], isLoading: purLoading } = useQuery({
    queryKey: ['stock_purchases', selectedYear?.id],
    enabled: Boolean(selectedYear?.id),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('stock_purchases')
        .select('*, product:products(name, pack_size, unit)')
        .eq('challenge_year_id', selectedYear!.id)
        .order('purchase_date', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(100);
      if (error) throw error;
      return (data ?? []) as any[];
    },
  });

  const { data: movements = [], isLoading: movLoading } = useQuery({
    queryKey: ['stock_movements', selectedYear?.id],
    enabled: Boolean(selectedYear?.id),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('stock_movements')
        .select(
          '*, product:products(name, pack_size, unit), year_volunteer:year_volunteers(category, volunteer:volunteers(full_name, volunteer_code))'
        )
        .eq('challenge_year_id', selectedYear!.id)
        .order('movement_date', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(150);
      if (error) throw error;
      return (data ?? []).filter(
        (m: any) => !['sale', 'sale_cancel', 'purchase'].includes(String(m.movement_type || '').toLowerCase())
      );
    },
  });

  useEffect(() => {
    if (instStock.length > 0) {
      const firstId = instStock[0].product_id || instStock[0].id;
      if (!pProdId) setPProdId(firstId);
      if (!mProdId) setMProdId(firstId);
    }
  }, [instStock, pProdId, mProdId]);

  const kpis = useMemo(() => {
    return instStock.reduce(
      (acc, r) => ({
        purchased: acc.purchased + Number(r.total_purchased ?? r.purchased_qty ?? 0),
        issued: acc.issued + Number(r.total_issued ?? r.issued_qty ?? 0),
        sold: acc.sold + Number(r.total_sold ?? r.sold_qty ?? 0),
        withVol: acc.withVol + Number(r.with_volunteers ?? r.volunteer_balance ?? 0),
        atInst: acc.atInst + Number(r.at_institution ?? r.institution_balance ?? r.available_stock ?? 0),
      }),
      { purchased: 0, issued: 0, sold: 0, withVol: 0, atInst: 0 }
    );
  }, [instStock]);

  const filteredVols = useMemo(() => {
    const q = mVolSearch.trim().toLowerCase();
    if (!q) return volunteers.slice(0, 15);
    return volunteers
      .filter((v) => {
        const name = (v.volunteer?.full_name || '').toLowerCase();
        const code = (v.volunteer?.volunteer_code || '').toLowerCase();
        const cls = (v.class_name || '').toLowerCase();
        return name.includes(q) || code.includes(q) || cls.includes(q);
      })
      .slice(0, 15);
  }, [volunteers, mVolSearch]);

  const selectedVol = useMemo(() => volunteers.find((v) => v.id === mVolId), [volunteers, mVolId]);

  const filteredVolStock = useMemo(() => {
    const q = volSearch.trim().toLowerCase();
    return volStock
      .filter((v) => Number(v.issued_qty ?? v.total_issued ?? 0) > 0 || Number(v.balance_qty ?? v.stock_balance ?? 0) > 0)
      .filter((v) => !q || String(v.volunteer_name || '').toLowerCase().includes(q));
  }, [volStock, volSearch]);

  // Mutations
  const addPurchaseMutation = useMutation({
    mutationFn: async () => {
      if (!pProdId) throw new Error('Select a product');
      if (!pQty || Number(pQty) <= 0) throw new Error('Enter valid quantity');
      const { error } = await supabase.rpc('record_stock_purchase', {
        p_challenge_year_id: selectedYear!.id,
        p_product_id: pProdId,
        p_purchase_date: pDate,
        p_quantity: Number(pQty),
        p_purchase_rate: Number(pRate) || 0,
        p_supplier_name: pSupplier.trim() || 'Supplier',
      });
      if (error) throw error;
    },
    onSuccess: async () => {
      setMsg('Stock purchase added!');
      setErr(null);
      setPQty('');
      setPSupplier('');
      await qc.invalidateQueries();
    },
    onError: (e: Error) => {
      setErr(e.message);
      setMsg(null);
    },
  });

  const addMovementMutation = useMutation({
    mutationFn: async () => {
      if (!mVolId) throw new Error('Select a volunteer');
      if (!mProdId) throw new Error('Select a product');
      if (!mQty || Number(mQty) <= 0) throw new Error('Enter valid quantity');

      if (mMode === 'issue') {
        const { error } = await supabase.rpc('record_stock_issue', {
          p_challenge_year_id: selectedYear!.id,
          p_year_volunteer_id: mVolId,
          p_product_id: mProdId,
          p_quantity: Number(mQty),
          p_movement_date: mDate,
          p_remarks: mRemarks.trim() || null,
        });
        if (error) throw error;
      } else {
        const { error } = await supabase.rpc('record_stock_return', {
          p_challenge_year_id: selectedYear!.id,
          p_year_volunteer_id: mVolId,
          p_product_id: mProdId,
          p_quantity: Number(mQty),
          p_movement_date: mDate,
          p_condition: 'good',
        });
        if (error) throw error;
      }
    },
    onSuccess: async () => {
      setMsg(mMode === 'issue' ? 'Stock issued to volunteer!' : 'Stock return recorded!');
      setErr(null);
      setMQty('');
      setMRemarks('');
      await qc.invalidateQueries();
    },
    onError: (e: Error) => {
      setErr(e.message);
      setMsg(null);
    },
  });

  const updatePurchaseMutation = useMutation({
    mutationFn: async () => {
      if (!editPurchase) return;
      const qty = Number(editPurchase.quantity);
      const rate = Number(editPurchase.purchase_rate);
      if (!qty || qty <= 0) throw new Error('Enter valid quantity');
      const { error } = await supabase
        .from('stock_purchases')
        .update({
          purchase_date: editPurchase.purchase_date,
          quantity: qty,
          purchase_rate: rate,
          supplier_name: editPurchase.supplier_name || 'Supplier',
        })
        .eq('id', editPurchase.id);
      if (error) throw error;
    },
    onSuccess: async () => {
      setMsg('Purchase updated!');
      setErr(null);
      setEditPurchase(null);
      await qc.invalidateQueries();
    },
    onError: (e: Error) => setErr(e.message),
  });

  const deletePurchaseMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('stock_purchases').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: async () => {
      setMsg('Purchase entry deleted.');
      setErr(null);
      await qc.invalidateQueries();
    },
    onError: (e: Error) => setErr(e.message),
  });

  const updateMovementMutation = useMutation({
    mutationFn: async () => {
      if (!editMovement) return;
      const qty = Number(editMovement.quantity);
      if (!qty || qty <= 0) throw new Error('Enter valid quantity');
      const { error } = await supabase
        .from('stock_movements')
        .update({
          movement_date: editMovement.movement_date,
          quantity: qty,
          remarks: editMovement.remarks || null,
        })
        .eq('id', editMovement.id);
      if (error) throw error;
    },
    onSuccess: async () => {
      setMsg('Entry updated!');
      setErr(null);
      setEditMovement(null);
      await qc.invalidateQueries();
    },
    onError: (e: Error) => setErr(e.message),
  });

  const deleteMovementMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('stock_movements').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: async () => {
      setMsg('Entry deleted.');
      setErr(null);
      await qc.invalidateQueries();
    },
    onError: (e: Error) => setErr(e.message),
  });

  const fmtCur = (n: number) => `₹${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-extrabold text-[#1e2952]">Stock &amp; Distribution</h1>
        <p className="text-xs text-slate-500">Simple stock tracking with Edit &amp; Delete support</p>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
        <div className="bg-white rounded-2xl p-3 border border-sky-100">
          <p className="text-[11px] text-slate-500">Purchased</p>
          <p className="text-lg font-black text-slate-900">{kpis.purchased} kg</p>
        </div>
        <div className="bg-white rounded-2xl p-3 border border-sky-100">
          <p className="text-[11px] text-slate-500">Issued</p>
          <p className="text-lg font-black text-blue-700">{kpis.issued} kg</p>
        </div>
        <div className="bg-white rounded-2xl p-3 border border-sky-100">
          <p className="text-[11px] text-slate-500">Sold</p>
          <p className="text-lg font-black text-emerald-700">{kpis.sold} kg</p>
        </div>
        <div className="bg-amber-50/70 rounded-2xl p-3 border border-amber-200">
          <p className="text-[11px] text-amber-800">With Volunteers</p>
          <p className="text-lg font-black text-amber-700">{kpis.withVol} kg</p>
        </div>
        <div className="bg-emerald-50/70 rounded-2xl p-3 border border-emerald-200">
          <p className="text-[11px] text-emerald-800">At Institution</p>
          <p className="text-lg font-black text-emerald-700">{kpis.atInst} kg</p>
        </div>
      </div>

      {/* 3 Simple Tabs */}
      <div className="inline-flex flex-wrap bg-white p-1 rounded-full border border-sky-200 shadow-2xs gap-1">
        <button
          onClick={() => setTab('summary')}
          className={`px-4 py-2 rounded-full text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
            tab === 'summary' ? 'bg-emerald-700 text-white' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Package className="w-3.5 h-3.5" /> Stock Summary
        </button>
        <button
          onClick={() => setTab('purchase')}
          className={`px-4 py-2 rounded-full text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
            tab === 'purchase' ? 'bg-emerald-700 text-white' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Truck className="w-3.5 h-3.5" /> Purchase ({purchases.length})
        </button>
        <button
          onClick={() => setTab('movement')}
          className={`px-4 py-2 rounded-full text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
            tab === 'movement' ? 'bg-emerald-700 text-white' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <ArrowLeftRight className="w-3.5 h-3.5" /> Issue &amp; Return ({movements.length})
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

      {/* TAB 1: STOCK SUMMARY */}
      {tab === 'summary' && (
        <div className="space-y-4">
          <div className="bg-white rounded-[24px] border border-sky-100 p-4 space-y-3 shadow-xs">
            <h2 className="text-sm font-extrabold text-[#1e2952]">Product Stock Balance</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-[10px] uppercase text-slate-500">
                  <tr>
                    <th className="py-2.5 px-3">Product</th>
                    <th className="py-2.5 px-3 text-right">Purchased</th>
                    <th className="py-2.5 px-3 text-right">Issued</th>
                    <th className="py-2.5 px-3 text-right">Sold</th>
                    <th className="py-2.5 px-3 text-right">With Volunteers</th>
                    <th className="py-2.5 px-3 text-right">At Institution</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {instStock.map((p) => (
                    <tr key={p.product_id || p.id}>
                      <td className="py-2.5 px-3 font-bold text-slate-900">{p.product_name}</td>
                      <td className="py-2.5 px-3 text-right">{p.total_purchased ?? p.purchased_qty ?? 0}</td>
                      <td className="py-2.5 px-3 text-right text-blue-700 font-semibold">{p.total_issued ?? p.issued_qty ?? 0}</td>
                      <td className="py-2.5 px-3 text-right text-emerald-700 font-semibold">{p.total_sold ?? p.sold_qty ?? 0}</td>
                      <td className="py-2.5 px-3 text-right text-amber-700 font-bold">{p.with_volunteers ?? p.volunteer_balance ?? 0}</td>
                      <td className="py-2.5 px-3 text-right text-emerald-800 font-black">
                        {p.at_institution ?? p.institution_balance ?? p.available_stock ?? 0}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white rounded-[24px] border border-sky-100 p-4 space-y-3 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-extrabold text-[#1e2952]">Volunteers Holding Stock</h2>
              <div className="relative w-full sm:w-60">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  value={volSearch}
                  onChange={(e) => setVolSearch(e.target.value)}
                  placeholder="Search volunteer..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs"
                />
              </div>
            </div>
            {filteredVolStock.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-400">No volunteer stock balances yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-[10px] uppercase text-slate-500">
                    <tr>
                      <th className="py-2 px-3">Volunteer</th>
                      <th className="py-2 px-3">Product</th>
                      <th className="py-2 px-3 text-right">Issued</th>
                      <th className="py-2 px-3 text-right">Sold</th>
                      <th className="py-2 px-3 text-right">Returned</th>
                      <th className="py-2 px-3 text-right">Balance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredVolStock.map((v, idx) => (
                      <tr key={idx}>
                        <td className="py-2 px-3 font-bold text-slate-800">{v.volunteer_name}</td>
                        <td className="py-2 px-3 text-slate-600">{v.product_name}</td>
                        <td className="py-2 px-3 text-right">{v.issued_qty ?? v.total_issued ?? 0}</td>
                        <td className="py-2 px-3 text-right text-emerald-700">{v.sold_qty ?? v.total_sold ?? 0}</td>
                        <td className="py-2 px-3 text-right text-slate-500">{v.returned_qty ?? v.total_returned ?? 0}</td>
                        <td className="py-2 px-3 text-right font-extrabold text-amber-700">
                          {v.balance_qty ?? v.stock_balance ?? 0}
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

      {/* TAB 2: PURCHASE (STOCK IN) */}
      {tab === 'purchase' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
          {!isReadOnlyYear && (
            <div className="bg-white rounded-[24px] border border-sky-100 p-4 space-y-3 shadow-xs text-xs">
              <h2 className="text-sm font-extrabold text-[#1e2952]">Add Stock Purchase</h2>
              <div>
                <label className="block font-bold text-slate-600 mb-1">Product *</label>
                <select
                  value={pProdId}
                  onChange={(e) => setPProdId(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 font-semibold"
                >
                  {instStock.map((p) => (
                    <option key={p.product_id || p.id} value={p.product_id || p.id}>
                      {p.product_name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-bold text-slate-600 mb-1">Date</label>
                  <input
                    type="date"
                    value={pDate}
                    onChange={(e) => setPDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-600 mb-1">Quantity (KG) *</label>
                  <input
                    type="number"
                    min="1"
                    value={pQty}
                    onChange={(e) => setPQty(e.target.value)}
                    placeholder="e.g. 100"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-bold"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-bold text-slate-600 mb-1">Rate (₹ / KG)</label>
                  <input
                    type="number"
                    min="0"
                    value={pRate}
                    onChange={(e) => setPRate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-600 mb-1">Total</label>
                  <div className="px-3 py-2 rounded-xl bg-slate-100 font-extrabold text-slate-800">
                    {fmtCur((Number(pQty) || 0) * (Number(pRate) || 0))}
                  </div>
                </div>
              </div>
              <div>
                <label className="block font-bold text-slate-600 mb-1">Supplier (Optional)</label>
                <input
                  value={pSupplier}
                  onChange={(e) => setPSupplier(e.target.value)}
                  placeholder="Optional"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200"
                />
              </div>
              <button
                onClick={() => addPurchaseMutation.mutate()}
                disabled={addPurchaseMutation.isPending}
                className="w-full py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold cursor-pointer disabled:opacity-50"
              >
                {addPurchaseMutation.isPending ? 'Saving...' : 'Save Stock Purchase'}
              </button>
            </div>
          )}

          <div className="lg:col-span-2 bg-white rounded-[24px] border border-sky-100 p-4 space-y-3 shadow-xs">
            <h2 className="text-sm font-extrabold text-[#1e2952]">Purchase History</h2>
            {purLoading ? (
              <div className="py-10 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-sky-600" /></div>
            ) : purchases.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-400">No purchases recorded yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-[10px] uppercase text-slate-500">
                    <tr>
                      <th className="py-2 px-3">Date / ID</th>
                      <th className="py-2 px-3">Product</th>
                      <th className="py-2 px-3">Supplier</th>
                      <th className="py-2 px-3 text-right">Qty</th>
                      <th className="py-2 px-3 text-right">Total</th>
                      <th className="py-2 px-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {purchases.map((p) => (
                      <tr key={p.id}>
                        <td className="py-2.5 px-3">
                          <p className="font-bold text-slate-800">{p.purchase_date}</p>
                          <p className="text-[10px] text-slate-400">{p.purchase_code}</p>
                        </td>
                        <td className="py-2.5 px-3 font-medium">{p.product?.name || 'Tea'}</td>
                        <td className="py-2.5 px-3 text-slate-600">{p.supplier_name || '—'}</td>
                        <td className="py-2.5 px-3 text-right font-bold">{p.quantity} kg</td>
                        <td className="py-2.5 px-3 text-right font-extrabold text-slate-900">
                          {fmtCur(p.total_amount ?? Number(p.quantity) * Number(p.purchase_rate))}
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          {!isReadOnlyYear && (
                            <div className="inline-flex gap-1">
                              <button
                                onClick={() => setEditPurchase({ ...p })}
                                title="Edit"
                                className="p-1.5 rounded-lg text-sky-600 hover:bg-sky-50 cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => {
                                  if (confirm('Delete this purchase entry?')) deletePurchaseMutation.mutate(p.id);
                                }}
                                title="Delete"
                                className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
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

      {/* TAB 3: ISSUE & RETURN */}
      {tab === 'movement' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
          {!isReadOnlyYear && (
            <div className="bg-white rounded-[24px] border border-sky-100 p-4 space-y-3 shadow-xs text-xs">
              <div className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => setMMode('issue')}
                  className={`py-2 rounded-lg font-bold cursor-pointer ${
                    mMode === 'issue' ? 'bg-sky-600 text-white shadow-2xs' : 'text-slate-600'
                  }`}
                >
                  Issue Stock
                </button>
                <button
                  type="button"
                  onClick={() => setMMode('return')}
                  className={`py-2 rounded-lg font-bold cursor-pointer ${
                    mMode === 'return' ? 'bg-amber-600 text-white shadow-2xs' : 'text-slate-600'
                  }`}
                >
                  Return Stock
                </button>
              </div>

              {/* Volunteer Autocomplete */}
              <div>
                <label className="block font-bold text-slate-600 mb-1">Volunteer *</label>
                {selectedVol ? (
                  <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-sky-50 border border-sky-300">
                    <span className="font-bold text-slate-900">{selectedVol.volunteer?.full_name}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setMVolId('');
                        setMVolSearch('');
                      }}
                      className="p-1 hover:bg-sky-200 rounded-full cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <div className="relative">
                    <input
                      value={mVolSearch}
                      onFocus={() => setShowVolDrop(true)}
                      onBlur={() => setTimeout(() => setShowVolDrop(false), 180)}
                      onChange={(e) => {
                        setMVolSearch(e.target.value);
                        setShowVolDrop(true);
                      }}
                      placeholder="Type volunteer name..."
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 font-semibold"
                    />
                    {showVolDrop && filteredVols.length > 0 && (
                      <div className="absolute z-30 left-0 right-0 mt-1 bg-white rounded-xl border border-sky-200 shadow-lg max-h-48 overflow-y-auto divide-y divide-slate-100">
                        {filteredVols.map((v) => (
                          <button
                            key={v.id}
                            type="button"
                            onMouseDown={() => {
                              setMVolId(v.id);
                              setMVolSearch(v.volunteer?.full_name || '');
                              setShowVolDrop(false);
                            }}
                            className="w-full text-left px-3 py-2 hover:bg-sky-50 cursor-pointer"
                          >
                            <p className="font-bold text-slate-800">{v.volunteer?.full_name}</p>
                            <p className="text-[10px] text-slate-500">
                              {v.volunteer?.volunteer_code} {v.class_name ? `• ${v.class_name}` : ''}
                            </p>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div>
                <label className="block font-bold text-slate-600 mb-1">Product *</label>
                <select
                  value={mProdId}
                  onChange={(e) => setMProdId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 font-semibold"
                >
                  {instStock.map((p) => (
                    <option key={p.product_id || p.id} value={p.product_id || p.id}>
                      {p.product_name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-bold text-slate-600 mb-1">Quantity (KG) *</label>
                  <input
                    type="number"
                    min="0.5"
                    step="0.5"
                    value={mQty}
                    onChange={(e) => setMQty(e.target.value)}
                    placeholder="e.g. 5"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-600 mb-1">Date</label>
                  <input
                    type="date"
                    value={mDate}
                    onChange={(e) => setMDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-600 mb-1">Notes (Optional)</label>
                <input
                  value={mRemarks}
                  onChange={(e) => setMRemarks(e.target.value)}
                  placeholder="Optional"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200"
                />
              </div>

              <button
                onClick={() => addMovementMutation.mutate()}
                disabled={addMovementMutation.isPending}
                className={`w-full py-3 rounded-xl text-white font-bold cursor-pointer disabled:opacity-50 ${
                  mMode === 'issue' ? 'bg-sky-600 hover:bg-sky-700' : 'bg-amber-600 hover:bg-amber-700'
                }`}
              >
                {addMovementMutation.isPending
                  ? 'Saving...'
                  : mMode === 'issue'
                  ? 'Confirm Stock Issue'
                  : 'Confirm Stock Return'}
              </button>
            </div>
          )}

          <div className="lg:col-span-2 bg-white rounded-[24px] border border-sky-100 p-4 space-y-3 shadow-xs">
            <h2 className="text-sm font-extrabold text-[#1e2952]">Issue &amp; Return History</h2>
            {movLoading ? (
              <div className="py-10 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-sky-600" /></div>
            ) : movements.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-400">No stock issues or returns yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-[10px] uppercase text-slate-500">
                    <tr>
                      <th className="py-2 px-3">Date</th>
                      <th className="py-2 px-3">Type</th>
                      <th className="py-2 px-3">Volunteer</th>
                      <th className="py-2 px-3">Product</th>
                      <th className="py-2 px-3 text-right">Qty</th>
                      <th className="py-2 px-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {movements.map((m: any) => {
                      const isReturn = String(m.movement_type || '').toLowerCase().includes('return');
                      return (
                        <tr key={m.id}>
                          <td className="py-2.5 px-3 font-medium">{m.movement_date}</td>
                          <td className="py-2.5 px-3">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                                isReturn ? 'bg-amber-100 text-amber-800' : 'bg-sky-100 text-sky-800'
                              }`}
                            >
                              {isReturn ? 'Return' : 'Issue'}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 font-bold text-slate-800">
                            {m.year_volunteer?.volunteer?.full_name || '—'}
                          </td>
                          <td className="py-2.5 px-3 text-slate-600">{m.product?.name || 'Tea'}</td>
                          <td className="py-2.5 px-3 text-right font-extrabold">{m.quantity} kg</td>
                          <td className="py-2.5 px-3 text-right">
                            {!isReadOnlyYear && (
                              <div className="inline-flex gap-1">
                                <button
                                  onClick={() => setEditMovement({ ...m })}
                                  title="Edit"
                                  className="p-1.5 rounded-lg text-sky-600 hover:bg-sky-50 cursor-pointer"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  onClick={() => {
                                    if (confirm('Delete this stock entry?')) deleteMovementMutation.mutate(m.id);
                                  }}
                                  title="Delete"
                                  className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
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
        </div>
      )}

      {/* Edit Purchase Modal */}
      {editPurchase && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-[24px] w-full max-w-md p-5 space-y-4 shadow-2xl border border-sky-100 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-[#1e2952]">Edit Stock Purchase</h3>
              <button onClick={() => setEditPurchase(null)} className="p-1.5 rounded-full hover:bg-slate-100 cursor-pointer">
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block font-bold text-slate-600 mb-1">Date</label>
                <input
                  type="date"
                  value={editPurchase.purchase_date || ''}
                  onChange={(e) => setEditPurchase({ ...editPurchase, purchase_date: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-600 mb-1">Quantity (KG)</label>
                <input
                  type="number"
                  min="1"
                  value={editPurchase.quantity ?? ''}
                  onChange={(e) => setEditPurchase({ ...editPurchase, quantity: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 font-bold"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block font-bold text-slate-600 mb-1">Rate (₹ / KG)</label>
                <input
                  type="number"
                  min="0"
                  value={editPurchase.purchase_rate ?? ''}
                  onChange={(e) => setEditPurchase({ ...editPurchase, purchase_rate: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 font-bold"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-600 mb-1">Supplier</label>
                <input
                  value={editPurchase.supplier_name || ''}
                  onChange={(e) => setEditPurchase({ ...editPurchase, supplier_name: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200"
                />
              </div>
            </div>
            <button
              onClick={() => updatePurchaseMutation.mutate()}
              disabled={updatePurchaseMutation.isPending}
              className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-sm cursor-pointer disabled:opacity-50"
            >
              {updatePurchaseMutation.isPending ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </div>
      )}

      {/* Edit Movement Modal */}
      {editMovement && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-[24px] w-full max-w-md p-5 space-y-4 shadow-2xl border border-sky-100 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-[#1e2952]">Edit Stock Entry</h3>
              <button onClick={() => setEditMovement(null)} className="p-1.5 rounded-full hover:bg-slate-100 cursor-pointer">
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block font-bold text-slate-600 mb-1">Date</label>
                <input
                  type="date"
                  value={editMovement.movement_date || ''}
                  onChange={(e) => setEditMovement({ ...editMovement, movement_date: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-600 mb-1">Quantity (KG)</label>
                <input
                  type="number"
                  min="0.5"
                  step="0.5"
                  value={editMovement.quantity ?? ''}
                  onChange={(e) => setEditMovement({ ...editMovement, quantity: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 font-bold"
                />
              </div>
            </div>
            <div>
              <label className="block font-bold text-slate-600 mb-1">Notes</label>
              <input
                value={editMovement.remarks || ''}
                onChange={(e) => setEditMovement({ ...editMovement, remarks: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200"
              />
            </div>
            <button
              onClick={() => updateMovementMutation.mutate()}
              disabled={updateMovementMutation.isPending}
              className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-sm cursor-pointer disabled:opacity-50"
            >
              {updateMovementMutation.isPending ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}