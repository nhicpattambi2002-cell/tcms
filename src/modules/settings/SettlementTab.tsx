import { useState, useMemo, type FormEvent } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  AlertTriangle,
  Search,
  Printer,
  RotateCcw,
  X,
  Loader2,
  Download,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';
import { useYear } from '../../context/YearContext';
import { exportToExcel, exportToPdf } from '../../lib/exportUtils';
import type { InstitutionSettings } from '../../types/people';
import type { SettlementReportRow } from '../../types/settlement';

export function SettlementTab() {
  const { isAdmin } = useAuth();
  const { selectedYear, isReadOnlyYear } = useYear();
  const queryClient = useQueryClient();
  const canSettle = isAdmin && !isReadOnlyYear;

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'completed'>('all');
  const [target, setTarget] = useState<SettlementReportRow | null>(null);
  const [statementRow, setStatementRow] = useState<SettlementReportRow | null>(null);

  const [adjustmentAmt, setAdjustmentAmt] = useState('0');
  const [overrideApproved, setOverrideApproved] = useState(false);
  const [approvalReason, setApprovalReason] = useState('');
  const [remarks, setRemarks] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const { data: rows = [], isLoading } = useQuery({
    queryKey: ['settlement_report', selectedYear?.id],
    enabled: Boolean(selectedYear?.id),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('v_settlement_report')
        .select('*')
        .eq('challenge_year_id', selectedYear!.id)
        .order('volunteer_name');
      if (error) throw error;
      return (data ?? []) as SettlementReportRow[];
    },
  });

  const { data: instSettings } = useQuery({
    queryKey: ['institution_settings'],
    queryFn: async () => {
      const { data } = await supabase.from('institution_settings').select('*').eq('id', 1).single();
      return data as InstitutionSettings | null;
    },
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (statusFilter === 'completed' && r.settlement_status !== 'completed') return false;
      if (statusFilter === 'pending' && r.settlement_status === 'completed') return false;
      if (!q) return true;
      return (
        r.volunteer_name.toLowerCase().includes(q) ||
        r.volunteer_code.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q)
      );
    });
  }, [rows, search, statusFilter]);

  const counts = useMemo(() => {
    const completed = rows.filter((r) => r.settlement_status === 'completed').length;
    const readyToSettle = rows.filter(
      (r) =>
        r.settlement_status !== 'completed' &&
        Math.abs(Number(r.remaining_stock)) <= 0.001 &&
        Math.abs(Number(r.cash_held_by_volunteer)) <= 0.01 &&
        Number(r.customer_outstanding) <= 0.01
    ).length;
    return { total: rows.length, completed, pending: rows.length - completed, readyToSettle };
  }, [rows]);

  const settleMutation = useMutation({
    mutationFn: async () => {
      if (!target || !selectedYear) return;
      const { error } = await supabase.rpc('complete_volunteer_settlement', {
        p_challenge_year_id: selectedYear.id,
        p_year_volunteer_id: target.year_volunteer_id,
        p_adjustment_amount: Number(adjustmentAmt || 0),
        p_override_approved: overrideApproved,
        p_approval_reason: approvalReason || null,
        p_remarks: remarks || null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      setMsg(`Final settlement completed for ${target?.volunteer_name}!`);
      setErr(null);
      setTarget(null);
      queryClient.invalidateQueries({ queryKey: ['settlement_report', selectedYear?.id] });
    },
    onError: (e: Error) => setErr(e.message),
  });

  const reopenMutation = useMutation({
    mutationFn: async (row: SettlementReportRow) => {
      if (!row.settlement_id) return;
      const reason = window.prompt(`Enter mandatory reason to reopen settlement for ${row.volunteer_name}:`);
      if (!reason || !reason.trim()) return;
      const { error } = await supabase.rpc('reopen_volunteer_settlement', {
        p_settlement_id: row.settlement_id,
        p_reason: reason.trim(),
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['settlement_report', selectedYear?.id] });
    },
    onError: (e: Error) => setErr(e.message),
  });

  const openSettleModal = (row: SettlementReportRow) => {
    setTarget(row);
    setAdjustmentAmt('0');
    setOverrideApproved(false);
    setApprovalReason('');
    setRemarks('');
    setErr(null);
  };

  const targetHasDiff = target
    ? Math.abs(Number(target.remaining_stock)) > 0.001 ||
      Math.abs(Number(target.cash_held_by_volunteer) - Number(adjustmentAmt || 0)) > 0.01 ||
      Number(target.customer_outstanding) > 0.01
    : false;

  const handleSettleSubmit = (e: FormEvent) => {
    e.preventDefault();
    settleMutation.mutate();
  };

  const fmtCur = (n: number) => `₹${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
  const fmtQty = (n: number) => Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 3 });

  const handleExport = async (type: 'xlsx' | 'pdf') => {
    const headers = [
      'Code', 'Volunteer', 'Category', 'Issued', 'Sold', 'Returned', 'Rem. Stock',
      'Sales', 'Cust. Paid', 'Cust. Due', 'Deposited', 'Cash Held', 'Status',
    ];
    const data = filtered.map((r) => [
      r.volunteer_code,
      r.volunteer_name,
      r.category,
      r.qty_issued,
      r.qty_sold,
      Number(r.qty_returned_good) + Number(r.qty_returned_damaged),
      r.remaining_stock,
      r.total_bill_value,
      r.total_customer_payments,
      r.customer_outstanding,
      r.total_deposited,
      r.cash_held_by_volunteer,
      r.settlement_status.toUpperCase(),
    ]);

    if (type === 'xlsx') {
      await exportToExcel(`TCMS_Final_Settlement_${selectedYear?.year_name ?? 'year'}`, 'Final Settlement', headers, data);
    } else {
      await exportToPdf(
        `TCMS_Final_Settlement_${selectedYear?.year_name ?? 'year'}`,
        `${instSettings?.institution_name || 'TCMS'} — Final Settlement Report`,
        `Challenge Year: ${selectedYear?.year_name} | Generated: ${new Date().toLocaleDateString('en-IN')}`,
        headers,
        data
      );
    }
  };

  return (
    <div className="space-y-4">
      {/* KPI Strip */}
      <div className="print:hidden grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl border border-slate-200 p-3.5">
          <p className="text-xs text-slate-500">Total Volunteers</p>
          <p className="text-xl font-bold text-slate-900">{counts.total}</p>
        </div>
        <div className="bg-emerald-50 rounded-2xl border border-emerald-200 p-3.5">
          <p className="text-xs text-emerald-800">Settled / Cleared</p>
          <p className="text-xl font-bold text-emerald-900">{counts.completed}</p>
        </div>
        <div className="bg-amber-50 rounded-2xl border border-amber-200 p-3.5">
          <p className="text-xs text-amber-800">Pending Settlement</p>
          <p className="text-xl font-bold text-amber-900">{counts.pending}</p>
        </div>
        <div className="bg-blue-50 rounded-2xl border border-blue-200 p-3.5">
          <p className="text-xs text-blue-800">Zero-Variance Ready</p>
          <p className="text-xl font-bold text-blue-900">{counts.readyToSettle}</p>
        </div>
      </div>

      {/* Controls */}
      <div className="print:hidden bg-white rounded-2xl border border-slate-200 p-3.5 flex flex-col sm:flex-row gap-2.5 justify-between">
        <div className="flex flex-1 gap-2">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search volunteer..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
            className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
          >
            <option value="all">All Status</option>
            <option value="pending">Pending</option>
            <option value="completed">Settled</option>
          </select>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => handleExport('xlsx')}
            className="px-3 py-2 rounded-xl bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Excel (.xlsx)
          </button>
          <button
            onClick={() => handleExport('pdf')}
            className="px-3 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" /> PDF
          </button>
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

      {/* Reconciliation Table */}
      <div className="print:hidden bg-white rounded-2xl border border-slate-200 overflow-x-auto">
        {isLoading ? (
          <div className="p-10 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-emerald-700" /></div>
        ) : (
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 uppercase text-slate-500">
              <tr>
                <th className="py-3 px-3">Volunteer</th>
                <th className="py-3 px-3 text-right">Issued / Sold</th>
                <th className="py-3 px-3 text-right">Rem. Stock</th>
                <th className="py-3 px-3 text-right">Sales</th>
                <th className="py-3 px-3 text-right">Cust. Due</th>
                <th className="py-3 px-3 text-right">Deposited</th>
                <th className="py-3 px-3 text-right">Cash Held</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((r) => (
                <tr key={r.year_volunteer_id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-3">
                    <div className="font-semibold text-slate-900">{r.volunteer_name}</div>
                    <div className="text-[11px] text-slate-400 capitalize">{r.volunteer_code} • {r.category}</div>
                  </td>
                  <td className="py-3 px-3 text-right">
                    {fmtQty(r.qty_issued)} / <span className="text-emerald-700 font-semibold">{fmtQty(r.qty_sold)}</span>
                  </td>
                  <td className={`py-3 px-3 text-right font-bold ${Number(r.remaining_stock) > 0 ? 'text-red-600' : 'text-emerald-700'}`}>
                    {fmtQty(r.remaining_stock)}
                  </td>
                  <td className="py-3 px-3 text-right font-semibold">{fmtCur(r.total_bill_value)}</td>
                  <td className={`py-3 px-3 text-right font-semibold ${Number(r.customer_outstanding) > 0 ? 'text-amber-700' : 'text-slate-500'}`}>
                    {fmtCur(r.customer_outstanding)}
                  </td>
                  <td className="py-3 px-3 text-right text-emerald-700 font-semibold">{fmtCur(r.total_deposited)}</td>
                  <td className={`py-3 px-3 text-right font-bold ${Math.abs(Number(r.cash_held_by_volunteer)) > 0.01 ? 'text-blue-900 bg-blue-50/50' : 'text-emerald-700'}`}>
                    {fmtCur(r.cash_held_by_volunteer)}
                  </td>
                  <td className="py-3 px-3">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-bold uppercase ${
                        r.settlement_status === 'completed'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {r.settlement_status}
                    </span>
                  </td>
                  <td className="py-3 px-3 text-right whitespace-nowrap space-x-1">
                    <button
                      onClick={() => setStatementRow(r)}
                      title="Print Settlement Statement"
                      className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-emerald-700 cursor-pointer"
                    >
                      <Printer className="w-4 h-4" />
                    </button>
                    {canSettle && r.settlement_status !== 'completed' && (
                      <button
                        onClick={() => openSettleModal(r)}
                        className="px-2.5 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-semibold cursor-pointer"
                      >
                        Settle
                      </button>
                    )}
                    {canSettle && r.settlement_status === 'completed' && (
                      <button
                        onClick={() => reopenMutation.mutate(r)}
                        title="Reopen Settlement"
                        className="p-1.5 rounded-lg text-slate-400 hover:bg-amber-50 hover:text-amber-700 cursor-pointer"
                      >
                        <RotateCcw className="w-4 h-4" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Finalize Settlement Modal */}
      {target && (
        <div className="print:hidden fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-lg shadow-xl overflow-hidden">
            <div className="px-5 py-4 bg-emerald-950 text-white flex items-center justify-between">
              <div>
                <p className="text-xs text-emerald-300">FINAL SETTLEMENT RECONCILIATION</p>
                <h3 className="font-bold text-base">{target.volunteer_name} ({target.volunteer_code})</h3>
              </div>
              <button onClick={() => setTarget(null)} className="p-1 text-emerald-200"><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={handleSettleSubmit} className="p-5 space-y-4 text-sm">
              <div className="grid grid-cols-3 gap-2 text-xs">
                <div className="p-2.5 rounded-xl bg-slate-50">
                  <p className="text-slate-500">Remaining Stock</p>
                  <p className={`font-bold text-sm ${Number(target.remaining_stock) > 0 ? 'text-red-600' : 'text-emerald-700'}`}>
                    {fmtQty(target.remaining_stock)}
                  </p>
                </div>
                <div className="p-2.5 rounded-xl bg-blue-50">
                  <p className="text-blue-700">Cash Held</p>
                  <p className="font-bold text-sm text-blue-900">{fmtCur(target.cash_held_by_volunteer)}</p>
                </div>
                <div className="p-2.5 rounded-xl bg-amber-50">
                  <p className="text-amber-800">Cust. Outstanding</p>
                  <p className="font-bold text-sm text-amber-900">{fmtCur(target.customer_outstanding)}</p>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Approved Cash Adjustment (₹) (Optional)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={adjustmentAmt}
                  onChange={(e) => setAdjustmentAmt(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              {targetHasDiff ? (
                <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 space-y-2.5 text-xs text-amber-900">
                  <div className="flex items-start gap-2 font-semibold">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
                    <span>
                      Unresolved Balance Detected! Settlement cannot be completed unless Stock, Cash Held, and Customer Dues are zero — OR you explicitly approve the variance below.
                    </span>
                  </div>
                  <label className="flex items-center gap-2 font-semibold">
                    <input
                      type="checkbox"
                      checked={overrideApproved}
                      onChange={(e) => setOverrideApproved(e.target.checked)}
                    />
                    I explicitly approve finalizing with remaining variance
                  </label>
                  {overrideApproved && (
                    <input
                      required
                      value={approvalReason}
                      onChange={(e) => setApprovalReason(e.target.value)}
                      placeholder="Mandatory approval reason (e.g., Customer credit transferred to office)..."
                      className="w-full px-3 py-2 rounded-xl border border-amber-300 bg-white text-slate-900 text-xs"
                    />
                  )}
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 font-semibold flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4" />
                  All stock &amp; cash accounts are 100% reconciled (Zero Variance). Ready to finalize!
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Settlement Remarks</label>
                <input
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder="Optional final note"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setTarget(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={settleMutation.isPending || (targetHasDiff && (!overrideApproved || !approvalReason.trim()))}
                  className="px-5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {settleMutation.isPending ? 'Finalizing...' : 'Mark Settlement Complete'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Printable Volunteer Final Settlement Statement */}
      {statementRow && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 print:static print:bg-white print:p-0">
          <div className="bg-white rounded-2xl w-full max-w-lg shadow-xl overflow-hidden print:shadow-none print:max-w-full">
            <div className="print:hidden px-5 py-3 border-b border-slate-100 flex justify-between items-center">
              <span className="font-bold text-sm">Final Volunteer Settlement Statement</span>
              <button onClick={() => setStatementRow(null)} className="p-1 text-slate-400"><X className="w-5 h-5" /></button>
            </div>
            <div className="p-6 space-y-4 text-sm">
              <div className="text-center border-b-2 border-emerald-900 pb-3">
                <h2 className="text-lg font-bold text-slate-900">
                  {instSettings?.institution_name || 'Tea Challenge Management System'}
                </h2>
                <p className="text-xs font-bold text-emerald-800 uppercase tracking-wider mt-0.5">
                  FINAL VOLUNTEER SETTLEMENT STATEMENT — {selectedYear?.year_name}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 p-3 rounded-xl">
                <div><span className="text-slate-400">Volunteer:</span> <p className="font-bold text-slate-900">{statementRow.volunteer_name}</p></div>
                <div className="text-right"><span className="text-slate-400">Code / Category:</span> <p className="font-semibold capitalize">{statementRow.volunteer_code} • {statementRow.category}</p></div>
                <div><span className="text-slate-400">Settlement ID:</span> <p className="font-semibold">{statementRow.settlement_code || 'PENDING'}</p></div>
                <div className="text-right"><span className="text-slate-400">Status:</span> <p className="font-bold uppercase text-emerald-800">{statementRow.settlement_status}</p></div>
              </div>

              <div className="space-y-1.5 text-xs">
                <p className="font-bold text-slate-700 uppercase">1. Stock Reconciliation</p>
                <div className="grid grid-cols-4 gap-2 text-center">
                  <div className="p-2 rounded border border-slate-200"><p className="text-slate-400">Issued</p><p className="font-bold">{fmtQty(statementRow.qty_issued)}</p></div>
                  <div className="p-2 rounded border border-slate-200"><p className="text-slate-400">Sold</p><p className="font-bold">{fmtQty(statementRow.qty_sold)}</p></div>
                  <div className="p-2 rounded border border-slate-200"><p className="text-slate-400">Returned</p><p className="font-bold">{fmtQty(Number(statementRow.qty_returned_good) + Number(statementRow.qty_returned_damaged))}</p></div>
                  <div className="p-2 rounded border border-slate-200"><p className="text-slate-400">Balance</p><p className="font-bold">{fmtQty(statementRow.remaining_stock)}</p></div>
                </div>
              </div>

              <div className="space-y-1.5 text-xs">
                <p className="font-bold text-slate-700 uppercase">2. Financial Reconciliation</p>
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl px-3">
                  <div className="py-2 flex justify-between"><span>Total Sales (incl. Extra {fmtCur(statementRow.extra_contribution)})</span><strong>{fmtCur(statementRow.total_bill_value)}</strong></div>
                  <div className="py-2 flex justify-between"><span>Customer Payments Received (Total)</span><strong>{fmtCur(statementRow.total_customer_payments)}</strong></div>
                  <div className="py-2 flex justify-between text-amber-800"><span>Customer Outstanding Dues</span><strong>{fmtCur(statementRow.customer_outstanding)}</strong></div>
                  <div className="py-2 flex justify-between text-emerald-800"><span>Total Deposited to Institution</span><strong>{fmtCur(statementRow.total_deposited)}</strong></div>
                  <div className="py-2 flex justify-between text-blue-900 font-bold"><span>Cash Held by Volunteer</span><span>{fmtCur(statementRow.cash_held_by_volunteer)}</span></div>
                </div>
              </div>

              {statementRow.approval_reason && (
                <div className="p-2.5 rounded-lg bg-amber-50 text-xs text-amber-900">
                  <strong>Approved Variance Note:</strong> {statementRow.approval_reason}
                </div>
              )}

              <div className="grid grid-cols-2 gap-6 pt-8 text-xs text-center text-slate-500">
                <div className="border-t border-slate-400 pt-1">Volunteer Signature</div>
                <div className="border-t border-slate-400 pt-1">
                  Authorized Signatory {statementRow.settled_by_name ? `(${statementRow.settled_by_name})` : ''}
                </div>
              </div>
            </div>

            <div className="print:hidden px-5 py-3 bg-slate-50 border-t border-slate-100 flex justify-end">
              <button
                onClick={() => window.print()}
                className="px-5 py-2 rounded-xl bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-4 h-4" /> Print / Save PDF
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}