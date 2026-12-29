import { queueOfflineSale } from '../../lib/offlineQueue';
import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Plus,
  List,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Search,
  Pencil,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { EditSaleModal } from './EditSaleModal';
import { useYear } from '../../context/YearContext';
import { useAuth } from '../../context/AuthContext';
import { useCustomerPlaceMap } from '../../utils/buyerPlace';

/* eslint-disable @typescript-eslint/no-explicit-any */

export function SalesPage() {
  const { getPlace } = useCustomerPlaceMap();
  const [editTarget, setEditTarget] = useState<any | null>(null);
  const qc = useQueryClient();
  const { selectedYear, isReadOnlyYear } = useYear();
  const { user } = useAuth();

  const [tab, setTab] = useState<'new' | 'list'>('new');
  const [saleDate, setSaleDate] = useState(() => new Date().toISOString().slice(0, 10));

  // 1. Optional Buyer (with live autocomplete)
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [buyerName, setBuyerName] = useState('');
  const [buyerPhone, setBuyerPhone] = useState('');
  const [buyerHouse, setBuyerHouse] = useState('');
  const [buyerPlace, setBuyerPlace] = useState('');
  const [buyerPin, setBuyerPin] = useState('');
  const [showBuyerDrop, setShowBuyerDrop] = useState(false);

  // 2. C/O Seller (with live autocomplete)
  const [sellerSearch, setSellerSearch] = useState('');
  const [yearVolId, setYearVolId] = useState('');
  const [showSellerDrop, setShowSellerDrop] = useState(false);

  // 3. Product, KG & Price Provided
  const [productId, setProductId] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [priceProvided, setPriceProvided] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('cash');

  // List search & feedback
  const [listSearch, setListSearch] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const { data: sales = [], isLoading: salesLoading } = useQuery({
    queryKey: ['sales_summary', selectedYear?.id],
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
          .select('id, sale_code, created_at, year_volunteer:year_volunteers(volunteer:volunteers(full_name)), customer:customers(full_name), product:products(*)')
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
            match.product?.product_name ||
            match.product?.name ||
            match.product?.pack_size ||
            '',
          created_at: row.created_at || match.created_at || null,
          kg_sold: Number(row.quantity ?? row.qty ?? 0),
          customer_name:
            row.customer_name ||
            match.customer?.full_name ||
            'Walk-in Customer',
        };
      }).sort((a, b) => {
        const dDiff = String(b.sale_date || '').localeCompare(String(a.sale_date || ''));
        if (dDiff !== 0) return dDiff;
        const tDiff = new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime();
        if (tDiff !== 0) return tDiff;
        return String(b.sale_code || '').localeCompare(String(a.sale_code || ''));
      });
    },
  });

  const { data: sellers = [] } = useQuery({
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

  const { data: customers = [] } = useQuery({
    queryKey: ['customers'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('customers')
        .select('*')
        .order('full_name');
      if (error) throw error;
      return (data ?? []) as any[];
    },
  });

  const { data: products = [] } = useQuery({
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

  const activeProducts = useMemo(() => products.filter((p) => p.is_active !== false), [products]);

  useEffect(() => {
    if (!productId && activeProducts.length > 0) {
      setProductId(activeProducts[0].product_id || activeProducts[0].id);
    }
  }, [activeProducts, productId]);

  const filteredBuyers = useMemo(() => {
    const q = buyerName.trim().toLowerCase();
    if (!q) return customers.slice(0, 8);
    return customers
      .filter((c) => {
        const name = (c.full_name || '').toLowerCase();
        const phone = (c.phone || '').toLowerCase();
        const house = (c.house_name || '').toLowerCase();
        const place = (c.place || '').toLowerCase();
        return name.includes(q) || phone.includes(q) || house.includes(q) || place.includes(q);
      })
      .slice(0, 10);
  }, [customers, buyerName]);

  const filteredSellers = useMemo(() => {
    const q = sellerSearch.trim().toLowerCase();
    if (!q) return sellers.slice(0, 15);
    return sellers
      .filter((s) => {
        const name = (s.volunteer?.full_name || '').toLowerCase();
        const code = (s.volunteer?.volunteer_code || '').toLowerCase();
        const adno = (s.admission_no || '').toLowerCase();
        const cls = (s.class_name || '').toLowerCase();
        return name.includes(q) || code.includes(q) || adno.includes(q) || cls.includes(q);
      })
      .slice(0, 15);
  }, [sellers, sellerSearch]);

  const selectedSeller = useMemo(
    () => sellers.find((s) => s.id === yearVolId),
    [sellers, yearVolId]
  );

  const selectedProduct = useMemo(
    () => activeProducts.find((p) => (p.product_id || p.id) === productId),
    [activeProducts, productId]
  );

  // Automatic Pricing & Profit Calculation
  const qtyNum = Math.max(0, Number(quantity) || 0);
  const unitSell = Number(selectedProduct?.selling_price ?? selectedProduct?.unit_selling_price ?? 0);
  const unitCost = Number(
    selectedProduct?.purchase_price ??
      selectedProduct?.cost_price ??
      selectedProduct?.unit_cost ??
      selectedProduct?.unit_cost_price ??
      selectedProduct?.buying_price ??
      0
  );
  const unitProfit =
    selectedProduct?.profit_per_unit != null
      ? Number(selectedProduct.profit_per_unit)
      : selectedProduct?.unit_profit != null
      ? Number(selectedProduct.unit_profit)
      : unitCost > 0
      ? Math.max(0, unitSell - unitCost)
      : 0;

  const originalPrice = qtyNum * unitSell;
  const baseProfit = qtyNum * unitProfit;

  // Auto-fill default amount whenever product or quantity changes
  useEffect(() => {
    if (originalPrice > 0) {
      setPriceProvided(String(originalPrice));
    } else {
      setPriceProvided('');
    }
  }, [originalPrice]);

  const providedNum = Math.max(0, Number(priceProvided) || 0);
  const isCreditSale = providedNum === 0 && qtyNum > 0;
  const extraContribution = providedNum > originalPrice ? providedNum - originalPrice : 0;
  const finalBillAmount = originalPrice + extraContribution;
  const pendingBalance = Math.max(0, finalBillAmount - providedNum);
  const totalProfit = baseProfit + extraContribution;

  const saveSaleMutation = useMutation({
    mutationFn: async () => {
      if (!selectedYear?.id) throw new Error('No active challenge year selected');
      if (!yearVolId) throw new Error('Please select C/O (Seller / Volunteer)');
      if (!productId) throw new Error('Please select a Product');
      if (qtyNum <= 0) throw new Error('Quantity (KG) must be greater than 0');

      let finalCustomerId = selectedCustomerId;
      if (!finalCustomerId) {
        const trimmedName = buyerName.trim();
        if (trimmedName) {
          const { data: newCust, error: cErr } = await supabase
            .from('customers')
            .insert({
              full_name: trimmedName,
              phone: buyerPhone.trim() || null,
              house_name: buyerHouse.trim() || null,
              place: buyerPlace.trim() || null,
              pin_code: buyerPin.trim() || null,
              created_by: user?.id,
            })
            .select('id')
            .single();
          if (cErr || !newCust) throw cErr || new Error('Failed to save buyer');
          finalCustomerId = newCust.id;
        } else {
          const existingWalkIn = customers.find(
            (c) => (c.full_name || '').toLowerCase() === 'walk-in customer'
          );
          if (existingWalkIn) {
            finalCustomerId = existingWalkIn.id;
          } else {
            const { data: walkIn, error: wErr } = await supabase
              .from('customers')
              .insert({
                full_name: 'Walk-in Customer',
                created_by: user?.id,
              })
              .select('id')
              .single();
            if (wErr || !walkIn) throw wErr || new Error('Failed to create default customer');
            finalCustomerId = walkIn.id;
          }
        }
      }

      const clientReqId = crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;

      const rpcParams = {
        p_challenge_year_id: selectedYear.id,
        p_year_volunteer_id: yearVolId,
        p_customer_id: finalCustomerId,
        p_product_id: productId,
        p_quantity: qtyNum,
        p_sale_date: saleDate,
        p_extra_contribution: extraContribution,
        p_discount_amount: 0,
        p_amount_received: providedNum,
        p_payment_method: paymentMethod,
        p_collection_channel: 'institution',
        p_transaction_ref: null,
        p_remarks: isCreditSale ? 'Credit Sale' : null,
        p_client_request_id: clientReqId,
      };

      if (!navigator.onLine) {
        queueOfflineSale(rpcParams);
        return 'OFFLINE_QUEUED';
      }

      try {
        const { data: saleId, error } = await supabase.rpc('record_sale', rpcParams);
        if (error) throw error;
        return saleId as string;
      } catch (err: any) {
        const errMsg = String(err?.message || '').toLowerCase();
        if (!navigator.onLine || errMsg.includes('failed to fetch') || errMsg.includes('network')) {
          queueOfflineSale(rpcParams);
          return 'OFFLINE_QUEUED';
        }
        throw err;
      }
    },
    onSuccess: async () => {
      setMsg('Sale saved successfully!');
      setErr(null);
      setQuantity('1');
      setPriceProvided(unitSell > 0 ? String(unitSell) : '');
      setSelectedCustomerId('');
      setBuyerName('');
      setBuyerPhone('');
      setBuyerHouse('');
      setBuyerPlace('');
      setBuyerPin('');
      qc.invalidateQueries();
    },
    onError: (e: Error) => {
      setErr(e.message);
      setMsg(null);
    },
  });

  const cancelSaleMutation = useMutation({
    mutationFn: async (saleId: string) => {
      const { error } = await supabase.rpc('cancel_sale', {
        p_sale_id: saleId,
        p_reason: 'Cancelled by admin',
      });
      if (error) throw error;
    },
    onSuccess: async () => {
      setMsg('Sale cancelled & stock restored.');
      qc.invalidateQueries();
    },
    onError: (e: Error) => setErr(e.message),
  });

  const activeSales = useMemo(() => sales.filter((s) => s.status !== 'cancelled'), [sales]);
  const totals = useMemo(() => {
    return activeSales.reduce(
      (acc, s) => ({
        bill: acc.bill + Number(s.final_bill_amount ?? s.total_bill_value ?? 0),
        qty: Number((acc.qty + Number(s.kg_sold ?? s.quantity ?? 0)).toFixed(2)),
        extra: acc.extra + Number(s.extra_contribution ?? 0),
        collected: acc.collected + Number(s.amount_paid ?? s.total_paid ?? 0),
        pending: acc.pending + Number(s.balance_due ?? s.pending_amount ?? 0),
      }),
      { bill: 0, qty: 0, extra: 0, collected: 0, pending: 0 }
    );
  }, [activeSales]);

  const filteredSalesList = useMemo(() => {
    const q = listSearch.trim().toLowerCase();
    if (!q) return sales;
    return sales.filter((s) =>
      [s.sale_code, s.volunteer_name, s.customer_name, getPlace(s), s.product_name]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q))
    );
  }, [sales, listSearch]);

  const fmtCur = (n: number) => `₹${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;

  return (
    <div className="space-y-4">
      {/* Header & Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-extrabold text-[#1e2952]">Sales &amp; Billing</h1>
          <p className="text-xs text-slate-500">Quick entry with automatic extra &amp; profit calculation</p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setTab('new')}
            className={`px-4 py-2 rounded-full text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
              tab === 'new' ? 'bg-emerald-700 text-white shadow-sm' : 'bg-white text-slate-700 border border-sky-200'
            }`}
          >
            <Plus className="w-4 h-4" /> New Sale
          </button>
          <button
            onClick={() => setTab('list')}
            className={`px-4 py-2 rounded-full text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
              tab === 'list' ? 'bg-emerald-700 text-white shadow-sm' : 'bg-white text-slate-700 border border-sky-200'
            }`}
          >
            <List className="w-4 h-4" /> Sales List ({activeSales.length})
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
        <div className="bg-white rounded-2xl p-3 border border-sky-100">
          <p className="text-[11px] text-slate-500">Total Sales</p>
          <p className="text-lg font-extrabold text-slate-900">{fmtCur(totals.bill)}</p>
        </div>
        <div className="bg-white rounded-2xl p-3 border border-sky-100">
          <p className="text-[11px] text-slate-500">KG Sold</p>
          <p className="text-lg font-extrabold text-slate-900">{totals.qty}</p>
        </div>
        <div className="bg-white rounded-2xl p-3 border border-purple-100">
          <p className="text-[11px] text-slate-500">Extra Profit</p>
          <p className="text-lg font-extrabold text-purple-700">{fmtCur(totals.extra)}</p>
        </div>
        <div className="bg-emerald-50/70 rounded-2xl p-3 border border-emerald-200">
          <p className="text-[11px] text-emerald-800">Collected</p>
          <p className="text-lg font-extrabold text-emerald-700">{fmtCur(totals.collected)}</p>
        </div>
        <div className="bg-amber-50/70 rounded-2xl p-3 border border-amber-200">
          <p className="text-[11px] text-amber-800">Credit / Pending</p>
          <p className="text-lg font-extrabold text-amber-700">{fmtCur(totals.pending)}</p>
        </div>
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

      {tab === 'new' ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
          {/* Left Form */}
          <div className="lg:col-span-2 bg-white rounded-[24px] border border-sky-100 p-5 space-y-5 shadow-xs">
            {/* 1. Buyer & Details (Optional) */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-extrabold uppercase tracking-wide text-slate-700 flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-sky-600" />
                  1. Buyer &amp; Details (Optional)
                </label>
                <input
                  type="date"
                  value={saleDate}
                  onChange={(e) => setSaleDate(e.target.value)}
                  className="px-2.5 py-1 rounded-xl border border-slate-200 text-xs font-medium"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="relative">
                  <input
                    value={buyerName}
                    onFocus={() => setShowBuyerDrop(true)}
                    onBlur={() => setTimeout(() => setShowBuyerDrop(false), 180)}
                    onChange={(e) => {
                      setBuyerName(e.target.value);
                      setSelectedCustomerId('');
                      setShowBuyerDrop(true);
                    }}
                    placeholder="Buyer Name (Optional)"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-sky-400"
                  />
                  {showBuyerDrop && filteredBuyers.length > 0 && (
                    <div className="absolute z-30 left-0 right-0 mt-1 bg-white rounded-xl border border-sky-200 shadow-lg max-h-48 overflow-y-auto divide-y divide-slate-100">
                      {filteredBuyers.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onMouseDown={() => {
                            setSelectedCustomerId(c.id);
                            setBuyerName(c.full_name || '');
                            setBuyerPhone(c.phone || '');
                            setBuyerHouse(c.house_name || '');
                            setBuyerPlace(c.place || '');
                            setBuyerPin(c.pin_code || '');
                            setShowBuyerDrop(false);
                          }}
                          className="w-full text-left px-3 py-2 hover:bg-sky-50 text-xs cursor-pointer"
                        >
                          <p className="font-bold text-slate-800">{c.full_name}</p>
                          {(c.house_name || c.place || c.phone) && (
                            <p className="text-[10px] text-slate-500">
                              {[c.house_name, c.place, c.phone].filter(Boolean).join(' • ')}
                            </p>
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <input
                  value={buyerPhone}
                  onChange={(e) => setBuyerPhone(e.target.value)}
                  placeholder="Phone (Optional)"
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-sky-400"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  value={buyerHouse}
                  onChange={(e) => setBuyerHouse(e.target.value)}
                  placeholder="House Name (Optional)"
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-sky-400"
                />
                <input
                  value={buyerPlace}
                  onChange={(e) => setBuyerPlace(e.target.value)}
                  placeholder="Place (Optional)"
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-sky-400"
                />
                <input
                  value={buyerPin}
                  onChange={(e) => setBuyerPin(e.target.value)}
                  placeholder="PIN Code (Optional)"
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-sky-400"
                />
              </div>
            </div>

            {/* 2. C/O Seller (Live Autocomplete) */}
            <div className="space-y-1.5">
              <label className="block text-xs font-extrabold uppercase tracking-wide text-slate-700">
                2. C/O (Seller / Volunteer) *
              </label>

              {selectedSeller ? (
                <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-sky-50 border border-sky-300">
                  <div>
                    <p className="text-sm font-extrabold text-[#1e2952]">
                      {selectedSeller.volunteer?.full_name}
                    </p>
                    <p className="text-[11px] text-sky-700 font-medium">
                      {[
                        selectedSeller.volunteer?.volunteer_code,
                        selectedSeller.admission_no ? `Ad: ${selectedSeller.admission_no}` : '',
                        selectedSeller.class_name,
                      ]
                        .filter(Boolean)
                        .join(' • ')}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setYearVolId('');
                      setSellerSearch('');
                      setShowSellerDrop(true);
                    }}
                    className="p-1.5 rounded-full hover:bg-sky-200/70 text-slate-600 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    value={sellerSearch}
                    onFocus={() => setShowSellerDrop(true)}
                    onBlur={() => setTimeout(() => setShowSellerDrop(false), 180)}
                    onChange={(e) => {
                      setSellerSearch(e.target.value);
                      setShowSellerDrop(true);
                    }}
                    placeholder="Type seller name, VOL ID, Ad. No or class..."
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl border-2 border-sky-300 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />

                  {showSellerDrop && (
                    <div className="absolute z-30 left-0 right-0 mt-1 bg-white rounded-xl border border-sky-200 shadow-xl max-h-56 overflow-y-auto divide-y divide-slate-100">
                      {filteredSellers.length === 0 ? (
                        <div className="p-3 text-xs text-slate-400 text-center">No matching volunteer found</div>
                      ) : (
                        filteredSellers.map((s) => (
                          <button
                            key={s.id}
                            type="button"
                            onMouseDown={() => {
                              setYearVolId(s.id);
                              setSellerSearch(s.volunteer?.full_name || '');
                              setShowSellerDrop(false);
                            }}
                            className="w-full text-left px-3.5 py-2.5 hover:bg-sky-50 flex items-center justify-between cursor-pointer"
                          >
                            <div>
                              <p className="text-xs font-extrabold text-slate-900">
                                {s.volunteer?.full_name}
                              </p>
                              <p className="text-[10px] text-slate-500">
                                {[
                                  s.volunteer?.volunteer_code,
                                  s.admission_no ? `Ad: ${s.admission_no}` : '',
                                  s.class_name,
                                ]
                                  .filter(Boolean)
                                  .join(' • ')}
                              </p>
                            </div>
                            <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-sky-100 text-sky-800">
                              {s.category}
                            </span>
                          </button>
                        ))
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* 3. Product & KG */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-extrabold uppercase tracking-wide text-slate-700 mb-1.5">
                  3. Product *
                </label>
                <select
                  value={productId}
                  onChange={(e) => setProductId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-sky-500"
                >
                  <option value="">-- Select Product --</option>
                  {activeProducts.map((p) => {
                    const pid = p.product_id || p.id;
                    const sp = Number(p.selling_price ?? p.unit_selling_price ?? 0);
                    return (
                      <option key={pid} value={pid}>
                        {p.product_name} (₹{sp})
                      </option>
                    );
                  })}
                </select>
              </div>
              <div>
                <label className="block text-xs font-extrabold uppercase tracking-wide text-slate-700 mb-1.5">
                  KG / Qty *
                </label>
                <input
                  type="number"
                  min="0.5"
                  step="0.5"
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-bold focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>
            </div>

            {/* 4. Price Provided */}
            <div className="p-4 rounded-2xl bg-sky-50/60 border border-sky-100 space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <label className="text-xs font-extrabold uppercase tracking-wide text-[#1e2952]">
                  4. Price Provided (₹) — 0 for Credit Sale
                </label>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => setPriceProvided(String(originalPrice))}
                    className="px-2.5 py-1 rounded-lg bg-white border border-sky-200 text-[11px] font-bold text-sky-800 cursor-pointer hover:bg-sky-100"
                  >
                    Exact ({fmtCur(originalPrice)})
                  </button>
                  <button
                    type="button"
                    onClick={() => setPriceProvided('0')}
                    className="px-2.5 py-1 rounded-lg bg-amber-100 border border-amber-200 text-[11px] font-bold text-amber-900 cursor-pointer hover:bg-amber-200"
                  >
                    Credit (₹0)
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="number"
                  min="0"
                  value={priceProvided}
                  onChange={(e) => setPriceProvided(e.target.value)}
                  placeholder="0 = Credit, e.g. 1000"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border-2 border-emerald-400 text-base font-extrabold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-white border border-slate-200 text-xs font-semibold"
                >
                  <option value="cash">Cash</option>
                  <option value="upi">UPI / GPay</option>
                  <option value="bank">Bank Transfer</option>
                </select>
              </div>
            </div>
          </div>

          {/* Right: Automatic Calculation Card */}
          <div className="bg-[#062c22] text-white rounded-[24px] p-5 space-y-4 shadow-lg">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold">Auto Calculation</h2>
              {isCreditSale && (
                <span className="px-2.5 py-0.5 rounded-full bg-amber-400 text-slate-900 text-[10px] font-extrabold uppercase">
                  Credit Sale
                </span>
              )}
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex justify-between text-emerald-100/80">
                <span>Original Price ({qtyNum} × ₹{unitSell})</span>
                <span className="font-bold text-white">{fmtCur(originalPrice)}</span>
              </div>
              {unitProfit > 0 && (
                <div className="flex justify-between text-emerald-300">
                  <span>Base Profit ({qtyNum} × ₹{unitProfit})</span>
                  <span className="font-bold">{fmtCur(baseProfit)}</span>
                </div>
              )}
              <div className="flex justify-between text-purple-300">
                <span>Extra (Auto)</span>
                <span className="font-bold">+ {fmtCur(extraContribution)}</span>
              </div>

              <div className="border-t border-emerald-800 pt-2.5 flex justify-between items-center">
                <span className="text-xs font-bold text-emerald-200">Total Profit</span>
                <span className="text-lg font-black text-emerald-300">{fmtCur(totalProfit)}</span>
              </div>
            </div>

            <div className="rounded-2xl bg-emerald-950/70 border border-emerald-800/80 p-3.5 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-emerald-200/80">Price Provided</span>
                <span className="font-extrabold text-white">{fmtCur(providedNum)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-amber-300">Pending / Credit</span>
                <span className="font-extrabold text-amber-300">{fmtCur(pendingBalance)}</span>
              </div>
            </div>

            <button
              type="button"
              disabled={isReadOnlyYear || saveSaleMutation.isPending}
              onClick={() => saveSaleMutation.mutate()}
              className="w-full py-3.5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-[#05231b] font-extrabold text-sm shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {saveSaleMutation.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{saveSaleMutation.isPending ? 'Saving...' : 'Confirm & Save Sale'}</span>
            </button>
          </div>
        </div>
      ) : (
        /* Sales List Tab */
        <div className="bg-white rounded-[24px] border border-sky-100 p-4 space-y-3 shadow-xs">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              value={listSearch}
              onChange={(e) => setListSearch(e.target.value)}
              placeholder="Search by C/O seller, buyer, product or code..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-sky-400"
            />
          </div>

          {salesLoading ? (
            <div className="py-12 flex justify-center">
              <Loader2 className="w-6 h-6 animate-spin text-sky-600" />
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
                  {filteredSalesList.map((s) => (
                    <tr key={s.id} className={s.status === 'cancelled' ? 'opacity-45 line-through' : ''}>
                      <td className="py-2.5 px-3">
                        <p className="font-bold text-slate-800">{s.sale_date}</p>
                        <p className="text-[10px] text-slate-400">{s.sale_code}{s.created_at ? " • " + new Date(s.created_at).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true }) : ""}</p>
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-slate-800">{s.volunteer_name}</td>
                      <td className="py-2.5 px-3 text-slate-600">
                        <p className="font-medium text-slate-700">{s.customer_name || 'Walk-in'}</p>
                        {getPlace(s) && <p className="text-[10px] text-slate-400">{getPlace(s)}</p>}
                      </td>
                      <td className="py-2.5 px-3">
                        {(() => {
                          const label = String((s as any).product_label || s.product_name || 'Item');
                          const is500 = /500|half/i.test(label);
                          const isDon = /donat/i.test(label);
                          const qtyKg = Number(s.quantity ?? 0);
                          const totalPkts = isDon ? 0 : is500 ? Math.round(qtyKg * 2) : qtyKg;
                          return (
                            <>
                              <p className="font-bold text-slate-800">{label}</p>
                              {!isDon && (
                                <p className="text-[10px] text-slate-500">
                                  <strong>{totalPkts}</strong> {is500 ? 'pkts (500g)' : 'pkts (1 KG)'} {'\u2022'} {qtyKg} kg
                                </p>
                              )}
                            </>
                          );
                        })()}
                      </td>
                      <td className="py-2.5 px-3 text-right font-bold">
                        {fmtCur(s.final_bill_amount ?? s.total_bill_value ?? 0)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-bold text-emerald-700">
                        {fmtCur(s.amount_paid ?? s.total_paid ?? 0)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-bold text-amber-700">
                        {fmtCur(s.balance_due ?? s.pending_amount ?? 0)}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        {s.status !== 'cancelled' && !isReadOnlyYear && (
                          <div className="inline-flex items-center gap-1">
                          <button
                            onClick={() => setEditTarget(s)}
                            title="Edit Sale"
                            className="p-1.5 rounded-lg text-sky-600 hover:bg-sky-50 cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => {
                              if (confirm('Cancel this sale and restore stock?')) {
                                cancelSaleMutation.mutate(s.id);
                              }
                            }}
                            title="Cancel Sale"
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
      )}
      {editTarget && selectedYear && (
        <EditSaleModal
          sale={editTarget}
          challengeYearId={selectedYear.id}
          onClose={() => setEditTarget(null)}
          onSaved={() => {
            setEditTarget(null);
            qc.invalidateQueries();
          }}
        />
      )}
    </div>
  );
}