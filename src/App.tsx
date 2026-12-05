import React, { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { ArrowRight, MapPin, ShieldCheck, Sparkles } from 'lucide-react';
import { AdminDashboard } from './components/AdminDashboard';
import { BottomNav, type BottomNavTab } from './components/BottomNav';
import { CartDrawer } from './components/CartDrawer';
import { ContactUsPage } from './components/ContactUsPage';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Footer } from './components/Footer';
import { GitAssistant } from './components/GitAssistant';
import { Header, type ActivePage } from './components/Header';
import { LagosClockBar } from './components/LagosClockBar';
import { MePage } from './components/MePage';
import { ProductCard } from './components/ProductCard';
import { ProductDetailModal } from './components/ProductDetailModal';
import { WhatsAppIcon } from './components/SocialIcons';
import { WelcomeModal } from './components/WelcomeModal';
import { INITIAL_PRODUCTS } from './data/initialProducts';
import {
  auth,
  fetchCatalogProducts,
  fetchSavedItems,
  fetchStoreCategories,
  fetchStoreSettings,
  isVerifiedAdmin,
  removeProductFromWishlist,
  saveProductToWishlist,
  signOutAdmin,
  testConnection,
} from './lib/firebase';
import {
  getLocalCatalogOverride,
  getLocalCategoriesOverride,
  getLocalSession,
  getLocalSettingsOverride,
  saveLocalOrderHistory,
  signOutLocalAccount,
} from './lib/localAuth';
import {
  ADMIN_EMAIL,
  DEFAULT_CATEGORY_SHOWCASE,
  DEFAULT_STORE_SETTINGS,
  isFashionCategoryName,
  isNativeWearProduct,
  STORE_CONTACT,
  type CartItem,
  type CategoryShowcaseItem,
  type FashionSubCategory,
  type LocalAccount,
  type Product,
  type ProductCategory,
  type SavedItem,
  type StoreSettings,
} from './types';

function isSecretAdminRoute(): boolean {
  if (typeof window === 'undefined') return false;
  const p = window.location.pathname.toLowerCase();
  return p === '/admin' || p.startsWith('/admin/');
}

