import { useEffect, useMemo, useState } from 'react';
import { X, Save, Loader2, UserPlus } from 'lucide-react';
import { supabase } from '../../lib/supabase';

interface EditSaleModalProps {
  sale: any;
  challengeYearId: string;
  onClose: () => void;
  onSaved: () => void;
}

export function EditSaleModal({ sale, challengeYearId, onClose, onSaved }: EditSaleModalProps) {
  const [volunteers, setVolunteers] = useState<any[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [volSearch, setVolSearch] = useState('');
  const [yearVolId, setYearVolId] = useState<string>(sale.year_volunteer_id || '');

  const [buyerSearch, setBuyerSearch] = useState('');
  const [customerId, setCustomerId] = useState<string>(sale.customer_id || '');
  const [isNewBuyer, setIsNewBuyer] = useState(false);
  const [newBuyerName, setNewBuyerName] = useState('');
  const [newBuyerPhone, setNewBuyerPhone] = useState('');
  const [newBuyerPlace, setNewBuyerPlace] = useState('');

  const [productId, setProductId] = useState<string>(sale.product_id || '');
  const [quantity, setQuantity] = useState<string>(String(sale.packet_quantity ?? sale.quantity ?? 1));
  const [saleDate, setSaleDate] = useState<string>(
    sale.sale_date ? String(sale.sale_date).slice(0, 10) : new Date().toISOString().slice(0, 10)
  );
  const [amountReceived, setAmountReceived] = useState<string>(
    String(sale.amount_paid ?? sale.total_paid ?? 0)
  );
  const [extraContribution, setExtraContribution] = useState<string>(
    String(sale.extra_contribution ?? 0)
  );
  const [paymentMethod, setPaymentMethod] = useState<string>('cash');

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [vRes, cRes, pRes] = await Promise.all([
          supabase
            .from('year_volunteers')
            .select('*, volunteer:volunteers(*)')
            .eq('challenge_year_id', challengeYearId)
            .eq('is_active', true),
          supabase.from('customers').select('*').order('full_name'),
          supabase
            .from('v_institution_stock_summary')
            .select('*')
            .eq('challenge_year_id', challengeYearId)
            .order('product_name'),
        ]);
        if (!active) return;
        setVolunteers(vRes.data ?? []);
        setCustomers(cRes.data ?? []);
        setProducts(pRes.data ?? []);
      } catch (e: any) {
        if (active) setError(e.message || 'Failed to load data');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [challengeYearId]);

  const filteredVols = useMemo(() => {
    const q = volSearch.trim().toLowerCase();
    return volunteers
      .filter((v) => {
        if (!q) return true;
        const name = String(v.volunteer?.full_name || '').toLowerCase();
        const cls = String(v.class_name || '').toLowerCase();
        const code = String(v.volunteer?.volunteer_code || '').toLowerCase();
        return name.includes(q) || cls.includes(q) || code.includes(q);
      })
      .sort((a, b) =>
        String(a.volunteer?.full_name || '').localeCompare(String(b.volunteer?.full_name || ''))
      );
  }, [volunteers, volSearch]);

  const filteredCustomers = useMemo(() => {
    const q = buyerSearch.trim().toLowerCase();
    return customers.filter((c) => {
      if (!q) return true;
      const name = String(c.full_name || '').toLowerCase();
      const place = String(c.place || '').toLowerCase();
      const phone = String(c.phone || '').toLowerCase();
      return name.includes(q) || place.includes(q) || phone.includes(q);
    });
  }, [customers, buyerSearch]);

  const selectedProduct = useMemo(
    () => products.find((p) => (p.product_id || p.id) === productId),
    [products, productId]
  );

  const unitSell = Number(selectedProduct?.selling_price ?? 0);
  const qtyNum = Number(quantity || 0);
  const providedNum = Number(amountReceived || 0);
  const extraNum = Number(extraContribution || 0);
  const baseTotal = unitSell * qtyNum;
  const finalBill = baseTotal + extraNum;
  const pending = Math.max(0, finalBill - providedNum);

  const handleSave = async () => {
    if (!yearVolId) return setError('Please select a C/O Volunteer');
    if (!productId) return setError('Please select a Product');
    if (!qtyNum || qtyNum <= 0) return setError('Quantity must be greater than 0');
    if (isNewBuyer && !newBuyerName.trim()) return setError('Please enter New Buyer Name');

    setSaving(true);
    setError(null);
    try {
      let finalCustomerId = customerId || sale.customer_id;

      // Create new customer if "+ New Buyer" is selected
      if (isNewBuyer) {
        const { data: createdCust, error: custErr } = await supabase
          .from('customers')
          .insert({
            full_name: newBuyerName.trim(),
            phone: newBuyerPhone.trim() || null,
            place: newBuyerPlace.trim() || null,
          })
          .select('id')
          .single();
        if (custErr || !createdCust) throw custErr || new Error('Failed to create new buyer');
        finalCustomerId = createdCust.id;
      }

      // 1. Cancel old sale (restores stock & voids old payment)
      const { error: cancelErr } = await supabase.rpc('cancel_sale', {
        p_sale_id: sale.id,
        p_reason: 'Edited by admin',
      });
      if (cancelErr) throw cancelErr;

      // 2. Record updated sale across all tables
      const clientReqId = crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;
      const { error: recErr } = await supabase.rpc('record_sale', {
        p_challenge_year_id: challengeYearId,
        p_year_volunteer_id: yearVolId,
        p_customer_id: finalCustomerId,
        p_product_id: productId,
        p_quantity: qtyNum,
        p_sale_date: saleDate,
        p_extra_contribution: extraNum,
        p_discount_amount: 0,
        p_amount_received: providedNum,
        p_payment_method: paymentMethod,
        p_collection_channel: 'institution',
        p_transaction_ref: null,
        p_remarks: pending > 0 ? 'Credit Sale (Edited)' : 'Edited Sale',
        p_client_request_id: clientReqId,
      });
      if (recErr) throw recErr;

      onSaved();
    } catch (e: any) {
      setError(e.message || 'Failed to update sale');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
          <div>
            <h3 className="font-bold text-slate-800 text-base">Edit Sale Details</h3>
            <p className="text-xs text-slate-400">{sale.sale_code}</p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium">
              {error}
            </div>
          )}

          {loading ? (
            <div className="py-8 flex justify-center text-slate-400">
              <Loader2 className="w-5 h-5 animate-spin" />
            </div>
          ) : (
            <>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  C/O Seller (Volunteer) *
                </label>
                <input
                  type="text"
                  placeholder="Search volunteer name or class..."
                  value={volSearch}
                  onChange={(e) => setVolSearch(e.target.value)}
                  className="w-full px-3 py-1.5 mb-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
                <select
                  value={yearVolId}
                  onChange={(e) => setYearVolId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
                >
                  <option value="">Select Volunteer</option>
                  {filteredVols.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.volunteer?.full_name}
                      {v.class_name ? ` (${v.class_name})` : ''} • {v.category}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-slate-600">Buyer</label>
                  <button
                    type="button"
                    onClick={() => setIsNewBuyer((prev) => !prev)}
                    className="text-xs font-semibold text-emerald-600 hover:text-emerald-700 flex items-center gap-1 cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    {isNewBuyer ? 'Select Existing Buyer' : '+ New Buyer'}
                  </button>
                </div>

                {isNewBuyer ? (
                  <div className="space-y-2 p-3 rounded-xl bg-emerald-50/60 border border-emerald-200">
                    <input
                      type="text"
                      placeholder="New Buyer Name *"
                      value={newBuyerName}
                      onChange={(e) => setNewBuyerName(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        placeholder="Phone (Optional)"
                        value={newBuyerPhone}
                        onChange={(e) => setNewBuyerPhone(e.target.value)}
                        className="w-full px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                      <input
                        type="text"
                        placeholder="Place (Optional)"
                        value={newBuyerPlace}
                        onChange={(e) => setNewBuyerPlace(e.target.value)}
                        className="w-full px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                  </div>
                ) : (
                  <>
                    <input
                      type="text"
                      placeholder="Search existing buyer..."
                      value={buyerSearch}
                      onChange={(e) => setBuyerSearch(e.target.value)}
                      className="w-full px-3 py-1.5 mb-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                    <select
                      value={customerId}
                      onChange={(e) => setCustomerId(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    >
                      {filteredCustomers.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.full_name}
                          {c.place ? ` (${c.place})` : ''}
                        </option>
                      ))}
                    </select>
                  </>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Product *</label>
                  <select
                    value={productId}
                    onChange={(e) => setProductId(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    {products.map((p) => {
                      const pid = p.product_id || p.id;
                      return (
                        <option key={pid} value={pid}>
                          {p.product_name} (₹{p.selling_price})
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Qty *</label>
                  <input
                    type="number"
                    min="0.5"
                    step="0.5"
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Sale Date</label>
                  <input
                    type="date"
                    value={saleDate}
                    onChange={(e) => setSaleDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Extra Contribution (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={extraContribution}
                    onChange={(e) => setExtraContribution(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Amount Paid (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={amountReceived}
                    onChange={(e) => setAmountReceived(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Payment Mode
                  </label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    <option value="cash">Cash</option>
                    <option value="upi">UPI</option>
                    <option value="bank_transfer">Bank Transfer</option>
                  </select>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs flex justify-between">
                <span>
                  Bill: <strong>₹{finalBill}</strong>
                </span>
                <span className="text-emerald-700">
                  Paid: <strong>₹{providedNum}</strong>
                </span>
                <span className="text-amber-700">
                  Pending: <strong>₹{pending}</strong>
                </span>
              </div>
            </>
          )}
        </div>

        <div className="flex justify-end gap-2 px-5 py-4 border-t border-slate-100">
          <button
            onClick={onClose}
            disabled={saving}
            className="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 rounded-xl hover:bg-slate-200 cursor-pointer"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={saving || loading}
            className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 rounded-xl hover:bg-emerald-700 disabled:opacity-50 flex items-center gap-1.5 cursor-pointer"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            Save Changes
          </button>
        </div>
      </div>
    </div>
  );
}