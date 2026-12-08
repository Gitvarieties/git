import React, { useState } from 'react';
import { ArrowRight, Globe, MapPin, Phone } from 'lucide-react';
import { STORE_CONTACT, type ProductCategory, type StoreSettings } from '../types';

interface HomeShowcaseHeroProps {
  storeSettings: StoreSettings;
  heroImageUrl?: string;
  onSelectCategory: (category: ProductCategory) => void;
  onShopNow: () => void;
}

interface WhatWeSellItem {
  label: string;
  targetCategory: ProductCategory;
  icon: React.ReactNode;
}

function HouseholdIcon() {
  return (
    <svg viewBox="0 0 64 64" fill="none" className="w-10 h-10" aria-hidden="true">
      <path
        d="M22 31L33 21L44 31V47H22V31Z"
        stroke="#4C1D95"
        strokeWidth="2.6"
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
        strokeWidth="2.4"
        fill="#FFFFFF"
      />
      <path d="M13.5 25V21H18.5V25" stroke="#4C1D95" strokeWidth="2.4" />
      <rect
        x="43"
        y="27"
        width="10"
        height="20"
        rx="2"
        stroke="#4C1D95"
        strokeWidth="2.4"
        fill="#FFFFFF"
      />
      <path d="M46 27V23H50V27" stroke="#4C1D95" strokeWidth="2.4" />
    </svg>
  );
}

function FoodItemsIcon() {
  return (
    <svg viewBox="0 0 64 64" fill="none" className="w-10 h-10" aria-hidden="true">
      <path
        d="M20 22L24 14L30 22M35 22L40 13L45 22"
        stroke="#C9972C"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect
        x="16"
        y="22"
        width="32"
        height="28"
        rx="3"
        fill="#4C1D95"
      />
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
    <svg viewBox="0 0 64 64" fill="none" className="w-10 h-10" aria-hidden="true">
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
    <svg viewBox="0 0 64 64" fill="none" className="w-10 h-10" aria-hidden="true">
      <path
        d="M27 14H39M32 14V20M28 20H36"
        stroke="#4C1D95"
        strokeWidth="2.8"
        strokeLinecap="round"
      />
      <rect
        x="22"
        y="22"
        width="20"
        height="29"
        rx="6"
        fill="#4C1D95"
      />
      <rect
        x="26.5"
        y="29"
        width="11"
        height="14"
        rx="3"
        fill="#FFFFFF"
      />
      <path
        d="M32 32.5C33.8 34.8 34.5 36.2 34.5 37.5C34.5 38.9 33.4 40 32 40C30.6 40 29.5 38.9 29.5 37.5C29.5 36.2 30.2 34.8 32 32.5Z"
        fill="#4C1D95"
      />
    </svg>
  );
}

function BagsIcon() {
  return (
    <svg viewBox="0 0 64 64" fill="none" className="w-10 h-10" aria-hidden="true">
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
      <rect x="29" y="33" width="6" height="5" rx="1.2" fill="#FFFFFF" />
    </svg>
  );
}

function ClothIcon() {
  return (
    <svg viewBox="0 0 64 64" fill="none" className="w-10 h-10" aria-hidden="true">
      <rect x="14" y="18" width="36" height="9" rx="3" fill="#4C1D95" />
      <rect x="14" y="29" width="36" height="9" rx="3" fill="#5B21B6" />
      <rect x="14" y="40" width="36" height="9" rx="3" fill="#4C1D95" />
      <path
        d="M25 18L29 24H35L39 18"
        stroke="#FFFFFF"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M16 33.5H48M16 44.5H48" stroke="#FAF8FB" strokeWidth="1.5" />
    </svg>
  );
}

