import React, { useState } from 'react';
import { ArrowRight, Globe, MapPin, Phone } from 'lucide-react';
import {
  STORE_CONTACT,
  type BeautySubCategory,
  type ProductCategory,
  type StoreSettings,
} from '../types';

interface HomeShowcaseHeroProps {
  storeSettings: StoreSettings;
  heroImageUrl?: string;
  onSelectCategory: (
    category: ProductCategory,
    beautySub?: BeautySubCategory
  ) => void;
  onShopNow: () => void;
}

interface WhatWeSellItem {
  label: string;
  targetCategory: ProductCategory;
  beautySub?: BeautySubCategory;
  icon: React.ReactNode;
}

function HouseholdIcon() {
  return (
    <svg viewBox="0 0 64 64" fill="none" className="w-6 h-6 sm:w-7 sm:h-7" aria-hidden="true">
      <path
        d="M22 31L33 21L44 31V47H22V31Z"
        stroke="#4C1D95"
        strokeWidth="2.8"
        strokeLinejoin="round"
      />
      <path d="M29 47V37H37V47" fill="#4C1D95" />
      <rect
        x="11"
        y="25"
        width="10"
        height="22"
        rx="2.5"
        stroke="#4C1D95"
        strokeWidth="2.6"
        fill="#FFFFFF"
      />
      <path d="M13.5 25V21H18.5V25" stroke="#4C1D95" strokeWidth="2.6" />
      <rect
        x="43"
        y="27"
        width="10"
        height="20"
        rx="2"
        stroke="#4C1D95"
        strokeWidth="2.6"
        fill="#FFFFFF"
      />
      <path d="M46 27V23H50V27" stroke="#4C1D95" strokeWidth="2.6" />
    </svg>
  );
}

function FashionIcon() {
  return (
    <svg viewBox="0 0 64 64" fill="none" className="w-6 h-6 sm:w-7 sm:h-7" aria-hidden="true">
      <path
        d="M24 25V20C24 15.6 27.6 12 32 12C36.4 12 40 15.6 40 20V25"
        stroke="#4C1D95"
        strokeWidth="2.8"
        strokeLinecap="round"
      />
      <path
        d="M16 25H48L51 48C51 49.7 49.7 51 48 51H16C14.3 51 13 49.7 13 48L16 25Z"
        fill="#4C1D95"
      />
      <path
        d="M17 31C23 36 41 36 47 31"
        stroke="#FFFFFF"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <rect x="29" y="33" width="6" height="5" rx="1.2" fill="#FCD34D" />
    </svg>
  );
}

