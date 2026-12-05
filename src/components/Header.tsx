import React from 'react';
import { Menu, Search, ShoppingBag, X } from 'lucide-react';
import { STORE_CONTACT } from '../types';

export type ActivePage = 'home' | 'contact' | 'admin' | 'me';

interface HeaderProps {
  activePage: ActivePage;
  onNavigate: (page: ActivePage, sectionId?: string) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  cartCount: number;
  onOpenCart: () => void;
  brandName?: string;
}

export function Header({
  activePage,
  onNavigate,
  searchQuery,
  onSearchChange,
  cartCount,
  onOpenCart,
  brandName = STORE_CONTACT.brandName,
}: HeaderProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);

  const handleLinkClick = (page: ActivePage, sectionId?: string) => {
    setMobileMenuOpen(false);
    onNavigate(page, sectionId);
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-[#E8DFF0]">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2.5 sm:gap-6">
        {/* Zone 1: Logo + Brand Name */}
        <button
          type="button"
          onClick={() => handleLinkClick('home')}
          className="flex items-center gap-2 text-left cursor-pointer shrink-0 max-w-[46vw] sm:max-w-none focus-visible:outline-2 focus-visible:outline-[#5B21B6] rounded-md"
        >
          <img
            src={STORE_CONTACT.logoPath}
            alt={brandName}
            referrerPolicy="no-referrer"
            className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg object-contain bg-white border border-[#E8DFF0] p-0.5 shrink-0"
          />
          <span className="font-display text-xs sm:text-base lg:text-lg font-bold tracking-tight text-[#1E122B] truncate whitespace-nowrap">
            {brandName}
          </span>
        </button>

        {/* Zone 2: Search Bar + Clean Single-line Public Nav Links */}
        <div className="flex-1 max-w-lg flex items-center gap-5 min-w-0">
          <div className="relative flex-1 min-w-0">
            <Search
              className="w-4 h-4 text-[#6B5B7E] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => {
                onSearchChange(e.target.value);
                if (activePage !== 'home') {
                  onNavigate('home', 'catalog');
                }
              }}
              placeholder="Search Essentials, Fashion, Food, Grocery..."
              aria-label="Search products"
              className="w-full h-10 pl-9 pr-3 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg text-[#1E122B] placeholder:text-[#7A6B8D] focus:outline-none focus:border-[#5B21B6] focus:bg-white transition-colors"
            />
          </div>

          <nav
            aria-label="Primary Navigation"
            className="hidden lg:flex items-center gap-5 text-sm font-medium text-[#4A3B5C]"
          >
            <button
              type="button"
              onClick={() => handleLinkClick('home', 'catalog')}
              className={`whitespace-nowrap shrink-0 cursor-pointer hover:text-[#5B21B6] transition-colors ${
                activePage === 'home' ? 'text-[#5B21B6] underline underline-offset-4' : ''
              }`}
            >
              Shop
            </button>
            <button
              type="button"
              onClick={() => handleLinkClick('contact')}
              className={`whitespace-nowrap shrink-0 cursor-pointer hover:text-[#5B21B6] transition-colors ${
                activePage === 'contact' ? 'text-[#5B21B6] underline underline-offset-4' : ''
              }`}
            >
              Contact Us
            </button>
            <button
              type="button"
              onClick={() => handleLinkClick('me')}
              className={`whitespace-nowrap shrink-0 cursor-pointer hover:text-[#5B21B6] transition-colors ${
                activePage === 'me' ? 'text-[#5B21B6] underline underline-offset-4' : ''
              }`}
            >
              Me
            </button>
          </nav>
        </div>

        {/* Zone 3: Cart Action + Mobile Menu Trigger */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenCart}
            className="relative inline-flex items-center gap-1.5 h-10 px-3 sm:px-4 bg-[#5B21B6] text-white text-xs sm:text-sm font-medium rounded-lg hover:bg-[#4C1D95] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            aria-label={`Open shopping cart with ${cartCount} items`}
          >
            <ShoppingBag className="w-4 h-4" aria-hidden="true" />
            <span className="hidden sm:inline">Cart</span>
            <span className="tabular-nums font-semibold">({cartCount})</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="lg:hidden inline-flex items-center justify-center w-10 h-10 border border-[#E2D6EE] rounded-lg text-[#1E122B] hover:bg-[#F4EFF8] transition-colors cursor-pointer"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <nav
          aria-label="Mobile Navigation"
          className="lg:hidden border-t border-[#E8DFF0] bg-white px-4 py-3 flex items-center justify-around gap-4 text-sm font-medium text-[#1E122B]"
        >
          <button
            type="button"
            onClick={() => handleLinkClick('home', 'catalog')}
            className={`py-2 px-3 rounded-md whitespace-nowrap ${
              activePage === 'home' ? 'text-[#5B21B6] bg-[#F4EFF8]' : ''
            }`}
          >
            Shop
          </button>
          <button
            type="button"
            onClick={() => handleLinkClick('contact')}
            className={`py-2 px-3 rounded-md whitespace-nowrap ${
              activePage === 'contact' ? 'text-[#5B21B6] bg-[#F4EFF8]' : ''
            }`}
          >
            Contact Us
          </button>
          <button
            type="button"
            onClick={() => handleLinkClick('me')}
            className={`py-2 px-3 rounded-md whitespace-nowrap ${
              activePage === 'me' ? 'text-[#5B21B6] bg-[#F4EFF8]' : ''
            }`}
          >
            Me
          </button>
        </nav>
      )}
    </header>
  );
}
