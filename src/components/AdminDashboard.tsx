import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ArrowRightLeft,
  Bell,
  BellRing,
  BookOpen,
  Check,
  CheckCheck,
  Copy,
  Database,
  DollarSign,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Film,
  FolderKanban,
  Image as ImageIcon,
  Lock,
  LogOut,
  Mail,
  Menu,
  Package,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Settings as SettingsIcon,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  Upload,
  Users,
  Video,
  Volume2,
  X,
  XCircle,
} from 'lucide-react';
import { BLOG_POSTS, type BlogPost } from '../data/blogPosts';
import {
  BOUTIQUE_GALLERY_PRESETS,
  formatNaira,
} from '../data/initialProducts';
import {
  compressImageToDataUrl,
  uploadProductImagePreferStorage,
} from '../lib/imageUtils';
import {
  deriveReceiptFileName,
  getSafeReceiptUrl,
  isEmbeddableReceiptPdfUrl,
  isReceiptImageUrl,
  isReceiptPdfUrl,
} from '../lib/receiptUtils';
import {
  isDirectVideoUrl,
  parseProductVideo,
  prepareProductVideoUpload,
  validateVideoLinkInput,
} from '../lib/videoUtils';
import {
  getAllLocalOrders,
  getLocalAccounts,
  markLocalOrderSeen,
  saveLocalCatalogOverride,
  saveLocalCategoriesOverride,
  saveLocalSettingsOverride,
  updateLocalOrderStatus,
} from '../lib/localAuth';
import {
  getSeenOrderIds,
  isOrderNewForAdmin,
  markOrderIdSeenLocal,
  markOrderIdsSeenLocal,
  NEW_ORDER_EVENT_NAME,
  playOrderAlertSound,
  requestBrowserOrderNotificationsPermission,
  SEEN_ORDERS_UPDATED_EVENT,
  triggerBrowserOrderNotification,
} from '../lib/adminOrderAlerts';
import { supabase, SUPABASE_ANON_KEY, SUPABASE_URL } from '../lib/supabase';
import {
  DEFAULT_BANNERS_CONFIG,
  DEFAULT_PAGES_CONTENT,
  saveBannersConfig,
  saveBlogPosts,
  savePagesContent,
} from '../lib/storeContent';
import {
  createProductInStore,
  deleteCategoryFromStore,
  deleteProductFromStore,
  fetchAllCustomersFromStore,
  fetchAllOrders,
  generateSafeId,
  getSupabaseSyncStatus,
  isVerifiedAdmin,
  markOrderSeenInStore,
  migrateCachedProductsToSupabase,
  renameCategoryInProductsInStore,
  saveStoreSettingsToStore,
  sendPasswordReset,
  signInWithEmailPassword,
  subscribeToAdminOrders,
  SUPABASE_SQL_SETUP_SNIPPET,
  SUPABASE_STATUS_EVENT,
  updateOrderStatusInStore,
  updateProductInStore,
  upsertCategoryInStore,
  type ProductInput,
  type StoreUser,
  type SupabaseSyncStatus,
} from '../lib/storeService';
import { postNewProductToTelegram } from '../lib/telegramAutoPost';
import {
  ADMIN_EMAIL,
  BEAUTY_SUBCATEGORIES,
  FASHION_SUBCATEGORIES,
  deriveOrderCodeFromId,
  isBeautyCategoryName,
  isFashionCategoryName,
  normalizeOrderPipelineStage,
  type AdminCustomerRecord,
  type BannersConfig,
  type CategoryShowcaseItem,
  type DeliveryZoneOption,
  type Order,
  type OrderPipelineStage,
  type OrderStatus,
  type PagesContentConfig,
  type Product,
  type StoreSettings,
  type UserProfile,
} from '../types';

async function sendOrderStatusEmailNotification(
  orderId: string,
  newStatus: string
): Promise<{ ok: boolean; message?: string }> {
  const endpoint = `${SUPABASE_URL.replace(
    /\/+$/,
    ''
  )}/functions/v1/send-order-status-email`;
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const token =
      sessionData.session?.access_token?.trim() || SUPABASE_ANON_KEY;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 12000);
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          order_id: orderId,
          new_status: newStatus,
        }),
        signal: controller.signal,
      });
      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
        message?: string;
      } | null;
      if (res.ok && json?.ok !== false) {
        return { ok: true, message: json?.message };
      }
      return {
        ok: false,
        message:
          json?.error ||
          json?.message ||
          `Email function returned status ${res.status}`,
      };
    } finally {
      window.clearTimeout(timeout);
    }
  } catch (err) {
    return {
      ok: false,
      message:
        err instanceof Error ? err.message : 'Unable to reach email service.',
    };
  }
}

interface AdminDashboardProps {
  user: StoreUser | null;
  isAdmin: boolean;
  authReady: boolean;
  activeProducts: Product[];
  usingStarterCatalog: boolean;
  categories: CategoryShowcaseItem[];
  usingDefaultCategories: boolean;
  storeSettings: StoreSettings;
  bannersConfig: BannersConfig;
  blogPosts: BlogPost[];
  pagesContent: PagesContentConfig;
  onProductsChanged: (products: Product[]) => void;
  onCategoriesChanged: (categories: CategoryShowcaseItem[]) => void;
  onSettingsChanged: (settings: StoreSettings) => void;
  onBannersChanged: (banners: BannersConfig) => void;
  onBlogPostsChanged: (posts: BlogPost[]) => void;
  onPagesContentChanged: (pages: PagesContentConfig) => void;
  onRefreshAll: () => Promise<void>;
  onLogout: () => Promise<void>;
  onAdminAuthenticated?: (signedInUser: StoreUser) => void;
  onBackToStore?: () => void;
  initialFocusOrderId?: string | null;
  onClearFocusOrder?: () => void;
  onNewOrdersCountChange?: (count: number) => void;
}

type AdminTab =
  | 'products'
  | 'orders'
  | 'customers'
  | 'categories'
  | 'banners'
  | 'blog'
  | 'settings'
  | 'pages';

type PipelineStatus = OrderPipelineStage;

const PIPELINE_STATUSES: PipelineStatus[] = [
  'Awaiting Verification',
  'Paid',
  'Processing',
  'Shipped',
  'Ready for Pickup',
  'Delivered',
  'Cancelled',
];

const STANDARD_PRODUCT_CATEGORIES = [
  'Fashion',
  'Electronics',
  'Home',
  'Beauty',
  'Household Essentials',
  'Fashion - Bags, Clothes, Shoes and More',
  'Food Items',
  'Grocery',
  'Toiletries',
  'Sports and Fitness',
  'Toys and Games',
  'And Much More',
];

const LOW_STOCK_THRESHOLD = 5;
const ORDER_STATUS_OVERRIDES_KEY = 'git_varieties_admin_order_status_overrides';