function ShoesIcon() {
  return (
    <svg viewBox="0 0 64 64" fill="none" className="w-10 h-10" aria-hidden="true">
      <path
        d="M13 38C13 35 16 31 20 29L27 25L33 30C37 32 45 33 49 36C51 37.5 51 41 48 41H14C13.4 41 13 40 13 38Z"
        fill="#4C1D95"
      />
      <path
        d="M14 43H49"
        stroke="#4C1D95"
        strokeWidth="2.8"
        strokeLinecap="round"
      />
      <path
        d="M26 28L30 32M30 29L34 33"
        stroke="#FFFFFF"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

function GroundnutOilIcon() {
  return (
    <svg viewBox="0 0 64 64" fill="none" className="w-10 h-10" aria-hidden="true">
      <rect x="27" y="12" width="10" height="5" rx="1.5" fill="#4C1D95" />
      <path
        d="M27 17H37L41 25V48C41 49.7 39.7 51 38 51H26C24.3 51 23 49.7 23 48V25L27 17Z"
        fill="#4C1D95"
      />
      <rect x="26" y="29" width="12" height="14" rx="2" fill="#FFFFFF" />
      <path
        d="M32 32C34 34.4 35 36 35 37.5C35 39.2 33.7 40.5 32 40.5C30.3 40.5 29 39.2 29 37.5C29 36 30 34.4 32 32Z"
        fill="#C9972C"
      />
    </svg>
  );
}

const WHAT_WE_SELL_ITEMS: WhatWeSellItem[] = [
  {
    label: 'Household Essentials',
    targetCategory: 'Household Essentials',
    icon: <HouseholdIcon />,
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
  {
    label: 'Toiletries',
    targetCategory: 'Toiletries',
    icon: <ToiletriesIcon />,
  },
  {
    label: 'Bags',
    targetCategory: 'Fashion - Bags, Clothes, Shoes and More',
    icon: <BagsIcon />,
  },
  {
    label: 'Cloth',
    targetCategory: 'Fashion - Bags, Clothes, Shoes and More',
    icon: <ClothIcon />,
  },
  {
    label: 'Shoes',
    targetCategory: 'Fashion - Bags, Clothes, Shoes and More',
    icon: <ShoesIcon />,
  },
  {
    label: 'Groundnut Oil',
    targetCategory: 'Food Items',
    icon: <GroundnutOilIcon />,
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
      aria-label="Welcome to Git Varieties Store"
      className="bg-gradient-to-b from-[#3B0764] via-[#4C1D95] to-[#2E1065] border-b border-[#321E47] px-3 sm:px-6 lg:px-8 py-5 sm:py-8"
    >
      <div className="max-w-4xl mx-auto">
        {/* White Card Inside Purple Border */}
        <div className="bg-white rounded-[26px] sm:rounded-[32px] border-[3px] border-[#6D28D9]/45 shadow-2xl overflow-hidden">
          {/* 1. Centered Round Git Varieties Store Logo + Tagline */}
          <div className="pt-6 sm:pt-8 pb-4 sm:pb-5 px-4 text-center bg-white">
            <div className="w-20 h-20 sm:w-24 sm:h-24 mx-auto rounded-full overflow-hidden border-[3px] border-[#C9972C] shadow-md bg-[#2E1065]">
              <img
                src={STORE_CONTACT.logoPath}
                alt={`${storeSettings.brandName} Logo`}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>

            <p className="mt-3 text-[11px] sm:text-xs font-bold tracking-[0.26em] text-[#7C560A] uppercase">
              SHOP &bull; SMART &bull; LIVE BETTER
            </p>
          </div>

          {/* 2. Wide Clean Hero Photo */}
          <div className="relative w-full aspect-[2.16/1] overflow-hidden bg-[#F4EFF8] border-y border-[#E8DFF0]">
            {!heroImgFailed ? (
              isDefaultShowcaseDesignImg ? (
                <img
                  src={resolvedHeroSrc}
                  alt="Welcome to Git Varieties Store in Lagos, Nigeria"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgFailed(true)}
                  className="absolute left-1/2 top-0 w-[106.4%] max-w-none h-auto -translate-x-1/2 -translate-y-[19.35%] pointer-events-none select-none"
                />
              ) : (
                <img
                  src={resolvedHeroSrc}
                  alt="Welcome to Git Varieties Store in Lagos, Nigeria"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgFailed(true)}
                  className="w-full h-full object-cover block"
                />
              )
            ) : (
              <div className="w-full h-full bg-gradient-to-r from-[#4C1D95] via-[#5B21B6] to-[#2E1065] flex flex-col items-center justify-center text-white px-6 text-center">
                <p className="font-display text-xl sm:text-3xl font-bold">
                  GIT VARIETIES STORE
                </p>
                <p className="text-xs sm:text-sm text-[#FCD34D] mt-1">
                  Quality Products &bull; Great Prices
                </p>
              </div>
            )}
          </div>

          {/* 3. Heading: WELCOME TO GIT VARIETIES STORE */}
          <div className="pt-6 sm:pt-8 px-4 sm:px-8 text-center">
            <p className="text-xs sm:text-sm font-semibold tracking-[0.16em] text-[#1E122B] uppercase">
              WELCOME TO
            </p>
            <h1
              className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight text-[#4C1D95] mt-1"
              style={{ textWrap: 'balance' }}
            >
              GIT VARIETIES STORE
            </h1>
            <div
              aria-hidden="true"
              className="w-24 h-1 rounded-full bg-gradient-to-r from-[#C9972C] via-[#FCD34D] to-[#C9972C] mx-auto my-2.5"
            />
            <p className="text-sm sm:text-base font-medium text-[#1E122B]">
              Shop quality products in Lagos, Nigeria.
            </p>
          </div>

          {/* 4. Section: WHAT WE SELL with 8 Purple & Gold Icons */}
          <div className="pt-6 pb-8 sm:pb-10 px-4 sm:px-10">
            <h2 className="text-xs sm:text-sm font-bold tracking-[0.18em] text-[#5B21B6] uppercase text-center mb-5">
              WHAT WE SELL
            </h2>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 sm:gap-5 max-w-2xl mx-auto">
              {WHAT_WE_SELL_ITEMS.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => onSelectCategory(item.targetCategory)}
                  className="group flex flex-col items-center text-center cursor-pointer focus-visible:outline-2 focus-visible:outline-[#5B21B6] rounded-xl p-1"
                >
                  <span className="w-20 h-20 sm:w-[88px] sm:h-[88px] rounded-2xl bg-[#FAF8FB] border-[1.75px] border-[#4C1D95]/75 ring-1 ring-[#C9972C]/55 shadow-xs flex items-center justify-center transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:border-[#5B21B6] group-hover:ring-[#C9972C] group-hover:shadow-md">
                    {item.icon}
                  </span>
                  <span className="mt-2 text-xs sm:text-sm font-medium text-[#1E122B] group-hover:text-[#5B21B6] leading-tight">
                    {item.label}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* 5. Purple Banner Footer matching Picture 1: Contact + Quality Products • Great Prices */}
        <div className="pt-5 px-2 sm:px-4 text-white space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs sm:text-sm text-[#F4EFF8]">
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

          <div className="px-4 sm:px-6 py-3 rounded-2xl bg-gradient-to-r from-[#2E1065] via-[#4C1D95] to-[#5B21B6] border border-[#C9972C]/70 shadow-lg flex flex-wrap items-center justify-between gap-3">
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
