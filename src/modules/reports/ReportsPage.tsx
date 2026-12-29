import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  Crown,
  Download,
  FileText,
  Printer,
  Search,
  ChevronRight,
  ChevronLeft,
  X,
  Loader2,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useYear } from '../../context/YearContext';
import { useCustomerPlaceMap } from '../../utils/buyerPlace';

/* eslint-disable @typescript-eslint/no-explicit-any */

type ReportTab =
  | 'ranking'
  | 'top_reports'
  | 'sales'
  | 'volunteer'
  | 'category'
  | 'customer'
  | 'payments'
  | 'stock'
  | 'extra'
  | 'expense';

const REPORT_TABS: { id: ReportTab; label: string }[] = [
  { id: 'ranking', label: 'Leader Board' },
  { id: 'top_reports', label: 'Top Reports' },
  { id: 'sales', label: 'Sales' },
  { id: 'volunteer', label: 'Volunteer' },
  { id: 'category', label: 'Category' },
  { id: 'customer', label: 'Customer' },
  { id: 'payments', label: 'Payments' },
  { id: 'stock', label: 'Stock' },
  { id: 'extra', label: 'Extra Contrib.' },
  { id: 'expense', label: 'Expense & P&L' },
];

type DrillState =
  | { type: 'category'; category: string }
  | { type: 'class_dept'; label: string }
  | {
      type: 'volunteer';
      volunteerId?: string;
      yearVolunteerId?: string;
      name: string;
      subtitle?: string;
      backTo?: DrillState;
    }
  | { type: 'customer'; customerId?: string; name: string };

