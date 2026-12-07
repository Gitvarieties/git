import React from 'react';
import { Cookie, FileText, RefreshCw, Shield, Truck } from 'lucide-react';
import { formatNaira } from '../data/initialProducts';
import {
  ADMIN_EMAIL,
  DEFAULT_STORE_SETTINGS,
  type PagesContentConfig,
  type StoreSettings,
} from '../types';
import { type ActivePage } from './Header';

interface LegalPageProps {
  onNavigate: (page: ActivePage, sectionId?: string) => void;
  storeSettings?: StoreSettings;
  focusCookies?: boolean;
  pageContent?: PagesContentConfig;
}

export function PrivacyPolicyPage({
  onNavigate,
  storeSettings = DEFAULT_STORE_SETTINGS,
  focusCookies = false,
  pageContent,
}: LegalPageProps) {
  return (
    <section className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 space-y-8">
      <div className="space-y-3">
        <p className="text-xs uppercase tracking-[0.18em] text-[#9A6E15] font-semibold inline-flex items-center gap-1.5">
          <Shield className="w-3.5 h-3.5" />
          <span>Trust &amp; Data Protection</span>
        </p>
        <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#1E122B]">
          {focusCookies
            ? 'Cookie & Privacy Policy'
            : 'Privacy Policy & Cookie Notice'}
        </h1>
        <p className="text-sm text-[#6B5B7E]">
          {pageContent?.privacyUpdatedLabel || 'Last updated: December 6, 2026'} · Applies to https://gitvarieties.com ({storeSettings.brandName})
        </p>
      </div>

      <div className="bg-white border border-[#E8DFF0] rounded-2xl p-6 sm:p-10 space-y-6 text-sm sm:text-base text-[#2F2140] leading-relaxed">
        <section className="space-y-2">
          <h2 className="font-display text-xl font-semibold text-[#1E122B]">
            1. Who We Are
          </h2>
          <p>
            {storeSettings.brandName} (&ldquo;we&rdquo;, &ldquo;our&rdquo;, or &ldquo;us&rdquo;) operates the online retail storefront and lifestyle journal at{' '}
            <strong>gitvarieties.com</strong> from our store at {storeSettings.address}.{' '}
            {pageContent?.privacyIntroNote ||
              'We are committed to protecting the privacy and personal information of every visitor, shopper, and registered customer.'}
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-xl font-semibold text-[#1E122B]">
            2. Information We Collect
          </h2>
          <p>
            Depending on how you interact with gitvarieties.com, we collect only the information reasonably necessary to operate our store and fulfill your requests:
          </p>
          <ul className="list-disc pl-5 space-y-1.5 text-[#57486B]">
            <li>
              <strong className="text-[#1E122B]">Account Information:</strong> When you create an account on <span className="font-medium">/signup</span> or sign in with Google, we store your full name, normalized email address, optional phone number, and authentication identifiers so your profile, saved wishlist, and order history remain available across devices.
            </li>
            <li>
              <strong className="text-[#1E122B]">Order &amp; Delivery Details:</strong> When you place an order at checkout, we collect your recipient name, Nigerian phone number, delivery location, state, street address, optional delivery notes, ordered items, and uploaded bank transfer payment receipt so our team can verify payment and dispatch your goods.
            </li>
            <li>
              <strong className="text-[#1E122B]">Reviews &amp; Contact Messages:</strong> When you submit a product star rating, review comment, or contact form inquiry, we record your chosen display name, email (on contact requests), rating, and message text.
            </li>
            <li>
              <strong className="text-[#1E122B]">Technical &amp; Usage Data:</strong> Standard web server logs, browser viewport type, and session storage needed to keep your shopping bag intact and prevent abuse.
            </li>
          </ul>
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-xl font-semibold text-[#1E122B]">
            3. How We Use Your Data
          </h2>
          <p>
            We use collected information strictly to: (a) confirm bank transfer receipts and deliver orders across Nigeria; (b) let you track order status and saved favorites from any phone or computer; (c) answer customer service calls, emails, and WhatsApp inquiries; (d) publish verified customer product ratings; and (e) maintain security, fraud prevention, and legal compliance. We never sell or rent your personal contact information to third-party data brokers.
          </p>
        </section>

        <section id="cookie-policy-section" className="space-y-3 pt-2 border-t border-[#E8DFF0]">
          <h2 className="font-display text-xl font-semibold text-[#1E122B] flex items-center gap-2">
            <Cookie className="w-5 h-5 text-[#9A6E15]" />
            <span>4. Cookies, Local Storage &amp; Google AdSense</span>
          </h2>
          <p>
            Our website uses essential browser storage and cookies to remember items in your shopping cart, preserve your active customer sign-in session across page reloads, and remember whether you closed the store welcome banner during your current visit.
          </p>
          <p>
            We partner with <strong>Google AdSense</strong> to display advertising across eligible pages of gitvarieties.com. Third-party vendors, including Google, use cookies (such as the Google advertising and DoubleClick cookies) to serve ads based on a visitor&apos;s prior visits to gitvarieties.com or other websites on the internet. Google&apos;s use of advertising cookies enables it and its partners to serve relevant advertisements to our visitors.
          </p>
          <p>
            You may opt out of personalized advertising at any time by visiting{' '}
            <a
              href="https://adssettings.google.com"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-[#5B21B6] underline"
            >
              Google Ads Settings
            </a>{' '}
            or by visiting{' '}
            <a
              href="https://www.aboutads.info/choices/"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-[#5B21B6] underline"
            >
              www.aboutads.info
            </a>
            . You can also manage or clear cookies directly through your browser settings, though disabling essential storage may reset your local shopping bag.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-xl font-semibold text-[#1E122B]">
            5. Data Security &amp; Retention
          </h2>
          <p>
            Customer accounts and order documents are hosted on encrypted Google Cloud / Firebase infrastructure with strict access controls restricting private order records and receipts strictly to the signed-in account owner and verified store administration ({ADMIN_EMAIL}). We retain order records only for as long as needed for delivery support, warranty resolution, and accounting requirements.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-xl font-semibold text-[#1E122B]">
            6. Your Rights &amp; Contact
          </h2>
          <p>
            You may view and update your profile details anytime in your Account page, request correction of inaccurate order contact details, or ask for deletion of your account data by emailing{' '}
            <a
              href={`mailto:${ADMIN_EMAIL}`}
              className="font-semibold text-[#5B21B6] underline"
            >
              {ADMIN_EMAIL}
            </a>{' '}
            or calling {storeSettings.phones.join(' / ')}.
          </p>
        </section>
      </div>

      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => onNavigate('terms')}
          className="px-4 py-2 rounded-lg border border-[#D4C3E8] bg-white text-sm font-semibold text-[#1E122B] hover:bg-[#F4EFF8] cursor-pointer"
        >
          Read Terms &amp; Conditions
        </button>
        <button
          type="button"
          onClick={() => onNavigate('shipping')}
          className="px-4 py-2 rounded-lg border border-[#D4C3E8] bg-white text-sm font-semibold text-[#1E122B] hover:bg-[#F4EFF8] cursor-pointer"
        >
          Read Shipping &amp; Returns
        </button>
      </div>
    </section>
  );
}

export function TermsPage({
  onNavigate,
  storeSettings = DEFAULT_STORE_SETTINGS,
  pageContent,
}: LegalPageProps) {
  return (
    <section className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 space-y-8">
      <div className="space-y-3">
        <p className="text-xs uppercase tracking-[0.18em] text-[#9A6E15] font-semibold inline-flex items-center gap-1.5">
          <FileText className="w-3.5 h-3.5" />
          <span>Store Agreement</span>
        </p>
        <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#1E122B]">
          Terms &amp; Conditions
        </h1>
        <p className="text-sm text-[#6B5B7E]">
          {pageContent?.termsUpdatedLabel || 'Last updated: December 6, 2026'} · {storeSettings.brandName}
        </p>
      </div>

      <div className="bg-white border border-[#E8DFF0] rounded-2xl p-6 sm:p-10 space-y-6 text-sm sm:text-base text-[#2F2140] leading-relaxed">
        <section className="space-y-2">
          <h2 className="font-display text-xl font-semibold text-[#1E122B]">
            1. Acceptance of Terms
          </h2>
          <p>
            By browsing, creating an account, or placing an order on gitvarieties.com, you agree to these Terms &amp; Conditions alongside our Privacy Policy and Shipping &amp; Returns Policy.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-xl font-semibold text-[#1E122B]">
            2. Products, Availability &amp; Pricing
          </h2>
          <p>
            All product prices are displayed in Nigerian Naira (₦). We strive to keep stock counts, product descriptions, sizes, and delivery fees accurate at all times. If an item becomes unexpectedly out of stock after you place an order, our team will contact you promptly by phone or WhatsApp to offer an equal replacement or a full refund.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-xl font-semibold text-[#1E122B]">
            3. Orders &amp; Bank Transfer Payment Verification
          </h2>
          <p>
            Payments are accepted via direct bank transfer to our official store account ({storeSettings.bankName} — Account No: {storeSettings.accountNumber}, Account Name: {storeSettings.accountName}). Customers must upload a valid screenshot or PDF transfer receipt during checkout. Orders remain in &ldquo;Pending Verification&rdquo; status until our store confirms receipt of cleared funds, after which the order moves to &ldquo;Confirmed - Preparing for Delivery&rdquo;.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-xl font-semibold text-[#1E122B]">
            4. Delivery, Inspection &amp; Returns
          </h2>
          <p>
            Nationwide delivery fees are clearly calculated at checkout according to your chosen zone or state. Customers should inspect packages upon arrival and report any damaged, missing, or wrong items within 48 hours of delivery so we can arrange a prompt exchange or refund under our Shipping &amp; Returns Policy.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-xl font-semibold text-[#1E122B]">
            5. Customer Accounts &amp; Reviews
          </h2>
          <p>
            You are responsible for keeping your account password confidential and providing accurate phone and street address details for dispatch. Product reviews posted on gitvarieties.com must reflect honest personal experience and must not contain abusive, misleading, or spam content.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-xl font-semibold text-[#1E122B]">
            6. Contact &amp; Dispute Resolution
          </h2>
          <p>
            For any order question, payment verification follow-up, or formal inquiry, please contact us at{' '}
            <a
              href={`mailto:${ADMIN_EMAIL}`}
              className="font-semibold text-[#5B21B6] underline"
            >
              {ADMIN_EMAIL}
            </a>{' '}
            or call {storeSettings.phones.join(' / ')}. These terms are governed by the applicable laws of the Federal Republic of Nigeria.
          </p>
        </section>
      </div>

      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => onNavigate('shipping')}
          className="px-4 py-2 rounded-lg bg-[#5B21B6] text-white text-sm font-semibold hover:bg-[#4C1D95] cursor-pointer"
        >
          View Shipping &amp; Returns
        </button>
        <button
          type="button"
          onClick={() => onNavigate('privacy')}
          className="px-4 py-2 rounded-lg border border-[#D4C3E8] bg-white text-sm font-semibold text-[#1E122B] hover:bg-[#F4EFF8] cursor-pointer"
        >
          Read Privacy Policy
        </button>
      </div>
    </section>
  );
}

export function ShippingReturnsPage({
  onNavigate,
  storeSettings = DEFAULT_STORE_SETTINGS,
  pageContent,
}: LegalPageProps) {
  return (
    <section className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 space-y-8">
      <div className="space-y-3">
        <p className="text-xs uppercase tracking-[0.18em] text-[#9A6E15] font-semibold inline-flex items-center gap-1.5">
          <Truck className="w-3.5 h-3.5" />
          <span>Nationwide Logistics &amp; Care</span>
        </p>
        <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#1E122B]">
          Shipping &amp; Returns Policy
        </h1>
        <p className="text-sm text-[#6B5B7E]">
          {pageContent?.shippingSubtitle ||
            `Fast nationwide dispatch from ${storeSettings.address}`}
        </p>
      </div>

      <div className="bg-white border border-[#E8DFF0] rounded-2xl p-6 sm:p-10 space-y-8 text-sm sm:text-base text-[#2F2140] leading-relaxed">
        <section className="space-y-3">
          <h2 className="font-display text-xl font-semibold text-[#1E122B]">
            1. Estimated Delivery Timelines
          </h2>
          <p>
            Once your bank transfer receipt is verified by our store team, orders are packed carefully and dispatched according to the timelines below:
          </p>
          <ul className="list-disc pl-5 space-y-1.5 text-[#57486B]">
            <li>
              <strong className="text-[#1E122B]">Pickup at Shop (8, Abiodun Aina, Abule Taylor):</strong> Ready same day once payment is confirmed (FREE).
            </li>
            <li>
              <strong className="text-[#1E122B]">Abule Taylor / Abule Egba:</strong> Same day or next business day.
            </li>
            <li>
              <strong className="text-[#1E122B]">Lagos Mainland &amp; Lagos Island:</strong> 1 to 2 business days.
            </li>
            <li>
              <strong className="text-[#1E122B]">Ogun, Oyo, Osun, Ondo &amp; Ekiti States:</strong> 2 to 3 business days via trusted courier partners.
            </li>
            <li>
              <strong className="text-[#1E122B]">Abuja (FCT), Port Harcourt &amp; Other Nigerian States:</strong> 3 to 5 business days depending on destination distance.
            </li>
          </ul>
        </section>

        <section className="space-y-3">
          <h2 className="font-display text-xl font-semibold text-[#1E122B]">
            2. Delivery Fees Schedule
          </h2>
          <div className="border border-[#E8DFF0] rounded-xl overflow-hidden">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F4EFF8] text-[#1E122B] font-semibold">
                <tr>
                  <th className="px-4 py-3">Delivery Location</th>
                  <th className="px-4 py-3 text-right">Fee</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8DFF0]">
                {storeSettings.deliveryLocations.map((zone) => (
                  <tr key={zone.location} className="bg-white">
                    <td className="px-4 py-3 text-[#2F2140]">{zone.location}</td>
                    <td className="px-4 py-3 text-right font-semibold text-[#5B21B6] tabular-nums">
                      {zone.feeNgn === 0 ? 'FREE' : formatNaira(zone.feeNgn)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="space-y-3 pt-2 border-t border-[#E8DFF0]">
          <h2 className="font-display text-xl font-semibold text-[#1E122B] flex items-center gap-2">
            <RefreshCw className="w-5 h-5 text-[#9A6E15]" />
            <span>3. Returns, Exchanges &amp; Refund Process</span>
          </h2>
          <p>
            Customer satisfaction matters deeply to us. If you receive an item that is damaged in transit, defective, or different from what you ordered:
          </p>
          <ol className="list-decimal pl-5 space-y-2 text-[#57486B]">
            <li>
              Contact us within <strong className="text-[#1E122B]">48 hours of delivery</strong> via WhatsApp ({storeSettings.whatsappNumberDisplay}), call ({storeSettings.phones.join(' / ')}), or email ({ADMIN_EMAIL}) with your Order Number (e.g., GV-XXXX) and a clear photo of the item.
            </li>
            <li>
              Eligible fashion items (clothes, bags, shoes, native wears) and household goods must remain unused, unwashed, and in original packaging with tags intact.
            </li>
            <li>
              For hygiene and food safety reasons, opened food items, opened grocery packs, and opened toiletries cannot be returned unless damaged or expired upon arrival.
            </li>
            <li>
              {pageContent?.shippingReturnsNote ||
                'Once approved, we arrange a replacement dispatch or process a full refund back to your Nigerian bank account within 2 to 5 business days.'}
            </li>
          </ol>
        </section>
      </div>

      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => onNavigate('home', 'products-grid')}
          className="px-5 py-2.5 rounded-lg bg-[#5B21B6] text-white text-sm font-semibold hover:bg-[#4C1D95] cursor-pointer"
        >
          Return to Shop
        </button>
        <button
          type="button"
          onClick={() => onNavigate('contact')}
          className="px-5 py-2.5 rounded-lg border border-[#D4C3E8] bg-white text-sm font-semibold text-[#1E122B] hover:bg-[#F4EFF8] cursor-pointer"
        >
          Contact Support Team
        </button>
      </div>
    </section>
  );
}
