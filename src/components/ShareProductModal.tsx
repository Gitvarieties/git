import React, { useState } from 'react';
import {
  Check,
  Copy,
  MessageSquare,
  Send,
  Share2,
  X,
} from 'lucide-react';
import { buildProductSharePayload, PRODUCT_SHARE_MESSAGE } from '../lib/productShare';
import { type Product } from '../types';
import { FacebookIcon, WhatsAppIcon } from './SocialIcons';

interface ShareProductModalProps {
  product: Product | null;
  onClose: () => void;
}

export function ShareProductModal({ product, onClose }: ShareProductModalProps) {
  const [copied, setCopied] = useState(false);

  if (!product) return null;

  const share = buildProductSharePayload(product);

  const handleCopyLink = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(share.url);
      } else {
        const input = document.createElement('input');
        input.value = share.url;
        document.body.appendChild(input);
        input.select();
        document.execCommand('copy');
        document.body.removeChild(input);
      }
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failures cleanly
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-[#1E122B]/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-product-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-white border border-[#E8DFF0] rounded-2xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 bg-[#FAF8FB] border-b border-[#E8DFF0] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-[#1E122B]">
            <span className="w-8 h-8 rounded-full bg-[#F4EFF8] border border-[#D4C3E8] text-[#5B21B6] inline-flex items-center justify-center shrink-0">
              <Share2 className="w-4 h-4" aria-hidden="true" />
            </span>
            <h2
              id="share-product-title"
              className="font-display text-base sm:text-lg font-semibold"
            >
              Share Product
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share dialog"
            className="w-8 h-8 rounded-lg border border-[#E8DFF0] bg-white text-[#57486B] hover:bg-[#F4EFF8] inline-flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Specific Product Preview */}
          <div className="flex items-center gap-3.5 p-3 rounded-xl bg-[#FAF8FB] border border-[#E8DFF0]">
            {(share.displayImageUrl || share.imageUrl) && (
              <img
                src={share.displayImageUrl || share.imageUrl}
                alt={product.name}
                referrerPolicy="no-referrer"
                className="w-16 h-16 rounded-lg object-cover bg-[#F4EFF8] border border-[#E8DFF0] shrink-0"
              />
            )}
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-medium text-[#7C560A]">
                {PRODUCT_SHARE_MESSAGE}
              </p>
              <h3 className="text-sm font-semibold text-[#1E122B] line-clamp-2 leading-snug mt-0.5">
                {product.name}
              </h3>
              <p className="text-sm font-bold text-[#5B21B6] tabular-nums mt-0.5">
                {share.priceText}
              </p>
            </div>
          </div>

          {/* Direct Product Link + Copy Link Button */}
          <div className="space-y-1.5">
            <label
              htmlFor="share-product-link-input"
              className="block text-xs font-semibold text-[#57486B]"
            >
              Direct Product Link
            </label>
            <div className="flex items-center gap-2">
              <input
                id="share-product-link-input"
                type="text"
                readOnly
                value={share.url}
                onFocus={(e) => e.currentTarget.select()}
                className="flex-1 min-w-0 h-10 px-3 text-xs sm:text-sm bg-[#FAF8FB] border border-[#D4C3E8] rounded-lg text-[#1E122B] focus:outline-none focus:border-[#5B21B6]"
              />
              <button
                type="button"
                onClick={() => void handleCopyLink()}
                className={`h-10 px-3.5 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 ${
                  copied
                    ? 'bg-[#15803D] text-white'
                    : 'bg-[#5B21B6] text-white hover:bg-[#4C1D95]'
                }`}
              >
                {copied ? (
                  <>
                    <Check className="w-4 h-4" aria-hidden="true" />
                    <span>Copied!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" aria-hidden="true" />
                    <span>Copy Link</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Social Share Buttons (Desktop & Mobile Fallback) */}
          <div className="space-y-2">
            <p className="text-xs font-semibold text-[#57486B]">
              Share via
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <a
                href={share.whatsappShareUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="h-10 px-3 rounded-lg bg-[#15803D] hover:bg-[#166534] text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <WhatsAppIcon className="w-4 h-4 shrink-0" />
                <span>WhatsApp</span>
              </a>

              <a
                href={share.facebookShareUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="h-10 px-3 rounded-lg bg-[#1877F2] hover:bg-[#1464D0] text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <FacebookIcon className="w-4 h-4 shrink-0" />
                <span>Facebook</span>
              </a>

              <a
                href={share.telegramShareUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="h-10 px-3 rounded-lg bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <Send className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Telegram</span>
              </a>

              <a
                href={share.smsShareUrl}
                className="h-10 px-3 rounded-lg bg-[#F4EFF8] hover:bg-[#EDE4F5] border border-[#D4C3E8] text-[#5B21B6] text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <MessageSquare className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>SMS</span>
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
