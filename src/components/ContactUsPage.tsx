import React, { useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Landmark,
  Mail,
  MapPin,
  Phone,
  Send,
} from 'lucide-react';
import {
  ADMIN_EMAIL,
  DEFAULT_STORE_SETTINGS,
  type PagesContentConfig,
  type StoreSettings,
} from '../types';
import {
  FacebookIcon,
  InstagramIcon,
  TikTokIcon,
  WhatsAppIcon,
  XIcon,
} from './SocialIcons';

export function ContactUsPage({
  onBackToShop,
  storeSettings = DEFAULT_STORE_SETTINGS,
  pageContent,
}: {
  onBackToShop: () => void;
  storeSettings?: StoreSettings;
  pageContent?: PagesContentConfig;
}) {
  const [copied, setCopied] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [submittedRef, setSubmittedRef] = useState<string | null>(null);

  const handleCopyAccount = () => {
    try {
      void navigator.clipboard?.writeText(storeSettings.accountNumber);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard errors
    }
  };

  const handleContactSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();
    const cleanMsg = message.trim();

    if (cleanName.length < 2) {
      setFormError('Please enter your full name.');
      return;
    }
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setFormError('Please enter a valid email address.');
      return;
    }
    if (cleanMsg.length < 10) {
      setFormError('Please write a message of at least 10 characters.');
      return;
    }

    const ref = `MSG-${Math.floor(1000 + Math.random() * 9000)}`;
    setSubmittedRef(ref);
    setName('');
    setEmail('');
    setMessage('');
  };

  return (
    <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 space-y-10">
      <div className="max-w-2xl">
        <p className="text-xs uppercase tracking-[0.18em] text-[#9A6E15] font-semibold mb-2">
          Visit &amp; Connect
        </p>
        <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#1E122B] leading-tight mb-3">
          {pageContent?.contactHeading || `Contact ${storeSettings.brandName}`}
        </h1>
        <p className="text-base text-[#57486B] leading-relaxed">
          {pageContent?.contactIntro ||
            'Reach our store team directly for Household Essentials, Fashion (Bags, Handbags, Clothes, T-shirts, Sneakers, Heels, Gowns & Native Wears), Food Items, Grocery, Toiletries, order support, and nationwide delivery across Nigeria.'}
        </p>
      </div>

      {/* Contact Form + Store Hours / Email */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-[#E8DFF0] rounded-2xl p-6 sm:p-8">
          <h2 className="font-display text-2xl font-semibold text-[#1E122B] mb-2">
            Send Us a Message
          </h2>
          <p className="text-sm text-[#57486B] mb-5">
            Have a question about bulk household orders, outfit sizing, or an existing delivery? Fill out the form below and our team will respond promptly.
          </p>

          {formError && (
            <div
              role="alert"
              className="mb-4 p-3 rounded-lg bg-[#FDF2F4] border border-[#F5C2C7] text-xs text-[#842029]"
            >
              {formError}
            </div>
          )}

          {submittedRef && (
            <div
              role="status"
              className="mb-5 p-4 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] text-sm text-[#065F46] space-y-1.5"
            >
              <p className="font-semibold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Inquiry Received ({submittedRef})</span>
              </p>
              <p className="text-xs">
                Thank you for contacting {storeSettings.brandName}. Need urgent order help? You can also message us directly on{' '}
                <a
                  href={storeSettings.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline font-semibold"
                >
                  WhatsApp ({storeSettings.whatsappNumberDisplay})
                </a>{' '}
                or email{' '}
                <a href={`mailto:${ADMIN_EMAIL}`} className="underline font-semibold">
                  {ADMIN_EMAIL}
                </a>
                .
              </p>
            </div>
          )}

          <form onSubmit={handleContactSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="contact-name"
                  className="block text-xs font-semibold text-[#1E122B] mb-1.5"
                >
                  Full Name *
                </label>
                <input
                  id="contact-name"
                  type="text"
                  required
                  maxLength={100}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Folake Adeyemi"
                  className="w-full h-11 px-3.5 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg focus:outline-none focus:border-[#5B21B6] focus:bg-white"
                />
              </div>

              <div>
                <label
                  htmlFor="contact-email"
                  className="block text-xs font-semibold text-[#1E122B] mb-1.5"
                >
                  Email Address *
                </label>
                <input
                  id="contact-email"
                  type="email"
                  required
                  maxLength={150}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full h-11 px-3.5 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg focus:outline-none focus:border-[#5B21B6] focus:bg-white"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="contact-message"
                className="block text-xs font-semibold text-[#1E122B] mb-1.5"
              >
                Message *
              </label>
              <textarea
                id="contact-message"
                required
                minLength={10}
                maxLength={1000}
                rows={4}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Tell us what you are looking for or share your order number (GV-...)..."
                className="w-full p-3.5 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg focus:outline-none focus:border-[#5B21B6] focus:bg-white resize-none"
              />
            </div>

            <button
              type="submit"
              className="h-11 px-6 bg-[#5B21B6] text-white text-sm font-semibold rounded-lg hover:bg-[#4C1D95] inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Send className="w-4 h-4" />
              <span>Send Message</span>
            </button>
          </form>
        </div>

        {/* Direct Email & Business Hours Card */}
        <div className="lg:col-span-5 bg-white border border-[#E8DFF0] rounded-2xl p-6 sm:p-8 flex flex-col justify-between space-y-6">
          <div className="space-y-4">
            <div className="w-10 h-10 rounded-lg bg-[#F4EFF8] flex items-center justify-center text-[#5B21B6]">
              <Mail className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-xl font-semibold text-[#1E122B] mb-1">
                Email &amp; Business Hours
              </h2>
              <p className="text-sm text-[#57486B]">
                Direct Email:{' '}
                <a
                  href={`mailto:${ADMIN_EMAIL}`}
                  className="font-semibold text-[#5B21B6] hover:underline"
                >
                  {ADMIN_EMAIL}
                </a>
              </p>
            </div>

            <div className="p-4 rounded-xl bg-[#FAF8FB] border border-[#E8DFF0] space-y-2 text-sm">
              <p className="font-semibold text-[#1E122B] flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#9A6E15]" />
                <span>Store Opening Hours (WAT)</span>
              </p>
              <div className="flex justify-between text-xs sm:text-sm text-[#57486B]">
                <span>Monday – Friday</span>
                <span className="font-medium text-[#1E122B]">
                  {pageContent?.contactWeekdayHours || '8:30 AM – 7:00 PM'}
                </span>
              </div>
              <div className="flex justify-between text-xs sm:text-sm text-[#57486B]">
                <span>Saturday</span>
                <span className="font-medium text-[#1E122B]">
                  {pageContent?.contactSaturdayHours || '9:00 AM – 6:30 PM'}
                </span>
              </div>
              <div className="flex justify-between text-xs sm:text-sm text-[#57486B]">
                <span>Sunday (Online Orders)</span>
                <span className="font-medium text-[#1E122B]">24/7 Web Checkout</span>
              </div>
            </div>
          </div>

          <a
            href={storeSettings.whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full h-11 px-4 rounded-lg bg-[#15803D] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#166534] transition-colors"
          >
            <WhatsAppIcon className="w-4 h-4" />
            <span>Chat on WhatsApp ({storeSettings.whatsappNumberDisplay})</span>
          </a>
        </div>
      </div>

      {/* Store Details 4-Card Row */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {/* Store Address */}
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
        </div>

        {/* Call & WhatsApp */}
        <div className="bg-white border border-[#E8DFF0] rounded-xl p-6 space-y-4">
          <div className="w-10 h-10 rounded-lg bg-[#F4EFF8] flex items-center justify-center text-[#5B21B6]">
            <Phone className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-display text-xl font-semibold text-[#1E122B] mb-2">
              Call Lines
            </h2>
            <div className="space-y-2 text-sm">
              {storeSettings.phones.map((phoneNum) => (
                <div key={phoneNum} className="flex items-center justify-between">
                  <span className="text-[#6B5B7E]">Call No</span>
                  <a
                    href={`tel:${phoneNum}`}
                    className="font-semibold text-[#1E122B] hover:text-[#5B21B6] tabular-nums"
                  >
                    {phoneNum}
                  </a>
                </div>
              ))}
            </div>
          </div>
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
            <div className="space-y-2">
              <a
                href={storeSettings.facebookUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2.5 p-2 rounded-lg border border-[#E8DFF0] hover:border-[#5B21B6] hover:bg-[#FAF8FB] transition-colors text-xs sm:text-sm font-medium text-[#1E122B]"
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
                    className="flex items-center gap-2.5 p-2 rounded-lg border border-[#E8DFF0] hover:border-[#5B21B6] hover:bg-[#FAF8FB] transition-colors text-xs sm:text-sm font-medium text-[#1E122B]"
                  >
                    <TikTokIcon className="w-4 h-4 text-[#1E122B] shrink-0" />
                    <span>TikTok: {clean}</span>
                  </a>
                );
              })}

              <div className="grid grid-cols-2 gap-2">
                <a
                  href="https://x.com/iyantanIT"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1.5 p-2 rounded-lg border border-[#E8DFF0] hover:border-[#5B21B6] hover:bg-[#FAF8FB] transition-colors text-xs font-medium text-[#1E122B]"
                >
                  <XIcon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">@iyantanIT</span>
                </a>
                <a
                  href="https://instagram.com/itunuiyantan"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1.5 p-2 rounded-lg border border-[#E8DFF0] hover:border-[#5B21B6] hover:bg-[#FAF8FB] transition-colors text-xs font-medium text-[#1E122B]"
                >
                  <InstagramIcon className="w-3.5 h-3.5 text-[#E4405F] shrink-0" />
                  <span className="truncate">@itunuiyantan</span>
                </a>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="pt-4 border-t border-[#E8DFF0] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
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
