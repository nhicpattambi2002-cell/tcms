import { useState, useMemo, type FormEvent } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  IndianRupee,
  Landmark,
  Receipt,
  Printer,
  Share2,
  X,
  CheckCircle2,
  Loader2,
  Search,
  Upload,
  ExternalLink,
  XCircle,
  AlertTriangle,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';
import { useYear } from '../../context/YearContext';
import type { InstitutionSettings } from '../../types/people';
import type { SaleSummaryRow } from '../../types/sales';
import {
  EXPENSE_CATEGORIES,
  type ExpenseCategory,
  type PaymentRow,
  type VolunteerDepositRow,
  type ExpenseRow,
  type VolunteerFinancialSummary,
} from '../../types/money';

type MoneyTab = 'payments' | 'deposits' | 'expenses';

export function MoneyPage() {
  const { hasPermission, isAdmin } = useAuth();
  const { selectedYear, isReadOnlyYear } = useYear();
  const queryClient = useQueryClient();

  const canPay = hasPermission('can_record_payments') && !isReadOnlyYear;
  const canDeposit = hasPermission('can_record_deposits') && !isReadOnlyYear;
  const canExpense = hasPermission('can_manage_expenses') && !isReadOnlyYear;
  const canVoid = isAdmin && !isReadOnlyYear;

  const [tab, setTab] = useState<MoneyTab>('payments');
  const [search, setSearch] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const today = new Date().toISOString().slice(0, 10);

  // Payment Form
  const [paySaleId, setPaySaleId] = useState('');
  const [payDate, setPayDate] = useState(today);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<'cash' | 'upi' | 'bank' | 'other'>('cash');
  const [payChannel, setPayChannel] = useState<'volunteer' | 'institution_direct'>('volunteer');
  const [payRef, setPayRef] = useState('');
  const [payRemarks, setPayRemarks] = useState('');
  const [payReqId, setPayReqId] = useState(() => crypto.randomUUID());

  // Deposit Form
  const [depVolId, setDepVolId] = useState('');
  const [depDate, setDepDate] = useState(today);
  const [depAmount, setDepAmount] = useState('');
  const [depMethod, setDepMethod] = useState<'cash' | 'upi' | 'bank' | 'other'>('cash');
  const [depRef, setDepRef] = useState('');
  const [depRemarks, setDepRemarks] = useState('');
  const [depReqId, setDepReqId] = useState(() => crypto.randomUUID());

  // Expense Form
  const [expDate, setExpDate] = useState(today);
  const [expCategory, setExpCategory] = useState<ExpenseCategory>('transportation');
  const [expDesc, setExpDesc] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expMethod, setExpMethod] = useState<'cash' | 'upi' | 'bank' | 'other'>('cash');
  const [expPaidBy, setExpPaidBy] = useState('');
  const [expRemarks, setExpRemarks] = useState('');
  const [expFile, setExpFile] = useState<File | null>(null);
  const [expReqId, setExpReqId] = useState(() => crypto.randomUUID());

  // Receipts & Void Modal
  const [payReceipt, setPayReceipt] = useState<PaymentRow | null>(null);
  const [depReceipt, setDepReceipt] = useState<VolunteerDepositRow | null>(null);
  const [voidTarget, setVoidTarget] = useState<{
    type: 'payment' | 'deposit' | 'expense';
    id: string;
    code: string;
    amount: number;
  } | null>(null);
  const [voidReason, setVoidReason] = useState('');

  // Queries
  const { data: instSettings } = useQuery({
    queryKey: ['institution_settings'],
    queryFn: async () => {
      const { data } = await supabase.from('institution_settings').select('*').eq('id', 1).single();
      return data as InstitutionSettings | null;
    },
  });

  const { data: activeSales = [] } = useQuery({
    queryKey: ['sales_summary', selectedYear?.id],
    enabled: Boolean(selectedYear?.id),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('v_sales_summary')
        .select('*')
        .eq('challenge_year_id', selectedYear!.id)
        .eq('status', 'active')
        .order('sale_date', { ascending: false });
      if (error) throw error;
      return (data ?? []) as SaleSummaryRow[];
    },
  });

  const { data: payments = [], isLoading: loadingPay } = useQuery({
    queryKey: ['payments_list', selectedYear?.id],
    enabled: Boolean(selectedYear?.id),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('payments')
        .select(
          '*, sale:sales(sale_code, final_bill_amount), customer:customers(full_name, customer_code, phone), year_volunteer:year_volunteers(category, volunteer:volunteers(full_name, volunteer_code)), receiver:profiles!payments_received_by_fkey(full_name)'
        )
        .eq('challenge_year_id', selectedYear!.id)
        .order('payment_date', { ascending: false })
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as PaymentRow[];
    },
  });

  const { data: volFin = [] } = useQuery({
    queryKey: ['vol_financial', selectedYear?.id],
    enabled: Boolean(selectedYear?.id),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('v_volunteer_financial_summary')
        .select('*')
        .eq('challenge_year_id', selectedYear!.id)
        .order('volunteer_name');
      if (error) throw error;
      return (data ?? []) as VolunteerFinancialSummary[];
    },
  });

  const { data: deposits = [], isLoading: loadingDep } = useQuery({
    queryKey: ['deposits_list', selectedYear?.id],
    enabled: Boolean(selectedYear?.id),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('volunteer_deposits')
        .select(
          '*, year_volunteer:year_volunteers(category, class_name, volunteer:volunteers(full_name, volunteer_code, phone)), receiver:profiles!volunteer_deposits_received_by_fkey(full_name)'
        )
        .eq('challenge_year_id', selectedYear!.id)
        .order('deposit_date', { ascending: false })
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as VolunteerDepositRow[];
    },
  });

  const { data: expenses = [], isLoading: loadingExp } = useQuery({
    queryKey: ['expenses_list', selectedYear?.id],
    enabled: Boolean(selectedYear?.id),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('expenses')
        .select('*, recorder:profiles!expenses_recorded_by_fkey(full_name)')
        .eq('challenge_year_id', selectedYear!.id)
        .order('expense_date', { ascending: false })
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as ExpenseRow[];
    },
  });

  // Derived Totals & Reconciliation
  const pendingSales = useMemo(
    () => activeSales.filter((s) => Number(s.pending_amount) > 0),
    [activeSales]
  );

  const selectedPaySale = activeSales.find((s) => s.id === paySaleId);
  const selectedDepVol = volFin.find((v) => v.year_volunteer_id === depVolId);

  const reconciliation = useMemo(() => {
    const totalCustPay = payments
      .filter((p) => !p.is_void)
      .reduce((sum, p) => sum + Number(p.amount_received), 0);
    const directToInst = payments
      .filter((p) => !p.is_void && p.collection_channel === 'institution_direct')
      .reduce((sum, p) => sum + Number(p.amount_received), 0);
    const volCollected = totalCustPay - directToInst;
    const totalDeposited = deposits
      .filter((d) => !d.is_void)
      .reduce((sum, d) => sum + Number(d.amount_deposited), 0);
    const totalCashHeldByVols = volCollected - totalDeposited;
    const totalCustOutstanding = activeSales.reduce((sum, s) => sum + Number(s.pending_amount), 0);
    const totalExpenses = expenses
      .filter((e) => !e.is_void)
      .reduce((sum, e) => sum + Number(e.amount), 0);

    return {
      totalCustPay,
      directToInst,
      volCollected,
      totalDeposited,
      totalCashHeldByVols,
      totalCustOutstanding,
      totalExpenses,
    };
  }, [payments, deposits, activeSales, expenses]);

  const invalidateAllMoney = () => {
    queryClient.invalidateQueries({ queryKey: ['payments_list', selectedYear?.id] });
    queryClient.invalidateQueries({ queryKey: ['deposits_list', selectedYear?.id] });
    queryClient.invalidateQueries({ queryKey: ['expenses_list', selectedYear?.id] });
    queryClient.invalidateQueries({ queryKey: ['vol_financial', selectedYear?.id] });
    queryClient.invalidateQueries({ queryKey: ['sales_summary', selectedYear?.id] });
  };

  // Mutations
  const recordPaymentMutation = useMutation({
    mutationFn: async () => {
      if (!paySaleId) throw new Error('Select a sale invoice first');
      const amt = Number(payAmount);
      if (amt <= 0) throw new Error('Enter a valid payment amount');

      const { data: newId, error } = await supabase.rpc('record_customer_payment', {
        p_sale_id: paySaleId,
        p_payment_date: payDate,
        p_amount_received: amt,
        p_payment_method: payMethod,
        p_collection_channel: payChannel,
        p_transaction_ref: payRef || null,
        p_remarks: payRemarks || null,
        p_client_request_id: payReqId,
      });
      if (error) throw error;
      return newId as string;
    },
    onSuccess: async (newPayId) => {
      setMsg('Customer payment recorded and outstanding balance updated!');
      setErr(null);
      setPaySaleId('');
      setPayAmount('');
      setPayRef('');
      setPayRemarks('');
      setPayReqId(crypto.randomUUID());
      invalidateAllMoney();

      const { data: fresh } = await supabase
        .from('payments')
        .select(
          '*, sale:sales(sale_code, final_bill_amount), customer:customers(full_name, customer_code, phone), year_volunteer:year_volunteers(category, volunteer:volunteers(full_name, volunteer_code)), receiver:profiles!payments_received_by_fkey(full_name)'
        )
        .eq('id', newPayId)
        .single();
      if (fresh) setPayReceipt(fresh as unknown as PaymentRow);
    },
    onError: (e: Error) => {
      setErr(e.message);
      setMsg(null);
    },
  });

  const recordDepositMutation = useMutation({
    mutationFn: async () => {
      if (!selectedYear) throw new Error('No active year');
      if (!depVolId) throw new Error('Select a volunteer');
      const amt = Number(depAmount);
      if (amt <= 0) throw new Error('Enter a valid deposit amount');

      const { data: newId, error } = await supabase.rpc('record_volunteer_deposit', {
        p_challenge_year_id: selectedYear.id,
        p_year_volunteer_id: depVolId,
        p_deposit_date: depDate,
        p_amount_deposited: amt,
        p_payment_method: depMethod,
        p_transaction_ref: depRef || null,
        p_remarks: depRemarks || null,
        p_client_request_id: depReqId,
      });
      if (error) throw error;
      return newId as string;
    },
    onSuccess: async (newDepId) => {
      setMsg('Volunteer deposit recorded! Cash-in-hand reconciliation updated.');
      setErr(null);
      setDepAmount('');
      setDepRef('');
      setDepRemarks('');
      setDepReqId(crypto.randomUUID());
      invalidateAllMoney();

      const { data: fresh } = await supabase
        .from('volunteer_deposits')
        .select(
          '*, year_volunteer:year_volunteers(category, class_name, volunteer:volunteers(full_name, volunteer_code, phone)), receiver:profiles!volunteer_deposits_received_by_fkey(full_name)'
        )
        .eq('id', newDepId)
        .single();
      if (fresh) setDepReceipt(fresh as unknown as VolunteerDepositRow);
    },
    onError: (e: Error) => {
      setErr(e.message);
      setMsg(null);
    },
  });

  const recordExpenseMutation = useMutation({
    mutationFn: async () => {
      if (!selectedYear) throw new Error('No active year');
      const amt = Number(expAmount);
      if (amt <= 0) throw new Error('Enter a valid expense amount');

      let uploadedPath: string | null = null;
      if (expFile) {
        const ext = expFile.name.split('.').pop() || 'jpg';
        const filePath = `${selectedYear.id}/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
        const { error: uploadErr } = await supabase.storage
          .from('expense-bills')
          .upload(filePath, expFile, { upsert: false });
        if (uploadErr) throw new Error(`Bill upload failed: ${uploadErr.message}`);
        uploadedPath = filePath;
      }

      const { error } = await supabase.rpc('record_expense', {
        p_challenge_year_id: selectedYear.id,
        p_expense_date: expDate,
        p_category: expCategory,
        p_description: expDesc,
        p_amount: amt,
        p_payment_method: expMethod,
        p_paid_by: expPaidBy || null,
        p_bill_url: uploadedPath,
        p_remarks: expRemarks || null,
        p_client_request_id: expReqId,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      setMsg('Expense recorded successfully!');
      setErr(null);
      setExpDesc('');
      setExpAmount('');
      setExpPaidBy('');
      setExpRemarks('');
      setExpFile(null);
      setExpReqId(crypto.randomUUID());
      invalidateAllMoney();
    },
    onError: (e: Error) => {
      setErr(e.message);
      setMsg(null);
    },
  });

  const voidMutation = useMutation({
    mutationFn: async () => {
      if (!voidTarget) return;
      if (voidTarget.type === 'payment') {
        const { error } = await supabase.rpc('void_customer_payment', {
          p_payment_id: voidTarget.id,
          p_reason: voidReason,
        });
        if (error) throw error;
      } else if (voidTarget.type === 'deposit') {
        const { error } = await supabase.rpc('void_volunteer_deposit', {
          p_deposit_id: voidTarget.id,
          p_reason: voidReason,
        });
        if (error) throw error;
      } else {
        const { error } = await supabase.rpc('void_expense', {
          p_expense_id: voidTarget.id,
          p_reason: voidReason,
        });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      setMsg(`${voidTarget?.code} voided with audit log entry.`);
      setErr(null);
      setVoidTarget(null);
      setVoidReason('');
      invalidateAllMoney();
    },
    onError: (e: Error) => setErr(e.message),
  });

  const openBillAttachment = async (path: string) => {
    const { data, error } = await supabase.storage
      .from('expense-bills')
      .createSignedUrl(path, 300);
    if (error || !data?.signedUrl) {
      setErr('Could not open attached bill.');
      return;
    }
    window.open(data.signedUrl, '_blank');
  };

  // Filtered Lists
  const q = search.trim().toLowerCase();
  const filteredPayments = useMemo(
    () =>
      payments.filter(
        (p) =>
          !q ||
          p.payment_code.toLowerCase().includes(q) ||
          p.sale.sale_code.toLowerCase().includes(q) ||
          p.customer.full_name.toLowerCase().includes(q) ||
          p.year_volunteer.volunteer.full_name.toLowerCase().includes(q)
      ),
    [payments, q]
  );

  const filteredDeposits = useMemo(
    () =>
      deposits.filter(
        (d) =>
          !q ||
          d.deposit_code.toLowerCase().includes(q) ||
          d.year_volunteer.volunteer.full_name.toLowerCase().includes(q) ||
          d.year_volunteer.volunteer.volunteer_code.toLowerCase().includes(q)
      ),
    [deposits, q]
  );

  const filteredExpenses = useMemo(
    () =>
      expenses.filter(
        (e) =>
          !q ||
          e.expense_code.toLowerCase().includes(q) ||
          e.description.toLowerCase().includes(q) ||
          e.category.toLowerCase().includes(q)
      ),
    [expenses, q]
  );

  const handlePaySubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!window.confirm(`Confirm customer payment of ₹${payAmount}?`)) return;
    recordPaymentMutation.mutate();
  };

  const handleDepSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!window.confirm(`Confirm volunteer deposit of ₹${depAmount} to institution?`)) return;
    recordDepositMutation.mutate();
  };

  const handleExpSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!window.confirm(`Confirm expense of ₹${expAmount} (${expCategory})?`)) return;
    recordExpenseMutation.mutate();
  };

  const fmtCur = (n: number) => `₹${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

  const shareDepositWhatsApp = (d: VolunteerDepositRow) => {
    const instName = instSettings?.institution_name || 'Tea Challenge Management System';
    const text = [
      `*${instName}*`,
      `DEPOSIT RECEIPT: *${d.deposit_code}*`,
      `Date: ${d.deposit_date}`,
      `Volunteer: ${d.year_volunteer.volunteer.full_name} (${d.year_volunteer.volunteer.volunteer_code})`,
      `Category: ${d.year_volunteer.category}`,
      `*Amount Deposited: ${fmtCur(d.amount_deposited)}*`,
      `Method: ${d.payment_method.toUpperCase()}`,
      d.transaction_ref ? `Ref: ${d.transaction_ref}` : null,
      d.receiver?.full_name ? `Received By: ${d.receiver.full_name}` : null,
    ]
      .filter(Boolean)
      .join('\n');
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank');
  };

  const sharePaymentWhatsApp = (p: PaymentRow) => {
    const instName = instSettings?.institution_name || 'Tea Challenge Management System';
    const text = [
      `*${instName}*`,
      `PAYMENT RECEIPT: *${p.payment_code}*`,
      `Sale Ref: ${p.sale.sale_code} | Date: ${p.payment_date}`,
      `Customer: ${p.customer.full_name}`,
      `*Amount Received: ${fmtCur(p.amount_received)}*`,
      `Method: ${p.payment_method.toUpperCase()}`,
      instSettings?.receipt_footer || 'Thank you!',
    ].join('\n');
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank');
  };

  return (
    <div className="space-y-5">
      <div className="print:hidden">
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900">05. Money Management</h1>
        <p className="text-sm text-slate-500">
          Separate ledgers for Customer Payments, Volunteer Deposits &amp; Challenge Expenses ({selectedYear?.year_name})
        </p>
      </div>

      {/* Live Financial Reconciliation Strip */}
      <div className="print:hidden grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="bg-white rounded-2xl border border-slate-200 p-3.5">
          <p className="text-xs text-slate-500">Customer Payments</p>
          <p className="text-lg font-bold text-slate-900">{fmtCur(reconciliation.totalCustPay)}</p>
          <p className="text-[11px] text-slate-400">
            Direct Bank/UPI: {fmtCur(reconciliation.directToInst)}
          </p>
        </div>
        <div className="bg-amber-50 rounded-2xl border border-amber-200 p-3.5">
          <p className="text-xs text-amber-800">Customer Outstanding</p>
          <p className="text-lg font-bold text-amber-900">{fmtCur(reconciliation.totalCustOutstanding)}</p>
          <p className="text-[11px] text-amber-700">Unpaid by buyers</p>
        </div>
        <div className="bg-emerald-50 rounded-2xl border border-emerald-200 p-3.5">
          <p className="text-xs text-emerald-800">Volunteer Deposits</p>
          <p className="text-lg font-bold text-emerald-900">{fmtCur(reconciliation.totalDeposited)}</p>
          <p className="text-[11px] text-emerald-700">Handed to institution</p>
        </div>
        <div className="bg-blue-50 rounded-2xl border border-blue-200 p-3.5">
          <p className="text-xs text-blue-800">Cash Held by Volunteers</p>
          <p className="text-lg font-bold text-blue-900">{fmtCur(reconciliation.totalCashHeldByVols)}</p>
          <p className="text-[11px] text-blue-700">Collected − Deposited</p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-3.5">
          <p className="text-xs text-slate-500">Total Expenses</p>
          <p className="text-lg font-bold text-red-700">{fmtCur(reconciliation.totalExpenses)}</p>
          <p className="text-[11px] text-slate-400">Operational costs</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="print:hidden bg-white rounded-2xl border border-slate-200 p-1.5 inline-flex flex-wrap gap-1 shadow-xs">
        <button
          onClick={() => { setTab('payments'); setSearch(''); setMsg(null); setErr(null); }}
          className={`px-4 py-2 rounded-xl text-sm font-semibold flex items-center gap-1.5 cursor-pointer ${
            tab === 'payments' ? 'bg-emerald-700 text-white' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <IndianRupee className="w-4 h-4" />
          Customer Payments
        </button>
        <button
          onClick={() => { setTab('deposits'); setSearch(''); setMsg(null); setErr(null); }}
          className={`px-4 py-2 rounded-xl text-sm font-semibold flex items-center gap-1.5 cursor-pointer ${
            tab === 'deposits' ? 'bg-emerald-700 text-white' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Landmark className="w-4 h-4" />
          Volunteer Deposits
        </button>
        <button
          onClick={() => { setTab('expenses'); setSearch(''); setMsg(null); setErr(null); }}
          className={`px-4 py-2 rounded-xl text-sm font-semibold flex items-center gap-1.5 cursor-pointer ${
            tab === 'expenses' ? 'bg-emerald-700 text-white' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Receipt className="w-4 h-4" />
          Expenses
        </button>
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

      {/* TAB A: CUSTOMER PAYMENTS */}
      {tab === 'payments' && (
        <div className="print:hidden grid grid-cols-1 lg:grid-cols-3 gap-5">
          {canPay && (
            <form
              onSubmit={handlePaySubmit}
              className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3.5 h-fit"
            >
              <h2 className="font-bold text-slate-900">Record Customer Payment</h2>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Select Pending Sale / Invoice *
                </label>
                <select
                  required
                  value={paySaleId}
                  onChange={(e) => {
                    setPaySaleId(e.target.value);
                    const found = activeSales.find((s) => s.id === e.target.value);
                    if (found) setPayAmount(String(found.pending_amount));
                  }}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
                >
                  <option value="">-- Select Sale --</option>
                  {pendingSales.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.sale_code} • {s.customer_name} — Due: ₹{s.pending_amount} (Seller: {s.seller_name})
                    </option>
                  ))}
                </select>
              </div>

              {selectedPaySale && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs space-y-1">
                  <div className="flex justify-between">
                    <span className="text-slate-600">Final Bill:</span>
                    <span className="font-bold">{fmtCur(selectedPaySale.final_bill_amount)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">Already Paid:</span>
                    <span className="font-semibold text-emerald-700">{fmtCur(selectedPaySale.amount_paid)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-amber-800 font-semibold">Pending Balance:</span>
                    <span className="font-bold text-amber-900">{fmtCur(selectedPaySale.pending_amount)}</span>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Date *</label>
                  <input
                    type="date"
                    required
                    value={payDate}
                    onChange={(e) => setPayDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Amount (₹) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-emerald-400 text-sm font-bold"
                  />
                </div>
              </div>

              {selectedPaySale && Number(payAmount || 0) > Number(selectedPaySale.pending_amount) && (
                <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900 flex gap-1.5">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>
                    Excess above due ({fmtCur(Number(payAmount) - Number(selectedPaySale.pending_amount))}) will be stored as Unallocated Advance — not donation.
                  </span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Method</label>
                  <select
                    value={payMethod}
                    onChange={(e) => setPayMethod(e.target.value as typeof payMethod)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                  >
                    <option value="cash">Cash</option>
                    <option value="upi">UPI</option>
                    <option value="bank">Bank Transfer</option>
                    <option value="other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Received Into</label>
                  <select
                    value={payChannel}
                    onChange={(e) => setPayChannel(e.target.value as typeof payChannel)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                  >
                    <option value="volunteer">With Volunteer</option>
                    <option value="institution_direct">Direct to Institution</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Transaction Ref</label>
                <input
                  value={payRef}
                  onChange={(e) => setPayRef(e.target.value)}
                  placeholder="UPI / Cheque / Ref (Optional)"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Remarks</label>
                <input
                  value={payRemarks}
                  onChange={(e) => setPayRemarks(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={recordPaymentMutation.isPending}
                className="w-full py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold cursor-pointer"
              >
                {recordPaymentMutation.isPending ? 'Saving...' : 'Save Payment & Receipt'}
              </button>
            </form>
          )}

          <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <span className="font-bold text-sm text-slate-900">Customer Payment History</span>
              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search payment, sale, customer..."
                  className="w-full pl-9 pr-3 py-1.5 rounded-xl border border-slate-200 text-xs"
                />
              </div>
            </div>
            {loadingPay ? (
              <div className="p-8 flex justify-center">
                <Loader2 className="w-6 h-6 animate-spin text-emerald-700" />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="py-3 px-4">ID &amp; Date</th>
                      <th className="py-3 px-4">Customer / Sale</th>
                      <th className="py-3 px-4">Method &amp; Channel</th>
                      <th className="py-3 px-4 text-right">Amount</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredPayments.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-slate-400">
                          No customer payments recorded yet.
                        </td>
                      </tr>
                    ) : (
                      filteredPayments.map((p) => (
                        <tr key={p.id} className={p.is_void ? 'bg-red-50/40 opacity-65' : ''}>
                          <td className="py-3 px-4">
                            <div className="font-semibold text-slate-900">{p.payment_code}</div>
                            <div className="text-xs text-slate-400">{p.payment_date}</div>
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-medium text-slate-900">{p.customer.full_name}</div>
                            <div className="text-xs text-slate-500">
                              {p.sale.sale_code} • Seller: {p.year_volunteer.volunteer.full_name}
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <span className="text-xs font-semibold uppercase text-slate-700">
                              {p.payment_method}
                            </span>
                            <div className="text-[11px] text-slate-400">
                              {p.collection_channel === 'institution_direct' ? 'Direct to Inst.' : 'Via Volunteer'}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="font-bold text-emerald-800">{fmtCur(p.amount_received)}</div>
                            {p.is_void && <div className="text-[10px] text-red-600 font-bold">VOID</div>}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap space-x-1">
                            <button
                              onClick={() => setPayReceipt(p)}
                              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-emerald-700 cursor-pointer"
                              title="Print Payment Receipt"
                            >
                              <Printer className="w-4 h-4" />
                            </button>
                            {canVoid && !p.is_void && (
                              <button
                                onClick={() => {
                                  setVoidTarget({
                                    type: 'payment',
                                    id: p.id,
                                    code: p.payment_code,
                                    amount: p.amount_received,
                                  });
                                  setVoidReason('');
                                }}
                                className="p-1.5 rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                                title="Void Payment"
                              >
                                <XCircle className="w-4 h-4" />
                              </button>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB B: VOLUNTEER DEPOSITS */}
      {tab === 'deposits' && (
        <div className="print:hidden space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {canDeposit && (
              <form
                onSubmit={handleDepSubmit}
                className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3.5 h-fit"
              >
                <h2 className="font-bold text-slate-900">Record Volunteer Deposit</h2>
                <p className="text-xs text-slate-500">
                  Cash transfer from volunteer to institution (does NOT count as new sales revenue).
                </p>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Volunteer *</label>
                  <select
                    required
                    value={depVolId}
                    onChange={(e) => {
                      setDepVolId(e.target.value);
                      const found = volFin.find((v) => v.year_volunteer_id === e.target.value);
                      if (found && Number(found.cash_held_by_volunteer) > 0) {
                        setDepAmount(String(found.cash_held_by_volunteer));
                      }
                    }}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
                  >
                    <option value="">-- Select Volunteer --</option>
                    {volFin.map((v) => (
                      <option key={v.year_volunteer_id} value={v.year_volunteer_id}>
                        {v.volunteer_name} ({v.volunteer_code}) — Cash Held: ₹{v.cash_held_by_volunteer}
                      </option>
                    ))}
                  </select>
                </div>

                {selectedDepVol && (
                  <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs space-y-1">
                    <div className="flex justify-between">
                      <span>Volunteer Collected Cash:</span>
                      <span className="font-semibold">{fmtCur(selectedDepVol.volunteer_collected_cash)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Already Deposited:</span>
                      <span className="font-semibold text-emerald-700">{fmtCur(selectedDepVol.total_deposited)}</span>
                    </div>
                    <div className="flex justify-between border-t border-blue-200 pt-1">
                      <span className="font-bold text-blue-900">Cash Currently Held:</span>
                      <span className="font-bold text-blue-900">{fmtCur(selectedDepVol.cash_held_by_volunteer)}</span>
                    </div>
                    <div className="flex justify-between text-amber-800">
                      <span>Customer Pending (Uncollected):</span>
                      <span className="font-semibold">{fmtCur(selectedDepVol.customer_outstanding)}</span>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Date *</label>
                    <input
                      type="date"
                      required
                      value={depDate}
                      onChange={(e) => setDepDate(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Deposit (₹) *</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      required
                      value={depAmount}
                      onChange={(e) => setDepAmount(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-emerald-400 text-sm font-bold"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Method</label>
                    <select
                      value={depMethod}
                      onChange={(e) => setDepMethod(e.target.value as typeof depMethod)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                    >
                      <option value="cash">Cash</option>
                      <option value="upi">UPI</option>
                      <option value="bank">Bank Transfer</option>
                      <option value="other">Other</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Ref No</label>
                    <input
                      value={depRef}
                      onChange={(e) => setDepRef(e.target.value)}
                      placeholder="Optional"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Remarks</label>
                  <input
                    value={depRemarks}
                    onChange={(e) => setDepRemarks(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>

                <button
                  type="submit"
                  disabled={recordDepositMutation.isPending}
                  className="w-full py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold cursor-pointer"
                >
                  {recordDepositMutation.isPending ? 'Saving...' : 'Save Deposit & Receipt'}
                </button>
              </form>
            )}

            <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <span className="font-bold text-sm text-slate-900">Volunteer Deposit History</span>
                <div className="relative w-full sm:w-64">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search deposit ID or volunteer..."
                    className="w-full pl-9 pr-3 py-1.5 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
              </div>
              {loadingDep ? (
                <div className="p-8 flex justify-center">
                  <Loader2 className="w-6 h-6 animate-spin text-emerald-700" />
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                      <tr>
                        <th className="py-3 px-4">ID &amp; Date</th>
                        <th className="py-3 px-4">Volunteer</th>
                        <th className="py-3 px-4">Method &amp; Receiver</th>
                        <th className="py-3 px-4 text-right">Amount</th>
                        <th className="py-3 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredDeposits.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-8 text-center text-slate-400">
                            No volunteer deposits recorded yet.
                          </td>
                        </tr>
                      ) : (
                        filteredDeposits.map((d) => (
                          <tr key={d.id} className={d.is_void ? 'bg-red-50/40 opacity-65' : ''}>
                            <td className="py-3 px-4">
                              <div className="font-semibold text-slate-900">{d.deposit_code}</div>
                              <div className="text-xs text-slate-400">{d.deposit_date}</div>
                            </td>
                            <td className="py-3 px-4">
                              <div className="font-medium text-slate-900">
                                {d.year_volunteer.volunteer.full_name}
                              </div>
                              <div className="text-xs text-slate-400 capitalize">
                                {d.year_volunteer.volunteer.volunteer_code} • {d.year_volunteer.category}
                              </div>
                            </td>
                            <td className="py-3 px-4">
                              <span className="text-xs font-semibold uppercase">{d.payment_method}</span>
                              <div className="text-[11px] text-slate-400">
                                By: {d.receiver?.full_name || 'Staff'}
                              </div>
                            </td>
                            <td className="py-3 px-4 text-right">
                              <div className="font-bold text-emerald-800">{fmtCur(d.amount_deposited)}</div>
                              {d.is_void && <div className="text-[10px] text-red-600 font-bold">VOID</div>}
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap space-x-1">
                              <button
                                onClick={() => setDepReceipt(d)}
                                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-emerald-700 cursor-pointer"
                                title="Deposit Receipt"
                              >
                                <Printer className="w-4 h-4" />
                              </button>
                              {canVoid && !d.is_void && (
                                <button
                                  onClick={() => {
                                    setVoidTarget({
                                      type: 'deposit',
                                      id: d.id,
                                      code: d.deposit_code,
                                      amount: d.amount_deposited,
                                    });
                                    setVoidReason('');
                                  }}
                                  className="p-1.5 rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                                  title="Void Deposit"
                                >
                                  <XCircle className="w-4 h-4" />
                                </button>
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          {/* Volunteer Cash Reconciliation Table */}
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 font-bold text-sm text-slate-900">
              Volunteer Cash Reconciliation (Collected vs Deposited vs Customer Pending)
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="py-3 px-4">Volunteer</th>
                    <th className="py-3 px-4 text-right">Total Sales</th>
                    <th className="py-3 px-4 text-right">Cust. Pending</th>
                    <th className="py-3 px-4 text-right">Vol. Collected</th>
                    <th className="py-3 px-4 text-right">Deposited</th>
                    <th className="py-3 px-4 text-right">Cash Held</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {volFin
                    .filter((v) => v.sales_count > 0 || v.total_deposited > 0)
                    .map((v) => (
                      <tr key={v.year_volunteer_id}>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900">{v.volunteer_name}</div>
                          <div className="text-xs text-slate-400 capitalize">
                            {v.volunteer_code} • {v.category}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right">{fmtCur(v.total_bill_value)}</td>
                        <td className="py-3 px-4 text-right text-amber-700 font-medium">
                          {fmtCur(v.customer_outstanding)}
                        </td>
                        <td className="py-3 px-4 text-right">{fmtCur(v.volunteer_collected_cash)}</td>
                        <td className="py-3 px-4 text-right text-emerald-700 font-semibold">
                          {fmtCur(v.total_deposited)}
                        </td>
                        <td className="py-3 px-4 text-right font-bold text-blue-900 bg-blue-50/40">
                          {fmtCur(v.cash_held_by_volunteer)}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB C: EXPENSES */}
      {tab === 'expenses' && (
        <div className="print:hidden grid grid-cols-1 lg:grid-cols-3 gap-5">
          {canExpense && (
            <form
              onSubmit={handleExpSubmit}
              className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3.5 h-fit"
            >
              <h2 className="font-bold text-slate-900">Add Challenge Expense</h2>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Date *</label>
                  <input
                    type="date"
                    required
                    value={expDate}
                    onChange={(e) => setExpDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Category *</label>
                  <select
                    value={expCategory}
                    onChange={(e) => setExpCategory(e.target.value as ExpenseCategory)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                  >
                    {EXPENSE_CATEGORIES.map((c) => (
                      <option key={c.value} value={c.value}>{c.label}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Description *</label>
                <input
                  required
                  value={expDesc}
                  onChange={(e) => setExpDesc(e.target.value)}
                  placeholder="e.g., Auto freight for 100kg tea sacks"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Amount (₹) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={expAmount}
                    onChange={(e) => setExpAmount(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-red-300 text-sm font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Payment Method</label>
                  <select
                    value={expMethod}
                    onChange={(e) => setExpMethod(e.target.value as typeof expMethod)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                  >
                    <option value="cash">Cash</option>
                    <option value="upi">UPI</option>
                    <option value="bank">Bank Transfer</option>
                    <option value="other">Other</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Paid By</label>
                <input
                  value={expPaidBy}
                  onChange={(e) => setExpPaidBy(e.target.value)}
                  placeholder="Name of person who paid"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Bill / Receipt Attachment (Optional)
                </label>
                <label className="flex items-center gap-2 px-3 py-2 rounded-xl border border-dashed border-slate-300 text-xs text-slate-600 cursor-pointer hover:bg-slate-50">
                  <Upload className="w-4 h-4 text-slate-400" />
                  <span className="truncate">{expFile ? expFile.name : 'Choose Image or PDF bill'}</span>
                  <input
                    type="file"
                    accept="image/*,.pdf"
                    className="hidden"
                    onChange={(e) => setExpFile(e.target.files?.[0] ?? null)}
                  />
                </label>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Remarks</label>
                <input
                  value={expRemarks}
                  onChange={(e) => setExpRemarks(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={recordExpenseMutation.isPending}
                className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold cursor-pointer"
              >
                {recordExpenseMutation.isPending ? 'Saving...' : 'Save Expense'}
              </button>
            </form>
          )}

          <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <span className="font-bold text-sm text-slate-900">Expense History</span>
              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search expenses..."
                  className="w-full pl-9 pr-3 py-1.5 rounded-xl border border-slate-200 text-xs"
                />
              </div>
            </div>
            {loadingExp ? (
              <div className="p-8 flex justify-center">
                <Loader2 className="w-6 h-6 animate-spin text-emerald-700" />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="py-3 px-4">ID &amp; Date</th>
                      <th className="py-3 px-4">Category &amp; Description</th>
                      <th className="py-3 px-4">Paid By</th>
                      <th className="py-3 px-4 text-right">Amount</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredExpenses.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-slate-400">
                          No expenses recorded yet.
                        </td>
                      </tr>
                    ) : (
                      filteredExpenses.map((e) => (
                        <tr key={e.id} className={e.is_void ? 'bg-red-50/40 opacity-65' : ''}>
                          <td className="py-3 px-4">
                            <div className="font-semibold text-slate-900">{e.expense_code}</div>
                            <div className="text-xs text-slate-400">{e.expense_date}</div>
                          </td>
                          <td className="py-3 px-4">
                            <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[11px] font-semibold capitalize">
                              {e.category}
                            </span>
                            <div className="text-slate-800 mt-0.5">{e.description}</div>
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-600">
                            {e.paid_by || '—'}
                            <div className="uppercase text-slate-400">{e.payment_method}</div>
                          </td>
                          <td className="py-3 px-4 text-right font-bold text-red-700">
                            {fmtCur(e.amount)}
                            {e.is_void && <div className="text-[10px]">VOID</div>}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap space-x-1">
                            {e.bill_url && (
                              <button
                                onClick={() => openBillAttachment(e.bill_url!)}
                                className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-emerald-700 cursor-pointer"
                                title="View Attached Bill"
                              >
                                <ExternalLink className="w-4 h-4" />
                              </button>
                            )}
                            {canVoid && !e.is_void && (
                              <button
                                onClick={() => {
                                  setVoidTarget({
                                    type: 'expense',
                                    id: e.id,
                                    code: e.expense_code,
                                    amount: e.amount,
                                  });
                                  setVoidReason('');
                                }}
                                className="p-1.5 rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                                title="Void Expense"
                              >
                                <XCircle className="w-4 h-4" />
                              </button>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Payment Receipt Modal */}
      {payReceipt && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 print:static print:bg-white print:p-0">
          <div className="bg-white rounded-2xl w-full max-w-md shadow-xl overflow-hidden print:shadow-none">
            <div className="print:hidden px-5 py-3 border-b border-slate-100 flex justify-between items-center">
              <span className="font-bold text-sm">Customer Payment Receipt</span>
              <button onClick={() => setPayReceipt(null)} className="p-1 text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-3 text-sm">
              <div className="text-center border-b border-dashed border-slate-300 pb-3">
                <h3 className="font-bold text-lg">{instSettings?.institution_name || 'TCMS'}</h3>
                <p className="text-xs text-emerald-700 font-semibold">CUSTOMER PAYMENT RECEIPT</p>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div><span className="text-slate-400">Receipt:</span> <p className="font-bold">{payReceipt.payment_code}</p></div>
                <div className="text-right"><span className="text-slate-400">Date:</span> <p className="font-semibold">{payReceipt.payment_date}</p></div>
                <div><span className="text-slate-400">Customer:</span> <p className="font-semibold">{payReceipt.customer.full_name}</p></div>
                <div className="text-right"><span className="text-slate-400">Sale Ref:</span> <p className="font-semibold">{payReceipt.sale.sale_code}</p></div>
              </div>
              <div className="border-y border-dashed border-slate-300 py-3 flex justify-between items-center">
                <span className="font-semibold">Amount Received ({payReceipt.payment_method.toUpperCase()})</span>
                <span className="text-xl font-bold text-emerald-800">{fmtCur(payReceipt.amount_received)}</span>
              </div>
              {payReceipt.transaction_ref && (
                <p className="text-xs text-slate-500">Transaction Ref: {payReceipt.transaction_ref}</p>
              )}
              <p className="text-center text-[11px] text-slate-400 pt-2">
                {instSettings?.receipt_footer || 'Thank you for supporting our Tea Challenge!'}
              </p>
            </div>
            <div className="print:hidden px-5 py-3 bg-slate-50 border-t border-slate-100 flex gap-2">
              <button
                onClick={() => window.print()}
                className="flex-1 py-2 rounded-xl bg-emerald-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-4 h-4" /> Print
              </button>
              <button
                onClick={() => sharePaymentWhatsApp(payReceipt)}
                className="flex-1 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Share2 className="w-4 h-4" /> WhatsApp
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Volunteer Deposit Receipt Modal */}
      {depReceipt && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 print:static print:bg-white print:p-0">
          <div className="bg-white rounded-2xl w-full max-w-md shadow-xl overflow-hidden print:shadow-none">
            <div className="print:hidden px-5 py-3 border-b border-slate-100 flex justify-between items-center">
              <span className="font-bold text-sm">Volunteer Deposit Receipt</span>
              <button onClick={() => setDepReceipt(null)} className="p-1 text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-3 text-sm">
              <div className="text-center border-b border-dashed border-slate-300 pb-3">
                <h3 className="font-bold text-lg">{instSettings?.institution_name || 'TCMS'}</h3>
                <p className="text-xs text-emerald-700 font-semibold">VOLUNTEER DEPOSIT RECEIPT</p>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div><span className="text-slate-400">Deposit ID:</span> <p className="font-bold">{depReceipt.deposit_code}</p></div>
                <div className="text-right"><span className="text-slate-400">Date:</span> <p className="font-semibold">{depReceipt.deposit_date}</p></div>
                <div>
                  <span className="text-slate-400">Volunteer:</span>
                  <p className="font-semibold">{depReceipt.year_volunteer.volunteer.full_name}</p>
                  <p className="text-slate-500 capitalize">{depReceipt.year_volunteer.category}</p>
                </div>
                <div className="text-right">
                  <span className="text-slate-400">Received By:</span>
                  <p className="font-semibold">{depReceipt.receiver?.full_name || 'Admin'}</p>
                </div>
              </div>
              <div className="border-y border-dashed border-slate-300 py-3 flex justify-between items-center">
                <span className="font-semibold">Amount Deposited ({depReceipt.payment_method.toUpperCase()})</span>
                <span className="text-xl font-bold text-emerald-800">{fmtCur(depReceipt.amount_deposited)}</span>
              </div>
              {depReceipt.transaction_ref && (
                <p className="text-xs text-slate-500">Ref: {depReceipt.transaction_ref}</p>
              )}
              <p className="text-center text-[11px] text-slate-400 pt-2">
                Collection Transfer Acknowledgement — {selectedYear?.year_name}
              </p>
            </div>
            <div className="print:hidden px-5 py-3 bg-slate-50 border-t border-slate-100 flex gap-2">
              <button
                onClick={() => window.print()}
                className="flex-1 py-2 rounded-xl bg-emerald-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-4 h-4" /> Print
              </button>
              <button
                onClick={() => shareDepositWhatsApp(depReceipt)}
                className="flex-1 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Share2 className="w-4 h-4" /> WhatsApp
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Admin Void Confirmation Modal */}
      {voidTarget && (
        <div className="print:hidden fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-5 space-y-4 shadow-xl">
            <h3 className="font-bold text-red-700">Void {voidTarget.code} ({fmtCur(voidTarget.amount)})</h3>
            <p className="text-xs text-slate-600">
              This transaction will be marked VOID (never deleted) and logged in the audit trail.
            </p>
            <input
              required
              value={voidReason}
              onChange={(e) => setVoidReason(e.target.value)}
              placeholder="Enter mandatory reason..."
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setVoidTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                disabled={!voidReason.trim() || voidMutation.isPending}
                onClick={() => voidMutation.mutate()}
                className="px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                {voidMutation.isPending ? 'Voiding...' : 'Confirm Void'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}