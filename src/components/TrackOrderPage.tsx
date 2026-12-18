import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  Loader2,
  PackageCheck,
  Search,
  Truck,
  XCircle,
} from 'lucide-react';
import { formatNaira } from '../data/initialProducts';
import { trackOrderByNumber } from '../lib/storeService';
import {
  DEFAULT_STORE_SETTINGS,
  normalizeOrderPipelineStage,
  type StoreSettings,
  type TrackedOrder,
} from '../types';
import { WhatsAppIcon } from './SocialIcons';

interface TrackOrderPageProps {
  onBackToShop: () => void;
  storeSettings?: StoreSettings;
  initialCode?: string;
}

type PublicTrackStage =
  | 'Awaiting Verification'
  | 'Confirmed'
  | 'Shipped'
  | 'Ready for Pickup'
  | 'Delivered'
  | 'Cancelled';

function resolvePublicTrackStage(rawStatus: string): {
  label: PublicTrackStage;
  subtitle: string;
  stepIndex: number;
} {
  const stage = normalizeOrderPipelineStage(rawStatus);
  switch (stage) {
    case 'Paid':
    case 'Processing':
      return {
        label: 'Confirmed',
        subtitle: 'Your payment is verified and your order is being prepared.',
        stepIndex: 1,
      };
    case 'Shipped':
      return {
        label: 'Shipped',
        subtitle: 'Your order has been dispatched and is on the way.',
        stepIndex: 2,
      };
    case 'Ready for Pickup':
      return {
        label: 'Ready for Pickup',
        subtitle: 'Your order is packed and ready for collection at our store.',
        stepIndex: 2,
      };
    case 'Delivered':
      return {
        label: 'Delivered',
        subtitle: 'Your order has been delivered. Thank you for shopping with us.',
        stepIndex: 3,
      };
    case 'Cancelled':
      return {
        label: 'Cancelled',
        subtitle: 'This order was cancelled or payment was not confirmed.',
        stepIndex: -1,
      };
    default:
      return {
        label: 'Awaiting Verification',
        subtitle: 'We received your order and are verifying your transfer.',
        stepIndex: 0,
      };
  }
}

function getStatusAccent(label: PublicTrackStage): {
  textClass: string;
  Icon: React.ComponentType<{ className?: string }>;
} {
  switch (label) {
    case 'Delivered':
      return { textClass: 'text-[#0F766E]', Icon: CheckCircle2 };
    case 'Shipped':
      return { textClass: 'text-[#5B21B6]', Icon: Truck };
    case 'Ready for Pickup':
      return { textClass: 'text-[#5B21B6]', Icon: PackageCheck };
    case 'Confirmed':
      return { textClass: 'text-[#5B21B6]', Icon: CheckCircle2 };
    case 'Cancelled':
      return { textClass: 'text-[#842029]', Icon: XCircle };
    default:
      return { textClass: 'text-[#9A6E15]', Icon: Clock };
  }
}

