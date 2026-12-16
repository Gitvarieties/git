import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  FileText,
  Landmark,
  MapPin,
  Minus,
  Phone,
  Plus,
  ShoppingBag,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { formatNaira } from '../data/initialProducts';
import { submitCustomerOrder, type StoreUser } from '../lib/storeService';
import {
  broadcastNewOrderEvent,
  sendOrderConfirmationEmails,
} from '../lib/orderNotifications';
import {
  DEFAULT_STORE_SETTINGS,
  type CartItem,
  type DeliveryLocation,
  type Order,
  type StoreSettings,
  type UserProfile,
} from '../types';

interface CartDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  items: CartItem[];
  onUpdateQty: (productId: string, delta: number) => void;
  onRemoveItem: (productId: string) => void;
  onClearCart: () => void;
  onOrderCreated?: (order: Order) => void;
  user: StoreUser | null;
  userProfile?: UserProfile | null;
  onRequireLoginForCheckout: (message: string) => void;
  defaultCustomerName?: string;
  storeSettings?: StoreSettings;
}

type DrawerStep = 'cart' | 'checkout' | 'confirmed';

async function compressReceiptFile(file: File): Promise<{
  dataUrl: string;
  fileName: string;
}> {
  if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
    if (file.size > 480 * 1024) {
      throw new Error(
        'PDF receipt must be under 480 KB. Please upload a screenshot photo or smaller PDF.'
      );
    }
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result ?? ''));
      reader.onerror = () => reject(new Error('Failed to read PDF file.'));
      reader.readAsDataURL(file);
    });
    return { dataUrl, fileName: file.name };
  }

  if (!file.type.startsWith('image/')) {
    throw new Error('Please upload an image (JPG/PNG) or PDF receipt.');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Failed to read receipt image.'));
    reader.readAsDataURL(file);
  });

  const compressedUrl = await new Promise<string>((resolve) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 960;
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        if (width >= height) {
          height = Math.round((height * maxDim) / width);
          width = maxDim;
        } else {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(rawDataUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      resolve(canvas.toDataURL('image/jpeg', 0.72));
    };
    img.onerror = () => resolve(rawDataUrl);
    img.src = rawDataUrl;
  });

  if (compressedUrl.length > 740000) {
    throw new Error('Receipt image is still too large. Please try a smaller screenshot.');
  }

  return { dataUrl: compressedUrl, fileName: file.name };
}