function loadOrderStatusOverrides(): Record<string, PipelineStatus> {
  try {
    const raw = localStorage.getItem(ORDER_STATUS_OVERRIDES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    const normalized: Record<string, PipelineStatus> = {};
    for (const [key, val] of Object.entries(parsed as Record<string, unknown>)) {
      normalized[key] = normalizeOrderPipelineStage(String(val ?? ''));
    }
    return normalized;
  } catch {
    return {};
  }
}

function saveOrderStatusOverride(
  orderId: string,
  status: PipelineStatus
): void {
  try {
    const current = loadOrderStatusOverrides();
    current[orderId] = status;
    localStorage.setItem(ORDER_STATUS_OVERRIDES_KEY, JSON.stringify(current));
  } catch {
    // Ignore storage issues
  }
}

function clearOrderStatusOverride(orderId: string): void {
  try {
    const current = loadOrderStatusOverrides();
    if (orderId in current) {
      delete current[orderId];
      localStorage.setItem(ORDER_STATUS_OVERRIDES_KEY, JSON.stringify(current));
    }
  } catch {
    // Ignore storage issues
  }
}

function normalizePipelineStatus(status: OrderStatus): PipelineStatus {
  return normalizeOrderPipelineStage(status);
}

function getOrderStatusBadgeClasses(status: PipelineStatus): string {
  switch (status) {
    case 'Delivered':
      return 'bg-[#ECFDF5] text-[#0F766E] border border-[#A7F3D0]';
    case 'Paid':
      return 'bg-[#F0FDF4] text-[#15803D] border border-[#BBF7D0]';
    case 'Processing':
      return 'bg-[#EEF2FF] text-[#4338CA] border border-[#C7D2FE]';
    case 'Shipped':
      return 'bg-[#F4EFF8] text-[#5B21B6] border border-[#DDD1EE]';
    case 'Ready for Pickup':
      return 'bg-[#FEF3C7] text-[#92400E] border border-[#FCD34D]';
    case 'Cancelled':
      return 'bg-[#FDF2F4] text-[#842029] border border-[#F5C2C7]';
    default:
      return 'bg-[#FFFBEB] text-[#7C560A] border border-[#F3DC96]';
  }
}

function isLowStockProduct(product: Product): boolean {
  if (!product.inStock) return true;
  if (
    typeof product.stockQty === 'number' &&
    product.stockQty <= LOW_STOCK_THRESHOLD
  ) {
    return true;
  }
  return false;
}

export function AdminDashboard({
  user,
  isAdmin,
  authReady,
  activeProducts,
  usingStarterCatalog,
  categories,
  usingDefaultCategories,
  storeSettings,
  bannersConfig,
  blogPosts,
  pagesContent,
  onProductsChanged,
  onCategoriesChanged,
  onSettingsChanged,
  onBannersChanged,
  onBlogPostsChanged,
  onPagesContentChanged,
  onRefreshAll,
  onLogout,
  onAdminAuthenticated,
  onBackToStore,
  initialFocusOrderId = null,
  onClearFocusOrder,
  onNewOrdersCountChange,
}: AdminDashboardProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('products');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  // Admin Login (Supabase Auth Email + Password) state when not logged in
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [forgotMode, setForgotMode] = useState(false);
  const [resetEmailInput, setResetEmailInput] = useState('');
  const [resetSending, setResetSending] = useState(false);
  const [resetSuccessMsg, setResetSuccessMsg] = useState<string | null>(null);

  // Products state & modal
  const [productSearch, setProductSearch] = useState('');
  const [productCategoryFilter, setProductCategoryFilter] =
    useState<string>('All');
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [customCategoryMode, setCustomCategoryMode] = useState(false);
  const [formState, setFormState] = useState<ProductInput>(() => {
    const defaultCat =
      categories[0]?.category || 'Fashion - Bags, Clothes, Shoes and More';
    return {
      name: '',
      category: defaultCat,
      subCategory: isFashionCategoryName(defaultCat)
        ? 'Bags, Shoes & Clothes'
        : isBeautyCategoryName(defaultCat)
        ? 'Skin Care'
        : '',
      sizes: '',
      priceNgn: 15000,
      oldPriceNgn: null,
      description: '',
      imageUrl: BOUTIQUE_GALLERY_PRESETS[0].url,
      imageUrls: [BOUTIQUE_GALLERY_PRESETS[0].url],
      videoUrl: null,
      inStock: true,
      stockQty: 15,
      featured: false,
    };
  });
  const [imageUrlInput, setImageUrlInput] = useState('');
  const [videoLinkInput, setVideoLinkInput] = useState('');
  const [videoInputMode, setVideoInputMode] = useState<'upload' | 'link'>('upload');
  const [uploadingProductVideo, setUploadingProductVideo] = useState(false);
  const [productVideoWarning, setProductVideoWarning] = useState<string | null>(null);
  const [oldPriceText, setOldPriceText] = useState('');
  const [stockQtyText, setStockQtyText] = useState('15');
  const [uploadingProductImg, setUploadingProductImg] = useState(false);
  const [savingProduct, setSavingProduct] = useState(false);
  const [productMsg, setProductMsg] = useState<string | null>(null);
  const [productError, setProductError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const productFileRef = useRef<HTMLInputElement | null>(null);
  const productVideoRef = useRef<HTMLInputElement | null>(null);

  // Orders state
  const [orders, setOrders] = useState<Order[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState<string>('All');
  const [orderReadFilter, setOrderReadFilter] = useState<'all' | 'new' | 'seen'>(
    'all'
  );
  const [seenOrderIds, setSeenOrderIds] = useState<Set<string>>(() =>
    getSeenOrderIds()
  );
  const [liveAlertOrder, setLiveAlertOrder] = useState<Order | null>(null);
  const [browserAlertPerm, setBrowserAlertPerm] =
    useState<NotificationPermission>(() =>
      typeof window !== 'undefined' && 'Notification' in window
        ? Notification.permission
        : 'default'
    );
  const knownOrderIdsRef = useRef<Set<string> | null>(null);
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);
  const [orderActionMessage, setOrderActionMessage] = useState<string | null>(
    null
  );
  const [selectedOrderDetail, setSelectedOrderDetail] = useState<Order | null>(
    null
  );
  const [packedItemIndices, setPackedItemIndices] = useState<
    Record<number, boolean>
  >({});
  const [previewReceiptOrder, setPreviewReceiptOrder] = useState<Order | null>(
    null
  );
  const [brokenReceiptThumbs, setBrokenReceiptThumbs] = useState<
    Record<string, boolean>
  >({});

  useEffect(() => {
    setPackedItemIndices({});
  }, [selectedOrderDetail?.id]);

  useEffect(() => {
    if (!previewReceiptOrder) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setPreviewReceiptOrder(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [previewReceiptOrder]);

  useEffect(() => {
    if (!selectedOrderDetail || previewReceiptOrder) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setSelectedOrderDetail(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedOrderDetail, previewReceiptOrder]);

  // Customers state
  const [cloudCustomers, setCloudCustomers] = useState<UserProfile[]>([]);
  const [customersLoading, setCustomersLoading] = useState(false);
  const [customerSearch, setCustomerSearch] = useState('');
  const [selectedCustomer, setSelectedCustomer] =
    useState<AdminCustomerRecord | null>(null);

  // Categories tab state
  const [newCatName, setNewCatName] = useState('');
  const [newCatSubtitle, setNewCatSubtitle] = useState('');
  const [newCatImage, setNewCatImage] = useState(
    BOUTIQUE_GALLERY_PRESETS[0].url
  );
  const [uploadingCatImg, setUploadingCatImg] = useState(false);
  const [savingCategory, setSavingCategory] = useState(false);
  const [categoryMsg, setCategoryMsg] = useState<string | null>(null);
  const [categoryError, setCategoryError] = useState<string | null>(null);
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [editCatName, setEditCatName] = useState('');
  const [editCatSubtitle, setEditCatSubtitle] = useState('');
  const [editCatImage, setEditCatImage] = useState('');
  const [moveProductId, setMoveProductId] = useState<string>('');
  const [moveTargetCategory, setMoveTargetCategory] = useState<string>('');
  const newCatFileRef = useRef<HTMLInputElement | null>(null);
  const editCatFileRef = useRef<HTMLInputElement | null>(null);

  // Banners tab state
  const [bannersDraft, setBannersDraft] = useState<BannersConfig>(bannersConfig);
  const [uploadingBannerImg, setUploadingBannerImg] = useState(false);
  const [bannersMsg, setBannersMsg] = useState<string | null>(null);
  const heroFileRef = useRef<HTMLInputElement | null>(null);
  const popupFileRef = useRef<HTMLInputElement | null>(null);

  // Blog tab state
  const [editingBlogSlug, setEditingBlogSlug] = useState<string | null>(null);
  const [blogModalOpen, setBlogModalOpen] = useState(false);
  const [blogTitle, setBlogTitle] = useState('');
  const [blogCategory, setBlogCategory] = useState('Shopping Guides');
  const [blogAuthor, setBlogAuthor] = useState('Git Varieties Editorial Team');
  const [blogReadTime, setBlogReadTime] = useState('4 min read');
  const [blogPublishedAt, setBlogPublishedAt] = useState('December 6, 2026');
  const [blogImageUrl, setBlogImageUrl] = useState(
    BOUTIQUE_GALLERY_PRESETS[0].url
  );
  const [blogExcerpt, setBlogExcerpt] = useState('');
  const [blogBodyText, setBlogBodyText] = useState('');
  const [uploadingBlogImg, setUploadingBlogImg] = useState(false);
  const [blogMsg, setBlogMsg] = useState<string | null>(null);
  const blogFileRef = useRef<HTMLInputElement | null>(null);

  // Settings tab state
  const [settingsDraft, setSettingsDraft] =
    useState<StoreSettings>(storeSettings);
  const [phone1, setPhone1] = useState(storeSettings.phones[0] || '');
  const [phone2, setPhone2] = useState(storeSettings.phones[1] || '');
  const [tiktokInput, setTiktokInput] = useState(
    storeSettings.tiktokHandles.join(', ')
  );
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsSavedMsg, setSettingsSavedMsg] = useState<string | null>(null);
  const [settingsError, setSettingsError] = useState<string | null>(null);

  // Pages tab state
  const [pagesDraft, setPagesDraft] =
    useState<PagesContentConfig>(pagesContent);
  const [pagesMsg, setPagesMsg] = useState<string | null>(null);

  useEffect(() => {
    setSettingsDraft(storeSettings);
    setPhone1(storeSettings.phones[0] || '');
    setPhone2(storeSettings.phones[1] || '');
    setTiktokInput(storeSettings.tiktokHandles.join(', '));
  }, [storeSettings]);

  useEffect(() => {
    setBannersDraft(bannersConfig);
  }, [bannersConfig]);

  useEffect(() => {
    setPagesDraft(pagesContent);
  }, [pagesContent]);

  useEffect(() => {
    if (!moveProductId && activeProducts.length > 0) {
      setMoveProductId(activeProducts[0].id);
    }
    if (!moveTargetCategory && categories.length > 0) {
      setMoveTargetCategory(categories[0].category);
    }
  }, [activeProducts, categories, moveProductId, moveTargetCategory]);

  // Admin access check via Supabase Auth user email/role
  const hasFrontendAdminAccess = Boolean(
    user && (isAdmin || isVerifiedAdmin(user))
  );

  const hasCloudAdminAccess = hasFrontendAdminAccess;

  const [supabaseStatus, setSupabaseStatus] = useState<SupabaseSyncStatus>(() =>
    getSupabaseSyncStatus()
  );
  const [migratingToSupabase, setMigratingToSupabase] = useState(false);
  const [copiedSql, setCopiedSql] = useState(false);

  useEffect(() => {
    const onSupabaseStatus = (e: Event) => {
      const detail = (e as CustomEvent<SupabaseSyncStatus>).detail;
      setSupabaseStatus(detail ?? getSupabaseSyncStatus());
    };
    window.addEventListener(SUPABASE_STATUS_EVENT, onSupabaseStatus);
    return () => {
      window.removeEventListener(SUPABASE_STATUS_EVENT, onSupabaseStatus);
    };
  }, []);

  const mergeOrdersWithLocalAndSeen = (cloudOrders: Order[]): Order[] => {
    const localOrders = getAllLocalOrders();
    const statusOverrides = loadOrderStatusOverrides();
    const currentSeen = getSeenOrderIds();
    const cloudIdSet = new Set(cloudOrders.map((o) => o.id));
    const merged = [
      ...cloudOrders,
      ...localOrders.filter((o) => !cloudIdSet.has(o.id)),
    ];
    return merged.map((o) => {
      const overridden = cloudIdSet.has(o.id) ? undefined : statusOverrides[o.id];
      const markedSeen = o.adminSeen === true || currentSeen.has(o.id);
      return {
        ...o,
        status: overridden ?? normalizePipelineStatus(o.status),
        adminSeen: markedSeen ? true : o.adminSeen,
      };
    });
  };

  const loadOrdersAndCustomers = async (
    verifiedOverride?: boolean,
    forceOrdersFetch = false
  ) => {
    if (!hasFrontendAdminAccess) return;
    const canQueryCloud =
      typeof verifiedOverride === 'boolean'
        ? verifiedOverride
        : hasCloudAdminAccess;

    if (forceOrdersFetch) {
      setOrdersLoading(true);
    }
    setCustomersLoading(true);

    try {
      if (!canQueryCloud) {
        const localMerged = mergeOrdersWithLocalAndSeen([]);
        setOrders(localMerged);
        if (knownOrderIdsRef.current === null) {
          knownOrderIdsRef.current = new Set(localMerged.map((o) => o.id));
        }
        return;
      }

      if (forceOrdersFetch) {
        const [ordersRes, customersRes] = await Promise.allSettled([
          fetchAllOrders(true),
          fetchAllCustomersFromStore(true),
        ]);
        if (ordersRes.status === 'fulfilled') {
          const merged = mergeOrdersWithLocalAndSeen(ordersRes.value);
          setOrders(merged);
          if (knownOrderIdsRef.current === null) {
            knownOrderIdsRef.current = new Set(merged.map((o) => o.id));
          }
        }
        if (customersRes.status === 'fulfilled') {
          setCloudCustomers(customersRes.value);
        }
      } else {
        const customersRes = await fetchAllCustomersFromStore(false);
        setCloudCustomers(customersRes);
      }
      setSupabaseStatus(getSupabaseSyncStatus());
    } catch {
      const localMerged = mergeOrdersWithLocalAndSeen([]);
      setOrders(localMerged);
      setSupabaseStatus(getSupabaseSyncStatus());
    } finally {
      setOrdersLoading(false);
      setCustomersLoading(false);
    }
  };

  useEffect(() => {
    if (hasFrontendAdminAccess) {
      void loadOrdersAndCustomers(undefined, true);
    }
  }, [hasFrontendAdminAccess, hasCloudAdminAccess, user?.uid]);

  useEffect(() => {
    if (hasFrontendAdminAccess && activeTab === 'orders') {
      void loadOrdersAndCustomers(undefined, true);
    }
  }, [activeTab]);

  const handleMarkOrderSeen = (orderId: string) => {
    const nextSeen = markOrderIdSeenLocal(orderId);
    setSeenOrderIds(new Set(nextSeen));
    markLocalOrderSeen(orderId);
    setOrders((prev) =>
      prev.map((o) => (o.id === orderId ? { ...o, adminSeen: true } : o))
    );
    setLiveAlertOrder((prev) => (prev && prev.id === orderId ? null : prev));
    if (hasCloudAdminAccess) {
      void markOrderSeenInStore(orderId).catch(() => {
        // Already persisted locally
      });
    }
  };

  const handleViewOrderDetails = (order: Order) => {
    handleMarkOrderSeen(order.id);
    setActiveTab('orders');
    setSelectedOrderDetail({ ...order, adminSeen: true });
  };

  const handleMarkAllOrdersSeen = () => {
    const unseenIds = orders
      .filter((o) => isOrderNewForAdmin(o, seenOrderIds))
      .map((o) => o.id);
    if (unseenIds.length === 0) return;
    const nextSeen = markOrderIdsSeenLocal(unseenIds);
    setSeenOrderIds(new Set(nextSeen));
    unseenIds.forEach((id) => markLocalOrderSeen(id));
    setOrders((prev) => prev.map((o) => ({ ...o, adminSeen: true })));
    setLiveAlertOrder(null);
    if (hasCloudAdminAccess) {
      void Promise.allSettled(
        unseenIds.map((id) => markOrderSeenInStore(id))
      );
    }
  };

  // Real-time cloud & local new-order alert listener inside AdminDashboard
  useEffect(() => {
    if (!hasFrontendAdminAccess) return;

    const handleIncomingOrdersUpdate = (incomingList: Order[]) => {
      const merged = mergeOrdersWithLocalAndSeen(incomingList);
      const currentSeen = getSeenOrderIds();

      if (knownOrderIdsRef.current !== null) {
        const brandNewOrders = merged.filter(
          (o) =>
            !knownOrderIdsRef.current!.has(o.id) &&
            isOrderNewForAdmin(o, currentSeen)
        );
        if (brandNewOrders.length > 0) {
          const newest = brandNewOrders[0];
          playOrderAlertSound();
          setLiveAlertOrder(newest);
          triggerBrowserOrderNotification(newest, () => {
            handleViewOrderDetails(newest);
          });
        }
      }

      knownOrderIdsRef.current = new Set(merged.map((o) => o.id));
      setOrders(merged);
      setSeenOrderIds(new Set(currentSeen));
    };

    const handleLocalNewOrderEvent = (e: Event) => {
      const custom = e as CustomEvent<Order>;
      const newOrder = custom.detail;
      if (!newOrder) return;
      if (knownOrderIdsRef.current) {
        knownOrderIdsRef.current.add(newOrder.id);
      }
      setOrders((prev) =>
        mergeOrdersWithLocalAndSeen(
          prev.some((o) => o.id === newOrder.id) ? prev : [newOrder, ...prev]
        )
      );
      playOrderAlertSound();
      setLiveAlertOrder(newOrder);
      triggerBrowserOrderNotification(newOrder, () => {
        handleViewOrderDetails(newOrder);
      });
    };

    const handleStorageSync = (e: StorageEvent) => {
      if (
        e.key === 'git_varieties_local_orders' ||
        e.key === 'git_varieties_seen_order_ids'
      ) {
        const currentSeen = getSeenOrderIds();
        setSeenOrderIds(new Set(currentSeen));
        setOrders((prev) => {
          const cloudOnly = prev.filter(
            (o) => !getAllLocalOrders().some((loc) => loc.id === o.id)
          );
          const merged = mergeOrdersWithLocalAndSeen(cloudOnly);
          if (knownOrderIdsRef.current !== null) {
            const newlyAdded = merged.find(
              (o) =>
                !knownOrderIdsRef.current!.has(o.id) &&
                isOrderNewForAdmin(o, currentSeen)
            );
            if (newlyAdded) {
              knownOrderIdsRef.current.add(newlyAdded.id);
              playOrderAlertSound();
              setLiveAlertOrder(newlyAdded);
              triggerBrowserOrderNotification(newlyAdded, () => {
                handleViewOrderDetails(newlyAdded);
              });
            }
          }
          return merged;
        });
      }
    };

    const handleSeenEvent = () => {
      setSeenOrderIds(new Set(getSeenOrderIds()));
    };

    window.addEventListener(NEW_ORDER_EVENT_NAME, handleLocalNewOrderEvent);
    window.addEventListener(SEEN_ORDERS_UPDATED_EVENT, handleSeenEvent);
    window.addEventListener('storage', handleStorageSync);

    let unsubscribeOrders: (() => void) | undefined;
    if (hasCloudAdminAccess) {
      unsubscribeOrders = subscribeToAdminOrders((cloudOrders) => {
        handleIncomingOrdersUpdate(cloudOrders);
      });
    }

    return () => {
      window.removeEventListener(NEW_ORDER_EVENT_NAME, handleLocalNewOrderEvent);
      window.removeEventListener(SEEN_ORDERS_UPDATED_EVENT, handleSeenEvent);
      window.removeEventListener('storage', handleStorageSync);
      unsubscribeOrders?.();
    };
  }, [hasFrontendAdminAccess, hasCloudAdminAccess]);

  useEffect(() => {
    if (!initialFocusOrderId || orders.length === 0) return;
    const matched = orders.find((o) => o.id === initialFocusOrderId);
    if (matched) {
      handleViewOrderDetails(matched);
      onClearFocusOrder?.();
    }
  }, [initialFocusOrderId, orders]);

  const handleMigrateProductsToSupabase = async () => {
    setActiveTab('products');
    setMigratingToSupabase(true);
    setProductError(null);
    setProductMsg(null);
    try {
      const res = await migrateCachedProductsToSupabase(activeProducts);
      onProductsChanged(res.products);
      saveLocalCatalogOverride(res.products);
      if (res.migratedCount === 0 && res.products.length === 0) {
        setProductMsg(
          'No products found in cache. Tap Add Product to upload your real products.'
        );
      } else {
        setProductMsg(
          `${res.migratedCount} ${
            res.migratedCount === 1 ? 'product' : 'products'
          } synced successfully`
        );
      }
      setSupabaseStatus(getSupabaseSyncStatus());
    } catch (err) {
      setSupabaseStatus(getSupabaseSyncStatus());
      setProductError(
        err instanceof Error
          ? err.message
          : 'Could not sync products to Supabase. Check table permissions.'
      );
    } finally {
      setMigratingToSupabase(false);
    }
  };

  const handleCopySqlSnippet = () => {
    try {
      void navigator.clipboard?.writeText(SUPABASE_SQL_SETUP_SNIPPET);
      setCopiedSql(true);
      window.setTimeout(() => setCopiedSql(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  // Combined customers list from registered profiles, local accounts, and order records
  const customerRecords: AdminCustomerRecord[] = useMemo(() => {
    const map = new Map<string, AdminCustomerRecord>();
    const normalizePhone = (phone: string) => phone.replace(/\D/g, '').slice(-10);

    for (const profile of cloudCustomers) {
      const emailKey = profile.email.trim().toLowerCase();
      const phoneKey = normalizePhone(profile.phone);
      const id = profile.uid || emailKey || phoneKey || generateSafeId('cust');
      map.set(id, {
        id,
        name: profile.name || 'Registered Shopper',
        phone: profile.phone || 'Not provided',
        email: emailKey || 'Not provided',
        totalOrders: 0,
        totalSpentNgn: 0,
        lastOrderDate: profile.createdAt,
        orders: [],
      });
    }

    for (const acc of getLocalAccounts()) {
      const emailKey = acc.email.trim().toLowerCase();
      const existing = Array.from(map.values()).find(
        (c) =>
          (emailKey && c.email.toLowerCase() === emailKey) ||
          (normalizePhone(acc.phone) &&
            normalizePhone(c.phone) === normalizePhone(acc.phone))
      );
      if (!existing && emailKey) {
        map.set(emailKey, {
          id: emailKey,
          name: acc.name || 'Shopper',
          phone: acc.phone || 'Not provided',
          email: emailKey,
          totalOrders: 0,
          totalSpentNgn: 0,
          orders: [],
        });
      }
    }

    if (user?.email) {
      const adminEmailKey = user.email.trim().toLowerCase();
      const hasCurrentUser = Array.from(map.values()).some(
        (c) => c.email.toLowerCase() === adminEmailKey
      );
      if (!hasCurrentUser) {
        map.set(user.uid, {
          id: user.uid,
          name: user.displayName || 'Store Admin',
          phone: user.phone || '09164030736',
          email: adminEmailKey,
          totalOrders: 0,
          totalSpentNgn: 0,
          orders: [],
        });
      }
    }

    for (const order of orders) {
      const normPhone = normalizePhone(order.customerPhone);
      const normEmail = (order.customerEmail || '').trim().toLowerCase();

      let target: AdminCustomerRecord | undefined = order.customerId
        ? map.get(order.customerId)
        : undefined;

      if (!target && normEmail) {
        target = Array.from(map.values()).find(
          (c) => c.email.toLowerCase() === normEmail
        );
      }

      if (!target && normPhone) {
        target = Array.from(map.values()).find(
          (c) => normalizePhone(c.phone) === normPhone
        );
      }

      if (!target) {
        const key =
          order.customerId ||
          normEmail ||
          (normPhone ? `phone-${normPhone}` : `guest-${order.id}`);
        target = {
          id: key,
          name: order.customerName || 'Guest Customer',
          phone: order.customerPhone || 'Not provided',
          email: normEmail || 'Guest Checkout',
          totalOrders: 0,
          totalSpentNgn: 0,
          state: order.state,
          orders: [],
        };
        map.set(key, target);
      }

      target.totalOrders += 1;
      const st = normalizePipelineStatus(order.status);
      if (st !== 'Cancelled') {
        target.totalSpentNgn += Number(order.totalNgn || 0);
      }
      if (!target.state && order.state) {
        target.state = order.state;
      }
      if (
        (!target.phone || target.phone === 'Not provided') &&
        order.customerPhone
      ) {
        target.phone = order.customerPhone;
      }
      if (
        order.createdAt &&
        (!target.lastOrderDate || order.createdAt > target.lastOrderDate)
      ) {
        target.lastOrderDate = order.createdAt;
      }
      target.orders.push(order);
    }

    return Array.from(map.values()).sort(
      (a, b) =>
        b.totalOrders - a.totalOrders ||
        (b.lastOrderDate?.getTime() ?? 0) - (a.lastOrderDate?.getTime() ?? 0)
    );
  }, [cloudCustomers, orders, user]);

  const lowStockProducts = useMemo(
    () => activeProducts.filter(isLowStockProduct),
    [activeProducts]
  );

  const stats = useMemo(() => {
    const totalOrders = orders.length;
    const totalSalesNgn = orders
      .filter((o) => normalizePipelineStatus(o.status) !== 'Cancelled')
      .reduce((sum, o) => sum + Number(o.totalNgn || 0), 0);
    return {
      totalOrders,
      totalSalesNgn,
      totalProducts: activeProducts.length,
      totalCustomers: customerRecords.length,
    };
  }, [orders, activeProducts.length, customerRecords.length]);

  const productCategoryOptions = useMemo(() => {
    const set = new Set<string>();
    categories.forEach((c) => set.add(c.category));
    STANDARD_PRODUCT_CATEGORIES.forEach((c) => set.add(c));
    activeProducts.forEach((p) => {
      if (p.category) set.add(p.category);
    });
    return Array.from(set);
  }, [categories, activeProducts]);

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    return activeProducts.filter((p) => {
      if (productCategoryFilter !== 'All') {
        if (productCategoryFilter === 'Low Stock') {
          if (!isLowStockProduct(p)) return false;
        } else if (p.category !== productCategoryFilter) {
          return false;
        }
      }
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        (p.subCategory ?? '').toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q)
      );
    });
  }, [activeProducts, productSearch, productCategoryFilter]);

  const newOrdersCount = useMemo(
    () => orders.filter((o) => isOrderNewForAdmin(o, seenOrderIds)).length,
    [orders, seenOrderIds]
  );

  useEffect(() => {
    onNewOrdersCountChange?.(newOrdersCount);
  }, [newOrdersCount, onNewOrdersCountChange]);

  const filteredOrders = useMemo(() => {
    const rawQ = orderSearch.trim().toLowerCase().replace(/^#+/, '');
    const compactQ = rawQ.replace(/[^a-z0-9]/g, '');

    return orders.filter((o) => {
      const isNew = isOrderNewForAdmin(o, seenOrderIds);
      if (orderReadFilter === 'new' && !isNew) return false;
      if (orderReadFilter === 'seen' && isNew) return false;

      const pipelineStatus = normalizePipelineStatus(o.status);
      if (orderStatusFilter !== 'All' && pipelineStatus !== orderStatusFilter) {
        return false;
      }

      if (!rawQ) {
        return true;
      }

      const idLower = String(o.id ?? '').toLowerCase();
      const orderNumLower = String(o.orderNumber ?? '').toLowerCase();
      const derivedCodeLower = deriveOrderCodeFromId(
        String(o.id ?? '')
      ).toLowerCase();
      const customerNameLower = String(o.customerName ?? '').toLowerCase();

      if (
        orderNumLower.includes(rawQ) ||
        derivedCodeLower.includes(rawQ) ||
        idLower.includes(rawQ) ||
        customerNameLower.includes(rawQ)
      ) {
        return true;
      }

      if (compactQ) {
        return (
          orderNumLower.replace(/[^a-z0-9]/g, '').includes(compactQ) ||
          derivedCodeLower.replace(/[^a-z0-9]/g, '').includes(compactQ) ||
          idLower.replace(/[^a-z0-9]/g, '').includes(compactQ)
        );
      }

      return false;
    });
  }, [orders, orderSearch, orderStatusFilter, orderReadFilter, seenOrderIds]);

  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    if (!q) return customerRecords;
    return customerRecords.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q)
    );
  }, [customerRecords, customerSearch]);

  /* ======================== PRODUCTS HANDLERS ======================== */

  const openCreateModal = () => {
    const defaultCat =
      categories[0]?.category || 'Fashion - Bags, Clothes, Shoes and More';
    setEditingId(null);
    setCustomCategoryMode(false);
    setFormState({
      name: '',
      category: defaultCat,
      subCategory: isFashionCategoryName(defaultCat)
        ? 'Bags, Shoes & Clothes'
        : isBeautyCategoryName(defaultCat)
        ? 'Skin Care'
        : '',
      sizes: '',
      priceNgn: 15000,
      oldPriceNgn: null,
      description: '',
      imageUrl: '',
      imageUrls: [],
      videoUrl: null,
      inStock: true,
      stockQty: 15,
      featured: false,
    });
    setImageUrlInput('');
    setVideoLinkInput('');
    setVideoInputMode('upload');
    setUploadingProductVideo(false);
    setProductVideoWarning(null);
    setOldPriceText('');
    setStockQtyText('15');
    setProductError(null);
    setEditorOpen(true);
  };

  const openEditModal = (product: Product) => {
    setEditingId(product.id);
    const inDropdown = productCategoryOptions.includes(product.category);
    setCustomCategoryMode(!inDropdown);
    const initialStock =
      typeof product.stockQty === 'number'
        ? product.stockQty
        : product.inStock
        ? 15
        : 0;
    const existingGallery = [
      product.imageUrl,
      ...(product.imageUrls ?? []),
    ]
      .map((u) => String(u ?? '').trim())
      .filter(Boolean)
      .filter((u, idx, arr) => arr.indexOf(u) === idx)
      .slice(0, 5);
    const existingVideo = String(product.videoUrl ?? '').trim();
    const isUploadedVideo = existingVideo && isDirectVideoUrl(existingVideo) && existingVideo.startsWith('data:video/');
    setFormState({
      name: product.name,
      category: product.category,
      subCategory:
        product.subCategory ??
        (isFashionCategoryName(product.category)
          ? 'Bags, Shoes & Clothes'
          : isBeautyCategoryName(product.category)
          ? 'Skin Care'
          : ''),
      sizes: product.sizes ?? '',
      priceNgn: product.priceNgn,
      oldPriceNgn: product.oldPriceNgn ?? null,
      description: product.description,
      imageUrl: existingGallery[0] || '',
      imageUrls: existingGallery,
      videoUrl: existingVideo || null,
      inStock: product.inStock,
      stockQty: initialStock,
      featured: product.featured,
    });
    setImageUrlInput('');
    setVideoLinkInput(existingVideo && !isUploadedVideo ? existingVideo : '');
    setVideoInputMode(existingVideo && !isUploadedVideo ? 'link' : 'upload');
    setUploadingProductVideo(false);
    setProductVideoWarning(null);
    setOldPriceText(product.oldPriceNgn ? String(product.oldPriceNgn) : '');
    setStockQtyText(String(initialStock));
    setProductError(null);
    setEditorOpen(true);
  };

  const handleProductFileUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const fileList = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (fileList.length === 0) return;

    const currentImages = formState.imageUrls ?? (formState.imageUrl ? [formState.imageUrl] : []);
    const remainingSlots = Math.max(0, 5 - currentImages.length);
    if (remainingSlots === 0) {
      setProductError('Maximum of 5 pictures per product reached. Remove one to add another.');
      return;
    }

    setUploadingProductImg(true);
    setProductError(null);
    try {
      const filesToProcess = fileList.slice(0, remainingSlots);
      const compressedList: string[] = [];
      for (const file of filesToProcess) {
        let uploadedOrCompressed: string;
        try {
          uploadedOrCompressed = await uploadProductImagePreferStorage(
            file,
            720,
            0.74,
            160000
          );
        } catch {
          uploadedOrCompressed = await uploadProductImagePreferStorage(
            file,
            520,
            0.62,
            160000
          );
        }
        compressedList.push(uploadedOrCompressed);
      }
      setFormState((prev) => {
        const prevList =
          prev.imageUrls && prev.imageUrls.length > 0
            ? prev.imageUrls
            : prev.imageUrl
            ? [prev.imageUrl]
            : [];
        const merged = [...prevList, ...compressedList].slice(0, 5);
        return {
          ...prev,
          imageUrls: merged,
          imageUrl: merged[0] || '',
        };
      });
      if (fileList.length > remainingSlots) {
        setProductError(`Added ${remainingSlots} picture(s). Maximum is 5 pictures per product.`);
      }
    } catch (err) {
      setProductError(
        err instanceof Error ? err.message : 'Unable to process product photo.'
      );
    } finally {
      setUploadingProductImg(false);
    }
  };

  const handleAddImageUrl = (urlOverride?: string) => {
    const candidate = (urlOverride ?? imageUrlInput).trim();
    if (!candidate) return;
    const currentImages =
      formState.imageUrls && formState.imageUrls.length > 0
        ? formState.imageUrls
        : formState.imageUrl
        ? [formState.imageUrl]
        : [];
    if (currentImages.includes(candidate)) {
      if (!urlOverride) setImageUrlInput('');
      return;
    }
    if (currentImages.length >= 5) {
      setProductError('Maximum of 5 pictures per product reached. Remove one first.');
      return;
    }
    const nextImages = [...currentImages, candidate].slice(0, 5);
    setFormState((prev) => ({
      ...prev,
      imageUrls: nextImages,
      imageUrl: nextImages[0] || '',
    }));
    if (!urlOverride) setImageUrlInput('');
    setProductError(null);
  };

  const handleSetMainProductImage = (idx: number) => {
    setFormState((prev) => {
      const list = [...(prev.imageUrls ?? [])];
      if (idx <= 0 || idx >= list.length) return prev;
      const [chosen] = list.splice(idx, 1);
      const next = [chosen, ...list];
      return {
        ...prev,
        imageUrls: next,
        imageUrl: next[0] || '',
      };
    });
  };

  const handleRemoveProductImage = (idx: number) => {
    setFormState((prev) => {
      const next = (prev.imageUrls ?? []).filter((_, i) => i !== idx);
      return {
        ...prev,
        imageUrls: next,
        imageUrl: next[0] || '',
      };
    });
  };

  const handleProductVideoUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploadingProductVideo(true);
    setProductError(null);
    setProductVideoWarning(null);
    try {
      const preparedUrl = await prepareProductVideoUpload(file);
      setFormState((prev) => ({
        ...prev,
        videoUrl: preparedUrl,
      }));
      setVideoLinkInput('');
      setVideoInputMode('upload');
    } catch (err) {
      setProductError(
        err instanceof Error
          ? err.message
          : 'Unable to load product video. Please select an MP4 up to 30 seconds and 20MB.'
      );
    } finally {
      setUploadingProductVideo(false);
    }
  };

  const handleApplyVideoLink = (linkOverride?: string) => {
    const raw = (linkOverride ?? videoLinkInput).trim();
    if (!raw) {
      setFormState((prev) => ({ ...prev, videoUrl: null }));
      setProductVideoWarning(null);
      return;
    }
    const validation = validateVideoLinkInput(raw);
    if (!validation.valid) {
      setProductError(
        validation.error || 'Please enter a valid YouTube, TikTok, or Instagram link.'
      );
      return;
    }
    setProductError(null);
    setProductVideoWarning(validation.warning ?? null);
    setFormState((prev) => ({
      ...prev,
      videoUrl: validation.normalizedUrl,
    }));
  };

  const handleRemoveProductVideo = () => {
    setFormState((prev) => ({ ...prev, videoUrl: null }));
    setVideoLinkInput('');
    setProductVideoWarning(null);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProduct(true);
    setProductError(null);
    setProductMsg(null);
    const parsedOld =
      oldPriceText.trim() !== '' && Number(oldPriceText) > 0
        ? Math.round(Number(oldPriceText))
        : null;
    const parsedStockQty =
      stockQtyText.trim() !== '' && Number(stockQtyText) >= 0
        ? Math.round(Number(stockQtyText))
        : null;

    const currentImages =
      formState.imageUrls && formState.imageUrls.length > 0
        ? formState.imageUrls
        : formState.imageUrl
        ? [formState.imageUrl]
        : [];
    const typedUrl = imageUrlInput.trim();
    const combinedImages = [
      ...currentImages,
      ...(typedUrl && !currentImages.includes(typedUrl) ? [typedUrl] : []),
    ]
      .map((u) => u.trim())
      .filter(Boolean)
      .slice(0, 5);

    if (combinedImages.length === 0) {
      setProductError('Please upload at least 1 product picture or enter an image URL.');
      setSavingProduct(false);
      return;
    }

    let resolvedVideoUrl: string | null = formState.videoUrl
      ? String(formState.videoUrl).trim()
      : null;
    if (videoInputMode === 'link') {
      const typedVideoLink = videoLinkInput.trim();
      if (typedVideoLink) {
        const validation = validateVideoLinkInput(typedVideoLink);
        if (!validation.valid) {
          setProductError(
            validation.error || 'Please enter a valid YouTube, TikTok, or Instagram video link.'
          );
          setSavingProduct(false);
          return;
        }
        resolvedVideoUrl = validation.normalizedUrl;
      } else if (resolvedVideoUrl && !resolvedVideoUrl.startsWith('data:video/')) {
        resolvedVideoUrl = null;
      }
    }

    const payload: ProductInput = {
      ...formState,
      imageUrl: combinedImages[0],
      imageUrls: combinedImages,
      videoUrl: resolvedVideoUrl,
      oldPriceNgn: parsedOld,
      stockQty: parsedStockQty,
      inStock:
        parsedStockQty !== null
          ? parsedStockQty > 0 && formState.inStock
          : formState.inStock,
    };

    const buildLocalProduct = (idOverride?: string): Product => {
      const cleanSub = isFashionCategoryName(payload.category)
        ? String(payload.subCategory ?? '').trim() || 'Bags, Shoes & Clothes'
        : isBeautyCategoryName(payload.category)
        ? String(payload.subCategory ?? '').trim() || 'Skin Care'
        : String(payload.subCategory ?? '').trim() || undefined;
      const cleanSizes = String(payload.sizes ?? '').trim() || undefined;
      return {
        id: idOverride || generateSafeId('prod'),
        name: payload.name.trim(),
        category: payload.category.trim(),
        subCategory: cleanSub,
        sizes: cleanSizes,
        priceNgn: Math.round(Number(payload.priceNgn)),
        oldPriceNgn: parsedOld ?? undefined,
        description: payload.description.trim(),
        imageUrl: combinedImages[0],
        imageUrls: combinedImages,
        videoUrl: resolvedVideoUrl || undefined,
        inStock: payload.inStock,
        stockQty: parsedStockQty ?? undefined,
        featured: payload.featured,
      };
    };

    try {
      if (editingId) {
        let updatedProduct: Product | null = null;
        let cloudWarning: string | null = null;
        if (hasCloudAdminAccess) {
          try {
            updatedProduct = await updateProductInStore(editingId, payload);
          } catch (err) {
            try {
              updatedProduct = await createProductInStore(payload);
            } catch (err2) {
              cloudWarning =
                err2 instanceof Error
                  ? err2.message
                  : err instanceof Error
                  ? err.message
                  : null;
            }
          }
        }
        const finalProduct = updatedProduct ?? buildLocalProduct(editingId);
        const next = activeProducts.map((p) =>
          p.id === editingId ? finalProduct : p
        );
        onProductsChanged(next);
        saveLocalCatalogOverride(next);
        setProductMsg(
          cloudWarning
            ? `Updated "${finalProduct.name}" locally (Supabase sync pending: ${cloudWarning}).`
            : `Updated "${finalProduct.name}" in Supabase & Storefront.`
        );
      } else {
        let createdProduct: Product | null = null;
        let cloudWarning: string | null = null;
        if (hasCloudAdminAccess) {
          try {
            createdProduct = await createProductInStore(payload);
          } catch (err) {
            cloudWarning = err instanceof Error ? err.message : null;
          }
        }
        const finalProduct = createdProduct ?? buildLocalProduct();
        const next = [finalProduct, ...activeProducts];
        onProductsChanged(next);
        saveLocalCatalogOverride(next);
        const telegramResult = await postNewProductToTelegram(finalProduct);
        if (cloudWarning) {
          setProductMsg(
            telegramResult.posted
              ? `Added "${finalProduct.name}" locally & posted to Telegram channel (Supabase sync pending: ${cloudWarning}).`
              : `Added "${finalProduct.name}" locally (Supabase sync pending: ${cloudWarning}).`
          );
        } else {
          setProductMsg(
            telegramResult.posted
              ? `Added "${finalProduct.name}" to Supabase, Storefront & Telegram channel.`
              : `Added "${finalProduct.name}" to Supabase & Storefront. Telegram post failed: ${
                  telegramResult.message || 'Check Telegram Secrets in Settings.'
                }`
          );
        }
      }

      setSupabaseStatus(getSupabaseSyncStatus());
      setEditorOpen(false);
      setEditingId(null);
    } catch (err) {
      setProductError(
        err instanceof Error ? err.message : 'Failed to save product.'
      );
    } finally {
      setSavingProduct(false);
    }
  };

  const handleDeleteProduct = async (productId: string) => {
    setProductError(null);
    setProductMsg(null);
    try {
      let cloudWarning: string | null = null;
      if (hasCloudAdminAccess) {
        try {
          await deleteProductFromStore(productId);
        } catch (err) {
          cloudWarning = err instanceof Error ? err.message : null;
        }
      }
      const next = activeProducts.filter((p) => p.id !== productId);
      onProductsChanged(next);
      saveLocalCatalogOverride(next);
      setConfirmDeleteId(null);
      setSupabaseStatus(getSupabaseSyncStatus());
      setProductMsg(
        cloudWarning
          ? `Product removed locally (Supabase sync pending: ${cloudWarning}).`
          : 'Product removed from Supabase & Storefront.'
      );
    } catch (err) {
      setProductError(
        err instanceof Error ? err.message : 'Failed to delete product.'
      );
    }
  };

  /* ======================== ORDERS HANDLERS ======================== */

  const handleOrderStatusChange = async (
    orderId: string,
    action: 'confirm-paid' | PipelineStatus
  ) => {
    setUpdatingOrderId(orderId);
    setOrderActionMessage(null);
    const finalStatus: PipelineStatus =
      action === 'confirm-paid' ? 'Processing' : action;

    try {
      let cloudUpdated = false;
      if (hasCloudAdminAccess) {
        try {
          if (action === 'confirm-paid') {
            await updateOrderStatusInStore(orderId, 'Paid');
            await updateOrderStatusInStore(orderId, 'Processing');
          } else {
            await updateOrderStatusInStore(orderId, finalStatus);
          }
          cloudUpdated = true;
        } catch {
          cloudUpdated = false;
        }
      }

      const nextSeen = markOrderIdSeenLocal(orderId);
      setSeenOrderIds(new Set(nextSeen));
      if (cloudUpdated) {
        clearOrderStatusOverride(orderId);
      } else {
        saveOrderStatusOverride(orderId, finalStatus);
      }
      updateLocalOrderStatus(orderId, finalStatus);
      setOrders((prev) =>
        prev.map((o) =>
          o.id === orderId ? { ...o, status: finalStatus, adminSeen: true } : o
        )
      );
      setSelectedOrderDetail((prev) =>
        prev && prev.id === orderId
          ? { ...prev, status: finalStatus, adminSeen: true }
          : prev
      );
      setPreviewReceiptOrder((prev) =>
        prev && prev.id === orderId
          ? { ...prev, status: finalStatus, adminSeen: true }
          : prev
      );

      // Call send-order-status-email with { order_id, new_status } after updating orders.status
      const emailRes = await sendOrderStatusEmailNotification(
        orderId,
        finalStatus
      );
      setOrderActionMessage(
        action === 'confirm-paid'
          ? `Payment confirmed (Paid) → Order moved to Processing.${
              emailRes.ok ? ' Status notification triggered.' : ''
            }`
          : `Order updated to ${finalStatus}.${
              emailRes.ok ? ' Status notification triggered.' : ''
            }`
      );
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const renderAdminOrderNextButtons = (
    order: Order,
    onAfterClick?: () => void
  ) => {
    const currentStage = normalizePipelineStatus(order.status);
    const busy = updatingOrderId === order.id;

    if (currentStage === 'Awaiting Verification') {
      return (
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            void handleOrderStatusChange(order.id, 'confirm-paid');
            onAfterClick?.();
          }}
          className="h-8 px-3 rounded-lg bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
        >
          <Check className="w-3.5 h-3.5" />
          <span>{busy ? 'Updating...' : 'Confirm Payment → Paid'}</span>
        </button>
      );
    }

    if (currentStage === 'Paid') {
      return (
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            void handleOrderStatusChange(order.id, 'Processing');
            onAfterClick?.();
          }}
          className="h-8 px-3 rounded-lg bg-[#4338CA] hover:bg-[#3730A3] disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
        >
          <ArrowRight className="w-3.5 h-3.5" />
          <span>{busy ? 'Updating...' : 'Move to Processing'}</span>
        </button>
      );
    }

    if (currentStage === 'Processing') {
      return (
        <div className="inline-flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              void handleOrderStatusChange(order.id, 'Shipped');
              onAfterClick?.();
            }}
            className="h-8 px-3 rounded-lg bg-[#5B21B6] hover:bg-[#4C1D95] disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <ArrowRight className="w-3 h-3" />
            <span>Mark as Shipped</span>
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              void handleOrderStatusChange(order.id, 'Ready for Pickup');
              onAfterClick?.();
            }}
            className="h-8 px-3 rounded-lg bg-[#B45309] hover:bg-[#92400E] disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <ArrowRight className="w-3 h-3" />
            <span>Mark as Ready for Pickup</span>
          </button>
        </div>
      );
    }

    if (currentStage === 'Shipped' || currentStage === 'Ready for Pickup') {
      return (
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            void handleOrderStatusChange(order.id, 'Delivered');
            onAfterClick?.();
          }}
          className="h-8 px-3 rounded-lg bg-[#15803D] hover:bg-[#166534] disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
        >
          <CheckCheck className="w-3.5 h-3.5" />
          <span>{busy ? 'Updating...' : 'Mark as Delivered'}</span>
        </button>
      );
    }

    if (currentStage === 'Delivered') {
      return (
        <span className="text-xs font-semibold text-[#0F766E] inline-flex items-center gap-1">
          <CheckCheck className="w-3.5 h-3.5" />
          <span>Completed</span>
        </span>
      );
    }

    return null;
  };

  /* ======================== CATEGORIES HANDLERS ======================== */

  const handleCategoryImageUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'new' | 'edit'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingCatImg(true);
    setCategoryError(null);
    try {
      const compressed = await compressImageToDataUrl(file, 720, 0.78, 550000);
      if (target === 'new') setNewCatImage(compressed);
      else setEditCatImage(compressed);
    } catch (err) {
      setCategoryError(
        err instanceof Error ? err.message : 'Unable to process category photo.'
      );
    } finally {
      setUploadingCatImg(false);
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newCatName.trim().slice(0, 80);
    if (!trimmed) {
      setCategoryError('Please enter a category name.');
      return;
    }
    if (
      categories.some(
        (c) => c.category.toLowerCase() === trimmed.toLowerCase()
      )
    ) {
      setCategoryError('A category with this name already exists.');
      return;
    }

    setSavingCategory(true);
    setCategoryError(null);
    setCategoryMsg(null);
    try {
      let baseCats = categories;
      const newItem: CategoryShowcaseItem = {
        id: generateSafeId('cat'),
        category: trimmed,
        shortLabel: trimmed.slice(0, 60),
        subtitle:
          newCatSubtitle.trim().slice(0, 200) ||
          `Browse quality ${trimmed} items`,
        imageUrl: newCatImage || BOUTIQUE_GALLERY_PRESETS[0].url,
        sortOrder: baseCats.length,
      };

      let savedItem = newItem;
      if (hasCloudAdminAccess) {
        try {
          savedItem = await upsertCategoryInStore(newItem, true);
        } catch {
          // Use local fallback
        }
      }

      const next = [...baseCats, savedItem];
      onCategoriesChanged(next);
      saveLocalCategoriesOverride(next);
      setNewCatName('');
      setNewCatSubtitle('');
      setCategoryMsg(`Category "${trimmed}" added.`);
    } finally {
      setSavingCategory(false);
    }
  };

  const startEditCategory = (cat: CategoryShowcaseItem) => {
    setEditingCatId(cat.id || cat.category);
    setEditCatName(cat.category);
    setEditCatSubtitle(cat.subtitle);
    setEditCatImage(cat.imageUrl);
    setCategoryError(null);
    setCategoryMsg(null);
  };

  const handleSaveCategoryEdit = async (originalCat: CategoryShowcaseItem) => {
    const newName = editCatName.trim().slice(0, 80);
    if (!newName) {
      setCategoryError('Category name cannot be empty.');
      return;
    }

    setSavingCategory(true);
    setCategoryError(null);
    setCategoryMsg(null);
    try {
      const baseCats = categories;
      const targetKey = originalCat.id || originalCat.category;
      const targetCat =
        baseCats.find((c) => (c.id || c.category) === targetKey) || originalCat;

      const updatedCat: CategoryShowcaseItem = {
        ...targetCat,
        category: newName,
        shortLabel: newName.slice(0, 60),
        subtitle: editCatSubtitle.trim().slice(0, 200),
        imageUrl: editCatImage || targetCat.imageUrl,
      };

      if (hasCloudAdminAccess) {
        try {
          await upsertCategoryInStore(updatedCat, !updatedCat.id);
          if (originalCat.category !== newName && !usingStarterCatalog) {
            await renameCategoryInProductsInStore(originalCat.category, newName);
          }
        } catch {
          // Local fallback
        }
      }

      const nextCats = baseCats.map((c) =>
        (c.id || c.category) === (targetCat.id || targetCat.category)
          ? updatedCat
          : c
      );
      onCategoriesChanged(nextCats);
      saveLocalCategoriesOverride(nextCats);

      if (originalCat.category !== newName) {
        const nextProducts = activeProducts.map((p) =>
          p.category === originalCat.category ? { ...p, category: newName } : p
        );
        onProductsChanged(nextProducts);
        saveLocalCatalogOverride(nextProducts);
      }

      setEditingCatId(null);
      setCategoryMsg(`Category updated to "${newName}".`);
    } finally {
      setSavingCategory(false);
    }
  };

  const handleDeleteCategory = async (cat: CategoryShowcaseItem) => {
    if (categories.length <= 1) {
      setCategoryError('You must keep at least one category in the store.');
      return;
    }
    setSavingCategory(true);
    setCategoryError(null);
    setCategoryMsg(null);
    try {
      const fallbackCat =
        categories.find((c) => c.category !== cat.category)?.category ||
        'And Much More';

      if (hasCloudAdminAccess) {
        try {
          if (cat.id) {
            await deleteCategoryFromStore(cat.id);
          }
          if (!usingStarterCatalog) {
            await renameCategoryInProductsInStore(cat.category, fallbackCat);
          }
        } catch {
          // Local fallback
        }
      }

      const nextCats = categories.filter((c) => c.category !== cat.category);
      onCategoriesChanged(nextCats);
      saveLocalCategoriesOverride(nextCats);

      const nextProducts = activeProducts.map((p) =>
        p.category === cat.category ? { ...p, category: fallbackCat } : p
      );
      onProductsChanged(nextProducts);
      saveLocalCatalogOverride(nextProducts);

      setCategoryMsg(
        `Deleted "${cat.category}". Any items in it were moved to "${fallbackCat}".`
      );
    } finally {
      setSavingCategory(false);
    }
  };

  const handleMoveProductCategory = async (
    productId: string,
    newCategory: string
  ) => {
    const prod = activeProducts.find((p) => p.id === productId);
    if (!prod || prod.category === newCategory) return;
    setSavingCategory(true);
    setCategoryError(null);
    setCategoryMsg(null);
    try {
      const updatedFields: ProductInput = {
        name: prod.name,
        category: newCategory,
        priceNgn: prod.priceNgn,
        oldPriceNgn: prod.oldPriceNgn ?? null,
        description: prod.description,
        imageUrl: prod.imageUrl,
        inStock: prod.inStock,
        stockQty: prod.stockQty ?? null,
        featured: prod.featured,
      };
      if (hasCloudAdminAccess) {
        try {
          if (!usingStarterCatalog) {
            await updateProductInStore(productId, updatedFields);
          }
        } catch {
          // Local fallback
        }
      }
      const next = activeProducts.map((p) =>
        p.id === productId ? { ...p, category: newCategory } : p
      );
      onProductsChanged(next);
      saveLocalCatalogOverride(next);
      setCategoryMsg(`Moved "${prod.name}" to "${newCategory}".`);
    } finally {
      setSavingCategory(false);
    }
  };

  /* ======================== BANNERS HANDLERS ======================== */

  const handleBannerImageUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    field: 'heroImageUrl' | 'popupImageUrl'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingBannerImg(true);
    setBannersMsg(null);
    try {
      const compressed = await compressImageToDataUrl(file, 960, 0.8, 700000);
      setBannersDraft((prev) => ({ ...prev, [field]: compressed }));
    } finally {
      setUploadingBannerImg(false);
    }
  };

  const handleSaveBanners = (e: React.FormEvent) => {
    e.preventDefault();
    const saved = saveBannersConfig(bannersDraft);
    onBannersChanged(saved);
    setBannersMsg('Hero Banner & Welcome Popup updated live across the store.');
  };

  const handleResetBanners = () => {
    const saved = saveBannersConfig(DEFAULT_BANNERS_CONFIG);
    setBannersDraft(saved);
    onBannersChanged(saved);
    setBannersMsg('Banners restored to store defaults.');
  };

  /* ======================== BLOG HANDLERS ======================== */

  const openNewBlogModal = () => {
    setEditingBlogSlug(null);
    setBlogTitle('');
    setBlogCategory('Shopping Guides');
    setBlogAuthor('Git Varieties Editorial Team');
    setBlogReadTime('4 min read');
    setBlogPublishedAt(
      new Date().toLocaleDateString('en-US', {
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      })
    );
    setBlogImageUrl(BOUTIQUE_GALLERY_PRESETS[0].url);
    setBlogExcerpt('');
    setBlogBodyText('');
    setBlogModalOpen(true);
  };

  const openEditBlogModal = (post: BlogPost) => {
    setEditingBlogSlug(post.slug);
    setBlogTitle(post.title);
    setBlogCategory(post.category);
    setBlogAuthor(post.author);
    setBlogReadTime(post.readTime);
    setBlogPublishedAt(post.publishedAt);
    setBlogImageUrl(post.imageUrl);
    setBlogExcerpt(post.excerpt);
    setBlogBodyText(post.paragraphs.join('\n\n'));
    setBlogModalOpen(true);
  };

  const handleBlogImageUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingBlogImg(true);
    try {
      const compressed = await compressImageToDataUrl(file, 900, 0.78, 600000);
      setBlogImageUrl(compressed);
    } finally {
      setUploadingBlogImg(false);
    }
  };

  const handleSaveBlogPost = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = blogTitle.trim();
    if (!cleanTitle) return;
    const paragraphs = blogBodyText
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean);
    const slug =
      editingBlogSlug ||
      cleanTitle
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 80) ||
      `post-${Date.now()}`;

    const entry: BlogPost = {
      slug,
      title: cleanTitle,
      category: blogCategory.trim() || 'Shopping Guides',
      author: blogAuthor.trim() || 'Git Varieties Editorial Team',
      readTime: blogReadTime.trim() || '4 min read',
      publishedAt: blogPublishedAt.trim() || 'December 2026',
      imageUrl: blogImageUrl.trim() || BOUTIQUE_GALLERY_PRESETS[0].url,
      excerpt: blogExcerpt.trim() || cleanTitle,
      paragraphs:
        paragraphs.length > 0 ? paragraphs : [blogExcerpt.trim() || cleanTitle],
    };

    const nextPosts = editingBlogSlug
      ? blogPosts.map((p) => (p.slug === editingBlogSlug ? entry : p))
      : [entry, ...blogPosts];

    const saved = saveBlogPosts(nextPosts);
    onBlogPostsChanged(saved);
    setBlogModalOpen(false);
    setBlogMsg(
      editingBlogSlug
        ? `Updated article "${entry.title}".`
        : `Published "${entry.title}".`
    );
  };

  const handleDeleteBlogPost = (slug: string) => {
    if (blogPosts.length <= 1) return;
    const next = blogPosts.filter((p) => p.slug !== slug);
    const saved = saveBlogPosts(next);
    onBlogPostsChanged(saved);
    setBlogMsg('Article deleted from Blog.');
  };

  const handleResetBlogPosts = () => {
    const saved = saveBlogPosts(BLOG_POSTS);
    onBlogPostsChanged(saved);
    setBlogMsg('Blog posts restored to default articles.');
  };

  /* ======================== SETTINGS HANDLERS ======================== */

  const handleDeliveryZoneField = (
    idx: number,
    field: keyof DeliveryZoneOption,
    value: string | number
  ) => {
    setSettingsDraft((prev) => ({
      ...prev,
      deliveryLocations: prev.deliveryLocations.map((item, i) =>
        i === idx ? { ...item, [field]: value } : item
      ),
    }));
  };

  const handleAddDeliveryZone = () => {
    setSettingsDraft((prev) => ({
      ...prev,
      deliveryLocations: [
        ...prev.deliveryLocations,
        {
          location: 'New State / Delivery Area',
          feeNgn: 4500,
          defaultState: 'Lagos',
        },
      ],
    }));
  };

  const handleRemoveDeliveryZone = (idx: number) => {
    if (settingsDraft.deliveryLocations.length <= 1) return;
    setSettingsDraft((prev) => ({
      ...prev,
      deliveryLocations: prev.deliveryLocations.filter((_, i) => i !== idx),
    }));
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setSettingsError(null);
    setSettingsSavedMsg(null);
    const cleanPhones = [phone1.trim(), phone2.trim()].filter(Boolean);
    const cleanTiktok = tiktokInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const candidate: StoreSettings = {
      ...settingsDraft,
      phones: cleanPhones.length > 0 ? cleanPhones : ['09164030736'],
      tiktokHandles: cleanTiktok.length > 0 ? cleanTiktok : ['@hightee841'],
    };

    try {
      let saved = candidate;
      if (hasCloudAdminAccess) {
        try {
          saved = await saveStoreSettingsToStore(candidate);
        } catch {
          saved = candidate;
        }
      }
      onSettingsChanged(saved);
      saveLocalSettingsOverride(saved);
      setSettingsSavedMsg(
        'Store settings and delivery fees updated immediately across the website.'
      );
    } catch (err) {
      setSettingsError(
        err instanceof Error ? err.message : 'Could not save store settings.'
      );
    } finally {
      setSavingSettings(false);
    }
  };

  /* ======================== PAGES HANDLERS ======================== */

  const handleSavePages = (e: React.FormEvent) => {
    e.preventDefault();
    const saved = savePagesContent(pagesDraft);
    onPagesContentChanged(saved);
    setPagesMsg(
      'About, Contact, Privacy, Terms & Shipping pages updated live.'
    );
  };

  const handleResetPages = () => {
    const saved = savePagesContent(DEFAULT_PAGES_CONTENT);
    setPagesDraft(saved);
    onPagesContentChanged(saved);
    setPagesMsg('Storefront page copy restored to defaults.');
  };

  const handleAdminLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setResetSuccessMsg(null);
    setLoginLoading(true);
    try {
      const signedIn = await signInWithEmailPassword(loginEmail, loginPassword);
      setLoginPassword('');
      onAdminAuthenticated?.(signedIn);
      if (!isVerifiedAdmin(signedIn)) {
        setLoginError(
          `Signed in as ${signedIn.email}, which does not have Admin role. Please sign in with your store admin email.`
        );
      }
    } catch (err) {
      setLoginError(
        err instanceof Error
          ? err.message
          : 'Unable to sign in. Please check your email and password.'
      );
    } finally {
      setLoginLoading(false);
    }
  };

  const handleAdminForgotPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setResetSuccessMsg(null);
    setResetSending(true);
    try {
      const targetEmail = (resetEmailInput || loginEmail).trim().toLowerCase();
      await sendPasswordReset(targetEmail, '/admin');
      setResetSuccessMsg(
        `Password reset email sent to ${targetEmail} via Supabase Auth. Check your inbox and spam folder.`
      );
      setForgotMode(false);
    } catch (err) {
      setLoginError(
        err instanceof Error
          ? err.message
          : 'Could not send password reset email.'
      );
    } finally {
      setResetSending(false);
    }
  };

  if (!authReady) {
    return (
      <section className="max-w-3xl mx-auto px-4 py-16 text-center text-sm text-[#57486B]">
        Checking admin session...
      </section>
    );
  }

  if (!user) {
    return (
      <section className="max-w-md mx-auto px-4 py-12 sm:py-16">
        <div className="bg-white border border-[#E8DFF0] rounded-2xl p-6 sm:p-8 shadow-sm">
          <div className="text-center mb-6">
            <div className="w-12 h-12 rounded-xl bg-[#F4EFF8] text-[#5B21B6] border border-[#DFC484]/60 flex items-center justify-center mx-auto mb-3">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <p className="text-xs uppercase tracking-[0.18em] text-[#9A6E15] font-semibold mb-1">
              {storeSettings.brandName || 'Git Varieties and Essentials Store'}
            </p>
            <h1 className="font-display text-2xl font-semibold text-[#1E122B]">
              Admin Login
            </h1>
            <p className="text-sm text-[#57486B] mt-1">
              Sign in with your Supabase Auth admin email and password to manage Products, Orders, and Categories.
            </p>
          </div>

          {loginError && (
            <div
              role="alert"
              className="mb-4 p-3 rounded-lg bg-[#FDF2F4] border border-[#F5C2C7] text-xs text-[#842029]"
            >
              {loginError}
            </div>
          )}

          {resetSuccessMsg && (
            <div
              role="status"
              className="mb-4 p-3 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] text-xs text-[#065F46]"
            >
              {resetSuccessMsg}
            </div>
          )}

          {forgotMode ? (
            <form onSubmit={handleAdminForgotPasswordSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="admin-reset-email"
                  className="block text-xs font-semibold text-[#1E122B] mb-1"
                >
                  Admin Email Address *
                </label>
                <div className="relative">
                  <Mail
                    className="w-4 h-4 text-[#7A6B8D] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="admin-reset-email"
                    type="email"
                    required
                    maxLength={150}
                    value={resetEmailInput}
                    onChange={(e) => setResetEmailInput(e.target.value)}
                    placeholder="Enter your admin email"
                    className="w-full h-11 pl-9 pr-3.5 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg focus:outline-none focus:border-[#5B21B6] focus:bg-white"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={resetSending}
                className="w-full h-11 px-4 bg-[#5B21B6] text-white text-sm font-semibold rounded-lg hover:bg-[#4C1D95] disabled:opacity-60 transition-colors cursor-pointer"
              >
                {resetSending ? 'Sending Reset Email...' : 'Send Password Reset Email'}
              </button>

              <button
                type="button"
                onClick={() => {
                  setForgotMode(false);
                  setLoginError(null);
                }}
                className="w-full h-10 text-xs font-semibold text-[#5B21B6] hover:underline cursor-pointer"
              >
                Back to Admin Login
              </button>
            </form>
          ) : (
            <form onSubmit={handleAdminLoginSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="admin-login-email"
                  className="block text-xs font-semibold text-[#1E122B] mb-1"
                >
                  Email Address *
                </label>
                <div className="relative">
                  <Mail
                    className="w-4 h-4 text-[#7A6B8D] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="admin-login-email"
                    type="email"
                    autoComplete="email"
                    required
                    maxLength={150}
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    placeholder="Enter your admin email"
                    className="w-full h-11 pl-9 pr-3.5 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg focus:outline-none focus:border-[#5B21B6] focus:bg-white"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label
                    htmlFor="admin-login-password"
                    className="block text-xs font-semibold text-[#1E122B]"
                  >
                    Password *
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setResetEmailInput(loginEmail);
                      setForgotMode(true);
                      setLoginError(null);
                      setResetSuccessMsg(null);
                    }}
                    className="text-xs font-semibold text-[#5B21B6] hover:underline cursor-pointer"
                  >
                    Forgot Password?
                  </button>
                </div>
                <div className="relative">
                  <Lock
                    className="w-4 h-4 text-[#7A6B8D] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="admin-login-password"
                    type={showLoginPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full h-11 pl-9 pr-10 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg focus:outline-none focus:border-[#5B21B6] focus:bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => setShowLoginPassword((prev) => !prev)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#6B5B7E] hover:text-[#1E122B] cursor-pointer"
                    aria-label={showLoginPassword ? 'Hide password' : 'Show password'}
                  >
                    {showLoginPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loginLoading}
                className="w-full h-11 px-4 bg-[#5B21B6] text-white text-sm font-semibold rounded-lg hover:bg-[#4C1D95] border-b-2 border-[#C9972C] disabled:opacity-60 transition-colors cursor-pointer"
              >
                {loginLoading ? 'Signing In...' : 'Sign In to Admin'}
              </button>
            </form>
          )}

          {onBackToStore && (
            <div className="mt-5 pt-4 border-t border-[#E8DFF0] text-center">
              <button
                type="button"
                onClick={onBackToStore}
                className="text-xs font-semibold text-[#57486B] hover:text-[#5B21B6] cursor-pointer"
              >
                Return to Storefront
              </button>
            </div>
          )}
        </div>
      </section>
    );
  }

  if (!hasFrontendAdminAccess) {
    return (
      <section className="max-w-md mx-auto px-4 py-16">
        <div className="bg-white border border-[#E8DFF0] rounded-2xl p-8 text-center shadow-sm space-y-4">
          <div className="w-12 h-12 rounded-xl bg-[#FDF2F4] text-[#842029] flex items-center justify-center mx-auto">
            <Lock className="w-5 h-5" />
          </div>
          <h1 className="font-display text-2xl font-semibold text-[#1E122B]">
            Access denied
          </h1>
          <p className="text-sm text-[#57486B]">
            Signed in as <strong className="text-[#1E122B]">{user.email}</strong>. Only the store admin account ({ADMIN_EMAIL}) is authorized to view the Admin Dashboard.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => void onLogout()}
              className="h-10 px-4 bg-[#5B21B6] text-white text-sm font-semibold rounded-lg hover:bg-[#4C1D95] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Logout &amp; Switch Account</span>
            </button>
            {onBackToStore && (
              <button
                type="button"
                onClick={onBackToStore}
                className="h-10 px-4 border border-[#D4C3E8] text-[#1E122B] text-sm font-semibold rounded-lg hover:bg-[#F4EFF8] cursor-pointer"
              >
                Return Home
              </button>
            )}
          </div>
        </div>
      </section>
    );
  }

  const sidebarItems: {
    id: AdminTab;
    label: string;
    badge?: number;
    alertBadge?: number;
    icon: React.ReactNode;
  }[] = [
    {
      id: 'products',
      label: 'Products',
      badge: activeProducts.length,
      icon: <ShoppingBag className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'orders',
      label: 'Orders',
      badge: orders.length,
      alertBadge: newOrdersCount,
      icon: <Package className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'customers',
      label: 'Customers',
      badge: customerRecords.length,
      icon: <Users className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'categories',
      label: 'Categories',
      badge: categories.length,
      icon: <FolderKanban className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'banners',
      label: 'Banners',
      icon: <ImageIcon className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'blog',
      label: 'Blog',
      badge: blogPosts.length,
      icon: <BookOpen className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'settings',
      label: 'Settings',
      icon: <SettingsIcon className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'pages',
      label: 'Pages',
      icon: <FileText className="w-4 h-4 shrink-0" />,
    },
  ];

  const activeTabTitle =
    sidebarItems.find((item) => item.id === activeTab)?.label || 'Products';

  const handleSelectNavTab = (tabId: AdminTab) => {
    setActiveTab(tabId);
    setMobileSidebarOpen(false);
  };

  const handleEnableBrowserAlerts = async () => {
    playOrderAlertSound();
    const perm = await requestBrowserOrderNotificationsPermission();
    setBrowserAlertPerm(perm);
  };

  return (
    <section className="max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-8 py-6 pb-24">
      <div className="flex flex-col lg:flex-row gap-6 items-start">
        {/* ================= DESKTOP SIDEBAR NAVIGATION ================= */}
        <aside
          aria-label="Admin Navigation Sidebar"
          className="hidden lg:flex lg:flex-col w-64 shrink-0 bg-[#1E122B] text-[#F4EFF8] rounded-2xl border border-[#321E47] p-4 sticky top-20 shadow-sm"
        >
          <div className="pb-4 mb-4 border-b border-white/10">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-[#DFC484]">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Admin Dashboard</span>
            </div>
            <h2 className="font-display text-lg font-semibold text-white mt-1 leading-snug">
              Git Varieties
            </h2>
            <p className="text-xs text-[#C4B5D6] truncate mt-0.5">
              {user?.email || ADMIN_EMAIL}
            </p>
          </div>

          <nav className="space-y-1 flex-1">
            {sidebarItems.map((item) => {
              const isActive = activeTab === item.id;
              const hasNewAlert = (item.alertBadge ?? 0) > 0;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectNavTab(item.id)}
                  className={`w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    isActive
                      ? 'bg-[#C9972C] text-[#1E122B] font-semibold'
                      : 'text-[#EAE2F3] hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5">
                    {item.icon}
                    <span>{item.label}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    {hasNewAlert && (
                      <span
                        className="text-[11px] font-bold tabular-nums px-2 py-0.5 rounded-full bg-[#DC2626] text-white shadow-xs"
                        aria-label={`${item.alertBadge} new ${item.label.toLowerCase()}`}
                      >
                        {item.alertBadge} new
                      </span>
                    )}
                    {typeof item.badge === 'number' && !hasNewAlert && (
                      <span
                        className={`text-xs font-semibold tabular-nums px-2 py-0.5 rounded-md ${
                          isActive
                            ? 'bg-[#1E122B]/15 text-[#1E122B]'
                            : 'bg-white/10 text-[#DFC484]'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </nav>

          <div className="pt-4 mt-6 border-t border-white/10 space-y-2">
            {onBackToStore && (
              <button
                type="button"
                onClick={onBackToStore}
                className="w-full h-9 px-3 rounded-lg border border-white/20 text-white text-xs font-semibold hover:bg-white/10 transition-colors cursor-pointer"
              >
                View Storefront
              </button>
            )}
            <button
              type="button"
              onClick={() => void onLogout()}
              className="w-full h-9 px-3 rounded-lg bg-white/10 hover:bg-[#842029] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Logout Admin</span>
            </button>
          </div>
        </aside>

        {/* Mobile Slide-Out Sidebar Drawer */}
        {mobileSidebarOpen && (
          <div
            className="fixed inset-0 z-50 lg:hidden flex bg-[#1E122B]/60 backdrop-blur-xs"
            role="dialog"
            aria-modal="true"
            aria-label="Mobile Admin Navigation"
          >
            <div className="w-72 max-w-[85vw] bg-[#1E122B] text-[#F4EFF8] h-full p-5 flex flex-col justify-between shadow-2xl overflow-y-auto">
              <div>
                <div className="flex items-center justify-between pb-4 mb-4 border-b border-white/10">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#DFC484]">
                      Admin Dashboard
                    </p>
                    <h2 className="font-display text-lg font-semibold text-white">
                      Git Varieties
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMobileSidebarOpen(false)}
                    className="w-9 h-9 rounded-lg border border-white/15 inline-flex items-center justify-center text-white cursor-pointer"
                    aria-label="Close admin sidebar"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <nav className="space-y-1">
                  {sidebarItems.map((item) => {
                    const isActive = activeTab === item.id;
                    const hasNewAlert = (item.alertBadge ?? 0) > 0;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleSelectNavTab(item.id)}
                        className={`w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-medium cursor-pointer ${
                          isActive
                            ? 'bg-[#C9972C] text-[#1E122B] font-semibold'
                            : 'text-[#EAE2F3] hover:bg-white/10'
                        }`}
                      >
                        <span className="inline-flex items-center gap-2.5">
                          {item.icon}
                          <span>{item.label}</span>
                        </span>
                        {hasNewAlert ? (
                          <span className="text-[11px] font-bold tabular-nums px-2 py-0.5 rounded-full bg-[#DC2626] text-white">
                            {item.alertBadge} new
                          </span>
                        ) : (
                          typeof item.badge === 'number' && (
                            <span className="text-xs font-semibold tabular-nums">
                              {item.badge}
                            </span>
                          )
                        )}
                      </button>
                    );
                  })}
                </nav>
              </div>

              <button
                type="button"
                onClick={() => {
                  setMobileSidebarOpen(false);
                  void onLogout();
                }}
                className="w-full h-10 px-4 mt-4 rounded-lg bg-[#842029] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>Logout Admin</span>
              </button>
            </div>
            <div
              className="flex-1"
              onClick={() => setMobileSidebarOpen(false)}
              aria-hidden="true"
            />
          </div>
        )}

        {/* ================= MAIN WORKSPACE AREA ================= */}
        <div className="flex-1 min-w-0 w-full space-y-5">
          {/* Top Workspace Header */}
          <div className="bg-white border border-[#E8DFF0] rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileSidebarOpen(true)}
                className="lg:hidden w-10 h-10 rounded-lg border border-[#D4C3E8] bg-[#FAF8FB] inline-flex items-center justify-center text-[#1E122B] cursor-pointer shrink-0"
                aria-label="Open admin menu"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div>
                <p className="text-xs text-[#6B5B7E] font-medium">
                  Git Varieties Admin <span aria-hidden="true">/</span>{' '}
                  <span className="text-[#9A6E15] font-semibold">
                    {activeTabTitle}
                  </span>
                </p>
                <h1 className="font-display text-xl sm:text-2xl font-semibold text-[#1E122B] leading-tight">
                  Manage {activeTabTitle}
                </h1>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('products');
                  openCreateModal();
                }}
                className="h-10 px-4 bg-[#5B21B6] text-white text-xs sm:text-sm font-semibold rounded-lg hover:bg-[#4C1D95] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>Add Product</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  void onRefreshAll();
                  void loadOrdersAndCustomers(undefined, true);
                }}
                className="h-10 px-3.5 border border-[#D4C3E8] bg-white text-[#1E122B] text-xs sm:text-sm font-medium rounded-lg hover:bg-[#F4EFF8] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <RefreshCw
                  className={`w-4 h-4 ${ordersLoading ? 'animate-spin' : ''}`}
                />
                <span>Refresh</span>
              </button>
            </div>
          </div>

          {supabaseStatus.permissionDenied && (
            <div className="bg-[#FFFBEB] border border-[#F3DC96] rounded-2xl p-4 space-y-3">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="space-y-1">
                  <p className="text-xs sm:text-sm font-semibold text-[#7C560A] inline-flex items-center gap-1.5">
                    <Database className="w-4 h-4 shrink-0" />
                    <span>
                      Supabase Table Permission Needed (42501) — Storefront using cached products
                    </span>
                  </p>
                  <p className="text-xs text-[#6B4E12]">
                    Your Supabase <code className="font-mono font-semibold">products</code> and{' '}
                    <code className="font-mono font-semibold">orders</code> tables returned{' '}
                    <code className="font-mono">permission denied</code>. Copy and run this SQL once in your Supabase SQL Editor, then click Retry Sync.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleCopySqlSnippet}
                    className="h-9 px-3.5 border border-[#C9972C] bg-white text-[#7C560A] text-xs font-semibold rounded-lg hover:bg-[#FEF3C7] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    {copiedSql ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[#15803D]" />
                        <span>SQL Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy Setup SQL</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    disabled={migratingToSupabase}
                    onClick={() => void handleMigrateProductsToSupabase()}
                    className="h-9 px-3.5 rounded-lg bg-[#5B21B6] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-[#4C1D95] disabled:opacity-60 cursor-pointer whitespace-nowrap"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${
                        migratingToSupabase ? 'animate-spin' : ''
                      }`}
                    />
                    <span>
                      {migratingToSupabase
                        ? 'Syncing...'
                        : 'Retry Sync to Supabase'}
                    </span>
                  </button>
                </div>
              </div>
              <pre className="text-[11px] leading-relaxed bg-[#1E122B] text-[#FAF8FB] rounded-xl p-3 overflow-x-auto">
                {SUPABASE_SQL_SETUP_SNIPPET}
              </pre>
            </div>
          )}

          {/* Mobile Section Switcher */}
          <div className="lg:hidden flex items-center gap-1.5 p-1.5 bg-[#F4EFF8] border border-[#E2D6EE] rounded-xl overflow-x-auto">
            {sidebarItems.map((item) => {
              const hasNewAlert = (item.alertBadge ?? 0) > 0;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectNavTab(item.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    activeTab === item.id
                      ? 'bg-[#5B21B6] text-white'
                      : 'text-[#57486B] hover:text-[#1E122B]'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                  {hasNewAlert && (
                    <span className="px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-[#DC2626] text-white tabular-nums">
                      {item.alertBadge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Unseen Orders Instant Banner */}
          {newOrdersCount > 0 && (
            <div className="bg-[#FEF2F2] border border-[#FECACA] rounded-2xl p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-xs sm:text-sm text-[#991B1B]">
                <span className="w-8 h-8 rounded-full bg-[#DC2626] text-white inline-flex items-center justify-center shrink-0">
                  <BellRing className="w-4 h-4" />
                </span>
                <div>
                  <p className="font-bold">
                    {newOrdersCount}{' '}
                    {newOrdersCount === 1
                      ? 'New Customer Order'
                      : 'New Customer Orders'}{' '}
                    Waiting
                  </p>
                  <p className="text-xs text-[#B91C1C]">
                    Tap an order in Orders to inspect payment receipt and mark as Seen.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('orders');
                    setOrderReadFilter('new');
                  }}
                  className="h-9 px-3.5 rounded-lg bg-[#DC2626] text-white text-xs font-semibold hover:bg-[#B91C1C] cursor-pointer whitespace-nowrap"
                >
                  View New Orders ({newOrdersCount})
                </button>
                <button
                  type="button"
                  onClick={handleMarkAllOrdersSeen}
                  className="h-9 px-3 rounded-lg bg-white border border-[#FECACA] text-[#991B1B] text-xs font-semibold hover:bg-[#FEE2E2] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  <span>Mark All Seen</span>
                </button>
              </div>
            </div>
          )}

          {/* Compact Store KPI Strip */}
          <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
            <button
              type="button"
              onClick={() => setActiveTab('products')}
              className="text-left bg-white border border-[#E8DFF0] hover:border-[#5B21B6] rounded-xl p-4 flex items-start justify-between gap-2 transition-colors cursor-pointer"
            >
              <div>
                <p className="text-xs font-medium text-[#6B5B7E]">Products</p>
                <p className="font-display text-2xl font-bold text-[#1E122B] tabular-nums mt-0.5">
                  {stats.totalProducts}
                </p>
                <p className="text-[11px] text-[#9A6E15] font-medium mt-0.5">
                  {lowStockProducts.length} low / out of stock
                </p>
              </div>
              <ShoppingBag className="w-5 h-5 text-[#9A6E15] shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('orders')}
              className="text-left bg-white border border-[#E8DFF0] hover:border-[#5B21B6] rounded-xl p-4 flex items-start justify-between gap-2 transition-colors cursor-pointer relative"
            >
              <div>
                <div className="flex items-center gap-1.5">
                  <p className="text-xs font-medium text-[#6B5B7E]">Orders</p>
                  {newOrdersCount > 0 && (
                    <span className="px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-[#DC2626] text-white tabular-nums">
                      {newOrdersCount} new
                    </span>
                  )}
                </div>
                <p className="font-display text-2xl font-bold text-[#5B21B6] tabular-nums mt-0.5">
                  {stats.totalOrders}
                </p>
                <p
                  className={`text-[11px] mt-0.5 ${
                    newOrdersCount > 0
                      ? 'text-[#DC2626] font-semibold'
                      : 'text-[#57486B]'
                  }`}
                >
                  {newOrdersCount > 0
                    ? `${newOrdersCount} unseen order(s)`
                    : 'View & update status'}
                </p>
              </div>
              <Package className="w-5 h-5 text-[#5B21B6] shrink-0" />
            </button>

            <div className="bg-white border border-[#E8DFF0] rounded-xl p-4 flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-medium text-[#6B5B7E]">
                  Sales Revenue
                </p>
                <p className="font-display text-xl sm:text-2xl font-bold text-[#0F766E] tabular-nums mt-0.5">
                  {formatNaira(stats.totalSalesNgn)}
                </p>
                <p className="text-[11px] text-[#57486B] mt-0.5">
                  Active &amp; delivered orders
                </p>
              </div>
              <DollarSign className="w-5 h-5 text-[#0F766E] shrink-0" />
            </div>

            <button
              type="button"
              onClick={() => setActiveTab('customers')}
              className="text-left bg-white border border-[#E8DFF0] hover:border-[#5B21B6] rounded-xl p-4 flex items-start justify-between gap-2 transition-colors cursor-pointer"
            >
              <div>
                <p className="text-xs font-medium text-[#6B5B7E]">Customers</p>
                <p className="font-display text-2xl font-bold text-[#1E122B] tabular-nums mt-0.5">
                  {stats.totalCustomers}
                </p>
                <p className="text-[11px] text-[#57486B] mt-0.5">
                  Registered &amp; guest buyers
                </p>
              </div>
              <Users className="w-5 h-5 text-[#5B21B6] shrink-0" />
            </button>
          </div>

          {/* ================= 1. PRODUCTS SECTION ================= */}
          {activeTab === 'products' && (
            <div className="space-y-5">
              {lowStockProducts.length > 0 && (
                <div className="p-3.5 rounded-xl bg-[#FFFBEB] border border-[#F3DC96] flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs sm:text-sm text-[#7C560A]">
                    <AlertTriangle className="w-4 h-4 text-[#C9972C] shrink-0" />
                    <span>
                      <strong>{lowStockProducts.length}</strong>{' '}
                      {lowStockProducts.length === 1 ? 'product is' : 'products are'}{' '}
                      low or out of stock (&le; {LOW_STOCK_THRESHOLD} units).
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setProductCategoryFilter((prev) =>
                        prev === 'Low Stock' ? 'All' : 'Low Stock'
                      )
                    }
                    className="px-3 py-1 rounded-lg bg-white border border-[#F3DC96] text-xs font-semibold text-[#7C560A] hover:bg-[#FEF3C7] cursor-pointer"
                  >
                    {productCategoryFilter === 'Low Stock'
                      ? 'Show All Products'
                      : 'Filter Low Stock'}
                  </button>
                </div>
              )}

              <div className="bg-white border border-[#E8DFF0] rounded-xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="flex flex-col sm:flex-row gap-3 flex-1">
                  <div className="relative flex-1 max-w-sm">
                    <Search className="w-4 h-4 text-[#6B5B7E] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      value={productSearch}
                      onChange={(e) => setProductSearch(e.target.value)}
                      placeholder="Search product name, category, keyword..."
                      aria-label="Search products"
                      className="w-full h-10 pl-9 pr-3 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg focus:outline-none focus:border-[#5B21B6]"
                    />
                  </div>

                  <select
                    aria-label="Filter products by category"
                    value={productCategoryFilter}
                    onChange={(e) => setProductCategoryFilter(e.target.value)}
                    className="h-10 px-3 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg text-[#1E122B] focus:outline-none focus:border-[#5B21B6]"
                  >
                    <option value="All">
                      All Categories ({activeProducts.length})
                    </option>
                    <option value="Low Stock">
                      Low / Out of Stock ({lowStockProducts.length})
                    </option>
                    {productCategoryOptions.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={openCreateModal}
                    className="h-10 px-5 bg-[#5B21B6] text-white text-sm font-semibold rounded-lg hover:bg-[#4C1D95] inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Add New Product</span>
                  </button>
                </div>
              </div>

              {productMsg && (
                <div className="p-3.5 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] text-sm text-[#0F766E]">
                  {productMsg}
                </div>
              )}
              {productError && (
                <div
                  role="alert"
                  className="p-3.5 rounded-lg bg-[#FDF2F4] border border-[#F5C2C7] text-sm text-[#842029]"
                >
                  {productError}
                </div>
              )}

              <div className="bg-white border border-[#E8DFF0] rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#E8DFF0] bg-[#FAF8FB] text-xs font-semibold text-[#6B5B7E]">
                        <th className="py-3.5 px-4">Product</th>
                        <th className="py-3.5 px-4">Category</th>
                        <th className="py-3.5 px-4">Price (₦)</th>
                        <th className="py-3.5 px-4">Stock</th>
                        <th className="py-3.5 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E8DFF0] text-sm">
                      {filteredProducts.map((product) => (
                        <tr key={product.id} className="hover:bg-[#FAF8FB]/60">
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-3">
                              <img
                                src={product.imageUrl}
                                alt={product.name}
                                referrerPolicy="no-referrer"
                                className="w-12 h-12 rounded-lg object-cover bg-[#F4EFF8] shrink-0"
                              />
                              <div className="min-w-0">
                                <p className="font-semibold text-[#1E122B] truncate max-w-xs">
                                  {product.name}
                                </p>
                                <p className="text-xs text-[#6B5B7E] truncate max-w-xs">
                                  {product.description}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-[#4A3B5C] whitespace-nowrap">
                            <div>{product.category}</div>
                            {product.subCategory && (
                              <div className="text-xs font-semibold text-[#5B21B6]">
                                Sub: {product.subCategory}
                              </div>
                            )}
                            {product.sizes && (
                              <div className="text-xs text-[#6B5B7E]">
                                Sizes: {product.sizes}
                              </div>
                            )}
                          </td>
                          <td className="py-3.5 px-4 tabular-nums whitespace-nowrap">
                            <span className="font-semibold text-[#1E122B]">
                              {formatNaira(product.priceNgn)}
                            </span>
                            {product.oldPriceNgn && product.oldPriceNgn > 0 && (
                              <span className="ml-2 text-xs text-[#7A6B8D] line-through">
                                {formatNaira(product.oldPriceNgn)}
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            {!product.inStock || product.stockQty === 0 ? (
                              <span className="text-xs font-semibold text-[#842029]">
                                Out of Stock
                              </span>
                            ) : typeof product.stockQty === 'number' &&
                              product.stockQty <= LOW_STOCK_THRESHOLD ? (
                              <span className="text-xs font-semibold text-[#9A6E15] tabular-nums">
                                Low Stock ({product.stockQty} left)
                              </span>
                            ) : (
                              <span className="text-xs font-semibold text-[#0F766E] tabular-nums">
                                In Stock
                                {typeof product.stockQty === 'number'
                                  ? ` (${product.stockQty})`
                                  : ''}
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-right whitespace-nowrap">
                            {confirmDeleteId === product.id ? (
                              <div className="inline-flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleDeleteProduct(product.id)
                                  }
                                  className="px-2.5 py-1.5 bg-[#842029] text-white text-xs font-semibold rounded-md cursor-pointer"
                                >
                                  Confirm Delete
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="px-2.5 py-1.5 border border-[#D4C3E8] text-xs font-medium rounded-md cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <div className="inline-flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => openEditModal(product)}
                                  className="inline-flex items-center gap-1 px-3 py-1.5 border border-[#D4C3E8] rounded-md text-xs font-medium text-[#1E122B] hover:bg-[#F4EFF8] cursor-pointer"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                  <span>Edit</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(product.id)}
                                  className="inline-flex items-center gap-1 px-3 py-1.5 border border-[#F5C2C7] rounded-md text-xs font-medium text-[#842029] hover:bg-[#FDF2F4] cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>Delete</span>
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      ))}
                      {filteredProducts.length === 0 && (
                        <tr>
                          <td
                            colSpan={5}
                            className="py-10 px-4 text-center text-sm text-[#57486B]"
                          >
                            {activeProducts.length === 0 ? (
                              <div className="space-y-3">
                                <p className="font-semibold text-[#1E122B]">
                                  No products yet - Add Product
                                </p>
                                <button
                                  type="button"
                                  onClick={openCreateModal}
                                  className="h-10 px-5 bg-[#5B21B6] text-white text-sm font-semibold rounded-lg hover:bg-[#4C1D95] inline-flex items-center justify-center gap-2 cursor-pointer"
                                >
                                  <Plus className="w-4 h-4" />
                                  <span>Add Product</span>
                                </button>
                              </div>
                            ) : (
                              'No products match your search or selected category.'
                            )}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ================= 2. ORDERS SECTION ================= */}
          {activeTab === 'orders' && (
            <div className="space-y-5">
              {orderActionMessage && (
                <div className="p-3 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] text-xs font-semibold text-[#0F766E] flex items-center justify-between gap-2">
                  <span>{orderActionMessage}</span>
                  <button
                    type="button"
                    onClick={() => setOrderActionMessage(null)}
                    className="text-[#0F766E] hover:opacity-75 cursor-pointer"
                    aria-label="Dismiss order status notice"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              <div className="bg-white border border-[#E8DFF0] rounded-xl p-4 sm:p-5 space-y-4">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div className="relative flex-1 max-w-md">
                    <Search className="w-4 h-4 text-[#6B5B7E] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={orderSearch}
                      onChange={(e) => setOrderSearch(e.target.value)}
                      placeholder="Search order code e.g. GV-24C5E1"
                      aria-label="Search order code or customer name"
                      className="w-full h-10 pl-9 pr-9 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg focus:outline-none focus:border-[#5B21B6]"
                    />
                    {orderSearch && (
                      <button
                        type="button"
                        onClick={() => setOrderSearch('')}
                        aria-label="Clear order search"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded inline-flex items-center justify-center text-[#6B5B7E] hover:text-[#1E122B] hover:bg-[#EDE6F5] cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#57486B]">
                    <button
                      type="button"
                      onClick={() => void handleEnableBrowserAlerts()}
                      className="h-9 px-3 rounded-lg border border-[#D4C3E8] bg-[#FAF8FB] text-[#5B21B6] font-semibold hover:bg-[#F4EFF8] inline-flex items-center gap-1.5 cursor-pointer"
                      title="Test alert sound and allow browser notifications"
                    >
                      {browserAlertPerm === 'granted' ? (
                        <Volume2 className="w-3.5 h-3.5" />
                      ) : (
                        <Bell className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {browserAlertPerm === 'granted'
                          ? 'Alerts & Sound Active'
                          : 'Enable Sound & Alerts'}
                      </span>
                    </button>

                    {newOrdersCount > 0 && (
                      <button
                        type="button"
                        onClick={handleMarkAllOrdersSeen}
                        className="h-9 px-3 rounded-lg border border-[#FECACA] bg-[#FEF2F2] text-[#991B1B] font-semibold hover:bg-[#FEE2E2] inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <CheckCheck className="w-3.5 h-3.5" />
                        <span>Mark All Seen</span>
                      </button>
                    )}

                    <span>
                      <strong className="tabular-nums text-[#1E122B]">
                        {filteredOrders.length}
                      </strong>{' '}
                      of {orders.length} orders
                    </span>
                  </div>
                </div>

                {/* Read / Unread Filter Pills + Pipeline Status Filter Pills */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setOrderReadFilter('all')}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                      orderReadFilter === 'all'
                        ? 'bg-[#1E122B] text-white border-[#1E122B]'
                        : 'bg-white text-[#57486B] border-[#E2D6EE] hover:border-[#1E122B]'
                    }`}
                  >
                    All ({orders.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setOrderReadFilter('new')}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                      orderReadFilter === 'new'
                        ? 'bg-[#DC2626] text-white border-[#DC2626]'
                        : 'bg-[#FEF2F2] text-[#991B1B] border-[#FECACA] hover:border-[#DC2626]'
                    }`}
                  >
                    <span>New</span>
                    <span className="tabular-nums font-bold">
                      ({newOrdersCount})
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setOrderReadFilter('seen')}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                      orderReadFilter === 'seen'
                        ? 'bg-[#0F766E] text-white border-[#0F766E]'
                        : 'bg-[#ECFDF5] text-[#0F766E] border-[#A7F3D0] hover:border-[#0F766E]'
                    }`}
                  >
                    Seen ({Math.max(0, orders.length - newOrdersCount)})
                  </button>

                  <span className="mx-1 text-[#D4C3E8]" aria-hidden="true">
                    |
                  </span>

                  {['All', ...PIPELINE_STATUSES].map((filterOpt) => {
                    const active = orderStatusFilter === filterOpt;
                    return (
                      <button
                        key={filterOpt}
                        type="button"
                        onClick={() => setOrderStatusFilter(filterOpt)}
                        className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                          active
                            ? 'bg-[#5B21B6] text-white border-[#5B21B6]'
                            : 'bg-[#FAF8FB] text-[#57486B] border-[#E2D6EE] hover:border-[#5B21B6]'
                        }`}
                      >
                        {filterOpt}
                      </button>
                    );
                  })}
                </div>
              </div>

              {ordersLoading ? (
                <div className="bg-white border border-[#E8DFF0] rounded-xl p-10 text-center text-sm text-[#57486B]">
                  Loading customer orders...
                </div>
              ) : filteredOrders.length === 0 ? (
                <div className="bg-white border border-[#E8DFF0] rounded-xl p-10 text-center space-y-3">
                  <p className="font-display text-lg font-semibold text-[#1E122B]">
                    {orders.length === 0 ? 'No orders yet' : 'No matching orders'}
                  </p>
                  <p className="text-sm text-[#57486B]">
                    {orders.length === 0
                      ? 'Orders placed through Checkout & Payment will appear here.'
                      : 'Try clearing your search or status filter.'}
                  </p>
                  {orders.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setOrderSearch('');
                        setOrderStatusFilter('All');
                        setOrderReadFilter('all');
                      }}
                      className="px-4 py-2 rounded-lg bg-[#5B21B6] text-white text-xs font-semibold hover:bg-[#4C1D95] cursor-pointer"
                    >
                      Show All Orders
                    </button>
                  )}
                </div>
              ) : (
                <div className="bg-white border border-[#E8DFF0] rounded-xl overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-[#E8DFF0] bg-[#FAF8FB] text-xs font-semibold text-[#6B5B7E]">
                          <th className="py-3.5 px-4">Order ID</th>
                          <th className="py-3.5 px-4">Customer</th>
                          <th className="py-3.5 px-4">Location / State</th>
                          <th className="py-3.5 px-4 text-right">Total (₦)</th>
                          <th className="py-3.5 px-4">Status &amp; Next Action</th>
                          <th className="py-3.5 px-4">Receipt</th>
                          <th className="py-3.5 px-4 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E8DFF0] text-sm">
                        {filteredOrders.map((order) => {
                          const currentStage = normalizePipelineStatus(
                            order.status
                          );
                          const isOrderNew = isOrderNewForAdmin(
                            order,
                            seenOrderIds
                          );
                          const totalUnits = order.items.reduce(
                            (sum, it) => sum + (Number(it.quantity) || 1),
                            0
                          );
                          const firstItemName = order.items[0]?.name ?? '';
                          const safeReceiptUrl = getSafeReceiptUrl(
                            order.receiptUrl || order.receiptDataUrl
                          );
                          const receiptIsImage =
                            Boolean(safeReceiptUrl) &&
                            isReceiptImageUrl(safeReceiptUrl, order.receiptFileName) &&
                            !brokenReceiptThumbs[order.id];
                          return (
                            <tr
                              key={order.id}
                              onClick={() => handleViewOrderDetails(order)}
                              onKeyDown={(e) => {
                                if (
                                  e.target === e.currentTarget &&
                                  (e.key === 'Enter' || e.key === ' ')
                                ) {
                                  e.preventDefault();
                                  handleViewOrderDetails(order);
                                }
                              }}
                              tabIndex={0}
                              title="Click to view full products inside this order"
                              className={`cursor-pointer transition-colors focus:outline-none focus-visible:bg-[#F4EFF8] ${
                                isOrderNew
                                  ? 'bg-[#FEF2F2]/70 hover:bg-[#FEE2E2]/60'
                                  : 'hover:bg-[#FAF8FB]'
                              }`}
                            >
                              <td className="py-3.5 px-4 whitespace-nowrap">
                                <div className="flex items-center gap-2">
                                  <span className="font-bold text-[#5B21B6] tabular-nums">
                                    {order.orderNumber}
                                  </span>
                                  {isOrderNew ? (
                                    <span className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider rounded-full bg-[#DC2626] text-white">
                                      New
                                    </span>
                                  ) : (
                                    <span className="px-2 py-0.5 text-[10px] font-semibold rounded-full bg-[#ECFDF5] text-[#0F766E] border border-[#A7F3D0]">
                                      Seen
                                    </span>
                                  )}
                                </div>
                                {order.createdAt && (
                                  <div className="text-xs text-[#6B5B7E] tabular-nums mt-0.5">
                                    {order.createdAt.toLocaleString('en-NG', {
                                      dateStyle: 'short',
                                      timeStyle: 'short',
                                    })}
                                  </div>
                                )}
                              </td>
                              <td className="py-3.5 px-4 max-w-[230px]">
                                <p className="font-semibold text-[#1E122B] truncate">
                                  {order.customerName}
                                </p>
                                <p className="text-xs text-[#57486B] tabular-nums">
                                  {order.customerPhone}
                                </p>
                                {order.items.length > 0 && (
                                  <p className="text-[11px] text-[#6B5B7E] truncate mt-0.5 tabular-nums">
                                    {totalUnits}{' '}
                                    {totalUnits === 1 ? 'item' : 'items'}
                                    {firstItemName ? ` · ${firstItemName}` : ''}
                                    {order.items.length > 1
                                      ? ` +${order.items.length - 1} more`
                                      : ''}
                                  </p>
                                )}
                              </td>
                              <td className="py-3.5 px-4 text-xs text-[#4A3B5C] max-w-[200px]">
                                <p className="font-medium text-[#1E122B]">
                                  {order.state}
                                </p>
                                <p className="truncate">
                                  {order.deliveryLocation}
                                </p>
                              </td>
                              <td className="py-3.5 px-4 text-right font-bold text-[#1E122B] tabular-nums whitespace-nowrap">
                                {formatNaira(order.totalNgn)}
                              </td>
                              <td className="py-3.5 px-4">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span
                                    className={`px-2.5 py-1 text-xs font-semibold rounded-full whitespace-nowrap ${getOrderStatusBadgeClasses(
                                      currentStage
                                    )}`}
                                  >
                                    {currentStage}
                                  </span>
                                  <div
                                    className="inline-flex flex-wrap items-center gap-1.5"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    {renderAdminOrderNextButtons(order)}
                                  </div>
                                </div>
                              </td>
                              <td
                                className="py-3.5 px-4 whitespace-nowrap"
                                onClick={(e) => e.stopPropagation()}
                              >
                                {safeReceiptUrl ? (
                                  <div className="inline-flex items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        handleMarkOrderSeen(order.id);
                                        setPreviewReceiptOrder(order);
                                      }}
                                      aria-label={`Preview receipt thumbnail for ${order.orderNumber}`}
                                      className="w-10 h-10 rounded-md border border-[#D4C3E8] hover:border-[#5B21B6] bg-[#FAF8FB] overflow-hidden inline-flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                                    >
                                      {receiptIsImage ? (
                                        <img
                                          src={safeReceiptUrl}
                                          alt={`Receipt for ${order.orderNumber}`}
                                          loading="lazy"
                                          onError={() =>
                                            setBrokenReceiptThumbs((prev) => ({
                                              ...prev,
                                              [order.id]: true,
                                            }))
                                          }
                                          className="w-full h-full object-cover"
                                        />
                                      ) : (
                                        <FileText className="w-4 h-4 text-[#5B21B6]" />
                                      )}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        handleMarkOrderSeen(order.id);
                                        setPreviewReceiptOrder(order);
                                      }}
                                      className="h-8 px-2.5 rounded-md border border-[#D4C3E8] bg-white text-[#1E122B] hover:border-[#5B21B6] hover:bg-[#F4EFF8] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                                    >
                                      <Eye className="w-3.5 h-3.5 text-[#5B21B6]" />
                                      <span>View Receipt</span>
                                    </button>
                                  </div>
                                ) : (
                                  <span className="text-xs text-[#7A6B8D]">
                                    No receipt uploaded
                                  </span>
                                )}
                              </td>
                              <td
                                className="py-3.5 px-4 text-right whitespace-nowrap"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => handleViewOrderDetails(order)}
                                    className="h-8 px-3 rounded-md border border-[#5B21B6] text-[#5B21B6] bg-white hover:bg-[#F4EFF8] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <Eye className="w-3.5 h-3.5" />
                                    <span>
                                      {isOrderNew ? 'View Order' : 'Details'}
                                    </span>
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ================= 3. CUSTOMERS SECTION ================= */}
          {activeTab === 'customers' && (
            <div className="space-y-5">
              <div className="bg-white border border-[#E8DFF0] rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="relative flex-1 max-w-md">
                  <Search className="w-4 h-4 text-[#6B5B7E] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={customerSearch}
                    onChange={(e) => setCustomerSearch(e.target.value)}
                    placeholder="Search customer by name, phone, or email..."
                    aria-label="Search customers"
                    className="w-full h-10 pl-9 pr-3 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg focus:outline-none focus:border-[#5B21B6]"
                  />
                </div>
                <p className="text-xs text-[#57486B]">
                  <strong className="text-[#1E122B] tabular-nums">
                    {filteredCustomers.length}
                  </strong>{' '}
                  users listed
                </p>
              </div>

              {customersLoading ? (
                <div className="bg-white border border-[#E8DFF0] rounded-xl p-10 text-center text-sm text-[#57486B]">
                  Loading customers...
                </div>
              ) : filteredCustomers.length === 0 ? (
                <div className="bg-white border border-[#E8DFF0] rounded-xl p-10 text-center">
                  <p className="font-display text-lg font-semibold text-[#1E122B] mb-1">
                    No customers found
                  </p>
                  <p className="text-sm text-[#57486B]">
                    Users who sign up or place orders at checkout appear here.
                  </p>
                </div>
              ) : (
                <div className="bg-white border border-[#E8DFF0] rounded-xl overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-[#E8DFF0] bg-[#FAF8FB] text-xs font-semibold text-[#6B5B7E]">
                          <th className="py-3.5 px-4">Name</th>
                          <th className="py-3.5 px-4">Phone</th>
                          <th className="py-3.5 px-4">Email</th>
                          <th className="py-3.5 px-4 text-right">Orders</th>
                          <th className="py-3.5 px-4 text-right">
                            Total Spent
                          </th>
                          <th className="py-3.5 px-4 text-right">History</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E8DFF0] text-sm">
                        {filteredCustomers.map((customer) => (
                          <tr
                            key={customer.id}
                            className="hover:bg-[#FAF8FB]/70"
                          >
                            <td className="py-3.5 px-4 font-semibold text-[#1E122B]">
                              {customer.name}
                              {customer.state && (
                                <div className="text-xs font-normal text-[#6B5B7E]">
                                  {customer.state}
                                </div>
                              )}
                            </td>
                            <td className="py-3.5 px-4 tabular-nums text-[#4A3B5C] whitespace-nowrap">
                              {customer.phone}
                            </td>
                            <td className="py-3.5 px-4 text-[#4A3B5C]">
                              {customer.email}
                            </td>
                            <td className="py-3.5 px-4 text-right font-bold text-[#5B21B6] tabular-nums">
                              {customer.totalOrders}
                            </td>
                            <td className="py-3.5 px-4 text-right font-semibold text-[#0F766E] tabular-nums whitespace-nowrap">
                              {formatNaira(customer.totalSpentNgn)}
                            </td>
                            <td className="py-3.5 px-4 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => setSelectedCustomer(customer)}
                                className="h-8 px-3 rounded-md border border-[#D4C3E8] text-xs font-semibold text-[#1E122B] hover:bg-[#F4EFF8] cursor-pointer"
                              >
                                View
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ================= 4. CATEGORIES SECTION ================= */}
          {activeTab === 'categories' && (
            <div className="space-y-6">
              {categoryError && (
                <div
                  role="alert"
                  className="p-3.5 rounded-lg bg-[#FDF2F4] border border-[#F5C2C7] text-sm text-[#842029]"
                >
                  {categoryError}
                </div>
              )}
              {categoryMsg && (
                <div className="p-3.5 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] text-sm text-[#0F766E]">
                  {categoryMsg}
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <form
                  onSubmit={handleAddCategory}
                  className="bg-white border border-[#E8DFF0] rounded-xl p-6 space-y-4"
                >
                  <h3 className="font-display text-lg font-semibold text-[#1E122B]">
                    Add New Category
                  </h3>

                  <div>
                    <label
                      htmlFor="new-cat-name"
                      className="block text-xs font-semibold text-[#1E122B] mb-1"
                    >
                      Category Name *
                    </label>
                    <input
                      id="new-cat-name"
                      type="text"
                      required
                      maxLength={80}
                      value={newCatName}
                      onChange={(e) => setNewCatName(e.target.value)}
                      placeholder="e.g. Electronics, Home, Beauty..."
                      className="w-full h-11 px-3.5 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg focus:outline-none focus:border-[#5B21B6]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="new-cat-sub"
                      className="block text-xs font-semibold text-[#1E122B] mb-1"
                    >
                      Subtitle (Optional)
                    </label>
                    <input
                      id="new-cat-sub"
                      type="text"
                      maxLength={200}
                      value={newCatSubtitle}
                      onChange={(e) => setNewCatSubtitle(e.target.value)}
                      placeholder="e.g. Gadgets, appliances, home essentials"
                      className="w-full h-11 px-3.5 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg focus:outline-none focus:border-[#5B21B6]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#1E122B] mb-1.5">
                      Category Picture
                    </label>
                    <input
                      ref={newCatFileRef}
                      type="file"
                      accept="image/*"
                      onChange={(e) => void handleCategoryImageUpload(e, 'new')}
                      className="hidden"
                    />
                    <div className="flex items-center gap-3">
                      <img
                        src={newCatImage}
                        alt="New category preview"
                        className="w-14 h-14 rounded-lg object-cover border border-[#E2D6EE] shrink-0"
                      />
                      <button
                        type="button"
                        disabled={uploadingCatImg}
                        onClick={() => newCatFileRef.current?.click()}
                        className="h-10 px-4 border border-[#D4C3E8] rounded-lg text-xs font-semibold text-[#5B21B6] hover:bg-[#F4EFF8] inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Upload className="w-4 h-4" />
                        <span>
                          {uploadingCatImg ? 'Uploading...' : 'Upload Picture'}
                        </span>
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={savingCategory || uploadingCatImg}
                    className="h-11 px-5 bg-[#5B21B6] text-white text-sm font-semibold rounded-lg hover:bg-[#4C1D95] disabled:opacity-60 inline-flex items-center gap-2 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Add New Category</span>
                  </button>
                </form>

                <div className="bg-white border border-[#E8DFF0] rounded-xl p-6 space-y-4">
                  <h3 className="font-display text-lg font-semibold text-[#1E122B]">
                    Move Product to Another Category
                  </h3>
                  <p className="text-xs text-[#57486B]">
                    Pick any product and assign it to another category
                    immediately.
                  </p>

                  <div>
                    <label
                      htmlFor="move-prod-select"
                      className="block text-xs font-semibold text-[#1E122B] mb-1"
                    >
                      Select Product
                    </label>
                    <select
                      id="move-prod-select"
                      value={moveProductId}
                      onChange={(e) => setMoveProductId(e.target.value)}
                      className="w-full h-11 px-3.5 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg focus:outline-none focus:border-[#5B21B6]"
                    >
                      {activeProducts.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.category})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="move-target-cat"
                      className="block text-xs font-semibold text-[#1E122B] mb-1"
                    >
                      Move to Category
                    </label>
                    <select
                      id="move-target-cat"
                      value={moveTargetCategory}
                      onChange={(e) => setMoveTargetCategory(e.target.value)}
                      className="w-full h-11 px-3.5 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg focus:outline-none focus:border-[#5B21B6]"
                    >
                      {categories.map((c) => (
                        <option key={c.category} value={c.category}>
                          {c.category}
                        </option>
                      ))}
                    </select>
                  </div>

                  <button
                    type="button"
                    disabled={
                      savingCategory || !moveProductId || !moveTargetCategory
                    }
                    onClick={() =>
                      void handleMoveProductCategory(
                        moveProductId,
                        moveTargetCategory
                      )
                    }
                    className="h-11 px-5 bg-[#4C1D95] text-white text-sm font-semibold rounded-lg hover:bg-[#5B21B6] disabled:opacity-60 inline-flex items-center gap-2 cursor-pointer"
                  >
                    <ArrowRightLeft className="w-4 h-4" />
                    <span>Move Product</span>
                  </button>
                </div>
              </div>

              <div className="bg-white border border-[#E8DFF0] rounded-xl divide-y divide-[#E8DFF0]">
                {categories.map((cat) => {
                  const catKey = cat.id || cat.category;
                  const isEditing = editingCatId === catKey;
                  const productCount = activeProducts.filter(
                    (p) => p.category === cat.category
                  ).length;

                  return (
                    <div key={catKey} className="p-4 sm:p-5">
                      {isEditing ? (
                        <div className="space-y-3">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <input
                              type="text"
                              maxLength={80}
                              value={editCatName}
                              onChange={(e) => setEditCatName(e.target.value)}
                              placeholder="Category Name"
                              aria-label="Edit category name"
                              className="h-10 px-3 text-sm bg-[#FAF8FB] border border-[#D4C3E8] rounded-lg focus:outline-none focus:border-[#5B21B6]"
                            />
                            <input
                              type="text"
                              maxLength={200}
                              value={editCatSubtitle}
                              onChange={(e) =>
                                setEditCatSubtitle(e.target.value)
                              }
                              placeholder="Category Subtitle"
                              aria-label="Edit category subtitle"
                              className="h-10 px-3 text-sm bg-[#FAF8FB] border border-[#D4C3E8] rounded-lg focus:outline-none focus:border-[#5B21B6]"
                            />
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-center gap-3">
                              <img
                                src={editCatImage}
                                alt={editCatName}
                                className="w-11 h-11 rounded-lg object-cover border border-[#E2D6EE]"
                              />
                              <input
                                ref={editCatFileRef}
                                type="file"
                                accept="image/*"
                                onChange={(e) =>
                                  void handleCategoryImageUpload(e, 'edit')
                                }
                                className="hidden"
                              />
                              <button
                                type="button"
                                disabled={uploadingCatImg}
                                onClick={() => editCatFileRef.current?.click()}
                                className="h-9 px-3 border border-[#D4C3E8] rounded-lg text-xs font-semibold text-[#5B21B6] cursor-pointer"
                              >
                                Change Picture
                              </button>
                            </div>

                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                disabled={savingCategory}
                                onClick={() => void handleSaveCategoryEdit(cat)}
                                className="h-9 px-4 bg-[#0F766E] text-white text-xs font-semibold rounded-lg cursor-pointer"
                              >
                                Save Category
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingCatId(null)}
                                className="h-9 px-3 border border-[#D4C3E8] text-xs font-medium rounded-lg cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                          <div className="flex items-center gap-3.5 min-w-0">
                            <img
                              src={cat.imageUrl}
                              alt={cat.category}
                              className="w-14 h-14 rounded-lg object-cover bg-[#F4EFF8] shrink-0"
                            />
                            <div className="min-w-0">
                              <h4 className="font-semibold text-[#1E122B] truncate">
                                {cat.category}
                              </h4>
                              <p className="text-xs text-[#57486B] truncate">
                                {cat.subtitle}
                              </p>
                              <p className="text-xs font-medium text-[#5B21B6] mt-0.5 tabular-nums">
                                {productCount}{' '}
                                {productCount === 1 ? 'product' : 'products'}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => startEditCategory(cat)}
                              className="h-9 px-3 border border-[#D4C3E8] rounded-lg text-xs font-semibold text-[#1E122B] hover:bg-[#F4EFF8] inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              disabled={savingCategory || categories.length <= 1}
                              onClick={() => void handleDeleteCategory(cat)}
                              className="h-9 px-3 border border-[#F5C2C7] rounded-lg text-xs font-semibold text-[#842029] hover:bg-[#FDF2F4] disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Delete</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ================= 5. BANNERS SECTION ================= */}
          {activeTab === 'banners' && (
            <form onSubmit={handleSaveBanners} className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-xl font-semibold text-[#1E122B]">
                    Home Hero Banner &amp; Welcome Popup Flyer
                  </h2>
                  <p className="text-sm text-[#57486B]">
                    Customize your storefront hero text, buttons, and flyer images.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleResetBanners}
                    className="h-10 px-4 border border-[#D4C3E8] rounded-lg text-xs sm:text-sm font-semibold text-[#1E122B] hover:bg-[#F4EFF8] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>Reset Defaults</span>
                  </button>
                  <button
                    type="submit"
                    disabled={uploadingBannerImg}
                    className="h-10 px-5 bg-[#5B21B6] text-white text-xs sm:text-sm font-semibold rounded-lg hover:bg-[#4C1D95] cursor-pointer"
                  >
                    Save Banners
                  </button>
                </div>
              </div>

              {bannersMsg && (
                <div className="p-3.5 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] text-sm text-[#0F766E]">
                  {bannersMsg}
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Home Hero Banner Card */}
                <div className="bg-white border border-[#E8DFF0] rounded-xl p-6 space-y-4">
                  <h3 className="font-display text-lg font-semibold text-[#1E122B]">
                    1. Home Hero Banner
                  </h3>

                  <div>
                    <label className="block text-xs font-semibold text-[#1E122B] mb-1">
                      Eyebrow Tagline
                    </label>
                    <input
                      type="text"
                      value={bannersDraft.heroEyebrow}
                      onChange={(e) =>
                        setBannersDraft({
                          ...bannersDraft,
                          heroEyebrow: e.target.value,
                        })
                      }
                      className="w-full h-10 px-3.5 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#1E122B] mb-1">
                      Main Hero Headline
                    </label>
                    <input
                      type="text"
                      value={bannersDraft.heroTitle}
                      onChange={(e) =>
                        setBannersDraft({
                          ...bannersDraft,
                          heroTitle: e.target.value,
                        })
                      }
                      className="w-full h-10 px-3.5 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#1E122B] mb-1">
                      Hero Subtitle / Description
                    </label>
                    <textarea
                      rows={3}
                      value={bannersDraft.heroSubtitle}
                      onChange={(e) =>
                        setBannersDraft({
                          ...bannersDraft,
                          heroSubtitle: e.target.value,
                        })
                      }
                      className="w-full p-3 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg resize-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#1E122B] mb-1">
                      Primary CTA Button Label
                    </label>
                    <input
                      type="text"
                      value={bannersDraft.heroPrimaryButtonText}
                      onChange={(e) =>
                        setBannersDraft({
                          ...bannersDraft,
                          heroPrimaryButtonText: e.target.value,
                        })
                      }
                      className="w-full h-10 px-3.5 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#1E122B] mb-1.5">
                      Hero Banner Flyer Image
                    </label>
                    <input
                      ref={heroFileRef}
                      type="file"
                      accept="image/*"
                      onChange={(e) =>
                        void handleBannerImageUpload(e, 'heroImageUrl')
                      }
                      className="hidden"
                    />
                    <div className="flex items-center gap-3 mb-2">
                      <img
                        src={bannersDraft.heroImageUrl}
                        alt="Hero banner preview"
                        className="w-16 h-16 rounded-lg object-cover border border-[#E2D6EE]"
                      />
                      <button
                        type="button"
                        disabled={uploadingBannerImg}
                        onClick={() => heroFileRef.current?.click()}
                        className="h-9 px-3.5 border border-[#D4C3E8] rounded-lg text-xs font-semibold text-[#5B21B6] hover:bg-[#F4EFF8] inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>Upload Hero Image</span>
                      </button>
                    </div>
                    <input
                      type="text"
                      value={
                        bannersDraft.heroImageUrl.startsWith('data:')
                          ? ''
                          : bannersDraft.heroImageUrl
                      }
                      onChange={(e) =>
                        setBannersDraft({
                          ...bannersDraft,
                          heroImageUrl: e.target.value,
                        })
                      }
                      placeholder="Or paste Hero Image URL"
                      className="w-full h-10 px-3 text-xs bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg"
                    />
                  </div>
                </div>

                {/* Welcome Popup Flyer Card */}
                <div className="bg-white border border-[#E8DFF0] rounded-xl p-6 space-y-4">
                  <h3 className="font-display text-lg font-semibold text-[#1E122B]">
                    2. Welcome Popup Flyer
                  </h3>

                  <div>
                    <label className="block text-xs font-semibold text-[#1E122B] mb-1.5">
                      Welcome Popup Flyer Image
                    </label>
                    <input
                      ref={popupFileRef}
                      type="file"
                      accept="image/*"
                      onChange={(e) =>
                        void handleBannerImageUpload(e, 'popupImageUrl')
                      }
                      className="hidden"
                    />
                    <div className="flex items-center gap-3 mb-2">
                      <img
                        src={bannersDraft.popupImageUrl}
                        alt="Welcome popup preview"
                        className="w-16 h-16 rounded-lg object-cover border border-[#E2D6EE]"
                      />
                      <button
                        type="button"
                        disabled={uploadingBannerImg}
                        onClick={() => popupFileRef.current?.click()}
                        className="h-9 px-3.5 border border-[#D4C3E8] rounded-lg text-xs font-semibold text-[#5B21B6] hover:bg-[#F4EFF8] inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>Upload Popup Flyer</span>
                      </button>
                    </div>
                    <input
                      type="text"
                      value={
                        bannersDraft.popupImageUrl.startsWith('data:')
                          ? ''
                          : bannersDraft.popupImageUrl
                      }
                      onChange={(e) =>
                        setBannersDraft({
                          ...bannersDraft,
                          popupImageUrl: e.target.value,
                        })
                      }
                      placeholder="Or paste Popup Flyer Image URL"
                      className="w-full h-10 px-3 text-xs bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#1E122B] mb-1">
                      Popup Button Text
                    </label>
                    <input
                      type="text"
                      value={bannersDraft.popupButtonText}
                      onChange={(e) =>
                        setBannersDraft({
                          ...bannersDraft,
                          popupButtonText: e.target.value,
                        })
                      }
                      className="w-full h-10 px-3.5 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#1E122B] mb-1">
                      Fallback Headline (when image unavailable)
                    </label>
                    <input
                      type="text"
                      value={bannersDraft.popupFallbackTitle}
                      onChange={(e) =>
                        setBannersDraft({
                          ...bannersDraft,
                          popupFallbackTitle: e.target.value,
                        })
                      }
                      className="w-full h-10 px-3.5 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#1E122B] mb-1">
                      Fallback Subtitle
                    </label>
                    <textarea
                      rows={2}
                      value={bannersDraft.popupFallbackSubtitle}
                      onChange={(e) =>
                        setBannersDraft({
                          ...bannersDraft,
                          popupFallbackSubtitle: e.target.value,
                        })
                      }
                      className="w-full p-3 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg resize-none"
                    />
                  </div>
                </div>
              </div>
            </form>
          )}

          {/* ================= 6. BLOG SECTION ================= */}
          {activeTab === 'blog' && (
            <div className="space-y-5">
              <div className="bg-white border border-[#E8DFF0] rounded-xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-semibold text-[#1E122B]">
                    Lifestyle &amp; Shopping Blog ({blogPosts.length} Articles)
                  </h2>
                  <p className="text-xs text-[#57486B]">
                    Publish new articles or update existing guides shown on Home &amp;
                    Blog.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleResetBlogPosts}
                    className="h-10 px-3.5 border border-[#D4C3E8] rounded-lg text-xs font-semibold text-[#1E122B] hover:bg-[#F4EFF8] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Restore Defaults</span>
                  </button>
                  <button
                    type="button"
                    onClick={openNewBlogModal}
                    className="h-10 px-4 bg-[#5B21B6] text-white text-xs sm:text-sm font-semibold rounded-lg hover:bg-[#4C1D95] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>New Article</span>
                  </button>
                </div>
              </div>

              {blogMsg && (
                <div className="p-3.5 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] text-sm text-[#0F766E]">
                  {blogMsg}
                </div>
              )}

              <div className="bg-white border border-[#E8DFF0] rounded-xl divide-y divide-[#E8DFF0]">
                {blogPosts.map((post) => (
                  <div
                    key={post.slug}
                    className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="flex items-start gap-3.5 min-w-0">
                      <img
                        src={post.imageUrl}
                        alt={post.title}
                        className="w-16 h-12 rounded-lg object-cover bg-[#F4EFF8] shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-[#9A6E15]">
                          {post.category} · {post.publishedAt}
                        </p>
                        <h3 className="font-semibold text-sm sm:text-base text-[#1E122B] truncate max-w-xl">
                          {post.title}
                        </h3>
                        <p className="text-xs text-[#57486B] line-clamp-1">
                          {post.excerpt}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditBlogModal(post)}
                        className="h-9 px-3 border border-[#D4C3E8] rounded-lg text-xs font-semibold text-[#1E122B] hover:bg-[#F4EFF8] inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        disabled={blogPosts.length <= 1}
                        onClick={() => handleDeleteBlogPost(post.slug)}
                        className="h-9 px-3 border border-[#F5C2C7] rounded-lg text-xs font-semibold text-[#842029] hover:bg-[#FDF2F4] disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ================= 7. SETTINGS SECTION ================= */}
          {activeTab === 'settings' && (
            <form onSubmit={handleSaveSettings} className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="font-display text-xl font-semibold text-[#1E122B]">
                    Store Settings &amp; Nationwide Delivery Fees
                  </h2>
                  <p className="text-sm text-[#57486B]">
                    Changes saved here show immediately across Shop, Contact Us,
                    Footer, and Checkout.
                  </p>
                </div>
                <button
                  type="submit"
                  disabled={savingSettings}
                  className="h-11 px-6 bg-[#5B21B6] text-white text-sm font-semibold rounded-lg hover:bg-[#4C1D95] disabled:opacity-60 cursor-pointer whitespace-nowrap"
                >
                  {savingSettings ? 'Saving Settings...' : 'Save All Settings'}
                </button>
              </div>

              {settingsError && (
                <div
                  role="alert"
                  className="p-3.5 rounded-lg bg-[#FDF2F4] border border-[#F5C2C7] text-sm text-[#842029]"
                >
                  {settingsError}
                </div>
              )}
              {settingsSavedMsg && (
                <div className="p-3.5 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] text-sm text-[#0F766E]">
                  {settingsSavedMsg}
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-white border border-[#E8DFF0] rounded-xl p-6 space-y-4">
                  <h3 className="font-display text-lg font-semibold text-[#1E122B]">
                    Shop Details &amp; Contact
                  </h3>

                  <div>
                    <label className="block text-xs font-semibold text-[#1E122B] mb-1">
                      Shop Name
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={120}
                      value={settingsDraft.brandName}
                      onChange={(e) =>
                        setSettingsDraft({
                          ...settingsDraft,
                          brandName: e.target.value,
                        })
                      }
                      className="w-full h-11 px-3.5 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg focus:outline-none focus:border-[#5B21B6]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#1E122B] mb-1">
                      Tagline
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={120}
                      value={settingsDraft.tagline}
                      onChange={(e) =>
                        setSettingsDraft({
                          ...settingsDraft,
                          tagline: e.target.value,
                        })
                      }
                      className="w-full h-11 px-3.5 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg focus:outline-none focus:border-[#5B21B6]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#1E122B] mb-1">
                      Shop Address
                    </label>
                    <textarea
                      rows={2}
                      required
                      maxLength={250}
                      value={settingsDraft.address}
                      onChange={(e) =>
                        setSettingsDraft({
                          ...settingsDraft,
                          address: e.target.value,
                        })
                      }
                      className="w-full p-3 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg focus:outline-none focus:border-[#5B21B6] resize-none"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-[#1E122B] mb-1">
                        Call Number 1
                      </label>
                      <input
                        type="tel"
                        required
                        maxLength={30}
                        value={phone1}
                        onChange={(e) => setPhone1(e.target.value)}
                        className="w-full h-11 px-3.5 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg tabular-nums focus:outline-none focus:border-[#5B21B6]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#1E122B] mb-1">
                        Call Number 2
                      </label>
                      <input
                        type="tel"
                        maxLength={30}
                        value={phone2}
                        onChange={(e) => setPhone2(e.target.value)}
                        className="w-full h-11 px-3.5 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg tabular-nums focus:outline-none focus:border-[#5B21B6]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#1E122B] mb-1">
                      WhatsApp Number
                    </label>
                    <input
                      type="tel"
                      required
                      maxLength={30}
                      value={settingsDraft.whatsappNumberDisplay}
                      onChange={(e) =>
                        setSettingsDraft({
                          ...settingsDraft,
                          whatsappNumberDisplay: e.target.value,
                        })
                      }
                      className="w-full h-11 px-3.5 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg tabular-nums focus:outline-none focus:border-[#5B21B6]"
                    />
                  </div>
                </div>

                <div className="bg-white border border-[#E8DFF0] rounded-xl p-6 space-y-4">
                  <h3 className="font-display text-lg font-semibold text-[#1E122B]">
                    Moniepoint Bank Account &amp; Socials
                  </h3>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-[#1E122B] mb-1">
                        Account Number
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={30}
                        value={settingsDraft.accountNumber}
                        onChange={(e) =>
                          setSettingsDraft({
                            ...settingsDraft,
                            accountNumber: e.target.value,
                          })
                        }
                        className="w-full h-11 px-3.5 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg tabular-nums focus:outline-none focus:border-[#5B21B6]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#1E122B] mb-1">
                        Bank Name
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={80}
                        value={settingsDraft.bankName}
                        onChange={(e) =>
                          setSettingsDraft({
                            ...settingsDraft,
                            bankName: e.target.value,
                          })
                        }
                        className="w-full h-11 px-3.5 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg focus:outline-none focus:border-[#5B21B6]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#1E122B] mb-1">
                      Account Name
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={120}
                      value={settingsDraft.accountName}
                      onChange={(e) =>
                        setSettingsDraft({
                          ...settingsDraft,
                          accountName: e.target.value,
                        })
                      }
                      className="w-full h-11 px-3.5 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg focus:outline-none focus:border-[#5B21B6]"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-[#1E122B] mb-1">
                        Facebook Name
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={120}
                        value={settingsDraft.facebookName}
                        onChange={(e) =>
                          setSettingsDraft({
                            ...settingsDraft,
                            facebookName: e.target.value,
                          })
                        }
                        className="w-full h-11 px-3.5 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg focus:outline-none focus:border-[#5B21B6]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#1E122B] mb-1">
                        Facebook Link
                      </label>
                      <input
                        type="url"
                        required
                        maxLength={300}
                        value={settingsDraft.facebookUrl}
                        onChange={(e) =>
                          setSettingsDraft({
                            ...settingsDraft,
                            facebookUrl: e.target.value,
                          })
                        }
                        className="w-full h-11 px-3.5 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg focus:outline-none focus:border-[#5B21B6]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#1E122B] mb-1">
                      TikTok Handles (comma separated)
                    </label>
                    <input
                      type="text"
                      maxLength={160}
                      value={tiktokInput}
                      onChange={(e) => setTiktokInput(e.target.value)}
                      placeholder="@hightee841, @mumcytee1"
                      className="w-full h-11 px-3.5 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg focus:outline-none focus:border-[#5B21B6]"
                    />
                  </div>
                </div>
              </div>

              <div className="bg-white border border-[#E8DFF0] rounded-xl p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-lg font-semibold text-[#1E122B]">
                      Delivery Fees for Each State / Location
                    </h3>
                    <p className="text-xs text-[#57486B]">
                      Set Naira (₦) delivery fees shown to customers during
                      Checkout &amp; Payment (0 = FREE).
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddDeliveryZone}
                    className="h-9 px-3.5 border border-[#D4C3E8] rounded-lg text-xs font-semibold text-[#5B21B6] hover:bg-[#F4EFF8] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add State / Location</span>
                  </button>
                </div>

                <div className="space-y-3">
                  {settingsDraft.deliveryLocations.map((zone, idx) => (
                    <div
                      key={`zone-${idx}`}
                      className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center p-3 rounded-lg bg-[#FAF8FB] border border-[#E8DFF0]"
                    >
                      <div className="sm:col-span-5">
                        <input
                          type="text"
                          required
                          maxLength={120}
                          value={zone.location}
                          onChange={(e) =>
                            handleDeliveryZoneField(
                              idx,
                              'location',
                              e.target.value
                            )
                          }
                          aria-label={`Location name ${idx + 1}`}
                          placeholder="Location / State label"
                          className="w-full h-10 px-3 text-xs sm:text-sm bg-white border border-[#E2D6EE] rounded-lg"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <input
                          type="text"
                          required
                          maxLength={60}
                          value={zone.defaultState}
                          onChange={(e) =>
                            handleDeliveryZoneField(
                              idx,
                              'defaultState',
                              e.target.value
                            )
                          }
                          aria-label={`Default state ${idx + 1}`}
                          placeholder="State (e.g. Lagos)"
                          className="w-full h-10 px-3 text-xs sm:text-sm bg-white border border-[#E2D6EE] rounded-lg"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <input
                          type="number"
                          required
                          min={0}
                          max={500000}
                          value={zone.feeNgn}
                          onChange={(e) =>
                            handleDeliveryZoneField(
                              idx,
                              'feeNgn',
                              Number(e.target.value)
                            )
                          }
                          aria-label={`Delivery fee Naira ${idx + 1}`}
                          placeholder="Fee (₦)"
                          className="w-full h-10 px-3 text-xs sm:text-sm bg-white border border-[#E2D6EE] rounded-lg tabular-nums"
                        />
                      </div>
                      <div className="sm:col-span-1 flex justify-end">
                        <button
                          type="button"
                          disabled={settingsDraft.deliveryLocations.length <= 1}
                          onClick={() => handleRemoveDeliveryZone(idx)}
                          className="p-2 rounded-lg text-[#842029] hover:bg-[#FDF2F4] disabled:opacity-40 cursor-pointer"
                          aria-label="Remove delivery location"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </form>
          )}

          {/* ================= 8. PAGES SECTION ================= */}
          {activeTab === 'pages' && (
            <form onSubmit={handleSavePages} className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-xl font-semibold text-[#1E122B]">
                    Edit Storefront Pages Content
                  </h2>
                  <p className="text-sm text-[#57486B]">
                    Update copy for About, Contact, Privacy Policy, Terms &amp;
                    Shipping pages directly from the dashboard.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleResetPages}
                    className="h-10 px-4 border border-[#D4C3E8] rounded-lg text-xs sm:text-sm font-semibold text-[#1E122B] hover:bg-[#F4EFF8] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>Reset Defaults</span>
                  </button>
                  <button
                    type="submit"
                    className="h-10 px-5 bg-[#5B21B6] text-white text-xs sm:text-sm font-semibold rounded-lg hover:bg-[#4C1D95] cursor-pointer"
                  >
                    Save Pages
                  </button>
                </div>
              </div>

              {pagesMsg && (
                <div className="p-3.5 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] text-sm text-[#0F766E]">
                  {pagesMsg}
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* About Page Editor */}
                <div className="bg-white border border-[#E8DFF0] rounded-xl p-6 space-y-4">
                  <h3 className="font-display text-lg font-semibold text-[#1E122B]">
                    About Us Page (/about)
                  </h3>
                  <div>
                    <label className="block text-xs font-semibold text-[#1E122B] mb-1">
                      Eyebrow Text
                    </label>
                    <input
                      type="text"
                      value={pagesDraft.aboutHeroEyebrow}
                      onChange={(e) =>
                        setPagesDraft({
                          ...pagesDraft,
                          aboutHeroEyebrow: e.target.value,
                        })
                      }
                      className="w-full h-10 px-3 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#1E122B] mb-1">
                      About Page Heading
                    </label>
                    <input
                      type="text"
                      value={pagesDraft.aboutHeading}
                      onChange={(e) =>
                        setPagesDraft({
                          ...pagesDraft,
                          aboutHeading: e.target.value,
                        })
                      }
                      className="w-full h-10 px-3 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#1E122B] mb-1">
                      Story Paragraph 1
                    </label>
                    <textarea
                      rows={4}
                      value={pagesDraft.aboutParagraph1}
                      onChange={(e) =>
                        setPagesDraft({
                          ...pagesDraft,
                          aboutParagraph1: e.target.value,
                        })
                      }
                      className="w-full p-3 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg resize-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#1E122B] mb-1">
                      Story Paragraph 2
                    </label>
                    <textarea
                      rows={4}
                      value={pagesDraft.aboutParagraph2}
                      onChange={(e) =>
                        setPagesDraft({
                          ...pagesDraft,
                          aboutParagraph2: e.target.value,
                        })
                      }
                      className="w-full p-3 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg resize-none"
                    />
                  </div>
                </div>

                {/* Contact & Legal Pages Editor */}
                <div className="space-y-6">
                  <div className="bg-white border border-[#E8DFF0] rounded-xl p-6 space-y-4">
                    <h3 className="font-display text-lg font-semibold text-[#1E122B]">
                      Contact Us Page (/contact)
                    </h3>
                    <div>
                      <label className="block text-xs font-semibold text-[#1E122B] mb-1">
                        Contact Heading
                      </label>
                      <input
                        type="text"
                        value={pagesDraft.contactHeading}
                        onChange={(e) =>
                          setPagesDraft({
                            ...pagesDraft,
                            contactHeading: e.target.value,
                          })
                        }
                        className="w-full h-10 px-3 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#1E122B] mb-1">
                        Contact Intro
                      </label>
                      <textarea
                        rows={2}
                        value={pagesDraft.contactIntro}
                        onChange={(e) =>
                          setPagesDraft({
                            ...pagesDraft,
                            contactIntro: e.target.value,
                          })
                        }
                        className="w-full p-3 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg resize-none"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-[#1E122B] mb-1">
                          Mon–Fri Hours
                        </label>
                        <input
                          type="text"
                          value={pagesDraft.contactWeekdayHours}
                          onChange={(e) =>
                            setPagesDraft({
                              ...pagesDraft,
                              contactWeekdayHours: e.target.value,
                            })
                          }
                          className="w-full h-10 px-3 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#1E122B] mb-1">
                          Saturday Hours
                        </label>
                        <input
                          type="text"
                          value={pagesDraft.contactSaturdayHours}
                          onChange={(e) =>
                            setPagesDraft({
                              ...pagesDraft,
                              contactSaturdayHours: e.target.value,
                            })
                          }
                          className="w-full h-10 px-3 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="bg-white border border-[#E8DFF0] rounded-xl p-6 space-y-4">
                    <h3 className="font-display text-lg font-semibold text-[#1E122B]">
                      Privacy, Terms &amp; Shipping Pages
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-[#1E122B] mb-1">
                          Privacy Updated Date Label
                        </label>
                        <input
                          type="text"
                          value={pagesDraft.privacyUpdatedLabel}
                          onChange={(e) =>
                            setPagesDraft({
                              ...pagesDraft,
                              privacyUpdatedLabel: e.target.value,
                            })
                          }
                          className="w-full h-10 px-3 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#1E122B] mb-1">
                          Terms Updated Date Label
                        </label>
                        <input
                          type="text"
                          value={pagesDraft.termsUpdatedLabel}
                          onChange={(e) =>
                            setPagesDraft({
                              ...pagesDraft,
                              termsUpdatedLabel: e.target.value,
                            })
                          }
                          className="w-full h-10 px-3 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#1E122B] mb-1">
                        Privacy Commitment Note
                      </label>
                      <textarea
                        rows={2}
                        value={pagesDraft.privacyIntroNote}
                        onChange={(e) =>
                          setPagesDraft({
                            ...pagesDraft,
                            privacyIntroNote: e.target.value,
                          })
                        }
                        className="w-full p-3 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg resize-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#1E122B] mb-1">
                        Shipping &amp; Returns Subtitle
                      </label>
                      <input
                        type="text"
                        value={pagesDraft.shippingSubtitle}
                        onChange={(e) =>
                          setPagesDraft({
                            ...pagesDraft,
                            shippingSubtitle: e.target.value,
                          })
                        }
                        className="w-full h-10 px-3 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#1E122B] mb-1">
                        Refund / Exchange Resolution Note
                      </label>
                      <textarea
                        rows={2}
                        value={pagesDraft.shippingReturnsNote}
                        onChange={(e) =>
                          setPagesDraft({
                            ...pagesDraft,
                            shippingReturnsNote: e.target.value,
                          })
                        }
                        className="w-full p-3 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg resize-none"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </form>
          )}
        </div>
      </div>

      {/* ================= ORDER DETAILS MODAL ================= */}
      {selectedOrderDetail && (() => {
        const derivedEmailCode = deriveOrderCodeFromId(
          String(selectedOrderDetail.id ?? '')
        );
        const showAlternateCode =
          Boolean(derivedEmailCode) &&
          derivedEmailCode.toUpperCase() !==
            String(selectedOrderDetail.orderNumber ?? '').trim().toUpperCase();
        const totalUnits = selectedOrderDetail.items.reduce(
          (sum, it) => sum + (Number(it.quantity) || 1),
          0
        );
        const totalLines = selectedOrderDetail.items.length;
        const packedCount = selectedOrderDetail.items.filter((_, idx) =>
          Boolean(packedItemIndices[idx])
        ).length;
        const allPacked = totalLines > 0 && packedCount === totalLines;

        const togglePackedItem = (idx: number) => {
          setPackedItemIndices((prev) => ({
            ...prev,
            [idx]: !prev[idx],
          }));
        };

        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1E122B]/65 backdrop-blur-xs"
            role="dialog"
            aria-modal="true"
            aria-labelledby="order-detail-modal-title"
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                setSelectedOrderDetail(null);
              }
            }}
          >
            <div className="w-full max-w-3xl bg-white border border-[#E8DFF0] rounded-2xl shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
              <div className="px-6 py-4 border-b border-[#E8DFF0] flex items-center justify-between gap-3">
                <div>
                  <h2
                    id="order-detail-modal-title"
                    className="font-display text-xl font-semibold text-[#1E122B] tabular-nums"
                  >
                    Order {selectedOrderDetail.orderNumber}
                  </h2>
                  <p className="text-xs text-[#57486B] mt-0.5 tabular-nums">
                    {selectedOrderDetail.createdAt
                      ? selectedOrderDetail.createdAt.toLocaleString('en-NG')
                      : 'Recent order'}
                    {showAlternateCode ? ` · Email code: ${derivedEmailCode}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedOrderDetail(null)}
                  className="w-9 h-9 rounded-lg border border-[#E8DFF0] hover:bg-[#FAF8FB] inline-flex items-center justify-center cursor-pointer"
                  aria-label="Close order details"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-6 overflow-y-auto space-y-5 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-[#FAF8FB] border border-[#E8DFF0]">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#6B5B7E]">
                      Customer &amp; Status
                    </p>
                    <p className="text-sm font-semibold text-[#1E122B] mt-0.5">
                      {selectedOrderDetail.customerName} ·{' '}
                      <span className="tabular-nums">
                        {selectedOrderDetail.customerPhone}
                      </span>
                    </p>
                    {selectedOrderDetail.customerEmail && (
                      <p className="text-xs text-[#57486B] mt-0.5 truncate">
                        {selectedOrderDetail.customerEmail}
                      </p>
                    )}
                  </div>

                  <span
                    className={`px-3 py-1.5 text-xs font-semibold rounded-full ${getOrderStatusBadgeClasses(
                      normalizePipelineStatus(selectedOrderDetail.status)
                    )}`}
                  >
                    {normalizePipelineStatus(selectedOrderDetail.status)}
                  </span>
                </div>

                {/* Primary Packing List — shown first so admin packs exact items */}
                <div className="border border-[#D4C3E8] rounded-xl overflow-hidden bg-white">
                  <div className="px-4 py-3 bg-[#F6F1FB] border-b border-[#E2D6EE] flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Package className="w-4 h-4 text-[#5B21B6] shrink-0" />
                      <h3 className="text-xs font-bold uppercase tracking-wider text-[#1E122B]">
                        Products to Pack
                      </h3>
                      <span className="text-xs font-semibold text-[#5B21B6] tabular-nums">
                        ({totalUnits} {totalUnits === 1 ? 'unit' : 'units'} ·{' '}
                        {totalLines} {totalLines === 1 ? 'product' : 'products'})
                      </span>
                    </div>
                    {totalLines > 0 && (
                      <div className="flex items-center gap-2.5 text-xs">
                        <span
                          className={`font-semibold tabular-nums ${
                            allPacked ? 'text-[#0F766E]' : 'text-[#57486B]'
                          }`}
                        >
                          {allPacked
                            ? 'All items checked'
                            : `${packedCount} / ${totalLines} checked`}
                        </span>
                        {packedCount > 0 && (
                          <button
                            type="button"
                            onClick={() => setPackedItemIndices({})}
                            className="text-[#5B21B6] hover:underline font-medium cursor-pointer"
                          >
                            Reset
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {totalLines === 0 ? (
                    <div className="px-4 py-6 text-center text-xs text-[#6B5B7E]">
                      No line items were recorded on this order.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="bg-[#FAF8FB] border-b border-[#E8DFF0] text-xs font-semibold text-[#6B5B7E]">
                            <th className="py-2.5 pl-4 pr-2 w-10">
                              <span className="sr-only">Packed</span>
                            </th>
                            <th className="py-2.5 px-2 w-8 text-center">#</th>
                            <th className="py-2.5 px-3">Product &amp; Variant</th>
                            <th className="py-2.5 px-3 text-center">Qty</th>
                            <th className="py-2.5 px-3 text-right hidden sm:table-cell">
                              Unit Price
                            </th>
                            <th className="py-2.5 pl-3 pr-4 text-right">
                              Line Total
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E8DFF0]">
                          {selectedOrderDetail.items.map((item, idx) => {
                            const qty = Number(item.quantity) || 1;
                            const unitPrice = item.price ?? item.priceNgn ?? 0;
                            const isPacked = Boolean(packedItemIndices[idx]);
                            const variantParts = [
                              item.size ? { label: 'Size', value: item.size } : null,
                              item.color
                                ? { label: 'Color', value: item.color }
                                : null,
                              item.variant
                                ? { label: 'Variant', value: item.variant }
                                : null,
                            ].filter(Boolean) as Array<{
                              label: string;
                              value: string;
                            }>;

                            return (
                              <tr
                                key={`${selectedOrderDetail.id}-item-${idx}`}
                                onClick={() => togglePackedItem(idx)}
                                className={`cursor-pointer transition-colors ${
                                  isPacked
                                    ? 'bg-[#ECFDF5]/65'
                                    : 'hover:bg-[#FAF8FB]'
                                }`}
                              >
                                <td
                                  className="py-3 pl-4 pr-2 align-top"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <input
                                    type="checkbox"
                                    checked={isPacked}
                                    onChange={() => togglePackedItem(idx)}
                                    aria-label={`Mark ${item.name} as packed`}
                                    className="mt-0.5 w-4 h-4 rounded border-[#C5B1DF] accent-[#5B21B6] cursor-pointer"
                                  />
                                </td>
                                <td className="py-3 px-2 align-top text-center text-xs font-semibold text-[#6B5B7E] tabular-nums">
                                  {idx + 1}
                                </td>
                                <td className="py-3 px-3 align-top">
                                  <div
                                    className={`font-semibold leading-snug ${
                                      isPacked
                                        ? 'text-[#57486B] line-through'
                                        : 'text-[#1E122B]'
                                    }`}
                                  >
                                    {item.name}
                                  </div>
                                  {variantParts.length > 0 && (
                                    <div className="flex flex-wrap gap-1.5 mt-1.5">
                                      {variantParts.map((part) => (
                                        <span
                                          key={`${part.label}-${part.value}`}
                                          className="inline-block text-xs font-semibold text-[#4C1D95] bg-[#F4EFF8] border border-[#DDD0EC] rounded px-2 py-0.5"
                                        >
                                          {part.label}: {part.value}
                                        </span>
                                      ))}
                                    </div>
                                  )}
                                  <div className="sm:hidden text-[11px] text-[#6B5B7E] tabular-nums mt-1">
                                    {formatNaira(unitPrice)} each
                                  </div>
                                </td>
                                <td className="py-3 px-3 align-top text-center whitespace-nowrap">
                                  <span
                                    className={`inline-block tabular-nums font-bold ${
                                      qty > 1
                                        ? 'text-sm text-[#92400E] bg-[#FEF3C7] border border-[#F59E0B]/40 rounded px-2 py-0.5'
                                        : 'text-sm text-[#1E122B]'
                                    }`}
                                  >
                                    &times;{qty}
                                  </span>
                                </td>
                                <td className="py-3 px-3 align-top text-right tabular-nums text-[#57486B] whitespace-nowrap hidden sm:table-cell">
                                  {formatNaira(unitPrice)}
                                </td>
                                <td className="py-3 pl-3 pr-4 align-top text-right tabular-nums font-semibold text-[#1E122B] whitespace-nowrap">
                                  {formatNaira(unitPrice * qty)}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}

                  <div className="px-4 py-3 bg-[#FAF8FB] border-t border-[#E8DFF0] space-y-1 text-xs sm:text-sm">
                    <div className="flex justify-between text-[#57486B]">
                      <span>Subtotal</span>
                      <span className="tabular-nums">
                        {formatNaira(selectedOrderDetail.subtotalNgn)}
                      </span>
                    </div>
                    <div className="flex justify-between text-[#57486B]">
                      <span>Delivery Fee</span>
                      <span className="tabular-nums">
                        {selectedOrderDetail.deliveryFeeNgn === 0
                          ? 'FREE'
                          : formatNaira(selectedOrderDetail.deliveryFeeNgn)}
                      </span>
                    </div>
                    <div className="flex justify-between font-bold text-[#1E122B] pt-1.5 border-t border-[#E8DFF0]">
                      <span>Total Paid</span>
                      <span className="tabular-nums text-[#5B21B6]">
                        {formatNaira(selectedOrderDetail.totalNgn)}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-4 rounded-xl border border-[#E8DFF0] space-y-1.5">
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#9A6E15]">
                      Delivery Address
                    </p>
                    <p className="font-semibold text-[#1E122B]">
                      {selectedOrderDetail.state}
                    </p>
                    <p className="text-xs font-medium text-[#5B21B6]">
                      {selectedOrderDetail.deliveryLocation}
                    </p>
                    <p className="text-[#57486B]">
                      {selectedOrderDetail.deliveryAddress}
                    </p>
                    {selectedOrderDetail.deliveryNote && (
                      <p className="text-xs text-[#7C560A] pt-1">
                        Note: {selectedOrderDetail.deliveryNote}
                      </p>
                    )}
                  </div>

                  <div className="p-4 rounded-xl border border-[#E8DFF0] space-y-2.5">
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#9A6E15]">
                      Payment Receipt
                    </p>
                    {(() => {
                      const detailReceiptUrl = getSafeReceiptUrl(
                        selectedOrderDetail.receiptUrl ||
                          selectedOrderDetail.receiptDataUrl
                      );
                      if (!detailReceiptUrl) {
                        return (
                          <p className="text-xs text-[#6B5B7E]">
                            No receipt uploaded
                          </p>
                        );
                      }
                      const detailReceiptName = deriveReceiptFileName(
                        detailReceiptUrl,
                        selectedOrderDetail.receiptFileName,
                        selectedOrderDetail.orderNumber
                      );
                      const detailIsImage =
                        isReceiptImageUrl(detailReceiptUrl, detailReceiptName) &&
                        !brokenReceiptThumbs[selectedOrderDetail.id];
                      const isHttps = detailReceiptUrl.startsWith('https://');
                      return (
                        <div className="space-y-2.5">
                          <div className="flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewReceiptOrder(selectedOrderDetail)
                              }
                              aria-label={`Open payment receipt for ${selectedOrderDetail.orderNumber}`}
                              className="w-14 h-14 rounded-lg border border-[#D4C3E8] hover:border-[#5B21B6] bg-[#FAF8FB] overflow-hidden inline-flex items-center justify-center shrink-0 cursor-pointer"
                            >
                              {detailIsImage ? (
                                <img
                                  src={detailReceiptUrl}
                                  alt={`Payment receipt for ${selectedOrderDetail.orderNumber}`}
                                  onError={() =>
                                    setBrokenReceiptThumbs((prev) => ({
                                      ...prev,
                                      [selectedOrderDetail.id]: true,
                                    }))
                                  }
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <FileText className="w-5 h-5 text-[#5B21B6]" />
                              )}
                            </button>
                            <p className="text-xs text-[#1E122B] truncate min-w-0 flex-1">
                              {detailReceiptName}
                            </p>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewReceiptOrder(selectedOrderDetail)
                              }
                              className="h-9 px-3 rounded-lg border border-[#5B21B6] text-[#5B21B6] text-xs font-semibold hover:bg-[#F4EFF8] inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>View Receipt</span>
                            </button>
                            {isHttps && (
                              <a
                                href={detailReceiptUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="h-9 px-3 rounded-lg border border-[#D4C3E8] text-[#1E122B] text-xs font-semibold hover:bg-[#FAF8FB] inline-flex items-center gap-1.5"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                                <span>Open Tab</span>
                              </a>
                            )}
                            <a
                              href={detailReceiptUrl}
                              download={detailReceiptName}
                              target={isHttps ? '_blank' : undefined}
                              rel={isHttps ? 'noopener noreferrer' : undefined}
                              className="h-9 px-3 rounded-lg bg-[#5B21B6] text-white text-xs font-semibold hover:bg-[#4C1D95] inline-flex items-center gap-1.5"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>Download</span>
                            </a>
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                </div>
              </div>

              <div className="px-6 py-4 border-t border-[#E8DFF0] bg-white flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  {renderAdminOrderNextButtons(selectedOrderDetail)}
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedOrderDetail(null)}
                  className="h-9 px-4 border border-[#D4C3E8] text-xs font-semibold rounded-lg hover:bg-[#FAF8FB] cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ================= CUSTOMER DETAIL MODAL ================= */}
      {selectedCustomer && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1E122B]/65 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="customer-modal-title"
        >
          <div className="w-full max-w-xl bg-white border border-[#E8DFF0] rounded-2xl shadow-2xl overflow-hidden max-h-[85vh] flex flex-col">
            <div className="px-6 py-4 border-b border-[#E8DFF0] flex items-center justify-between gap-3">
              <div>
                <h2
                  id="customer-modal-title"
                  className="font-display text-xl font-semibold text-[#1E122B]"
                >
                  {selectedCustomer.name}
                </h2>
                <p className="text-xs text-[#57486B]">
                  {selectedCustomer.phone} · {selectedCustomer.email}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCustomer(null)}
                className="w-9 h-9 rounded-lg border border-[#E8DFF0] inline-flex items-center justify-center cursor-pointer"
                aria-label="Close customer details"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3.5 rounded-xl bg-[#FAF8FB] border border-[#E8DFF0]">
                  <p className="text-xs text-[#6B5B7E]">Total Orders</p>
                  <p className="font-display text-2xl font-bold text-[#5B21B6] tabular-nums">
                    {selectedCustomer.totalOrders}
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-[#FAF8FB] border border-[#E8DFF0]">
                  <p className="text-xs text-[#6B5B7E]">Total Spent</p>
                  <p className="font-display text-2xl font-bold text-[#0F766E] tabular-nums">
                    {formatNaira(selectedCustomer.totalSpentNgn)}
                  </p>
                </div>
              </div>

              {selectedCustomer.orders.length === 0 ? (
                <p className="text-sm text-[#57486B] text-center py-6">
                  Registered customer account — no orders placed yet.
                </p>
              ) : (
                <div className="divide-y divide-[#E8DFF0] border border-[#E8DFF0] rounded-xl">
                  {selectedCustomer.orders.map((ord) => (
                    <div
                      key={ord.id}
                      className="p-3.5 flex items-center justify-between gap-3 text-sm"
                    >
                      <div>
                        <p className="font-bold text-[#5B21B6] tabular-nums">
                          {ord.orderNumber}
                        </p>
                        <p className="text-xs text-[#6B5B7E]">
                          {ord.items.length}{' '}
                          {ord.items.length === 1 ? 'item' : 'items'} ·{' '}
                          {normalizePipelineStatus(ord.status)}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-semibold text-[#1E122B] tabular-nums">
                          {formatNaira(ord.totalNgn)}
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedCustomer(null);
                            setSelectedOrderDetail(ord);
                          }}
                          className="text-xs font-semibold text-[#5B21B6] hover:underline cursor-pointer"
                        >
                          View Order
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================= ADD / EDIT PRODUCT MODAL ================= */}
      {editorOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1E122B]/60 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="product-editor-title"
        >
          <div className="w-full max-w-xl bg-white border border-[#E8DFF0] rounded-2xl shadow-xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 border-b border-[#E8DFF0] flex items-center justify-between">
              <h2
                id="product-editor-title"
                className="font-display text-xl font-semibold text-[#1E122B]"
              >
                {editingId ? 'Edit Product' : 'Add New Product'}
              </h2>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="w-9 h-9 rounded-lg border border-[#E8DFF0] inline-flex items-center justify-center cursor-pointer"
                aria-label="Close product editor"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={handleSaveProduct}
              className="p-6 overflow-y-auto space-y-4"
            >
              {productError && (
                <div
                  role="alert"
                  className="p-3 rounded-lg bg-[#FDF2F4] border border-[#F5C2C7] text-xs text-[#842029]"
                >
                  {productError}
                </div>
              )}

              <div>
                <label
                  htmlFor="prod-name"
                  className="block text-xs font-semibold text-[#1E122B] mb-1.5"
                >
                  Product Name *
                </label>
                <input
                  id="prod-name"
                  type="text"
                  required
                  minLength={2}
                  maxLength={100}
                  value={formState.name}
                  onChange={(e) =>
                    setFormState({ ...formState, name: e.target.value })
                  }
                  placeholder="e.g. Structured Leather Handbag"
                  className="w-full h-11 px-3.5 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg focus:outline-none focus:border-[#5B21B6]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label
                      htmlFor="prod-category"
                      className="block text-xs font-semibold text-[#1E122B]"
                    >
                      Category *
                    </label>
                    <button
                      type="button"
                      onClick={() => setCustomCategoryMode((prev) => !prev)}
                      className="text-[11px] font-semibold text-[#5B21B6] hover:underline cursor-pointer"
                    >
                      {customCategoryMode ? 'Choose List' : '+ Custom'}
                    </button>
                  </div>
                  {customCategoryMode ? (
                    <input
                      id="prod-category"
                      type="text"
                      required
                      maxLength={80}
                      value={formState.category}
                      onChange={(e) => {
                        const nextCat = e.target.value;
                        setFormState((prev) => ({
                          ...prev,
                          category: nextCat,
                          subCategory: isFashionCategoryName(nextCat)
                            ? prev.subCategory || 'Bags, Shoes & Clothes'
                            : isBeautyCategoryName(nextCat)
                            ? prev.subCategory || 'Skin Care'
                            : prev.subCategory,
                        }));
                      }}
                      placeholder="e.g. Electronics, Home, Beauty..."
                      className="w-full h-11 px-3 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg focus:outline-none focus:border-[#5B21B6]"
                    />
                  ) : (
                    <select
                      id="prod-category"
                      value={formState.category}
                      onChange={(e) => {
                        const nextCat = e.target.value;
                        setFormState((prev) => ({
                          ...prev,
                          category: nextCat,
                          subCategory: isFashionCategoryName(nextCat)
                            ? FASHION_SUBCATEGORIES.includes(
                                (prev.subCategory as (typeof FASHION_SUBCATEGORIES)[number]) ||
                                  'Bags, Shoes & Clothes'
                              )
                              ? prev.subCategory || 'Bags, Shoes & Clothes'
                              : 'Bags, Shoes & Clothes'
                            : isBeautyCategoryName(nextCat)
                            ? BEAUTY_SUBCATEGORIES.includes(
                                (prev.subCategory as (typeof BEAUTY_SUBCATEGORIES)[number]) ||
                                  'Skin Care'
                              )
                              ? prev.subCategory || 'Skin Care'
                              : 'Skin Care'
                            : '',
                        }));
                      }}
                      className="w-full h-11 px-3 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg focus:outline-none focus:border-[#5B21B6]"
                    >
                      {productCategoryOptions.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                {isFashionCategoryName(formState.category) && (
                  <div>
                    <label
                      htmlFor="prod-subcategory"
                      className="block text-xs font-semibold text-[#1E122B] mb-1.5"
                    >
                      Fashion Sub-Category *
                    </label>
                    <select
                      id="prod-subcategory"
                      value={formState.subCategory || 'Bags, Shoes & Clothes'}
                      onChange={(e) =>
                        setFormState({
                          ...formState,
                          subCategory: e.target.value,
                        })
                      }
                      className="w-full h-11 px-3 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg focus:outline-none focus:border-[#5B21B6]"
                    >
                      {FASHION_SUBCATEGORIES.map((sub) => (
                        <option key={sub} value={sub}>
                          {sub}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {isBeautyCategoryName(formState.category) && (
                  <div>
                    <label
                      htmlFor="prod-beauty-subcategory"
                      className="block text-xs font-semibold text-[#1E122B] mb-1.5"
                    >
                      Beauty Sub-Category *
                    </label>
                    <select
                      id="prod-beauty-subcategory"
                      value={formState.subCategory || 'Skin Care'}
                      onChange={(e) =>
                        setFormState({
                          ...formState,
                          subCategory: e.target.value,
                        })
                      }
                      className="w-full h-11 px-3 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg focus:outline-none focus:border-[#5B21B6]"
                    >
                      {BEAUTY_SUBCATEGORIES.map((sub) => (
                        <option key={sub} value={sub}>
                          {sub}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label
                    htmlFor="prod-price"
                    className="block text-xs font-semibold text-[#1E122B] mb-1.5"
                  >
                    Price (₦) *
                  </label>
                  <input
                    id="prod-price"
                    type="number"
                    required
                    min={100}
                    max={50000000}
                    value={formState.priceNgn}
                    onChange={(e) =>
                      setFormState({
                        ...formState,
                        priceNgn: Number(e.target.value),
                      })
                    }
                    className="w-full h-11 px-3.5 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg tabular-nums focus:outline-none focus:border-[#5B21B6]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="prod-old-price"
                    className="block text-xs font-semibold text-[#1E122B] mb-1.5"
                  >
                    Old Price (₦)
                  </label>
                  <input
                    id="prod-old-price"
                    type="number"
                    min={0}
                    max={50000000}
                    value={oldPriceText}
                    onChange={(e) => setOldPriceText(e.target.value)}
                    placeholder="Optional"
                    className="w-full h-11 px-3.5 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg tabular-nums focus:outline-none focus:border-[#5B21B6]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="prod-stock-qty"
                    className="block text-xs font-semibold text-[#1E122B] mb-1.5"
                  >
                    Stock Qty
                  </label>
                  <input
                    id="prod-stock-qty"
                    type="number"
                    min={0}
                    max={100000}
                    value={stockQtyText}
                    onChange={(e) => {
                      const val = e.target.value;
                      setStockQtyText(val);
                      const num = Number(val);
                      if (val !== '' && Number.isFinite(num)) {
                        setFormState((prev) => ({
                          ...prev,
                          inStock: num > 0,
                        }));
                      }
                    }}
                    placeholder="e.g. 15"
                    className="w-full h-11 px-3.5 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg tabular-nums focus:outline-none focus:border-[#5B21B6]"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="prod-sizes"
                  className="block text-xs font-semibold text-[#1E122B] mb-1.5"
                >
                  Sizes (Optional)
                </label>
                <input
                  id="prod-sizes"
                  type="text"
                  maxLength={100}
                  value={formState.sizes ?? ''}
                  onChange={(e) =>
                    setFormState({ ...formState, sizes: e.target.value })
                  }
                  placeholder="e.g. S, M, L, XL, XXL or 38 - 44"
                  className="w-full h-11 px-3.5 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg focus:outline-none focus:border-[#5B21B6]"
                />
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-xs font-semibold text-[#1E122B]">
                    Product Pictures (Up to 5 — First picture is Main)
                  </label>
                  <span className="text-[11px] font-medium text-[#6B5B7E] tabular-nums">
                    {(formState.imageUrls ?? []).length}/5 added
                  </span>
                </div>

                <input
                  ref={productFileRef}
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={(e) => void handleProductFileUpload(e)}
                  className="hidden"
                />

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    disabled={
                      uploadingProductImg ||
                      (formState.imageUrls ?? []).length >= 5
                    }
                    onClick={() => productFileRef.current?.click()}
                    className="h-10 px-4 border-2 border-dashed border-[#5B21B6] bg-[#F4EFF8] hover:bg-[#EDE4F5] disabled:opacity-50 text-[#5B21B6] text-xs sm:text-sm font-semibold rounded-lg inline-flex items-center gap-2 cursor-pointer"
                  >
                    <Upload className="w-4 h-4" />
                    <span>
                      {uploadingProductImg
                        ? 'Uploading...'
                        : (formState.imageUrls ?? []).length > 0
                        ? 'Add Another Picture from Device'
                        : 'Upload Picture from Device'}
                    </span>
                  </button>
                </div>

                {(formState.imageUrls ?? []).length > 0 && (
                  <div className="grid grid-cols-3 sm:grid-cols-5 gap-2.5 pt-1">
                    {(formState.imageUrls ?? []).map((imgUrl, idx) => (
                      <div
                        key={`prod-preview-${idx}`}
                        className={`relative rounded-lg border-2 overflow-hidden bg-[#FAF8FB] ${
                          idx === 0 ? 'border-[#5B21B6]' : 'border-[#E2D6EE]'
                        }`}
                      >
                        <div className="aspect-square w-full overflow-hidden">
                          <img
                            src={imgUrl}
                            alt={`Product picture ${idx + 1}`}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        </div>
                        {idx === 0 ? (
                          <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-[#5B21B6] text-white text-[10px] font-bold">
                            Main
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleSetMainProductImage(idx)}
                            className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-white/95 border border-[#D4C3E8] text-[#1E122B] text-[10px] font-semibold hover:bg-[#F4EFF8] cursor-pointer"
                          >
                            Set Main
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleRemoveProductImage(idx)}
                          aria-label={`Remove picture ${idx + 1}`}
                          className="absolute top-1 right-1 w-5 h-5 rounded-full bg-white/95 text-[#842029] border border-[#F5C2C7] inline-flex items-center justify-center hover:bg-[#FDF2F4] cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex items-center gap-2">
                  <input
                    id="prod-image"
                    type="text"
                    value={imageUrlInput}
                    onChange={(e) => setImageUrlInput(e.target.value)}
                    placeholder="Optional: paste an image URL (https://...)"
                    className="flex-1 h-10 px-3.5 text-xs bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg focus:outline-none focus:border-[#5B21B6]"
                  />
                  {imageUrlInput.trim() && (
                    <button
                      type="button"
                      onClick={() => handleAddImageUrl()}
                      className="h-10 px-3 rounded-lg bg-[#F4EFF8] border border-[#D4C3E8] text-xs font-semibold text-[#5B21B6] hover:bg-[#EDE4F5] cursor-pointer whitespace-nowrap"
                    >
                      Add URL
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-5 sm:grid-cols-6 gap-2">
                  {BOUTIQUE_GALLERY_PRESETS.slice(0, 12).map((preset) => (
                    <button
                      key={preset.url}
                      type="button"
                      onClick={() => handleAddImageUrl(preset.url)}
                      title={`Add ${preset.label}`}
                      className={`relative aspect-square rounded-lg overflow-hidden border-2 cursor-pointer ${
                        (formState.imageUrls ?? []).includes(preset.url)
                          ? 'border-[#5B21B6]'
                          : 'border-transparent hover:border-[#D4C3E8]'
                      }`}
                    >
                      <img
                        src={preset.url}
                        alt={preset.label}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              </div>

              {/* Product Video (Optional) */}
              <div className="p-4 rounded-xl bg-[#FAF8FB] border border-[#E2D6EE] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-[#1E122B] inline-flex items-center gap-1.5">
                    <Video className="w-4 h-4 text-[#5B21B6]" />
                    <span>Product Video (Optional)</span>
                  </label>
                  {formState.videoUrl && (
                    <button
                      type="button"
                      onClick={handleRemoveProductVideo}
                      className="text-xs font-semibold text-[#842029] hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Remove Video</span>
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setVideoInputMode('upload')}
                    className={`h-9 px-3 rounded-lg text-xs font-semibold border inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                      videoInputMode === 'upload'
                        ? 'bg-[#5B21B6] text-white border-[#5B21B6]'
                        : 'bg-white text-[#1E122B] border-[#D4C3E8] hover:bg-[#F4EFF8]'
                    }`}
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload MP4 Video</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setVideoInputMode('link')}
                    className={`h-9 px-3 rounded-lg text-xs font-semibold border inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                      videoInputMode === 'link'
                        ? 'bg-[#5B21B6] text-white border-[#5B21B6]'
                        : 'bg-white text-[#1E122B] border-[#D4C3E8] hover:bg-[#F4EFF8]'
                    }`}
                  >
                    <Film className="w-3.5 h-3.5" />
                    <span>YouTube / TikTok / IG Link</span>
                  </button>
                </div>

                {videoInputMode === 'upload' ? (
                  <div className="space-y-2">
                    <input
                      ref={productVideoRef}
                      type="file"
                      accept="video/mp4,.mp4"
                      onChange={(e) => void handleProductVideoUpload(e)}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={uploadingProductVideo}
                      onClick={() => productVideoRef.current?.click()}
                      className="w-full h-11 px-4 border-2 border-dashed border-[#5B21B6] bg-[#F4EFF8] hover:bg-[#EDE4F5] disabled:opacity-60 text-[#5B21B6] text-xs sm:text-sm font-semibold rounded-lg inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Video className="w-4 h-4" />
                      <span>
                        {uploadingProductVideo
                          ? 'Checking & preparing video...'
                          : formState.videoUrl && isDirectVideoUrl(String(formState.videoUrl))
                          ? 'Replace Video from Phone (MP4)'
                          : 'Upload Video from Phone (MP4, max 30s, max 20MB)'}
                      </span>
                    </button>
                    <p className="text-[11px] text-[#6B5B7E]">
                      MP4 format only · Maximum 30 seconds · Maximum 20MB.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <input
                        id="prod-video-link"
                        type="url"
                        value={videoLinkInput}
                        onChange={(e) => {
                          const val = e.target.value;
                          setVideoLinkInput(val);
                          if (!val.trim()) {
                            setFormState((prev) => ({ ...prev, videoUrl: null }));
                            setProductVideoWarning(null);
                          }
                        }}
                        onBlur={() => {
                          if (videoLinkInput.trim()) {
                            handleApplyVideoLink();
                          }
                        }}
                        placeholder="Paste YouTube, TikTok, or Instagram video link (https://...)"
                        className="flex-1 h-10 px-3.5 text-xs bg-white border border-[#E2D6EE] rounded-lg focus:outline-none focus:border-[#5B21B6]"
                      />
                      {videoLinkInput.trim() && (
                        <button
                          type="button"
                          onClick={() => handleApplyVideoLink()}
                          className="h-10 px-3 rounded-lg bg-[#5B21B6] text-white text-xs font-semibold hover:bg-[#4C1D95] cursor-pointer whitespace-nowrap"
                        >
                          Use Video
                        </button>
                      )}
                    </div>
                    <p className="text-[11px] text-[#6B5B7E]">
                      Supports YouTube, YouTube Shorts, TikTok, and Instagram Reels/Posts.
                    </p>
                  </div>
                )}

                {productVideoWarning && (
                  <p className="text-[11px] text-[#8F6510] bg-[#FEF9EC] border border-[#F5D78E] rounded-lg px-2.5 py-1.5">
                    {productVideoWarning}
                  </p>
                )}

                {formState.videoUrl && (() => {
                  const parsed = parseProductVideo(String(formState.videoUrl));
                  if (!parsed) return null;
                  return (
                    <div className="rounded-lg border border-[#D4C3E8] bg-white overflow-hidden">
                      <div className="px-3 py-2 bg-[#F4EFF8] border-b border-[#E8DFF0] flex items-center justify-between text-xs">
                        <span className="font-semibold text-[#5B21B6] inline-flex items-center gap-1.5">
                          <Play className="w-3.5 h-3.5 fill-[#5B21B6]" />
                          <span>
                            {parsed.isDirectVideo
                              ? 'Uploaded MP4 Video Ready'
                              : `${parsed.provider.charAt(0).toUpperCase() + parsed.provider.slice(1)} Video Linked`}
                          </span>
                        </span>
                        <span className="text-[11px] text-[#6B5B7E]">Saves with product</span>
                      </div>
                      {parsed.isDirectVideo ? (
                        <video
                          src={parsed.embedUrl}
                          controls
                          playsInline
                          className="w-full max-h-48 bg-black"
                        />
                      ) : (
                        <p className="px-3 py-2 text-xs text-[#4A3B5C] truncate">
                          {parsed.originalUrl}
                        </p>
                      )}
                    </div>
                  );
                })()}
              </div>

              <div>
                <label
                  htmlFor="prod-desc"
                  className="block text-xs font-semibold text-[#1E122B] mb-1.5"
                >
                  Description
                </label>
                <textarea
                  id="prod-desc"
                  rows={3}
                  maxLength={500}
                  value={formState.description}
                  onChange={(e) =>
                    setFormState({ ...formState, description: e.target.value })
                  }
                  placeholder="Sizing, fabric style, weight, quantity, or color options..."
                  className="w-full p-3.5 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg focus:outline-none focus:border-[#5B21B6] resize-none"
                />
              </div>

              <div className="flex flex-wrap items-center gap-6 pt-1">
                <div>
                  <label
                    htmlFor="prod-stock"
                    className="block text-xs font-semibold text-[#1E122B] mb-1"
                  >
                    Availability Status
                  </label>
                  <select
                    id="prod-stock"
                    value={formState.inStock ? 'in_stock' : 'out_of_stock'}
                    onChange={(e) =>
                      setFormState({
                        ...formState,
                        inStock: e.target.value === 'in_stock',
                      })
                    }
                    className="h-10 px-3 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg"
                  >
                    <option value="in_stock">In Stock</option>
                    <option value="out_of_stock">Out of Stock</option>
                  </select>
                </div>

                <label className="inline-flex items-center gap-2 text-sm text-[#1E122B] cursor-pointer pt-5">
                  <input
                    type="checkbox"
                    checked={formState.featured}
                    onChange={(e) =>
                      setFormState({ ...formState, featured: e.target.checked })
                    }
                    className="w-4 h-4 accent-[#5B21B6]"
                  />
                  <span>Featured on Home</span>
                </label>
              </div>

              <div className="pt-4 border-t border-[#E8DFF0] flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setEditorOpen(false)}
                  className="h-10 px-4 border border-[#D4C3E8] text-sm font-medium rounded-lg hover:bg-[#F4EFF8] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingProduct || uploadingProductImg || uploadingProductVideo}
                  className="h-10 px-5 bg-[#5B21B6] text-white text-sm font-semibold rounded-lg hover:bg-[#4C1D95] disabled:opacity-60 cursor-pointer"
                >
                  {savingProduct
                    ? 'Saving...'
                    : editingId
                    ? 'Save Changes'
                    : 'Add Product'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= BLOG EDITOR MODAL ================= */}
      {blogModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1E122B]/65 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="blog-editor-title"
        >
          <div className="w-full max-w-2xl bg-white border border-[#E8DFF0] rounded-2xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 border-b border-[#E8DFF0] flex items-center justify-between">
              <h2
                id="blog-editor-title"
                className="font-display text-xl font-semibold text-[#1E122B]"
              >
                {editingBlogSlug ? 'Edit Blog Article' : 'Publish New Article'}
              </h2>
              <button
                type="button"
                onClick={() => setBlogModalOpen(false)}
                className="w-9 h-9 rounded-lg border border-[#E8DFF0] inline-flex items-center justify-center cursor-pointer"
                aria-label="Close blog editor"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={handleSaveBlogPost}
              className="p-6 overflow-y-auto space-y-4"
            >
              <div>
                <label className="block text-xs font-semibold text-[#1E122B] mb-1">
                  Article Title *
                </label>
                <input
                  type="text"
                  required
                  value={blogTitle}
                  onChange={(e) => setBlogTitle(e.target.value)}
                  placeholder="e.g. How to Shop Smart Household Essentials in Lagos"
                  className="w-full h-11 px-3.5 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#1E122B] mb-1">
                    Category
                  </label>
                  <input
                    type="text"
                    value={blogCategory}
                    onChange={(e) => setBlogCategory(e.target.value)}
                    className="w-full h-10 px-3 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#1E122B] mb-1">
                    Author
                  </label>
                  <input
                    type="text"
                    value={blogAuthor}
                    onChange={(e) => setBlogAuthor(e.target.value)}
                    className="w-full h-10 px-3 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#1E122B] mb-1">
                    Read Time
                  </label>
                  <input
                    type="text"
                    value={blogReadTime}
                    onChange={(e) => setBlogReadTime(e.target.value)}
                    className="w-full h-10 px-3 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#1E122B] mb-1">
                  Cover Image
                </label>
                <input
                  ref={blogFileRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => void handleBlogImageUpload(e)}
                  className="hidden"
                />
                <div className="flex items-center gap-3 mb-2">
                  <img
                    src={blogImageUrl}
                    alt="Blog preview"
                    className="w-16 h-12 rounded-lg object-cover border border-[#E2D6EE]"
                  />
                  <button
                    type="button"
                    disabled={uploadingBlogImg}
                    onClick={() => blogFileRef.current?.click()}
                    className="h-9 px-3.5 border border-[#D4C3E8] rounded-lg text-xs font-semibold text-[#5B21B6] hover:bg-[#F4EFF8] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload Cover Photo</span>
                  </button>
                </div>
                <input
                  type="text"
                  value={blogImageUrl.startsWith('data:') ? '' : blogImageUrl}
                  onChange={(e) => setBlogImageUrl(e.target.value)}
                  placeholder="Or paste cover image URL"
                  className="w-full h-10 px-3 text-xs bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#1E122B] mb-1">
                  Short Excerpt *
                </label>
                <textarea
                  rows={2}
                  required
                  value={blogExcerpt}
                  onChange={(e) => setBlogExcerpt(e.target.value)}
                  className="w-full p-3 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg resize-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#1E122B] mb-1">
                  Article Body (Separate paragraphs with blank lines) *
                </label>
                <textarea
                  rows={7}
                  required
                  value={blogBodyText}
                  onChange={(e) => setBlogBodyText(e.target.value)}
                  className="w-full p-3 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg"
                />
              </div>

              <div className="pt-4 border-t border-[#E8DFF0] flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setBlogModalOpen(false)}
                  className="h-10 px-4 border border-[#D4C3E8] text-sm font-medium rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={uploadingBlogImg}
                  className="h-10 px-5 bg-[#5B21B6] text-white text-sm font-semibold rounded-lg hover:bg-[#4C1D95] cursor-pointer"
                >
                  {editingBlogSlug ? 'Save Article' : 'Publish Article'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= VIEW RECEIPT MODAL ================= */}
      {previewReceiptOrder && (() => {
        const safeReceiptUrl = getSafeReceiptUrl(
          previewReceiptOrder.receiptUrl || previewReceiptOrder.receiptDataUrl
        );
        const receiptFileName = deriveReceiptFileName(
          safeReceiptUrl,
          previewReceiptOrder.receiptFileName,
          previewReceiptOrder.orderNumber
        );
        const isImage = isReceiptImageUrl(safeReceiptUrl, receiptFileName);
        const isPdf = isReceiptPdfUrl(safeReceiptUrl, receiptFileName);
        const canEmbedPdf = isPdf && isEmbeddableReceiptPdfUrl(safeReceiptUrl);
        const isHttps = safeReceiptUrl.startsWith('https://');

        return (
          <div
            className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-[#1E122B]/70 backdrop-blur-xs"
            role="dialog"
            aria-modal="true"
            aria-labelledby="receipt-modal-title"
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                setPreviewReceiptOrder(null);
              }
            }}
          >
            <div className="w-full max-w-2xl bg-white border border-[#E8DFF0] rounded-2xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
              <div className="px-5 py-4 border-b border-[#E8DFF0] flex items-center justify-between gap-3">
                <div>
                  <h2
                    id="receipt-modal-title"
                    className="font-display text-lg font-semibold text-[#1E122B] tabular-nums"
                  >
                    Payment Receipt · {previewReceiptOrder.orderNumber}
                  </h2>
                  <p className="text-xs text-[#57486B] tabular-nums">
                    {previewReceiptOrder.customerName} ·{' '}
                    {formatNaira(previewReceiptOrder.totalNgn)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewReceiptOrder(null)}
                  className="w-9 h-9 rounded-lg border border-[#E8DFF0] hover:bg-[#FAF8FB] inline-flex items-center justify-center cursor-pointer"
                  aria-label="Close receipt preview"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 overflow-auto p-4 bg-[#FAF8FB] flex items-center justify-center min-h-[280px]">
                {!safeReceiptUrl ? (
                  <p className="text-sm text-[#6B5B7E]">No receipt uploaded</p>
                ) : isImage ? (
                  isHttps ? (
                    <a
                      href={safeReceiptUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      title="Open full image in a new tab"
                      className="block"
                    >
                      <img
                        src={safeReceiptUrl}
                        alt={`Payment receipt for ${previewReceiptOrder.orderNumber}`}
                        className="max-w-full max-h-[65vh] object-contain rounded-lg border border-[#E8DFF0] bg-white"
                      />
                    </a>
                  ) : (
                    <img
                      src={safeReceiptUrl}
                      alt={`Payment receipt for ${previewReceiptOrder.orderNumber}`}
                      className="max-w-full max-h-[65vh] object-contain rounded-lg border border-[#E8DFF0] bg-white"
                    />
                  )
                ) : canEmbedPdf ? (
                  <iframe
                    src={safeReceiptUrl}
                    title={`Payment receipt PDF for ${previewReceiptOrder.orderNumber}`}
                    className="w-full h-[60vh] rounded-lg border border-[#E8DFF0] bg-white"
                  />
                ) : (
                  <div className="text-center space-y-3 p-6">
                    <FileText className="w-10 h-10 text-[#5B21B6] mx-auto" />
                    <p className="text-sm font-medium text-[#1E122B]">
                      {receiptFileName}
                    </p>
                    {isHttps && (
                      <a
                        href={safeReceiptUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="h-9 px-4 rounded-lg bg-[#5B21B6] text-white text-xs font-semibold hover:bg-[#4C1D95] inline-flex items-center gap-1.5"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Open Receipt in New Tab</span>
                      </a>
                    )}
                  </div>
                )}
              </div>

              <div className="px-5 py-3.5 border-t border-[#E8DFF0] bg-white flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  {renderAdminOrderNextButtons(previewReceiptOrder, () =>
                    setPreviewReceiptOrder(null)
                  )}
                </div>

                {safeReceiptUrl && (
                  <div className="flex flex-wrap items-center gap-2">
                    {isHttps && (
                      <a
                        href={safeReceiptUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="h-9 px-3.5 rounded-lg border border-[#D4C3E8] text-[#1E122B] text-xs font-semibold hover:bg-[#FAF8FB] inline-flex items-center gap-1.5"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Open in New Tab</span>
                      </a>
                    )}
                    <a
                      href={safeReceiptUrl}
                      download={receiptFileName}
                      target={isHttps ? '_blank' : undefined}
                      rel={isHttps ? 'noopener noreferrer' : undefined}
                      className="h-9 px-4 rounded-lg bg-[#5B21B6] text-white text-xs font-semibold hover:bg-[#4C1D95] inline-flex items-center gap-1.5"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download Receipt</span>
                    </a>
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}
      {/* ================= LIVE NEW ORDER POPUP ALERT ================= */}
      {liveAlertOrder && (
        <div
          className="fixed top-20 right-4 z-50 w-[92vw] max-w-sm bg-white border-2 border-[#DC2626] rounded-2xl shadow-2xl p-4 space-y-3"
          role="alertdialog"
          aria-live="assertive"
          aria-label="New customer order alert"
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
                  {liveAlertOrder.orderNumber} ·{' '}
                  {formatNaira(liveAlertOrder.totalNgn)}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setLiveAlertOrder(null)}
              className="w-7 h-7 rounded-lg border border-[#E8DFF0] inline-flex items-center justify-center text-[#57486B] hover:bg-[#F4EFF8] cursor-pointer"
              aria-label="Dismiss new order alert"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="text-xs text-[#4A3B5C] bg-[#FAF8FB] border border-[#E8DFF0] rounded-xl p-2.5 space-y-1">
            <p className="font-semibold text-[#1E122B]">
              {liveAlertOrder.customerName} ({liveAlertOrder.customerPhone})
            </p>
            <p className="truncate">
              {liveAlertOrder.items
                .map((i) => `${i.name} ×${i.quantity}`)
                .join(', ')}
            </p>
            <p className="text-[11px] text-[#6B5B7E] truncate">
              {liveAlertOrder.deliveryAddress}, {liveAlertOrder.state}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleViewOrderDetails(liveAlertOrder)}
              className="flex-1 h-9 px-3 rounded-lg bg-[#5B21B6] text-white text-xs font-semibold hover:bg-[#4C1D95] cursor-pointer"
            >
              View Full Order
            </button>
            <button
              type="button"
              onClick={() => setLiveAlertOrder(null)}
              className="h-9 px-3 rounded-lg border border-[#D4C3E8] text-xs font-medium text-[#57486B] hover:bg-[#F4EFF8] cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
