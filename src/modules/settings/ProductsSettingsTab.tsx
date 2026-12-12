import { useState, type FormEvent } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Edit2, History, X, Loader2 } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';
import { useYear } from '../../context/YearContext';
import type { Product, ProductPriceHistory } from '../../types/stock';

export function ProductsSettingsTab() {
  const { isAdmin } = useAuth();
  const { selectedYear } = useYear();
  const queryClient = useQueryClient();

  const [editing, setEditing] = useState<Product | null>(null);
  const [name, setName] = useState('');
  const [brand, setBrand] = useState('');
  const [packSize, setPackSize] = useState('1 kg');
  const [unit, setUnit] = useState('kg');
  const [purchaseCost, setPurchaseCost] = useState('230');
  const [sellingPrice, setSellingPrice] = useState('330');
  const [standardProfit, setStandardProfit] = useState('100');
  const [isActive, setIsActive] = useState(true);
  const [remarks, setRemarks] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [historyProduct, setHistoryProduct] = useState<Product | null>(null);

  const { data: products = [], isLoading } = useQuery({
    queryKey: ['products'],
    queryFn: async () => {
      const { data, error } = await supabase.from('products').select('*').order('name');
      if (error) throw error;
      return (data ?? []) as Product[];
    },
  });

  const { data: priceHistory = [] } = useQuery({
    queryKey: ['price_history', historyProduct?.id],
    enabled: Boolean(historyProduct?.id),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('product_price_history')
        .select('*')
        .eq('product_id', historyProduct!.id)
        .order('effective_from', { ascending: false });
      if (error) throw error;
      return (data ?? []) as ProductPriceHistory[];
    },
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc('save_product_with_history', {
        p_product_id: editing?.id ?? null,
        p_challenge_year_id: selectedYear?.id ?? null,
        p_name: name,
        p_brand: brand,
        p_pack_size: packSize,
        p_unit: unit,
        p_purchase_cost: Number(purchaseCost),
        p_selling_price: Number(sellingPrice),
        p_standard_profit: Number(standardProfit),
        p_is_active: isActive,
        p_remarks: remarks || null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      setMsg(editing ? 'Product & price history updated!' : 'New product added!');
      setErr(null);
      resetForm();
      queryClient.invalidateQueries({ queryKey: ['products'] });
      queryClient.invalidateQueries({ queryKey: ['inst_stock'] });
    },
    onError: (e: Error) => {
      setErr(e.message);
      setMsg(null);
    },
  });

  const resetForm = () => {
    setEditing(null);
    setName('');
    setBrand('');
    setPackSize('1 kg');
    setUnit('kg');
    setPurchaseCost('230');
    setSellingPrice('330');
    setStandardProfit('100');
    setIsActive(true);
    setRemarks('');
  };

  const startEdit = (p: Product) => {
    setEditing(p);
    setName(p.name);
    setBrand(p.brand ?? '');
    setPackSize(p.pack_size);
    setUnit(p.unit);
    setPurchaseCost(String(p.purchase_cost));
    setSellingPrice(String(p.selling_price));
    setStandardProfit(String(p.standard_profit));
    setIsActive(p.is_active);
    setRemarks('');
    setMsg(null);
    setErr(null);
  };

  const updateCostOrSell = (newCost: string, newSell: string) => {
    setPurchaseCost(newCost);
    setSellingPrice(newSell);
    const diff = Number(newSell || 0) - Number(newCost || 0);
    setStandardProfit(String(Math.round(diff * 100) / 100));
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    saveMutation.mutate();
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
      {isAdmin && (
        <form
          onSubmit={handleSubmit}
          className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3.5 h-fit"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-slate-900 flex items-center gap-1.5">
              <Plus className="w-4 h-4 text-emerald-700" />
              {editing ? 'Edit Product & Pricing' : 'Add Tea Product'}
            </h2>
            {editing && (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                Reset
              </button>
            )}
          </div>

          {msg && <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-800 text-xs">{msg}</div>}
          {err && <div className="p-2.5 rounded-xl bg-red-50 text-red-700 text-xs">{err}</div>}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Product Name *</label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Gold Dust Tea"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Brand</label>
              <input
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="Optional"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Pack Size *</label>
              <input
                required
                value={packSize}
                onChange={(e) => setPackSize(e.target.value)}
                placeholder="1 kg / 500 g"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Unit *</label>
              <input
                required
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                placeholder="kg / pkt"
                className="w-full px-2.5 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Cost (₹) *</label>
              <input
                type="number"
                step="0.01"
                required
                value={purchaseCost}
                onChange={(e) => updateCostOrSell(e.target.value, sellingPrice)}
                className="w-full px-2.5 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Sell (₹) *</label>
              <input
                type="number"
                step="0.01"
                required
                value={sellingPrice}
                onChange={(e) => updateCostOrSell(purchaseCost, e.target.value)}
                className="w-full px-2.5 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Standard Profit (₹)
              </label>
              <input
                type="number"
                step="0.01"
                required
                value={standardProfit}
                onChange={(e) => setStandardProfit(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-emerald-300 bg-emerald-50/40 text-sm font-semibold"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Price Change Note
              </label>
              <input
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="Optional"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
            />
            Active for Stock &amp; Sales
          </label>
          <button
            type="submit"
            disabled={saveMutation.isPending}
            className="w-full py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold cursor-pointer"
          >
            {saveMutation.isPending ? 'Saving...' : editing ? 'Update Product' : 'Add Product'}
          </button>
        </form>
      )}

      <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 font-bold text-sm text-slate-900">
          Products &amp; Configured Pricing
        </div>
        {isLoading ? (
          <div className="p-8 flex justify-center">
            <Loader2 className="w-6 h-6 animate-spin text-emerald-700" />
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {products.map((p) => (
              <div
                key={p.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-900">{p.name}</span>
                    <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                      {p.pack_size}
                    </span>
                    {!p.is_active && (
                      <span className="text-xs px-2 py-0.5 rounded-full bg-red-50 text-red-600">
                        Inactive
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    Cost: ₹{p.purchase_cost} • Sell: <strong className="text-slate-900">₹{p.selling_price}</strong> • Std Profit:{' '}
                    <strong className="text-emerald-700">₹{p.standard_profit}</strong> / {p.unit}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => setHistoryProduct(p)}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-50 flex items-center gap-1 cursor-pointer"
                  >
                    <History className="w-3.5 h-3.5" />
                    History
                  </button>
                  {isAdmin && (
                    <button
                      onClick={() => startEdit(p)}
                      className="px-2.5 py-1.5 rounded-lg bg-emerald-50 text-emerald-800 text-xs font-semibold hover:bg-emerald-100 flex items-center gap-1 cursor-pointer"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                      Edit
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Price History Modal */}
      {historyProduct && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="font-bold text-slate-900 text-sm">
                Price History — {historyProduct.name}
              </h3>
              <button onClick={() => setHistoryProduct(null)} className="p-1 text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 max-h-80 overflow-y-auto space-y-2">
              {priceHistory.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-4">No price changes logged yet.</p>
              ) : (
                priceHistory.map((h) => (
                  <div key={h.id} className="p-3 rounded-xl border border-slate-200 text-xs">
                    <div className="flex justify-between font-semibold text-slate-900">
                      <span>Sell: ₹{h.selling_price} | Profit: ₹{h.standard_profit}</span>
                      <span className="text-slate-400">
                        {new Date(h.effective_from).toLocaleDateString('en-IN')}
                      </span>
                    </div>
                    <p className="text-slate-500 mt-0.5">
                      Purchase Cost: ₹{h.purchase_cost} {h.remarks ? `• ${h.remarks}` : ''}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}