export function CartDrawer({
  isOpen,
  onClose,
  items,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
  onOrderCreated,
  user,
  userProfile = null,
  onRequireLoginForCheckout,
  defaultCustomerName = '',
  storeSettings = DEFAULT_STORE_SETTINGS,
}: CartDrawerProps) {
  const deliveryLocations =
    storeSettings.deliveryLocations.length > 0
      ? storeSettings.deliveryLocations
      : DEFAULT_STORE_SETTINGS.deliveryLocations;

  const resolvedProfileName =
    userProfile?.name?.trim() || user?.displayName?.trim() || defaultCustomerName;
  const resolvedProfilePhone =
    userProfile?.phone?.trim() || user?.phone?.trim() || '';
  const resolvedUserEmail = user?.email?.trim().toLowerCase() || '';

  const [step, setStep] = useState<DrawerStep>('cart');
  const [customerName, setCustomerName] = useState(resolvedProfileName);
  const [customerPhone, setCustomerPhone] = useState(resolvedProfilePhone);
  const [deliveryLocation, setDeliveryLocation] = useState<DeliveryLocation>(
    deliveryLocations[0].location
  );
  const [stateName, setStateName] = useState(deliveryLocations[0].defaultState);
  const [cityName, setCityName] = useState(deliveryLocations[0].defaultState);
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [deliveryNote, setDeliveryNote] = useState('');
  const [receiptDataUrl, setReceiptDataUrl] = useState('');
  const [receiptFileName, setReceiptFileName] = useState('');
  const [receiptProcessing, setReceiptProcessing] = useState(false);
  const [hasConfirmedTransfer, setHasConfirmedTransfer] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);
  const [copiedAcct, setCopiedAcct] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (resolvedProfileName) {
      setCustomerName((prev) => prev || resolvedProfileName);
    }
    if (resolvedProfilePhone) {
      setCustomerPhone((prev) => prev || resolvedProfilePhone);
    }
  }, [resolvedProfileName, resolvedProfilePhone]);

  useEffect(() => {
    if (!user && step === 'checkout') {
      setStep('cart');
    }
  }, [user, step]);

  if (!isOpen) return null;

  const subtotalNgn = items.reduce(
    (sum, item) => sum + item.product.priceNgn * item.quantity,
    0
  );
  const selectedLocationMeta =
    deliveryLocations.find((z) => z.location === deliveryLocation) ??
    deliveryLocations[0];
  const resolvedLocation = selectedLocationMeta.location;
  const deliveryFeeNgn = items.length > 0 ? selectedLocationMeta.feeNgn : 0;
  const totalNgn = subtotalNgn + deliveryFeeNgn;

  const handleCopyAccount = () => {
    try {
      void navigator.clipboard?.writeText(storeSettings.accountNumber);
      setCopiedAcct(true);
      window.setTimeout(() => setCopiedAcct(false), 1800);
    } catch {
      // Ignore clipboard issues
    }
  };

  const handleLocationChange = (loc: DeliveryLocation) => {
    setDeliveryLocation(loc);
    const meta = deliveryLocations.find((z) => z.location === loc);
    if (meta) {
      setStateName(meta.defaultState);
      setCityName((prev) =>
        !prev || prev === stateName ? meta.defaultState : prev
      );
    }
  };

  const handleReceiptSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMessage(null);
    setReceiptProcessing(true);
    try {
      const processed = await compressReceiptFile(file);
      setReceiptDataUrl(processed.dataUrl);
      setReceiptFileName(processed.fileName);
    } catch (err) {
      setReceiptDataUrl('');
      setReceiptFileName('');
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to read uploaded receipt.'
      );
    } finally {
      setReceiptProcessing(false);
    }
  };

  const handleClose = () => {
    if (step === 'confirmed') {
      setStep('cart');
      setConfirmedOrder(null);
    }
    setErrorMessage(null);
    onClose();
  };

  const handleProceedToCheckout = () => {
    if (!user || !resolvedUserEmail) {
      const msg = 'Please login or create account to place your order';
      setErrorMessage(msg);
      onRequireLoginForCheckout(msg);
      return;
    }
    setErrorMessage(null);
    if (resolvedProfileName && !customerName.trim()) {
      setCustomerName(resolvedProfileName);
    }
    if (resolvedProfilePhone && !customerPhone.trim()) {
      setCustomerPhone(resolvedProfilePhone);
    }
    setStep('checkout');
  };

  const handleCheckoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!user || !resolvedUserEmail) {
      const msg = 'Please login or create account to place your order';
      setErrorMessage(msg);
      onRequireLoginForCheckout(msg);
      return;
    }
    if (items.length === 0) {
      setErrorMessage('Your cart is empty.');
      return;
    }
    if (!receiptDataUrl || !receiptFileName) {
      setErrorMessage('Please upload your payment receipt image or PDF before placing your order.');
      return;
    }
    if (!hasConfirmedTransfer) {
      setErrorMessage('Please tick the "I have sent the money" checkbox.');
      return;
    }

    setSubmitting(true);
    try {
      const order = await submitCustomerOrder({
        customerName: customerName.trim() || resolvedProfileName,
        customerEmail: resolvedUserEmail,
        customerPhone,
        state: stateName,
        city: cityName.trim() || stateName,
        deliveryAddress,
        deliveryLocation: resolvedLocation,
        deliveryNote,
        items: items.map((i) => ({
          name: i.product.name,
          price: Math.max(1, Math.round(i.product.priceNgn)),
          quantity: i.quantity,
          size: (i as { size?: string | null }).size ?? null,
          color: (i as { color?: string | null }).color ?? null,
        })),
        subtotalNgn,
        deliveryFeeNgn,
        receiptDataUrl,
        receiptFileName,
        hasConfirmedTransfer,
      });
      const emailResult = await sendOrderConfirmationEmails({
        ...order,
        customerEmail: (order.customerEmail || resolvedUserEmail).trim(),
      });
      if (!emailResult.ok) {
        console.error('[send-order-email] checkout email delivery failed:', emailResult);
      }
      setConfirmedOrder(order);
      setStep('confirmed');
      onClearCart();
      onOrderCreated?.(order);
      broadcastNewOrderEvent(order);
      setCustomerName(resolvedProfileName);
      setCustomerPhone(resolvedProfilePhone);
      setDeliveryAddress('');
      setDeliveryNote('');
      setReceiptDataUrl('');
      setReceiptFileName('');
      setHasConfirmedTransfer(false);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Could not submit order. Please check your details and try again.';
      if (/login or create account/i.test(msg)) {
        onRequireLoginForCheckout(msg);
        return;
      }
      setErrorMessage(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-x-0 top-0 bottom-16 z-40 flex justify-end bg-[#1E122B]/55 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Shopping Bag, Checkout and Payment"
    >
      <div className="w-full max-w-md bg-white h-full flex flex-col shadow-2xl border-l border-[#E8DFF0]">
        {/* Drawer Header */}
        <div className="px-6 py-4 border-b border-[#E8DFF0] flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            {step === 'checkout' && (
              <button
                type="button"
                onClick={() => {
                  setStep('cart');
                  setErrorMessage(null);
                }}
                className="w-9 h-9 rounded-lg border border-[#E8DFF0] inline-flex items-center justify-center text-[#1E122B] hover:bg-[#F4EFF8] cursor-pointer"
                aria-label="Back to cart"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <h2 className="font-display text-xl font-semibold text-[#1E122B]">
              {step === 'cart'
                ? 'Your Shopping Bag'
                : step === 'checkout'
                ? 'Checkout & Payment'
                : 'Order Confirmed'}
            </h2>
          </div>

          <button
            type="button"
            onClick={handleClose}
            className="w-10 h-10 rounded-lg border border-[#E8DFF0] inline-flex items-center justify-center text-[#1E122B] hover:bg-[#F4EFF8] cursor-pointer"
            aria-label="Close cart drawer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Drawer Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {step === 'confirmed' && confirmedOrder ? (
            <div className="py-4 space-y-5">
              <div className="p-5 rounded-xl bg-[#F4EFF8] border border-[#E2D6EE] text-center">
                <CheckCircle2 className="w-10 h-10 text-[#5B21B6] mx-auto mb-2.5" />
                <p className="text-xs uppercase tracking-wider text-[#9A6E15] font-semibold">
                  Order Reference
                </p>
                <h3 className="font-display text-2xl font-bold text-[#1E122B] mt-1 tabular-nums">
                  {confirmedOrder.orderNumber}
                </h3>
                <p className="text-sm font-semibold text-[#5B21B6] mt-2">
                  Receipt Uploaded - Waiting for Admin Confirmation
                </p>
                <p className="inline-block mt-2 px-3 py-1 rounded-full bg-[#FFFBEB] border border-[#F3DC96] text-xs font-semibold text-[#7C560A]">
                  Order Status: {confirmedOrder.status}
                </p>
              </div>

              <div className="border border-[#E8DFF0] rounded-xl p-4 space-y-2.5 text-sm">
                <div className="flex justify-between gap-2">
                  <span className="text-[#6B5B7E]">Customer</span>
                  <span className="font-medium text-[#1E122B] text-right">
                    {confirmedOrder.customerName}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#6B5B7E]">Phone</span>
                  <span className="font-medium text-[#1E122B] tabular-nums">
                    {confirmedOrder.customerPhone}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#6B5B7E]">State</span>
                  <span className="font-medium text-[#1E122B]">
                    {confirmedOrder.state}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#6B5B7E]">Delivery Location</span>
                  <span className="font-medium text-[#1E122B] text-right max-w-[60%]">
                    {confirmedOrder.deliveryLocation}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#6B5B7E]">Delivery Address</span>
                  <span className="font-medium text-[#1E122B] text-right max-w-[60%]">
                    {confirmedOrder.deliveryAddress}
                  </span>
                </div>
                <div className="pt-2 border-t border-[#E8DFF0] flex justify-between text-xs text-[#57486B]">
                  <span>Subtotal + Delivery Fee</span>
                  <span className="tabular-nums">
                    {formatNaira(confirmedOrder.subtotalNgn)} +{' '}
                    {confirmedOrder.deliveryFeeNgn === 0
                      ? 'FREE'
                      : formatNaira(confirmedOrder.deliveryFeeNgn)}
                  </span>
                </div>
                <div className="flex justify-between font-bold text-[#1E122B]">
                  <span>Total Paid</span>
                  <span className="tabular-nums text-[#5B21B6]">
                    {formatNaira(confirmedOrder.totalNgn)}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={handleClose}
                className="w-full h-11 px-4 rounded-lg bg-[#5B21B6] text-white text-sm font-semibold hover:bg-[#4C1D95] transition-colors cursor-pointer"
              >
                Continue Shopping
              </button>
            </div>
          ) : items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-12">
              <div className="w-14 h-14 rounded-full bg-[#F4EFF8] flex items-center justify-center mb-4">
                <ShoppingBag className="w-6 h-6 text-[#5B21B6]" />
              </div>
              <h3 className="font-display text-xl font-semibold text-[#1E122B] mb-2">
                Your bag is empty
              </h3>
              <p className="text-sm text-[#57486B] max-w-xs mb-6">
                Explore Household Essentials, Fashion, Food Items, Grocery, Toiletries, and more.
              </p>
              <button
                type="button"
                onClick={handleClose}
                className="px-6 py-2.5 bg-[#5B21B6] text-white text-sm font-semibold rounded-lg hover:bg-[#4C1D95] transition-colors cursor-pointer"
              >
                Browse Store
              </button>
            </div>
          ) : step === 'cart' ? (
            <div className="space-y-4">
              {items.map(({ product, quantity }) => (
                <div
                  key={product.id}
                  className="flex gap-3.5 pb-4 border-b border-[#E8DFF0]"
                >
                  <img
                    src={product.imageUrl}
                    alt={product.name}
                    referrerPolicy="no-referrer"
                    className="w-20 h-20 rounded-lg object-cover bg-[#F4EFF8] shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-semibold text-[#1E122B] line-clamp-2">
                        {product.name}
                      </h3>
                      <button
                        type="button"
                        onClick={() => onRemoveItem(product.id)}
                        className="text-[#7D6E8F] hover:text-[#8B1E3F] p-1 cursor-pointer"
                        aria-label={`Remove ${product.name}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    <p className="text-xs text-[#6B5B7E] mt-0.5">{product.category}</p>
                    <div className="mt-2.5 flex items-center justify-between">
                      <div className="inline-flex items-center border border-[#E2D6EE] rounded-lg">
                        <button
                          type="button"
                          onClick={() => onUpdateQty(product.id, -1)}
                          className="w-8 h-8 inline-flex items-center justify-center text-[#1E122B] hover:bg-[#F4EFF8] cursor-pointer"
                          aria-label={`Decrease quantity of ${product.name}`}
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="w-8 text-center text-sm font-medium tabular-nums">
                          {quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => onUpdateQty(product.id, 1)}
                          className="w-8 h-8 inline-flex items-center justify-center text-[#1E122B] hover:bg-[#F4EFF8] cursor-pointer"
                          aria-label={`Increase quantity of ${product.name}`}
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <span className="text-sm font-bold text-[#1E122B] tabular-nums">
                        {formatNaira(product.priceNgn * quantity)}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <form
              id="nationwide-checkout-form"
              onSubmit={handleCheckoutSubmit}
              className="space-y-4"
            >
              {errorMessage && (
                <div
                  role="alert"
                  className="p-3 rounded-lg bg-[#FDF2F4] border border-[#F5C2C7] text-xs text-[#842029]"
                >
                  {errorMessage}
                </div>
              )}

              <div>
                <label
                  htmlFor="checkout-name"
                  className="block text-xs font-semibold text-[#1E122B] mb-1.5"
                >
                  Full Name *
                </label>
                <input
                  id="checkout-name"
                  type="text"
                  required
                  minLength={2}
                  maxLength={100}
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="e.g. Folake Adeyemi"
                  className="w-full h-11 px-3.5 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg focus:outline-none focus:border-[#5B21B6] focus:bg-white"
                />
              </div>

              <div>
                <label
                  htmlFor="checkout-email"
                  className="block text-xs font-semibold text-[#1E122B] mb-1.5"
                >
                  Email Address * (from your account)
                </label>
                <input
                  id="checkout-email"
                  type="email"
                  required
                  readOnly
                  value={resolvedUserEmail}
                  className="w-full h-11 px-3.5 text-sm bg-[#F4EFF8] border border-[#E2D6EE] rounded-lg text-[#57486B] cursor-not-allowed focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="checkout-phone"
                  className="block text-xs font-semibold text-[#1E122B] mb-1.5"
                >
                  Phone Number *
                </label>
                <input
                  id="checkout-phone"
                  type="tel"
                  required
                  minLength={7}
                  maxLength={24}
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="e.g. 09164030736"
                  className="w-full h-11 px-3.5 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg focus:outline-none focus:border-[#5B21B6] focus:bg-white"
                />
              </div>

              <div>
                <label
                  htmlFor="checkout-location"
                  className="block text-xs font-semibold text-[#1E122B] mb-1.5"
                >
                  Delivery Location (Nationwide) *
                </label>
                <select
                  id="checkout-location"
                  value={resolvedLocation}
                  onChange={(e) =>
                    handleLocationChange(e.target.value as DeliveryLocation)
                  }
                  className="w-full h-11 px-3.5 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg focus:outline-none focus:border-[#5B21B6] focus:bg-white"
                >
                  {deliveryLocations.map((item) => (
                    <option key={item.location} value={item.location}>
                      {item.location} —{' '}
                      {item.feeNgn === 0 ? 'FREE' : formatNaira(item.feeNgn)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="checkout-city"
                    className="block text-xs font-semibold text-[#1E122B] mb-1.5"
                  >
                    City / Town *
                  </label>
                  <input
                    id="checkout-city"
                    type="text"
                    required
                    minLength={2}
                    maxLength={80}
                    value={cityName}
                    onChange={(e) => setCityName(e.target.value)}
                    placeholder="e.g. Ikeja, Abuja"
                    className="w-full h-11 px-3.5 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg focus:outline-none focus:border-[#5B21B6] focus:bg-white"
                  />
                </div>

                <div>
                  <label
                    htmlFor="checkout-state"
                    className="block text-xs font-semibold text-[#1E122B] mb-1.5"
                  >
                    State *
                  </label>
                  <input
                    id="checkout-state"
                    type="text"
                    required
                    minLength={2}
                    maxLength={60}
                    value={stateName}
                    onChange={(e) => setStateName(e.target.value)}
                    placeholder="e.g. Lagos, Ogun..."
                    className="w-full h-11 px-3.5 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg focus:outline-none focus:border-[#5B21B6] focus:bg-white"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="checkout-address"
                  className="block text-xs font-semibold text-[#1E122B] mb-1.5"
                >
                  Delivery Address *
                </label>
                <textarea
                  id="checkout-address"
                  required
                  minLength={5}
                  maxLength={250}
                  rows={2}
                  value={deliveryAddress}
                  onChange={(e) => setDeliveryAddress(e.target.value)}
                  placeholder="House number, street name, town / landmark, state"
                  className="w-full p-3.5 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg focus:outline-none focus:border-[#5B21B6] focus:bg-white resize-none"
                />
              </div>

              <div>
                <label
                  htmlFor="checkout-note"
                  className="block text-xs font-semibold text-[#1E122B] mb-1.5"
                >
                  Delivery Note (Optional)
                </label>
                <input
                  id="checkout-note"
                  type="text"
                  maxLength={300}
                  value={deliveryNote}
                  onChange={(e) => setDeliveryNote(e.target.value)}
                  placeholder="e.g. Call on arrival, preferred size or color"
                  className="w-full h-11 px-3.5 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg focus:outline-none focus:border-[#5B21B6] focus:bg-white"
                />
              </div>

              {/* BANK TRANSFER PAYMENT BOX */}
              <div className="p-4 rounded-xl bg-[#FFFBEB] border border-[#F3DC96] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-xs text-[#7C560A] uppercase tracking-wider flex items-center gap-1.5">
                    <Landmark className="w-4 h-4" />
                    <span>{storeSettings.paymentMethod}:</span>
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyAccount}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white border border-[#E6C775] text-xs text-[#7C560A] font-semibold hover:bg-[#FEF3C7] cursor-pointer"
                  >
                    {copiedAcct ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[#15803D]" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy Acct</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="space-y-1 text-xs sm:text-sm text-[#1E122B]">
                  <p>
                    Acct No:{' '}
                    <strong className="text-[#5B21B6] tabular-nums">
                      {storeSettings.accountNumber}
                    </strong>
                  </p>
                  <p>
                    Acct Name: <strong>{storeSettings.accountName}</strong>
                  </p>
                  <p>
                    Bank: <strong>{storeSettings.bankName}</strong>
                  </p>
                  <p className="pt-1 font-semibold text-[#5B21B6]">
                    Amount to Transfer: {formatNaira(totalNgn)}
                  </p>
                </div>

                {/* Upload Payment Receipt Here */}
                <div className="pt-2 border-t border-[#F3DC96] space-y-2">
                  <label
                    htmlFor="receipt-upload"
                    className="block text-xs font-bold text-[#1E122B]"
                  >
                    Upload Payment Receipt Here (Image or PDF) *
                  </label>
                  <input
                    ref={fileInputRef}
                    id="receipt-upload"
                    type="file"
                    accept="image/*,.pdf,application/pdf"
                    onChange={(e) => void handleReceiptSelected(e)}
                    className="hidden"
                  />

                  {!receiptDataUrl ? (
                    <button
                      type="button"
                      disabled={receiptProcessing}
                      onClick={() => fileInputRef.current?.click()}
                      className="w-full py-3 px-4 rounded-lg border-2 border-dashed border-[#C9972C] bg-white hover:bg-[#FEF9E7] text-xs sm:text-sm font-semibold text-[#5B21B6] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      <Upload className="w-4 h-4" />
                      <span>
                        {receiptProcessing
                          ? 'Processing receipt...'
                          : 'Choose Receipt Photo / PDF'}
                      </span>
                    </button>
                  ) : (
                    <div className="p-2.5 rounded-lg bg-white border border-[#E2D6EE] flex items-center gap-3">
                      {receiptDataUrl.startsWith('data:image/') ? (
                        <img
                          src={receiptDataUrl}
                          alt="Uploaded payment receipt preview"
                          className="w-12 h-12 rounded object-cover border border-[#E8DFF0] shrink-0"
                        />
                      ) : (
                        <div className="w-12 h-12 rounded bg-[#F4EFF8] text-[#5B21B6] flex items-center justify-center shrink-0">
                          <FileText className="w-5 h-5" />
                        </div>
                      )}
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-semibold text-[#1E122B] truncate">
                          {receiptFileName}
                        </p>
                        <p className="text-[11px] text-[#15803D] font-medium">
                          Receipt ready for upload
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setReceiptDataUrl('');
                          setReceiptFileName('');
                          if (fileInputRef.current) fileInputRef.current.value = '';
                        }}
                        className="p-1.5 rounded text-[#842029] hover:bg-[#FDF2F4] cursor-pointer"
                        aria-label="Remove uploaded receipt"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>

                {/* Checkbox: I have sent the money */}
                <label className="flex items-center gap-2.5 pt-1 text-xs sm:text-sm font-semibold text-[#1E122B] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={hasConfirmedTransfer}
                    onChange={(e) => setHasConfirmedTransfer(e.target.checked)}
                    className="w-4 h-4 accent-[#5B21B6] rounded"
                  />
                  <span>I have sent the money</span>
                </label>
              </div>

              {/* Shop Address & Store Contact Box */}
              <div className="p-3.5 rounded-lg bg-[#F4EFF8] border border-[#E2D6EE] space-y-2 text-xs text-[#4A3B5C]">
                <div className="flex items-start gap-2">
                  <MapPin className="w-4 h-4 text-[#5B21B6] shrink-0 mt-0.5" />
                  <span>
                    <strong className="text-[#1E122B]">Shop Address:</strong>{' '}
                    {storeSettings.address}
                  </span>
                </div>
                <div className="flex items-start gap-2">
                  <Phone className="w-4 h-4 text-[#5B21B6] shrink-0 mt-0.5" />
                  <span>
                    <strong className="text-[#1E122B]">Call:</strong>{' '}
                    {storeSettings.phones.map((phone, i) => (
                      <React.Fragment key={`${phone}-${i}`}>
                        {i > 0 && ', '}
                        <a href={`tel:${phone}`} className="underline">
                          {phone}
                        </a>
                      </React.Fragment>
                    ))}
                  </span>
                </div>
              </div>
            </form>
          )}
        </div>

        {/* Drawer Footer */}
        {items.length > 0 && step !== 'confirmed' && (
          <div className="px-6 py-5 border-t border-[#E8DFF0] bg-[#FAF8FB] space-y-3">
            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-[#57486B]">
                <span>Subtotal</span>
                <span className="tabular-nums font-medium text-[#1E122B]">
                  {formatNaira(subtotalNgn)}
                </span>
              </div>
              {step === 'checkout' && (
                <div className="flex justify-between text-[#57486B]">
                  <span>Delivery Fee</span>
                  <span className="tabular-nums font-medium text-[#1E122B]">
                    {deliveryFeeNgn === 0 ? 'FREE' : formatNaira(deliveryFeeNgn)}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-base font-bold text-[#1E122B] pt-1.5 border-t border-[#E8DFF0]">
                <span>Total</span>
                <span className="tabular-nums text-[#5B21B6]">
                  {formatNaira(step === 'checkout' ? totalNgn : subtotalNgn)}
                </span>
              </div>
            </div>

            {step === 'cart' && errorMessage && (
              <div
                role="alert"
                className="p-3 rounded-lg bg-[#FDF2F4] border border-[#F5C2C7] text-xs font-semibold text-[#842029]"
              >
                {errorMessage}
              </div>
            )}

            {step === 'cart' ? (
              <button
                type="button"
                onClick={handleProceedToCheckout}
                className="w-full h-11 px-5 bg-[#5B21B6] text-white text-sm font-semibold rounded-lg hover:bg-[#4C1D95] transition-colors cursor-pointer"
              >
                Proceed to Checkout
              </button>
            ) : (
              <button
                type="submit"
                form="nationwide-checkout-form"
                disabled={submitting || receiptProcessing}
                className="w-full h-11 px-5 bg-[#5B21B6] text-white text-sm font-semibold rounded-lg hover:bg-[#4C1D95] disabled:opacity-60 transition-colors cursor-pointer"
              >
                {submitting
                  ? 'Placing Order...'
                  : `Place Order (${formatNaira(totalNgn)})`}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
