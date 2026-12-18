// Git Varieties and Essentials Store — main storefront entry
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BellRing, Lock, X } from 'lucide-react';
import { AboutPage } from './components/AboutPage';
import { AdminDashboard } from './components/AdminDashboard';
import { BlogPage } from './components/BlogPage';
import { BottomNav, type BottomNavTab } from './components/BottomNav';
import { CartDrawer } from './components/CartDrawer';
import { ContactUsPage } from './components/ContactUsPage';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Footer } from './components/Footer';
import { GitAssistant } from './components/GitAssistant';
import { Header, type ActivePage } from './components/Header';
import { HomeRichSections } from './components/HomeRichSections';
import { HomeShowcaseHero } from './components/HomeShowcaseHero';
import { LagosClockBar } from './components/LagosClockBar';
import {
  PrivacyPolicyPage,
  ShippingReturnsPage,
  TermsPage,
} from './components/LegalPages';
import { MePage } from './components/MePage';
import { ProductCard } from './components/ProductCard';
import { ProductDetailModal } from './components/ProductDetailModal';
import { ShareProductModal } from './components/ShareProductModal';
import { SignInPage } from './components/SignInPage';
import { SignUpPage } from './components/SignUpPage';
import { TrackOrderPage } from './components/TrackOrderPage';
import { WelcomeModal } from './components/WelcomeModal';
import { type BlogPost } from './data/blogPosts';
import { formatNaira, isFakeStarterProduct } from './data/initialProducts';
import {
  addProductReviewInStore,
  fetchCatalogProducts,
  fetchSavedItems,
  fetchStoreCategories,
  fetchStoreSettings,
  fetchUserProfile,
  generateSafeId,
  getCachedCatalogProductsImmediate,
  getCurrentStoreUser,
  isVerifiedAdmin,
  onAuthStateChange,
  PASSWORD_RECOVERY_EVENT,
  removeProductFromWishlist,
  saveProductToWishlist,
  signOutAdmin,
  subscribeToAdminOrders,
  updateSupabasePassword,
  type StoreUser,
} from './lib/storeService';
import {
  getAllLocalOrders,
  getLocalCatalogOverride,
  getLocalCategoriesOverride,
  getLocalSettingsOverride,
  saveLocalOrderHistory,
  signOutLocalAccount,
} from './lib/localAuth';
import {
  getSeenOrderIds,
  isOrderNewForAdmin,
  NEW_ORDER_EVENT_NAME,
  playOrderAlertSound,
  SEEN_ORDERS_UPDATED_EVENT,
  triggerBrowserOrderNotification,
} from './lib/adminOrderAlerts';
import {
  findProductBySlug,
  getAbsoluteProductImageUrl,
  getProductShareUrl,
  getProductSlug,
  triggerProductShare,
} from './lib/productShare';
import {
  loadBannersConfig,
  loadBlogPosts,
  loadPagesContent,
} from './lib/storeContent';
import {
  BEAUTY_SUBCATEGORIES,
  DEFAULT_CATEGORY_SHOWCASE,
  DEFAULT_STORE_SETTINGS,
  findCategoryBySlug,
  getCategorySlug,
  isBeautyCategoryName,
  isFashionCategoryName,
  isNativeWearProduct,
  STORE_CONTACT,
  type BannersConfig,
  type BeautySubCategory,
  type CartItem,
  type CategoryShowcaseItem,
  type FashionSubCategory,
  type Order,
  type PagesContentConfig,
  type Product,
  type ProductCategory,
  type ProductReview,
  type SavedItem,
  type StoreSettings,
  type UserProfile,
} from './types';

const LOCAL_REVIEWS_KEY = 'git_varieties_product_reviews';
const WELCOME_SEEN_KEY = 'git_varieties_welcome_seen';

function hasSeenWelcomeThisVisit(): boolean {
  try {
    return (
      typeof window !== 'undefined' &&
      window.sessionStorage.getItem(WELCOME_SEEN_KEY) === '1'
    );
  } catch {
    return false;
  }
}

function markWelcomeSeenThisVisit(): void {
  try {
    if (typeof window !== 'undefined') {
      window.sessionStorage.setItem(WELCOME_SEEN_KEY, '1');
    }
  } catch {
    // Ignore storage errors
  }
}

interface ParsedRoute {
  page: ActivePage;
  blogSlug: string | null;
  categorySlug: string | null;
  productSlug: string | null;
  section: 'home' | 'shop';
}

function parseRouteFromPathname(): ParsedRoute {
  if (typeof window === 'undefined') {
    return {
      page: 'home',
      blogSlug: null,
      categorySlug: null,
      productSlug: null,
      section: 'home',
    };
  }
  const raw = window.location.pathname.replace(/\/+$/, '') || '/';
  const lower = raw.toLowerCase();

  if (lower === '/admin' || lower.startsWith('/admin/')) {
    return { page: 'admin', blogSlug: null, categorySlug: null, productSlug: null, section: 'home' };
  }
  if (lower === '/signin' || lower.startsWith('/signin/')) {
    return { page: 'signin', blogSlug: null, categorySlug: null, productSlug: null, section: 'home' };
  }
  if (lower === '/signup' || lower.startsWith('/signup/')) {
    return { page: 'signup', blogSlug: null, categorySlug: null, productSlug: null, section: 'home' };
  }
  if (lower === '/contact') {
    return { page: 'contact', blogSlug: null, categorySlug: null, productSlug: null, section: 'home' };
  }
  if (lower === '/track-order') {
    return { page: 'track', blogSlug: null, categorySlug: null, productSlug: null, section: 'home' };
  }
  if (lower === '/me') {
    return { page: 'me', blogSlug: null, categorySlug: null, productSlug: null, section: 'home' };
  }
  if (lower === '/about') {
    return { page: 'about', blogSlug: null, categorySlug: null, productSlug: null, section: 'home' };
  }
  if (lower === '/privacy-policy') {
    return { page: 'privacy', blogSlug: null, categorySlug: null, productSlug: null, section: 'home' };
  }
  if (lower === '/cookie-policy') {
    return { page: 'cookies', blogSlug: null, categorySlug: null, productSlug: null, section: 'home' };
  }
  if (lower === '/terms') {
    return { page: 'terms', blogSlug: null, categorySlug: null, productSlug: null, section: 'home' };
  }
  if (lower === '/shipping-and-returns') {
    return { page: 'shipping', blogSlug: null, categorySlug: null, productSlug: null, section: 'home' };
  }
  if (lower === '/blog') {
    return { page: 'blog', blogSlug: null, categorySlug: null, productSlug: null, section: 'home' };
  }
  if (lower.startsWith('/blog/')) {
    const slug = decodeURIComponent(raw.slice('/blog/'.length)).trim();
    return { page: 'blog', blogSlug: slug || null, categorySlug: null, productSlug: null, section: 'home' };
  }
  if (lower.startsWith('/category/')) {
    const slug = decodeURIComponent(raw.slice('/category/'.length)).trim();
    return {
      page: 'home',
      blogSlug: null,
      categorySlug: slug || null,
      productSlug: null,
      section: 'shop',
    };
  }
  if (lower.startsWith('/product/')) {
    const slug = decodeURIComponent(raw.slice('/product/'.length)).trim();
    return {
      page: 'home',
      blogSlug: null,
      categorySlug: null,
      productSlug: slug || null,
      section: 'shop',
    };
  }
  if (lower === '/shop') {
    return { page: 'home', blogSlug: null, categorySlug: null, productSlug: null, section: 'shop' };
  }
  return { page: 'home', blogSlug: null, categorySlug: null, productSlug: null, section: 'home' };
}

