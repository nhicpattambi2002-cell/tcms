import { useState, useMemo, type FormEvent } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Package,
  Truck,
  Send,
  RotateCcw,
  AlertTriangle,
  Search,
  Loader2,
  CheckCircle2,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';
import { useYear } from '../../context/YearContext';
import type { YearVolunteer } from '../../types/people';
import type {
  InstitutionStockSummary,
  VolunteerStockSummary,
  StockPurchaseRow,
  StockMovementRow,
} from '../../types/stock';

type StockTab = 'overview' | 'purchase' | 'issue' | 'return' | 'adjust';

export function StockPage() {
  const { hasPermission, isAdmin } = useAuth();
  const { selectedYear, isReadOnlyYear } = useYear();
  const queryClient = useQueryClient();
  const canManageStock = hasPermission('can_manage_stock') && !isReadOnlyYear;
  const canAdjust = isAdmin && !isReadOnlyYear;

  const [tab, setTab] = useState<StockTab>('overview');
  const [volSearch, setVolSearch] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const today = new Date().toISOString().slice(0, 10);

  // Purchase Form
  const [pProdId, setPProdId] = useState('');
  const [pDate, setPDate] = useState(today);
  const [pQty, setPQty] = useState('');
  const [pRate, setPRate] = useState('');
  const [pSupplier, setPSupplier] = useState('');
  const [pInvoice, setPInvoice] = useState('');
  const [pRemarks, setPRemarks] = useState('');

  // Issue Form
  const [iVolId, setIVolId] = useState('');
  const [iProdId, setIProdId] = useState('');
  const [iQty, setIQty] = useState('');
  const [iDate, setIDate] = useState(today);
  const [iRemarks, setIRemarks] = useState('');

  // Return Form
  const [rVolId, setRVolId] = useState('');
  const [rProdId, setRProdId] = useState('');
  const [rQty, setRQty] = useState('');
  const [rDate, setRDate] = useState(today);
  const [rCond, setRCond] = useState<'good' | 'damaged'>('good');
  const [rRemarks, setRRemarks] = useState('');

  // Adjustment Form
  const [aProdId, setAProdId] = useState('');
  const [aType, setAType] = useState<
    'adjustment_damage' | 'adjustment_loss' | 'adjustment_deduct' | 'adjustment_add'
  >('adjustment_damage');
  const [aQty, setAQty] = useState('');
  const [aDate, setADate] = useState(today);
  const [aReason, setAReason] = useState('');
  const [aRemarks, setARemarks] = useState('');

  // 1. Institution Stock Summary
  const { data: instStock = [], isLoading: loadingSummary } = useQuery({
    queryKey: ['inst_stock', selectedYear?.id],
    enabled: Boolean(selectedYear?.id),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('v_institution_stock_summary')
        .select('*')
        .eq('challenge_year_id', selectedYear!.id)
        .order('product_name');
      if (error) throw error;
      return (data ?? []) as InstitutionStockSummary[];
    },
  });

  // 2. Volunteer Stock Summary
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
      return (data ?? []) as VolunteerStockSummary[];
    },
  });

  // 3. Active Year Volunteers (for Issue / Return dropdowns)
  const { data: yearVolunteers = [] } = useQuery({
    queryKey: ['year_volunteers', selectedYear?.id],
    enabled: Boolean(selectedYear?.id),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('year_volunteers')
        .select('*, volunteer:volunteers(*)')
        .eq('challenge_year_id', selectedYear!.id)
        .eq('is_active', true);
      if (error) throw error;
      return (data ?? []) as unknown as YearVolunteer[];
    },
  });

  // 4. Purchase History
  const { data: purchases = [] } = useQuery({
    queryKey: ['stock_purchases', selectedYear?.id],
    enabled: Boolean(selectedYear?.id) && tab === 'purchase',
    queryFn: async () => {
      const { data, error } = await supabase
        .from('stock_purchases')
        .select('*, product:products(name, pack_size, unit)')
        .eq('challenge_year_id', selectedYear!.id)
        .order('purchase_date', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(100);
      if (error) throw error;
      return (data ?? []) as unknown as StockPurchaseRow[];
    },
  });

  // 5. Movements History (filtered per tab)
  const movementFilterTypes = useMemo(() => {
    if (tab === 'issue') return ['issue'];
    if (tab === 'return') return ['return_good', 'return_damaged'];
    if (tab === 'adjust')
      return ['adjustment_damage', 'adjustment_loss', 'adjustment_add', 'adjustment_deduct'];
    return [];
  }, [tab]);

  const { data: movements = [] } = useQuery({
    queryKey: ['stock_movements', selectedYear?.id, tab],
    enabled: Boolean(selectedYear?.id) && movementFilterTypes.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('stock_movements')
        .select(
          '*, product:products(name, pack_size, unit), year_volunteer:year_volunteers(category, volunteer:volunteers(full_name, volunteer_code))'
        )
        .eq('challenge_year_id', selectedYear!.id)
        .in('movement_type', movementFilterTypes)
        .order('movement_date', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(100);
      if (error) throw error;
      return (data ?? []) as unknown as StockMovementRow[];
    },
  });

  const activeProducts = useMemo(() => instStock.filter((p) => p.is_active), [instStock]);

  const totals = useMemo(() => {
    return instStock.reduce(
      (acc, r) => ({
        purchased: acc.purchased + Number(r.purchased_qty),
        issued: acc.issued + Number(r.issued_qty),
        sold: acc.sold + Number(r.sold_qty),
        returnedGood: acc.returnedGood + Number(r.returned_good_qty),
        damagedLost: acc.damagedLost + Number(r.damaged_lost_qty),
        instUsable: acc.instUsable + Number(r.institution_usable_stock),
        volHolding: acc.volHolding + Number(r.volunteer_holding_stock),
      }),
      {
        purchased: 0,
        issued: 0,
        sold: 0,
        returnedGood: 0,
        damagedLost: 0,
        instUsable: 0,
        volHolding: 0,
      }
    );
  }, [instStock]);

  const filteredVolStock = useMemo(() => {
    const q = volSearch.trim().toLowerCase();
    return volStock.filter((v) => {
      if (!q) return true;
      return (
        v.volunteer_name.toLowerCase().includes(q) ||
        v.volunteer_code.toLowerCase().includes(q) ||
        v.product_name.toLowerCase().includes(q)
      );
    });
  }, [volStock, volSearch]);

  const selectedIssueProduct = instStock.find((p) => p.product_id === iProdId);
  const selectedReturnBalance = volStock.find(
    (v) => v.year_volunteer_id === rVolId && v.product_id === rProdId
  );

  const invalidateStock = () => {
    queryClient.invalidateQueries({ queryKey: ['inst_stock', selectedYear?.id] });
    queryClient.invalidateQueries({ queryKey: ['vol_stock', selectedYear?.id] });
    queryClient.invalidateQueries({ queryKey: ['stock_purchases', selectedYear?.id] });
    queryClient.invalidateQueries({ queryKey: ['stock_movements', selectedYear?.id] });
  };

  // Mutations
  const purchaseMutation = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc('record_stock_purchase', {
        p_challenge_year_id: selectedYear!.id,
        p_product_id: pProdId,
        p_purchase_date: pDate,
        p_quantity: Number(pQty),
        p_purchase_rate: Number(pRate),
        p_supplier_name: pSupplier,
        p_invoice_number: pInvoice || null,
        p_remarks: pRemarks || null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      setMsg('Stock purchase recorded successfully!');
      setErr(null);
      setPQty('');
      setPInvoice('');
      setPRemarks('');
      invalidateStock();
    },
    onError: (e: Error) => {
      setErr(e.message);
      setMsg(null);
    },
  });

  const issueMutation = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc('record_stock_issue', {
        p_challenge_year_id: selectedYear!.id,
        p_year_volunteer_id: iVolId,
        p_product_id: iProdId,
        p_quantity: Number(iQty),
        p_movement_date: iDate,
        p_remarks: iRemarks || null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      setMsg('Stock issued to volunteer successfully!');
      setErr(null);
      setIQty('');
      setIRemarks('');
      invalidateStock();
    },
    onError: (e: Error) => {
      setErr(e.message);
      setMsg(null);
    },
  });

  const returnMutation = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc('record_stock_return', {
        p_challenge_year_id: selectedYear!.id,
        p_year_volunteer_id: rVolId,
        p_product_id: rProdId,
        p_quantity: Number(rQty),
        p_movement_date: rDate,
        p_condition: rCond,
        p_remarks: rRemarks || null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      setMsg(
        rCond === 'damaged'
          ? 'Damaged return recorded (excluded from usable stock).'
          : 'Stock return accepted and added back to institution stock!'
      );
      setErr(null);
      setRQty('');
      setRRemarks('');
      invalidateStock();
    },
    onError: (e: Error) => {
      setErr(e.message);
      setMsg(null);
    },
  });

  const adjustMutation = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc('record_stock_adjustment', {
        p_challenge_year_id: selectedYear!.id,
        p_product_id: aProdId,
        p_movement_type: aType,
        p_quantity: Number(aQty),
        p_movement_date: aDate,
        p_reason: aReason,
        p_remarks: aRemarks || null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      setMsg('Approved stock adjustment recorded in audit log!');
      setErr(null);
      setAQty('');
      setAReason('');
      setARemarks('');
      invalidateStock();
    },
    onError: (e: Error) => {
      setErr(e.message);
      setMsg(null);
    },
  });

  const handlePurchase = (e: FormEvent) => {
    e.preventDefault();
    if (!window.confirm(`Confirm stock purchase of ${pQty} units from ${pSupplier}?`)) return;
    purchaseMutation.mutate();
  };

  const handleIssue = (e: FormEvent) => {
    e.preventDefault();
    if (!window.confirm(`Confirm issuing ${iQty} units to selected volunteer?`)) return;
    issueMutation.mutate();
  };

  const handleReturn = (e: FormEvent) => {
    e.preventDefault();
    if (!window.confirm(`Confirm ${rCond.toUpperCase()} return of ${rQty} units?`)) return;
    returnMutation.mutate();
  };

  const handleAdjust = (e: FormEvent) => {
    e.preventDefault();
    if (!window.confirm(`Confirm approved stock adjustment (${aType}) of ${aQty} units?`)) return;
    adjustMutation.mutate();
  };

  const fmt = (n: number) => Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 3 });

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
          03. Stock &amp; Distribution
        </h1>
        <p className="text-sm text-slate-500">
          Tea powder purchases, volunteer issues, returns &amp; audited adjustments ({selectedYear?.year_name})
        </p>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="bg-white rounded-2xl border border-slate-200 p-3.5">
          <p className="text-xs text-slate-500">Purchased</p>
          <p className="text-lg font-bold text-slate-900 mt-0.5">{fmt(totals.purchased)}</p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-3.5">
          <p className="text-xs text-slate-500">Issued</p>
          <p className="text-lg font-bold text-blue-700 mt-0.5">{fmt(totals.issued)}</p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-3.5">
          <p className="text-xs text-slate-500">Sold</p>
          <p className="text-lg font-bold text-emerald-700 mt-0.5">{fmt(totals.sold)}</p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-3.5">
          <p className="text-xs text-slate-500">With Volunteers</p>
          <p className="text-lg font-bold text-amber-700 mt-0.5">{fmt(totals.volHolding)}</p>
        </div>
        <div className="bg-emerald-50 rounded-2xl border border-emerald-200 p-3.5">
          <p className="text-xs text-emerald-800 font-medium">At Institution</p>
          <p className="text-lg font-bold text-emerald-900 mt-0.5">{fmt(totals.instUsable)}</p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-3.5">
          <p className="text-xs text-slate-500">Damaged / Lost</p>
          <p className="text-lg font-bold text-red-600 mt-0.5">{fmt(totals.damagedLost)}</p>
        </div>
      </div>

      {/* Module Sub-Tabs */}
      <div className="bg-white rounded-2xl border border-slate-200 p-1.5 flex flex-wrap gap-1 shadow-xs">
        {[
          { id: 'overview', label: 'Stock Balances', icon: Package },
          { id: 'purchase', label: 'Purchase', icon: Truck },
          { id: 'issue', label: 'Issue to Volunteer', icon: Send },
          { id: 'return', label: 'Return', icon: RotateCcw },
          { id: 'adjust', label: 'Adjustments', icon: AlertTriangle },
        ].map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => {
              setTab(id as StockTab);
              setMsg(null);
              setErr(null);
            }}
            className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold flex items-center gap-1.5 cursor-pointer transition ${
              tab === id ? 'bg-emerald-700 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Icon className="w-4 h-4" />
            {label}
          </button>
        ))}
      </div>

      {msg && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          {msg}
        </div>
      )}
      {err && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
          {err}
        </div>
      )}

      {/* TAB 1: OVERVIEW */}
      {tab === 'overview' && (
        <div className="space-y-5">
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 font-bold text-slate-900 text-sm">
              Product-wise Institutional Stock
            </div>
            {loadingSummary ? (
              <div className="p-8 flex justify-center">
                <Loader2 className="w-6 h-6 animate-spin text-emerald-700" />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="py-3 px-4">Product</th>
                      <th className="py-3 px-4 text-right">Purchased</th>
                      <th className="py-3 px-4 text-right">Issued</th>
                      <th className="py-3 px-4 text-right">Returned (Good)</th>
                      <th className="py-3 px-4 text-right">Sold</th>
                      <th className="py-3 px-4 text-right">With Volunteers</th>
                      <th className="py-3 px-4 text-right">Institution Usable</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {instStock.map((s) => (
                      <tr key={s.product_id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900">{s.product_name}</div>
                          <div className="text-xs text-slate-400">
                            {s.pack_size} {s.brand ? `• ${s.brand}` : ''} • Sell ₹{s.selling_price}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right">{fmt(s.purchased_qty)} {s.unit}</td>
                        <td className="py-3 px-4 text-right">{fmt(s.issued_qty)}</td>
                        <td className="py-3 px-4 text-right">{fmt(s.returned_good_qty)}</td>
                        <td className="py-3 px-4 text-right text-emerald-700 font-medium">{fmt(s.sold_qty)}</td>
                        <td className="py-3 px-4 text-right text-amber-700 font-semibold">{fmt(s.volunteer_holding_stock)}</td>
                        <td className="py-3 px-4 text-right font-bold text-emerald-900 bg-emerald-50/40">
                          {fmt(s.institution_usable_stock)} {s.unit}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <span className="font-bold text-slate-900 text-sm">
                Volunteer-wise Stock Balances
              </span>
              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={volSearch}
                  onChange={(e) => setVolSearch(e.target.value)}
                  placeholder="Search volunteer..."
                  className="w-full pl-9 pr-3 py-1.5 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
            </div>
            {filteredVolStock.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-400">
                No stock issued to volunteers yet in {selectedYear?.year_name}.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="py-3 px-4">Volunteer</th>
                      <th className="py-3 px-4">Product</th>
                      <th className="py-3 px-4 text-right">Issued</th>
                      <th className="py-3 px-4 text-right">Sold</th>
                      <th className="py-3 px-4 text-right">Returned</th>
                      <th className="py-3 px-4 text-right">Remaining</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredVolStock.map((v) => (
                      <tr key={`${v.year_volunteer_id}-${v.product_id}`}>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900">{v.volunteer_name}</div>
                          <div className="text-xs text-slate-400">
                            {v.volunteer_code} • {v.volunteer_category}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-slate-600">
                          {v.product_name} ({v.pack_size})
                        </td>
                        <td className="py-3 px-4 text-right">{fmt(v.issued_qty)}</td>
                        <td className="py-3 px-4 text-right text-emerald-700">{fmt(v.sold_qty)}</td>
                        <td className="py-3 px-4 text-right">
                          {fmt(Number(v.returned_good_qty) + Number(v.returned_damaged_qty))}
                        </td>
                        <td className="py-3 px-4 text-right font-bold text-amber-800">
                          {fmt(v.remaining_stock)} {v.unit}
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

      {/* TAB 2: STOCK PURCHASE */}
      {tab === 'purchase' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {canManageStock && (
            <form
              onSubmit={handlePurchase}
              className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3.5 h-fit"
            >
              <h2 className="font-bold text-slate-900">Record Stock Purchase</h2>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Product *</label>
                <select
                  required
                  value={pProdId}
                  onChange={(e) => {
                    setPProdId(e.target.value);
                    const found = activeProducts.find((p) => p.product_id === e.target.value);
                    if (found) setPRate(String(found.purchase_cost));
                  }}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
                >
                  <option value="">Select Product</option>
                  {activeProducts.map((p) => (
                    <option key={p.product_id} value={p.product_id}>
                      {p.product_name} ({p.pack_size})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Date *</label>
                  <input
                    type="date"
                    required
                    value={pDate}
                    onChange={(e) => setPDate(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Quantity *</label>
                  <input
                    type="number"
                    step="0.001"
                    min="0.001"
                    required
                    value={pQty}
                    onChange={(e) => setPQty(e.target.value)}
                    placeholder="e.g., 100"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Purchase Rate (₹) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={pRate}
                    onChange={(e) => setPRate(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Total Amount</label>
                  <div className="px-3 py-2.5 rounded-xl bg-slate-100 text-sm font-bold text-slate-900">
                    ₹{(Number(pQty || 0) * Number(pRate || 0)).toLocaleString('en-IN')}
                  </div>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Supplier Name *</label>
                <input
                  required
                  value={pSupplier}
                  onChange={(e) => setPSupplier(e.target.value)}
                  placeholder="Tea estate / wholesale supplier"
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Invoice No</label>
                  <input
                    value={pInvoice}
                    onChange={(e) => setPInvoice(e.target.value)}
                    placeholder="Optional"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Remarks</label>
                  <input
                    value={pRemarks}
                    onChange={(e) => setPRemarks(e.target.value)}
                    placeholder="Optional"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={purchaseMutation.isPending}
                className="w-full py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold cursor-pointer"
              >
                {purchaseMutation.isPending ? 'Saving...' : 'Save Stock Purchase'}
              </button>
            </form>
          )}

          <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 font-bold text-sm">
              Purchase History
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="py-3 px-4">ID &amp; Date</th>
                    <th className="py-3 px-4">Product</th>
                    <th className="py-3 px-4">Supplier</th>
                    <th className="py-3 px-4 text-right">Qty</th>
                    <th className="py-3 px-4 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {purchases.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-slate-400">
                        No stock purchases recorded yet.
                      </td>
                    </tr>
                  ) : (
                    purchases.map((p) => (
                      <tr key={p.id}>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900">{p.purchase_code}</div>
                          <div className="text-xs text-slate-400">{p.purchase_date}</div>
                        </td>
                        <td className="py-3 px-4">
                          {p.product.name} ({p.product.pack_size})
                        </td>
                        <td className="py-3 px-4 text-slate-600">{p.supplier_name}</td>
                        <td className="py-3 px-4 text-right font-medium">
                          {fmt(p.quantity)} {p.product.unit}
                        </td>
                        <td className="py-3 px-4 text-right font-bold text-slate-900">
                          ₹{Number(p.total_amount).toLocaleString('en-IN')}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: STOCK ISSUE */}
      {tab === 'issue' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {canManageStock && (
            <form
              onSubmit={handleIssue}
              className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3.5 h-fit"
            >
              <h2 className="font-bold text-slate-900">Issue Stock to Volunteer</h2>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Volunteer *</label>
                <select
                  required
                  value={iVolId}
                  onChange={(e) => setIVolId(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
                >
                  <option value="">Select Volunteer</option>
                  {yearVolunteers.map((yv) => (
                    <option key={yv.id} value={yv.id}>
                      {yv.volunteer.full_name} ({yv.volunteer.volunteer_code} • {yv.category})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Product *</label>
                <select
                  required
                  value={iProdId}
                  onChange={(e) => setIProdId(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
                >
                  <option value="">Select Product</option>
                  {activeProducts.map((p) => (
                    <option key={p.product_id} value={p.product_id}>
                      {p.product_name} ({p.pack_size}) — Avail: {fmt(p.institution_usable_stock)} {p.unit}
                    </option>
                  ))}
                </select>
              </div>
              {selectedIssueProduct && (
                <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-800 text-xs font-semibold">
                  Available at Institution: {fmt(selectedIssueProduct.institution_usable_stock)}{' '}
                  {selectedIssueProduct.unit}
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Date *</label>
                  <input
                    type="date"
                    required
                    value={iDate}
                    onChange={(e) => setIDate(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Quantity *</label>
                  <input
                    type="number"
                    step="0.001"
                    min="0.001"
                    max={selectedIssueProduct?.institution_usable_stock ?? undefined}
                    required
                    value={iQty}
                    onChange={(e) => setIQty(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Remarks</label>
                <input
                  value={iRemarks}
                  onChange={(e) => setIRemarks(e.target.value)}
                  placeholder="Optional notes"
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={issueMutation.isPending}
                className="w-full py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold cursor-pointer"
              >
                {issueMutation.isPending ? 'Issuing...' : 'Issue Stock'}
              </button>
            </form>
          )}

          <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 font-bold text-sm">
              Stock Issue History
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="py-3 px-4">ID &amp; Date</th>
                    <th className="py-3 px-4">Volunteer</th>
                    <th className="py-3 px-4">Product</th>
                    <th className="py-3 px-4 text-right">Qty</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {movements.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-8 text-center text-slate-400">
                        No stock issues recorded yet.
                      </td>
                    </tr>
                  ) : (
                    movements.map((m) => (
                      <tr key={m.id}>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900">{m.movement_code}</div>
                          <div className="text-xs text-slate-400">{m.movement_date}</div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-medium text-slate-900">
                            {m.year_volunteer?.volunteer.full_name ?? '—'}
                          </div>
                          <div className="text-xs text-slate-400">
                            {m.year_volunteer?.category}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-slate-600">
                          {m.product.name} ({m.product.pack_size})
                        </td>
                        <td className="py-3 px-4 text-right font-bold text-blue-700">
                          {fmt(m.quantity)} {m.product.unit}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: STOCK RETURN */}
      {tab === 'return' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {canManageStock && (
            <form
              onSubmit={handleReturn}
              className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3.5 h-fit"
            >
              <h2 className="font-bold text-slate-900">Record Stock Return</h2>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Volunteer *</label>
                <select
                  required
                  value={rVolId}
                  onChange={(e) => setRVolId(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
                >
                  <option value="">Select Volunteer</option>
                  {yearVolunteers.map((yv) => (
                    <option key={yv.id} value={yv.id}>
                      {yv.volunteer.full_name} ({yv.volunteer.volunteer_code})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Product *</label>
                <select
                  required
                  value={rProdId}
                  onChange={(e) => setRProdId(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
                >
                  <option value="">Select Product</option>
                  {instStock.map((p) => (
                    <option key={p.product_id} value={p.product_id}>
                      {p.product_name} ({p.pack_size})
                    </option>
                  ))}
                </select>
              </div>
              {rVolId && rProdId && (
                <div className="p-2.5 rounded-xl bg-amber-50 text-amber-900 text-xs font-semibold">
                  Volunteer Remaining Stock: {fmt(selectedReturnBalance?.remaining_stock ?? 0)}{' '}
                  {selectedReturnBalance?.unit ?? ''}
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Date *</label>
                  <input
                    type="date"
                    required
                    value={rDate}
                    onChange={(e) => setRDate(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Quantity *</label>
                  <input
                    type="number"
                    step="0.001"
                    min="0.001"
                    max={selectedReturnBalance?.remaining_stock ?? undefined}
                    required
                    value={rQty}
                    onChange={(e) => setRQty(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Condition *</label>
                <select
                  value={rCond}
                  onChange={(e) => setRCond(e.target.value as 'good' | 'damaged')}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
                >
                  <option value="good">Good / Resellable (Adds to Usable Stock)</option>
                  <option value="damaged">Damaged / Unusable (Tracked Separately)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Remarks</label>
                <input
                  value={rRemarks}
                  onChange={(e) => setRRemarks(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={returnMutation.isPending}
                className="w-full py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold cursor-pointer"
              >
                {returnMutation.isPending ? 'Recording...' : 'Record Stock Return'}
              </button>
            </form>
          )}

          <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 font-bold text-sm">
              Return History
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="py-3 px-4">ID &amp; Date</th>
                    <th className="py-3 px-4">Volunteer</th>
                    <th className="py-3 px-4">Condition</th>
                    <th className="py-3 px-4 text-right">Qty</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {movements.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-8 text-center text-slate-400">
                        No returns recorded yet.
                      </td>
                    </tr>
                  ) : (
                    movements.map((m) => (
                      <tr key={m.id}>
                        <td className="py-3 px-4">
                          <div className="font-semibold">{m.movement_code}</div>
                          <div className="text-xs text-slate-400">{m.movement_date}</div>
                        </td>
                        <td className="py-3 px-4">
                          {m.year_volunteer?.volunteer.full_name ?? '—'}
                          <div className="text-xs text-slate-400">{m.product.name}</div>
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                              m.movement_type === 'return_damaged'
                                ? 'bg-red-50 text-red-700'
                                : 'bg-emerald-50 text-emerald-700'
                            }`}
                          >
                            {m.movement_type === 'return_damaged' ? 'Damaged' : 'Good'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right font-bold">
                          {fmt(m.quantity)} {m.product.unit}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: APPROVED ADJUSTMENTS */}
      {tab === 'adjust' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {canAdjust ? (
            <form
              onSubmit={handleAdjust}
              className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3.5 h-fit"
            >
              <h2 className="font-bold text-slate-900">Approved Stock Adjustment</h2>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Product *</label>
                <select
                  required
                  value={aProdId}
                  onChange={(e) => setAProdId(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
                >
                  <option value="">Select Product</option>
                  {instStock.map((p) => (
                    <option key={p.product_id} value={p.product_id}>
                      {p.product_name} ({p.pack_size}) — Avail: {fmt(p.institution_usable_stock)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Adjustment Type *</label>
                <select
                  value={aType}
                  onChange={(e) => setAType(e.target.value as typeof aType)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
                >
                  <option value="adjustment_damage">Damaged Stock (-)</option>
                  <option value="adjustment_loss">Lost Stock (-)</option>
                  <option value="adjustment_deduct">Stock Correction (- Deduct)</option>
                  <option value="adjustment_add">Stock Correction (+ Add)</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Date *</label>
                  <input
                    type="date"
                    required
                    value={aDate}
                    onChange={(e) => setADate(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Quantity *</label>
                  <input
                    type="number"
                    step="0.001"
                    min="0.001"
                    required
                    value={aQty}
                    onChange={(e) => setAQty(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Reason (Mandatory) *</label>
                <input
                  required
                  value={aReason}
                  onChange={(e) => setAReason(e.target.value)}
                  placeholder="e.g., Torn packets during transport"
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Remarks</label>
                <input
                  value={aRemarks}
                  onChange={(e) => setARemarks(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={adjustMutation.isPending}
                className="w-full py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-sm font-semibold cursor-pointer"
              >
                {adjustMutation.isPending ? 'Approving...' : 'Approve & Save Adjustment'}
              </button>
            </form>
          ) : (
            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-5 text-sm text-amber-900 h-fit">
              Only Administrators can approve stock adjustments.
            </div>
          )}

          <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 font-bold text-sm">
              Adjustment Audit History
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="py-3 px-4">ID &amp; Date</th>
                    <th className="py-3 px-4">Product &amp; Reason</th>
                    <th className="py-3 px-4">Type</th>
                    <th className="py-3 px-4 text-right">Qty</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {movements.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-8 text-center text-slate-400">
                        No stock adjustments recorded.
                      </td>
                    </tr>
                  ) : (
                    movements.map((m) => (
                      <tr key={m.id}>
                        <td className="py-3 px-4">
                          <div className="font-semibold">{m.movement_code}</div>
                          <div className="text-xs text-slate-400">{m.movement_date}</div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-medium text-slate-900">{m.product.name}</div>
                          <div className="text-xs text-slate-500">{m.reason}</div>
                        </td>
                        <td className="py-3 px-4 text-xs font-semibold uppercase text-amber-800">
                          {m.movement_type.replace('adjustment_', '')}
                        </td>
                        <td className="py-3 px-4 text-right font-bold">
                          {fmt(m.quantity)} {m.product.unit}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}