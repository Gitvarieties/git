import React from 'react';
import { Grid, Home, ShoppingBag, ShoppingCart, User } from 'lucide-react';

export type BottomNavTab = 'home' | 'shop' | 'categories' | 'cart' | 'me';

interface BottomNavProps {
  activeTab: BottomNavTab | null;
  cartCount: number;
  onSelectHome: () => void;
  onSelectShop: () => void;
  onSelectCategories: () => void;
  onSelectCart: () => void;
  onSelectMe: () => void;
}

export function BottomNav({
  activeTab,
  cartCount,
  onSelectHome,
  onSelectShop,
  onSelectCategories,
  onSelectCart,
  onSelectMe,
}: BottomNavProps) {
  const items: {
    id: BottomNavTab;
    label: string;
    icon: React.ReactNode;
    onClick: () => void;
  }[] = [
    {
      id: 'home',
      label: 'Home',
      icon: <Home className="w-5 h-5" aria-hidden="true" />,
      onClick: onSelectHome,
    },
    {
      id: 'shop',
      label: 'Shop',
      icon: <ShoppingBag className="w-5 h-5" aria-hidden="true" />,
      onClick: onSelectShop,
    },
    {
      id: 'categories',
      label: 'Categories',
      icon: <Grid className="w-5 h-5" aria-hidden="true" />,
      onClick: onSelectCategories,
    },
    {
      id: 'cart',
      label: `Cart (${cartCount})`,
      icon: <ShoppingCart className="w-5 h-5" aria-hidden="true" />,
      onClick: onSelectCart,
    },
    {
      id: 'me',
      label: 'Me',
      icon: <User className="w-5 h-5" aria-hidden="true" />,
      onClick: onSelectMe,
    },
  ];

  return (
    <nav
      aria-label="Bottom Navigation"
      className="fixed bottom-0 inset-x-0 z-40 bg-[#4C1D95] border-t border-[#6D28D9]/60 shadow-[0_-4px_16px_rgba(30,18,43,0.22)]"
    >
      <div className="max-w-2xl mx-auto px-2 h-16 grid grid-cols-5 items-center">
        {items.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={item.onClick}
              aria-current={isActive ? 'page' : undefined}
              className={`h-full flex flex-col items-center justify-center gap-1 px-1 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#FCD34D] ${
                isActive
                  ? 'text-[#FCD34D]'
                  : 'text-white hover:text-[#F4EFF8]'
              }`}
            >
              {item.icon}
              <span className="text-[11px] font-medium leading-none whitespace-nowrap">
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
