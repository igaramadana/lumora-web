import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Car,
  CheckCircle2,
  Edit3,
  ExternalLink,
  Plus,
  ShoppingBag,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { PanelLayout } from '../../components/layout/PanelLayout';
import {
  EmptyState,
  GlassButton,
  LiquidButton,
  SpecularCard,
  StatusBadge,
} from '../../components/ui/Primitives';
import { apiRequest } from '../../lib/api';
import { formatDateTime, formatIdr, VEHICLE_CATEGORY_LABELS } from '../../lib/format';
import { useToastStore } from '../../stores/useToastStore';
import { cn } from '../../lib/cn';
import type { DonationOrder, DonationVehicle } from '../../types/lumora';

interface VehicleFormState {
  id: number | null;
  name: string;
  spawnCode: string;
  category: DonationVehicle['category'];
  priceIdr: number;
  stock: string;
  imageUrl: string;
  description: string;
  topSpeed: string;
  seats: string;
  isFeatured: boolean;
  isActive: boolean;
}

const EMPTY_FORM: VehicleFormState = {
  id: null,
  name: '',
  spawnCode: '',
  category: 'sports',
  priceIdr: 150000,
  stock: '',
  imageUrl: '',
  description: '',
  topSpeed: '',
  seats: '2',
  isFeatured: false,
  isActive: true,
};