export function TrackOrderPage({
  onBackToShop,
  storeSettings = DEFAULT_STORE_SETTINGS,
  initialCode = '',
}: TrackOrderPageProps) {
  const [code, setCode] = useState(initialCode);
  const [loading, setLoading] = useState(false);
  const [trackedOrder, setTrackedOrder] = useState<TrackedOrder | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const didAutoSearchRef = useRef(false);

  const runSearch = async (rawValue: string) => {
    const trimmed = rawValue.trim();
    if (!trimmed) {
      setTrackedOrder(null);
      setNotFound(false);
      setErrorMessage('Please enter your order code from your confirmation email.');
      return;
    }

    setLoading(true);
    setNotFound(false);
    setErrorMessage(null);
    setTrackedOrder(null);

    try {
      const result = await trackOrderByNumber(trimmed);
      if (result.status === 'found') {
        setTrackedOrder(result.order);
      } else if (result.status === 'not_found') {
        setNotFound(true);
      } else {
        setErrorMessage(result.message);
      }
    } catch {
      setErrorMessage(
        'Unable to reach the order service right now. Please try again in a moment.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (didAutoSearchRef.current) return;
    const preset = initialCode.trim();
    if (preset) {
      didAutoSearchRef.current = true;
      setCode(preset);
      void runSearch(preset);
    }
  }, [initialCode]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runSearch(code);
  };

  const stageInfo = trackedOrder
    ? resolvePublicTrackStage(String(trackedOrder.status))
    : null;
  const statusAccent = stageInfo ? getStatusAccent(stageInfo.label) : null;
  const itemsSubtotal = trackedOrder
    ? trackedOrder.items.reduce(
        (sum, item) => sum + (item.price ?? item.priceNgn ?? 0) * item.quantity,
        0
      )
    : 0;
  const deliveryFee =
    trackedOrder && trackedOrder.totalNgn > itemsSubtotal && itemsSubtotal > 0
      ? trackedOrder.totalNgn - itemsSubtotal
      : 0;

  const timelineSteps = [
    'Awaiting Verification',
    'Confirmed',
    stageInfo?.label === 'Ready for Pickup' ? 'Ready for Pickup' : 'Shipped',
    'Delivered',
  ];

  const whatsappHelpUrl = trackedOrder
    ? `${storeSettings.whatsappUrl}?text=${encodeURIComponent(
        `Hello ${storeSettings.brandName}, I am checking on my order ${trackedOrder.orderNumber}.`
      )}`
    : `${storeSettings.whatsappUrl}?text=${encodeURIComponent(
        `Hello ${storeSettings.brandName}, I need help tracking my order${
          code.trim() ? ` (${code.trim()})` : ''
        }.`
      )}`;

  return (
    <section className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-16">
      <div className="mb-8">
        <button
          type="button"
          onClick={onBackToShop}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#57486B] hover:text-[#5B21B6] transition-colors cursor-pointer mb-5"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Back to shop</span>
        </button>

        <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#1E122B] tracking-tight text-balance">
          Track Your Order
        </h1>
        <p className="mt-2.5 text-sm sm:text-base text-[#57486B] max-w-2xl leading-relaxed">
          Enter the order code from your confirmation email to check your current
          status and the items in your order.
        </p>
      </div>

      <div className="bg-white border border-[#E8DFF0] rounded-2xl overflow-hidden">
        {/* Search Form */}
        <form
          onSubmit={handleSubmit}
          className="p-5 sm:p-8 flex flex-col sm:flex-row gap-3"
          noValidate
        >
          <label htmlFor="track-order-code" className="sr-only">
            Order code
          </label>
          <div className="relative flex-1">
            <Search
              className="w-4 h-4 text-[#6B5B7E] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="track-order-code"
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="Enter order code e.g. GV-24C5E1"
              autoComplete="off"
              spellCheck={false}
              className="w-full h-12 pl-10 pr-4 text-sm sm:text-base bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg text-[#1E122B] placeholder:text-[#7A6B8D] focus:outline-none focus:border-[#5B21B6] focus:bg-white transition-colors"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="h-12 px-7 rounded-lg bg-[#5B21B6] text-white text-sm sm:text-base font-semibold hover:bg-[#4C1D95] disabled:opacity-60 disabled:cursor-not-allowed transition-colors inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
            <span>{loading ? 'Searching...' : 'Search'}</span>
          </button>
        </form>

        {/* Feedback & Results */}
        <div aria-live="polite">
          {errorMessage && (
            <div
              role="alert"
              className="px-5 sm:px-8 pb-6 sm:pb-8 pt-1 flex items-start gap-2.5 text-sm text-[#842029]"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <p>{errorMessage}</p>
            </div>
          )}

          {notFound && (
            <div
              role="alert"
              className="border-t border-[#E8DFF0] px-5 sm:px-8 py-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#FAF8FB]/60"
            >
              <div className="flex items-start gap-3">
                <AlertCircle
                  className="w-5 h-5 text-[#9A6E15] shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <div>
                  <p className="text-sm sm:text-base font-semibold text-[#1E122B]">
                    Order not found. Check the code from your email.
                  </p>
                  <p className="text-xs sm:text-sm text-[#57486B] mt-1">
                    Make sure there are no missing letters or numbers (for example,
                    GV-24C5E1).
                  </p>
                </div>
              </div>
              <a
                href={whatsappHelpUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 text-sm font-semibold text-[#5B21B6] hover:underline whitespace-nowrap shrink-0"
              >
                <WhatsAppIcon className="w-4 h-4 text-[#15803D]" />
                <span>Ask on WhatsApp</span>
              </a>
            </div>
          )}

          {trackedOrder && stageInfo && statusAccent && (
            <div className="border-t border-[#E8DFF0] divide-y divide-[#E8DFF0]">
              {/* Order Summary Header */}
              <div className="p-5 sm:p-8 flex flex-col sm:flex-row sm:items-start justify-between gap-5">
                <div className="space-y-1">
                  <p className="text-xs font-medium text-[#6B5B7E]">Order number</p>
                  <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#1E122B] tabular-nums">
                    {trackedOrder.orderNumber}
                  </h2>
                  <p className="text-sm text-[#57486B] pt-1">
                    {trackedOrder.customerName}
                    {trackedOrder.createdAt && (
                      <>
                        <span className="mx-2 text-[#C4B5D6]" aria-hidden="true">
                          ·
                        </span>
                        <span className="tabular-nums">
                          {trackedOrder.createdAt.toLocaleString('en-NG', {
                            dateStyle: 'medium',
                            timeStyle: 'short',
                          })}
                        </span>
                      </>
                    )}
                  </p>
                </div>

                <div className="sm:text-right space-y-1">
                  <p className="text-xs font-medium text-[#6B5B7E]">Status</p>
                  <p
                    className={`inline-flex items-center gap-1.5 text-base font-semibold ${statusAccent.textClass}`}
                  >
                    <statusAccent.Icon className="w-4 h-4 shrink-0" />
                    <span>{stageInfo.label}</span>
                  </p>
                  <p className="text-xs sm:text-sm text-[#57486B] max-w-xs sm:ml-auto">
                    {stageInfo.subtitle}
                  </p>
                </div>
              </div>

              {/* 4-Step Progress Tracker */}
              <div className="p-5 sm:p-8 bg-[#FAF8FB]/60">
                {stageInfo.label === 'Cancelled' ? (
                  <p className="text-sm font-medium text-[#842029]">
                    This order is cancelled. If you believe this is a mistake,
                    please reach out on WhatsApp with your transfer receipt.
                  </p>
                ) : (
                  <ol
                    aria-label={`Order progress: ${stageInfo.label}`}
                    className="grid grid-cols-1 sm:grid-cols-4 gap-4 sm:gap-3"
                  >
                    {timelineSteps.map((stepLabel, idx) => {
                      const isCompleted =
                        idx < stageInfo.stepIndex ||
                        (stageInfo.label === 'Delivered' &&
                          idx === stageInfo.stepIndex);
                      const isCurrent =
                        idx === stageInfo.stepIndex &&
                        stageInfo.label !== 'Delivered';

                      return (
                        <li
                          key={stepLabel}
                          className="flex sm:flex-col items-center sm:items-start gap-3 sm:gap-2"
                        >
                          <div className="flex items-center sm:w-full gap-2">
                            <span
                              className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-semibold border shrink-0 tabular-nums ${
                                isCompleted
                                  ? 'bg-[#0F766E] border-[#0F766E] text-white'
                                  : isCurrent
                                  ? 'bg-[#5B21B6] border-[#5B21B6] text-white'
                                  : 'bg-white border-[#D4C3E8] text-[#6B5B7E]'
                              }`}
                            >
                              {isCompleted ? (
                                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                              ) : (
                                idx + 1
                              )}
                            </span>
                            {idx < timelineSteps.length - 1 && (
                              <span
                                aria-hidden="true"
                                className={`hidden sm:block h-px flex-1 ${
                                  idx < stageInfo.stepIndex
                                    ? 'bg-[#0F766E]'
                                    : 'bg-[#E2D6EE]'
                                }`}
                              />
                            )}
                          </div>
                          <span
                            className={`text-sm font-medium ${
                              isCompleted
                                ? 'text-[#0F766E]'
                                : isCurrent
                                ? 'text-[#1E122B] font-semibold'
                                : 'text-[#6B5B7E]'
                            }`}
                          >
                            {stepLabel}
                          </span>
                        </li>
                      );
                    })}
                  </ol>
                )}
              </div>

              {/* Metadata Details */}
              <div className="px-5 sm:px-8 py-5 grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
                <div>
                  <p className="text-xs text-[#6B5B7E]">Customer name</p>
                  <p className="font-medium text-[#1E122B] mt-0.5">
                    {trackedOrder.customerName}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#6B5B7E]">Order date</p>
                  <p className="font-medium text-[#1E122B] mt-0.5 tabular-nums">
                    {trackedOrder.createdAt
                      ? trackedOrder.createdAt.toLocaleDateString('en-NG', {
                          dateStyle: 'long',
                        })
                      : 'Recorded'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#6B5B7E]">Total amount</p>
                  <p className="font-semibold text-[#5B21B6] mt-0.5 tabular-nums">
                    {formatNaira(trackedOrder.totalNgn)}
                  </p>
                </div>
              </div>

              {/* Items Ordered */}
              <div className="p-5 sm:p-8 space-y-4">
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="font-display text-lg font-semibold text-[#1E122B]">
                    Items in your order
                  </h3>
                  <span className="text-xs sm:text-sm text-[#6B5B7E] tabular-nums">
                    {trackedOrder.items.reduce((sum, it) => sum + it.quantity, 0)}{' '}
                    {trackedOrder.items.reduce((sum, it) => sum + it.quantity, 0) ===
                    1
                      ? 'item'
                      : 'items'}
                  </span>
                </div>

                {trackedOrder.items.length === 0 ? (
                  <p className="text-sm text-[#57486B]">
                    No itemized product details are attached to this order.
                  </p>
                ) : (
                  <div className="divide-y divide-[#E8DFF0] border-t border-b border-[#E8DFF0]">
                    {trackedOrder.items.map((item, idx) => {
                      const unitPrice = item.price ?? item.priceNgn ?? 0;
                      const variantParts = [
                        item.size ? `Size: ${item.size}` : null,
                        item.color ? `Color: ${item.color}` : null,
                        item.variant ? `Variant: ${item.variant}` : null,
                      ].filter(Boolean);

                      return (
                        <div
                          key={`${item.name}-${idx}`}
                          className="py-3.5 flex items-start justify-between gap-4 text-sm"
                        >
                          <div className="min-w-0">
                            <p className="font-medium text-[#1E122B] leading-snug">
                              {item.name}
                            </p>
                            <p className="text-xs sm:text-sm text-[#57486B] mt-0.5 tabular-nums">
                              Qty: {item.quantity}
                              <span
                                className="mx-1.5 text-[#C4B5D6]"
                                aria-hidden="true"
                              >
                                ·
                              </span>
                              {formatNaira(unitPrice)} each
                              {variantParts.length > 0 && (
                                <>
                                  <span
                                    className="mx-1.5 text-[#C4B5D6]"
                                    aria-hidden="true"
                                  >
                                    ·
                                  </span>
                                  <span>{variantParts.join(' · ')}</span>
                                </>
                              )}
                            </p>
                          </div>
                          <p className="font-semibold text-[#1E122B] tabular-nums whitespace-nowrap shrink-0">
                            {formatNaira(unitPrice * item.quantity)}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="pt-1 space-y-1.5 text-sm">
                  {deliveryFee > 0 && (
                    <>
                      <div className="flex justify-between text-[#57486B]">
                        <span>Subtotal</span>
                        <span className="tabular-nums">
                          {formatNaira(itemsSubtotal)}
                        </span>
                      </div>
                      <div className="flex justify-between text-[#57486B]">
                        <span>Delivery</span>
                        <span className="tabular-nums">
                          {formatNaira(deliveryFee)}
                        </span>
                      </div>
                    </>
                  )}
                  <div className="flex justify-between items-baseline text-base font-semibold text-[#1E122B] pt-1">
                    <span>Total</span>
                    <span className="text-lg text-[#5B21B6] tabular-nums">
                      {formatNaira(trackedOrder.totalNgn)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Support Footer */}
              <div className="px-5 sm:px-8 py-4 bg-[#FAF8FB]/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs sm:text-sm text-[#57486B]">
                <span>Questions about your delivery?</span>
                <a
                  href={whatsappHelpUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 font-semibold text-[#5B21B6] hover:underline"
                >
                  <WhatsAppIcon className="w-4 h-4 text-[#15803D]" />
                  <span>
                    Chat on WhatsApp ({storeSettings.whatsappNumberDisplay})
                  </span>
                </a>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