function StorefrontApp() {
  const [activePage, setActivePage] = useState<ActivePage>(() =>
    isSecretAdminRoute() ? 'admin' : 'home'
  );
  const [activeBottomTab, setActiveBottomTab] = useState<BottomNavTab>('home');
  const [popupClosed, setPopupClosed] = useState<boolean>(() =>
    isSecretAdminRoute()
  );
  const showWelcome = activePage === 'home' && !popupClosed;
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<'All' | ProductCategory>('All');
  const [fashionSubCategory, setFashionSubCategory] =
    useState<FashionSubCategory>('All Fashion');

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [localUser, setLocalUser] = useState<LocalAccount | null>(() =>
    getLocalSession()
  );
  const [isGuest, setIsGuest] = useState(false);

  const [firestoreProducts, setFirestoreProducts] = useState<Product[]>([]);
  const [localProductsOverride, setLocalProductsOverride] = useState<Product[] | null>(
    () => getLocalCatalogOverride()
  );
  const [firestoreCategories, setFirestoreCategories] = useState<CategoryShowcaseItem[]>([]);
  const [localCategoriesOverride, setLocalCategoriesOverride] = useState<
    CategoryShowcaseItem[] | null
  >(() => getLocalCategoriesOverride());
  const [storeSettings, setStoreSettings] = useState<StoreSettings>(
    () => getLocalSettingsOverride() ?? DEFAULT_STORE_SETTINGS
  );
  const [catalogLoading, setCatalogLoading] = useState(true);

  const [savedItems, setSavedItems] = useState<SavedItem[]>(() => {
    try {
      const saved = localStorage.getItem('git_varieties_saved');
      return saved ? (JSON.parse(saved) as SavedItem[]) : [];
    } catch {
      return [];
    }
  });

  const [cartOpen, setCartOpen] = useState(false);
  const [cartItems, setCartItems] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem('git_varieties_cart');
      return saved ? (JSON.parse(saved) as CartItem[]) : [];
    } catch {
      return [];
    }
  });

  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);

  const refreshStoreData = async () => {
    setCatalogLoading(true);
    try {
      const [productsRes, catsRes, settingsRes] = await Promise.allSettled([
        fetchCatalogProducts(),
        fetchStoreCategories(),
        fetchStoreSettings(),
      ]);
      if (productsRes.status === 'fulfilled') {
        setFirestoreProducts(productsRes.value);
      }
      if (catsRes.status === 'fulfilled') {
        setFirestoreCategories(catsRes.value);
      }
      if (settingsRes.status === 'fulfilled' && settingsRes.value) {
        setStoreSettings(settingsRes.value);
      }
    } finally {
      setCatalogLoading(false);
    }
  };

  useEffect(() => {
    void testConnection();
    void refreshStoreData();

    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (firebaseUser) {
        setIsGuest(false);
      }
    });

    const handlePopState = () => {
      if (isSecretAdminRoute()) {
        setActivePage('admin');
      } else {
        setActivePage('home');
      }
    };
    window.addEventListener('popstate', handlePopState);

    return () => {
      unsubscribe();
      window.removeEventListener('popstate', handlePopState);
    };
  }, []);

  useEffect(() => {
    if (!authReady) return;
    if (!user) {
      try {
        const saved = localStorage.getItem('git_varieties_saved');
        setSavedItems(saved ? (JSON.parse(saved) as SavedItem[]) : []);
      } catch {
        setSavedItems([]);
      }
      return;
    }

    let cancelled = false;
    void (async () => {
      try {
        const remoteSaved = await fetchSavedItems(user.uid);
        if (!cancelled) setSavedItems(remoteSaved);
      } catch {
        // Keep current saved items on transient read error
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [authReady, user]);

  useEffect(() => {
    if (user) return;
    try {
      localStorage.setItem('git_varieties_saved', JSON.stringify(savedItems));
    } catch {
      // Ignore storage quota issues
    }
  }, [savedItems, user]);

  useEffect(() => {
    try {
      localStorage.setItem('git_varieties_cart', JSON.stringify(cartItems));
    } catch {
      // Ignore storage quota issues
    }
  }, [cartItems]);

  const usingStarterCatalog =
    firestoreProducts.length === 0 &&
    (!localProductsOverride || localProductsOverride.length === 0);

  const rawProducts =
    firestoreProducts.length > 0
      ? firestoreProducts
      : localProductsOverride && localProductsOverride.length > 0
      ? localProductsOverride
      : INITIAL_PRODUCTS;

  const isViewingFashion =
    selectedCategory !== 'All' && isFashionCategoryName(selectedCategory);

  const generalPublicProducts = useMemo(
    () => rawProducts.filter((item) => !isNativeWearProduct(item)),
    [rawProducts]
  );

  const usingDefaultCategories =
    firestoreCategories.length === 0 &&
    (!localCategoriesOverride || localCategoriesOverride.length === 0);

  const activeCategories: CategoryShowcaseItem[] = useMemo(() => {
    if (firestoreCategories.length > 0) return firestoreCategories;
    if (localCategoriesOverride && localCategoriesOverride.length > 0) {
      return localCategoriesOverride;
    }
    return DEFAULT_CATEGORY_SHOWCASE;
  }, [firestoreCategories, localCategoriesOverride]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rawProducts.filter((item) => {
      const nativeItem = isNativeWearProduct(item);

      if (isViewingFashion) {
        if (fashionSubCategory === 'Native Wears') {
          if (!nativeItem) return false;
        } else {
          // Rule 3: All Fashion & Bags, Shoes & Clothes exclude Ankara, Aso-Oke, Lace, Senator, Agbada
          if (!isFashionCategoryName(item.category) || nativeItem) return false;
        }
      } else if (selectedCategory === 'All') {
        // Rule 3: Home / Featured / All Store Products exclude Native Wears
        if (nativeItem) return false;
      } else {
        // Other categories: exact category match and never Native Wears
        if (item.category !== selectedCategory || nativeItem) return false;
      }

      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        (item.subCategory ?? '').toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q)
      );
    });
  }, [rawProducts, selectedCategory, isViewingFashion, fashionSubCategory, searchQuery]);

  const totalCartCount = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.quantity, 0),
    [cartItems]
  );

  const savedIds = useMemo(
    () => new Set(savedItems.map((i) => i.productId)),
    [savedItems]
  );

  const isAdminSession =
    isVerifiedAdmin(user) ||
    (Boolean(localUser) &&
      localUser?.email?.trim().toLowerCase() === ADMIN_EMAIL);

  const handleToggleSaveProduct = async (product: Product) => {
    const exists = savedIds.has(product.id);
    if (exists) {
      setSavedItems((prev) => prev.filter((i) => i.productId !== product.id));
      if (user) {
        try {
          await removeProductFromWishlist(user.uid, product.id);
        } catch {
          // Ignore transient error
        }
      }
    } else {
      const newItem: SavedItem = {
        productId: product.id,
        name: product.name,
        category: product.category,
        priceNgn: product.priceNgn,
        imageUrl: product.imageUrl,
      };
      setSavedItems((prev) => [newItem, ...prev]);
      if (user) {
        try {
          await saveProductToWishlist(user.uid, product);
        } catch {
          // Ignore transient error
        }
      }
    }
  };

  const handleRemoveSavedItem = async (productId: string) => {
    setSavedItems((prev) => prev.filter((i) => i.productId !== productId));
    if (user) {
      try {
        await removeProductFromWishlist(user.uid, productId);
      } catch {
        // Ignore transient error
      }
    }
  };

  const handleAddToCart = (product: Product) => {
    setCartItems((prev) => {
      const existing = prev.find((i) => i.product.id === product.id);
      if (existing) {
        return prev.map((i) =>
          i.product.id === product.id
            ? { ...i, quantity: Math.min(99, i.quantity + 1) }
            : i
        );
      }
      return [...prev, { product, quantity: 1 }];
    });
  };

  const handleUpdateQty = (productId: string, delta: number) => {
    setCartItems((prev) =>
      prev
        .map((item) =>
          item.product.id === productId
            ? { ...item, quantity: item.quantity + delta }
            : item
        )
        .filter((item) => item.quantity > 0)
    );
  };

  const handleRemoveItem = (productId: string) => {
    setCartItems((prev) => prev.filter((item) => item.product.id !== productId));
  };

  const handleNavigate = (page: ActivePage, sectionId?: string) => {
    if (page !== 'admin' && isSecretAdminRoute()) {
      window.history.pushState({}, '', '/');
    } else if (page === 'admin' && !isSecretAdminRoute()) {
      window.history.pushState({}, '', '/admin');
    }

    setActivePage(page);
    if (page === 'me' || page === 'admin') {
      setActiveBottomTab('me');
    } else if (page === 'home') {
      if (sectionId === 'categories-section') {
        setActiveBottomTab('categories');
      } else if (sectionId === 'products-grid' || sectionId === 'catalog') {
        setActiveBottomTab('shop');
      } else {
        setActiveBottomTab('home');
      }
    }

    if (page === 'home' && sectionId) {
      window.setTimeout(() => {
        const el = document.getElementById(sectionId);
        el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 40);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleSelectCategory = (
    cat: 'All' | ProductCategory,
    scrollToProducts = false
  ) => {
    setSelectedCategory(cat);
    setFashionSubCategory('All Fashion');
    if (scrollToProducts) {
      window.setTimeout(() => {
        const el = document.getElementById('products-grid');
        el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 50);
    }
  };

  const handleAdminLogout = async () => {
    signOutLocalAccount();
    setLocalUser(null);
    setIsGuest(false);
    if (user) {
      await signOutAdmin();
    }
    handleNavigate('me');
  };

  const handleProductsChanged = (nextProducts: Product[]) => {
    if (isVerifiedAdmin(user)) {
      setFirestoreProducts(nextProducts);
    }
    setLocalProductsOverride(nextProducts);
  };

  const handleCategoriesChanged = (nextCategories: CategoryShowcaseItem[]) => {
    if (isVerifiedAdmin(user)) {
      setFirestoreCategories(nextCategories);
    }
    setLocalCategoriesOverride(nextCategories);
  };

  const resolvedBottomTab: BottomNavTab | null = cartOpen
    ? 'cart'
    : activePage === 'me' || activePage === 'admin'
    ? 'me'
    : activePage === 'contact'
    ? null
    : activeBottomTab;

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8FB] text-[#1E122B]">
      <Header
        activePage={activePage}
        onNavigate={handleNavigate}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        cartCount={totalCartCount}
        onOpenCart={() => setCartOpen(true)}
        brandName={storeSettings.brandName}
      />

      <main className="flex-1">
        {activePage === 'admin' || (activePage === 'me' && isAdminSession) ? (
          <AdminDashboard
            user={user}
            localUser={localUser}
            authReady={authReady}
            activeProducts={rawProducts}
            usingStarterCatalog={usingStarterCatalog}
            categories={activeCategories}
            usingDefaultCategories={usingDefaultCategories}
            storeSettings={storeSettings}
            onProductsChanged={handleProductsChanged}
            onCategoriesChanged={handleCategoriesChanged}
            onSettingsChanged={setStoreSettings}
            onRefreshAll={refreshStoreData}
            onLogout={handleAdminLogout}
          />
        ) : activePage === 'contact' ? (
          <ContactUsPage
            onBackToShop={() => handleNavigate('home', 'catalog')}
            storeSettings={storeSettings}
          />
        ) : activePage === 'me' ? (
          <MePage
            user={user}
            authReady={authReady}
            localUser={localUser}
            onLocalUserChange={setLocalUser}
            isGuest={isGuest}
            onContinueAsGuest={() => setIsGuest(true)}
            onExitGuest={() => setIsGuest(false)}
            savedItems={savedItems}
            onRemoveSavedItem={(id) => void handleRemoveSavedItem(id)}
            allProducts={generalPublicProducts}
            onAddToCart={handleAddToCart}
            onShopNow={() => handleNavigate('home', 'products-grid')}
            storeSettings={storeSettings}
          />
        ) : (
          <>
            {/* Live Digital Clock Bar: Below Search Bar, Above Hero Banner */}
            <LagosClockBar />

            {/* Section 1: Boutique Hero Banner */}
            <section className="border-b border-[#E8DFF0] bg-white">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10 lg:py-12">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-12 items-center">
                  <div className="order-2 lg:order-1 lg:col-span-6 flex flex-col justify-center">
                    <p className="text-xs uppercase tracking-[0.18em] text-[#9A6E15] font-semibold mb-3">
                      {storeSettings.brandName} · Lagos, Nigeria · {storeSettings.tagline}
                    </p>
                    <h1
                      className="font-display font-semibold text-[#1E122B] leading-[1.12] tracking-tight mb-4"
                      style={{
                        fontSize: 'clamp(2.15rem, 3.6vw, 3.45rem)',
                        textWrap: 'balance',
                      }}
                    >
                      Essentials, Fashion, Food Items &amp; More
                    </h1>
                    <p className="text-base text-[#57486B] leading-relaxed max-w-xl mb-7">
                      Your one-stop store delivering nationwide across Nigeria for Household Essentials, Fashion (Bags, Handbags, Clothes, T-shirts, Sneakers, Heels &amp; Gowns), Food Items, Grocery, and Toiletries.
                    </p>

                    <div className="flex flex-wrap items-center gap-3.5">
                      <a
                        href="#catalog"
                        className="h-11 px-6 bg-[#5B21B6] text-white text-sm font-semibold rounded-lg hover:bg-[#4C1D95] inline-flex items-center gap-2 transition-colors whitespace-nowrap"
                      >
                        <span>Shop Collection</span>
                        <ArrowRight className="w-4 h-4" aria-hidden="true" />
                      </a>

                      <a
                        href={storeSettings.whatsappUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="h-11 px-5 border border-[#D4C3E8] bg-[#FAF8FB] text-[#1E122B] text-sm font-semibold rounded-lg hover:bg-[#F4EFF8] inline-flex items-center gap-2 transition-colors whitespace-nowrap"
                      >
                        <WhatsAppIcon className="w-4 h-4 text-[#15803D]" />
                        <span>WhatsApp Concierge</span>
                      </a>
                    </div>
                  </div>

                  <div className="order-1 lg:order-2 lg:col-span-6 flex justify-center lg:justify-end">
                    <div className="w-full max-w-[460px] aspect-square rounded-2xl overflow-hidden border border-[#E8DFF0] shadow-md bg-[#FAF8FB]">
                      <img
                        src={STORE_CONTACT.heroImagePath}
                        alt={`${storeSettings.brandName} Flyer Banner`}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover block"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* Horizontal Scroll Category Chips Bar */}
            <section
              aria-label="Category Quick Filter"
              className="border-b border-[#E8DFF0] bg-[#FAF8FB]"
            >
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5">
                <div
                  role="tablist"
                  aria-label="Shop by Category Chips"
                  className="flex items-center gap-2 overflow-x-auto pb-1"
                >
                  {(['All', ...activeCategories.map((c) => c.category)] as const).map(
                    (cat) => {
                      const isActive = selectedCategory === cat;
                      return (
                        <button
                          key={cat}
                          type="button"
                          role="tab"
                          aria-selected={isActive}
                          onClick={() => handleSelectCategory(cat, true)}
                          className={`px-4 py-2 text-xs sm:text-sm font-semibold rounded-full border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                            isActive
                              ? 'bg-[#5B21B6] text-white border-[#5B21B6] shadow-xs'
                              : 'bg-white text-[#4A3B5C] border-[#E2D6EE] hover:border-[#5B21B6] hover:text-[#1E122B]'
                          }`}
                        >
                          {cat}
                        </button>
                      );
                    }
                  )}
                </div>
              </div>
            </section>

            {/* Section 2: Explore by Category (Grid with Pictures) & Products Grid */}
            <section
              id="catalog"
              className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14"
            >
              <div id="categories-section" className="scroll-mt-20 mb-10">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-6">
                  <div>
                    <p className="text-xs uppercase tracking-[0.18em] text-[#9A6E15] font-semibold mb-1.5">
                      {storeSettings.tagline}
                    </p>
                    <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#1E122B]">
                      Explore by Category
                    </h2>
                  </div>

                  {selectedCategory !== 'All' && (
                    <button
                      type="button"
                      onClick={() => handleSelectCategory('All', false)}
                      className="self-start sm:self-auto px-4 py-2 text-xs sm:text-sm font-semibold text-[#5B21B6] bg-[#F4EFF8] border border-[#D4C3E8] rounded-lg hover:bg-[#EDE4F5] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Show All Categories
                    </button>
                  )}
                </div>

                {/* Visual Category Grid with Pictures */}
                <div className="grid grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
                  {activeCategories.map((item) => {
                    const isActive = selectedCategory === item.category;
                    return (
                      <button
                        key={item.id || item.category}
                        type="button"
                        onClick={() =>
                          handleSelectCategory(
                            isActive ? 'All' : item.category,
                            true
                          )
                        }
                        aria-pressed={isActive}
                        className={`group text-left bg-white rounded-xl overflow-hidden border transition-all cursor-pointer flex flex-col ${
                          isActive
                            ? 'border-[#5B21B6] ring-2 ring-[#C9972C] shadow-md'
                            : 'border-[#E8DFF0] hover:border-[#5B21B6]/60 hover:shadow-sm'
                        }`}
                      >
                        <div className="aspect-[4/3] w-full bg-[#F4EFF8] overflow-hidden relative">
                          <img
                            src={item.imageUrl}
                            alt={item.category}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                            loading="lazy"
                          />
                        </div>
                        <div className="p-3.5 sm:p-4 flex-1 flex flex-col">
                          <h3
                            className={`text-sm sm:text-base font-semibold leading-snug ${
                              isActive
                                ? 'text-[#5B21B6]'
                                : 'text-[#1E122B] group-hover:text-[#5B21B6]'
                            }`}
                          >
                            {item.category}
                          </h3>
                          <p className="text-xs text-[#57486B] mt-1 line-clamp-2 leading-relaxed">
                            {item.subtitle}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Products Heading + Fashion Sub-Categories Tabs + Active Filter Status */}
              <div
                id="products-grid"
                className="scroll-mt-20 pt-4 pb-5 space-y-4 border-t border-[#E8DFF0]"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-2xl font-semibold text-[#1E122B]">
                      {selectedCategory === 'All'
                        ? 'All Store Products'
                        : isViewingFashion && fashionSubCategory === 'Native Wears'
                        ? 'Fashion · Native Wears'
                        : isViewingFashion &&
                          fashionSubCategory === 'Bags, Shoes & Clothes'
                        ? 'Fashion · Bags, Shoes & Clothes'
                        : selectedCategory}
                    </h2>
                    <p className="text-xs sm:text-sm text-[#57486B] mt-0.5">
                      {isViewingFashion && fashionSubCategory === 'Native Wears'
                        ? `Ankara, Aso-Oke, Lace, Senator Wear, Agbada, Kaftan & More · ${filteredProducts.length} ${
                            filteredProducts.length === 1 ? 'item' : 'items'
                          }`
                        : `${filteredProducts.length} ${
                            filteredProducts.length === 1 ? 'item' : 'items'
                          } available in Naira (₦)`}
                    </p>
                  </div>

                  {selectedCategory !== 'All' && (
                    <button
                      type="button"
                      onClick={() => handleSelectCategory('All', false)}
                      className="self-start sm:self-auto text-xs sm:text-sm font-semibold text-[#5B21B6] hover:underline cursor-pointer"
                    >
                      Clear category filter
                    </button>
                  )}
                </div>

                {/* Fashion Sub-Categories: [All Fashion] [Native Wears] [Bags, Shoes & Clothes] */}
                {isViewingFashion && (
                  <div className="p-3 rounded-xl bg-white border border-[#E8DFF0] space-y-2">
                    <div
                      role="tablist"
                      aria-label="Fashion Sub-Categories"
                      className="flex flex-wrap items-center gap-2"
                    >
                      {(
                        [
                          'All Fashion',
                          'Native Wears',
                          'Bags, Shoes & Clothes',
                        ] as FashionSubCategory[]
                      ).map((sub) => {
                        const active = fashionSubCategory === sub;
                        return (
                          <button
                            key={sub}
                            type="button"
                            role="tab"
                            aria-selected={active}
                            onClick={() => setFashionSubCategory(sub)}
                            className={`px-4 py-2 text-xs sm:text-sm font-semibold rounded-full border transition-colors cursor-pointer whitespace-nowrap ${
                              active
                                ? 'bg-[#5B21B6] text-white border-[#5B21B6] shadow-xs'
                                : 'bg-[#FAF8FB] text-[#4A3B5C] border-[#E2D6EE] hover:border-[#5B21B6] hover:text-[#1E122B]'
                            }`}
                          >
                            {sub}
                          </button>
                        );
                      })}
                    </div>
                    {fashionSubCategory !== 'Native Wears' && (
                      <p className="text-xs text-[#6B5B7E]">
                        Looking for Ankara, Aso-Oke, Lace, Senator Wear, Agbada or Kaftan?{' '}
                        <button
                          type="button"
                          onClick={() => setFashionSubCategory('Native Wears')}
                          className="font-semibold text-[#5B21B6] hover:underline cursor-pointer"
                        >
                          Tap Native Wears
                        </button>
                      </p>
                    )}
                  </div>
                )}
              </div>

              {searchQuery.trim() !== '' && (
                <div className="mb-6 flex items-center justify-between gap-4 py-2.5 px-4 bg-white border border-[#E8DFF0] rounded-lg text-sm">
                  <span className="text-[#57486B]">
                    Showing results for{' '}
                    <strong className="text-[#1E122B]">&ldquo;{searchQuery}&rdquo;</strong>{' '}
                    ({filteredProducts.length}{' '}
                    {filteredProducts.length === 1 ? 'item' : 'items'})
                  </span>
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="text-xs font-semibold text-[#5B21B6] hover:underline cursor-pointer"
                  >
                    Clear search
                  </button>
                </div>
              )}

              {catalogLoading && rawProducts.length === 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {[1, 2, 3].map((idx) => (
                    <div
                      key={idx}
                      className="bg-white border border-[#E8DFF0] rounded-xl h-96 animate-pulse"
                    />
                  ))}
                </div>
              ) : filteredProducts.length === 0 ? (
                <div className="bg-white border border-[#E8DFF0] rounded-xl p-12 text-center">
                  <h3 className="font-display text-xl font-semibold text-[#1E122B] mb-2">
                    No matching products found
                  </h3>
                  <p className="text-sm text-[#57486B] mb-5">
                    Try another keyword or reset your category filter to view all {storeSettings.brandName} items.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCategory('All');
                      setSearchQuery('');
                    }}
                    className="px-5 py-2.5 bg-[#5B21B6] text-white text-sm font-semibold rounded-lg hover:bg-[#4C1D95] cursor-pointer"
                  >
                    View All Products
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {filteredProducts.map((product) => (
                    <ProductCard
                      key={product.id}
                      product={product}
                      isSaved={savedIds.has(product.id)}
                      onToggleSave={(p) => void handleToggleSaveProduct(p)}
                      onAddToCart={handleAddToCart}
                      onSelectProduct={setSelectedProduct}
                    />
                  ))}
                </div>
              )}
            </section>

            {/* Section 3: Nationwide Quality & Delivery Promise */}
            <section className="border-t border-[#E8DFF0] bg-white">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-14">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                  <div className="space-y-2">
                    <Sparkles className="w-5 h-5 text-[#9A6E15]" aria-hidden="true" />
                    <h3 className="font-display text-lg font-semibold text-[#1E122B]">
                      All Your Needs at Cheapest Prices
                    </h3>
                    <p className="text-sm text-[#57486B] leading-relaxed">
                      From Household Essentials, Food Items, Grocery, and Toiletries to Bags, Handbags, Sneakers, Heels, T-shirts, Clothes, and Gowns.
                    </p>
                  </div>

                  <div className="space-y-2">
                    <MapPin className="w-5 h-5 text-[#5B21B6]" aria-hidden="true" />
                    <h3 className="font-display text-lg font-semibold text-[#1E122B]">
                      Fast Nationwide Delivery
                    </h3>
                    <p className="text-sm text-[#57486B] leading-relaxed">
                      Delivering nationwide across Lagos, Ogun, Oyo, Osun, Ondo, Ekiti, Abuja, Port Harcourt, and all Nigerian states from {storeSettings.address}.
                    </p>
                  </div>

                  <div className="space-y-2">
                    <ShieldCheck className="w-5 h-5 text-[#9A6E15]" aria-hidden="true" />
                    <h3 className="font-display text-lg font-semibold text-[#1E122B]">
                      Direct WhatsApp &amp; Call Support
                    </h3>
                    <p className="text-sm text-[#57486B] leading-relaxed">
                      Need sizing guidance or bulk household orders? Call{' '}
                      {storeSettings.phones.join(' / ')} or message us on WhatsApp.
                    </p>
                  </div>
                </div>
              </div>
            </section>
          </>
        )}
      </main>

      <Footer onNavigate={handleNavigate} storeSettings={storeSettings} />

      <GitAssistant products={rawProducts} storeSettings={storeSettings} />

      <BottomNav
        activeTab={resolvedBottomTab}
        cartCount={totalCartCount}
        onSelectHome={() => {
          setCartOpen(false);
          handleNavigate('home');
        }}
        onSelectShop={() => {
          setCartOpen(false);
          handleNavigate('home', 'products-grid');
        }}
        onSelectCategories={() => {
          setCartOpen(false);
          handleNavigate('home', 'categories-section');
        }}
        onSelectCart={() => {
          setCartOpen(true);
        }}
        onSelectMe={() => {
          setCartOpen(false);
          handleNavigate('me');
        }}
      />

      <WelcomeModal
        isOpen={showWelcome}
        onClose={() => {
          setPopupClosed(true);
        }}
        onShopCollection={() => {
          setPopupClosed(true);
          handleNavigate('home', 'products-grid');
        }}
      />

      <ProductDetailModal
        product={selectedProduct}
        onClose={() => setSelectedProduct(null)}
        onAddToCart={handleAddToCart}
      />

      <CartDrawer
        isOpen={cartOpen}
        onClose={() => setCartOpen(false)}
        items={cartItems}
        onUpdateQty={handleUpdateQty}
        onRemoveItem={handleRemoveItem}
        onClearCart={() => setCartItems([])}
        onOrderCreated={(order) =>
          saveLocalOrderHistory(order, localUser?.email || user?.email || '')
        }
        storeSettings={storeSettings}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <StorefrontApp />
    </ErrorBoundary>
  );
}
