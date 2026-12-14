import { BulkPeopleImport } from '../../components/BulkPeopleImport';
import { useState, useMemo, type FormEvent } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Users,
  UserPlus,
  Search,
  Phone,
  MapPin,
  Edit2,
  X,
  AlertTriangle,
  Building2,
  UserCheck,
  Loader2,
  Eye,
  Trash2,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';
import { useYear } from '../../context/YearContext';
import {
  VOLUNTEER_CATEGORIES,
  type VolunteerCategory,
  type Volunteer,
  type YearVolunteer,
  type Customer,
} from '../../types/people';
import type { VolunteerFinancialSummary } from '../../types/money';
import type { CustomerFinancialSummary } from '../../types/reports';

type PeopleTab = 'volunteers' | 'customers';

export function PeoplePage() {
  const { user, hasPermission } = useAuth();
  const { selectedYear, isReadOnlyYear } = useYear();
  const queryClient = useQueryClient();
  const canManage = hasPermission('can_manage_people') && !isReadOnlyYear;
  const canAddCustomer =
    (hasPermission('can_manage_people') || hasPermission('can_record_sales')) &&
    !isReadOnlyYear;

  const [tab, setTab] = useState<PeopleTab>('volunteers');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');

  const [volModalOpen, setVolModalOpen] = useState(false);
  const [editingYearVol, setEditingYearVol] = useState<YearVolunteer | null>(null);
  const [enrollModalOpen, setEnrollModalOpen] = useState(false);
  const [viewVol, setViewVol] = useState<YearVolunteer | null>(null);

  const [custModalOpen, setCustModalOpen] = useState(false);
  const [editingCust, setEditingCust] = useState<Customer | null>(null);
  const [viewCust, setViewCust] = useState<Customer | null>(null);

  const [vName, setVName] = useState('');
  const [vCategory, setVCategory] = useState<VolunteerCategory>('student');
  const [vPhone, setVPhone] = useState('');
  const [vAltPhone, setVAltPhone] = useState('');
  const [vClass, setVClass] = useState('');
  const [vDept, setVDept] = useState('');
  const [vAddress, setVAddress] = useState('');
  const [vRemarks, setVRemarks] = useState('');
  const [vActive, setVActive] = useState(true);

  const [cName, setCName] = useState('');
  const [cPhone, setCPhone] = useState('');
  const [cPlace, setCPlace] = useState('');
  const [cAddress, setCAddress] = useState('');
  const [cOrg, setCOrg] = useState('');
  const [cRemarks, setCRemarks] = useState('');
  const [cAllowShared, setCAllowShared] = useState(false);

  const [formError, setFormError] = useState<string | null>(null);

  const { data: yearVolunteers = [], isLoading: loadingVols } = useQuery({
    queryKey: ['year_volunteers', selectedYear?.id],
    enabled: Boolean(selectedYear?.id),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('year_volunteers')
        .select('*, volunteer:volunteers(*)')
        .eq('challenge_year_id', selectedYear!.id)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as YearVolunteer[];
    },
  });

  const { data: volFinancials = [] } = useQuery({
    queryKey: ['vol_financial', selectedYear?.id],
    enabled: Boolean(selectedYear?.id),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('v_volunteer_financial_summary')
        .select('*')
        .eq('challenge_year_id', selectedYear!.id);
      if (error) throw error;
      return (data ?? []) as VolunteerFinancialSummary[];
    },
  });

  const { data: custFinancials = [] } = useQuery({
    queryKey: ['cust_financial', selectedYear?.id],
    enabled: Boolean(selectedYear?.id),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('v_customer_financial_summary')
        .select('*')
        .eq('challenge_year_id', selectedYear!.id);
      if (error) throw error;
      return (data ?? []) as CustomerFinancialSummary[];
    },
  });

  const { data: allVolunteers = [] } = useQuery({
    queryKey: ['all_volunteers'],
    enabled: enrollModalOpen,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('volunteers')
        .select('*')
        .eq('is_active', true)
        .order('full_name');
      if (error) throw error;
      return (data ?? []) as Volunteer[];
    },
  });

  const { data: customers = [], isLoading: loadingCusts } = useQuery({
    queryKey: ['customers'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('customers')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data ?? []) as Customer[];
    },
  });

  const volStatsMap = useMemo(() => {
    const map = new Map<string, VolunteerFinancialSummary>();
    volFinancials.forEach((v) => map.set(v.year_volunteer_id, v));
    return map;
  }, [volFinancials]);

  const custStatsMap = useMemo(() => {
    const map = new Map<string, CustomerFinancialSummary>();
    custFinancials.forEach((c) => map.set(c.customer_id, c));
    return map;
  }, [custFinancials]);

  const filteredVolunteers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return yearVolunteers.filter((yv) => {
      if (categoryFilter !== 'all' && yv.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        yv.volunteer.full_name.toLowerCase().includes(q) ||
        yv.volunteer.volunteer_code.toLowerCase().includes(q) ||
        (yv.volunteer.phone ?? '').toLowerCase().includes(q) ||
        (yv.class_name ?? '').toLowerCase().includes(q) ||
        (yv.department ?? '').toLowerCase().includes(q)
      );
    });
  }, [yearVolunteers, categoryFilter, search]);

  const filteredCustomers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers.filter((c) => {
      if (!q) return true;
      return (
        c.full_name.toLowerCase().includes(q) ||
        c.customer_code.toLowerCase().includes(q) ||
        (c.phone ?? '').toLowerCase().includes(q) ||
        (c.place ?? '').toLowerCase().includes(q)
      );
    });
  }, [customers, search]);

  const duplicatePhoneMatches = useMemo(() => {
    const cleanPhone = cPhone.replace(/\D/g, '');
    if (cleanPhone.length < 7) return [];
    return customers.filter((c) => {
      if (editingCust && c.id === editingCust.id) return false;
      const existing = (c.phone ?? '').replace(/\D/g, '');
      return existing.length >= 7 && existing === cleanPhone;
    });
  }, [cPhone, customers, editingCust]);

  const unenrolledVolunteers = useMemo(() => {
    const enrolledIds = new Set(yearVolunteers.map((yv) => yv.volunteer_id));
    return allVolunteers.filter((v) => !enrolledIds.has(v.id));
  }, [allVolunteers, yearVolunteers]);

  const saveVolunteerMutation = useMutation({
    mutationFn: async () => {
      if (!selectedYear) throw new Error('No active challenge year selected');
      const trimmedName = vName.trim();
      if (!trimmedName) throw new Error('Full Name is required');

      if (editingYearVol) {
        const { error: e1 } = await supabase
          .from('volunteers')
          .update({
            full_name: trimmedName,
            phone: vPhone.trim() || null,
            alt_phone: vAltPhone.trim() || null,
            address: vAddress.trim() || null,
            updated_at: new Date().toISOString(),
          })
          .eq('id', editingYearVol.volunteer_id);
        if (e1) throw e1;

        const { error: e2 } = await supabase
          .from('year_volunteers')
          .update({
            category: vCategory,
            class_name: vClass.trim() || null,
            department: vDept.trim() || null,
            is_active: vActive,
            remarks: vRemarks.trim() || null,
          })
          .eq('id', editingYearVol.id);
        if (e2) throw e2;
      } else {
        const { data: newVol, error: e1 } = await supabase
          .from('volunteers')
          .insert({
            full_name: trimmedName,
            default_category: vCategory,
            phone: vPhone.trim() || null,
            alt_phone: vAltPhone.trim() || null,
            address: vAddress.trim() || null,
            remarks: vRemarks.trim() || null,
            created_by: user?.id,
          })
          .select()
          .single();
        if (e1) throw e1;

        const { error: e2 } = await supabase.from('year_volunteers').insert({
          challenge_year_id: selectedYear.id,
          volunteer_id: newVol.id,
          category: vCategory,
          class_name: vClass.trim() || null,
          department: vDept.trim() || null,
          is_active: vActive,
          remarks: vRemarks.trim() || null,
        });
        if (e2) throw e2;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['year_volunteers', selectedYear?.id] });
      queryClient.invalidateQueries({ queryKey: ['vol_financial', selectedYear?.id] });
      queryClient.invalidateQueries({ queryKey: ['all_volunteers'] });
      setVolModalOpen(false);
    },
    onError: (err: Error) => setFormError(err.message),
  });

  const enrollExistingMutation = useMutation({
    mutationFn: async (vol: Volunteer) => {
      if (!selectedYear) throw new Error('No active challenge year');
      const { error } = await supabase.from('year_volunteers').insert({
        challenge_year_id: selectedYear.id,
        volunteer_id: vol.id,
        category: vol.default_category,
        is_active: true,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['year_volunteers', selectedYear?.id] });
      queryClient.invalidateQueries({ queryKey: ['vol_financial', selectedYear?.id] });
    },
  });

  const deleteCustMutation = useMutation({
    mutationFn: async (custId: string) => {
      const { error } = await supabase
        .from('customers')
        .delete()
        .eq('id', custId);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['customers'] });
      queryClient.invalidateQueries({ queryKey: ['cust_financial'] });
      setViewCust(null);
    },
    onError: (e: any) => {
      alert(e?.message || 'Cannot delete customer (linked sales may exist).');
    },
  });

  const deleteVolMutation = useMutation({
    mutationFn: async (yvId: string) => {
      const { error } = await supabase
        .from('year_volunteers')
        .delete()
        .eq('id', yvId);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['year_volunteers', selectedYear?.id] });
      queryClient.invalidateQueries({ queryKey: ['vol_financial', selectedYear?.id] });
      setViewVol(null);
    },
    onError: (e: any) => {
      alert(e?.message || 'Cannot delete volunteer (linked sales or payments may exist).');
    },
  });

  const saveCustomerMutation = useMutation({
    mutationFn: async () => {
      const trimmedName = cName.trim();
      if (!trimmedName) throw new Error('Customer Name is required');
      if (duplicatePhoneMatches.length > 0 && !cAllowShared) {
        throw new Error('Duplicate mobile number found. Confirm shared phone checkbox to continue.');
      }

      const payload = {
        full_name: trimmedName,
        phone: cPhone.trim() || null,
        place: cPlace.trim() || null,
        address: cAddress.trim() || null,
        organization_name: cOrg.trim() || null,
        remarks: cRemarks.trim() || null,
        allow_shared_phone: cAllowShared,
        updated_at: new Date().toISOString(),
      };

      if (editingCust) {
        const { error } = await supabase.from('customers').update(payload).eq('id', editingCust.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('customers').insert({ ...payload, created_by: user?.id });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['customers'] });
      setCustModalOpen(false);
    },
    onError: (err: Error) => setFormError(err.message),
  });

  const openAddVolunteer = () => {
    setFormError(null);
    setEditingYearVol(null);
    setVName('');
    setVCategory('student');
    setVPhone('');
    setVAltPhone('');
    setVClass('');
    setVDept('');
    setVAddress('');
    setVRemarks('');
    setVActive(true);
    setVolModalOpen(true);
  };

  const openEditVolunteer = (yv: YearVolunteer) => {
    setFormError(null);
    setEditingYearVol(yv);
    setVName(yv.volunteer.full_name);
    setVCategory(yv.category);
    setVPhone(yv.volunteer.phone ?? '');
    setVAltPhone(yv.volunteer.alt_phone ?? '');
    setVClass(yv.class_name ?? '');
    setVDept(yv.department ?? '');
    setVAddress(yv.volunteer.address ?? '');
    setVRemarks(yv.remarks ?? '');
    setVActive(yv.is_active);
    setVolModalOpen(true);
  };

  const openAddCustomer = () => {
    setFormError(null);
    setEditingCust(null);
    setCName('');
    setCPhone('');
    setCPlace('');
    setCAddress('');
    setCOrg('');
    setCRemarks('');
    setCAllowShared(false);
    setCustModalOpen(true);
  };

  const openEditCustomer = (c: Customer) => {
    setFormError(null);
    setEditingCust(c);
    setCName(c.full_name);
    setCPhone(c.phone ?? '');
    setCPlace(c.place ?? '');
    setCAddress(c.address ?? '');
    setCOrg(c.organization_name ?? '');
    setCRemarks(c.remarks ?? '');
    setCAllowShared(c.allow_shared_phone);
    setCustModalOpen(true);
  };

  const handleVolSubmit = (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    saveVolunteerMutation.mutate();
  };

  const handleCustSubmit = (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    saveCustomerMutation.mutate();
  };

  const categoryBadge = (cat: VolunteerCategory) => {
    const map: Record<VolunteerCategory, string> = {
      student: 'bg-blue-50 text-blue-700',
      teacher: 'bg-emerald-50 text-emerald-700',
      committee: 'bg-purple-50 text-purple-700',
      public: 'bg-amber-50 text-amber-700',
    };
    const label = VOLUNTEER_CATEGORIES.find((c) => c.value === cat)?.label ?? cat;
    return <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${map[cat]}`}>{label}</span>;
  };

  const fmtCur = (n: number | undefined) => `₹${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
  const fmtQty = (n: number | undefined) => Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 3 });

  const activeVolStat = viewVol ? volStatsMap.get(viewVol.id) : undefined;
  const activeCustStat = viewCust ? custStatsMap.get(viewCust.id) : undefined;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">02. People</h1>
          <p className="text-sm text-slate-500">
            Volunteers / Sellers ({selectedYear?.year_name ?? 'No Year'}) &amp; Customers Database
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {tab === 'volunteers' && canManage && (
            <>
              <button
                onClick={() => setEnrollModalOpen(true)}
                className="px-3.5 py-2 rounded-xl border border-emerald-700 text-emerald-800 hover:bg-emerald-50 text-sm font-medium flex items-center gap-1.5 cursor-pointer"
              >
                <UserCheck className="w-4 h-4" />
                <BulkPeopleImport /> Enroll Existing
              </button>
              <button
                onClick={openAddVolunteer}
                className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold flex items-center gap-1.5 shadow-sm cursor-pointer"
              >
                <UserPlus className="w-4 h-4" />
                Add Volunteer
              </button>
            </>
          )}
          {tab === 'customers' && canAddCustomer && (
            <button
              onClick={openAddCustomer}
              className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold flex items-center gap-1.5 shadow-sm cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              Add Customer
            </button>
          )}
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-1.5 inline-flex gap-1 shadow-xs">
        <button
          onClick={() => { setTab('volunteers'); setSearch(''); }}
          className={`px-4 py-2 rounded-xl text-sm font-semibold transition cursor-pointer flex items-center gap-2 ${
            tab === 'volunteers' ? 'bg-emerald-700 text-white' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Users className="w-4 h-4" />
          Volunteers ({yearVolunteers.length})
        </button>
        <button
          onClick={() => { setTab('customers'); setSearch(''); }}
          className={`px-4 py-2 rounded-xl text-sm font-semibold transition cursor-pointer flex items-center gap-2 ${
            tab === 'customers' ? 'bg-emerald-700 text-white' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Building2 className="w-4 h-4" />
          Customers ({customers.length})
        </button>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              tab === 'volunteers'
                ? 'Search by name, VOL ID, phone, class...'
                : 'Search customer by name, phone, place, CUS ID...'
            }
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
          />
        </div>

        {tab === 'volunteers' && (
          <div className="flex gap-1.5 overflow-x-auto pb-1 sm:pb-0">
            <button
              onClick={() => setCategoryFilter('all')}
              className={`px-3 py-2 rounded-xl text-xs font-semibold shrink-0 cursor-pointer ${
                categoryFilter === 'all' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              All
            </button>
            {VOLUNTEER_CATEGORIES.map((c) => (
              <button
                key={c.value}
                onClick={() => setCategoryFilter(c.value)}
                className={`px-3 py-2 rounded-xl text-xs font-semibold shrink-0 cursor-pointer ${
                  categoryFilter === c.value ? 'bg-emerald-700 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Volunteers Table with Live Stats */}
      {tab === 'volunteers' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
          {loadingVols ? (
            <div className="p-10 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-emerald-700" /></div>
          ) : filteredVolunteers.length === 0 ? (
            <div className="p-10 text-center text-slate-500 text-sm">No volunteers found for {selectedYear?.year_name}.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                    <th className="py-3 px-4 font-semibold">ID &amp; Name</th>
                    <th className="py-3 px-4 font-semibold">Category</th>
                    <th className="py-3 px-4 font-semibold text-right">Stock Bal</th>
                    <th className="py-3 px-4 font-semibold text-right">Sales</th>
                    <th className="py-3 px-4 font-semibold text-right">Deposited</th>
                    <th className="py-3 px-4 font-semibold text-right">Cash Held</th>
                    <th className="py-3 px-4 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredVolunteers.map((yv) => {
                    const st = volStatsMap.get(yv.id);
                    return (
                      <tr key={yv.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900">{yv.volunteer.full_name}</div>
                          <div className="text-xs text-slate-400">
                            {yv.volunteer.volunteer_code} {yv.class_name ? `• ${yv.class_name}` : ''}
                          </div>
                        </td>
                        <td className="py-3 px-4">{categoryBadge(yv.category)}</td>
                        <td className="py-3 px-4 text-right font-semibold text-amber-800">{fmtQty(st?.remaining_stock)}</td>
                        <td className="py-3 px-4 text-right font-semibold text-slate-900">{fmtCur(st?.total_bill_value)}</td>
                        <td className="py-3 px-4 text-right text-emerald-700 font-semibold">{fmtCur(st?.total_deposited)}</td>
                        <td className="py-3 px-4 text-right text-blue-800 font-bold">{fmtCur(st?.cash_held_by_volunteer)}</td>
                        <td className="py-3 px-4 text-right space-x-1 whitespace-nowrap">
                          <button
                            onClick={() => setViewVol(yv)}
                            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-emerald-700 cursor-pointer"
                            title="View Full Profile"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          {canManage && (
                            <button
                              onClick={() => openEditVolunteer(yv)}
                              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-emerald-700 cursor-pointer"
                              title="Edit Volunteer"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Customers Table with Live Stats */}
      {tab === 'customers' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
          {loadingCusts ? (
            <div className="p-10 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-emerald-700" /></div>
          ) : filteredCustomers.length === 0 ? (
            <div className="p-10 text-center text-slate-500 text-sm">No customers found.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                    <th className="py-3 px-4 font-semibold">ID &amp; Name</th>
                    <th className="py-3 px-4 font-semibold">Phone / Place</th>
                    <th className="py-3 px-4 font-semibold text-right">Qty</th>
                    <th className="py-3 px-4 font-semibold text-right">Total Bill</th>
                    <th className="py-3 px-4 font-semibold text-right">Paid</th>
                    <th className="py-3 px-4 font-semibold text-right">Pending</th>
                    <th className="py-3 px-4 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredCustomers.map((c) => {
                    const cs = custStatsMap.get(c.id);
                    return (
                      <tr key={c.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900">{c.full_name}</div>
                          <div className="text-xs text-slate-400">{c.customer_code}</div>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600">
                          <div>{c.phone || '—'}</div>
                          <div className="text-slate-400">{c.place || ''}</div>
                        </td>
                        <td className="py-3 px-4 text-right">{fmtQty(cs?.total_quantity)}</td>
                        <td className="py-3 px-4 text-right font-semibold">{fmtCur(cs?.total_bill_value)}</td>
                        <td className="py-3 px-4 text-right text-emerald-700">{fmtCur(cs?.total_paid)}</td>
                        <td className="py-3 px-4 text-right text-amber-700 font-bold">{fmtCur(cs?.outstanding_balance)}</td>
                        <td className="py-3 px-4 text-right space-x-1 whitespace-nowrap">
                          <button
                            onClick={() => setViewCust(c)}
                            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-emerald-700 cursor-pointer"
                            title="View Profile"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          {canAddCustomer && (
                            <button
                              onClick={() => openEditCustomer(c)}
                              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-emerald-700 cursor-pointer"
                              title="Edit Customer"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Volunteer Add/Edit Modal */}
      {volModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-xl">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between sticky top-0 bg-white">
              <h2 className="font-bold text-slate-900">{editingYearVol ? 'Edit Volunteer' : 'Add New Volunteer'}</h2>
              <button onClick={() => setVolModalOpen(false)} className="p-1 text-slate-400"><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={handleVolSubmit} className="p-5 space-y-4">
              {formError && <div className="p-3 rounded-xl bg-red-50 text-red-700 text-sm border border-red-200">{formError}</div>}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name *</label>
                <input required value={vName} onChange={(e) => setVName(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm" />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Category *</label>
                  <select value={vCategory} onChange={(e) => setVCategory(e.target.value as VolunteerCategory)} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white">
                    {VOLUNTEER_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Mobile Number</label>
                  <input value={vPhone} onChange={(e) => setVPhone(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm" />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Class</label>
                  <input value={vClass} onChange={(e) => setVClass(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Department</label>
                  <input value={vDept} onChange={(e) => setVDept(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm" />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Alt Phone</label>
                  <input value={vAltPhone} onChange={(e) => setVAltPhone(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Address</label>
                  <input value={vAddress} onChange={(e) => setVAddress(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Remarks</label>
                <input value={vRemarks} onChange={(e) => setVRemarks(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm" />
              </div>
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input type="checkbox" checked={vActive} onChange={(e) => setVActive(e.target.checked)} />
                Active in {selectedYear?.year_name}
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setVolModalOpen(false)} className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 text-sm font-medium cursor-pointer">Cancel</button>
                <button type="submit" disabled={saveVolunteerMutation.isPending} className="px-5 py-2 rounded-xl bg-emerald-700 text-white text-sm font-semibold cursor-pointer">
                  {saveVolunteerMutation.isPending ? 'Saving...' : 'Save Volunteer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* <BulkPeopleImport /> Enroll Existing Modal */}
      {enrollModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-lg max-h-[85vh] flex flex-col shadow-xl">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h2 className="font-bold text-slate-900"><BulkPeopleImport /> Enroll Existing Volunteer to {selectedYear?.year_name}</h2>
              <button onClick={() => setEnrollModalOpen(false)} className="p-1 text-slate-400"><X className="w-5 h-5" /></button>
            </div>
            <div className="p-4 overflow-y-auto space-y-2">
              {unenrolledVolunteers.length === 0 ? (
                <p className="text-sm text-slate-500 text-center py-6">All existing volunteers are already enrolled.</p>
              ) : (
                unenrolledVolunteers.map((v) => (
                  <div key={v.id} className="flex items-center justify-between p-3 rounded-xl border border-slate-200">
                    <div>
                      <p className="font-semibold text-sm">{v.full_name}</p>
                      <p className="text-xs text-slate-500">{v.volunteer_code} • {v.phone || 'No phone'}</p>
                    </div>
                    <button
                      disabled={enrollExistingMutation.isPending}
                      onClick={() => enrollExistingMutation.mutate(v)}
                      className="px-3 py-1.5 rounded-lg bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                    >
                      Enroll
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Customer Add/Edit Modal */}
      {custModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-xl">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between sticky top-0 bg-white">
              <h2 className="font-bold text-slate-900">{editingCust ? 'Edit Customer' : 'Add New Customer'}</h2>
              <button onClick={() => setCustModalOpen(false)} className="p-1 text-slate-400"><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={handleCustSubmit} className="p-5 space-y-4">
              {formError && <div className="p-3 rounded-xl bg-red-50 text-red-700 text-sm border border-red-200">{formError}</div>}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name *</label>
                <input required value={cName} onChange={(e) => setCName(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm" />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Mobile Number</label>
                  <input value={cPhone} onChange={(e) => setCPhone(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Place</label>
                  <input value={cPlace} onChange={(e) => setCPlace(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm" />
                </div>
              </div>
              {duplicatePhoneMatches.length > 0 && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 space-y-1.5 text-xs">
                  <div className="flex items-center gap-1.5 text-amber-800 font-semibold">
                    <AlertTriangle className="w-4 h-4" /> Duplicate phone detected!
                  </div>
                  {duplicatePhoneMatches.map((m) => (
                    <div key={m.id} className="bg-white px-2.5 py-1 rounded border border-amber-200 flex justify-between">
                      <span>{m.full_name} ({m.customer_code})</span>
                      <span className="text-slate-500">{m.place || '—'}</span>
                    </div>
                  ))}
                  <label className="flex items-center gap-2 text-amber-900 pt-1">
                    <input type="checkbox" checked={cAllowShared} onChange={(e) => setCAllowShared(e.target.checked)} />
                    Confirm shared phone number
                  </label>
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Address</label>
                <input value={cAddress} onChange={(e) => setCAddress(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Organization (Optional)</label>
                <input value={cOrg} onChange={(e) => setCOrg(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Remarks</label>
                <input value={cRemarks} onChange={(e) => setCRemarks(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setCustModalOpen(false)} className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 text-sm font-medium cursor-pointer">Cancel</button>
                <button type="submit" disabled={saveCustomerMutation.isPending} className="px-5 py-2 rounded-xl bg-emerald-700 text-white text-sm font-semibold cursor-pointer">
                  {saveCustomerMutation.isPending ? 'Saving...' : 'Save Customer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* LIVE Volunteer Profile Modal */}
      {viewVol && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-lg shadow-xl overflow-hidden">
            <div className="px-5 py-4 bg-emerald-950 text-white flex items-center justify-between">
              <div>
                <p className="text-xs text-emerald-300">{viewVol.volunteer.volunteer_code}</p>
                <h2 className="text-lg font-bold">{viewVol.volunteer.full_name}</h2>
              </div>
              <button onClick={() => setViewVol(null)} className="p-1 text-emerald-200 hover:text-white"><X className="w-5 h-5" /></button>
            </div>
            <div className="p-5 space-y-4 text-sm">
              <div className="flex flex-wrap gap-2 items-center">
                {categoryBadge(viewVol.category)}
                {viewVol.class_name && <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-xs">{viewVol.class_name}</span>}
                <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-xs font-medium">{selectedYear?.year_name}</span>
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs text-slate-600">
                <div className="flex items-center gap-2"><Phone className="w-4 h-4 text-slate-400" /><span>{viewVol.volunteer.phone || 'No phone'}</span></div>
                <div className="flex items-center gap-2"><MapPin className="w-4 h-4 text-slate-400" /><span>{viewVol.volunteer.address || 'No address'}</span></div>
              </div>
              <div className="grid grid-cols-4 gap-2 pt-2 border-t border-slate-100">
                <div className="p-2.5 rounded-xl bg-slate-50"><p className="text-[11px] text-slate-500">Issued</p><p className="font-bold">{fmtQty(activeVolStat?.qty_issued)}</p></div>
                <div className="p-2.5 rounded-xl bg-slate-50"><p className="text-[11px] text-slate-500">Sold</p><p className="font-bold text-emerald-700">{fmtQty(activeVolStat?.qty_sold)}</p></div>
                <div className="p-2.5 rounded-xl bg-slate-50"><p className="text-[11px] text-slate-500">Returned</p><p className="font-bold">{fmtQty(Number(activeVolStat?.qty_returned_good || 0) + Number(activeVolStat?.qty_returned_damaged || 0))}</p></div>
                {viewVol && (
                  <div className="col-span-full pt-2">
                    <button
                      onClick={() => {
                        if (confirm(`Delete volunteer "${viewVol.volunteer?.full_name || 'this volunteer'}" from this year?`)) {
                          deleteVolMutation.mutate(viewVol.id);
                        }
                      }}
                      disabled={deleteVolMutation.isPending}
                      className="w-full py-2.5 px-3 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      {deleteVolMutation.isPending ? 'Deleting...' : 'Delete Volunteer'}
                    </button>
                  </div>
                )}
                {viewVol && (
                  <div className="col-span-full pt-2">
                    <button
                      onClick={() => {
                        if (confirm(`Delete volunteer "${viewVol.volunteer?.full_name || 'this volunteer'}" from this year?`)) {
                          deleteVolMutation.mutate(viewVol.id);
                        }
                      }}
                      disabled={deleteVolMutation.isPending}
                      className="w-full py-2.5 px-3 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      {deleteVolMutation.isPending ? 'Deleting...' : 'Delete Volunteer'}
                    </button>
                  </div>
                )}
                <div className="p-2.5 rounded-xl bg-amber-50"><p className="text-[11px] text-amber-800">Stock Bal</p><p className="font-bold text-amber-900">{fmtQty(activeVolStat?.remaining_stock)}</p></div>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="p-3 rounded-xl bg-slate-50 flex justify-between"><span>Total Sales</span><strong>{fmtCur(activeVolStat?.total_bill_value)}</strong></div>
                <div className="p-3 rounded-xl bg-purple-50 flex justify-between"><span className="text-purple-800">Extra Contrib.</span><strong className="text-purple-900">{fmtCur(activeVolStat?.extra_contribution)}</strong></div>
                <div className="p-3 rounded-xl bg-slate-50 flex justify-between"><span>Cust. Collected</span><strong>{fmtCur(activeVolStat?.total_customer_payments)}</strong></div>
                <div className="p-3 rounded-xl bg-amber-50 flex justify-between"><span className="text-amber-800">Cust. Pending</span><strong className="text-amber-900">{fmtCur(activeVolStat?.customer_outstanding)}</strong></div>
                <div className="p-3 rounded-xl bg-emerald-50 flex justify-between"><span className="text-emerald-800">Deposited</span><strong className="text-emerald-900">{fmtCur(activeVolStat?.total_deposited)}</strong></div>
                <div className="p-3 rounded-xl bg-blue-50 flex justify-between"><span className="text-blue-800">Cash Held</span><strong className="text-blue-900">{fmtCur(activeVolStat?.cash_held_by_volunteer)}</strong></div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* LIVE Customer Profile Modal */}
      {viewCust && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md shadow-xl overflow-hidden">
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
              <div>
                <p className="text-xs text-slate-400">{viewCust.customer_code}</p>
                <h2 className="text-lg font-bold">{viewCust.full_name}</h2>
              </div>
              <button onClick={() => setViewCust(null)} className="p-1 text-slate-300 hover:text-white"><X className="w-5 h-5" /></button>
            </div>
            <div className="p-5 space-y-3 text-sm text-slate-700">
              <div className="flex items-center gap-2"><Phone className="w-4 h-4 text-slate-400" /><span>{viewCust.phone || 'No phone'}</span></div>
              <div className="flex items-center gap-2"><MapPin className="w-4 h-4 text-slate-400" /><span>{[viewCust.address, viewCust.place].filter(Boolean).join(', ') || 'No address'}</span></div>
              <div className="grid grid-cols-2 gap-2 pt-3 border-t border-slate-100 text-xs">
                <div className="p-2.5 rounded-xl bg-slate-50"><p className="text-slate-500">Total Qty ({selectedYear?.year_name})</p><p className="font-bold text-sm">{fmtQty(activeCustStat?.total_quantity)}</p></div>
                <div className="p-2.5 rounded-xl bg-slate-50"><p className="text-slate-500">Total Bill</p><p className="font-bold text-sm">{fmtCur(activeCustStat?.total_bill_value)}</p></div>
                <div className="p-2.5 rounded-xl bg-emerald-50"><p className="text-emerald-700">Paid</p><p className="font-bold text-sm text-emerald-900">{fmtCur(activeCustStat?.total_paid)}</p></div>
                <div className="p-2.5 rounded-xl bg-amber-50"><p className="text-amber-700">Pending</p><p className="font-bold text-sm text-amber-900">{fmtCur(activeCustStat?.outstanding_balance)}</p></div>
                {viewCust && (
                  <div className="col-span-full pt-2">
                    <button
                      onClick={() => {
                        const cname = (viewCust as any).full_name || (viewCust as any).name || 'this customer';
                        if (confirm(`Delete customer "${cname}"?`)) {
                          deleteCustMutation.mutate(viewCust.id);
                        }
                      }}
                      disabled={deleteCustMutation.isPending}
                      className="w-full py-2.5 px-3 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      {deleteCustMutation.isPending ? 'Deleting...' : 'Delete Customer'}
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
