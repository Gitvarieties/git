import React from 'react';
import { Phone, MapPin, Landmark, Mail } from 'lucide-react';
import {
  ADMIN_EMAIL,
  DEFAULT_STORE_SETTINGS,
  STORE_CONTACT,
  type StoreSettings,
} from '../types';
import {
  FacebookIcon,
  InstagramIcon,
  TikTokIcon,
  WhatsAppIcon,
  XIcon,
} from './SocialIcons';
import { type ActivePage } from './Header';

interface FooterProps {
  onNavigate: (page: ActivePage, sectionId?: string) => void;
  storeSettings?: StoreSettings;
}

export function Footer({
  onNavigate,
  storeSettings = DEFAULT_STORE_SETTINGS,
}: FooterProps) {
  return (
    <footer className="bg-[#1E122B] text-[#F4EFF8] border-t border-[#321E47] pb-24">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 pb-8 sm:pt-14 sm:pb-10">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8 pb-10 border-b border-white/10">
          {/* Brand & Shop Address Column */}
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <img
                src={STORE_CONTACT.logoPath}
                alt={storeSettings.brandName}
                referrerPolicy="no-referrer"
                className="w-11 h-11 rounded-lg object-contain bg-white p-0.5 shrink-0"
              />
              <div>
                <h2 className="font-display text-lg font-bold text-white leading-snug">
                  {storeSettings.brandName}
                </h2>
                <p className="text-xs text-[#DFC484]">
                  {storeSettings.tagline}
                </p>
              </div>
            </div>
            <p className="text-sm text-[#D6CBE3] leading-relaxed">
              Your one-stop store for Household Essentials, Fashion (Bags, Handbags, Clothes, T-shirts, Sneakers, Heels, Gowns &amp; Native Wears), Food Items, Grocery, Toiletries, and more — delivering nationwide across Nigeria.
            </p>
            <div className="flex items-start gap-2 text-sm text-[#EAE2F3]">
              <MapPin className="w-4 h-4 text-[#DFC484] shrink-0 mt-0.5" />
              <span>
                <strong className="text-white">Shop Address:</strong>{' '}
                {storeSettings.address}
              </span>
            </div>
          </div>

          {/* Store Contact + Navigation & Policy Links Column (NO Admin link) */}
          <div className="space-y-3.5">
            <h3 className="text-sm font-semibold uppercase tracking-wider text-[#DFC484]">
              Store &amp; Policies
            </h3>
            <div className="space-y-2 text-sm">
              <div className="flex items-start gap-2 text-[#EAE2F3]">
                <Phone className="w-4 h-4 text-[#DFC484] shrink-0 mt-0.5" />
                <div>
                  <span className="text-white font-medium">Call No:</span>{' '}
                  <div className="flex flex-wrap gap-x-2 gap-y-1 mt-0.5">
                    {storeSettings.phones.map((phone, i) => (
                      <React.Fragment key={`${phone}-${i}`}>
                        {i > 0 && <span aria-hidden="true">/</span>}
                        <a
                          href={`tel:${phone}`}
                          className="hover:text-white underline-offset-4 hover:underline tabular-nums"
                        >
                          {phone}
                        </a>
                      </React.Fragment>
                    ))}
                  </div>
                </div>
              </div>

              <a
                href={`mailto:${ADMIN_EMAIL}`}
                className="inline-flex items-center gap-2 text-[#EAE2F3] hover:text-white transition-colors"
              >
                <Mail className="w-4 h-4 text-[#DFC484] shrink-0" />
                <span>{ADMIN_EMAIL}</span>
              </a>

              <div>
                <a
                  href={storeSettings.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 text-[#EAE2F3] hover:text-white transition-colors"
                >
                  <WhatsAppIcon className="w-4 h-4 text-[#4ADE80] shrink-0" />
                  <span>WhatsApp: {storeSettings.whatsappNumberDisplay}</span>
                </a>
              </div>
            </div>

            <div className="pt-2 grid grid-cols-2 gap-x-4 gap-y-2 text-xs sm:text-sm">
              <button
                type="button"
                onClick={() => onNavigate('home', 'products-grid')}
                className="text-left text-[#D6CBE3] hover:text-white cursor-pointer"
              >
                Shop Catalog
              </button>
              <button
                type="button"
                onClick={() => onNavigate('track')}
                className="text-left text-[#D6CBE3] hover:text-white cursor-pointer"
              >
                Track Order
              </button>
              <button
                type="button"
                onClick={() => onNavigate('about')}
                className="text-left text-[#D6CBE3] hover:text-white cursor-pointer"
              >
                About Us
              </button>
              <button
                type="button"
                onClick={() => onNavigate('blog')}
                className="text-left text-[#D6CBE3] hover:text-white cursor-pointer"
              >
                Blog / Journal
              </button>
              <button
                type="button"
                onClick={() => onNavigate('contact')}
                className="text-left text-[#D6CBE3] hover:text-white cursor-pointer"
              >
                Contact Us
              </button>
              <button
                type="button"
                onClick={() => onNavigate('shipping')}
                className="text-left text-[#D6CBE3] hover:text-white cursor-pointer"
              >
                Shipping &amp; Returns
              </button>
              <button
                type="button"
                onClick={() => onNavigate('privacy')}
                className="text-left text-[#D6CBE3] hover:text-white cursor-pointer"
              >
                Privacy Policy
              </button>
              <button
                type="button"
                onClick={() => onNavigate('cookies')}
                className="text-left text-[#D6CBE3] hover:text-white cursor-pointer"
              >
                Cookie Policy
              </button>
              <button
                type="button"
                onClick={() => onNavigate('terms')}
                className="text-left text-[#D6CBE3] hover:text-white cursor-pointer"
              >
                Terms &amp; Conditions
              </button>
              <button
                type="button"
                onClick={() => onNavigate('me')}
                className="text-left text-[#D6CBE3] hover:text-white cursor-pointer"
              >
                My Account
              </button>
            </div>
          </div>

          {/* Payment Details Column */}
          <div className="space-y-3">
            <h3 className="text-sm font-semibold uppercase tracking-wider text-[#DFC484] flex items-center gap-1.5">
              <Landmark className="w-4 h-4" />
              <span>Payment Details</span>
            </h3>
            <div className="p-3.5 rounded-xl bg-white/5 border border-white/15 space-y-1.5 text-xs sm:text-sm">
              <p className="font-semibold text-[#FCD34D]">
                {storeSettings.paymentMethod}
              </p>
              <p className="text-[#EAE2F3]">
                Acct No:{' '}
                <strong className="text-white tabular-nums">
                  {storeSettings.accountNumber}
                </strong>
              </p>
              <p className="text-[#EAE2F3]">
                Acct Name:{' '}
                <strong className="text-white">
                  {storeSettings.accountName}
                </strong>
              </p>
              <p className="text-[#EAE2F3]">
                Bank: <strong className="text-white">{storeSettings.bankName}</strong>
              </p>
              <p className="text-xs text-[#D6CBE3] pt-1 leading-relaxed">
                {storeSettings.paymentInstruction}
              </p>
            </div>
          </div>

          {/* Socials Column */}
          <div className="space-y-3.5">
            <h3 className="text-sm font-semibold uppercase tracking-wider text-[#DFC484]">
              Follow {storeSettings.brandName}
            </h3>
            <ul className="space-y-2.5 text-sm">
              <li>
                <a
                  href={storeSettings.facebookUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2.5 text-[#EAE2F3] hover:text-white transition-colors"
                >
                  <FacebookIcon className="w-4 h-4 text-[#60A5FA] shrink-0" />
                  <span>Facebook: {storeSettings.facebookName}</span>
                </a>
              </li>
              {storeSettings.tiktokHandles.map((handle) => {
                const clean = handle.startsWith('@') ? handle : `@${handle}`;
                return (
                  <li key={clean}>
                    <a
                      href={`https://www.tiktok.com/${clean}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2.5 text-[#EAE2F3] hover:text-white transition-colors"
                    >
                      <TikTokIcon className="w-4 h-4 text-white shrink-0" />
                      <span>TikTok: {clean}</span>
                    </a>
                  </li>
                );
              })}
              <li className="pt-1 flex flex-wrap items-center gap-x-5 gap-y-2.5">
                <a
                  href="https://x.com/iyantanIT"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Follow @iyantanIT on X (Twitter)"
                  className="group inline-flex items-center gap-2 text-[#EAE2F3] hover:text-white transition-colors whitespace-nowrap"
                >
                  <XIcon className="w-4 h-4 text-[#EAE2F3] group-hover:text-[#FCD34D] transition-colors shrink-0" />
                  <span>@iyantanIT</span>
                </a>
                <a
                  href="https://instagram.com/itunuiyantan"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Follow @itunuiyantan on Instagram"
                  className="group inline-flex items-center gap-2 text-[#EAE2F3] hover:text-white transition-colors whitespace-nowrap"
                >
                  <InstagramIcon className="w-4 h-4 text-[#EAE2F3] group-hover:text-[#E4405F] transition-colors shrink-0" />
                  <span>@itunuiyantan</span>
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#C4B5D6]">
          <p>
            © {new Date().getFullYear()} {storeSettings.brandName}, Lagos State, Nigeria.{' '}
            <span className="text-[#FCD34D] font-semibold">
              Quality Products &bull; Great Prices
            </span>
          </p>
          <p className="text-[#DFC484] font-medium text-center sm:text-right">
            {STORE_CONTACT.designerCredit}
          </p>
        </div>
      </div>
    </footer>
  );
}
