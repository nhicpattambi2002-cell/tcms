import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ShieldAlert, Download, Database, Loader2 } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useYear } from '../../context/YearContext';
import { exportMultiSheetExcel } from '../../lib/exportUtils';
import type { AuditLogRow } from '../../types/settlement';

export function AuditBackupTab() {
  const { selectedYear } = useYear();
  const [backingUp, setBackingUp] = useState(false);

  const { data: logs = [], isLoading } = useQuery({
    queryKey: ['audit_logs', selectedYear?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('audit_logs')
        .select('*, actor:profiles(full_name, role)')
        .order('created_at', { ascending: false })
        .limit(150);
      if (error) throw error;
      return (data ?? []) as unknown as AuditLogRow[];
    },
  });

  const downloadFullBackup = async (format: 'json' | 'xlsx') => {
    if (!selectedYear) return;
    setBackingUp(true);
    try {
      const [vols, custs, stock, sales, pays, deps, exps, settles] = await Promise.all([
        supabase.from('v_volunteer_financial_summary').select('*').eq('challenge_year_id', selectedYear.id),
        supabase.from('customers').select('*'),
        supabase.from('v_institution_stock_summary').select('*').eq('challenge_year_id', selectedYear.id),
        supabase.from('v_sales_summary').select('*').eq('challenge_year_id', selectedYear.id),
        supabase.from('payments').select('*').eq('challenge_year_id', selectedYear.id),
        supabase.from('volunteer_deposits').select('*').eq('challenge_year_id', selectedYear.id),
        supabase.from('expenses').select('*').eq('challenge_year_id', selectedYear.id),
        supabase.from('v_settlement_report').select('*').eq('challenge_year_id', selectedYear.id),
      ]);

      const stamp = new Date().toISOString().slice(0, 10);
      if (format === 'json') {
        const bundle = {
          exported_at: new Date().toISOString(),
          challenge_year: selectedYear,
          volunteers: vols.data ?? [],
          customers: custs.data ?? [],
          stock: stock.data ?? [],
          sales: sales.data ?? [],
          payments: pays.data ?? [],
          deposits: deps.data ?? [],
          expenses: exps.data ?? [],
          settlements: settles.data ?? [],
        };
        const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `TCMS_Backup_${selectedYear.year_name}_${stamp}.json`;
        a.click();
        URL.revokeObjectURL(url);
      } else {
        const toSheet = (name: string, rows: Record<string, unknown>[]) => {
          if (!rows.length) return { name, headers: ['Info'], rows: [['No records']] };
          const headers = Object.keys(rows[0]);
          return {
            name,
            headers,
            rows: rows.map((r) => headers.map((h) => String(r[h] ?? ''))),
          };
        };
        await exportMultiSheetExcel(`TCMS_Full_Backup_${selectedYear.year_name}_${stamp}`, [
          toSheet('Volunteers', (vols.data ?? []) as Record<string, unknown>[]),
          toSheet('Customers', (custs.data ?? []) as Record<string, unknown>[]),
          toSheet('Stock', (stock.data ?? []) as Record<string, unknown>[]),
          toSheet('Sales', (sales.data ?? []) as Record<string, unknown>[]),
          toSheet('Payments', (pays.data ?? []) as Record<string, unknown>[]),
          toSheet('Deposits', (deps.data ?? []) as Record<string, unknown>[]),
          toSheet('Expenses', (exps.data ?? []) as Record<string, unknown>[]),
          toSheet('Settlements', (settles.data ?? []) as Record<string, unknown>[]),
        ]);
      }
    } finally {
      setBackingUp(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Backup Card */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
            <Database className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-bold text-slate-900">Full Challenge Year Backup ({selectedYear?.year_name})</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Download all Volunteers, Customers, Stock, Sales, Payments, Deposits, Expenses &amp; Settlements in one file.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            disabled={backingUp}
            onClick={() => downloadFullBackup('xlsx')}
            className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <Download className="w-4 h-4" />
            {backingUp ? 'Exporting...' : 'Multi-Sheet Excel Backup'}
          </button>
          <button
            disabled={backingUp}
            onClick={() => downloadFullBackup('json')}
            className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <Download className="w-4 h-4" />
            JSON Archive
          </button>
        </div>
      </div>

      {/* Audit Log Viewer */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
          <span className="font-bold text-sm text-slate-900 flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-emerald-700" />
            Immutable Activity &amp; Audit Logs (Latest 150)
          </span>
        </div>
        {isLoading ? (
          <div className="p-10 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-emerald-700" /></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 uppercase text-slate-500">
                <tr>
                  <th className="py-3 px-4">Timestamp</th>
                  <th className="py-3 px-4">User</th>
                  <th className="py-3 px-4">Action</th>
                  <th className="py-3 px-4">Module / Table</th>
                  <th className="py-3 px-4">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.map((l) => (
                  <tr key={l.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4 whitespace-nowrap text-slate-500">
                      {new Date(l.created_at).toLocaleString('en-IN')}
                    </td>
                    <td className="py-2.5 px-4 font-semibold text-slate-800">
                      {l.actor?.full_name || 'System'}
                    </td>
                    <td className="py-2.5 px-4">
                      <span
                        className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                          l.action.includes('VOID') || l.action.includes('CANCEL')
                            ? 'bg-red-100 text-red-700'
                            : 'bg-emerald-50 text-emerald-800'
                        }`}
                      >
                        {l.action}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-slate-600">{l.entity_type}</td>
                    <td className="py-2.5 px-4 text-slate-500 max-w-md truncate font-mono text-[11px]">
                      {JSON.stringify(l.new_data ?? {})}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}