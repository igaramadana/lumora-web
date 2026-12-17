import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Car,
  Search,
  Upload,
  CheckCircle2,
  PackageSearch,
  X,
  Copy,
  Building2,
} from 'lucide-react';
import { PublicLayout } from '../components/layout/PublicLayout';
import {
  EmptyState,
  GlassButton,
  LiquidButton,
  SpecularCard,
  StatusBadge,
} from '../components/ui/Primitives';
import { usePublicStore } from '../stores/usePublicStore';
import { useToastStore } from '../stores/useToastStore';
import { apiRequest } from '../lib/api';
import { formatDateTime, formatIdr, VEHICLE_CATEGORY_LABELS } from '../lib/format';
import { gsap, ScrollTrigger, useGSAP } from '../lib/gsap';
import { cn } from '../lib/cn';
import type { DonationVehicle } from '../types/lumora';

const CATEGORIES = ['all', 'super', 'sports', 'jdm', 'suv', 'sedan', 'motorcycle', 'exclusive'];

export function DonationPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { vehicles, paymentInfo, loadingVehicles, fetchVehicles, fetchLanding, cms } =
    usePublicStore();
  const pushToast = useToastStore((s) => s.push);
  const pageRef = useRef<HTMLDivElement>(null);

  const [category, setCategory] = useState('all');
  const [search, setSearch] = useState('');
  const [selectedVehicle, setSelectedVehicle] = useState<DonationVehicle | null>(null);

  // Order form state
  const [buyerName, setBuyerName] = useState('');
  const [citizenid, setCitizenid] = useState('');
  const [buyerDiscord, setBuyerDiscord] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('Manual Transfer / QRIS');
  const [buyerNote, setBuyerNote] = useState('');
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [createdOrderCode, setCreatedOrderCode] = useState<string | null>(null);

  // Order tracker state
  const [trackCode, setTrackCode] = useState('');
  const [tracking, setTracking] = useState(false);
  const [trackedOrder, setTrackedOrder] = useState<{
    orderCode: string;
    vehicleName: string;
    spawnCode: string;
    buyerName: string;
    citizenid: string;
    amountIdr: number;
    status: 'pending' | 'verified' | 'delivered' | 'rejected';
    adminNote: string | null;
    createdAt: string;
  } | null>(null);

  useEffect(() => {
    if (!cms) void fetchLanding();
  }, [cms, fetchLanding]);

  useEffect(() => {
    void fetchVehicles(category, search);
  }, [category, search, fetchVehicles]);

  useEffect(() => {
    const vehParam = Number(searchParams.get('vehicle'));
    if (vehParam && vehicles.length > 0 && !selectedVehicle) {
      const found = vehicles.find((v) => v.id === vehParam);
      if (found) setSelectedVehicle(found);
    }
  }, [searchParams, vehicles, selectedVehicle]);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        const cards = gsap.utils.toArray<HTMLElement>('.catalog-vehicle-card');
        if (cards.length > 0) {
          gsap.set(cards, { autoAlpha: 0, y: 28, scale: 0.985 });
          ScrollTrigger.batch(cards, {
            interval: 0.08,
            batchMax: 6,
            start: 'top 90%',
            once: true,
            onEnter: (batch) =>
              gsap.to(batch, {
                autoAlpha: 1,
                y: 0,
                scale: 1,
                duration: 0.65,
                stagger: 0.07,
                ease: 'power3.out',
                overwrite: true,
                clearProps: 'transform,opacity,visibility',
              }),
          });
          ScrollTrigger.refresh();
        }
      });
      return () => mm.revert();
    },
    { scope: pageRef, dependencies: [vehicles.length, category], revertOnUpdate: true }
  );

  const closeModal = () => {
    setSelectedVehicle(null);
    setCreatedOrderCode(null);
    setProofFile(null);
    setBuyerNote('');
    if (searchParams.has('vehicle')) {
      searchParams.delete('vehicle');
      setSearchParams(searchParams, { replace: true });
    }
  };

  const handleSubmitOrder = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedVehicle) return;
    setSubmitting(true);
    try {
      const form = new FormData();
      form.append('vehicleId', String(selectedVehicle.id));
      form.append('buyerName', buyerName.trim());
      form.append('citizenid', citizenid.trim());
      form.append('buyerDiscord', buyerDiscord.trim());
      form.append('paymentMethod', paymentMethod);
      if (buyerNote.trim()) form.append('buyerNote', buyerNote.trim());
      if (proofFile) form.append('proof', proofFile);

      const res = await apiRequest<{ order: { orderCode: string } }>('/api/public/orders', {
        method: 'POST',
        body: form,
      });

      setCreatedOrderCode(res.order.orderCode);
      pushToast({
        tone: 'success',
        title: 'Donation order submitted',
        description: `Order code ${res.order.orderCode} is awaiting Superadmin verification.`,
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Failed to submit order',
        description: (err as Error).message,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleTrackOrder = async (e: FormEvent) => {
    e.preventDefault();
    if (!trackCode.trim()) return;
    setTracking(true);
    setTrackedOrder(null);
    try {
      const res = await apiRequest<{ order: NonNullable<typeof trackedOrder> }>(
        `/api/public/orders/track/${encodeURIComponent(trackCode.trim())}`
      );
      setTrackedOrder(res.order);
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Order not found',
        description: (err as Error).message,
      });
    } finally {
      setTracking(false);
    }
  };

  return (
    <PublicLayout>
      <div ref={pageRef}>
        <section className="py-14 lg:py-20">
          <div className="container-wrap">
            <div className="flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
              <div className="max-w-2xl">
                <span className="font-mono text-xs font-medium text-violet-300">
                  Lumora Roleplay · Vehicle Donation
                </span>
                <h1 className="mt-2 text-3xl font-bold tracking-[-0.02em] text-white sm:text-4xl lg:text-[44px]">
                  Vehicle Donation Catalog
                </h1>
                <p className="mt-3 text-base text-white/70">
                  Donations are currently processed via manual bank transfer or QRIS with direct Superadmin verification. Save your order code to track delivery to your garage.
                </p>
              </div>

              {/* Order Tracker */}
              <SpecularCard className="w-full max-w-md p-4">
                <form onSubmit={handleTrackOrder} className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <PackageSearch className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-white/45" />
                    <input
                      type="text"
                      value={trackCode}
                      onChange={(e) => setTrackCode(e.target.value)}
                      placeholder="Track order code (e.g. LMR-...)"
                      aria-label="Track donation order code"
                      className="w-full rounded-xl border border-white/12 bg-[#0B0B0F] py-2 pr-3 pl-9 font-mono text-xs text-white placeholder:text-white/40 focus:border-violet-400/60 focus:outline-none"
                    />
                  </div>
                  <GlassButton type="submit" disabled={tracking} className="px-4 py-2 text-xs">
                    {tracking ? 'Searching...' : 'Track'}
                  </GlassButton>
                </form>

                {trackedOrder ? (
                  <div className="mt-3 rounded-xl border border-white/10 bg-[#0B0B0F] p-3 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-violet-300">
                        {trackedOrder.orderCode}
                      </span>
                      <StatusBadge status={trackedOrder.status} />
                    </div>
                    <p className="mt-1.5 font-medium text-white">
                      {trackedOrder.vehicleName} · {formatIdr(trackedOrder.amountIdr)}
                    </p>
                    <p className="mt-0.5 text-white/60">
                      {trackedOrder.buyerName} ({trackedOrder.citizenid}) · {formatDateTime(trackedOrder.createdAt)}
                    </p>
                    {trackedOrder.adminNote ? (
                      <p className="mt-2 rounded-lg bg-white/5 px-2.5 py-1.5 text-white/80">
                        Admin Note: {trackedOrder.adminNote}
                      </p>
                    ) : null}
                  </div>
                ) : null}
              </SpecularCard>
            </div>

            {/* Payment Info Banner */}
            {paymentInfo ? (
              <div className="mt-8 grid gap-4 rounded-2xl border border-white/10 bg-[#0F0F0F] p-5 md:grid-cols-3">
                <div className="flex items-start gap-3">
                  <Building2 className="mt-0.5 h-5 w-5 shrink-0 text-violet-300" />
                  <div>
                    <p className="text-xs font-medium text-white/55">Transfer Account / Channel</p>
                    <p className="mt-0.5 text-sm font-semibold text-white">{paymentInfo.bankName}</p>
                    <p className="font-mono text-xs text-violet-200">{paymentInfo.accountNumber}</p>
                    <p className="text-xs text-white/60">Account Name: {paymentInfo.accountHolder}</p>
                  </div>
                </div>
                <div>
                  <p className="text-xs font-medium text-white/55">Payment Confirmation</p>
                  <p className="mt-1 text-xs leading-relaxed text-white/75">{paymentInfo.qrisNote}</p>
                </div>
                <div>
                  <p className="text-xs font-medium text-white/55">Vehicle Delivery</p>
                  <p className="mt-1 text-xs leading-relaxed text-white/75">
                    {paymentInfo.deliveryNote}
                  </p>
                </div>
              </div>
            ) : null}

            {/* Filters */}
            <div className="mt-8 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                {CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={cn(
                      'cursor-pointer rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors',
                      category === cat
                        ? 'border-violet-400/45 bg-violet-500/20 text-white'
                        : 'border-white/10 bg-[#141414] text-white/70 hover:border-white/20 hover:text-white'
                    )}
                  >
                    {VEHICLE_CATEGORY_LABELS[cat]}
                  </button>
                ))}
              </div>

              <div className="relative w-full lg:w-72">
                <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-white/45" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search vehicle or spawn code..."
                  aria-label="Search donation vehicles"
                  className="w-full rounded-full border border-white/12 bg-[#141414] py-2 pr-4 pl-10 text-sm text-white placeholder:text-white/40 focus:border-violet-400/60 focus:outline-none"
                />
              </div>
            </div>

            {/* Vehicle Grid */}
            <div className="mt-8">
              {loadingVehicles ? (
                <div
                  className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3"
                  role="status"
                  aria-label="Loading vehicle catalog"
                >
                  {[1, 2, 3].map((n) => (
                    <div
                      key={n}
                      className="h-80 animate-pulse motion-reduce:animate-none rounded-2xl bg-[#141414]"
                    />
                  ))}
                </div>
              ) : vehicles.length === 0 ? (
                <EmptyState
                  icon={<Car className="h-5 w-5" />}
                  title="No vehicles match this filter"
                  description="Try switching categories or add new donation vehicles inside the Superadmin Donation CMS."
                />
              ) : (
                <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                  {vehicles.map((v) => {
                    const soldOut = v.stock !== null && v.stock <= 0;
                    return (
                      <SpecularCard key={v.id} className="catalog-vehicle-card flex flex-col">
                        <div className="relative aspect-[16/10] w-full overflow-hidden border-b border-white/8 bg-[#0F0F0F]">
                          {v.imageUrl ? (
                            <img
                              src={v.imageUrl}
                              alt={v.name}
                              className="h-full w-full object-cover"
                              loading="lazy"
                            />
                          ) : (
                            <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-white/30">
                              <Car className="h-10 w-10" />
                              <span className="font-mono text-xs">{v.spawnCode}</span>
                            </div>
                          )}
                          {v.stock !== null ? (
                            <span className="absolute top-3 right-3 rounded-full border border-white/15 bg-black/75 px-2.5 py-0.5 font-mono text-[11px] text-white">
                              {soldOut ? 'Out of Stock' : `Stock: ${v.stock}`}
                            </span>
                          ) : null}
                        </div>

                        <div className="flex flex-1 flex-col justify-between p-5">
                          <div>
                            <div className="flex items-center justify-between gap-2">
                              <span className="rounded-full border border-white/12 bg-white/6 px-2.5 py-0.5 text-xs font-medium text-white/80">
                                {VEHICLE_CATEGORY_LABELS[v.category] || v.category}
                              </span>
                              <span className="font-mono text-xs text-white/50">{v.spawnCode}</span>
                            </div>

                            <h2 className="mt-3 text-lg font-semibold text-white">{v.name}</h2>
                            {v.description ? (
                              <p className="mt-1.5 text-sm leading-relaxed text-white/64">
                                {v.description}
                              </p>
                            ) : null}

                            {Object.keys(v.specs || {}).length > 0 ? (
                              <div className="mt-3 flex flex-wrap gap-1.5">
                                {Object.entries(v.specs).map(([k, val]) => (
                                  <span
                                    key={k}
                                    className="rounded-lg border border-white/8 bg-[#0B0B0F] px-2 py-1 font-mono text-[11px] text-white/75"
                                  >
                                    {k}: {val}
                                  </span>
                                ))}
                              </div>
                            ) : null}
                          </div>

                          <div className="mt-5 flex items-center justify-between gap-3 border-t border-white/8 pt-4">
                            <span className="font-mono text-lg font-semibold tabular-nums text-violet-300">
                              {formatIdr(v.priceIdr)}
                            </span>
                            <LiquidButton
                              type="button"
                              disabled={soldOut}
                              onClick={() => setSelectedVehicle(v)}
                              className="px-4 py-2 text-xs"
                            >
                              {soldOut ? 'Sold Out' : 'Order Vehicle'}
                            </LiquidButton>
                          </div>
                        </div>
                      </SpecularCard>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Manual Transfer Checkout Modal */}
        {selectedVehicle ? (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
            aria-labelledby="order-modal-title"
          >
            <SpecularCard className="w-full max-w-lg max-h-[92vh] overflow-y-auto bg-[#0B0B0F] p-6">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="font-mono text-xs text-violet-300">
                    {selectedVehicle.spawnCode} · {formatIdr(selectedVehicle.priceIdr)}
                  </p>
                  <h2 id="order-modal-title" className="mt-1 text-xl font-semibold text-white">
                    Order {selectedVehicle.name}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={closeModal}
                  aria-label="Close order form"
                  className="rounded-full p-1.5 text-white/60 hover:bg-white/10 hover:text-white"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {createdOrderCode ? (
                <div className="mt-6 rounded-2xl border border-emerald-400/25 bg-emerald-500/10 p-5 text-center">
                  <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-400" />
                  <h3 className="mt-3 text-lg font-semibold text-white">
                    Order Submitted Successfully
                  </h3>
                  <p className="mt-1 text-sm text-white/75">
                    Save this order code to track Superadmin verification and vehicle delivery:
                  </p>
                  <div className="mt-4 flex items-center justify-center gap-2">
                    <code className="rounded-xl border border-white/15 bg-black/60 px-4 py-2 font-mono text-base font-semibold text-violet-200">
                      {createdOrderCode}
                    </code>
                    <GlassButton
                      type="button"
                      className="px-3 py-2 text-xs"
                      onClick={() => {
                        void navigator.clipboard.writeText(createdOrderCode);
                        pushToast({ tone: 'info', title: 'Order code copied' });
                      }}
                    >
                      <Copy className="h-4 w-4" />
                    </GlassButton>
                  </div>
                  <div className="mt-6">
                    <LiquidButton type="button" onClick={closeModal} className="w-full">
                      Back to Catalog
                    </LiquidButton>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSubmitOrder} className="mt-5 space-y-4">
                  {paymentInfo ? (
                    <div className="rounded-xl border border-white/10 bg-[#141414] p-3.5 text-xs">
                      <p className="font-semibold text-white">
                        {paymentInfo.bankName} ({paymentInfo.accountNumber})
                      </p>
                      <p className="mt-0.5 text-white/65">Account Holder: {paymentInfo.accountHolder}</p>
                    </div>
                  ) : null}

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="order-buyer-name" className="block text-xs font-medium text-white/75">
                        In-Game Character Name *
                      </label>
                      <input
                        id="order-buyer-name"
                        required
                        type="text"
                        value={buyerName}
                        onChange={(e) => setBuyerName(e.target.value)}
                        placeholder="e.g. Alex Carter"
                        className="mt-1.5 w-full rounded-xl border border-white/12 bg-[#141414] px-3.5 py-2.5 text-sm text-white placeholder:text-white/35 focus:border-violet-400/60 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="order-citizenid" className="block text-xs font-medium text-white/75">
                        Character CitizenID *
                      </label>
                      <input
                        id="order-citizenid"
                        required
                        type="text"
                        value={citizenid}
                        onChange={(e) => setCitizenid(e.target.value)}
                        placeholder="e.g. ABC12345"
                        className="mt-1.5 w-full rounded-xl border border-white/12 bg-[#141414] px-3.5 py-2.5 font-mono text-sm text-white placeholder:text-white/35 focus:border-violet-400/60 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="order-discord" className="block text-xs font-medium text-white/75">
                        Discord Username / ID *
                      </label>
                      <input
                        id="order-discord"
                        required
                        type="text"
                        value={buyerDiscord}
                        onChange={(e) => setBuyerDiscord(e.target.value)}
                        placeholder="e.g. alexcarter / 123456..."
                        className="mt-1.5 w-full rounded-xl border border-white/12 bg-[#141414] px-3.5 py-2.5 text-sm text-white placeholder:text-white/35 focus:border-violet-400/60 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="order-payment-method" className="block text-xs font-medium text-white/75">
                        Manual Transfer Method
                      </label>
                      <select
                        id="order-payment-method"
                        value={paymentMethod}
                        onChange={(e) => setPaymentMethod(e.target.value)}
                        className="mt-1.5 w-full rounded-xl border border-white/12 bg-[#141414] px-3.5 py-2.5 text-sm text-white focus:border-violet-400/60 focus:outline-none"
                      >
                        <option value="Manual Transfer / QRIS">QRIS / Bank Transfer</option>
                        <option value="Bank Transfer">Bank Transfer</option>
                        <option value="E-Wallet">E-Wallet</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-white/75">
                      Upload Payment Receipt (PNG/JPG/WEBP, max 5MB)
                    </label>
                    <label className="mt-1.5 flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-white/20 bg-[#141414] px-4 py-4 text-xs text-white/75 hover:border-violet-400/50">
                      <Upload className="h-4 w-4 text-violet-300" />
                      <span>{proofFile ? proofFile.name : 'Choose receipt image (optional)'}</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="sr-only"
                        onChange={(e) => setProofFile(e.target.files?.[0] || null)}
                      />
                    </label>
                  </div>

                  <div>
                    <label htmlFor="order-buyer-note" className="block text-xs font-medium text-white/75">
                      Additional Note (Optional)
                    </label>
                    <textarea
                      id="order-buyer-note"
                      rows={2}
                      value={buyerNote}
                      onChange={(e) => setBuyerNote(e.target.value)}
                      placeholder="e.g. Preferred color or usual online hours"
                      className="mt-1.5 w-full rounded-xl border border-white/12 bg-[#141414] px-3.5 py-2.5 text-sm text-white placeholder:text-white/35 focus:border-violet-400/60 focus:outline-none"
                    />
                  </div>

                  <div className="flex items-center justify-end gap-3 pt-2">
                    <GlassButton type="button" onClick={closeModal}>
                      Cancel
                    </GlassButton>
                    <LiquidButton type="submit" disabled={submitting}>
                      {submitting ? 'Submitting...' : 'Submit Donation Order'}
                    </LiquidButton>
                  </div>
                </form>
              )}
            </SpecularCard>
          </div>
        ) : null}
      </div>
    </PublicLayout>
  );
}
