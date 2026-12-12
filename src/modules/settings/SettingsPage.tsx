import { useState, type FormEvent } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Calendar,
  Shield,
  Building,
  Tag,
  ClipboardCheck,
  Database,
  Plus,
  CheckCircle2,
  Archive,
  Loader2,
  Info,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';
import { useYear } from '../../context/YearContext';
import { ProductsSettingsTab } from './ProductsSettingsTab';
import { SettlementTab } from './SettlementTab';
import { AuditBackupTab } from './AuditBackupTab';
import type { UserProfile, UserRole, UserPermissions } from '../../types/auth';
import type { InstitutionSettings } from '../../types/people';

type SettingsTab = 'years' | 'products' | 'settlement' | 'users' | 'institution' | 'audit';

const PERMISSION_LABELS: { key: keyof UserPermissions; label: string }[] = [
  { key: 'can_manage_people', label: 'Manage People' },
  { key: 'can_manage_stock', label: 'Manage Stock' },
  { key: 'can_record_sales', label: 'Record Sales' },
  { key: 'can_record_payments', label: 'Customer Payments' },
  { key: 'can_record_deposits', label: 'Volunteer Deposits' },
  { key: 'can_manage_expenses', label: 'Manage Expenses' },
  { key: 'can_view_reports', label: 'View Reports' },
  { key: 'can_manage_settings', label: 'Settings' },
];

