import { useState, useMemo, type FormEvent } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ShoppingBag,
  PlusCircle,
  Search,
  UserPlus,
  Printer,
  Share2,
  XCircle,
  X,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Receipt,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';
import { useYear } from '../../context/YearContext';
import { VOLUNTEER_CATEGORIES, type YearVolunteer, type Customer, type InstitutionSettings } from '../../types/people';
import type { InstitutionStockSummary, VolunteerStockSummary } from '../../types/stock';
import type { SaleSummaryRow } from '../../types/sales';

type SalesTab = 'new' | 'list';

export function SalesPage() {
  const { user, hasPermission, isAdmin } = useAuth();
  const { selectedYear, isReadOnlyYear } = useYear();
  const queryClient = useQueryClient();
  const canRecordSale = hasPermission('can_record_sales') && !isReadOnlyYear;
  const canCancelSale = isAdmin && !isReadOnlyYear;

  const [tab, setTab] = useState<SalesTab>(canRecordSale ? 'new' : 'list');
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const today = new Date().toISOString().slice(0, 10);

  // New Sale Form State
  const [sellerSearch, setSellerSearch] = useState('');
  const [yearVolId, setYearVolId] = useState('');
  const [custSearch, setCustSearch] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [productId, setProductId] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [saleDate, setSaleDate] = useState(today);
  const [extraContribution, setExtraContribution] = useState('0');
  const [discountAmount, setDiscountAmount] = useState('0');
  const [amountReceived, setAmountReceived] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'upi' | 'bank' | 'other'>('cash');
  const [collectionChannel, setCollectionChannel] = useState<'volunteer' | 'institution_direct'>('volunteer');
  const [transactionRef, setTransactionRef] = useState('');
  const [remarks, setRemarks] = useState('');
  const [clientReqId, setClientReqId] = useState(() => crypto.randomUUID());

  // Inline Quick-Add Customer State
  const [quickCustOpen, setQuickCustOpen] = useState(false);
  const [qcName, setQcName] = useState('');
  const [qcPhone, setQcPhone] = useState('');
  const [qcPlace, setQcPlace] = useState('');
  const [qcAddress, setQcAddress] = useState('');
  const [qcAllowShared, setQcAllowShared] = useState(false);

  // Sales List Filters
  const [listSearch, setListSearch] = useState('');
  const [catFilter, setCatFilter] = useState('all');
  const [prodFilter, setProdFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  // Receipt & Cancel Modals
  const [receiptSale, setReceiptSale] = useState<SaleSummaryRow | null>(null);
  const [cancelTarget, setCancelTarget] = useState<SaleSummaryRow | null>(null);
  const [cancelReason, setCancelReason] = useState('');

  // Queries
  const { data: sales = [], isLoading: loadingSales } = useQuery({
    queryKey: ['sales_summary', selectedYear?.id],
    enabled: Boolean(selectedYear?.id),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('v_sales_summary')
        .select('*')
        .eq('challenge_year_id', selectedYear!.id)
        .order('sale_date', { ascending: false })
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data ?? []) as SaleSummaryRow[];
    },
  });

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

  const { data: customers = [] } = useQuery({
    queryKey: ['customers'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('customers')
        .select('*')
        .order('full_name');
      if (error) throw error;
      return (data ?? []) as Customer[];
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
      return (data ?? []) as InstitutionStockSummary[];
    },
  });

  const { data: volStock = [] } = useQuery({
    queryKey: ['vol_stock', selectedYear?.id],
    enabled: Boolean(selectedYear?.id),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('v_volunteer_stock_summary')
        .select('*')
        .eq('challenge_year_id', selectedYear!.id);
      if (error) throw error;
      return (data ?? []) as VolunteerStockSummary[];
    },
  });

  const { data: instSettings } = useQuery({
    queryKey: ['institution_settings'],
    queryFn: async () => {
      const { data } = await supabase.from('institution_settings').select('*').eq('id', 1).single();
      return data as InstitutionSettings | null;
    },
  });

  // Derived Values for New Sale Form
  const activeProducts = useMemo(() => products.filter((p) => p.is_active), [products]);

  const filteredSellers = useMemo(() => {
    const q = sellerSearch.trim().toLowerCase();
    return yearVolunteers.filter((yv) => {
      if (!q) return true;
      return (
        yv.volunteer.full_name.toLowerCase().includes(q) ||
        yv.volunteer.volunteer_code.toLowerCase().includes(q) ||
        (yv.volunteer.phone ?? '').includes(q) ||
        (yv.class_name ?? '').toLowerCase().includes(q)
      );
    });
  }, [yearVolunteers, sellerSearch]);

  const filteredCustomerOptions = useMemo(() => {
    const q = custSearch.trim().toLowerCase();
    return customers.filter((c) => {
      if (!q) return true;
      return (
        c.full_name.toLowerCase().includes(q) ||
        (c.phone ?? '').includes(q) ||
        c.customer_code.toLowerCase().includes(q) ||
        (c.place ?? '').toLowerCase().includes(q)
      );
    });
  }, [customers, custSearch]);

  const selectedSeller = yearVolunteers.find((yv) => yv.id === yearVolId);
  const selectedProduct = activeProducts.find((p) => p.product_id === productId);
  const selectedSellerStock = useMemo(() => {
    if (!yearVolId || !productId) return 0;
    const row = volStock.find(
      (v) => v.year_volunteer_id === yearVolId && v.product_id === productId
    );
    return Number(row?.remaining_stock ?? 0);
  }, [volStock, yearVolId, productId]);

  const qtyNum = Math.max(Number(quantity || 0), 0);
  const unitPrice = Number(selectedProduct?.selling_price ?? 0);
  const unitProfit = Number(selectedProduct?.standard_profit ?? 0);
  const stdSalesValue = Math.round(qtyNum * unitPrice * 100) / 100;
  const stdProfitTotal = Math.round(qtyNum * unitProfit * 100) / 100;
  const discNum = Math.max(Number(discountAmount || 0), 0);
  const extraNum = Math.max(Number(extraContribution || 0), 0);
  const finalBill = Math.max(Math.round((stdSalesValue - discNum + extraNum) * 100) / 100, 0);
  const recvNum = Math.max(Number(amountReceived || 0), 0);
  const pendingPreview = Math.max(Math.round((finalBill - recvNum) * 100) / 100, 0);
  const excessPreview = Math.max(Math.round((recvNum - finalBill) * 100) / 100, 0);

  // Duplicate phone check for inline quick-add customer
  const qcDuplicates = useMemo(() => {
    const clean = qcPhone.replace(/\D/g, '');
    if (clean.length < 7) return [];
    return customers.filter((c) => {
      const ex = (c.phone ?? '').replace(/\D/g, '');
      return ex.length >= 7 && ex === clean;
    });
  }, [qcPhone, customers]);

  // KPI Totals (Active Sales Only)
  const kpis = useMemo(() => {
    return sales
      .filter((s) => s.status === 'active')
      .reduce(
        (acc, s) => ({
          count: acc.count + 1,
          qty: acc.qty + Number(s.quantity),
          bill: acc.bill + Number(s.final_bill_amount),
          extra: acc.extra + Number(s.extra_contribution),
          paid: acc.paid + Number(s.amount_paid),
          pending: acc.pending + Number(s.pending_amount),
        }),
        { count: 0, qty: 0, bill: 0, extra: 0, paid: 0, pending: 0 }
      );
  }, [sales]);

  // Filtered Sales List
  const filteredSales = useMemo(() => {
    const q = listSearch.trim().toLowerCase();
    return sales.filter((s) => {
      if (catFilter !== 'all' && s.seller_category !== catFilter) return false;
      if (prodFilter !== 'all' && s.product_id !== prodFilter) return false;
      if (statusFilter !== 'all' && s.payment_status !== statusFilter) return false;
      if (dateFrom && s.sale_date < dateFrom) return false;
      if (dateTo && s.sale_date > dateTo) return false;
      if (!q) return true;
      return (
        s.sale_code.toLowerCase().includes(q) ||
        s.customer_name.toLowerCase().includes(q) ||
        (s.customer_phone ?? '').toLowerCase().includes(q) ||
        s.seller_name.toLowerCase().includes(q) ||
        s.seller_code.toLowerCase().includes(q)
      );
    });
  }, [sales, listSearch, catFilter, prodFilter, statusFilter, dateFrom, dateTo]);

  // Mutations
  const quickCustomerMutation = useMutation({
    mutationFn: async () => {
      if (!qcName.trim()) throw new Error('Customer name is required');
      if (qcDuplicates.length > 0 && !qcAllowShared) {
        throw new Error('Duplicate mobile number found. Select existing customer or confirm shared phone.');
      }
      const { data, error } = await supabase
        .from('customers')
        .insert({
          full_name: qcName.trim(),
          phone: qcPhone.trim() || null,
          place: qcPlace.trim() || null,
          address: qcAddress.trim() || null,
          allow_shared_phone: qcAllowShared,
          created_by: user?.id,
        })
        .select()
        .single();
      if (error) throw error;
      return data as Customer;
    },
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ['customers'] });
      setCustomerId(created.id);
      setQuickCustOpen(false);
      setQcName('');
      setQcPhone('');
      setQcPlace('');
      setQcAddress('');
      setQcAllowShared(false);
      setErr(null);
    },
    onError: (e: Error) => setErr(e.message),
  });

  const recordSaleMutation = useMutation({
    mutationFn: async () => {
      if (!selectedYear) throw new Error('No active challenge year');
      if (!yearVolId) throw new Error('Please select a Seller / Volunteer');
      if (!customerId) throw new Error('Please select or add a Customer');
      if (!productId) throw new Error('Please select a Product');
      if (qtyNum <= 0) throw new Error('Quantity must be greater than 0');
      if (qtyNum > selectedSellerStock) {
        throw new Error(`Insufficient volunteer stock! Available: ${selectedSellerStock}`);
      }

      const { data: saleId, error } = await supabase.rpc('record_sale', {
        p_challenge_year_id: selectedYear.id,
        p_year_volunteer_id: yearVolId,
        p_customer_id: customerId,
        p_product_id: productId,
        p_quantity: qtyNum,
        p_sale_date: saleDate,
        p_extra_contribution: extraNum,
        p_discount_amount: discNum,
        p_amount_received: recvNum,
        p_payment_method: paymentMethod,
        p_collection_channel: collectionChannel,
        p_transaction_ref: transactionRef || null,
        p_remarks: remarks || null,
        p_client_request_id: clientReqId,
      });
      if (error) throw error;
      return saleId as string;
    },
    onSuccess: async (newSaleId) => {
      setMsg('Sale recorded successfully! Stock & payment ledgers updated.');
      setErr(null);
      setQuantity('1');
      setExtraContribution('0');
      setDiscountAmount('0');
      setAmountReceived('');
      setTransactionRef('');
      setRemarks('');
      setCustomerId('');
      setCustSearch('');
      setClientReqId(crypto.randomUUID());

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['sales_summary', selectedYear?.id] }),
        queryClient.invalidateQueries({ queryKey: ['inst_stock', selectedYear?.id] }),
        queryClient.invalidateQueries({ queryKey: ['vol_stock', selectedYear?.id] }),
      ]);

      const { data: freshSale } = await supabase
        .from('v_sales_summary')
        .select('*')
        .eq('id', newSaleId)
        .single();
      if (freshSale) setReceiptSale(freshSale as SaleSummaryRow);
    },
    onError: (e: Error) => {
      setErr(e.message);
      setMsg(null);
    },
  });

  const cancelSaleMutation = useMutation({
    mutationFn: async () => {
      if (!cancelTarget) return;
      const { error } = await supabase.rpc('cancel_sale', {
        p_sale_id: cancelTarget.id,
        p_reason: cancelReason,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      setMsg(`Sale ${cancelTarget?.sale_code} cancelled & stock restored with audit trail.`);
      setErr(null);
      setCancelTarget(null);
      setCancelReason('');
      queryClient.invalidateQueries({ queryKey: ['sales_summary', selectedYear?.id] });
      queryClient.invalidateQueries({ queryKey: ['inst_stock', selectedYear?.id] });
      queryClient.invalidateQueries({ queryKey: ['vol_stock', selectedYear?.id] });
    },
    onError: (e: Error) => setErr(e.message),
  });

  const handleSaleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setErr(null);
    setMsg(null);
    const summaryText = `Confirm Sale?\nProduct: ${selectedProduct?.product_name} (${qtyNum})\nFinal Bill: ₹${finalBill}\nReceived: ₹${recvNum} | Pending: ₹${pendingPreview}`;
    if (!window.confirm(summaryText)) return;
    recordSaleMutation.mutate();
  };

  const shareReceiptWhatsApp = (s: SaleSummaryRow) => {
    const instName = instSettings?.institution_name || 'Tea Challenge Management System';
    const text = [
      `*${instName}*`,
      `Receipt: *${s.sale_code}* | Date: ${s.sale_date}`,
      `Customer: ${s.customer_name}`,
      `Seller: ${s.seller_name} (${s.seller_category})`,
      `Item: ${s.product_label} × ${s.quantity} ${s.unit}`,
      `Standard Value: ₹${s.standard_sales_value}`,
      s.extra_contribution > 0 ? `Extra Contribution: ₹${s.extra_contribution}` : null,
      s.discount_amount > 0 ? `Discount: -₹${s.discount_amount}` : null,
      `*Final Bill: ₹${s.final_bill_amount}*`,
      `Paid: ₹${s.amount_paid} | Pending: ₹${s.pending_amount}`,
      instSettings?.receipt_footer || 'Thank you for supporting our Tea Challenge!',
    ]
      .filter(Boolean)
      .join('\n');
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank');
  };

  const fmtCur = (n: number) => `₹${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="print:hidden flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">04. Sales</h1>
          <p className="text-sm text-slate-500">
            Record tea sales with seller, customer, extra contribution &amp; instant stock sync ({selectedYear?.year_name})
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-1 inline-flex gap-1 self-start">
          {canRecordSale && (
            <button
              onClick={() => { setTab('new'); setMsg(null); setErr(null); }}
              className={`px-4 py-2 rounded-xl text-sm font-semibold flex items-center gap-1.5 cursor-pointer ${
                tab === 'new' ? 'bg-emerald-700 text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <PlusCircle className="w-4 h-4" />
              New Sale
            </button>
          )}
          <button
            onClick={() => { setTab('list'); setMsg(null); setErr(null); }}
            className={`px-4 py-2 rounded-xl text-sm font-semibold flex items-center gap-1.5 cursor-pointer ${
              tab === 'list' ? 'bg-emerald-700 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <ShoppingBag className="w-4 h-4" />
            Sales List ({kpis.count})
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="print:hidden grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div className="bg-white rounded-2xl border border-slate-200 p-3.5">
          <p className="text-xs text-slate-500">Total Bill Value</p>
          <p className="text-lg font-bold text-slate-900">{fmtCur(kpis.bill)}</p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-3.5">
          <p className="text-xs text-slate-500">Qty Sold</p>
          <p className="text-lg font-bold text-slate-900">{kpis.qty.toLocaleString('en-IN')}</p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-3.5">
          <p className="text-xs text-slate-500">Extra Contribution</p>
          <p className="text-lg font-bold text-purple-700">{fmtCur(kpis.extra)}</p>
        </div>
        <div className="bg-emerald-50 rounded-2xl border border-emerald-200 p-3.5">
          <p className="text-xs text-emerald-800">Collected</p>
          <p className="text-lg font-bold text-emerald-900">{fmtCur(kpis.paid)}</p>
        </div>
        <div className="bg-amber-50 rounded-2xl border border-amber-200 p-3.5">
          <p className="text-xs text-amber-800">Pending</p>
          <p className="text-lg font-bold text-amber-900">{fmtCur(kpis.pending)}</p>
        </div>
      </div>

      {msg && (
        <div className="print:hidden p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          {msg}
        </div>
      )}
      {err && (
        <div className="print:hidden p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
          {err}
        </div>
      )}

      {/* TAB 1: NEW SALE ENTRY */}
      {tab === 'new' && canRecordSale && (
        <form onSubmit={handleSaleSubmit} className="print:hidden grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-5 space-y-5">
            {/* A. Seller Section */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wide">
                  1. Seller / Volunteer *
                </h2>
                <input
                  type="date"
                  value={saleDate}
                  onChange={(e) => setSaleDate(e.target.value)}
                  className="px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-medium"
                />
              </div>
              <input
                type="text"
                value={sellerSearch}
                onChange={(e) => setSellerSearch(e.target.value)}
                placeholder="Quick filter seller by name, ID or class..."
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
              <select
                required
                value={yearVolId}
                onChange={(e) => setYearVolId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
              >
                <option value="">-- Select Seller / Volunteer --</option>
                {filteredSellers.map((yv) => (
                  <option key={yv.id} value={yv.id}>
                    {yv.volunteer.full_name} ({yv.volunteer.volunteer_code}) — {yv.category.toUpperCase()}
                    {yv.class_name ? ` • ${yv.class_name}` : ''}
                  </option>
                ))}
              </select>
              {selectedSeller && (
                <div className="flex flex-wrap gap-2 text-xs">
                  <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800 font-semibold">
                    Category: {selectedSeller.category.toUpperCase()}
                  </span>
                  {selectedSeller.class_name && (
                    <span className="px-2.5 py-1 rounded-full bg-blue-50 text-blue-800 font-medium">
                      Class: {selectedSeller.class_name}
                    </span>
                  )}
                  {selectedSeller.department && (
                    <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-700">
                      Dept: {selectedSeller.department}
                    </span>
                  )}
                </div>
              )}
            </div>

            <hr className="border-slate-100" />

            {/* B. Customer Section */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wide">
                  2. Customer / Buyer *
                </h2>
                <button
                  type="button"
                  onClick={() => setQuickCustOpen(!quickCustOpen)}
                  className="text-xs font-semibold text-emerald-700 hover:text-emerald-900 flex items-center gap-1 cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  {quickCustOpen ? 'Close Quick Add' : '+ Quick Add Customer'}
                </button>
              </div>

              {!quickCustOpen ? (
                <>
                  <input
                    type="text"
                    value={custSearch}
                    onChange={(e) => setCustSearch(e.target.value)}
                    placeholder="Search existing customer by name, mobile, place..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                  <select
                    required
                    value={customerId}
                    onChange={(e) => setCustomerId(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  >
                    <option value="">-- Select Existing Customer --</option>
                    {filteredCustomerOptions.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.full_name} {c.phone ? `• ${c.phone}` : ''} {c.place ? `(${c.place})` : ''}
                      </option>
                    ))}
                  </select>
                </>
              ) : (
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                  <p className="text-xs font-bold text-slate-800">Quick Register New Customer</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input
                      value={qcName}
                      onChange={(e) => setQcName(e.target.value)}
                      placeholder="Customer Full Name *"
                      className="px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                    />
                    <input
                      value={qcPhone}
                      onChange={(e) => setQcPhone(e.target.value)}
                      placeholder="Mobile Number"
                      className="px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                    />
                    <input
                      value={qcPlace}
                      onChange={(e) => setQcPlace(e.target.value)}
                      placeholder="Place / Location"
                      className="px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                    />
                    <input
                      value={qcAddress}
                      onChange={(e) => setQcAddress(e.target.value)}
                      placeholder="Address (Optional)"
                      className="px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                    />
                  </div>
                  {qcDuplicates.length > 0 && (
                    <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1.5">
                      <div className="flex items-center gap-1.5 font-semibold">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        Existing customer found with this phone:
                      </div>
                      {qcDuplicates.map((d) => (
                        <div key={d.id} className="flex justify-between items-center bg-white px-2 py-1 rounded">
                          <span>{d.full_name} ({d.place || 'No place'})</span>
                          <button
                            type="button"
                            onClick={() => {
                              setCustomerId(d.id);
                              setQuickCustOpen(false);
                            }}
                            className="text-emerald-700 font-bold underline cursor-pointer"
                          >
                            Use Existing
                          </button>
                        </div>
                      ))}
                      <label className="flex items-center gap-1.5 pt-1">
                        <input
                          type="checkbox"
                          checked={qcAllowShared}
                          onChange={(e) => setQcAllowShared(e.target.checked)}
                        />
                        Allow shared phone number
                      </label>
                    </div>
                  )}
                  <button
                    type="button"
                    disabled={quickCustomerMutation.isPending}
                    onClick={() => quickCustomerMutation.mutate()}
                    className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
                  >
                    {quickCustomerMutation.isPending ? 'Saving...' : 'Save & Select Customer'}
                  </button>
                </div>
              )}
            </div>

            <hr className="border-slate-100" />

            {/* C. Product & Quantity */}
            <div className="space-y-3">
              <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wide">
                3. Product, Pricing &amp; Contribution
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Product *</label>
                  <select
                    required
                    value={productId}
                    onChange={(e) => setProductId(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
                  >
                    <option value="">-- Select Tea Product --</option>
                    {activeProducts.map((p) => {
                      const bal = volStock.find(
                        (v) => v.year_volunteer_id === yearVolId && v.product_id === p.product_id
                      )?.remaining_stock;
                      return (
                        <option key={p.product_id} value={p.product_id}>
                          {p.product_name} ({p.pack_size}) — ₹{p.selling_price}
                          {yearVolId ? ` [Seller Bal: ${bal ?? 0} ${p.unit}]` : ''}
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Quantity {selectedProduct ? `(${selectedProduct.unit})` : ''} *
                  </label>
                  <input
                    type="number"
                    step="0.001"
                    min="0.001"
                    required
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold"
                  />
                </div>
              </div>

              {yearVolId && productId && (
                <div
                  className={`p-2.5 rounded-xl text-xs font-semibold flex items-center justify-between ${
                    qtyNum > selectedSellerStock
                      ? 'bg-red-50 text-red-700 border border-red-200'
                      : 'bg-emerald-50 text-emerald-800'
                  }`}
                >
                  <span>
                    Volunteer Available Stock: {selectedSellerStock} {selectedProduct?.unit}
                  </span>
                  {qtyNum > selectedSellerStock && <span>Exceeds seller stock!</span>}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-purple-800 mb-1">
                    Extra Contribution (₹) — Voluntary Only
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={extraContribution}
                    onChange={(e) => setExtraContribution(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-purple-300 bg-purple-50/30 text-sm font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Discount (₹) (Optional)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={discountAmount}
                    onChange={(e) => setDiscountAmount(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>
            </div>

            <hr className="border-slate-100" />

            {/* D. Initial Payment Section */}
            <div className="space-y-3">
              <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wide">
                4. Payment Received Now (Optional / Partial Allowed)
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Amount Received (₹)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={amountReceived}
                    onChange={(e) => setAmountReceived(e.target.value)}
                    placeholder="0 for credit sale"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-emerald-400 text-sm font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Method</label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as typeof paymentMethod)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
                  >
                    <option value="cash">Cash</option>
                    <option value="upi">UPI / GPay</option>
                    <option value="bank">Bank Transfer</option>
                    <option value="other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Received Into</label>
                  <select
                    value={collectionChannel}
                    onChange={(e) => setCollectionChannel(e.target.value as typeof collectionChannel)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
                  >
                    <option value="volunteer">With Volunteer (Cash in Hand)</option>
                    <option value="institution_direct">Direct to Institution Bank/UPI</option>
                  </select>
                </div>
              </div>

              {excessPreview > 0 && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                  <strong>Excess Payment Notice:</strong> ₹{excessPreview} above the final bill will be recorded as an <strong>Unallocated Advance/Credit</strong> — NOT automatically counted as Extra Contribution. If the customer intended it as a donation, enter it in the Extra Contribution box above.
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    UPI / Transaction Ref
                  </label>
                  <input
                    value={transactionRef}
                    onChange={(e) => setTransactionRef(e.target.value)}
                    placeholder="Optional"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Remarks</label>
                  <input
                    value={remarks}
                    onChange={(e) => setRemarks(e.target.value)}
                    placeholder="Optional notes"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Right Live Bill Summary Card */}
          <div className="bg-emerald-950 text-white rounded-2xl p-5 space-y-4 h-fit sticky top-20">
            <div className="flex items-center gap-2 border-b border-emerald-800 pb-3">
              <Receipt className="w-5 h-5 text-emerald-400" />
              <h3 className="font-bold text-base">Live Bill Calculation</h3>
            </div>

            <div className="space-y-2.5 text-sm">
              <div className="flex justify-between text-emerald-100">
                <span>Standard Price ({qtyNum} × ₹{unitPrice})</span>
                <span className="font-semibold">{fmtCur(stdSalesValue)}</span>
              </div>
              <div className="flex justify-between text-emerald-300 text-xs">
                <span>Standard Profit ({qtyNum} × ₹{unitProfit})</span>
                <span>{fmtCur(stdProfitTotal)}</span>
              </div>
              {discNum > 0 && (
                <div className="flex justify-between text-amber-300">
                  <span>Discount</span>
                  <span>- {fmtCur(discNum)}</span>
                </div>
              )}
              <div className="flex justify-between text-purple-300">
                <span>Extra Contribution</span>
                <span className="font-semibold">+ {fmtCur(extraNum)}</span>
              </div>
            </div>

            <div className="border-t border-emerald-800 pt-3 flex justify-between items-baseline">
              <span className="text-sm font-semibold text-emerald-200">Final Bill Amount</span>
              <span className="text-2xl font-bold">{fmtCur(finalBill)}</span>
            </div>

            <div className="bg-emerald-900/70 rounded-xl p-3 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-emerald-200">Amount Received</span>
                <span className="font-bold text-white">{fmtCur(recvNum)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-amber-300">Pending Balance</span>
                <span className="font-bold text-amber-300">{fmtCur(pendingPreview)}</span>
              </div>
              {excessPreview > 0 && (
                <div className="flex justify-between text-blue-300">
                  <span>Unallocated Advance</span>
                  <span className="font-bold">{fmtCur(excessPreview)}</span>
                </div>
              )}
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setAmountReceived(String(finalBill))}
                disabled={finalBill <= 0}
                className="flex-1 py-2 rounded-xl bg-emerald-800 hover:bg-emerald-700 text-xs font-semibold cursor-pointer disabled:opacity-40"
              >
                Full Pay ({fmtCur(finalBill)})
              </button>
              <button
                type="button"
                onClick={() => setAmountReceived('0')}
                className="px-3 py-2 rounded-xl bg-emerald-900 hover:bg-emerald-800 text-xs font-semibold cursor-pointer"
              >
                Credit (₹0)
              </button>
            </div>

            <button
              type="submit"
              disabled={recordSaleMutation.isPending || qtyNum > selectedSellerStock || !productId}
              className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-emerald-950 font-bold text-sm transition disabled:opacity-50 cursor-pointer flex items-center justify-center gap-2"
            >
              {recordSaleMutation.isPending ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Saving Sale...
                </>
              ) : (
                'Confirm & Save Sale'
              )}
            </button>
          </div>
        </form>
      )}

      {/* TAB 2: SALES LIST */}
      {tab === 'list' && (
        <div className="print:hidden space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
            <div className="relative lg:col-span-2">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={listSearch}
                onChange={(e) => setListSearch(e.target.value)}
                placeholder="Search Sale ID, customer, seller..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs"
              />
            </div>
            <select
              value={catFilter}
              onChange={(e) => setCatFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
            >
              <option value="all">All Categories</option>
              {VOLUNTEER_CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>{c.label}</option>
              ))}
            </select>
            <select
              value={prodFilter}
              onChange={(e) => setProdFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
            >
              <option value="all">All Products</option>
              {products.map((p) => (
                <option key={p.product_id} value={p.product_id}>{p.product_name}</option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
            >
              <option value="all">All Status</option>
              <option value="paid">Paid</option>
              <option value="partial">Partial</option>
              <option value="unpaid">Unpaid</option>
              <option value="cancelled">Cancelled</option>
            </select>
            <div className="flex gap-1">
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="w-1/2 px-2 py-2 rounded-xl border border-slate-200 text-[11px]"
              />
              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="w-1/2 px-2 py-2 rounded-xl border border-slate-200 text-[11px]"
              />
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            {loadingSales ? (
              <div className="p-10 flex justify-center">
                <Loader2 className="w-6 h-6 animate-spin text-emerald-700" />
              </div>
            ) : filteredSales.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-400">
                No sales records match your filter.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="py-3 px-4">Sale ID &amp; Date</th>
                      <th className="py-3 px-4">Seller</th>
                      <th className="py-3 px-4">Customer</th>
                      <th className="py-3 px-4">Product &amp; Qty</th>
                      <th className="py-3 px-4 text-right">Bill / Extra</th>
                      <th className="py-3 px-4 text-right">Paid / Pending</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredSales.map((s) => (
                      <tr
                        key={s.id}
                        className={s.status === 'cancelled' ? 'bg-red-50/40 opacity-70' : 'hover:bg-slate-50/70'}
                      >
                        <td className="py-3 px-4">
                          <div className="font-bold text-slate-900">{s.sale_code}</div>
                          <div className="text-xs text-slate-400">{s.sale_date}</div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-medium text-slate-900">{s.seller_name}</div>
                          <div className="text-xs text-slate-400 capitalize">{s.seller_category}</div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-medium text-slate-900">{s.customer_name}</div>
                          <div className="text-xs text-slate-400">{s.customer_phone || s.customer_place || '—'}</div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="text-slate-800">{s.product_label}</div>
                          <div className="text-xs font-semibold text-emerald-700">
                            {s.quantity} {s.unit}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="font-bold text-slate-900">{fmtCur(s.final_bill_amount)}</div>
                          {s.extra_contribution > 0 && (
                            <div className="text-[11px] text-purple-700 font-medium">
                              +{fmtCur(s.extra_contribution)} extra
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="text-emerald-700 font-semibold">{fmtCur(s.amount_paid)}</div>
                          {s.pending_amount > 0 && (
                            <div className="text-xs text-amber-700 font-semibold">
                              Due: {fmtCur(s.pending_amount)}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`px-2 py-0.5 rounded-full text-xs font-semibold uppercase ${
                              s.payment_status === 'paid'
                                ? 'bg-emerald-50 text-emerald-700'
                                : s.payment_status === 'partial'
                                ? 'bg-blue-50 text-blue-700'
                                : s.payment_status === 'cancelled'
                                ? 'bg-red-100 text-red-700'
                                : 'bg-amber-50 text-amber-700'
                            }`}
                          >
                            {s.payment_status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap space-x-1">
                          <button
                            onClick={() => setReceiptSale(s)}
                            title="View / Print Receipt"
                            className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-emerald-700 cursor-pointer"
                          >
                            <Printer className="w-4 h-4" />
                          </button>
                          {canCancelSale && s.status === 'active' && (
                            <button
                              onClick={() => {
                                setCancelTarget(s);
                                setCancelReason('');
                              }}
                              title="Cancel / Reverse Sale"
                              className="p-1.5 rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                            >
                              <XCircle className="w-4 h-4" />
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

      {/* Printable Receipt Modal */}
      {receiptSale && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 print:static print:bg-white print:p-0">
          <div className="bg-white rounded-2xl w-full max-w-md shadow-xl overflow-hidden print:shadow-none print:max-w-full">
            <div className="print:hidden px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <span className="font-bold text-slate-900 text-sm">Sales Receipt</span>
              <button onClick={() => setReceiptSale(null)} className="p-1 text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-sm">
              <div className="text-center border-b border-dashed border-slate-300 pb-4">
                <h2 className="text-lg font-bold text-slate-900">
                  {instSettings?.institution_name || 'Tea Challenge Management System'}
                </h2>
                {instSettings?.address && (
                  <p className="text-xs text-slate-500">{instSettings.address}</p>
                )}
                <p className="text-xs font-semibold text-emerald-800 mt-1">
                  {selectedYear?.year_name} — SALES RECEIPT
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div>
                  <span className="text-slate-400">Sale ID:</span>
                  <p className="font-bold text-slate-900">{receiptSale.sale_code}</p>
                </div>
                <div className="text-right">
                  <span className="text-slate-400">Date:</span>
                  <p className="font-semibold text-slate-900">{receiptSale.sale_date}</p>
                </div>
                <div>
                  <span className="text-slate-400">Customer:</span>
                  <p className="font-semibold text-slate-900">{receiptSale.customer_name}</p>
                  {receiptSale.customer_phone && (
                    <p className="text-slate-500">{receiptSale.customer_phone}</p>
                  )}
                </div>
                <div className="text-right">
                  <span className="text-slate-400">Seller:</span>
                  <p className="font-semibold text-slate-900">{receiptSale.seller_name}</p>
                  <p className="text-slate-500 capitalize">{receiptSale.seller_category}</p>
                </div>
              </div>

              <div className="border-y border-dashed border-slate-300 py-3 space-y-1.5 text-xs">
                <div className="flex justify-between font-semibold text-slate-800">
                  <span>
                    {receiptSale.product_label} × {receiptSale.quantity} {receiptSale.unit}
                  </span>
                  <span>{fmtCur(receiptSale.standard_sales_value)}</span>
                </div>
                {receiptSale.discount_amount > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>Discount</span>
                    <span>- {fmtCur(receiptSale.discount_amount)}</span>
                  </div>
                )}
                {receiptSale.extra_contribution > 0 && (
                  <div className="flex justify-between text-purple-800 font-medium">
                    <span>Voluntary Extra Contribution</span>
                    <span>+ {fmtCur(receiptSale.extra_contribution)}</span>
                  </div>
                )}
              </div>

              <div className="space-y-1 text-sm">
                <div className="flex justify-between font-bold text-slate-900 text-base">
                  <span>Final Bill Amount</span>
                  <span>{fmtCur(receiptSale.final_bill_amount)}</span>
                </div>
                <div className="flex justify-between text-emerald-700 font-semibold text-xs">
                  <span>Amount Paid</span>
                  <span>{fmtCur(receiptSale.amount_paid)}</span>
                </div>
                <div className="flex justify-between text-amber-700 font-semibold text-xs">
                  <span>Pending Balance</span>
                  <span>{fmtCur(receiptSale.pending_amount)}</span>
                </div>
              </div>

              {receiptSale.status === 'cancelled' && (
                <div className="p-2 rounded-lg bg-red-50 text-red-700 text-xs font-bold text-center">
                  CANCELLED — {receiptSale.cancel_reason}
                </div>
              )}

              <p className="text-center text-[11px] text-slate-400 pt-2 border-t border-slate-100">
                {instSettings?.receipt_footer || 'Thank you for supporting our Tea Challenge!'}
              </p>
            </div>

            <div className="print:hidden px-5 py-3.5 bg-slate-50 border-t border-slate-100 flex gap-2">
              <button
                onClick={() => window.print()}
                className="flex-1 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                Print Receipt
              </button>
              <button
                onClick={() => shareReceiptWhatsApp(receiptSale)}
                className="flex-1 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Share2 className="w-4 h-4" />
                Share WhatsApp
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cancel Sale Modal */}
      {cancelTarget && (
        <div className="print:hidden fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-5 space-y-4 shadow-xl">
            <h3 className="font-bold text-red-700">Cancel &amp; Reverse Sale {cancelTarget.sale_code}</h3>
            <p className="text-xs text-slate-600">
              This will mark the sale as cancelled, return {cancelTarget.quantity} {cancelTarget.unit} back to {cancelTarget.seller_name}&apos;s stock balance, void linked payments, and keep a permanent audit trail.
            </p>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Mandatory Cancellation Reason *
              </label>
              <input
                required
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="e.g., Wrong customer selected"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setCancelTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold cursor-pointer"
              >
                Close
              </button>
              <button
                disabled={!cancelReason.trim() || cancelSaleMutation.isPending}
                onClick={() => cancelSaleMutation.mutate()}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                {cancelSaleMutation.isPending ? 'Reversing...' : 'Confirm Reverse Sale'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}