function getPathForRoute(
  page: ActivePage,
  blogSlug?: string | null,
  sectionId?: string
): string {
  switch (page) {
    case 'admin':
      return '/admin';
    case 'signin':
      return '/signin';
    case 'signup':
      return '/signup';
    case 'contact':
      return '/contact';
    case 'track':
      return '/track-order';
    case 'me':
      return '/me';
    case 'about':
      return '/about';
    case 'privacy':
      return '/privacy-policy';
    case 'cookies':
      return '/cookie-policy';
    case 'terms':
      return '/terms';
    case 'shipping':
      return '/shipping-and-returns';
    case 'blog':
      return blogSlug ? `/blog/${encodeURIComponent(blogSlug)}` : '/blog';
    default:
      return sectionId === 'products-grid' || sectionId === 'catalog'
        ? '/shop'
        : '/';
  }
}

function loadLocalReviewsMap(): Record<string, ProductReview[]> {
  try {
    const raw = localStorage.getItem(LOCAL_REVIEWS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object'
      ? (parsed as Record<string, ProductReview[]>)
      : {};
  } catch {
    return {};
  }
}

function StorefrontApp() {
  const [initialRoute] = useState<ParsedRoute>(() => parseRouteFromPathname());
  const [activePage, setActivePage] = useState<ActivePage>(initialRoute.page);
  const [activeBlogSlug, setActiveBlogSlug] = useState<string | null>(
    initialRoute.blogSlug
  );
  const [activeHomeSection, setActiveHomeSection] = useState<'home' | 'shop'>(
    initialRoute.section
  );
  const [activeBottomTab, setActiveBottomTab] = useState<BottomNavTab>(
    initialRoute.section === 'shop' ? 'shop' : 'home'
  );
  const [popupClosed, setPopupClosed] = useState<boolean>(
    () =>
      initialRoute.page !== 'home' ||
      initialRoute.section === 'shop' ||
      hasSeenWelcomeThisVisit()
  );
  const showWelcome = activePage === 'home' && !popupClosed;
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<'All' | ProductCategory>(
    () =>
      initialRoute.categorySlug
        ? findCategoryBySlug(initialRoute.categorySlug) ?? 'All'
        : 'All'
  );
  const [fashionSubCategory, setFashionSubCategory] =
    useState<FashionSubCategory>('All Fashion');
  const [beautySubCategory, setBeautySubCategory] =
    useState<BeautySubCategory>('All Beauty');

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<StoreUser | null>(null);
  const [customerProfile, setCustomerProfile] = useState<UserProfile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [accessDeniedMsg, setAccessDeniedMsg] = useState<string | null>(null);
  const [authPromptMessage, setAuthPromptMessage] = useState<string | null>(null);
  const [pendingCheckoutAfterLogin, setPendingCheckoutAfterLogin] = useState(false);
  const [recoveryModalOpen, setRecoveryModalOpen] = useState(false);
  const [recoveryPassword, setRecoveryPassword] = useState('');
  const [recoveryConfirm, setRecoveryConfirm] = useState('');
  const [recoverySaving, setRecoverySaving] = useState(false);
  const [recoveryError, setRecoveryError] = useState<string | null>(null);
  const [recoverySuccess, setRecoverySuccess] = useState<string | null>(null);

  const [cloudProducts, setCloudProducts] = useState<Product[]>(() =>
    getCachedCatalogProductsImmediate()
  );
  const [localProductsOverride, setLocalProductsOverride] = useState<Product[] | null>(
    () => getLocalCatalogOverride()
  );
  const [localReviewsMap, setLocalReviewsMap] = useState<
    Record<string, ProductReview[]>
  >(() => loadLocalReviewsMap());
  const [cloudCategories, setCloudCategories] = useState<CategoryShowcaseItem[]>([]);
  const [localCategoriesOverride, setLocalCategoriesOverride] = useState<
    CategoryShowcaseItem[] | null
  >(() => getLocalCategoriesOverride());
  const [storeSettings, setStoreSettings] = useState<StoreSettings>(
    () => getLocalSettingsOverride() ?? DEFAULT_STORE_SETTINGS
  );
  const [bannersConfig, setBannersConfig] = useState<BannersConfig>(() =>
    loadBannersConfig()
  );
  const [blogPosts, setBlogPosts] = useState<BlogPost[]>(() => loadBlogPosts());
  const [pagesContent, setPagesContent] = useState<PagesContentConfig>(() =>
    loadPagesContent()
  );
  const [catalogLoading, setCatalogLoading] = useState(false);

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

  const [selectedProductId, setSelectedProductId] = useState<string | null>(null);
  const [pendingProductSlug, setPendingProductSlug] = useState<string | null>(
    initialRoute.productSlug
  );
  const [shareModalProduct, setShareModalProduct] = useState<Product | null>(
    null
  );
  const [adminNewOrdersCount, setAdminNewOrdersCount] = useState<number>(0);
  const [floatingAdminOrderAlert, setFloatingAdminOrderAlert] =
    useState<Order | null>(null);
  const [focusAdminOrderId, setFocusAdminOrderId] = useState<string | null>(
    null
  );
  const knownGlobalOrderIdsRef = useRef<Set<string> | null>(null);

  useEffect(() => {
    if (!isAdmin) {
      setAdminNewOrdersCount(0);
      setFloatingAdminOrderAlert(null);
      knownGlobalOrderIdsRef.current = null;
      return;
    }

    const computeMergedAndNotify = (cloudOrders: Order[], allowAlert: boolean) => {
      const localOrders = getAllLocalOrders();
      const cloudIds = new Set(cloudOrders.map((o) => o.id));
      const merged = [
        ...cloudOrders,
        ...localOrders.filter((o) => !cloudIds.has(o.id)),
      ];
      const seenIds = getSeenOrderIds();
      const unseen = merged.filter((o) => isOrderNewForAdmin(o, seenIds));
      setAdminNewOrdersCount(unseen.length);

      if (allowAlert && knownGlobalOrderIdsRef.current !== null) {
        const freshOrder = unseen.find(
          (o) => !knownGlobalOrderIdsRef.current!.has(o.id)
        );
        if (freshOrder && activePage !== 'admin') {
          playOrderAlertSound();
          setFloatingAdminOrderAlert(freshOrder);
          triggerBrowserOrderNotification(freshOrder, () => {
            setFocusAdminOrderId(freshOrder.id);
            setFloatingAdminOrderAlert(null);
            window.history.pushState({}, '', '/admin');
            setActivePage('admin');
          });
        }
      }
      knownGlobalOrderIdsRef.current = new Set(merged.map((o) => o.id));
    };

    computeMergedAndNotify([], false);

    const onLocalOrder = (e: Event) => {
      const order = (e as CustomEvent<Order>).detail;
      if (!order) return;
      if (knownGlobalOrderIdsRef.current) {
        knownGlobalOrderIdsRef.current.add(order.id);
      }
      computeMergedAndNotify([order], false);
      if (activePage !== 'admin') {
        playOrderAlertSound();
        setFloatingAdminOrderAlert(order);
        triggerBrowserOrderNotification(order, () => {
          setFocusAdminOrderId(order.id);
          setFloatingAdminOrderAlert(null);
          window.history.pushState({}, '', '/admin');
          setActivePage('admin');
        });
      }
    };

    const onSeenUpdated = () => {
      computeMergedAndNotify([], false);
    };

    const onStorage = (e: StorageEvent) => {
      if (
        e.key === 'git_varieties_local_orders' ||
        e.key === 'git_varieties_seen_order_ids'
      ) {
        computeMergedAndNotify([], e.key === 'git_varieties_local_orders');
      }
    };

    window.addEventListener(NEW_ORDER_EVENT_NAME, onLocalOrder);
    window.addEventListener(SEEN_ORDERS_UPDATED_EVENT, onSeenUpdated);
    window.addEventListener('storage', onStorage);

    let unsubscribeCloud: (() => void) | undefined;
    if (isAdmin && activePage !== 'admin') {
      unsubscribeCloud = subscribeToAdminOrders(
        (cloudOrders) => {
          computeMergedAndNotify(cloudOrders, true);
        },
        undefined,
        15
      );
    }

    return () => {
      window.removeEventListener(NEW_ORDER_EVENT_NAME, onLocalOrder);
      window.removeEventListener(SEEN_ORDERS_UPDATED_EVENT, onSeenUpdated);
      window.removeEventListener('storage', onStorage);
      unsubscribeCloud?.();
    };
  }, [isAdmin, activePage]);

  const refreshStoreData = async (forceRefresh = false) => {
    try {
      const [productsRes, catsRes, settingsRes] = await Promise.allSettled([
        fetchCatalogProducts(forceRefresh),
        fetchStoreCategories(forceRefresh),
        fetchStoreSettings(forceRefresh),
      ]);
      if (productsRes.status === 'fulfilled' && productsRes.value.length > 0) {
        setCloudProducts(productsRes.value);
        setLocalProductsOverride(productsRes.value);
      } else if (productsRes.status === 'fulfilled' && forceRefresh) {
        setCloudProducts(productsRes.value);
      }
      if (catsRes.status === 'fulfilled' && catsRes.value.length > 0) {
        setCloudCategories(catsRes.value);
      } else if (catsRes.status === 'fulfilled' && forceRefresh) {
        setCloudCategories(catsRes.value);
      }
      if (settingsRes.status === 'fulfilled' && settingsRes.value) {
        setStoreSettings(settingsRes.value);
      }
    } finally {
      setCatalogLoading(false);
    }
  };

  useEffect(() => {
    void refreshStoreData(true);

    const unsubscribe = onAuthStateChange((storeUser) => {
      setUser(storeUser);
      const adminAccess = isVerifiedAdmin(storeUser);
      setIsAdmin(adminAccess);
      setAuthReady(true);
      if (storeUser) {
        if (adminAccess) {
          setAccessDeniedMsg(null);
        }
        void fetchUserProfile(storeUser)
          .then((prof) => setCustomerProfile(prof))
          .catch(() => {
            setCustomerProfile({
              uid: storeUser.uid,
              name: storeUser.displayName || 'Valued Customer',
              phone: storeUser.phone || '',
              email: storeUser.email || '',
            });
          });
      } else {
        setCustomerProfile(null);
      }
    });

    const handlePasswordRecovery = () => {
      setRecoveryError(null);
      setRecoverySuccess(null);
      setRecoveryPassword('');
      setRecoveryConfirm('');
      setRecoveryModalOpen(true);
    };
    window.addEventListener(PASSWORD_RECOVERY_EVENT, handlePasswordRecovery);

    const handlePopState = () => {
      const next = parseRouteFromPathname();
      setActivePage(next.page);
      setActiveBlogSlug(next.blogSlug);
      setActiveHomeSection(next.section);
      if (next.productSlug) {
        setPendingProductSlug(next.productSlug);
      } else {
        setPendingProductSlug(null);
        setSelectedProductId(null);
      }
      if (next.categorySlug) {
        const matched = findCategoryBySlug(next.categorySlug);
        setSelectedCategory(matched ?? 'All');
        setFashionSubCategory('All Fashion');
        setBeautySubCategory('All Beauty');
      } else if (next.page === 'home' && next.section === 'home') {
        setSelectedCategory('All');
      }
      if (next.page === 'home') {
        setActiveBottomTab(next.section === 'shop' ? 'shop' : 'home');
      }
    };
    window.addEventListener('popstate', handlePopState);

    if (initialRoute.page === 'home' && initialRoute.section === 'shop') {
      window.setTimeout(() => {
        document.getElementById('products-grid')?.scrollIntoView({
          behavior: 'smooth',
          block: 'start',
        });
      }, 120);
    }

    return () => {
      unsubscribe();
      window.removeEventListener(
        PASSWORD_RECOVERY_EVENT,
        handlePasswordRecovery
      );
      window.removeEventListener('popstate', handlePopState);
    };
  }, [initialRoute.page, initialRoute.section]);

  // Keep browser document.title synced across routes
  useEffect(() => {
    const brand = storeSettings.brandName || STORE_CONTACT.brandName;
    if (activePage === 'blog') {
      const post = activeBlogSlug
        ? blogPosts.find((p) => p.slug === activeBlogSlug)
        : null;
      document.title = post
        ? `${post.title} | ${brand}`
        : `Shopping Blog & Guides | ${brand}`;
    } else if (activePage === 'about') {
      document.title = `About Us | ${brand}`;
    } else if (activePage === 'contact') {
      document.title = `Contact Us | ${brand}`;
    } else if (activePage === 'track') {
      document.title = `Track Your Order | ${brand}`;
    } else if (activePage === 'privacy') {
      document.title = `Privacy Policy | ${brand}`;
    } else if (activePage === 'cookies') {
      document.title = `Cookie Policy | ${brand}`;
    } else if (activePage === 'terms') {
      document.title = `Terms & Conditions | ${brand}`;
    } else if (activePage === 'shipping') {
      document.title = `Shipping & Returns | ${brand}`;
    } else if (activePage === 'signin') {
      document.title = `Sign In | ${brand}`;
    } else if (activePage === 'signup') {
      document.title = `Create Account | ${brand}`;
    } else if (activePage === 'me') {
      document.title = `My Account | ${brand}`;
    } else if (activePage === 'admin') {
      document.title = `Admin Dashboard | ${brand}`;
    } else if (activePage === 'home' && selectedCategory !== 'All') {
      document.title = `${selectedCategory} | ${brand}`;
    } else if (activeHomeSection === 'shop') {
      document.title = `Shop All Products | ${brand}`;
    } else {
      document.title = `${brand} — ${storeSettings.tagline || STORE_CONTACT.tagline}`;
    }
  }, [
    activePage,
    activeBlogSlug,
    activeHomeSection,
    selectedCategory,
    blogPosts,
    storeSettings.brandName,
    storeSettings.tagline,
  ]);

  // Redirect already logged-in users away from /signin or /signup.
  // /me renders Login / Sign Up buttons when signed out, and profile + My Orders + Logout when signed in.
  useEffect(() => {
    if (!authReady) return;
    if (user && (activePage === 'signin' || activePage === 'signup')) {
      const adminUser = isVerifiedAdmin(user);
      setAuthPromptMessage(null);
      const resumeCheckout = pendingCheckoutAfterLogin && !adminUser;
      setPendingCheckoutAfterLogin(false);
      window.history.replaceState({}, '', adminUser ? '/admin' : '/');
      setActivePage(adminUser ? 'admin' : 'home');
      setActiveHomeSection('home');
      setActiveBottomTab(adminUser ? 'me' : 'home');
      if (resumeCheckout && cartItems.length > 0) {
        setCartOpen(true);
      }
    }
  }, [authReady, user, isAdmin, activePage, pendingCheckoutAfterLogin, cartItems.length]);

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
        if (!cancelled && remoteSaved.length > 0) {
          setSavedItems(remoteSaved);
          try {
            localStorage.setItem('git_varieties_saved', JSON.stringify(remoteSaved));
          } catch {
            // Ignore storage errors
          }
        }
      } catch {
        // Keep current saved items on transient read or quota error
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
    if (!cartOpen || !user) return;
    let cancelled = false;
    void fetchUserProfile(user)
      .then((prof) => {
        if (!cancelled) setCustomerProfile(prof);
      })
      .catch(() => {
        // Keep current profile snapshot
      });
    return () => {
      cancelled = true;
    };
  }, [cartOpen, user]);

  useEffect(() => {
    try {
      localStorage.setItem('git_varieties_cart', JSON.stringify(cartItems));
    } catch {
      // Ignore storage quota issues
    }
  }, [cartItems]);

  const usingStarterCatalog = false;

  const baseProducts = (
    cloudProducts.length > 0
      ? cloudProducts
      : localProductsOverride && localProductsOverride.length > 0
      ? localProductsOverride
      : []
  ).filter((item) => !isFakeStarterProduct(item));

  const rawProducts: Product[] = useMemo(() => {
    return baseProducts.map((item) => {
      const localRevs = localReviewsMap[item.id] ?? [];
      const remoteRevs = item.reviews ?? [];
      if (localRevs.length === 0) return item;
      const seenIds = new Set(remoteRevs.map((r) => r.id));
      const merged = [...remoteRevs, ...localRevs.filter((r) => !seenIds.has(r.id))];
      return { ...item, reviews: merged };
    });
  }, [baseProducts, localReviewsMap]);

  const selectedProduct = useMemo(
    () =>
      selectedProductId
        ? rawProducts.find((p) => p.id === selectedProductId) ?? null
        : null,
    [rawProducts, selectedProductId]
  );

  useEffect(() => {
    if (!pendingProductSlug) return;
    const matched = findProductBySlug(pendingProductSlug, rawProducts);
    if (matched) {
      setSelectedProductId(matched.id);
      setPendingProductSlug(null);
    } else if (!catalogLoading) {
      setPendingProductSlug(null);
    }
  }, [pendingProductSlug, rawProducts, catalogLoading]);

  // Sync browser document.title & OpenGraph meta tags when a shared/selected product is open
  useEffect(() => {
    const upsertMeta = (
      attrName: 'property' | 'name',
      attrValue: string,
      content: string
    ) => {
      if (typeof document === 'undefined' || !content) return;
      let el = document.querySelector<HTMLMetaElement>(
        `meta[${attrName}="${attrValue}"]`
      );
      if (!el) {
        el = document.createElement('meta');
        el.setAttribute(attrName, attrValue);
        document.head.appendChild(el);
      }
      el.setAttribute('content', content);
    };

    const brand = storeSettings.brandName || STORE_CONTACT.brandName;
    if (activePage === 'home' && selectedProduct) {
      const priceLabel = formatNaira(selectedProduct.priceNgn);
      const rawDesc = String(selectedProduct.description ?? '')
        .replace(/\s+/g, ' ')
        .trim();
      const descPreview = rawDesc
        ? `${rawDesc.slice(0, 150)} - Order now on WhatsApp`
        : `Order ${selectedProduct.name} - ${priceLabel} now on WhatsApp`;
      const absImage = getAbsoluteProductImageUrl(
        selectedProduct.imageUrl,
        selectedProduct
      );
      const shareUrl = getProductShareUrl(selectedProduct);

      document.title = `${selectedProduct.name} - ${priceLabel} | Git Varieties`;
      upsertMeta('property', 'og:type', 'product');
      upsertMeta('property', 'og:site_name', 'Git Varieties');
      upsertMeta(
        'property',
        'og:title',
        `${selectedProduct.name} - ${priceLabel} | Git Varieties`
      );
      upsertMeta('property', 'og:description', descPreview);
      upsertMeta('property', 'og:image', absImage);
      upsertMeta('property', 'og:url', shareUrl);
      upsertMeta('name', 'twitter:card', 'summary_large_image');
      upsertMeta(
        'name',
        'twitter:title',
        `${selectedProduct.name} - ${priceLabel} | Git Varieties`
      );
      upsertMeta('name', 'twitter:description', descPreview);
      upsertMeta('name', 'twitter:image', absImage);
    } else {
      document.title = `${brand} | Shop Quality Everyday Essentials Online`;
      upsertMeta('property', 'og:type', 'website');
      upsertMeta('property', 'og:site_name', 'Git Varieties');
      upsertMeta(
        'property',
        'og:title',
        'Git Varieties - Quality Bags, Shoes & More'
      );
      upsertMeta(
        'property',
        'og:description',
        'Shop quality bags, shoes and more. Fast delivery in Kaduna & Nigeria.'
      );
      upsertMeta('property', 'og:image', 'https://gitvarieties.com/og-image.jpg');
      upsertMeta('property', 'og:url', 'https://gitvarieties.com/');
      upsertMeta('name', 'twitter:card', 'summary_large_image');
      upsertMeta(
        'name',
        'twitter:title',
        'Git Varieties - Quality Bags, Shoes & More'
      );
      upsertMeta(
        'name',
        'twitter:description',
        'Shop quality bags, shoes and more. Fast delivery in Kaduna & Nigeria.'
      );
      upsertMeta('name', 'twitter:image', 'https://gitvarieties.com/og-image.jpg');
    }
  }, [
    activePage,
    selectedProduct,
    storeSettings.brandName,
    storeSettings.tagline,
  ]);

  const isViewingFashion =
    selectedCategory !== 'All' && isFashionCategoryName(selectedCategory);
  const isViewingBeauty =
    selectedCategory !== 'All' && isBeautyCategoryName(selectedCategory);

  const generalPublicProducts = useMemo(
    () => rawProducts.filter((item) => !isNativeWearProduct(item)),
    [rawProducts]
  );

  const usingDefaultCategories =
    cloudCategories.length === 0 &&
    (!localCategoriesOverride || localCategoriesOverride.length === 0);

  const activeCategories: CategoryShowcaseItem[] = useMemo(() => {
    const base =
      cloudCategories.length > 0
        ? cloudCategories
        : localCategoriesOverride && localCategoriesOverride.length > 0
        ? localCategoriesOverride
        : DEFAULT_CATEGORY_SHOWCASE;
    const seen = new Set(base.map((c) => c.category.trim().toLowerCase()));
    const missingDefaults = DEFAULT_CATEGORY_SHOWCASE.filter(
      (def) => !seen.has(def.category.trim().toLowerCase())
    );
    if (missingDefaults.length === 0) return base;
    const andMuchMoreIdx = base.findIndex(
      (c) => c.category.trim().toLowerCase() === 'and much more'
    );
    if (andMuchMoreIdx === -1) {
      return [...base, ...missingDefaults];
    }
    return [
      ...base.slice(0, andMuchMoreIdx),
      ...missingDefaults,
      ...base.slice(andMuchMoreIdx),
    ];
  }, [cloudCategories, localCategoriesOverride]);

  const filterChipCategories = useMemo(() => {
    const list: string[] = activeCategories.map((c) => c.category);
    if (!list.some((c) => isBeautyCategoryName(c))) {
      list.push('Beauty');
    }
    return ['All', ...list];
  }, [activeCategories]);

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
      } else if (isViewingBeauty) {
        if (!isBeautyCategoryName(item.category) || nativeItem) return false;
        if (beautySubCategory !== 'All Beauty') {
          if (
            (item.subCategory ?? '').trim().toLowerCase() !==
            beautySubCategory.toLowerCase()
          ) {
            return false;
          }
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
  }, [
    rawProducts,
    selectedCategory,
    isViewingFashion,
    fashionSubCategory,
    isViewingBeauty,
    beautySubCategory,
    searchQuery,
  ]);

  const totalCartCount = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.quantity, 0),
    [cartItems]
  );

  const savedIds = useMemo(
    () => new Set(savedItems.map((i) => i.productId)),
    [savedItems]
  );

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

  const handleSubmitProductReview = async (
    product: Product,
    reviewInput: { author: string; rating: number; comment: string }
  ) => {
    const cleanReview: ProductReview = {
      id: generateSafeId('rev'),
      author: reviewInput.author.trim().slice(0, 80) || 'Verified Shopper',
      rating: Math.min(5, Math.max(1, Math.round(reviewInput.rating))),
      comment: reviewInput.comment.trim().slice(0, 400),
      createdAt: new Date().toISOString(),
    };

    const existsInCloud = cloudProducts.some((p) => p.id === product.id);
    if (existsInCloud) {
      try {
        const updatedReviews = await addProductReviewInStore(
          product.id,
          reviewInput,
          product.reviews ?? []
        );
        setCloudProducts((prev) =>
          prev.map((p) =>
            p.id === product.id ? { ...p, reviews: updatedReviews } : p
          )
        );
        return;
      } catch {
        // Fallback to local review state if transient cloud write fails
      }
    }

    setLocalReviewsMap((prev) => {
      const nextForProduct = [cleanReview, ...(prev[product.id] ?? [])].slice(0, 50);
      const nextMap = { ...prev, [product.id]: nextForProduct };
      try {
        localStorage.setItem(LOCAL_REVIEWS_KEY, JSON.stringify(nextMap));
      } catch {
        // Ignore storage errors
      }
      return nextMap;
    });
  };

  const handleOpenBlogSlug = (slug: string | null) => {
    setActivePage('blog');
    setActiveBlogSlug(slug);
    const nextPath = getPathForRoute('blog', slug);
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleNavigate = (page: ActivePage, sectionId?: string) => {
    let targetPage: ActivePage = page;
    if ((page === 'signin' || page === 'signup') && user) {
      targetPage = isVerifiedAdmin(user) ? 'admin' : 'home';
    }
    if (page !== 'signin' && page !== 'signup') {
      setAuthPromptMessage(null);
    }

    if (targetPage === 'blog') {
      setActiveBlogSlug(null);
    }

    const nextHomeSection: 'home' | 'shop' =
      targetPage === 'home' &&
      (sectionId === 'products-grid' || sectionId === 'catalog')
        ? 'shop'
        : 'home';
    setActiveHomeSection(nextHomeSection);

    if (targetPage === 'home' && !sectionId) {
      setSelectedCategory('All');
      setFashionSubCategory('All Fashion');
      setBeautySubCategory('All Beauty');
    }

    const nextPath = getPathForRoute(
      targetPage,
      targetPage === 'blog' ? null : undefined,
      sectionId
    );
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }

    setActivePage(targetPage);
    if (
      targetPage === 'me' ||
      targetPage === 'admin' ||
      targetPage === 'signin' ||
      targetPage === 'signup'
    ) {
      setActiveBottomTab('me');
    } else if (targetPage === 'home') {
      if (sectionId === 'categories-section') {
        setActiveBottomTab('categories');
      } else if (sectionId === 'products-grid' || sectionId === 'catalog') {
        setActiveBottomTab('shop');
      } else {
        setActiveBottomTab('home');
      }
    }

    if (targetPage === 'home' && sectionId) {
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
    scrollToProducts = false,
    beautySub?: BeautySubCategory
  ) => {
    setSelectedCategory(cat);
    setFashionSubCategory('All Fashion');
    setBeautySubCategory(beautySub ?? 'All Beauty');
    if (activePage === 'home') {
      const nextPath =
        cat === 'All'
          ? activeHomeSection === 'shop'
            ? '/shop'
            : '/'
          : `/category/${encodeURIComponent(getCategorySlug(cat))}`;
      if (window.location.pathname !== nextPath) {
        window.history.pushState({}, '', nextPath);
      }
      if (cat !== 'All') {
        setActiveHomeSection('shop');
        setActiveBottomTab('shop');
      }
    }
    if (scrollToProducts) {
      window.setTimeout(() => {
        const el = document.getElementById('products-grid');
        el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 50);
    }
  };

  const handleOpenProduct = (product: Product) => {
    setSelectedProductId(product.id);
    const nextUrl = `/product/${encodeURIComponent(
      getProductSlug(product)
    )}?buy_now=true`;
    if (`${window.location.pathname}${window.location.search}` !== nextUrl) {
      window.history.pushState({}, '', nextUrl);
    }
  };

  const handleCloseProduct = () => {
    setSelectedProductId(null);
    setPendingProductSlug(null);
    if (window.location.pathname.toLowerCase().startsWith('/product/')) {
      const returnPath =
        selectedCategory !== 'All'
          ? `/category/${encodeURIComponent(getCategorySlug(selectedCategory))}`
          : activeHomeSection === 'shop'
          ? '/shop'
          : '/';
      window.history.pushState({}, '', returnPath);
    }
  };

  const handleShareProduct = async (product: Product) => {
    const result = await triggerProductShare(product);
    if (result.status === 'open-fallback') {
      setShareModalProduct(product);
    }
  };

  const handleAdminLogout = async () => {
    signOutLocalAccount();
    setIsAdmin(false);
    setCustomerProfile(null);
    if (user) {
      await signOutAdmin();
    }
    handleNavigate('signin');
  };

  const handleProductsChanged = (nextProducts: Product[]) => {
    setCloudProducts(nextProducts);
    setLocalProductsOverride(nextProducts);
  };

  const handleCategoriesChanged = (nextCategories: CategoryShowcaseItem[]) => {
    setCloudCategories(nextCategories);
    setLocalCategoriesOverride(nextCategories);
  };

  const resolvedBottomTab: BottomNavTab | null = cartOpen
    ? 'cart'
    : activePage === 'me' ||
      activePage === 'admin' ||
      activePage === 'signin' ||
      activePage === 'signup'
    ? 'me'
    : activePage !== 'home'
    ? null
    : activeBottomTab;

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8FB] text-[#1E122B]">
      <Header
        activePage={activePage}
        activeSection={activeHomeSection}
        onNavigate={handleNavigate}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        cartCount={totalCartCount}
        onOpenCart={() => setCartOpen(true)}
        brandName={storeSettings.brandName}
      />

      {/* Clean empty / hidden AdSense container below header until approval */}
      <div
        aria-hidden="true"
        className="hidden"
        data-adsense-slot="below-header"
      />

      <main className="flex-1">
        {accessDeniedMsg && activePage === 'home' && (
          <div
            role="alert"
            className="bg-[#FDF2F4] border-b border-[#F5C2C7] text-[#842029]"
          >
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex items-center justify-between gap-3 text-sm font-semibold">
              <span className="inline-flex items-center gap-2">
                <Lock className="w-4 h-4 shrink-0" />
                <span>{accessDeniedMsg} — Admin access is restricted.</span>
              </span>
              <button
                type="button"
                onClick={() => setAccessDeniedMsg(null)}
                className="p-1 rounded-md hover:bg-[#FADBD8] cursor-pointer"
                aria-label="Dismiss access denied notice"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {activePage === 'admin' ? (
          <AdminDashboard
            user={user}
            isAdmin={isAdmin}
            authReady={authReady}
            activeProducts={rawProducts}
            usingStarterCatalog={usingStarterCatalog}
            categories={activeCategories}
            usingDefaultCategories={usingDefaultCategories}
            storeSettings={storeSettings}
            bannersConfig={bannersConfig}
            blogPosts={blogPosts}
            pagesContent={pagesContent}
            onProductsChanged={handleProductsChanged}
            onCategoriesChanged={handleCategoriesChanged}
            onSettingsChanged={setStoreSettings}
            onBannersChanged={setBannersConfig}
            onBlogPostsChanged={setBlogPosts}
            onPagesContentChanged={setPagesContent}
            onRefreshAll={() => refreshStoreData(true)}
            onLogout={handleAdminLogout}
            onAdminAuthenticated={(signedInUser) => {
              setUser(signedInUser);
              setIsAdmin(isVerifiedAdmin(signedInUser));
              setAccessDeniedMsg(null);
            }}
            onBackToStore={() => handleNavigate('home')}
            initialFocusOrderId={focusAdminOrderId}
            onClearFocusOrder={() => setFocusAdminOrderId(null)}
            onNewOrdersCountChange={setAdminNewOrdersCount}
          />
        ) : activePage === 'signin' ? (
          <SignInPage
            onNavigateToSignUp={() => handleNavigate('signup')}
            authPromptMessage={authPromptMessage}
            onAuthSuccess={() => {
              setAuthPromptMessage(null);
              const currentUser = getCurrentStoreUser();
              const adminUser = isVerifiedAdmin(currentUser);
              if (currentUser) setUser(currentUser);
              setIsAdmin(adminUser);
              setAccessDeniedMsg(null);
              const resumeCheckout = pendingCheckoutAfterLogin && !adminUser;
              setPendingCheckoutAfterLogin(false);
              window.history.pushState({}, '', adminUser ? '/admin' : '/');
              setActivePage(adminUser ? 'admin' : 'home');
              setActiveBottomTab(adminUser ? 'me' : 'home');
              if (resumeCheckout && cartItems.length > 0) {
                setCartOpen(true);
              }
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            storeSettings={storeSettings}
          />
        ) : activePage === 'signup' ? (
          <SignUpPage
            onNavigateToSignIn={() => handleNavigate('signin')}
            authPromptMessage={authPromptMessage}
            onAuthSuccess={() => {
              setAuthPromptMessage(null);
              const currentUser = getCurrentStoreUser();
              const adminUser = isVerifiedAdmin(currentUser);
              if (currentUser) setUser(currentUser);
              setIsAdmin(adminUser);
              setAccessDeniedMsg(null);
              const resumeCheckout = pendingCheckoutAfterLogin && !adminUser;
              setPendingCheckoutAfterLogin(false);
              window.history.pushState({}, '', adminUser ? '/admin' : '/');
              setActivePage(adminUser ? 'admin' : 'home');
              setActiveBottomTab(adminUser ? 'me' : 'home');
              if (resumeCheckout && cartItems.length > 0) {
                setCartOpen(true);
              }
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            storeSettings={storeSettings}
          />
        ) : activePage === 'about' ? (
          <AboutPage
            onNavigate={handleNavigate}
            storeSettings={storeSettings}
            pageContent={pagesContent}
          />
        ) : activePage === 'blog' ? (
          <BlogPage
            initialSlug={activeBlogSlug}
            onSelectPostSlug={handleOpenBlogSlug}
            onNavigate={handleNavigate}
            blogPosts={blogPosts}
          />
        ) : activePage === 'privacy' || activePage === 'cookies' ? (
          <PrivacyPolicyPage
            onNavigate={handleNavigate}
            storeSettings={storeSettings}
            focusCookies={activePage === 'cookies'}
            pageContent={pagesContent}
          />
        ) : activePage === 'terms' ? (
          <TermsPage
            onNavigate={handleNavigate}
            storeSettings={storeSettings}
            pageContent={pagesContent}
          />
        ) : activePage === 'shipping' ? (
          <ShippingReturnsPage
            onNavigate={handleNavigate}
            storeSettings={storeSettings}
            pageContent={pagesContent}
          />
        ) : activePage === 'contact' ? (
          <ContactUsPage
            onBackToShop={() => handleNavigate('home', 'catalog')}
            storeSettings={storeSettings}
            pageContent={pagesContent}
          />
        ) : activePage === 'track' ? (
          <TrackOrderPage
            onBackToShop={() => handleNavigate('home', 'catalog')}
            storeSettings={storeSettings}
            initialCode={
              typeof window !== 'undefined'
                ? new URLSearchParams(window.location.search).get('code') ?? ''
                : ''
            }
          />
        ) : activePage === 'me' ? (
          <MePage
            user={user}
            authReady={authReady}
            isAdmin={isAdmin}
            newOrdersCount={adminNewOrdersCount}
            onOpenAdminDashboard={() => handleNavigate('admin')}
            onNavigateToSignIn={() => handleNavigate('signin')}
            onNavigateToSignUp={() => handleNavigate('signup')}
            onLoggedOut={() => {
              setIsAdmin(false);
              setCustomerProfile(null);
              handleNavigate('signin');
            }}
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

            {/* Section 1: Clean Storefront Hero Matching Design 1 */}
            <HomeShowcaseHero
              storeSettings={storeSettings}
              heroImageUrl={bannersConfig.heroImageUrl}
              onSelectCategory={(cat, beautySub) =>
                handleSelectCategory(cat, true, beautySub)
              }
              onShopNow={() => handleNavigate('home', 'products-grid')}
            />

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
                  {filterChipCategories.map((cat) => {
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
                  })}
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
                        ? 'Featured Store Products'
                        : isViewingFashion && fashionSubCategory === 'Native Wears'
                        ? 'Fashion · Native Wears'
                        : isViewingFashion &&
                          fashionSubCategory === 'Bags, Shoes & Clothes'
                        ? 'Fashion · Bags, Shoes & Clothes'
                        : isViewingBeauty && beautySubCategory !== 'All Beauty'
                        ? `${selectedCategory} · ${beautySubCategory}`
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

                  <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
                    <div className="flex items-center gap-2">
                      <label
                        htmlFor="shop-category-filter"
                        className="text-xs font-semibold text-[#57486B] whitespace-nowrap"
                      >
                        Category:
                      </label>
                      <select
                        id="shop-category-filter"
                        aria-label="Filter products by category"
                        value={selectedCategory}
                        onChange={(e) => handleSelectCategory(e.target.value, false)}
                        className="h-9 px-3 text-xs sm:text-sm font-semibold bg-white text-[#1E122B] border border-[#D4C3E8] rounded-lg focus:outline-none focus:border-[#5B21B6] cursor-pointer max-w-[230px]"
                      >
                        {filterChipCategories.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat === 'All' ? 'All Categories' : cat}
                          </option>
                        ))}
                      </select>
                    </div>

                    {selectedCategory !== 'All' && (
                      <button
                        type="button"
                        onClick={() => handleSelectCategory('All', false)}
                        className="text-xs sm:text-sm font-semibold text-[#5B21B6] hover:underline cursor-pointer whitespace-nowrap"
                      >
                        Clear filter
                      </button>
                    )}
                  </div>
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

                {/* Beauty Sub-Category Dropdown: Skin Care, Makeup, Hair Care */}
                {isViewingBeauty && (
                  <div className="p-3 rounded-xl bg-white border border-[#E8DFF0] flex flex-wrap items-center gap-3">
                    <label
                      htmlFor="store-beauty-subcategory"
                      className="text-xs sm:text-sm font-semibold text-[#1E122B]"
                    >
                      Beauty Subcategory:
                    </label>
                    <select
                      id="store-beauty-subcategory"
                      value={beautySubCategory}
                      onChange={(e) =>
                        setBeautySubCategory(e.target.value as BeautySubCategory)
                      }
                      className="h-9 px-3 text-xs sm:text-sm font-semibold bg-[#FAF8FB] text-[#1E122B] border border-[#D4C3E8] rounded-lg focus:outline-none focus:border-[#5B21B6]"
                    >
                      <option value="All Beauty">All Beauty</option>
                      {BEAUTY_SUBCATEGORIES.map((sub) => (
                        <option key={sub} value={sub}>
                          {sub}
                        </option>
                      ))}
                    </select>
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
                    {(selectedCategory !== 'All' || rawProducts.length === 0) &&
                    searchQuery.trim() === ''
                      ? 'No products yet'
                      : 'No matching products found'}
                  </h3>
                  <p className="text-sm text-[#57486B] mb-5">
                    {selectedCategory !== 'All' && searchQuery.trim() === ''
                      ? `No products yet in ${selectedCategory}. Check back soon or explore our other ${storeSettings.brandName} categories.`
                      : rawProducts.length === 0
                      ? `No products yet. Sign in to Admin to add your real ${storeSettings.brandName} products.`
                      : `Try another keyword or reset your category filter to view all ${storeSettings.brandName} items.`}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      handleSelectCategory('All', false);
                      setSearchQuery('');
                    }}
                    className="px-5 py-2.5 bg-[#5B21B6] text-white text-sm font-semibold rounded-lg hover:bg-[#4C1D95] cursor-pointer"
                  >
                    View All Products
                  </button>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                    {filteredProducts.slice(0, 6).map((product) => (
                      <ProductCard
                        key={product.id}
                        product={product}
                        isSaved={savedIds.has(product.id)}
                        onToggleSave={(p) => void handleToggleSaveProduct(p)}
                        onShare={(p) => void handleShareProduct(p)}
                        onAddToCart={handleAddToCart}
                        onSelectProduct={handleOpenProduct}
                      />
                    ))}
                  </div>

                  {/* Clean empty / hidden AdSense container between product rows until approval */}
                  <div
                    aria-hidden="true"
                    className="hidden"
                    data-adsense-slot="between-products"
                  />

                  {filteredProducts.length > 6 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 mt-6">
                      {filteredProducts.slice(6).map((product) => (
                        <ProductCard
                          key={product.id}
                          product={product}
                          isSaved={savedIds.has(product.id)}
                          onToggleSave={(p) => void handleToggleSaveProduct(p)}
                          onShare={(p) => void handleShareProduct(p)}
                          onAddToCart={handleAddToCart}
                          onSelectProduct={handleOpenProduct}
                        />
                      ))}
                    </div>
                  )}
                </>
              )}
            </section>

            {/* Section 3: Why Shop With Us, About Snippet, Testimonials, Blog Preview & FAQ */}
            <HomeRichSections
              onNavigate={handleNavigate}
              onOpenBlogSlug={handleOpenBlogSlug}
              storeSettings={storeSettings}
              blogPosts={blogPosts}
            />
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
        bannersConfig={bannersConfig}
        onClose={() => {
          markWelcomeSeenThisVisit();
          setPopupClosed(true);
        }}
        onShopCollection={() => {
          markWelcomeSeenThisVisit();
          setPopupClosed(true);
          handleNavigate('home', 'products-grid');
        }}
      />

      <ProductDetailModal
        product={selectedProduct}
        defaultAuthorName={user?.displayName || ''}
        storeSettings={storeSettings}
        onClose={handleCloseProduct}
        onAddToCart={handleAddToCart}
        onShareProduct={(p) => void handleShareProduct(p)}
        onSubmitReview={handleSubmitProductReview}
      />

      <ShareProductModal
        product={shareModalProduct}
        onClose={() => setShareModalProduct(null)}
      />

      <CartDrawer
        isOpen={cartOpen}
        onClose={() => setCartOpen(false)}
        items={cartItems}
        onUpdateQty={handleUpdateQty}
        onRemoveItem={handleRemoveItem}
        onClearCart={() => setCartItems([])}
        onOrderCreated={(order) =>
          saveLocalOrderHistory(order, user?.email || '')
        }
        user={user}
        userProfile={customerProfile}
        onRequireLoginForCheckout={(msg) => {
          setCartOpen(false);
          setPendingCheckoutAfterLogin(true);
          setAuthPromptMessage(msg);
          handleNavigate('signin');
        }}
        defaultCustomerName={user?.displayName || ''}
        storeSettings={storeSettings}
      />

      {isAdmin && activePage !== 'admin' && floatingAdminOrderAlert && (
        <div
          className="fixed top-20 right-4 z-50 w-[92vw] max-w-sm bg-white border-2 border-[#DC2626] rounded-2xl shadow-2xl p-4 space-y-3"
          role="alertdialog"
          aria-live="assertive"
          aria-label="New customer order admin notification"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-full bg-[#DC2626] text-white inline-flex items-center justify-center shrink-0 animate-pulse">
                <BellRing className="w-4 h-4" />
              </span>
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#DC2626]">
                  New Order Alert
                </p>
                <p className="font-display text-base font-bold text-[#1E122B]">
                  {floatingAdminOrderAlert.orderNumber} ·{' '}
                  {formatNaira(floatingAdminOrderAlert.totalNgn)}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setFloatingAdminOrderAlert(null)}
              className="w-7 h-7 rounded-lg border border-[#E8DFF0] inline-flex items-center justify-center text-[#57486B] hover:bg-[#F4EFF8] cursor-pointer"
              aria-label="Dismiss order alert"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <p className="text-xs text-[#4A3B5C]">
            <strong>{floatingAdminOrderAlert.customerName}</strong> (
            {floatingAdminOrderAlert.customerPhone}) placed an order for{' '}
            {floatingAdminOrderAlert.items.length} item(s).
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setFocusAdminOrderId(floatingAdminOrderAlert.id);
                setFloatingAdminOrderAlert(null);
                handleNavigate('admin');
              }}
              className="flex-1 h-9 px-3 rounded-lg bg-[#5B21B6] text-white text-xs font-semibold hover:bg-[#4C1D95] cursor-pointer"
            >
              View Full Order
            </button>
            <button
              type="button"
              onClick={() => setFloatingAdminOrderAlert(null)}
              className="h-9 px-3 rounded-lg border border-[#D4C3E8] text-xs font-medium text-[#57486B] hover:bg-[#F4EFF8] cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}
      {recoveryModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#1E122B]/65 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="recovery-modal-title"
        >
          <div className="w-full max-w-md bg-white border border-[#E8DFF0] rounded-2xl p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2
                id="recovery-modal-title"
                className="font-display text-xl font-semibold text-[#1E122B]"
              >
                Set New Password
              </h2>
              <button
                type="button"
                onClick={() => setRecoveryModalOpen(false)}
                className="p-1.5 rounded-lg text-[#57486B] hover:bg-[#F4EFF8] cursor-pointer"
                aria-label="Close password reset dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-[#57486B]">
              Enter your new password below to finish resetting your Supabase Auth account.
            </p>

            {recoveryError && (
              <div
                role="alert"
                className="p-3 rounded-lg bg-[#FDF2F4] border border-[#F5C2C7] text-xs text-[#842029]"
              >
                {recoveryError}
              </div>
            )}

            {recoverySuccess && (
              <div
                role="status"
                className="p-3 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] text-xs text-[#065F46]"
              >
                {recoverySuccess}
              </div>
            )}

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setRecoveryError(null);
                setRecoverySuccess(null);
                if (recoveryPassword.length < 6) {
                  setRecoveryError('Password must be at least 6 characters.');
                  return;
                }
                if (recoveryPassword !== recoveryConfirm) {
                  setRecoveryError('Passwords do not match.');
                  return;
                }
                setRecoverySaving(true);
                try {
                  await updateSupabasePassword(recoveryPassword);
                  setRecoverySuccess('Password updated successfully!');
                  window.setTimeout(() => {
                    setRecoveryModalOpen(false);
                  }, 1400);
                } catch (err) {
                  setRecoveryError(
                    err instanceof Error
                      ? err.message
                      : 'Failed to update password.'
                  );
                } finally {
                  setRecoverySaving(false);
                }
              }}
              className="space-y-3"
            >
              <div>
                <label
                  htmlFor="recovery-new-password"
                  className="block text-xs font-semibold text-[#1E122B] mb-1"
                >
                  New Password *
                </label>
                <input
                  id="recovery-new-password"
                  type="password"
                  required
                  minLength={6}
                  value={recoveryPassword}
                  onChange={(e) => setRecoveryPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="w-full h-10 px-3 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg focus:outline-none focus:border-[#5B21B6]"
                />
              </div>
              <div>
                <label
                  htmlFor="recovery-confirm-password"
                  className="block text-xs font-semibold text-[#1E122B] mb-1"
                >
                  Confirm New Password *
                </label>
                <input
                  id="recovery-confirm-password"
                  type="password"
                  required
                  minLength={6}
                  value={recoveryConfirm}
                  onChange={(e) => setRecoveryConfirm(e.target.value)}
                  placeholder="Re-enter new password"
                  className="w-full h-10 px-3 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg focus:outline-none focus:border-[#5B21B6]"
                />
              </div>
              <button
                type="submit"
                disabled={recoverySaving}
                className="w-full h-10 px-4 bg-[#5B21B6] text-white text-sm font-semibold rounded-lg hover:bg-[#4C1D95] disabled:opacity-60 cursor-pointer"
              >
                {recoverySaving ? 'Updating Password...' : 'Save New Password'}
              </button>
            </form>
          </div>
        </div>
      )}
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