export function SettingsPage() {
  const { user, isAdmin, isSuperAdmin } = useAuth();
  const { years, refreshYears } = useYear();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<SettingsTab>('years');

  const [newYearName, setNewYearName] = useState('');
  const [newStartDate, setNewStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [newYearRemarks, setNewYearRemarks] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const { data: profiles = [], isLoading: loadingUsers } = useQuery({
    queryKey: ['all_profiles'],
    enabled: isAdmin && tab === 'users',
    queryFn: async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .order('created_at', { ascending: true });
      if (error) throw error;
      return (data ?? []) as UserProfile[];
    },
  });

  const { data: inst } = useQuery({
    queryKey: ['institution_settings'],
    enabled: tab === 'institution',
    queryFn: async () => {
      const { data, error } = await supabase
        .from('institution_settings')
        .select('*')
        .eq('id', 1)
        .single();
      if (error) throw error;
      return data as InstitutionSettings;
    },
  });

  const [instName, setInstName] = useState('');
  const [instAddress, setInstAddress] = useState('');
  const [instPhone, setInstPhone] = useState('');
  const [instFooter, setInstFooter] = useState('');
  const [instLoaded, setInstLoaded] = useState(false);

  if (inst && !instLoaded) {
    setInstName(inst.institution_name ?? '');
    setInstAddress(inst.address ?? '');
    setInstPhone(inst.contact_phone ?? '');
    setInstFooter(inst.receipt_footer ?? '');
    setInstLoaded(true);
  }

  const createYearMutation = useMutation({
    mutationFn: async () => {
      if (!newYearName.trim()) throw new Error('Year name is required');
      const { error } = await supabase.from('challenge_years').insert({
        year_name: newYearName.trim(),
        start_date: newStartDate,
        is_active: false,
        remarks: newYearRemarks.trim() || null,
        created_by: user?.id,
      });
      if (error) throw error;
    },
    onSuccess: async () => {
      setNewYearName('');
      setNewYearRemarks('');
      setErrMsg(null);
      setStatusMsg('New Challenge Year created successfully!');
      await refreshYears();
    },
    onError: (e: Error) => setErrMsg(e.message),
  });

  const activateYearMutation = useMutation({
    mutationFn: async (yearId: string) => {
      const { error } = await supabase.rpc('set_active_challenge_year', { p_year_id: yearId });
      if (error) throw error;
    },
    onSuccess: async () => {
      setErrMsg(null);
      setStatusMsg('Active Challenge Year updated!');
      await refreshYears();
    },
    onError: (e: Error) => setErrMsg(e.message),
  });

  const toggleArchiveMutation = useMutation({
    mutationFn: async ({ id, archive }: { id: string; archive: boolean }) => {
      const { error } = await supabase
        .from('challenge_years')
        .update({ is_archived: archive, is_active: archive ? false : undefined })
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: async () => {
      await refreshYears();
    },
    onError: (e: Error) => setErrMsg(e.message),
  });

  const updateProfileMutation = useMutation({
    mutationFn: async (payload: {
      id: string;
      role?: UserRole;
      is_active?: boolean;
      permissions?: UserPermissions;
    }) => {
      const { id, ...rest } = payload;
      const { error } = await supabase
        .from('profiles')
        .update({ ...rest, updated_at: new Date().toISOString() })
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['all_profiles'] });
    },
    onError: (e: Error) => setErrMsg(e.message),
  });

  const saveInstMutation = useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from('institution_settings')
        .update({
          institution_name: instName.trim(),
          address: instAddress.trim() || null,
          contact_phone: instPhone.trim() || null,
          receipt_footer: instFooter.trim() || null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', 1);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['institution_settings'] });
      setStatusMsg('Institution settings saved!');
      setErrMsg(null);
    },
    onError: (e: Error) => setErrMsg(e.message),
  });

  const handleCreateYear = (e: FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    setErrMsg(null);
    createYearMutation.mutate();
  };

  const handleSaveInst = (e: FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    setErrMsg(null);
    saveInstMutation.mutate();
  };

  return (
    <div className="space-y-5">
      <div className="print:hidden">
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
          07. Settings &amp; Year Management
        </h1>
        <p className="text-sm text-slate-500">
          Challenge years, products, final settlement, user roles, institution &amp; backups
        </p>
      </div>

      <div className="print:hidden bg-white rounded-2xl border border-slate-200 p-1.5 inline-flex flex-wrap gap-1 shadow-xs">
        {[
          { id: 'years', label: 'Challenge Years', icon: Calendar, show: true },
          { id: 'products', label: 'Products & Pricing', icon: Tag, show: true },
          { id: 'settlement', label: 'Final Settlement', icon: ClipboardCheck, show: true },
          { id: 'users', label: 'Users & Roles', icon: Shield, show: isAdmin },
          { id: 'institution', label: 'Institution', icon: Building, show: true },
          { id: 'audit', label: 'Audit & Backup', icon: Database, show: isAdmin },
        ]
          .filter((t) => t.show)
          .map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => {
                setTab(id as SettingsTab);
                setStatusMsg(null);
                setErrMsg(null);
              }}
              className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold flex items-center gap-1.5 cursor-pointer ${
                tab === id ? 'bg-emerald-700 text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Icon className="w-4 h-4" />
              {label}
            </button>
          ))}
      </div>

      {statusMsg && (
        <div className="print:hidden p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">
          {statusMsg}
        </div>
      )}
      {errMsg && (
        <div className="print:hidden p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
          {errMsg}
        </div>
      )}

      {tab === 'years' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {isAdmin && (
            <form
              onSubmit={handleCreateYear}
              className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 h-fit"
            >
              <h2 className="font-bold text-slate-900 flex items-center gap-2">
                <Plus className="w-4 h-4 text-emerald-700" />
                Start New Challenge Year
              </h2>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Challenge Year Name *</label>
                <input
                  required
                  value={newYearName}
                  onChange={(e) => setNewYearName(e.target.value)}
                  placeholder="e.g., Tea Challenge 2027-28"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Start Date *</label>
                <input
                  type="date"
                  required
                  value={newStartDate}
                  onChange={(e) => setNewStartDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Remarks</label>
                <input
                  value={newYearRemarks}
                  onChange={(e) => setNewYearRemarks(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={createYearMutation.isPending}
                className="w-full py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold cursor-pointer"
              >
                {createYearMutation.isPending ? 'Creating...' : 'Create Year'}
              </button>
            </form>
          )}

          <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
            <h2 className="font-bold text-slate-900">All Challenge Years</h2>
            <div className="space-y-2.5">
              {years.map((y) => (
                <div
                  key={y.id}
                  className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 ${
                    y.is_active ? 'border-emerald-300 bg-emerald-50/50' : 'border-slate-200 bg-white'
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-900">{y.year_name}</span>
                      {y.is_active && (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-700 text-white text-[11px] font-semibold">
                          ACTIVE
                        </span>
                      )}
                      {y.is_archived && (
                        <span className="px-2 py-0.5 rounded-full bg-slate-200 text-slate-700 text-[11px] font-semibold">
                          ARCHIVED
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Started: {y.start_date} {y.remarks ? `• ${y.remarks}` : ''}
                    </p>
                  </div>

                  {isAdmin && (
                    <div className="flex items-center gap-2">
                      {!y.is_active && (
                        <button
                          onClick={() => activateYearMutation.mutate(y.id)}
                          disabled={activateYearMutation.isPending}
                          className="px-3 py-1.5 rounded-lg bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 flex items-center gap-1 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Set Active
                        </button>
                      )}
                      {!y.is_active && (
                        <button
                          onClick={() => toggleArchiveMutation.mutate({ id: y.id, archive: !y.is_archived })}
                          className="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-100 flex items-center gap-1 cursor-pointer"
                        >
                          <Archive className="w-3.5 h-3.5" />
                          {y.is_archived ? 'Reopen' : 'Archive'}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'products' && <ProductsSettingsTab />}
      {tab === 'settlement' && <SettlementTab />}
      {tab === 'audit' && isAdmin && <AuditBackupTab />}

      {tab === 'users' && isAdmin && (
        <div className="space-y-4">
          <div className="p-4 rounded-2xl bg-blue-50 border border-blue-200 flex items-start gap-3 text-sm text-blue-900">
            <Info className="w-5 h-5 shrink-0 mt-0.5 text-blue-600" />
            <div>
              <p className="font-semibold">Private User Provisioning</p>
              <p className="text-xs text-blue-800 mt-0.5">
                Create new user accounts in Supabase → Authentication → Users → Add User (Auto Confirm), then assign their Role &amp; Permissions below.
              </p>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100">
            {loadingUsers ? (
              <div className="p-10 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-emerald-700" /></div>
            ) : (
              profiles.map((p) => (
                <div key={p.id} className="p-5 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div>
                      <p className="font-bold text-slate-900">{p.full_name}</p>
                      <p className="text-xs text-slate-500">
                        Role: <span className="uppercase font-semibold">{p.role.replace('_', ' ')}</span>
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={p.role}
                        disabled={p.id === user?.id || (!isSuperAdmin && p.role === 'super_admin')}
                        onChange={(e) => updateProfileMutation.mutate({ id: p.id, role: e.target.value as UserRole })}
                        className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold bg-white"
                      >
                        {isSuperAdmin && <option value="super_admin">Super Admin</option>}
                        <option value="admin">Admin</option>
                        <option value="staff">Staff</option>
                        <option value="committee">Committee</option>
                      </select>
                      <button
                        disabled={p.id === user?.id}
                        onClick={() => updateProfileMutation.mutate({ id: p.id, is_active: !p.is_active })}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-40 ${
                          p.is_active ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-red-50 text-red-700 border border-red-200'
                        }`}
                      >
                        {p.is_active ? 'Active' : 'Disabled'}
                      </button>
                    </div>
                  </div>
                  {(p.role === 'staff' || p.role === 'committee') && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-slate-100">
                      {PERMISSION_LABELS.map(({ key, label }) => (
                        <label key={key} className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(p.permissions?.[key])}
                            onChange={(e) =>
                              updateProfileMutation.mutate({
                                id: p.id,
                                permissions: { ...p.permissions, [key]: e.target.checked },
                              })
                            }
                          />
                          {label}
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === 'institution' && (
        <form
          onSubmit={handleSaveInst}
          className="bg-white rounded-2xl border border-slate-200 p-5 max-w-xl space-y-4"
        >
          <h2 className="font-bold text-slate-900">Institution &amp; Receipt Details</h2>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Institution Name</label>
            <input required disabled={!isSuperAdmin} value={instName} onChange={(e) => setInstName(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm disabled:bg-slate-50" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Address</label>
            <input disabled={!isSuperAdmin} value={instAddress} onChange={(e) => setInstAddress(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm disabled:bg-slate-50" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Contact Phone</label>
            <input disabled={!isSuperAdmin} value={instPhone} onChange={(e) => setInstPhone(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm disabled:bg-slate-50" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Receipt Footer</label>
            <input disabled={!isSuperAdmin} value={instFooter} onChange={(e) => setInstFooter(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm disabled:bg-slate-50" />
          </div>
          {isSuperAdmin && (
            <button type="submit" disabled={saveInstMutation.isPending} className="px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold cursor-pointer">
              {saveInstMutation.isPending ? 'Saving...' : 'Save Institution Settings'}
            </button>
          )}
        </form>
      )}
    </div>
  );
}