function FoodItemsIcon() {
  return (
    <svg viewBox="0 0 64 64" fill="none" className="w-6 h-6 sm:w-7 sm:h-7" aria-hidden="true">
      <path
        d="M20 22L24 14L30 22M35 22L40 13L45 22"
        stroke="#C9972C"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect x="16" y="22" width="32" height="28" rx="3" fill="#4C1D95" />
      <path
        d="M25 35C25 32.8 26.8 31 29 31H35C37.2 31 39 32.8 39 35C39 37.2 37.2 39 35 39H29C26.8 39 25 37.2 25 35Z"
        stroke="#FFFFFF"
        strokeWidth="2.2"
      />
      <path d="M26 43H38" stroke="#FCD34D" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

function GroceryIcon() {
  return (
    <svg viewBox="0 0 64 64" fill="none" className="w-6 h-6 sm:w-7 sm:h-7" aria-hidden="true">
      <path
        d="M12 18H19L24 41H47L52 24H21"
        stroke="#4C1D95"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M25 30H49M26 35H48M32 24V41M40 24V41" stroke="#4C1D95" strokeWidth="1.9" />
      <rect
        x="38"
        y="15"
        width="7"
        height="9"
        rx="1.5"
        stroke="#4C1D95"
        strokeWidth="2.2"
        fill="#FAF8FB"
      />
      <circle cx="27" cy="47" r="3" fill="#4C1D95" />
      <circle cx="44" cy="47" r="3" fill="#4C1D95" />
    </svg>
  );
}

function ToiletriesIcon() {
  return (
    <svg viewBox="0 0 64 64" fill="none" className="w-6 h-6 sm:w-7 sm:h-7" aria-hidden="true">
      <path
        d="M27 14H39M32 14V20M28 20H36"
        stroke="#4C1D95"
        strokeWidth="2.8"
        strokeLinecap="round"
      />
      <rect x="22" y="22" width="20" height="29" rx="6" fill="#4C1D95" />
      <rect x="26.5" y="29" width="11" height="14" rx="3" fill="#FFFFFF" />
      <path
        d="M32 32.5C33.8 34.8 34.5 36.2 34.5 37.5C34.5 38.9 33.4 40 32 40C30.6 40 29.5 38.9 29.5 37.5C29.5 36.2 30.2 34.8 32 32.5Z"
        fill="#4C1D95"
      />
    </svg>
  );
}

function BeautyIcon() {
  return (
    <svg viewBox="0 0 64 64" fill="none" className="w-6 h-6 sm:w-7 sm:h-7" aria-hidden="true">
      <rect x="22" y="31" width="20" height="19" rx="3" fill="#4C1D95" />
      <rect x="25" y="21" width="14" height="10" rx="1.5" fill="#C9972C" />
      <path
        d="M27 21V14C27 12.2 32.5 11 37 14.5V21"
        fill="#4C1D95"
      />
      <path d="M27 39H37" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function SkincareIcon() {
  return (
    <svg viewBox="0 0 64 64" fill="none" className="w-6 h-6 sm:w-7 sm:h-7" aria-hidden="true">
      <rect x="27" y="13" width="10" height="6" rx="1.5" fill="#4C1D95" />
      <path
        d="M25 22C25 20.3 26.3 19 28 19H36C37.7 19 39 20.3 39 22V25L43 29V47C43 49.2 41.2 51 39 51H25C22.8 51 21 49.2 21 47V29L25 25V22Z"
        fill="#4C1D95"
      />
      <rect x="25" y="32" width="14" height="12" rx="2.5" fill="#FFFFFF" />
      <path
        d="M32 34.5C33.6 36.5 34.2 37.8 34.2 39C34.2 40.3 33.2 41.3 32 41.3C30.8 41.3 29.8 40.3 29.8 39C29.8 37.8 30.4 36.5 32 34.5Z"
        fill="#C9972C"
      />
    </svg>
  );
}

function SportsFitnessIcon() {
  return (
    <svg viewBox="0 0 64 64" fill="none" className="w-6 h-6 sm:w-7 sm:h-7" aria-hidden="true">
      <rect x="10" y="23" width="6" height="18" rx="2" fill="#4C1D95" />
      <rect x="17" y="19" width="6" height="26" rx="2" fill="#5B21B6" />
      <rect x="23" y="29" width="18" height="6" rx="1.5" fill="#C9972C" />
      <rect x="41" y="19" width="6" height="26" rx="2" fill="#5B21B6" />
      <rect x="48" y="23" width="6" height="18" rx="2" fill="#4C1D95" />
    </svg>
  );
}

function ToysGamesIcon() {
  return (
    <svg viewBox="0 0 64 64" fill="none" className="w-6 h-6 sm:w-7 sm:h-7" aria-hidden="true">
      <rect
        x="12"
        y="22"
        width="40"
        height="24"
        rx="10"
        fill="#4C1D95"
      />
      <path d="M22 29V39M17 34H27" stroke="#FFFFFF" strokeWidth="2.8" strokeLinecap="round" />
      <circle cx="40" cy="31" r="2.6" fill="#FCD34D" />
      <circle cx="45" cy="36" r="2.6" fill="#FFFFFF" />
      <path d="M32 22V15" stroke="#C9972C" strokeWidth="2.6" strokeLinecap="round" />
      <circle cx="32" cy="14" r="2.5" fill="#C9972C" />
    </svg>
  );
}

function AndMuchMoreIcon() {
  return (
    <svg viewBox="0 0 64 64" fill="none" className="w-6 h-6 sm:w-7 sm:h-7" aria-hidden="true">
      <rect x="16" y="25" width="32" height="25" rx="3" fill="#4C1D95" />
      <rect x="14" y="19" width="36" height="8" rx="2" fill="#5B21B6" />
      <path d="M32 19V50M16 25H48" stroke="#FCD34D" strokeWidth="2.8" />
      <path
        d="M32 19C28 19 24 16 25.5 13C27 10.5 31 13 32 19ZM32 19C36 19 40 16 38.5 13C37 10.5 33 13 32 19Z"
        stroke="#C9972C"
        strokeWidth="2.4"
        fill="#FCD34D"
      />
    </svg>
  );
}

const WHAT_WE_SELL_CATEGORIES: WhatWeSellItem[] = [
  // Row 1: Household Essentials, Fashion - Bags, Clothes, Shoes and More, Food Items, Grocery
  {
    label: 'Household Essentials',
    targetCategory: 'Household Essentials',
    icon: <HouseholdIcon />,
  },
  {
    label: 'Fashion - Bags, Clothes, Shoes and More',
    targetCategory: 'Fashion - Bags, Clothes, Shoes and More',
    icon: <FashionIcon />,
  },
  {
    label: 'Food Items',
    targetCategory: 'Food Items',
    icon: <FoodItemsIcon />,
  },
  {
    label: 'Grocery',
    targetCategory: 'Grocery',
    icon: <GroceryIcon />,
  },
  // Row 2: Toiletries, Beauty, Skincare, Sports and Fitness
  {
    label: 'Toiletries',
    targetCategory: 'Toiletries',
    icon: <ToiletriesIcon />,
  },
  {
    label: 'Beauty',
    targetCategory: 'Beauty',
    icon: <BeautyIcon />,
  },
  {
    label: 'Skincare',
    targetCategory: 'Beauty',
    beautySub: 'Skin Care',
    icon: <SkincareIcon />,
  },
  {
    label: 'Sports and Fitness',
    targetCategory: 'Sports and Fitness',
    icon: <SportsFitnessIcon />,
  },
  // Row 3: Toys and Games, And Much More
  {
    label: 'Toys and Games',
    targetCategory: 'Toys and Games',
    icon: <ToysGamesIcon />,
  },
  {
    label: 'And Much More',
    targetCategory: 'And Much More',
    icon: <AndMuchMoreIcon />,
  },
];

export function HomeShowcaseHero({
  storeSettings,
  heroImageUrl,
  onSelectCategory,
  onShopNow,
}: HomeShowcaseHeroProps) {
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  const resolvedHeroSrc = heroImageUrl || STORE_CONTACT.heroImagePath;
  const isDefaultShowcaseDesignImg =
    resolvedHeroSrc === STORE_CONTACT.heroImagePath ||
    resolvedHeroSrc === '/assets/aistudio/New-homepage-design_bf13c1d2.jpg';

  return (
    <section
      aria-label="Welcome to Git Varieties and Essentials Store"
      className="bg-gradient-to-b from-[#3B0764] via-[#4C1D95] to-[#2E1065] border-b border-[#321E47] px-3 sm:px-6 lg:px-8 py-4 sm:py-7"
    >
      <div className="max-w-4xl mx-auto">
        {/* White Card Inside Purple Border */}
        <div className="bg-white rounded-[26px] sm:rounded-[32px] border-[3px] border-[#6D28D9]/45 shadow-2xl overflow-hidden">
          {/* 1. Centered Round Git Varieties and Essentials Store Logo + Tagline */}
          <div className="pt-5 sm:pt-7 pb-3.5 sm:pb-4 px-4 text-center bg-white">
            <div className="w-18 h-18 sm:w-22 sm:h-22 mx-auto rounded-full overflow-hidden border-[3px] border-[#C9972C] shadow-md bg-[#2E1065]">
              <img
                src={STORE_CONTACT.logoPath}
                alt="Git Varieties and Essentials Store Logo"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>

            <p className="mt-2.5 text-[11px] sm:text-xs font-bold tracking-[0.26em] text-[#7C560A] uppercase">
              SHOP &bull; SMART &bull; LIVE BETTER
            </p>
          </div>

          {/* 2. Wide Clean Hero Photo */}
          <div className="relative w-full aspect-[2.16/1] overflow-hidden bg-[#F4EFF8] border-y border-[#E8DFF0]">
            {!heroImgFailed ? (
              isDefaultShowcaseDesignImg ? (
                <img
                  src={resolvedHeroSrc}
                  alt="Welcome to Git Varieties and Essentials Store in Lagos, Nigeria"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgFailed(true)}
                  className="absolute left-1/2 top-0 w-[106.4%] max-w-none h-auto -translate-x-1/2 -translate-y-[19.35%] pointer-events-none select-none"
                />
              ) : (
                <img
                  src={resolvedHeroSrc}
                  alt="Welcome to Git Varieties and Essentials Store in Lagos, Nigeria"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgFailed(true)}
                  className="w-full h-full object-cover block"
                />
              )
            ) : (
              <div className="w-full h-full bg-gradient-to-r from-[#4C1D95] via-[#5B21B6] to-[#2E1065] flex flex-col items-center justify-center text-white px-6 text-center">
                <p className="font-display text-lg sm:text-2xl font-bold">
                  GIT VARIETIES AND ESSENTIALS STORE
                </p>
                <p className="text-xs sm:text-sm text-[#FCD34D] mt-1">
                  Quality Products &bull; Great Prices
                </p>
              </div>
            )}
          </div>

          {/* 3. Heading: WELCOME TO GIT VARIETIES AND ESSENTIALS STORE */}
          <div className="pt-5 sm:pt-6 px-4 sm:px-8 text-center">
            <p className="text-[11px] sm:text-xs font-semibold tracking-[0.16em] text-[#1E122B] uppercase">
              WELCOME TO
            </p>
            <h1
              className="font-display text-xl sm:text-3xl font-extrabold tracking-tight text-[#4C1D95] mt-1"
              style={{ textWrap: 'balance' }}
            >
              GIT VARIETIES AND ESSENTIALS STORE
            </h1>
            <div
              aria-hidden="true"
              className="w-20 h-1 rounded-full bg-gradient-to-r from-[#C9972C] via-[#FCD34D] to-[#C9972C] mx-auto my-2"
            />
            <p className="text-xs sm:text-sm font-medium text-[#1E122B]">
              Shop quality products in Lagos, Nigeria.
            </p>
          </div>

          {/* 4. Compact WHAT WE SELL: 4 in a row, 2 rows only */}
          <div className="pt-4 pb-6 sm:pb-7 px-3 sm:px-8">
            <h2 className="text-[11px] sm:text-xs font-bold tracking-[0.18em] text-[#5B21B6] uppercase text-center mb-3">
              WHAT WE SELL
            </h2>

            <div className="grid grid-cols-4 gap-2 sm:gap-3 max-w-2xl mx-auto">
              {WHAT_WE_SELL_CATEGORIES.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => onSelectCategory(item.targetCategory, item.beautySub)}
                  className="group flex flex-col items-center text-center cursor-pointer focus-visible:outline-2 focus-visible:outline-[#5B21B6] rounded-xl p-0.5 sm:p-1"
                >
                  <span className="w-11 h-11 sm:w-14 sm:h-14 rounded-xl bg-[#FAF8FB] border border-[#4C1D95]/70 ring-1 ring-[#C9972C]/50 shadow-2xs flex items-center justify-center transition-transform duration-150 group-hover:-translate-y-0.5 group-hover:border-[#5B21B6] group-hover:ring-[#C9972C]">
                    {item.icon}
                  </span>
                  <span className="mt-1 text-[10px] sm:text-xs font-medium text-[#1E122B] group-hover:text-[#5B21B6] leading-tight">
                    {item.label}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* 5. Purple Banner Footer: Contact + Quality Products • Great Prices */}
        <div className="pt-4 px-2 sm:px-4 text-white space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-xs text-[#F4EFF8]">
            <div className="flex items-start gap-2">
              <MapPin className="w-4 h-4 text-[#FCD34D] shrink-0 mt-0.5" aria-hidden="true" />
              <span>{storeSettings.address}</span>
            </div>
            <div className="flex items-center gap-2 md:justify-center tabular-nums">
              <Phone className="w-4 h-4 text-[#FCD34D] shrink-0" aria-hidden="true" />
              <span>{storeSettings.phones.join(' • ')}</span>
            </div>
            <div className="flex items-center gap-2 md:justify-end">
              <Globe className="w-4 h-4 text-[#FCD34D] shrink-0" aria-hidden="true" />
              <span>gitvarieties.com &bull; IG: @itunuiyantan</span>
            </div>
          </div>

          <div className="px-4 sm:px-6 py-2.5 rounded-2xl bg-gradient-to-r from-[#2E1065] via-[#4C1D95] to-[#5B21B6] border border-[#C9972C]/70 shadow-lg flex flex-wrap items-center justify-between gap-3">
            <p className="font-display text-sm sm:text-base font-bold tracking-tight">
              <span className="text-white">Quality Products</span>
              <span className="mx-2 text-[#FCD34D]" aria-hidden="true">
                &bull;
              </span>
              <span className="text-[#FCD34D]">Great Prices</span>
            </p>

            <button
              type="button"
              onClick={onShopNow}
              className="h-9 px-5 rounded-full bg-[#C9972C] hover:bg-[#DFC484] text-[#1E122B] text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>Shop Now</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