export function ReportsPage() {
  const { getPlace, formatBuyer } = useCustomerPlaceMap();
  const [searchParams, setSearchParams] = useSearchParams();
  const { selectedYear } = useYear();
  const yearId = selectedYear?.id;

  const initialTab = (searchParams.get('tab') as ReportTab) || 'ranking';
  const [tab, setTab] = useState<ReportTab>(
    REPORT_TABS.some((t) => t.id === initialTab) ? initialTab : 'ranking'
  );
  const [topSubTab, setTopSubTab] = useState<'volunteer' | 'category' | 'class_dept'>('volunteer');
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [rankBy, setRankBy] = useState<'total_bill_value' | 'qty_sold' | 'extra_contribution'>('total_bill_value');
  const [drill, setDrill] = useState<DrillState | null>(null);

  const { data: deliveryMap = {} } = useQuery<Record<string, { is_delivered: boolean; delivered_qty: number }>>({
    queryKey: ['reports_delivery_status_v1'],
    queryFn: async () => {
      const { data } = await supabase.from('sales').select('id, is_delivered, delivered_qty');
      const map: Record<string, { is_delivered: boolean; delivered_qty: number }> = {};
      for (const r of (data || []) as any[]) {
        map[String(r.id)] = {
          is_delivered: Boolean(r.is_delivered),
          delivered_qty: Number(r.delivered_qty ?? 0),
        };
      }
      return map;
    },
  });

  useEffect(() => {
    const paramTab = searchParams.get('tab') as ReportTab | null;
    if (paramTab && REPORT_TABS.some((t) => t.id === paramTab)) {
      setTab(paramTab);
    }
  }, [searchParams]);

  const switchTab = (next: ReportTab) => {
    setTab(next);
    setSearchParams({ tab: next });
  };

  // Queries
  const { data: instSettings } = useQuery({
    queryKey: ['institution_settings'],
    queryFn: async () => {
      const { data } = await supabase.from('institution_settings').select('*').eq('id', 1).single();
      return data as any;
    },
  });

  const { data: sales = [], isLoading: salesLoading } = useQuery({
    queryKey: ['rep_sales', yearId],
    enabled: Boolean(yearId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('v_sales_summary')
        .select('*')
        .eq('challenge_year_id', yearId!)
        .eq('status', 'active')
        .order('sale_date', { ascending: false });
      if (error) throw error;
      return (data ?? []) as any[];
    },
  });

  const { data: volFin = [], isLoading: volLoading } = useQuery({
    queryKey: ['rep_vol_fin', yearId],
    enabled: Boolean(yearId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('v_volunteer_financial_summary')
        .select('*')
        .eq('challenge_year_id', yearId!)
        .order('total_bill_value', { ascending: false });
      if (error) throw error;
      return (data ?? []) as any[];
    },
  });

  const { data: yearVols = [] } = useQuery({
    queryKey: ['rep_year_vols', yearId],
    enabled: Boolean(yearId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('year_volunteers')
        .select('id, volunteer_id, category, class_name, department')
        .eq('challenge_year_id', yearId!);
      if (error) throw error;
      return (data ?? []) as any[];
    },
  });

  const { data: custDetails = [] } = useQuery({
    queryKey: ['rep_cust_details'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('customers')
        .select('id, full_name, phone, house_name, place, pin_code');
      if (error) throw error;
      return (data ?? []) as any[];
    },
  });

  const { data: custFin = [] } = useQuery({
    queryKey: ['rep_cust_fin', yearId],
    enabled: Boolean(yearId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('v_customer_financial_summary')
        .select('*')
        .eq('challenge_year_id', yearId!)
        .order('total_bill_value', { ascending: false });
      if (error) throw error;
      return (data ?? []) as any[];
    },
  });

  const { data: payments = [] } = useQuery({
    queryKey: ['rep_payments', yearId],
    enabled: Boolean(yearId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('payments')
        .select(
          '*, sale:sales(sale_code, final_bill_amount), customer:customers(full_name), year_volunteer:year_volunteers(category, volunteer:volunteers(full_name, volunteer_code))'
        )
        .eq('challenge_year_id', yearId!)
        .eq('is_void', false)
        .order('payment_date', { ascending: false });
      if (error) throw error;
      return (data ?? []) as any[];
    },
  });

  const { data: stock = [] } = useQuery({
    queryKey: ['rep_stock', yearId],
    enabled: Boolean(yearId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('v_institution_stock_summary')
        .select('*')
        .eq('challenge_year_id', yearId!)
        .order('product_name');
      if (error) throw error;
      return (data ?? []) as any[];
    },
  });

  const { data: expenses = [] } = useQuery({
    queryKey: ['rep_expenses', yearId],
    enabled: Boolean(yearId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('expenses')
        .select('*')
        .eq('challenge_year_id', yearId!)
        .eq('is_void', false)
        .order('expense_date', { ascending: false });
      if (error) throw error;
      return (data ?? []) as any[];
    },
  });

  // Enrich volunteer rows with class_name / department
  const yvMap = useMemo(() => {
    const m = new Map<string, any>();
    for (const yv of yearVols) m.set(yv.id, yv);
    return m;
  }, [yearVols]);

  const { data: rawSalesProducts = [] } = useQuery({
    queryKey: ['rep_raw_sales_products', yearId],
    enabled: Boolean(yearId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('sales')
        .select('id, sale_code, quantity, product:products(*)')
        .eq('challenge_year_id', yearId!);
      if (error) return [];
      return (data ?? []) as any[];
    },
  });

  const enrichedVols = useMemo(() => {
    const prodById = new Map<string, any>();
    const prodByCode = new Map<string, any>();
    for (const rs of (rawSalesProducts ?? []) as any[]) {
      if (rs.id && rs.product) prodById.set(String(rs.id), rs.product);
      if (rs.sale_code && rs.product) prodByCode.set(String(rs.sale_code), rs.product);
    }

    const kgByYvId = new Map<string, number>();
    const kgByName = new Map<string, number>();

    for (const s of (sales ?? []) as any[]) {
      const prod = prodById.get(String(s.id ?? s.sale_id ?? '')) || prodByCode.get(String(s.sale_code ?? '')) || s;
      const kg = /donat/i.test(String((prod as any)?.product_name || (prod as any)?.name || (s as any)?.product_name || (s as any)?.product_label || '')) ? 0 : Number(s.quantity ?? s.qty ?? 0);
      if (s.year_volunteer_id) {
        const key = String(s.year_volunteer_id);
        kgByYvId.set(key, (kgByYvId.get(key) || 0) + kg);
      }
      if (s.volunteer_name) {
        const nameKey = String(s.volunteer_name).trim().toLowerCase();
        kgByName.set(nameKey, (kgByName.get(nameKey) || 0) + kg);
      }
    }

    return volFin.map((v) => {
      const yv = yvMap.get(v.year_volunteer_id);
      const classDept = [yv?.class_name, yv?.department].filter(Boolean).join(' • ') || v.class_name || v.department || 'Unassigned';
      return {
        ...v,
        class_name: yv?.class_name || v.class_name || '',
        department: yv?.department || v.department || '',
        class_dept: classDept,
        qty_sold: Number((kgByYvId.get(String(v.year_volunteer_id ?? '')) ?? kgByName.get(String(v.volunteer_name ?? yv?.volunteer?.full_name ?? '').trim().toLowerCase()) ?? Number(v.qty_sold ?? v.total_qty_sold ?? v.total_quantity ?? 0)).toFixed(2)),
        total_bill_value: Number(v.total_bill_value ?? 0),
        extra_contribution: Number(v.extra_contribution ?? v.total_extra_contribution ?? 0),
        collected: Number(v.total_paid ?? v.amount_collected ?? v.customer_payments ?? 0),
        pending: Number(v.customer_pending ?? v.pending_amount ?? v.balance_due ?? 0),
      };
    });
  }, [volFin, yvMap, sales, rawSalesProducts]);

  // Derived Category & Class/Dept aggregations
  const categorySummary = useMemo(() => {
    const map = new Map<string, { category: string; count: number; qty: number; total: number; extra: number; collected: number; pending: number }>();
    for (const v of enrichedVols) {
      const cat = String(v.category || 'student').toLowerCase();
      const cur = map.get(cat) || { category: cat, count: 0, qty: 0, total: 0, extra: 0, collected: 0, pending: 0 };
      cur.count += 1;
      cur.qty += v.qty_sold;
      cur.total += v.total_bill_value;
      cur.extra += v.extra_contribution;
      cur.collected += v.collected;
      cur.pending += v.pending;
      map.set(cat, cur);
    }
    return Array.from(map.values()).sort((a, b) => b.total - a.total);
  }, [enrichedVols]);

  const classDeptSummary = useMemo(() => {
    const map = new Map<string, { label: string; count: number; qty: number; total: number; extra: number }>();
    for (const v of enrichedVols) {
      const lbl = v.class_dept || 'Unassigned';
      const cur = map.get(lbl) || { label: lbl, count: 0, qty: 0, total: 0, extra: 0 };
      cur.count += 1;
      cur.qty += v.qty_sold;
      cur.total += v.total_bill_value;
      cur.extra += v.extra_contribution;
      map.set(lbl, cur);
    }
    return Array.from(map.values()).sort((a, b) => b.total - a.total);
  }, [enrichedVols]);

  // Filters
  const filteredSales = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sales.filter((s) => {
      if (dateFrom && s.sale_date < dateFrom) return false;
      if (dateTo && s.sale_date > dateTo) return false;
      if (catFilter !== 'all' && String(s.volunteer_category || s.category || '').toLowerCase() !== catFilter) return false;
      if (!q) return true;
      return [s.sale_code, s.volunteer_name, s.customer_name, getPlace(s), s.product_name]
        .filter(Boolean)
        .some((x) => String(x).toLowerCase().includes(q));
    });
  }, [sales, search, catFilter, dateFrom, dateTo]);

  const filteredVols = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enrichedVols
      .filter((v) => catFilter === 'all' || String(v.category || '').toLowerCase() === catFilter)
      .filter((v) => !q || [v.volunteer_name, v.volunteer_code, v.class_dept].some((x) => String(x || '').toLowerCase().includes(q)))
      .sort((a, b) => Number(b[rankBy] || 0) - Number(a[rankBy] || 0));
  }, [enrichedVols, search, catFilter, rankBy]);

  const filteredCusts = useMemo(() => {
    const map = new Map<string, any>();
    for (const d of custDetails) map.set(d.id, d);
    const merged = custFin.map((c) => {
      const d = map.get(c.customer_id);
      return {
        ...c,
        customer_phone: d?.phone || c.customer_phone || '',
        house_name: d?.house_name || '',
        customer_place: d?.place || c.customer_place || '',
        pin_code: d?.pin_code || '',
      };
    });
    const q = search.trim().toLowerCase();
    return merged.filter((c) => !q || [c.customer_name, c.customer_phone, c.house_name, c.customer_place, c.pin_code].some((x) => String(x || '').toLowerCase().includes(q)));
  }, [custFin, custDetails, search]);

  const extraSales = useMemo(() => {
    const paidBySale = new Map<string, number>();
    const volBySale = new Map<string, string>();

    for (const p of payments as any[]) {
      if (p.is_void || p.status === 'voided') continue;
      const amt = Number(p.amount_received ?? 0);
      const sId = p.sale_id ? String(p.sale_id) : '';
      const sCode = p.sale?.sale_code ? String(p.sale.sale_code) : '';
      if (sId) paidBySale.set(sId, (paidBySale.get(sId) || 0) + amt);
      if (sCode) paidBySale.set(sCode, (paidBySale.get(sCode) || 0) + amt);

      const vName = p.year_volunteer?.volunteer?.full_name || '';
      if (vName) {
        if (sId) volBySale.set(sId, vName);
        if (sCode) volBySale.set(sCode, vName);
      }
    }

    return filteredSales
      .map((s) => {
        const bill = Number(s.final_bill_amount ?? s.total_bill_value ?? 0);
        const sId = String(s.id ?? s.sale_id ?? '');
        const sCode = String(s.sale_code ?? '');
        const paidFromView = Number(s.amount_paid ?? s.total_paid ?? 0);
        const paidFromPayments = paidBySale.get(sId) ?? paidBySale.get(sCode) ?? 0;
        const paid = Math.max(paidFromView, paidFromPayments);
        const overpaid = paid > bill ? paid - bill : 0;
        const totalExtra = Number(s.extra_contribution || 0) + overpaid;
        return {
          ...s,
          volunteer_name: s.volunteer_name || volBySale.get(sId) || volBySale.get(sCode) || '—',
          extra_contribution: totalExtra,
        };
      })
      .filter((s) => Number(s.extra_contribution || 0) > 0);
  }, [filteredSales, payments]);

  // Drill-down helpers
  const getVolunteerSales = (yearVolId?: string, volName?: string) => {
    return sales.filter((s) => {
      if (yearVolId && s.year_volunteer_id === yearVolId) return true;
      if (volName && String(s.volunteer_name || '').toLowerCase() === volName.toLowerCase()) return true;
      return false;
    });
  };

  const getCustomerSales = (customerId?: string, custName?: string) => {
    return sales.filter((s) => {
      if (customerId && s.customer_id === customerId) return true;
      if (custName && String(s.customer_name || '').toLowerCase() === custName.toLowerCase()) return true;
      return false;
    });
  };

  const fmtCur = (n: number) => `₹${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
  const fmtQty = (n: number) => Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });

  // Export Helpers
  const getExportData = () => {
    if (tab === 'sales' || tab === 'extra') {
      const list = tab === 'extra' ? extraSales : filteredSales;
      return {
        title: tab === 'extra' ? 'Extra Contribution Report' : 'Sales Report',
        headers: ['Date', 'Code', 'C/O Seller', 'Buyer', 'Product', 'KG', 'Bill', 'Extra', 'Paid', 'Pending'],
        rows: list.map((s) => [
          s.sale_date,
          s.sale_code,
          s.volunteer_name,
          formatBuyer(s),
          s.product_name,
          s.quantity,
          s.final_bill_amount ?? s.total_bill_value ?? 0,
          s.extra_contribution ?? 0,
          s.amount_paid ?? s.total_paid ?? 0,
          s.balance_due ?? s.pending_amount ?? 0,
        ]),
      };
    }
    if (tab === 'category' || (tab === 'top_reports' && topSubTab === 'category')) {
      return {
        title: 'Category Report',
        headers: ['Category', 'Volunteers', 'Qty Sold', 'Total Sales', 'Extra', 'Collected', 'Pending'],
        rows: categorySummary.map((c) => [c.category.toUpperCase(), c.count, c.qty, c.total, c.extra, c.collected, c.pending]),
      };
    }
    if (tab === 'customer') {
      return {
        title: 'Buyers Full Report',
        headers: ['Buyer Name', 'Phone', 'House Name', 'Place', 'PIN Code', 'Total Bill', 'Paid', 'Pending'],
        rows: filteredCusts.map((c) => [
          formatBuyer(c),
          c.customer_phone || '',
          c.house_name || '',
          c.customer_place || '',
          c.pin_code || '',
          c.total_bill_value ?? 0,
          c.total_paid ?? 0,
          c.balance_due ?? c.pending_amount ?? 0,
        ]),
      };
    }
    return {
      title: 'Volunteer Report',
      headers: ['Rank', 'Volunteer', 'Category', 'Class/Dept', 'Qty Sold', 'Total Sales', 'Extra', 'Pending'],
      rows: filteredVols.map((v, i) => [
        i + 1,
        v.volunteer_name,
        v.category,
        v.class_dept,
        v.qty_sold,
        v.total_bill_value,
        v.extra_contribution,
        v.pending,
      ]),
    };
  };

  const exportExcel = () => {
    const { title, headers, rows } = getExportData();
    const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Report');
    XLSX.writeFile(wb, `${title.replace(/\s+/g, '_')}.xlsx`);
  };

  const exportMasterExcel = async () => {
    try {
      const activeSales = (sales || []).filter((s: any) => s.status !== 'cancelled');
      if (!activeSales.length) {
        alert('No sales data found to export.');
        return;
      }

      const [custRes, salesRes, yvRes, volRes, peopleRes] = await Promise.all([
        supabase.from('customers').select('*'),
        supabase.from('sales').select('*'),
        supabase.from('year_volunteers').select('*'),
        supabase.from('volunteers').select('*'),
        supabase.from('people').select('*'),
      ]);

      const custById: Record<string, any> = {};
      const custByName: Record<string, any> = {};
      for (const c of (custRes.data || []) as any[]) {
        if (c.id != null) custById[String(c.id)] = c;
        if (c.full_name) custByName[String(c.full_name).trim().toLowerCase()] = c;
      }

      const volById: Record<string, string> = {};
      for (const v of [...((volRes.data || []) as any[]), ...((peopleRes.data || []) as any[])]) {
        const vName = String(v.full_name || v.name || '').trim();
        if (v.id != null && vName) volById[String(v.id)] = vName;
      }

      const yvById: Record<string, string> = {};
      for (const yv of (yvRes.data || []) as any[]) {
        const directName = String(yv.full_name || yv.name || yv.volunteer_name || '').trim();
        const linkedName = volById[String(yv.volunteer_id ?? yv.person_id ?? '')] || '';
        const finalName = directName || linkedName;
        if (yv.id != null && finalName) yvById[String(yv.id)] = finalName;
      }

      const rawSalesById: Record<string, any> = {};
      const liveDelivery: Record<string, { is_delivered: boolean; delivered_qty: number }> = { ...deliveryMap };
      for (const r of (salesRes.data || []) as any[]) {
        rawSalesById[String(r.id)] = r;
        liveDelivery[String(r.id)] = {
          is_delivered: Boolean(r.is_delivered),
          delivered_qty: Number(r.delivered_qty ?? 0),
        };
      }

      let sumPaid = 0;
      let sumDel = 0;
      let sumBal = 0;

      const rows = activeSales.map((s: any) => {
        const raw = rawSalesById[String(s.id)] || {};
        const custId = s.customer_id ?? raw.customer_id;
        const cust =
          (custId != null && custById[String(custId)]) ||
          custByName[String(s.customer_name || '').trim().toLowerCase()] ||
          null;

        const name = String(s.customer_name || cust?.full_name || 'Walk-in');
        const place = String(cust?.place || s.customer_place || s.place || '');
        const phone = String(cust?.phone || cust?.phone_number || cust?.mobile || s.customer_phone || '');
        const address = String(cust?.address || cust?.full_address || s.customer_address || '');

        const label = String(s.product_label || s.product_name || 'Item');
        const is500 = /500|half/i.test(label);
        const isDon = /donat/i.test(label);
        const qtyKg = Number(s.quantity ?? 0);
        const totalPkts = isDon ? 0 : is500 ? Math.round(qtyKg * 2) : qtyKg;

        const dInfo = liveDelivery[String(s.id)];
        const delPkts = dInfo
          ? dInfo.delivered_qty > 0
            ? Math.min(totalPkts, dInfo.delivered_qty)
            : dInfo.is_delivered
              ? totalPkts
              : 0
          : 0;
        const penPkts = Math.max(0, totalPkts - delPkts);

        const packsText = isDon
          ? label
          : `${totalPkts} pkts (${is500 ? '500g' : '1 KG'})`;

        const statusText = isDon
          ? '-'
          : penPkts === 0 && totalPkts > 0
            ? `Delivered (${delPkts}/${totalPkts})`
            : delPkts > 0
              ? `Partial (Del: ${delPkts}, Bal: ${penPkts})`
              : `Pending (0/${totalPkts})`;

        const paid = Number(s.amount_paid ?? s.total_paid ?? 0);

        const yvId = s.year_volunteer_id ?? raw.year_volunteer_id;
        const vId = s.volunteer_id ?? raw.volunteer_id;
        const co = String(
          s.volunteer_name ||
          raw.volunteer_name ||
          s.year_volunteers?.volunteers?.full_name ||
          s.year_volunteers?.full_name ||
          s.volunteers?.full_name ||
          (yvId != null ? yvById[String(yvId)] : '') ||
          (vId != null ? volById[String(vId)] : '') ||
          (yvId != null ? volById[String(yvId)] : '') ||
          ''
        ).trim();

        sumPaid += paid;
        sumDel += delPkts;
        sumBal += penPkts;

        return [name, place, phone, address, packsText, paid, co, statusText];
      });

      const headers = ['Name', 'Place', 'Phone Number', 'Address', 'Packs', 'Rs', 'C/O', 'Delivery Status'];
      const sheetData = [
        headers,
        ...rows,
        ['TOTAL', `${rows.length} orders`, '', '', '', sumPaid, '', `Del: ${sumDel} | Bal: ${sumBal}`],
      ];

      const ws = XLSX.utils.aoa_to_sheet(sheetData);
      ws['!cols'] = [
        { wch: 24 },
        { wch: 16 },
        { wch: 15 },
        { wch: 26 },
        { wch: 18 },
        { wch: 12 },
        { wch: 24 },
        { wch: 24 },
      ];
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Master List');

      const rawName = String(instSettings?.institution_name || 'TCMS').replace(/[^a-zA-Z0-9_-]+/g, '_');
      const dateTag = new Date().toISOString().slice(0, 10);
      XLSX.writeFile(wb, `${rawName}_Master_List_${dateTag}.xlsx`);
    } catch (err: any) {
      alert('Master Excel Error: ' + (err?.message || String(err)));
    }
  };

  const exportPDF = () => {
    const { title, headers, rows } = getExportData();
    const doc = new jsPDF();
    doc.setFontSize(14);
    doc.text(`${instSettings?.institution_name || 'TCMS'} - ${title}`, 14, 15);
    autoTable(doc, { head: [headers], body: rows, startY: 22, styles: { fontSize: 8 } });
    doc.save(`${title.replace(/\s+/g, '_')}.pdf`);
  };

  const getDrillExportRows = () => {
    if (!drill || (drill.type !== 'volunteer' && drill.type !== 'customer')) return null;
    const targetName = String(drill.name || '').trim().toLowerCase();
    let list =
      drill.type === 'volunteer'
        ? getVolunteerSales((drill as any).yearVolunteerId ?? (drill as any).volunteerId ?? (drill as any).id, drill.name)
        : getCustomerSales((drill as any).customerId ?? (drill as any).id, drill.name);
    if (!list || !list.length) {
      const pool = (filteredSales && filteredSales.length ? filteredSales : sales) || [];
      list = pool.filter((s: any) =>
        drill.type === 'volunteer'
          ? String(s.volunteer_name || '').trim().toLowerCase() === targetName
          : String(s.customer_name || 'Walk-in').trim().toLowerCase() === targetName
      );
    }
    if (!list || !list.length) {
      alert('No rows found to export.');
      return null;
    }

    let sumBill = 0, sumPaid = 0, sumPen = 0, sumDel = 0, sumBal = 0;

    const rows = list.map((s: any, idx: number) => {
      const label = String(s.product_label || s.product_name || 'Item');
      const is500 = /500|half/i.test(label);
      const isDon = /donat/i.test(label);
      const qtyKg = Number(s.quantity ?? 0);
      const totalPkts = isDon ? 0 : is500 ? Math.round(qtyKg * 2) : qtyKg;
      const dInfo = deliveryMap[String(s.id)];
      const delPkts = dInfo
        ? dInfo.delivered_qty > 0
          ? Math.min(totalPkts, dInfo.delivered_qty)
          : dInfo.is_delivered
            ? totalPkts
            : 0
        : 0;
      const penPkts = Math.max(0, totalPkts - delPkts);

      const bill = Number(s.final_bill_amount ?? s.total_bill_value ?? 0);
      const paid = Number(s.amount_paid ?? s.total_paid ?? 0);
      const pending = Number(s.balance_due ?? s.pending_amount ?? 0);

      sumBill += bill;
      sumPaid += paid;
      sumPen += pending;
      sumDel += delPkts;
      sumBal += penPkts;

      const itemPdf = isDon
        ? label
        : `${label}\n${totalPkts} ${is500 ? 'pkts (500g)' : 'pkts (1 KG)'} - ${qtyKg} kg`;
      const itemExcel = isDon
        ? label
        : `${label} (${totalPkts} ${is500 ? 'pkts 500g' : 'pkts 1 KG'} / ${qtyKg} kg)`;
      const delText = isDon
        ? '-'
        : penPkts === 0 && totalPkts > 0
          ? `Delivered (${delPkts}/${totalPkts})`
          : `Del: ${delPkts} | Bal: ${penPkts}`;

      return {
        idx: idx + 1,
        date: s.sale_date || '',
        code: s.sale_code || '',
        party: drill.type === 'volunteer' ? formatBuyer(s) : (s.volunteer_name || ''),
        itemPdf,
        itemExcel,
        delText,
        bill,
        paid,
        pending,
      };
    });

    const title = drill.type === 'volunteer' ? `C/O: ${drill.name}` : `Buyer: ${drill.name}`;
    const sub = drill.type === 'volunteer' && drill.subtitle ? drill.subtitle : '';
    const safeName = String(drill.name || 'report').replace(/[^a-zA-Z0-9_-]+/g, '_');
    const filePrefix = drill.type === 'volunteer' ? 'CO_' : 'Buyer_';

    return { list, rows, title, sub, safeName, filePrefix, sumBill, sumPaid, sumPen, sumDel, sumBal };
  };

  const exportDrillPdf = () => {
    try {
      const data = getDrillExportRows();
      if (!data) return;
      const { list, rows, title, sub, safeName, filePrefix, sumBill, sumPaid, sumPen, sumDel, sumBal } = data;

      const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      doc.setFontSize(13);
      doc.text(`${instSettings?.institution_name || 'TCMS'} - ${title}`, 8, 13);
      doc.setFontSize(8.5);
      doc.setTextColor(100);
      doc.text(`${sub ? sub + '  |  ' : ''}Orders: ${list.length}  |  Generated: ${new Date().toLocaleDateString('en-IN')}`, 8, 19);
      doc.setTextColor(0);

      autoTable(doc, {
        startY: 23,
        margin: { left: 8, right: 8, top: 12, bottom: 12 },
        tableWidth: 'auto',
        head: [[
          '#',
          'Date / Code',
          drill?.type === 'volunteer' ? 'Buyer' : 'C/O Seller',
          'Item',
          'Delivery',
          'Bill',
          'Paid',
          'Pending',
        ]],
        body: rows.map((r) => [
          String(r.idx),
          `${r.date}\n${r.code}`,
          r.party,
          r.itemPdf,
          r.delText,
          `Rs.${r.bill.toLocaleString('en-IN')}`,
          `Rs.${r.paid.toLocaleString('en-IN')}`,
          `Rs.${r.pending.toLocaleString('en-IN')}`,
        ]),
        foot: [[
          '',
          'TOTAL',
          `${list.length} orders`,
          '',
          `Del: ${sumDel} | Bal: ${sumBal}`,
          `Rs.${sumBill.toLocaleString('en-IN')}`,
          `Rs.${sumPaid.toLocaleString('en-IN')}`,
          `Rs.${sumPen.toLocaleString('en-IN')}`,
        ]],
        styles: { fontSize: 7.5, cellPadding: 2, overflow: 'linebreak', valign: 'middle' },
        headStyles: { fillColor: [30, 41, 82], textColor: 255, fontStyle: 'bold' },
        footStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold' },
        columnStyles: {
          0: { cellWidth: 8, halign: 'center' },
          5: { halign: 'right' },
          6: { halign: 'right' },
          7: { halign: 'right' },
        },
      });

      doc.save(`${filePrefix}${safeName}.pdf`);
    } catch (err: any) {
      alert('PDF Error: ' + (err?.message || String(err)));
    }
  };

  const exportDrillExcel = () => {
    try {
      const data = getDrillExportRows();
      if (!data) return;
      const { list, rows, title, safeName, filePrefix, sumBill, sumPaid, sumPen, sumDel, sumBal } = data;

      const sheetData = [
        [title],
        ['#', 'Date', 'Code', drill?.type === 'volunteer' ? 'Buyer' : 'C/O Seller', 'Item', 'Delivery', 'Bill', 'Paid', 'Pending'],
        ...rows.map((r) => [r.idx, r.date, r.code, r.party, r.itemExcel, r.delText, r.bill, r.paid, r.pending]),
        ['', 'TOTAL', `${list.length} orders`, '', '', `Del: ${sumDel} | Bal: ${sumBal}`, sumBill, sumPaid, sumPen],
      ];
      const ws = XLSX.utils.aoa_to_sheet(sheetData);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Report');
      XLSX.writeFile(wb, `${filePrefix}${safeName}.xlsx`);
    } catch (err: any) {
      alert('Excel Error: ' + (err?.message || String(err)));
    }
  };

  const renderCrown = (idx: number) => {
    if (idx === 0) return <span className="w-8 h-8 rounded-xl bg-amber-400 text-white flex items-center justify-center shadow-xs"><Crown className="w-4 h-4" /></span>;
    if (idx === 1) return <span className="w-8 h-8 rounded-xl bg-slate-300 text-white flex items-center justify-center"><Crown className="w-4 h-4" /></span>;
    if (idx === 2) return <span className="w-8 h-8 rounded-xl bg-amber-700/80 text-white flex items-center justify-center"><Crown className="w-4 h-4" /></span>;
    return <span className="w-8 h-8 rounded-xl bg-sky-50 text-sky-800 text-xs font-extrabold flex items-center justify-center">{idx + 1}</span>;
  };

  const totalSalesAmt = sales.reduce((a, s) => a + Number(s.final_bill_amount ?? s.total_bill_value ?? 0), 0);
  const totalCollectedAmt = sales.reduce((a, s) => a + Number(s.amount_paid ?? s.total_paid ?? 0), 0);
  const totalExpenseAmt = expenses.reduce((a, e) => a + Number(e.amount ?? 0), 0);

  return (
    <div className="space-y-4">
      {/* Top Tabs Bar */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1.5">
        {REPORT_TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => switchTab(t.id)}
            className={`px-3.5 py-2 rounded-full text-xs font-bold whitespace-nowrap cursor-pointer transition ${
              tab === t.id
                ? 'bg-[#0277bd] text-white shadow-sm'
                : 'bg-white text-slate-700 border border-sky-100 hover:bg-sky-50'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Export & Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button onClick={exportExcel} className="px-3 py-1.5 rounded-full bg-emerald-700 text-white text-xs font-bold flex items-center gap-1 cursor-pointer">
            <Download className="w-3.5 h-3.5" /> Excel
          </button>
          <button onClick={exportPDF} className="px-3 py-1.5 rounded-full bg-[#0277bd] text-white text-xs font-bold flex items-center gap-1 cursor-pointer">
            <FileText className="w-3.5 h-3.5" /> PDF
          </button>
          <button onClick={() => window.print()} className="px-3 py-1.5 rounded-full bg-slate-900 text-white text-xs font-bold flex items-center gap-1 cursor-pointer">
            <Printer className="w-3.5 h-3.5" /> Print
          </button>
          <button onClick={exportMasterExcel} className="px-3 py-1.5 rounded-full bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold flex items-center gap-1 cursor-pointer">
            <Download className="w-3.5 h-3.5" /> Master Excel
          </button>
        </div>

        {!['top_reports', 'stock', 'expense'].includes(tab) && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search..."
                className="pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 text-xs bg-white w-44"
              />
            </div>
            {['ranking', 'volunteer', 'sales'].includes(tab) && (
              <select
                value={catFilter}
                onChange={(e) => setCatFilter(e.target.value)}
                className="px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs bg-white"
              >
                <option value="all">All Categories</option>
                <option value="student">Students</option>
                <option value="teacher">Teachers</option>
                <option value="committee">Committee</option>
                <option value="public">Public</option>
              </select>
            )}
            {tab === 'sales' && (
              <>
                <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="px-2 py-1.5 rounded-xl border border-slate-200 text-xs bg-white" />
                <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="px-2 py-1.5 rounded-xl border border-slate-200 text-xs bg-white" />
              </>
            )}
          </div>
        )}
      </div>

      {(salesLoading || volLoading) && (
        <div className="py-12 flex justify-center">
          <Loader2 className="w-6 h-6 animate-spin text-sky-600" />
        </div>
      )}

      {/* 1. LEADER BOARD */}
      {tab === 'ranking' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <p className="text-xs text-slate-500">Click any volunteer to view all C/O sales</p>
            <div className="flex gap-1.5">
              {[
                { id: 'total_bill_value', label: 'By Sales ₹' },
                { id: 'qty_sold', label: 'By KG' },
                { id: 'extra_contribution', label: 'By Extra' },
              ].map((b) => (
                <button
                  key={b.id}
                  onClick={() => setRankBy(b.id as any)}
                  className={`px-3 py-1 rounded-full text-[11px] font-bold cursor-pointer ${
                    rankBy === b.id ? 'bg-sky-700 text-white' : 'bg-white border border-sky-200 text-slate-600'
                  }`}
                >
                  {b.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            {filteredVols.slice(0, 50).map((v, idx) => (
              <button
                key={v.year_volunteer_id || idx}
                type="button"
                onClick={() =>
                  setDrill({
                    type: 'volunteer',
                    yearVolunteerId: v.year_volunteer_id,
                    volunteerId: v.volunteer_id,
                    name: v.volunteer_name,
                    subtitle: `${String(v.category || '').toUpperCase()} • ${v.class_dept}`,
                  })
                }
                className={`w-full text-left p-3.5 rounded-2xl border flex items-center justify-between gap-3 cursor-pointer transition hover:shadow-md ${
                  idx === 0
                    ? 'bg-amber-50/70 border-amber-300'
                    : idx === 1
                    ? 'bg-slate-50 border-slate-300'
                    : idx === 2
                    ? 'bg-orange-50/50 border-orange-200'
                    : 'bg-white border-sky-100 hover:border-sky-300'
                }`}
              >
                <div className="flex items-center gap-3">
                  {renderCrown(idx)}
                  <div>
                    <p className="text-sm font-extrabold text-slate-900">{v.volunteer_name}</p>
                    <p className="text-[11px] text-slate-500">
                      {String(v.category || '').toUpperCase()} • {fmtQty(v.qty_sold)} kg
                      {v.class_dept !== 'Unassigned' ? ` • ${v.class_dept}` : ''}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <div className="text-right">
                    <p className="text-base font-black text-slate-900">{fmtCur(v.total_bill_value)}</p>
                    {v.extra_contribution > 0 && (
                      <p className="text-[10px] font-bold text-purple-700">+{fmtCur(v.extra_contribution)} extra</p>
                    )}
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400" />
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 2. TOP REPORTS (Volunteer / Category / Class-Dept — ALL CLICKABLE) */}
      {tab === 'top_reports' && (
        <div className="max-w-2xl mx-auto space-y-4">
          <div className="grid grid-cols-3 gap-2">
            {[
              { id: 'volunteer', label: 'Volunteer' },
              { id: 'category', label: 'Category' },
              { id: 'class_dept', label: 'Class / Dept' },
            ].map((st) => (
              <button
                key={st.id}
                onClick={() => setTopSubTab(st.id as any)}
                className={`py-2.5 rounded-2xl text-xs font-extrabold cursor-pointer border transition ${
                  topSubTab === st.id
                    ? 'bg-[#0277bd] text-white border-[#0277bd] shadow-sm'
                    : 'bg-white text-slate-700 border-sky-100 hover:bg-sky-50'
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>

          {topSubTab === 'volunteer' && (
            <div className="space-y-2.5">
              {enrichedVols.slice(0, 20).map((v, idx) => (
                <button
                  key={v.year_volunteer_id || idx}
                  type="button"
                  onClick={() =>
                    setDrill({
                      type: 'volunteer',
                      yearVolunteerId: v.year_volunteer_id,
                      volunteerId: v.volunteer_id,
                      name: v.volunteer_name,
                      subtitle: `${String(v.category || '').toUpperCase()} • ${v.class_dept}`,
                    })
                  }
                  className={`w-full text-left p-4 rounded-2xl border flex items-center justify-between cursor-pointer hover:shadow-md transition ${
                    idx === 0 ? 'bg-amber-50/70 border-amber-300' : 'bg-white border-sky-100 hover:border-sky-300'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    {renderCrown(idx)}
                    <div>
                      <p className="text-sm font-black text-slate-900">{v.volunteer_name}</p>
                      <p className="text-[11px] text-slate-500">
                        {String(v.category || '').toUpperCase()} • {fmtQty(v.qty_sold)} kg
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-base font-black text-slate-900">{fmtCur(v.total_bill_value)}</span>
                    <ChevronRight className="w-4 h-4 text-slate-400" />
                  </div>
                </button>
              ))}
            </div>
          )}

          {topSubTab === 'category' && (
            <div className="space-y-2.5">
              {categorySummary.map((c, idx) => (
                <button
                  key={c.category}
                  type="button"
                  onClick={() => setDrill({ type: 'category', category: c.category })}
                  className={`w-full text-left p-4 rounded-2xl border flex items-center justify-between cursor-pointer hover:shadow-md transition ${
                    idx === 0 ? 'bg-amber-50/70 border-amber-300' : 'bg-white border-sky-100 hover:border-sky-300'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    {renderCrown(idx)}
                    <div>
                      <p className="text-sm font-black text-slate-900 uppercase">{c.category}</p>
                      <p className="text-[11px] text-slate-500">
                        {c.count} Volunteers • {fmtQty(c.qty)} kg
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-base font-black text-slate-900">{fmtCur(c.total)}</span>
                    <ChevronRight className="w-4 h-4 text-slate-400" />
                  </div>
                </button>
              ))}
            </div>
          )}

          {topSubTab === 'class_dept' && (
            <div className="space-y-2.5">
              {classDeptSummary.map((cd, idx) => (
                <button
                  key={cd.label}
                  type="button"
                  onClick={() => setDrill({ type: 'class_dept', label: cd.label })}
                  className={`w-full text-left p-4 rounded-2xl border flex items-center justify-between cursor-pointer hover:shadow-md transition ${
                    idx === 0 ? 'bg-amber-50/70 border-amber-300' : 'bg-white border-sky-100 hover:border-sky-300'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    {renderCrown(idx)}
                    <div>
                      <p className="text-sm font-black text-slate-900">{cd.label}</p>
                      <p className="text-[11px] text-slate-500">
                        {cd.count} Volunteers • {fmtQty(cd.qty)} kg
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-base font-black text-slate-900">{fmtCur(cd.total)}</span>
                    <ChevronRight className="w-4 h-4 text-slate-400" />
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 3. SALES TAB */}
      {tab === 'sales' && (
        <div className="bg-white rounded-[24px] border border-sky-100 p-4 overflow-x-auto shadow-xs">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[10px] uppercase text-slate-500">
              <tr>
                <th className="py-2.5 px-3">Sale &amp; Date</th>
                <th className="py-2.5 px-3">C/O Seller</th>
                <th className="py-2.5 px-3">Buyer</th>
                <th className="py-2.5 px-3 text-right">KG</th>
                <th className="py-2.5 px-3 text-right">Bill</th>
                <th className="py-2.5 px-3 text-right">Paid</th>
                <th className="py-2.5 px-3 text-right">Pending</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredSales.map((s) => (
                <tr key={s.id} className="hover:bg-sky-50/40">
                  <td className="py-2.5 px-3">
                    <p className="font-bold text-slate-800">{s.sale_code}</p>
                    <p className="text-[10px] text-slate-400">{s.sale_date}</p>
                  </td>
                  <td className="py-2.5 px-3">
                    <button
                      onClick={() =>
                        setDrill({
                          type: 'volunteer',
                          yearVolunteerId: s.year_volunteer_id,
                          name: s.volunteer_name,
                        })
                      }
                      className="font-bold text-sky-700 hover:underline cursor-pointer"
                    >
                      {s.volunteer_name}
                    </button>
                  </td>
                  <td className="py-2.5 px-3">
                    <button
                      onClick={() =>
                        setDrill({
                          type: 'customer',
                          customerId: s.customer_id,
                          name: s.customer_name || 'Walk-in',
                        })
                      }
                      className="text-slate-700 hover:text-sky-700 hover:underline cursor-pointer"
                    >
                      <span className="block">{s.customer_name || 'Walk-in'}</span>{getPlace(s) && <span className="block text-[10px] font-normal text-slate-400">{getPlace(s)}</span>}
                    </button>
                  </td>
                  <td className="py-2.5 px-3 text-right font-bold">{s.quantity}</td>
                  <td className="py-2.5 px-3 text-right font-bold">{fmtCur(s.final_bill_amount ?? s.total_bill_value ?? 0)}</td>
                  <td className="py-2.5 px-3 text-right font-bold text-emerald-700">{fmtCur(s.amount_paid ?? s.total_paid ?? 0)}</td>
                  <td className="py-2.5 px-3 text-right font-bold text-amber-700">{fmtCur(s.balance_due ?? s.pending_amount ?? 0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* 4. VOLUNTEER TAB */}
      {tab === 'volunteer' && (
        <div className="bg-white rounded-[24px] border border-sky-100 p-4 overflow-x-auto shadow-xs">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[10px] uppercase text-slate-500">
              <tr>
                <th className="py-2.5 px-3">Volunteer (Click for C/O Sales)</th>
                <th className="py-2.5 px-3">Category</th>
                <th className="py-2.5 px-3 text-right">KG</th>
                <th className="py-2.5 px-3 text-right">Total Sales</th>
                <th className="py-2.5 px-3 text-right">Extra</th>
                <th className="py-2.5 px-3 text-right">Pending</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredVols.map((v) => (
                <tr
                  key={v.year_volunteer_id}
                  onClick={() =>
                    setDrill({
                      type: 'volunteer',
                      yearVolunteerId: v.year_volunteer_id,
                      volunteerId: v.volunteer_id,
                      name: v.volunteer_name,
                      subtitle: `${String(v.category || '').toUpperCase()} • ${v.class_dept}`,
                    })
                  }
                  className="hover:bg-sky-50 cursor-pointer"
                >
                  <td className="py-2.5 px-3 font-bold text-sky-800 flex items-center gap-1">
                    {v.volunteer_name} <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                  </td>
                  <td className="py-2.5 px-3 uppercase text-[10px] font-bold text-slate-500">{v.category}</td>
                  <td className="py-2.5 px-3 text-right font-bold">{fmtQty(v.qty_sold)}</td>
                  <td className="py-2.5 px-3 text-right font-extrabold">{fmtCur(v.total_bill_value)}</td>
                  <td className="py-2.5 px-3 text-right font-bold text-purple-700">{fmtCur(v.extra_contribution)}</td>
                  <td className="py-2.5 px-3 text-right font-bold text-amber-700">{fmtCur(v.pending)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* 5. CATEGORY TAB */}
      {tab === 'category' && (
        <div className="bg-white rounded-[24px] border border-sky-100 p-4 overflow-x-auto shadow-xs">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[10px] uppercase text-slate-500">
              <tr>
                <th className="py-2.5 px-3">Category (Click to view list)</th>
                <th className="py-2.5 px-3 text-right">Volunteers</th>
                <th className="py-2.5 px-3 text-right">KG</th>
                <th className="py-2.5 px-3 text-right">Total Sales</th>
                <th className="py-2.5 px-3 text-right">Extra</th>
                <th className="py-2.5 px-3 text-right">Pending</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {categorySummary.map((c) => (
                <tr
                  key={c.category}
                  onClick={() => setDrill({ type: 'category', category: c.category })}
                  className="hover:bg-sky-50 cursor-pointer"
                >
                  <td className="py-3 px-3 font-extrabold text-sky-800 uppercase flex items-center gap-1">
                    {c.category} <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                  </td>
                  <td className="py-3 px-3 text-right">{c.count}</td>
                  <td className="py-3 px-3 text-right font-bold">{fmtQty(c.qty)}</td>
                  <td className="py-3 px-3 text-right font-black">{fmtCur(c.total)}</td>
                  <td className="py-3 px-3 text-right font-bold text-purple-700">{fmtCur(c.extra)}</td>
                  <td className="py-3 px-3 text-right font-bold text-amber-700">{fmtCur(c.pending)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* 6. CUSTOMER TAB */}
      {tab === 'customer' && (
        <div className="bg-white rounded-[24px] border border-sky-100 p-4 overflow-x-auto shadow-xs">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[10px] uppercase text-slate-500">
              <tr>
                <th className="py-2.5 px-3">Buyer (Click for purchases)</th>
                <th className="py-2.5 px-3">Phone</th><th className="py-2.5 px-3">Address (House, Place, PIN)</th>
                <th className="py-2.5 px-3 text-right">Total Bill</th>
                <th className="py-2.5 px-3 text-right">Paid</th>
                <th className="py-2.5 px-3 text-right">Pending</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredCusts.map((c) => (
                <tr
                  key={c.customer_id}
                  onClick={() => setDrill({ type: 'customer', customerId: c.customer_id, name: c.customer_name })}
                  className="hover:bg-sky-50 cursor-pointer"
                >
                  <td className="py-2.5 px-3 font-bold text-sky-800 flex items-center gap-1">
                    <span>{c.customer_name}{getPlace(c) && <span className="ml-1.5 text-[11px] font-normal text-slate-400">({getPlace(c)})</span>}</span> <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                  </td>
                  <td className="py-2.5 px-3 font-semibold text-slate-700">{c.customer_phone || '—'}</td><td className="py-2.5 px-3 text-slate-500">{[c.house_name, c.customer_place, c.pin_code].filter(Boolean).join(', ') || '—'}</td>
                  <td className="py-2.5 px-3 text-right font-extrabold">{fmtCur(c.total_bill_value)}</td>
                  <td className="py-2.5 px-3 text-right font-bold text-emerald-700">{fmtCur(c.total_paid)}</td>
                  <td className="py-2.5 px-3 text-right font-bold text-amber-700">{fmtCur(c.balance_due ?? c.pending_amount ?? 0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* 7. PAYMENTS TAB */}
      {tab === 'payments' && (
        <div className="bg-white rounded-[24px] border border-sky-100 p-4 overflow-x-auto shadow-xs">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[10px] uppercase text-slate-500">
              <tr>
                <th className="py-2.5 px-3">Date</th>
                <th className="py-2.5 px-3">C/O Seller</th>
                <th className="py-2.5 px-3">Buyer</th>
                <th className="py-2.5 px-3">Method</th>
                <th className="py-2.5 px-3 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {payments.map((p) => (
                <tr key={p.id}>
                  <td className="py-2.5 px-3">{p.payment_date}</td>
                  <td className="py-2.5 px-3 font-bold">{p.year_volunteer?.volunteer?.full_name || '—'}</td>
                  <td className="py-2.5 px-3 text-slate-600">{p.customer?.full_name || 'Walk-in'}</td>
                  <td className="py-2.5 px-3 uppercase text-[10px] font-bold text-slate-500">{p.payment_method}</td>
                  <td className="py-2.5 px-3 text-right font-extrabold text-emerald-700">{fmtCur(p.amount_received)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* 8. STOCK TAB */}
      {tab === 'stock' && (
        <div className="bg-white rounded-[24px] border border-sky-100 p-4 overflow-x-auto shadow-xs">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[10px] uppercase text-slate-500">
              <tr>
                <th className="py-2.5 px-3">Product</th>
                <th className="py-2.5 px-3 text-right">Purchased</th>
                <th className="py-2.5 px-3 text-right">Issued</th>
                <th className="py-2.5 px-3 text-right">Sold</th>
                <th className="py-2.5 px-3 text-right">At Institution</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {stock.map((st) => (
                <tr key={st.product_id || st.id}>
                  <td className="py-2.5 px-3 font-bold">{st.product_name}</td>
                  <td className="py-2.5 px-3 text-right">{st.total_purchased ?? st.purchased_qty ?? 0}</td>
                  <td className="py-2.5 px-3 text-right">{st.total_issued ?? st.issued_qty ?? 0}</td>
                  <td className="py-2.5 px-3 text-right text-emerald-700 font-bold">{st.total_sold ?? st.sold_qty ?? 0}</td>
                  <td className="py-2.5 px-3 text-right font-black">{st.at_institution ?? st.institution_balance ?? 0}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* 9. EXTRA CONTRIBUTION TAB */}
      {tab === 'extra' && (
        <div className="bg-white rounded-[24px] border border-sky-100 p-4 overflow-x-auto shadow-xs">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[10px] uppercase text-slate-500">
              <tr>
                <th className="py-2.5 px-3">Date / Code</th>
                <th className="py-2.5 px-3">C/O Seller</th>
                <th className="py-2.5 px-3">Buyer</th>
                <th className="py-2.5 px-3 text-right">Bill</th>
                <th className="py-2.5 px-3 text-right">Extra Profit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {extraSales.map((s) => (
                <tr key={s.id}>
                  <td className="py-2.5 px-3">{s.sale_date} • {s.sale_code}</td>
                  <td className="py-2.5 px-3">
                    <button
                      onClick={() => setDrill({ type: 'volunteer', yearVolunteerId: s.year_volunteer_id, name: s.volunteer_name })}
                      className="font-bold text-sky-700 hover:underline cursor-pointer"
                    >
                      {s.volunteer_name}
                    </button>
                  </td>
                  <td className="py-2.5 px-3"><span className="block">{s.customer_name || 'Walk-in'}</span>{getPlace(s) && <span className="block text-[10px] text-slate-400">{getPlace(s)}</span>}</td>
                  <td className="py-2.5 px-3 text-right font-bold">{fmtCur(s.final_bill_amount ?? s.total_bill_value ?? 0)}</td>
                  <td className="py-2.5 px-3 text-right font-extrabold text-purple-700">+{fmtCur(s.extra_contribution)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* 10. EXPENSE & P&L TAB */}
      {tab === 'expense' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="bg-white rounded-2xl p-4 border border-sky-100">
              <p className="text-xs text-slate-500">Total Sales</p>
              <p className="text-xl font-black text-slate-900">{fmtCur(totalSalesAmt)}</p>
            </div>
            <div className="bg-emerald-50/70 rounded-2xl p-4 border border-emerald-200">
              <p className="text-xs text-emerald-800">Total Collected</p>
              <p className="text-xl font-black text-emerald-700">{fmtCur(totalCollectedAmt)}</p>
            </div>
            <div className="bg-red-50/70 rounded-2xl p-4 border border-red-200">
              <p className="text-xs text-red-800">Total Expenses</p>
              <p className="text-xl font-black text-red-600">{fmtCur(totalExpenseAmt)}</p>
            </div>
          </div>

          <div className="bg-white rounded-[24px] border border-sky-100 p-4 overflow-x-auto shadow-xs">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[10px] uppercase text-slate-500">
                <tr>
                  <th className="py-2.5 px-3">Date</th>
                  <th className="py-2.5 px-3">Category</th>
                  <th className="py-2.5 px-3">Description</th>
                  <th className="py-2.5 px-3 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {expenses.map((e) => (
                  <tr key={e.id}>
                    <td className="py-2.5 px-3">{e.expense_date}</td>
                    <td className="py-2.5 px-3 font-bold">{e.category}</td>
                    <td className="py-2.5 px-3 text-slate-600">{e.description}</td>
                    <td className="py-2.5 px-3 text-right font-extrabold text-red-600">{fmtCur(e.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* INTERACTIVE DRILL-DOWN MODAL */}
      {drill && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-[26px] w-full max-w-2xl max-h-[85vh] flex flex-col shadow-2xl border border-sky-100 overflow-hidden">
            {/* Modal Header */}
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-2 bg-sky-50/60">
              <div className="flex items-center gap-2">
                {drill.type === 'volunteer' && drill.backTo && (
                  <button
                    onClick={() => setDrill(drill.backTo!)}
                    className="p-1.5 rounded-full bg-white border border-sky-200 hover:bg-sky-100 text-sky-800 cursor-pointer"
                    title="Back"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                )}
                <div>
                  <h3 className="text-base font-extrabold text-[#1e2952] uppercase">
                    {drill.type === 'category' && `${drill.category} — Volunteers`}
                    {drill.type === 'class_dept' && `${drill.label} — Volunteers`}
                    {drill.type === 'volunteer' && `C/O: ${drill.name}`}
                    {drill.type === 'customer' && `Buyer: ${formatBuyer(drill)}`}
                  </h3>
                  {drill.type === 'volunteer' && drill.subtitle && (
                    <p className="text-[11px] text-slate-500">{drill.subtitle}</p>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2">
                {(drill.type === 'volunteer' || drill.type === 'customer') && (
                  <>
                    <button
                    onClick={exportDrillExcel}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition cursor-pointer"
                    title="Download Excel"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Excel
                  </button>
                  <button
                    onClick={exportDrillPdf}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-sm transition cursor-pointer"
                    title="Download Fit-to-Width PDF"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    PDF
                  </button>
                  </>
                )}
                <button onClick={() => setDrill(null)} className="p-1.5 rounded-full hover:bg-slate-200/70 cursor-pointer">
                <X className="w-5 h-5 text-slate-500" />
              </button>
              </div>
            </div>

            {/* Modal Body */}
            <div className="p-4 overflow-y-auto space-y-2.5">
              {(drill.type === 'category' || drill.type === 'class_dept') && (() => {
                const list = enrichedVols.filter((v) =>
                  drill.type === 'category'
                    ? String(v.category || '').toLowerCase() === drill.category.toLowerCase()
                    : v.class_dept === drill.label
                );
                return list.length === 0 ? (
                  <p className="py-10 text-center text-xs text-slate-400">No volunteers found.</p>
                ) : (
                  list.map((v, idx) => (
                    <button
                      key={v.year_volunteer_id || idx}
                      type="button"
                      onClick={() =>
                        setDrill({
                          type: 'volunteer',
                          yearVolunteerId: v.year_volunteer_id,
                          volunteerId: v.volunteer_id,
                          name: v.volunteer_name,
                          subtitle: `${String(v.category || '').toUpperCase()} • ${v.class_dept}`,
                          backTo: drill,
                        })
                      }
                      className="w-full text-left p-3.5 rounded-2xl border border-sky-100 hover:border-sky-300 hover:bg-sky-50/50 flex items-center justify-between cursor-pointer transition"
                    >
                      <div className="flex items-center gap-3">
                        {renderCrown(idx)}
                        <div>
                          <p className="text-sm font-extrabold text-slate-900">{v.volunteer_name}</p>
                          <p className="text-[11px] text-slate-500">
                            {fmtQty(v.qty_sold)} kg • Pending: {fmtCur(v.pending)}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-black text-slate-900">{fmtCur(v.total_bill_value)}</span>
                        <ChevronRight className="w-4 h-4 text-slate-400" />
                      </div>
                    </button>
                  ))
                );
              })()}

              {(drill.type === 'volunteer' || drill.type === 'customer') && (() => {
                const list =
                  drill.type === 'volunteer'
                    ? getVolunteerSales(drill.yearVolunteerId, drill.name)
                    : getCustomerSales(drill.customerId, drill.name);

                if (list.length === 0) {
                  return <p className="py-10 text-center text-xs text-slate-400">No sales recorded yet.</p>;
                }

                return (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-[10px] uppercase text-slate-500">
                        <tr>
                          <th className="py-2 px-3">Date / Code</th>
                          <th className="py-2 px-3">{drill.type === 'volunteer' ? 'Buyer' : 'C/O Seller'}</th>
                          <th className="py-2 px-3">Item</th>
                          <th className="py-2 px-3">Delivery</th>
                          <th className="py-2 px-3 text-right">Bill</th>
                          <th className="py-2 px-3 text-right">Paid</th>
                          <th className="py-2 px-3 text-right">Pending</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {list.map((s) => (
                          <tr key={s.id}>
                            <td className="py-2.5 px-3">
                              <p className="font-bold text-slate-800">{s.sale_date}</p>
                              <p className="text-[10px] text-slate-400">{s.sale_code}</p>
                            </td>
                            <td className="py-2.5 px-3 font-semibold text-slate-800">
                              {drill.type === 'volunteer' ? (<><span className="block">{s.customer_name || 'Walk-in'}</span>{getPlace(s) && <span className="block text-[10px] font-normal text-slate-400">{getPlace(s)}</span>}</>) : s.volunteer_name}
                            </td>
                            {(() => {
                              const label = String((s as any).product_label || s.product_name || 'Item');
                              const is500 = /500|half/i.test(label);
                              const isDon = /donat/i.test(label);
                              const qtyKg = Number(s.quantity ?? 0);
                              const totalPkts = isDon ? 0 : is500 ? Math.round(qtyKg * 2) : qtyKg;
                              const dInfo = deliveryMap[String(s.id)];
                              const delPkts = dInfo
                                ? dInfo.delivered_qty > 0
                                  ? Math.min(totalPkts, dInfo.delivered_qty)
                                  : dInfo.is_delivered
                                    ? totalPkts
                                    : 0
                                : 0;
                              const penPkts = Math.max(0, totalPkts - delPkts);
                              return (
                                <>
                                  <td className="py-2.5 px-3">
                                    <p className="font-bold text-slate-800">{label}</p>
                                    {!isDon && (
                                      <p className="text-[10px] text-slate-500">
                                        <strong>{totalPkts}</strong> {is500 ? 'pkts (500g)' : 'pkts (1 KG)'} {'\u2022'} {qtyKg} kg
                                      </p>
                                    )}
                                  </td>
                                  <td className="py-2.5 px-3 whitespace-nowrap">
                                    {isDon ? (
                                      <span className="text-[10px] text-slate-400">-</span>
                                    ) : penPkts === 0 && totalPkts > 0 ? (
                                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                        {'\u2713'} Delivered ({delPkts}/{totalPkts})
                                      </span>
                                    ) : (
                                      <div className="flex flex-col gap-0.5 text-[10px] font-bold">
                                        <span className="text-emerald-700">Del: {delPkts}</span>
                                        <span className="text-amber-700">Bal: {penPkts}</span>
                                      </div>
                                    )}
                                  </td>
                                </>
                              );
                            })()}
                            <td className="py-2.5 px-3 text-right font-bold">
                              {fmtCur(s.final_bill_amount ?? s.total_bill_value ?? 0)}
                            </td>
                            <td className="py-2.5 px-3 text-right font-bold text-emerald-700">
                              {fmtCur(s.amount_paid ?? s.total_paid ?? 0)}
                            </td>
                            <td className="py-2.5 px-3 text-right font-bold text-amber-700">
                              {fmtCur(s.balance_due ?? s.pending_amount ?? 0)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                );
              })()}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}