export function DonationAdminPage() {
  const pushToast = useToastStore((s) => s.push);
  const [tab, setTab] = useState<'vehicles' | 'orders'>('vehicles');
  const [vehicles, setVehicles] = useState<DonationVehicle[]>([]);
  const [orders, setOrders] = useState<DonationOrder[]>([]);
  const [orderSummary, setOrderSummary] = useState({
    pendingCount: 0,
    verifiedCount: 0,
    deliveredCount: 0,
    totalConfirmedRevenueIdr: 0,
  });
  const [orderFilter, setOrderFilter] = useState('all');
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<VehicleFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [vRes, oRes] = await Promise.all([
        apiRequest<{ vehicles: DonationVehicle[] }>('/api/admin/vehicles'),
        apiRequest<{
          orders: DonationOrder[];
          summary: typeof orderSummary;
        }>(`/api/admin/orders?status=${orderFilter}`),
      ]);
      setVehicles(vRes.vehicles);
      setOrders(oRes.orders);
      setOrderSummary(oRes.summary);
    } catch (err) {
      pushToast({ tone: 'error', title: 'Failed to load donation data', description: (err as Error).message });
    } finally {
      setLoading(false);
    }
  }, [orderFilter, pushToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const openCreateModal = () => {
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEditModal = (v: DonationVehicle) => {
    setForm({
      id: v.id,
      name: v.name,
      spawnCode: v.spawnCode || '',
      category: v.category,
      priceIdr: v.priceIdr,
      stock: v.stock === null ? '' : String(v.stock),
      imageUrl: v.imageUrl || '',
      description: v.description || '',
      topSpeed: v.specs?.['Top Speed'] || '',
      seats: v.specs?.['Seats'] || v.specs?.['Kursi'] || '',
      isFeatured: v.isFeatured,
      isActive: v.isActive !== false,
    });
    setModalOpen(true);
  };

  const handleUploadVehicleImage = async (file: File) => {
    setUploadingImage(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await apiRequest<{ url: string }>('/api/cms/upload', {
        method: 'POST',
        body: fd,
      });
      setForm((prev) => ({ ...prev, imageUrl: res.url }));
      pushToast({ tone: 'success', title: 'Vehicle image uploaded' });
    } catch (err) {
      pushToast({ tone: 'error', title: 'Upload failed', description: (err as Error).message });
    } finally {
      setUploadingImage(false);
    }
  };

  const handleSaveVehicle = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const specs: Record<string, string> = {};
      if (form.topSpeed.trim()) specs['Top Speed'] = form.topSpeed.trim();
      if (form.seats.trim()) specs['Seats'] = form.seats.trim();

      const payload = {
        name: form.name.trim(),
        spawnCode: form.spawnCode.trim(),
        category: form.category,
        priceIdr: Number(form.priceIdr),
        stock: form.stock.trim() === '' ? null : Number(form.stock),
        imageUrl: form.imageUrl.trim() || null,
        description: form.description.trim(),
        specs,
        isFeatured: form.isFeatured,
        isActive: form.isActive,
      };

      if (form.id) {
        await apiRequest(`/api/admin/vehicles/${form.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        pushToast({ tone: 'success', title: 'Donation vehicle updated' });
      } else {
        await apiRequest('/api/admin/vehicles', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        pushToast({ tone: 'success', title: 'New vehicle added to catalog' });
      }

      setModalOpen(false);
      await loadData();
    } catch (err) {
      pushToast({ tone: 'error', title: 'Failed to save vehicle', description: (err as Error).message });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteVehicle = async (id: number) => {
    if (!window.confirm('Delete or archive this vehicle from the catalog?')) return;
    try {
      await apiRequest(`/api/admin/vehicles/${id}`, { method: 'DELETE' });
      pushToast({ tone: 'info', title: 'Vehicle deleted or archived' });
      await loadData();
    } catch (err) {
      pushToast({ tone: 'error', title: 'Delete failed', description: (err as Error).message });
    }
  };

  const handleOrderStatus = async (
    orderId: number,
    status: DonationOrder['status'],
    existingNote: string | null
  ) => {
    const adminNote = window.prompt(
      `Admin note for status "${status}" (optional):`,
      existingNote || ''
    );
    if (adminNote === null) return;
    try {
      await apiRequest(`/api/admin/orders/${orderId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status, adminNote }),
      });
      pushToast({ tone: 'success', title: `Order status updated to ${status}` });
      await loadData();
    } catch (err) {
      pushToast({ tone: 'error', title: 'Failed to update order', description: (err as Error).message });
    }
  };

  const inputCls =
    'mt-1.5 w-full rounded-xl border border-white/12 bg-[#141414] px-3.5 py-2.5 text-sm text-white placeholder:text-white/35 focus:border-violet-400/60 focus:outline-none';

  return (
    <PanelLayout
      title="Donation Vehicle CMS & Orders"
      subtitle="Manage donation vehicle listings, pricing, stock, and manual transfer verification."
      actions={
        <LiquidButton type="button" onClick={openCreateModal} className="px-4 py-2 text-xs">
          <Plus className="h-3.5 w-3.5" />
          Add Vehicle
        </LiquidButton>
      }
    >
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <SpecularCard className="p-5">
            <p className="text-xs text-white/60">Total Catalog Vehicles</p>
            <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-white">
              {vehicles.length}
            </p>
          </SpecularCard>
          <SpecularCard className="p-5">
            <p className="text-xs text-white/60">Orders Pending Review</p>
            <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-amber-300">
              {orderSummary.pendingCount}
            </p>
          </SpecularCard>
          <SpecularCard className="p-5">
            <p className="text-xs text-white/60">Vehicles Delivered</p>
            <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-emerald-300">
              {orderSummary.deliveredCount}
            </p>
          </SpecularCard>
          <SpecularCard className="p-5">
            <p className="text-xs text-white/60">Confirmed Donation Revenue</p>
            <p className="mt-2 font-mono text-xl font-semibold tabular-nums text-violet-200">
              {formatIdr(orderSummary.totalConfirmedRevenueIdr)}
            </p>
          </SpecularCard>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setTab('vehicles')}
              className={cn(
                'inline-flex cursor-pointer items-center gap-2 rounded-full border px-4 py-1.5 text-xs font-medium',
                tab === 'vehicles'
                  ? 'border-violet-400/45 bg-violet-500/20 text-white'
                  : 'border-white/10 bg-[#141414] text-white/65 hover:text-white'
              )}
            >
              <Car className="h-3.5 w-3.5" />
              Vehicle Catalog ({vehicles.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('orders')}
              className={cn(
                'inline-flex cursor-pointer items-center gap-2 rounded-full border px-4 py-1.5 text-xs font-medium',
                tab === 'orders'
                  ? 'border-violet-400/45 bg-violet-500/20 text-white'
                  : 'border-white/10 bg-[#141414] text-white/65 hover:text-white'
              )}
            >
              <ShoppingBag className="h-3.5 w-3.5" />
              Purchase Orders ({orders.length})
            </button>
          </div>

          {tab === 'orders' ? (
            <select
              value={orderFilter}
              onChange={(e) => setOrderFilter(e.target.value)}
              aria-label="Filter order status"
              className="rounded-full border border-white/12 bg-[#141414] px-4 py-1.5 text-xs text-white"
            >
              <option value="all">All Statuses</option>
              <option value="pending">Pending Review</option>
              <option value="verified">Verified</option>
              <option value="delivered">Delivered</option>
              <option value="rejected">Rejected</option>
            </select>
          ) : null}
        </div>

        {tab === 'vehicles' ? (
          vehicles.length === 0 && !loading ? (
            <EmptyState
              icon={<Car className="h-5 w-5" />}
              title="No vehicles in the donation catalog yet"
              description="Click Add Vehicle to publish your first unit onto the public /donation page."
              action={
                <LiquidButton type="button" onClick={openCreateModal} className="text-xs">
                  <Plus className="h-3.5 w-3.5" />
                  Add First Vehicle
                </LiquidButton>
              }
            />
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {vehicles.map((v) => (
                <SpecularCard key={v.id} className="flex flex-col">
                  <div className="relative aspect-[16/9] border-b border-white/8 bg-[#0F0F0F]">
                    {v.imageUrl ? (
                      <img src={v.imageUrl} alt={v.name} className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-white/30">
                        <Car className="h-8 w-8" />
                      </div>
                    )}
                    <div className="absolute top-3 left-3 flex gap-1.5">
                      {!v.isActive ? (
                        <span className="rounded-full bg-rose-500/80 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                          Archived
                        </span>
                      ) : null}
                      {v.isFeatured ? (
                        <span className="rounded-full bg-violet-600/90 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                          Featured
                        </span>
                      ) : null}
                    </div>
                  </div>
                  <div className="flex flex-1 flex-col justify-between p-4">
                    <div>
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-white/60">
                          {VEHICLE_CATEGORY_LABELS[v.category] || v.category}
                        </span>
                        <span className="font-mono text-violet-300">{v.spawnCode}</span>
                      </div>
                      <h3 className="mt-1.5 text-base font-semibold text-white">{v.name}</h3>
                      <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-violet-200">
                        {formatIdr(v.priceIdr)}
                        {v.stock !== null ? (
                          <span className="ml-2 text-xs font-normal text-white/50">
                            · Stock {v.stock}
                          </span>
                        ) : null}
                      </p>
                    </div>
                    <div className="mt-4 flex items-center gap-2 border-t border-white/8 pt-3">
                      <GlassButton
                        type="button"
                        onClick={() => openEditModal(v)}
                        className="flex-1 py-1.5 text-xs"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        Edit
                      </GlassButton>
                      <button
                        type="button"
                        onClick={() => void handleDeleteVehicle(v.id)}
                        aria-label={`Delete ${v.name}`}
                        className="cursor-pointer rounded-full border border-rose-400/25 bg-rose-500/12 p-2 text-rose-200 hover:bg-rose-500/25"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </SpecularCard>
              ))}
            </div>
          )
        ) : (
          <SpecularCard className="p-5">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-white/10 text-white/55">
                    <th className="py-2.5 pr-4 font-medium">Order</th>
                    <th className="py-2.5 pr-4 font-medium">Vehicle</th>
                    <th className="py-2.5 pr-4 font-medium">Buyer / CitizenID</th>
                    <th className="py-2.5 pr-4 font-medium">Amount</th>
                    <th className="py-2.5 pr-4 font-medium">Receipt</th>
                    <th className="py-2.5 pr-4 font-medium">Status</th>
                    <th className="py-2.5 font-medium text-right">Superadmin Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/8">
                  {orders.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-white/50">
                        No vehicle donation orders found for this filter.
                      </td>
                    </tr>
                  ) : (
                    orders.map((o) => (
                      <tr key={o.id} className="text-white/85">
                        <td className="py-3 pr-4">
                          <span className="font-mono font-semibold text-violet-300">
                            {o.orderCode}
                          </span>
                          <span className="block text-[11px] text-white/45">
                            {formatDateTime(o.createdAt)}
                          </span>
                        </td>
                        <td className="py-3 pr-4">
                          <span className="font-medium text-white">{o.vehicleName}</span>
                          <span className="block font-mono text-[11px] text-white/45">
                            {o.spawnCode}
                          </span>
                        </td>
                        <td className="py-3 pr-4">
                          <span className="font-medium text-white">{o.buyerName}</span>
                          <span className="block font-mono text-[11px] text-white/55">
                            {o.citizenid} · {o.buyerDiscord}
                          </span>
                        </td>
                        <td className="py-3 pr-4 font-mono tabular-nums text-violet-200">
                          {formatIdr(o.amountIdr)}
                        </td>
                        <td className="py-3 pr-4">
                          {o.proofUrl ? (
                            <a
                              href={o.proofUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-violet-300 underline hover:text-violet-200"
                            >
                              View
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          ) : (
                            <span className="text-white/40">Not uploaded</span>
                          )}
                        </td>
                        <td className="py-3 pr-4">
                          <StatusBadge status={o.status} />
                        </td>
                        <td className="py-3 text-right">
                          <div className="flex justify-end gap-1.5">
                            {o.status === 'pending' ? (
                              <button
                                type="button"
                                onClick={() => void handleOrderStatus(o.id, 'verified', o.adminNote)}
                                className="cursor-pointer rounded-full border border-sky-400/30 bg-sky-500/15 px-2.5 py-1 text-[11px] font-medium text-sky-200 hover:bg-sky-500/25"
                              >
                                Verify
                              </button>
                            ) : null}
                            {o.status !== 'delivered' && o.status !== 'rejected' ? (
                              <button
                                type="button"
                                onClick={() =>
                                  void handleOrderStatus(o.id, 'delivered', o.adminNote)
                                }
                                className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-emerald-400/30 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-medium text-emerald-200 hover:bg-emerald-500/25"
                              >
                                <CheckCircle2 className="h-3 w-3" />
                                Mark Delivered
                              </button>
                            ) : null}
                            {o.status !== 'rejected' && o.status !== 'delivered' ? (
                              <button
                                type="button"
                                onClick={() => void handleOrderStatus(o.id, 'rejected', o.adminNote)}
                                className="cursor-pointer rounded-full border border-rose-400/30 bg-rose-500/15 px-2.5 py-1 text-[11px] font-medium text-rose-200 hover:bg-rose-500/25"
                              >
                                Reject
                              </button>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </SpecularCard>
        )}
      </div>

      {/* Create / Edit Vehicle Modal */}
      {modalOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <SpecularCard className="w-full max-w-xl max-h-[92vh] overflow-y-auto bg-[#0B0B0F] p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-white">
                {form.id ? 'Edit Donation Vehicle' : 'Add Donation Vehicle'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close modal"
                className="rounded-full p-1.5 text-white/60 hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveVehicle} className="mt-5 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="veh-name" className="block text-xs text-white/70">Vehicle Name *</label>
                  <input
                    id="veh-name"
                    required
                    type="text"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="e.g. Nissan GT-R R35 Nismo"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label htmlFor="veh-spawn" className="block text-xs text-white/70">FiveM Spawn Code *</label>
                  <input
                    id="veh-spawn"
                    required
                    type="text"
                    value={form.spawnCode}
                    onChange={(e) => setForm({ ...form, spawnCode: e.target.value })}
                    placeholder="e.g. gtr35nismo"
                    className={cn(inputCls, 'font-mono')}
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="veh-cat" className="block text-xs text-white/70">Category</label>
                  <select
                    id="veh-cat"
                    value={form.category}
                    onChange={(e) =>
                      setForm({ ...form, category: e.target.value as DonationVehicle['category'] })
                    }
                    className={inputCls}
                  >
                    <option value="super">Super</option>
                    <option value="sports">Sports</option>
                    <option value="jdm">JDM</option>
                    <option value="suv">SUV</option>
                    <option value="sedan">Sedan</option>
                    <option value="motorcycle">Motorcycle</option>
                    <option value="exclusive">Exclusive</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="veh-price" className="block text-xs text-white/70">Donation Price (IDR) *</label>
                  <input
                    id="veh-price"
                    required
                    type="number"
                    min={0}
                    step={5000}
                    value={form.priceIdr}
                    onChange={(e) => setForm({ ...form, priceIdr: Number(e.target.value) })}
                    className={cn(inputCls, 'font-mono')}
                  />
                </div>
                <div>
                  <label htmlFor="veh-stock" className="block text-xs text-white/70">Stock (empty = unlimited)</label>
                  <input
                    id="veh-stock"
                    type="number"
                    min={0}
                    value={form.stock}
                    onChange={(e) => setForm({ ...form, stock: e.target.value })}
                    placeholder="Unlimited"
                    className={cn(inputCls, 'font-mono')}
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="veh-speed" className="block text-xs text-white/70">Top Speed (Optional)</label>
                  <input
                    id="veh-speed"
                    type="text"
                    value={form.topSpeed}
                    onChange={(e) => setForm({ ...form, topSpeed: e.target.value })}
                    placeholder="e.g. 280 km/h"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label htmlFor="veh-seats" className="block text-xs text-white/70">Seat Count</label>
                  <input
                    id="veh-seats"
                    type="text"
                    value={form.seats}
                    onChange={(e) => setForm({ ...form, seats: e.target.value })}
                    placeholder="2"
                    className={inputCls}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="veh-image" className="block text-xs text-white/70">Vehicle Image (URL or Upload)</label>
                <div className="mt-1.5 flex gap-2">
                  <input
                    id="veh-image"
                    type="text"
                    value={form.imageUrl}
                    onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
                    placeholder="https://... or upload image"
                    className="flex-1 rounded-xl border border-white/12 bg-[#141414] px-3.5 py-2 text-sm text-white placeholder:text-white/35 focus:border-violet-400/60 focus:outline-none"
                  />
                  <label className="glass-action cursor-pointer px-3.5 py-2 text-xs">
                    <span className="relative z-10 inline-flex items-center gap-1.5">
                      <Upload className="h-3.5 w-3.5" />
                      {uploadingImage ? '...' : 'Upload'}
                    </span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="sr-only"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleUploadVehicleImage(f);
                      }}
                    />
                  </label>
                </div>
              </div>

              <div>
                <label htmlFor="veh-desc" className="block text-xs text-white/70">Short Description</label>
                <textarea
                  id="veh-desc"
                  rows={3}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Describe handling feel, custom tuning, or package notes..."
                  className={inputCls}
                />
              </div>

              <div className="flex flex-wrap gap-5 pt-1 text-xs text-white/80">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={form.isFeatured}
                    onChange={(e) => setForm({ ...form, isFeatured: e.target.checked })}
                    className="h-4 w-4 accent-violet-500"
                  />
                  Show on Landing Page (Featured)
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={form.isActive}
                    onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                    className="h-4 w-4 accent-violet-500"
                  />
                  Visible in Public Catalog
                </label>
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <GlassButton type="button" onClick={() => setModalOpen(false)}>
                  Cancel
                </GlassButton>
                <LiquidButton type="submit" disabled={saving}>
                  {saving ? 'Saving...' : 'Save Vehicle'}
                </LiquidButton>
              </div>
            </form>
          </SpecularCard>
        </div>
      ) : null}
    </PanelLayout>
  );
}
