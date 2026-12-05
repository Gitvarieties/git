import React, { useState } from 'react';
import { Check, Clock, Copy, Landmark, MapPin, Phone } from 'lucide-react';
import {
  DEFAULT_STORE_SETTINGS,
  type StoreSettings,
} from '../types';
import { FacebookIcon, TikTokIcon, WhatsAppIcon } from './SocialIcons';

export function ContactUsPage({
  onBackToShop,
  storeSettings = DEFAULT_STORE_SETTINGS,
}: {
  onBackToShop: () => void;
  storeSettings?: StoreSettings;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopyAccount = () => {
    try {
      void navigator.clipboard?.writeText(storeSettings.accountNumber);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard errors
    }
  };

  return (
    <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
      <div className="max-w-2xl mb-10">
        <p className="text-xs uppercase tracking-[0.18em] text-[#9A6E15] font-semibold mb-2">
          Visit &amp; Connect
        </p>
        <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#1E122B] leading-tight mb-3">
          Contact {storeSettings.brandName}
        </h1>
        <p className="text-base text-[#57486B] leading-relaxed">
          Reach our store team directly for Household Essentials, Fashion (Bags, Handbags, Clothes, T-shirts, Sneakers, Heels &amp; Gowns), Food Items, Grocery, Toiletries, and fast nationwide delivery across Nigeria.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {/* Store Address & Hours */}
        <div className="bg-white border border-[#E8DFF0] rounded-xl p-6 space-y-4">
          <div className="w-10 h-10 rounded-lg bg-[#F4EFF8] flex items-center justify-center text-[#5B21B6]">
            <MapPin className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-display text-xl font-semibold text-[#1E122B] mb-1">
              Shop Address
            </h2>
            <p className="text-sm font-semibold text-[#1E122B] leading-relaxed">
              {storeSettings.address}
            </p>
            <p className="text-sm text-[#57486B] mt-2 leading-relaxed">
              Nationwide delivery across Lagos, Ogun, Oyo, Abuja, Port Harcourt &amp; all states in Nigeria, plus shop pickup.
            </p>
          </div>
          <div className="pt-3 border-t border-[#E8DFF0] flex items-center gap-2 text-xs text-[#6B5B7E]">
            <Clock className="w-4 h-4 text-[#9A6E15]" />
            <span>Mon – Sat: 8:30 AM – 7:00 PM WAT</span>
          </div>
        </div>

        {/* Call & WhatsApp */}
        <div className="bg-white border border-[#E8DFF0] rounded-xl p-6 space-y-4">
          <div className="w-10 h-10 rounded-lg bg-[#F4EFF8] flex items-center justify-center text-[#5B21B6]">
            <Phone className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-display text-xl font-semibold text-[#1E122B] mb-2">
              Call &amp; WhatsApp
            </h2>
            <div className="space-y-2 text-sm">
              {storeSettings.phones.map((phone) => (
                <div key={phone} className="flex items-center justify-between">
                  <span className="text-[#6B5B7E]">Call No</span>
                  <a
                    href={`tel:${phone}`}
                    className="font-semibold text-[#1E122B] hover:text-[#5B21B6] tabular-nums"
                  >
                    {phone}
                  </a>
                </div>
              ))}
            </div>
          </div>
          <a
            href={storeSettings.whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full h-10 px-4 rounded-lg bg-[#15803D] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#166534] transition-colors"
          >
            <WhatsAppIcon className="w-4 h-4" />
            <span>WhatsApp {storeSettings.whatsappNumberDisplay}</span>
          </a>
        </div>

        {/* Bank Transfer Payment Details */}
        <div className="bg-white border border-[#E8DFF0] rounded-xl p-6 space-y-4">
          <div className="w-10 h-10 rounded-lg bg-[#FFFBEB] border border-[#F3DC96] flex items-center justify-center text-[#9A6E15]">
            <Landmark className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-display text-xl font-semibold text-[#1E122B] mb-2">
              {storeSettings.paymentMethod}
            </h2>
            <div className="space-y-1.5 text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#6B5B7E]">Acct No:</span>
                <button
                  type="button"
                  onClick={handleCopyAccount}
                  className="inline-flex items-center gap-1.5 font-bold text-[#5B21B6] tabular-nums hover:underline cursor-pointer"
                  title="Copy account number"
                >
                  <span>{storeSettings.accountNumber}</span>
                  {copied ? (
                    <Check className="w-3.5 h-3.5 text-[#15803D]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
              <div className="flex items-start justify-between gap-2">
                <span className="text-[#6B5B7E] shrink-0">Acct Name:</span>
                <span className="font-semibold text-[#1E122B] text-right">
                  {storeSettings.accountName}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#6B5B7E]">Bank:</span>
                <span className="font-semibold text-[#1E122B]">
                  {storeSettings.bankName}
                </span>
              </div>
            </div>
          </div>
          <p className="text-xs text-[#57486B] leading-relaxed pt-2 border-t border-[#E8DFF0]">
            {storeSettings.paymentInstruction}
          </p>
        </div>

        {/* Social Media */}
        <div className="bg-white border border-[#E8DFF0] rounded-xl p-6 space-y-4">
          <div className="w-10 h-10 rounded-lg bg-[#F4EFF8] flex items-center justify-center text-[#5B21B6]">
            <TikTokIcon className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-display text-xl font-semibold text-[#1E122B] mb-2">
              Social Channels
            </h2>
            <div className="space-y-2.5">
              <a
                href={storeSettings.facebookUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2.5 p-2.5 rounded-lg border border-[#E8DFF0] hover:border-[#5B21B6] hover:bg-[#FAF8FB] transition-colors text-sm font-medium text-[#1E122B]"
              >
                <FacebookIcon className="w-4 h-4 text-[#1877F2] shrink-0" />
                <span className="truncate">{storeSettings.facebookName}</span>
              </a>

              {storeSettings.tiktokHandles.map((handle) => {
                const clean = handle.startsWith('@') ? handle : `@${handle}`;
                return (
                  <a
                    key={clean}
                    href={`https://www.tiktok.com/${clean}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-2.5 p-2.5 rounded-lg border border-[#E8DFF0] hover:border-[#5B21B6] hover:bg-[#FAF8FB] transition-colors text-sm font-medium text-[#1E122B]"
                  >
                    <TikTokIcon className="w-4 h-4 text-[#1E122B] shrink-0" />
                    <span>TikTok: {clean}</span>
                  </a>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      <div className="mt-10 pt-8 border-t border-[#E8DFF0] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <p className="text-sm text-[#57486B]">
          Looking for Household Essentials, Fashion, Food Items, or bulk orders? Message us on WhatsApp ({storeSettings.whatsappNumberDisplay}).
        </p>
        <button
          type="button"
          onClick={onBackToShop}
          className="px-5 py-2.5 bg-[#5B21B6] text-white text-sm font-semibold rounded-lg hover:bg-[#4C1D95] transition-colors cursor-pointer whitespace-nowrap"
        >
          Back to Storefront
        </button>
      </div>
    </section>
  );
}
