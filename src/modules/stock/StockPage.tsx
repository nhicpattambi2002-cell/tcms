import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Loader2,
  CheckCircle2,
  AlertCircle,
  Pencil,
  Trash2,
  X,
  Plus,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useYear } from '../../context/YearContext';

/* eslint-disable @typescript-eslint/no-explicit-any */

export function StockPage() {
  const qc = useQueryClient();
  const { selectedYear, isReadOnlyYear } = useYear();

  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  // Purchase form
  const [pProdId, setPProdId] = useState('');
  const [pDate, setPDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [pQty, setPQty] = useState('');
  const [pRate, setPRate] = useState('200');
  const [pSupplier, setPSupplier] = useState('');

  // Edit modal
  const [editPurchase, setEditPurchase] = useState<any | null>(null);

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

  const { data: sales = [] } = useQuery({
    queryKey: ['sales_qty_stock', selectedYear?.id],
    enabled: Boolean(selectedYear?.id),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('v_sales_summary')
        .select('product_id, quantity')
        .eq('challenge_year_id', selectedYear!.id)
        .eq('status', 'active');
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

  useEffect(() => {
    if (instStock.length > 0 && !pProdId) {
      setPProdId(instStock[0].product_id || instStock[0].id);
    }
  }, [instStock, pProdId]);

  const totalPurchased = useMemo(
    () => purchases.reduce((acc, p) => acc + Number(p.quantity ?? 0), 0),
    [purchases]
  );
  const totalSold = useMemo(
    () => sales.reduce((acc, s) => acc + Number(s.quantity ?? 0), 0),
    [sales]
  );
  const balanceStock = totalPurchased - totalSold;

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

  const fmtCur = (n: number) => `₹${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-extrabold text-[#1e2952]">Stock Management</h1>
        <p className="text-xs text-slate-500">Simple Stock In vs Sold tracking</p>
      </div>

      {/* 3 Simple KPI Cards */}
      <div className="grid grid-cols-3 gap-2.5">
        <div className="bg-white rounded-2xl p-3.5 border border-sky-100">
          <p className="text-[11px] font-semibold text-slate-500">Total Purchased</p>
          <p className="text-xl font-black text-slate-900 mt-0.5">{totalPurchased} kg</p>
        </div>
        <div className="bg-sky-50/70 rounded-2xl p-3.5 border border-sky-200">
          <p className="text-[11px] font-semibold text-sky-800">Total Sold</p>
          <p className="text-xl font-black text-sky-700 mt-0.5">{totalSold} kg</p>
        </div>
        <div className={`rounded-2xl p-3.5 border ${balanceStock < 0 ? "bg-red-50/80 border-red-200" : "bg-emerald-50/70 border-emerald-200"}`}>
          <p className={`text-[11px] font-semibold ${balanceStock < 0 ? "text-red-800" : "text-emerald-800"}`}>Balance Stock</p>
          <p className={`text-xl font-black mt-0.5 ${balanceStock < 0 ? "text-red-600" : "text-emerald-700"}`}>{balanceStock}</p>
        </div>
      </div>

      {/* Product-wise Current Stock Status */}
      {instStock.length > 0 && (
        <div className="bg-white rounded-[24px] border border-sky-100 p-4 shadow-xs overflow-x-auto">
          <h2 className="text-sm font-extrabold text-[#1e2952] mb-2.5">Current Stock Status (Product-wise)</h2>
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[10px] uppercase text-slate-500">
              <tr>
                <th className="py-2 px-3">Product</th>
                <th className="py-2 px-3 text-right">Purchased</th>
                <th className="py-2 px-3 text-right">Sold</th>
                <th className="py-2 px-3 text-right">Balance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {instStock.map((prod) => {
                const pid = prod.product_id || prod.id;
                const pur = purchases.filter((x) => x.product_id === pid).reduce((a, b) => a + Number(b.quantity ?? 0), 0);
                const sld = sales.filter((x) => x.product_id === pid).reduce((a, b) => a + Number(b.quantity ?? 0), 0);
                const bal = pur - sld;
                return (
                  <tr key={pid}>
                    <td className="py-2.5 px-3 font-bold text-slate-800">{prod.product_name}</td>
                    <td className="py-2.5 px-3 text-right font-semibold">{pur}</td>
                    <td className="py-2.5 px-3 text-right font-semibold text-sky-700">{sld}</td>
                    <td className={`py-2.5 px-3 text-right font-black ${bal < 0 ? 'text-red-600' : 'text-emerald-700'}`}>
                      {bal}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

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

      {/* Add Purchase + History */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
        {!isReadOnlyYear && (
          <div className="bg-white rounded-[24px] border border-sky-100 p-4 space-y-3 shadow-xs text-xs">
            <h2 className="text-sm font-extrabold text-[#1e2952] flex items-center gap-1.5">
              <Plus className="w-4 h-4 text-emerald-600" /> Add Stock (Purchase)
            </h2>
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
    </div>
  );
}