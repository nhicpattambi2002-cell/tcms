import { useState, type ChangeEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import * as XLSX from 'xlsx';
import { Upload, Download, X, Loader2, CheckCircle2, AlertCircle, FileSpreadsheet } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useYear } from '../context/YearContext';

type ImportMode = 'volunteers' | 'customers';

interface ParsedRow {
  full_name: string;
  category?: string;
  admission_no?: string;
  phone?: string;
  class_name?: string;
  department?: string;
  place?: string;
}

const VALID_CATEGORIES = ['student', 'teacher', 'committee', 'public'];

function normalizeCategory(val: string | undefined): string {
  const v = (val || '').trim().toLowerCase();
  if (VALID_CATEGORIES.includes(v)) return v;
  if (v.includes('teach') || v.includes('ustad')) return 'teacher';
  if (v.includes('comm')) return 'committee';
  if (v.includes('pub')) return 'public';
  return 'student';
}

export function BulkPeopleImport() {
  const qc = useQueryClient();
  const { selectedYear, isReadOnlyYear } = useYear();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<ImportMode>('volunteers');
  const [rows, setRows] = useState<ParsedRow[]>([]);
  const [fileName, setFileName] = useState('');
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState('');
  const [result, setResult] = useState<{ ok: number; fail: number; error?: string } | null>(null);

  if (isReadOnlyYear) return null;

  const downloadTemplate = () => {
    const data =
      mode === 'volunteers'
        ? [
            { full_name: 'Muhammed Anas', category: 'student', admission_no: 'AD-101', phone: '9876543210', class_name: 'Plus Two', department: 'Humanities', place: 'Pattambi' },
            { full_name: 'Usthad Rasheed', category: 'teacher', admission_no: '', phone: '9847012345', class_name: '', department: 'Arabic', place: 'Kondurkara' },
            { full_name: 'Abdul Latheef', category: 'committee', admission_no: '', phone: '9447123456', class_name: '', department: '', place: 'Palakkad' },
            { full_name: 'Salman Faris', category: 'public', admission_no: '', phone: '9946098765', class_name: '', department: '', place: 'Thrithala' },
          ]
        : [
            { full_name: 'Ashraf K', phone: '9846011223', place: 'Malappuram' },
            { full_name: 'Basheer P', phone: '9447099887', place: 'Pattambi' },
          ];

    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, mode === 'volunteers' ? 'Volunteers' : 'Customers');
    XLSX.writeFile(wb, mode === 'volunteers' ? 'TCMS_Volunteers_Template.xlsx' : 'TCMS_Customers_Template.xlsx');
  };

  const handleFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setResult(null);
    setFileName(file.name);

    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf, { type: 'array' });
    const ws = wb.Sheets[wb.SheetNames[0]];
    const json = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '' });

    const parsed: ParsedRow[] = json
      .map((r) => ({
        full_name: String(r.full_name || r.name || r.Name || '').trim(),
        category: normalizeCategory(String(r.category || r.Category || 'student')),
        admission_no: String(r.admission_no || r.ad_no || r.adno || r.admission || '').trim(),
        phone: String(r.phone || r.Phone || '').trim(),
        class_name: String(r.class_name || r.class || r.Class || '').trim(),
        department: String(r.department || r.Department || '').trim(),
        place: String(r.place || r.Place || '').trim(),
      }))
      .filter((r) => r.full_name.length > 0);

    setRows(parsed);
    e.target.value = '';
  };

  const handleImport = async () => {
    if (rows.length === 0) return;
    setImporting(true);
    setResult(null);
    let ok = 0;
    let fail = 0;
    let lastError = '';
    const CHUNK = 50;

    for (let i = 0; i < rows.length; i += CHUNK) {
      const batch = rows.slice(i, i + CHUNK);
      setProgress(`${Math.min(i + batch.length, rows.length)} / ${rows.length}`);

      try {
        if (mode === 'volunteers') {
          const volPayload = batch.map((r) => ({
            full_name: r.full_name,
            phone: r.phone || null,
            place: r.place || null,
          }));

          const { data: vols, error: vErr } = await supabase
            .from('volunteers')
            .insert(volPayload)
            .select('id');

          if (vErr || !vols) throw vErr || new Error('Volunteer batch insert failed');

          if (selectedYear?.id) {
            const yvPayload = vols.map((v, idx) => ({
              challenge_year_id: selectedYear.id,
              volunteer_id: v.id,
              category: batch[idx].category || 'student',
              admission_no: batch[idx].admission_no || null,
              class_name: batch[idx].class_name || null,
              department: batch[idx].department || null,
            }));

            const { error: yvErr } = await supabase.from('year_volunteers').insert(yvPayload);
            if (yvErr) throw yvErr;
          }
          ok += batch.length;
        } else {
          const custPayload = batch.map((r) => ({
            full_name: r.full_name,
            phone: r.phone || null,
            place: r.place || null,
          }));
          const { error: cErr } = await supabase.from('customers').insert(custPayload);
          if (cErr) throw cErr;
          ok += batch.length;
        }
      } catch (err: unknown) {
        fail += batch.length;
        lastError = err instanceof Error ? err.message : String((err as { message?: string })?.message || 'Error');
      }
    }

    await qc.invalidateQueries();
    setResult({ ok, fail, error: lastError || undefined });
    setProgress('');
    setImporting(false);
    if (fail === 0) setRows([]);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpen(true);
          setResult(null);
          setRows([]);
          setFileName('');
        }}
        className="px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs sm:text-sm font-semibold flex items-center gap-1.5 shadow-2xs cursor-pointer"
      >
        <FileSpreadsheet className="w-4 h-4" />
        <span>Bulk Import</span>
      </button>

      {open && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-[28px] w-full max-w-lg max-h-[90vh] overflow-y-auto p-6 space-y-4 shadow-2xl border border-sky-100">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-[#1e2952]">Bulk Excel / CSV Import</h2>
              <button onClick={() => setOpen(false)} className="p-2 rounded-full hover:bg-slate-100 cursor-pointer">
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {(['volunteers', 'customers'] as ImportMode[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    setMode(m);
                    setRows([]);
                    setFileName('');
                    setResult(null);
                  }}
                  className={`py-2.5 rounded-xl text-xs font-bold capitalize cursor-pointer border ${
                    mode === m
                      ? 'bg-[#0277bd] text-white border-[#0277bd]'
                      : 'bg-white text-slate-700 border-sky-200'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>

            <div className="p-3.5 rounded-2xl bg-sky-50/70 border border-sky-100 space-y-2">
              <p className="text-xs font-bold text-slate-800">Step 1: Download Template</p>
              <p className="text-[11px] text-slate-600">
                Template download cheythu Excel-il fill cheyyuka.
                {mode === 'volunteers' && ' Category: student, teacher, committee, public. Students-inu admission_no kodukkam.'}
              </p>
              <button
                type="button"
                onClick={downloadTemplate}
                className="w-full py-2.5 px-4 rounded-xl bg-white border border-sky-300 text-sky-800 text-xs font-bold flex items-center justify-center gap-2 hover:bg-sky-100/60 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Download {mode === 'volunteers' ? 'Volunteers' : 'Customers'} Template (.xlsx)</span>
              </button>
            </div>

            <div className="p-3.5 rounded-2xl bg-emerald-50/60 border border-emerald-100 space-y-2">
              <p className="text-xs font-bold text-slate-800">Step 2: Upload Filled Excel / CSV</p>
              <label className="w-full py-3 px-4 rounded-xl bg-white border border-dashed border-emerald-300 text-emerald-800 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer hover:bg-emerald-50">
                <Upload className="w-4 h-4" />
                <span>{fileName ? `Selected: ${fileName}` : 'Choose .xlsx or .csv file'}</span>
                <input type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={handleFile} />
              </label>
            </div>

            {rows.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-bold text-slate-700">
                  Preview ({rows.length} {mode} ready to import):
                </p>
                <div className="max-h-40 overflow-y-auto rounded-xl border border-slate-200 text-xs">
                  <table className="w-full text-left">
                    <thead className="bg-slate-50 text-[10px] uppercase text-slate-500 sticky top-0">
                      <tr>
                        <th className="py-2 px-3">Name</th>
                        {mode === 'volunteers' && <th className="py-2 px-3">Category</th>}
                        {mode === 'volunteers' && <th className="py-2 px-3">Ad. No</th>}
                        <th className="py-2 px-3">Phone</th>
                        <th className="py-2 px-3">Place</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {rows.slice(0, 20).map((r, i) => (
                        <tr key={i}>
                          <td className="py-1.5 px-3 font-medium">{r.full_name}</td>
                          {mode === 'volunteers' && <td className="py-1.5 px-3 capitalize">{r.category}</td>}
                          {mode === 'volunteers' && <td className="py-1.5 px-3 text-slate-600">{r.admission_no || '—'}</td>}
                          <td className="py-1.5 px-3 text-slate-500">{r.phone || '—'}</td>
                          <td className="py-1.5 px-3 text-slate-500">{r.place || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {result && (
              <div
                className={`p-3 rounded-xl text-xs font-semibold flex items-start gap-2 ${
                  result.fail === 0
                    ? 'bg-emerald-50 border border-emerald-200 text-emerald-800'
                    : 'bg-amber-50 border border-amber-200 text-amber-900'
                }`}
              >
                {result.fail === 0 ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                )}
                <div>
                  <p>Imported: {result.ok} | Failed: {result.fail}</p>
                  {result.error && <p className="text-[11px] font-normal mt-0.5">{result.error}</p>}
                </div>
              </div>
            )}

            <button
              type="button"
              disabled={importing || rows.length === 0}
              onClick={handleImport}
              className="w-full py-3.5 rounded-full bg-gradient-to-r from-[#262254] via-[#1c4b82] to-[#0284c7] text-white font-bold text-sm shadow-lg flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {importing && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{importing ? `Importing ${progress}...` : `Import ${rows.length} ${mode}`}</span>
            </button>
          </div>
        </div>
      )}
    </>
  );
}