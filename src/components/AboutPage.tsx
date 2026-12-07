import React from 'react';
import {
  ArrowRight,
  Award,
  CheckCircle2,
  MapPin,
  ShieldCheck,
  Sparkles,
  Truck,
} from 'lucide-react';
import {
  DEFAULT_STORE_SETTINGS,
  STORE_CONTACT,
  type PagesContentConfig,
  type StoreSettings,
} from '../types';
import { type ActivePage } from './Header';

interface AboutPageProps {
  onNavigate: (page: ActivePage, sectionId?: string) => void;
  storeSettings?: StoreSettings;
  pageContent?: PagesContentConfig;
}

export function AboutPage({
  onNavigate,
  storeSettings = DEFAULT_STORE_SETTINGS,
  pageContent,
}: AboutPageProps) {
  return (
    <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 space-y-12">
      {/* Hero Intro */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
        <div className="lg:col-span-7 space-y-4">
          <p className="text-xs uppercase tracking-[0.18em] text-[#9A6E15] font-semibold">
            {pageContent?.aboutHeroEyebrow || `Our Story · ${storeSettings.tagline}`}
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#1E122B] leading-tight">
            {pageContent?.aboutHeading || `About ${storeSettings.brandName}`}
          </h1>
          <p className="text-base text-[#57486B] leading-relaxed">
            {pageContent?.aboutParagraph1 ||
              `Founded in Lagos State, Nigeria, ${storeSettings.brandName} was built with one clear promise: to give individuals, families, and businesses a dependable one-stop destination where quality meets honest, everyday prices. From our physical store at ${storeSettings.address} to doorsteps across Lagos, Ogun, Oyo, Abuja, Port Harcourt, and every Nigerian state, we help shoppers save time by bringing essential home supplies, fashion, food items, groceries, and toiletries together under one roof.`}
          </p>
          <p className="text-base text-[#57486B] leading-relaxed">
            {pageContent?.aboutParagraph2 ||
              'Our journey started from a real frustration shared by busy Nigerians: having to visit four different markets just to pick up stone-free rice, pure groundnut oil, reliable kitchen flasks, bath toiletries, and a crisp handbag or outfit for the weekend. We set out to bridge that gap with curated, genuinely inspected products priced transparently in Naira (₦), backed by responsive human support on phone and WhatsApp.'}
          </p>
          <div className="pt-2 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('home', 'products-grid')}
              className="h-11 px-6 bg-[#5B21B6] text-white text-sm font-semibold rounded-lg hover:bg-[#4C1D95] inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <span>Shop Our Catalog</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('contact')}
              className="h-11 px-5 border border-[#D4C3E8] bg-white text-[#1E122B] text-sm font-semibold rounded-lg hover:bg-[#F4EFF8] transition-colors cursor-pointer"
            >
              Contact Store Team
            </button>
          </div>
        </div>

        <div className="lg:col-span-5">
          <div className="rounded-2xl overflow-hidden border border-[#E8DFF0] bg-white shadow-sm aspect-square">
            <img
              src={STORE_CONTACT.heroImagePath}
              alt={storeSettings.brandName}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      </div>

      {/* What We Sell */}
      <div className="bg-white border border-[#E8DFF0] rounded-2xl p-6 sm:p-10 space-y-6">
        <div className="max-w-3xl">
          <p className="text-xs uppercase tracking-[0.18em] text-[#9A6E15] font-semibold mb-1.5">
            Six Core Departments
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#1E122B] mb-3">
            What We Sell at {storeSettings.brandName}
          </h2>
          <p className="text-sm sm:text-base text-[#57486B] leading-relaxed">
            Every shelf and category in our store is chosen around real Nigerian household and lifestyle needs. We source from trusted producers, distributors, and skilled tailors so that whether you order a weekly pantry pack or celebratory wear, you receive authentic value.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {[
            {
              title: 'Household Essentials',
              desc: 'Insulated stainless steel vacuum flasks, plush 100% cotton bath towels, airtight ceramic food canisters, and practical daily home organization tools.',
            },
            {
              title: 'Fashion & Nigerian Native Wears',
              desc: 'Structured leather handbags, sneakers, heels, cotton T-shirts, denim, and evening gowns — plus a dedicated Native Wears section featuring Ankara, Aso-Oke, French Lace, Senator Wear, Agbada, and Kaftan.',
            },
            {
              title: 'Food Items',
              desc: 'Clean stone-free Nigerian parboiled rice, pure cholesterol-free groundnut cooking oil, palm oil, picked beans, and cooking staples packed hygienically.',
            },
            {
              title: 'Grocery & Provisions',
              desc: 'Creamy milk tins, instant chicken noodles, rich tomato paste, granulated sugar, tea, coffee, and family pantry packs with long expiry dates.',
            },
            {
              title: 'Toiletries & Personal Care',
              desc: 'Gentle moisturizing body wash, cocoa body lotion, family bath soaps, oral care, and soft tissue packs suited for Nigeria’s warm climate.',
            },
            {
              title: 'Gift Hampers & Much More',
              desc: 'Ready-to-present purple ribbon variety hampers, scented glass candles, insulated lunch totes, and classic gift sets for birthdays, weddings, and corporate appreciation.',
            },
          ].map((dept) => (
            <div
              key={dept.title}
              className="p-5 rounded-xl bg-[#FAF8FB] border border-[#E8DFF0] space-y-2"
            >
              <h3 className="font-display text-lg font-semibold text-[#1E122B] flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#5B21B6] shrink-0" />
                <span>{dept.title}</span>
              </h3>
              <p className="text-sm text-[#57486B] leading-relaxed">
                {dept.desc}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Why Customers Trust Us */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {[
          {
            icon: <Sparkles className="w-5 h-5 text-[#9A6E15]" />,
            title: 'Inspected Quality',
            body: 'Every food pack, fashion item, and household set is checked carefully before dispatch so what you see online is exactly what arrives.',
          },
          {
            icon: <Award className="w-5 h-5 text-[#5B21B6]" />,
            title: 'Honest Naira Prices',
            body: 'Clear pricing in Nigerian Naira (₦) with zero hidden platform markups, helping families stretch every shopping budget.',
          },
          {
            icon: <Truck className="w-5 h-5 text-[#9A6E15]" />,
            title: 'Nationwide Reach',
            body: 'Fast dispatch from Abule Taylor, Lagos to Mainland, Island, Ogun, Oyo, Ondo, Ekiti, Abuja, Port Harcourt, and all states.',
          },
          {
            icon: <ShieldCheck className="w-5 h-5 text-[#5B21B6]" />,
            title: 'Verified Payments',
            body: 'Direct Moniepoint bank transfer with instant receipt upload and live order verification updates right inside your Account.',
          },
        ].map((card) => (
          <div
            key={card.title}
            className="bg-white border border-[#E8DFF0] rounded-xl p-6 space-y-2.5"
          >
            <div className="w-10 h-10 rounded-lg bg-[#F4EFF8] flex items-center justify-center">
              {card.icon}
            </div>
            <h3 className="font-display text-lg font-semibold text-[#1E122B]">
              {card.title}
            </h3>
            <p className="text-sm text-[#57486B] leading-relaxed">{card.body}</p>
          </div>
        ))}
      </div>

      {/* Visit Store */}
      <div className="bg-[#1E122B] text-white rounded-2xl p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-2">
          <p className="text-xs uppercase tracking-[0.18em] text-[#DFC484] font-semibold flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5" />
            <span>Physical Store &amp; Pickup Hub</span>
          </p>
          <h2 className="font-display text-2xl font-semibold">
            Visit Us at {storeSettings.address}
          </h2>
          <p className="text-sm text-[#D6CBE3]">
            Open Monday – Saturday, 8:30 AM – 7:00 PM WAT. Call {storeSettings.phones.join(' / ')} or email gitvarieties@gmail.com.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('shipping')}
          className="h-11 px-5 bg-[#C9972C] text-[#1E122B] text-sm font-bold rounded-lg hover:bg-[#DFC484] transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          View Shipping &amp; Returns
        </button>
      </div>
    </section>
  );
}
