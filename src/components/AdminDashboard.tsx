import React, { useEffect, useMemo, useRef, useState } from 'react';
import { type User } from 'firebase/auth';
import {
  ArrowRightLeft,
  Check,
  Download,
  Edit3,
  Eye,
  FileText,
  FolderKanban,
  LayoutDashboard,
  Lock,
  LogOut,
  Package,
  Plus,
  RefreshCw,
  Settings as SettingsIcon,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import {
  BOUTIQUE_GALLERY_PRESETS,
  formatNaira,
} from '../data/initialProducts';
import {
  createProductInStore,
  deleteCategoryFromStore,
  deleteProductFromStore,
  fetchAllOrders,
  generateSafeId,
  isVerifiedAdmin,
  renameCategoryInProductsInStore,
  saveStoreSettingsToStore,
  seedDefaultCategoriesToStore,
  seedStarterCatalog,
  signInAdminWithGoogle,
  updateOrderStatusInStore,
  updateProductInStore,
  upsertCategoryInStore,
  type ProductInput,
} from '../lib/firebase';
import { compressImageToDataUrl } from '../lib/imageUtils';
import {
  getAllLocalOrders,
  saveLocalCatalogOverride,
  saveLocalCategoriesOverride,
  saveLocalSettingsOverride,
  updateLocalOrderStatus,
} from '../lib/localAuth';
import {
  ADMIN_EMAIL,
  FASHION_SUBCATEGORIES,
  isFashionCategoryName,
  type CategoryShowcaseItem,
  type DeliveryZoneOption,
  type LocalAccount,
  type Order,
  type OrderStatus,
  type Product,
  type StoreSettings,
} from '../types';

interface AdminDashboardProps {
  user: User | null;
  localUser: LocalAccount | null;
  authReady: boolean;
  activeProducts: Product[];
  usingStarterCatalog: boolean;
  categories: CategoryShowcaseItem[];
  usingDefaultCategories: boolean;
  storeSettings: StoreSettings;
  onProductsChanged: (products: Product[]) => void;
  onCategoriesChanged: (categories: CategoryShowcaseItem[]) => void;
  onSettingsChanged: (settings: StoreSettings) => void;
  onRefreshAll: () => Promise<void>;
  onLogout: () => Promise<void>;
}

type AdminTab = 'dashboard' | 'products' | 'orders' | 'categories' | 'settings';

const ORDER_STATUSES: OrderStatus[] = [
  'Pending Verification',
  'Confirmed - Preparing for Delivery',
  'Payment Not Confirmed',
  'dispatched',
  'delivered',
  'cancelled',
];

export function AdminDashboard({
  user,
  localUser,
  authReady,
  activeProducts,
  usingStarterCatalog,
  categories,
  usingDefaultCategories,
  storeSettings,
  onProductsChanged,
  onCategoriesChanged,
  onSettingsChanged,
  onRefreshAll,
  onLogout,
}: AdminDashboardProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('dashboard');
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Product editor modal state
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formState, setFormState] = useState<ProductInput>(() => {
    const defaultCat =
      categories[0]?.category || 'Fashion - Bags, Clothes, Shoes and More';
    return {
      name: '',
      category: defaultCat,
      subCategory: isFashionCategoryName(defaultCat)
        ? 'Bags, Shoes & Clothes'
        : '',
      sizes: '',
      priceNgn: 15000,
      oldPriceNgn: null,
      description: '',
      imageUrl: BOUTIQUE_GALLERY_PRESETS[0].url,
      inStock: true,
      featured: false,
    };
  });
  const [oldPriceText, setOldPriceText] = useState('');
  const [uploadingProductImg, setUploadingProductImg] = useState(false);
  const [savingProduct, setSavingProduct] = useState(false);
  const [productError, setProductError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const productFileRef = useRef<HTMLInputElement | null>(null);

  // Orders state
  const [orders, setOrders] = useState<Order[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [ordersError, setOrdersError] = useState<string | null>(null);
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);
  const [previewReceiptOrder, setPreviewReceiptOrder] = useState<Order | null>(null);

  // Categories tab state
  const [newCatName, setNewCatName] = useState('');
  const [newCatSubtitle, setNewCatSubtitle] = useState('');
  const [newCatImage, setNewCatImage] = useState(BOUTIQUE_GALLERY_PRESETS[0].url);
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

  // Settings tab state
  const [settingsDraft, setSettingsDraft] = useState<StoreSettings>(storeSettings);
  const [phone1, setPhone1] = useState(storeSettings.phones[0] || '');
  const [phone2, setPhone2] = useState(storeSettings.phones[1] || '');
  const [tiktokInput, setTiktokInput] = useState(
    storeSettings.tiktokHandles.join(', ')
  );
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsSavedMsg, setSettingsSavedMsg] = useState<string | null>(null);
  const [settingsError, setSettingsError] = useState<string | null>(null);

  useEffect(() => {
    setSettingsDraft(storeSettings);
    setPhone1(storeSettings.phones[0] || '');
    setPhone2(storeSettings.phones[1] || '');
    setTiktokInput(storeSettings.tiktokHandles.join(', '));
  }, [storeSettings]);

  useEffect(() => {
    if (!moveProductId && activeProducts.length > 0) {
      setMoveProductId(activeProducts[0].id);
    }
    if (!moveTargetCategory && categories.length > 0) {
      setMoveTargetCategory(categories[0].category);
    }
  }, [activeProducts, categories, moveProductId, moveTargetCategory]);

  const isCloudVerifiedAdmin = isVerifiedAdmin(user);
  const isLocalAdmin =
    Boolean(localUser) && localUser?.email?.trim().toLowerCase() === ADMIN_EMAIL;
  const isAuthorizedAdmin = isCloudVerifiedAdmin || isLocalAdmin;

  const loadOrders = async () => {
    if (!isAuthorizedAdmin) return;
    setOrdersLoading(true);
    setOrdersError(null);
    const localOrders = getAllLocalOrders();
    try {
      if (isCloudVerifiedAdmin) {
        const cloudOrders = await fetchAllOrders();
        const seen = new Set(cloudOrders.map((o) => o.id));
        const merged = [
          ...cloudOrders,
          ...localOrders.filter((o) => !seen.has(o.id)),
        ];
        setOrders(merged);
      } else {
        setOrders(localOrders);
      }
    } catch (err) {
      setOrders(localOrders);
      setOrdersError(
        err instanceof Error ? err.message : 'Unable to load cloud orders.'
      );
    } finally {
      setOrdersLoading(false);
    }
  };

  useEffect(() => {
    if (isAuthorizedAdmin) {
      void loadOrders();
    }
  }, [isAuthorizedAdmin, isCloudVerifiedAdmin]);

  const stats = useMemo(() => {
    const totalOrders = orders.length;
    const pendingReceipts = orders.filter(
      (o) => o.status === 'Pending Verification'
    ).length;
    const totalSalesNgn = orders
      .filter(
        (o) => o.status !== 'Payment Not Confirmed' && o.status !== 'cancelled'
      )
      .reduce((sum, o) => sum + Number(o.totalNgn || 0), 0);
    return {
      totalOrders,
      pendingReceipts,
      totalSalesNgn,
      totalProducts: activeProducts.length,
    };
  }, [orders, activeProducts.length]);

  const handleGoogleSignIn = async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await signInAdminWithGoogle();
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Google Sign-In failed. Please try again.'
      );
    } finally {
      setAuthLoading(false);
    }
  };

  /* ======================== PRODUCTS HANDLERS ======================== */

  const openCreateModal = () => {
    const defaultCat =
      categories[0]?.category || 'Fashion - Bags, Clothes, Shoes and More';
    setEditingId(null);
    setFormState({
      name: '',
      category: defaultCat,
      subCategory: isFashionCategoryName(defaultCat)
        ? 'Bags, Shoes & Clothes'
        : '',
      sizes: '',
      priceNgn: 15000,
      oldPriceNgn: null,
      description: '',
      imageUrl: BOUTIQUE_GALLERY_PRESETS[0].url,
      inStock: true,
      featured: false,
    });
    setOldPriceText('');
    setProductError(null);
    setEditorOpen(true);
  };

  const openEditModal = (product: Product) => {
    setEditingId(product.id);
    setFormState({
      name: product.name,
      category: product.category,
      subCategory:
        product.subCategory ??
        (isFashionCategoryName(product.category) ? 'Bags, Shoes & Clothes' : ''),
      sizes: product.sizes ?? '',
      priceNgn: product.priceNgn,
      oldPriceNgn: product.oldPriceNgn ?? null,
      description: product.description,
      imageUrl: product.imageUrl,
      inStock: product.inStock,
      featured: product.featured,
    });
    setOldPriceText(product.oldPriceNgn ? String(product.oldPriceNgn) : '');
    setProductError(null);
    setEditorOpen(true);
  };

  const handleProductFileUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingProductImg(true);
    setProductError(null);
    try {
      const compressed = await compressImageToDataUrl(file, 800, 0.78, 650000);
      setFormState((prev) => ({ ...prev, imageUrl: compressed }));
    } catch (err) {
      setProductError(
        err instanceof Error ? err.message : 'Unable to process product photo.'
      );
    } finally {
      setUploadingProductImg(false);
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProduct(true);
    setProductError(null);
    const parsedOld =
      oldPriceText.trim() !== '' && Number(oldPriceText) > 0
        ? Math.round(Number(oldPriceText))
        : null;

    const payload: ProductInput = {
      ...formState,
      oldPriceNgn: parsedOld,
    };

    try {
      if (isCloudVerifiedAdmin) {
        let currentList = activeProducts;
        if (usingStarterCatalog) {
          currentList = await seedStarterCatalog(activeProducts);
        }

        if (editingId) {
          const existsInCloud = currentList.some((p) => p.id === editingId);
          const updated = existsInCloud
            ? await updateProductInStore(editingId, payload)
            : await createProductInStore(payload);
          const next = currentList.map((p) => (p.id === editingId ? updated : p));
          onProductsChanged(next);
          saveLocalCatalogOverride(next);
        } else {
          const created = await createProductInStore(payload);
          const next = [created, ...currentList];
          onProductsChanged(next);
          saveLocalCatalogOverride(next);
        }
      } else {
        const cleanSub = isFashionCategoryName(payload.category)
          ? String(payload.subCategory ?? '').trim() || 'Bags, Shoes & Clothes'
          : undefined;
        const cleanSizes = String(payload.sizes ?? '').trim() || undefined;
        if (editingId) {
          const next: Product[] = activeProducts.map((p) =>
            p.id === editingId
              ? {
                  ...p,
                  name: payload.name.trim(),
                  category: payload.category,
                  subCategory: cleanSub,
                  sizes: cleanSizes,
                  priceNgn: Math.round(Number(payload.priceNgn)),
                  oldPriceNgn: parsedOld ?? undefined,
                  description: payload.description.trim(),
                  imageUrl: payload.imageUrl.trim(),
                  inStock: payload.inStock,
                  featured: payload.featured,
                }
              : p
          );
          onProductsChanged(next);
          saveLocalCatalogOverride(next);
        } else {
          const created: Product = {
            id: generateSafeId('prod'),
            name: payload.name.trim(),
            category: payload.category,
            subCategory: cleanSub,
            sizes: cleanSizes,
            priceNgn: Math.round(Number(payload.priceNgn)),
            oldPriceNgn: parsedOld ?? undefined,
            description: payload.description.trim(),
            imageUrl: payload.imageUrl.trim(),
            inStock: payload.inStock,
            featured: payload.featured,
          };
          const next = [created, ...activeProducts];
          onProductsChanged(next);
          saveLocalCatalogOverride(next);
        }
      }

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
    try {
      if (isCloudVerifiedAdmin) {
        if (usingStarterCatalog) {
          const remaining = activeProducts.filter((p) => p.id !== productId);
          const seeded = await seedStarterCatalog(remaining);
          onProductsChanged(seeded);
          saveLocalCatalogOverride(seeded);
        } else {
          await deleteProductFromStore(productId);
          const next = activeProducts.filter((p) => p.id !== productId);
          onProductsChanged(next);
          saveLocalCatalogOverride(next);
        }
      } else {
        const next = activeProducts.filter((p) => p.id !== productId);
        onProductsChanged(next);
        saveLocalCatalogOverride(next);
      }
      setConfirmDeleteId(null);
    } catch (err) {
      setProductError(
        err instanceof Error ? err.message : 'Failed to delete product.'
      );
    }
  };

  /* ======================== ORDERS HANDLERS ======================== */

  const handleOrderStatusChange = async (
    orderId: string,
    newStatus: OrderStatus
  ) => {
    setUpdatingOrderId(orderId);
    setOrdersError(null);
    try {
      if (isCloudVerifiedAdmin) {
        try {
          await updateOrderStatusInStore(orderId, newStatus);
        } catch {
          // Local-only order may not exist in Firestore
        }
      }
      updateLocalOrderStatus(orderId, newStatus);
      setOrders((prev) =>
        prev.map((o) => (o.id === orderId ? { ...o, status: newStatus } : o))
      );
    } catch (err) {
      setOrdersError(
        err instanceof Error ? err.message : 'Could not update order status.'
      );
    } finally {
      setUpdatingOrderId(null);
    }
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

  const ensureCloudCategoriesSeeded = async (): Promise<CategoryShowcaseItem[]> => {
    if (isCloudVerifiedAdmin && usingDefaultCategories) {
      return await seedDefaultCategoriesToStore(categories);
    }
    return categories;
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
      const baseCats = await ensureCloudCategoriesSeeded();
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

      if (isCloudVerifiedAdmin) {
        const created = await upsertCategoryInStore(newItem, true);
        const next = [...baseCats, created];
        onCategoriesChanged(next);
        saveLocalCategoriesOverride(next);
      } else {
        const next = [...baseCats, newItem];
        onCategoriesChanged(next);
        saveLocalCategoriesOverride(next);
      }

      setNewCatName('');
      setNewCatSubtitle('');
      setCategoryMsg(`Category "${trimmed}" added.`);
    } catch (err) {
      setCategoryError(
        err instanceof Error ? err.message : 'Could not add category.'
      );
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
      const baseCats = await ensureCloudCategoriesSeeded();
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

      if (isCloudVerifiedAdmin) {
        await upsertCategoryInStore(updatedCat, !updatedCat.id);
        if (originalCat.category !== newName) {
          if (usingStarterCatalog) {
            const seeded = await seedStarterCatalog(
              activeProducts.map((p) =>
                p.category === originalCat.category
                  ? { ...p, category: newName }
                  : p
              )
            );
            onProductsChanged(seeded);
            saveLocalCatalogOverride(seeded);
          } else {
            await renameCategoryInProductsInStore(originalCat.category, newName);
          }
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
    } catch (err) {
      setCategoryError(
        err instanceof Error ? err.message : 'Could not update category.'
      );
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
      const baseCats = await ensureCloudCategoriesSeeded();
      const target =
        baseCats.find(
          (c) =>
            (cat.id && c.id === cat.id) ||
            c.category.toLowerCase() === cat.category.toLowerCase()
        ) || cat;
      const fallbackCat =
        baseCats.find((c) => c.category !== target.category)?.category ||
        'And Much More';

      if (isCloudVerifiedAdmin) {
        if (target.id) {
          await deleteCategoryFromStore(target.id);
        }
        if (usingStarterCatalog) {
          const seeded = await seedStarterCatalog(
            activeProducts.map((p) =>
              p.category === target.category ? { ...p, category: fallbackCat } : p
            )
          );
          onProductsChanged(seeded);
          saveLocalCatalogOverride(seeded);
        } else {
          await renameCategoryInProductsInStore(target.category, fallbackCat);
        }
      }

      const nextCats = baseCats.filter((c) => c.category !== target.category);
      onCategoriesChanged(nextCats);
      saveLocalCategoriesOverride(nextCats);

      const nextProducts = activeProducts.map((p) =>
        p.category === target.category ? { ...p, category: fallbackCat } : p
      );
      onProductsChanged(nextProducts);
      saveLocalCatalogOverride(nextProducts);

      setCategoryMsg(
        `Deleted "${target.category}". Any items in it were moved to "${fallbackCat}".`
      );
    } catch (err) {
      setCategoryError(
        err instanceof Error ? err.message : 'Could not delete category.'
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
        featured: prod.featured,
      };
      if (isCloudVerifiedAdmin) {
        if (usingStarterCatalog) {
          const seeded = await seedStarterCatalog(
            activeProducts.map((p) =>
              p.id === productId ? { ...p, category: newCategory } : p
            )
          );
          onProductsChanged(seeded);
          saveLocalCatalogOverride(seeded);
        } else {
          const updated = await updateProductInStore(productId, updatedFields);
          const next = activeProducts.map((p) =>
            p.id === productId ? updated : p
          );
          onProductsChanged(next);
          saveLocalCatalogOverride(next);
        }
      } else {
        const next = activeProducts.map((p) =>
          p.id === productId ? { ...p, category: newCategory } : p
        );
        onProductsChanged(next);
        saveLocalCatalogOverride(next);
      }
      setCategoryMsg(`Moved "${prod.name}" to "${newCategory}".`);
    } catch (err) {
      setCategoryError(
        err instanceof Error ? err.message : 'Failed to move product.'
      );
    } finally {
      setSavingCategory(false);
    }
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
      const saved = isCloudVerifiedAdmin
        ? await saveStoreSettingsToStore(candidate)
        : candidate;
      onSettingsChanged(saved);
      saveLocalSettingsOverride(saved);
      setSettingsSavedMsg(
        'Store settings and delivery fees updated immediately for customers.'
      );
    } catch (err) {
      setSettingsError(
        err instanceof Error ? err.message : 'Could not save store settings.'
      );
    } finally {
      setSavingSettings(false);
    }
  };

  if (!authReady && !localUser) {
    return (
      <section className="max-w-3xl mx-auto px-4 py-16 text-center text-sm text-[#57486B]">
        Checking admin session...
      </section>
    );
  }

  // Gate 1: Not signed in at all
  if (!user && !localUser) {
    return (
      <section className="max-w-md mx-auto px-4 py-16">
        <div className="bg-white border border-[#E8DFF0] rounded-2xl p-8 text-center shadow-sm">
          <div className="w-12 h-12 rounded-xl bg-[#F4EFF8] text-[#5B21B6] flex items-center justify-center mx-auto mb-4">
            <Lock className="w-5 h-5" />
          </div>
          <h1 className="font-display text-2xl font-semibold text-[#1E122B] mb-2">
            Admin Access Only
          </h1>
          <p className="text-sm text-[#57486B] leading-relaxed mb-6">
            Authorized store management exclusively for{' '}
            <strong className="text-[#1E122B]">{ADMIN_EMAIL}</strong>. Sign in with Google or via Me &gt; Sign In using {ADMIN_EMAIL}.
          </p>

          {authError && (
            <div
              role="alert"
              className="mb-4 p-3 rounded-lg bg-[#FDF2F4] border border-[#F5C2C7] text-xs text-[#842029] text-left"
            >
              {authError}
            </div>
          )}

          <button
            type="button"
            disabled={authLoading}
            onClick={handleGoogleSignIn}
            className="w-full h-11 px-5 bg-[#5B21B6] text-white text-sm font-semibold rounded-lg hover:bg-[#4C1D95] disabled:opacity-60 transition-colors cursor-pointer"
          >
            {authLoading ? 'Signing in...' : 'Sign in with Google'}
          </button>
        </div>
      </section>
    );
  }

  // Gate 2: Signed in as non-admin OR unverified admin email
  if (!isAuthorizedAdmin) {
    const activeEmail = user?.email || localUser?.email || 'Unknown user';
    const isUnverifiedAdminEmail =
      user?.email?.trim().toLowerCase() === ADMIN_EMAIL && !user.emailVerified;
    return (
      <section className="max-w-md mx-auto px-4 py-16">
        <div className="bg-white border border-[#E8DFF0] rounded-2xl p-8 text-center shadow-sm">
          <div className="w-12 h-12 rounded-xl bg-[#FDF2F4] text-[#842029] flex items-center justify-center mx-auto mb-4">
            <Lock className="w-5 h-5" />
          </div>
          <h1 className="font-display text-2xl font-semibold text-[#1E122B] mb-2">
            {isUnverifiedAdminEmail ? 'Verify Admin Account' : 'Access Restricted'}
          </h1>
          <p className="text-sm text-[#57486B] leading-relaxed mb-2">
            Signed in as <strong className="text-[#1E122B]">{activeEmail}</strong>.
          </p>
          <p className="text-sm text-[#57486B] leading-relaxed mb-6">
            {isUnverifiedAdminEmail
              ? `Admin access for ${ADMIN_EMAIL} requires verified credentials. Sign in with Google below for instant verified access.`
              : `Only ${ADMIN_EMAIL} can open the Admin Dashboard. All other accounts are normal customer accounts only.`}
          </p>
          <div className="space-y-2.5">
            {isUnverifiedAdminEmail && (
              <button
                type="button"
                disabled={authLoading}
                onClick={handleGoogleSignIn}
                className="w-full h-11 px-5 bg-[#5B21B6] text-white text-sm font-semibold rounded-lg hover:bg-[#4C1D95] disabled:opacity-60 transition-colors cursor-pointer"
              >
                {authLoading ? 'Signing in...' : 'Sign in with Google'}
              </button>
            )}
            <button
              type="button"
              onClick={() => void onLogout()}
              className="w-full h-11 px-5 border border-[#D4C3E8] text-[#1E122B] text-sm font-semibold rounded-lg hover:bg-[#F4EFF8] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Log Out</span>
            </button>
          </div>
        </div>
      </section>
    );
  }

  const tabs: { id: AdminTab; label: string; icon: React.ReactNode }[] = [
    {
      id: 'dashboard',
      label: 'Dashboard',
      icon: <LayoutDashboard className="w-4 h-4" />,
    },
    {
      id: 'products',
      label: `Products (${activeProducts.length})`,
      icon: <ShoppingBag className="w-4 h-4" />,
    },
    {
      id: 'orders',
      label: `Orders (${orders.length})`,
      icon: <Package className="w-4 h-4" />,
    },
    {
      id: 'categories',
      label: `Categories (${categories.length})`,
      icon: <FolderKanban className="w-4 h-4" />,
    },
    {
      id: 'settings',
      label: 'Settings',
      icon: <SettingsIcon className="w-4 h-4" />,
    },
  ];

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-24">
      {/* Admin Header with "Admin Mode - Git Varieties" Badge + Logout */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-[#E8DFF0]">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#4C1D95] text-[#FCD34D] text-xs font-bold mb-2">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Admin Mode - Git Varieties</span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#1E122B]">
            {storeSettings.brandName}
          </h1>
          <p className="text-xs text-[#6B5B7E] mt-1">
            Admin Account: {ADMIN_EMAIL}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {!isCloudVerifiedAdmin && (
            <button
              type="button"
              disabled={authLoading}
              onClick={handleGoogleSignIn}
              className="h-10 px-4 bg-[#FFFBEB] border border-[#C9972C] text-[#7C560A] text-xs sm:text-sm font-semibold rounded-lg hover:bg-[#FEF3C7] cursor-pointer whitespace-nowrap"
            >
              {authLoading ? 'Connecting...' : 'Sync Live Cloud (Google)'}
            </button>
          )}
          <button
            type="button"
            onClick={() => void onRefreshAll()}
            className="h-10 px-3.5 border border-[#D4C3E8] bg-white text-[#1E122B] text-xs sm:text-sm font-medium rounded-lg hover:bg-[#F4EFF8] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => void onLogout()}
            className="h-10 px-4 bg-[#842029] text-white text-xs sm:text-sm font-semibold rounded-lg hover:bg-[#6A1A21] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <LogOut className="w-4 h-4" />
            <span>Logout</span>
          </button>
        </div>
      </div>

      {!isCloudVerifiedAdmin && (
        <div className="mt-4 p-3.5 rounded-xl bg-[#FFFBEB] border border-[#F3DC96] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs sm:text-sm text-[#7C560A]">
          <span>
            Signed in via <strong>Me &gt; Sign In</strong>. Connect your Google account ({ADMIN_EMAIL}) once to sync product, category, order, and setting updates live across all customers&apos; devices.
          </span>
          <button
            type="button"
            disabled={authLoading}
            onClick={handleGoogleSignIn}
            className="px-3.5 py-1.5 rounded-lg bg-[#5B21B6] text-white text-xs font-semibold hover:bg-[#4C1D95] shrink-0 cursor-pointer"
          >
            Connect Google
          </button>
        </div>
      )}

      {/* 5 Admin Tabs */}
      <div className="mt-6 flex items-center gap-1.5 p-1.5 bg-[#F4EFF8] border border-[#E2D6EE] rounded-xl overflow-x-auto">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === tab.id
                ? 'bg-[#5B21B6] text-white shadow-xs'
                : 'text-[#57486B] hover:text-[#1E122B] hover:bg-white/70'
            }`}
          >
            {tab.icon}
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {/* ================= TAB 1: DASHBOARD ================= */}
      {activeTab === 'dashboard' && (
        <div className="pt-8 space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-[#E8DFF0] rounded-xl p-5 space-y-1">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#6B5B7E]">
                Total Orders
              </p>
              <p className="font-display text-3xl font-bold text-[#1E122B] tabular-nums">
                {stats.totalOrders}
              </p>
            </div>

            <div className="bg-white border border-[#E8DFF0] rounded-xl p-5 space-y-1">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#6B5B7E]">
                Total Sales
              </p>
              <p className="font-display text-2xl sm:text-3xl font-bold text-[#5B21B6] tabular-nums">
                {formatNaira(stats.totalSalesNgn)}
              </p>
            </div>

            <div className="bg-white border border-[#E8DFF0] rounded-xl p-5 space-y-1">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#6B5B7E]">
                Pending Receipts
              </p>
              <p className="font-display text-3xl font-bold text-[#9A6E15] tabular-nums">
                {stats.pendingReceipts}
              </p>
            </div>

            <div className="bg-white border border-[#E8DFF0] rounded-xl p-5 space-y-1">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#6B5B7E]">
                Total Products
              </p>
              <p className="font-display text-3xl font-bold text-[#15803D] tabular-nums">
                {stats.totalProducts}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <button
              type="button"
              onClick={() => {
                setActiveTab('products');
                openCreateModal();
              }}
              className="p-5 bg-white border border-[#E8DFF0] rounded-xl text-left hover:border-[#5B21B6] transition-colors cursor-pointer"
            >
              <Plus className="w-5 h-5 text-[#5B21B6] mb-2" />
              <h3 className="font-semibold text-[#1E122B]">Add New Product</h3>
              <p className="text-xs text-[#57486B] mt-1">
                Upload a photo, set Naira price &amp; optional old price.
              </p>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('orders')}
              className="p-5 bg-white border border-[#E8DFF0] rounded-xl text-left hover:border-[#5B21B6] transition-colors cursor-pointer"
            >
              <Package className="w-5 h-5 text-[#9A6E15] mb-2" />
              <h3 className="font-semibold text-[#1E122B]">
                Review Receipts ({stats.pendingReceipts} Pending)
              </h3>
              <p className="text-xs text-[#57486B] mt-1">
                View, download, confirm or reject customer transfer receipts.
              </p>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('settings')}
              className="p-5 bg-white border border-[#E8DFF0] rounded-xl text-left hover:border-[#5B21B6] transition-colors cursor-pointer"
            >
              <SettingsIcon className="w-5 h-5 text-[#5B21B6] mb-2" />
              <h3 className="font-semibold text-[#1E122B]">
                Edit Delivery Fees &amp; Shop Info
              </h3>
              <p className="text-xs text-[#57486B] mt-1">
                Update Moniepoint details, phones, address &amp; state fees.
              </p>
            </button>
          </div>
        </div>
      )}

      {/* ================= TAB 2: PRODUCTS ================= */}
      {activeTab === 'products' && (
        <div className="pt-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-xl font-semibold text-[#1E122B]">
                Products ({activeProducts.length})
              </h2>
              <p className="text-sm text-[#57486B]">
                Add new products, upload photos, update Naira prices &amp; old prices, change categories, or delete products.
              </p>
            </div>

            <button
              type="button"
              onClick={openCreateModal}
              className="h-11 px-5 bg-[#5B21B6] text-white text-sm font-semibold rounded-lg hover:bg-[#4C1D95] inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Add New Product</span>
            </button>
          </div>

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
                  <tr className="border-b border-[#E8DFF0] bg-[#FAF8FB] text-xs uppercase tracking-wider text-[#6B5B7E]">
                    <th className="py-3.5 px-4 font-semibold">Product</th>
                    <th className="py-3.5 px-4 font-semibold">Category</th>
                    <th className="py-3.5 px-4 font-semibold">Price (₦)</th>
                    <th className="py-3.5 px-4 font-semibold">Stock</th>
                    <th className="py-3.5 px-4 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8DFF0] text-sm">
                  {activeProducts.map((product) => (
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
                          <div className="text-[11px] text-[#6B5B7E]">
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
                        <span
                          className={`text-xs font-medium ${
                            product.inStock ? 'text-[#15803D]' : 'text-[#842029]'
                          }`}
                        >
                          {product.inStock ? 'In Stock' : 'Out of Stock'}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        {confirmDeleteId === product.id ? (
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => void handleDeleteProduct(product.id)}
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
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ================= TAB 3: ORDERS ================= */}
      {activeTab === 'orders' && (
        <div className="pt-8 space-y-6">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-xl font-semibold text-[#1E122B]">
                Customer Orders (Nationwide)
              </h2>
              <p className="text-sm text-[#57486B]">
                View or download bank transfer receipts and confirm or reject orders.
              </p>
            </div>
            <button
              type="button"
              disabled={ordersLoading}
              onClick={() => void loadOrders()}
              className="h-10 px-4 border border-[#D4C3E8] bg-white text-[#1E122B] text-xs sm:text-sm font-medium rounded-lg hover:bg-[#F4EFF8] inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <RefreshCw
                className={`w-4 h-4 ${ordersLoading ? 'animate-spin' : ''}`}
              />
              <span>Refresh Orders</span>
            </button>
          </div>

          {ordersError && (
            <div
              role="alert"
              className="p-3.5 rounded-lg bg-[#FDF2F4] border border-[#F5C2C7] text-sm text-[#842029]"
            >
              {ordersError}
            </div>
          )}

          {ordersLoading ? (
            <div className="bg-white border border-[#E8DFF0] rounded-xl p-10 text-center text-sm text-[#57486B]">
              Loading customer orders...
            </div>
          ) : orders.length === 0 ? (
            <div className="bg-white border border-[#E8DFF0] rounded-xl p-10 text-center">
              <p className="font-display text-lg font-semibold text-[#1E122B] mb-1">
                No orders yet
              </p>
              <p className="text-sm text-[#57486B]">
                Orders placed through Checkout &amp; Payment will appear here.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {orders.map((order) => (
                <div
                  key={order.id}
                  className="bg-white border border-[#E8DFF0] rounded-xl p-5 sm:p-6 space-y-4"
                >
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-[#E8DFF0]">
                    <div>
                      <div className="flex flex-wrap items-center gap-2.5 text-xs text-[#6B5B7E]">
                        <span className="font-bold text-[#5B21B6] tabular-nums">
                          {order.orderNumber}
                        </span>
                        {order.createdAt && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{order.createdAt.toLocaleString('en-NG')}</span>
                          </>
                        )}
                        <span
                          className={`px-2.5 py-0.5 rounded-full font-semibold ${
                            order.status === 'Confirmed - Preparing for Delivery' ||
                            order.status === 'delivered'
                              ? 'bg-[#ECFDF5] text-[#15803D]'
                              : order.status === 'Payment Not Confirmed' ||
                                order.status === 'cancelled'
                              ? 'bg-[#FDF2F4] text-[#842029]'
                              : 'bg-[#FFFBEB] text-[#7C560A]'
                          }`}
                        >
                          {order.status}
                        </span>
                      </div>
                      <h3 className="text-base font-semibold text-[#1E122B] mt-1">
                        {order.customerName}{' '}
                        <span className="text-sm font-normal text-[#57486B] tabular-nums">
                          ({order.customerPhone})
                        </span>
                      </h3>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={updatingOrderId === order.id}
                        onClick={() =>
                          void handleOrderStatusChange(
                            order.id,
                            'Confirmed - Preparing for Delivery'
                          )
                        }
                        className="h-9 px-3 rounded-lg bg-[#15803D] text-white text-xs font-semibold hover:bg-[#166534] disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Confirm Order</span>
                      </button>

                      <button
                        type="button"
                        disabled={updatingOrderId === order.id}
                        onClick={() =>
                          void handleOrderStatusChange(
                            order.id,
                            'Payment Not Confirmed'
                          )
                        }
                        className="h-9 px-3 rounded-lg border border-[#F5C2C7] bg-[#FDF2F4] text-[#842029] text-xs font-semibold hover:bg-[#FADBD8] disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Reject Order</span>
                      </button>

                      <select
                        aria-label={`Update status for ${order.orderNumber}`}
                        disabled={updatingOrderId === order.id}
                        value={order.status}
                        onChange={(e) =>
                          void handleOrderStatusChange(
                            order.id,
                            e.target.value as OrderStatus
                          )
                        }
                        className="h-9 px-3 text-xs font-semibold bg-[#FAF8FB] border border-[#D4C3E8] rounded-lg text-[#1E122B] focus:outline-none focus:border-[#5B21B6]"
                      >
                        {ORDER_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 text-sm">
                    <div className="space-y-1.5">
                      <p className="text-xs font-semibold uppercase tracking-wider text-[#6B5B7E]">
                        Delivery Details
                      </p>
                      <p className="font-medium text-[#1E122B]">
                        State: {order.state}
                      </p>
                      <p className="text-xs font-medium text-[#5B21B6]">
                        {order.deliveryLocation}
                      </p>
                      <p className="text-[#57486B]">{order.deliveryAddress}</p>
                      {order.deliveryNote && (
                        <p className="text-xs text-[#7C560A]">
                          Note: {order.deliveryNote}
                        </p>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <p className="text-xs font-semibold uppercase tracking-wider text-[#6B5B7E]">
                        Items Ordered
                      </p>
                      <ul className="space-y-1 text-[#1E122B]">
                        {order.items.map((item, idx) => (
                          <li
                            key={`${order.id}-${idx}`}
                            className="flex justify-between gap-2 text-sm"
                          >
                            <span className="truncate">
                              {item.name} × {item.quantity}
                            </span>
                            <span className="tabular-nums font-medium shrink-0">
                              {formatNaira(item.priceNgn * item.quantity)}
                            </span>
                          </li>
                        ))}
                      </ul>
                      <div className="pt-2 border-t border-[#E8DFF0] flex justify-between font-bold text-[#1E122B]">
                        <span>
                          Total (Delivery:{' '}
                          {order.deliveryFeeNgn === 0
                            ? 'FREE'
                            : formatNaira(order.deliveryFeeNgn)}
                          )
                        </span>
                        <span className="tabular-nums text-[#5B21B6]">
                          {formatNaira(order.totalNgn)}
                        </span>
                      </div>
                    </div>

                    <div className="space-y-2.5">
                      <p className="text-xs font-semibold uppercase tracking-wider text-[#6B5B7E]">
                        Payment Receipt
                      </p>
                      {order.receiptDataUrl ? (
                        <div className="p-3 rounded-xl bg-[#FAF8FB] border border-[#E8DFF0] space-y-3">
                          <div className="flex items-center gap-3">
                            {order.receiptDataUrl.startsWith('data:image/') ? (
                              <button
                                type="button"
                                onClick={() => setPreviewReceiptOrder(order)}
                                className="w-16 h-16 rounded-lg overflow-hidden border border-[#D4C3E8] bg-white shrink-0 cursor-pointer"
                                aria-label={`Preview receipt for ${order.orderNumber}`}
                              >
                                <img
                                  src={order.receiptDataUrl}
                                  alt={`Receipt for ${order.orderNumber}`}
                                  className="w-full h-full object-cover"
                                />
                              </button>
                            ) : (
                              <div className="w-16 h-16 rounded-lg border border-[#D4C3E8] bg-white text-[#5B21B6] flex flex-col items-center justify-center shrink-0">
                                <FileText className="w-6 h-6" />
                                <span className="text-[10px] font-bold mt-0.5">
                                  PDF
                                </span>
                              </div>
                            )}
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-semibold text-[#1E122B] truncate">
                                {order.receiptFileName || `${order.orderNumber}-receipt`}
                              </p>
                              <p className="text-[11px] text-[#15803D] font-medium mt-0.5">
                                Customer ticked transfer sent
                              </p>
                            </div>
                          </div>

                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => setPreviewReceiptOrder(order)}
                              className="flex-1 h-9 px-3 rounded-lg border border-[#5B21B6] text-[#5B21B6] bg-white hover:bg-[#F4EFF8] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>View Receipt</span>
                            </button>
                            <a
                              href={order.receiptDataUrl}
                              download={
                                order.receiptFileName || `${order.orderNumber}-receipt`
                              }
                              className="flex-1 h-9 px-3 rounded-lg bg-[#5B21B6] text-white hover:bg-[#4C1D95] text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>Download Receipt</span>
                            </a>
                          </div>
                        </div>
                      ) : (
                        <p className="text-xs text-[#6B5B7E] italic">
                          No receipt attached
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ================= TAB 4: CATEGORIES ================= */}
      {activeTab === 'categories' && (
        <div className="pt-8 space-y-6">
          <div>
            <h2 className="font-display text-xl font-semibold text-[#1E122B]">
              Manage Categories &amp; Product Placement
            </h2>
            <p className="text-sm text-[#57486B]">
              Add new categories, rename or delete existing categories, and move products between categories.
            </p>
          </div>

          {categoryError && (
            <div
              role="alert"
              className="p-3.5 rounded-lg bg-[#FDF2F4] border border-[#F5C2C7] text-sm text-[#842029]"
            >
              {categoryError}
            </div>
          )}
          {categoryMsg && (
            <div className="p-3.5 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] text-sm text-[#15803D]">
              {categoryMsg}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Add New Category Card */}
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
                  placeholder="e.g. Baby Care & Toys"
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
                  placeholder="e.g. Diapers, wipes, baby food & clothing"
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

            {/* Move Product to Another Category Card */}
            <div className="bg-white border border-[#E8DFF0] rounded-xl p-6 space-y-4">
              <h3 className="font-display text-lg font-semibold text-[#1E122B]">
                Move Product to Another Category
              </h3>
              <p className="text-xs text-[#57486B]">
                Pick any product and assign it to another category immediately.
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
                disabled={savingCategory || !moveProductId || !moveTargetCategory}
                onClick={() =>
                  void handleMoveProductCategory(moveProductId, moveTargetCategory)
                }
                className="h-11 px-5 bg-[#4C1D95] text-white text-sm font-semibold rounded-lg hover:bg-[#5B21B6] disabled:opacity-60 inline-flex items-center gap-2 cursor-pointer"
              >
                <ArrowRightLeft className="w-4 h-4" />
                <span>Move Product</span>
              </button>
            </div>
          </div>

          {/* Existing Categories List */}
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
                          onChange={(e) => setEditCatSubtitle(e.target.value)}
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
                            onChange={(e) => void handleCategoryImageUpload(e, 'edit')}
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
                            className="h-9 px-4 bg-[#15803D] text-white text-xs font-semibold rounded-lg cursor-pointer"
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
                          <p className="text-[11px] font-medium text-[#5B21B6] mt-0.5">
                            {productCount} {productCount === 1 ? 'product' : 'products'}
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

      {/* ================= TAB 5: SETTINGS ================= */}
      {activeTab === 'settings' && (
        <form onSubmit={handleSaveSettings} className="pt-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-xl font-semibold text-[#1E122B]">
                Store Settings &amp; Nationwide Delivery Fees
              </h2>
              <p className="text-sm text-[#57486B]">
                Changes saved here show immediately across Shop, Contact Us, Footer, and Checkout.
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
            <div className="p-3.5 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] text-sm text-[#15803D]">
              {settingsSavedMsg}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Shop Identity & Contact */}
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
                    setSettingsDraft({ ...settingsDraft, brandName: e.target.value })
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
                    setSettingsDraft({ ...settingsDraft, tagline: e.target.value })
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
                    setSettingsDraft({ ...settingsDraft, address: e.target.value })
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

            {/* Moniepoint Account & Social Links */}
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
                      setSettingsDraft({ ...settingsDraft, bankName: e.target.value })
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
                    setSettingsDraft({ ...settingsDraft, accountName: e.target.value })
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

          {/* Delivery Fees for each State */}
          <div className="bg-white border border-[#E8DFF0] rounded-xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-semibold text-[#1E122B]">
                  Delivery Fees for Each State / Location
                </h3>
                <p className="text-xs text-[#57486B]">
                  Set Naira (₦) delivery fees shown to customers during Checkout &amp; Payment (0 = FREE).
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
                        handleDeliveryZoneField(idx, 'location', e.target.value)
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
                        handleDeliveryZoneField(idx, 'defaultState', e.target.value)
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
                  <label
                    htmlFor="prod-category"
                    className="block text-xs font-semibold text-[#1E122B] mb-1.5"
                  >
                    Category *
                  </label>
                  <select
                    id="prod-category"
                    value={formState.category}
                    onChange={(e) => {
                      const nextCat = e.target.value;
                      setFormState((prev) => ({
                        ...prev,
                        category: nextCat,
                        subCategory: isFashionCategoryName(nextCat)
                          ? prev.subCategory || 'Bags, Shoes & Clothes'
                          : '',
                      }));
                    }}
                    className="w-full h-11 px-3 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg focus:outline-none focus:border-[#5B21B6]"
                  >
                    {categories.map((cat) => (
                      <option key={cat.category} value={cat.category}>
                        {cat.category}
                      </option>
                    ))}
                  </select>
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
                    Old Price (₦) (Optional)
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
                    placeholder="e.g. S, M, L, XL, XXL"
                    className="w-full h-11 px-3.5 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg focus:outline-none focus:border-[#5B21B6]"
                  />
                </div>
              </div>

              {/* Picture Upload + URL / Presets */}
              <div className="space-y-2.5">
                <label className="block text-xs font-semibold text-[#1E122B]">
                  Product Picture (Upload or URL) *
                </label>

                <input
                  ref={productFileRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => void handleProductFileUpload(e)}
                  className="hidden"
                />

                <div className="flex flex-wrap items-center gap-3">
                  {formState.imageUrl && (
                    <img
                      src={formState.imageUrl}
                      alt="Product preview"
                      referrerPolicy="no-referrer"
                      className="w-16 h-16 rounded-lg object-cover border border-[#E2D6EE] bg-[#FAF8FB] shrink-0"
                    />
                  )}
                  <button
                    type="button"
                    disabled={uploadingProductImg}
                    onClick={() => productFileRef.current?.click()}
                    className="h-10 px-4 border-2 border-dashed border-[#5B21B6] bg-[#F4EFF8] hover:bg-[#EDE4F5] text-[#5B21B6] text-xs sm:text-sm font-semibold rounded-lg inline-flex items-center gap-2 cursor-pointer"
                  >
                    <Upload className="w-4 h-4" />
                    <span>
                      {uploadingProductImg
                        ? 'Uploading...'
                        : 'Upload Picture from Device'}
                    </span>
                  </button>
                </div>

                <input
                  id="prod-image"
                  type="text"
                  required
                  value={
                    formState.imageUrl.startsWith('data:')
                      ? ''
                      : formState.imageUrl
                  }
                  onChange={(e) =>
                    setFormState({ ...formState, imageUrl: e.target.value })
                  }
                  placeholder={
                    formState.imageUrl.startsWith('data:')
                      ? 'Uploaded image ready (or paste an image URL to replace)'
                      : 'Or paste image URL (https://...)'
                  }
                  className="w-full h-10 px-3.5 text-xs bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg focus:outline-none focus:border-[#5B21B6]"
                />

                <div className="grid grid-cols-5 sm:grid-cols-6 gap-2">
                  {BOUTIQUE_GALLERY_PRESETS.slice(0, 12).map((preset) => (
                    <button
                      key={preset.url}
                      type="button"
                      onClick={() =>
                        setFormState({ ...formState, imageUrl: preset.url })
                      }
                      title={preset.label}
                      className={`relative aspect-square rounded-lg overflow-hidden border-2 cursor-pointer ${
                        formState.imageUrl === preset.url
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
                    Stock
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
                  disabled={savingProduct || uploadingProductImg}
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

      {/* ================= VIEW RECEIPT MODAL ================= */}
      {previewReceiptOrder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1E122B]/70 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="receipt-modal-title"
        >
          <div className="w-full max-w-2xl bg-white border border-[#E8DFF0] rounded-2xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-5 py-4 border-b border-[#E8DFF0] flex items-center justify-between gap-3">
              <div>
                <h2
                  id="receipt-modal-title"
                  className="font-display text-lg font-semibold text-[#1E122B]"
                >
                  Payment Receipt · {previewReceiptOrder.orderNumber}
                </h2>
                <p className="text-xs text-[#57486B]">
                  {previewReceiptOrder.customerName} ·{' '}
                  {formatNaira(previewReceiptOrder.totalNgn)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewReceiptOrder(null)}
                className="w-9 h-9 rounded-lg border border-[#E8DFF0] inline-flex items-center justify-center cursor-pointer"
                aria-label="Close receipt preview"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-auto p-4 bg-[#FAF8FB] flex items-center justify-center min-h-[280px]">
              {previewReceiptOrder.receiptDataUrl.startsWith('data:image/') ? (
                <img
                  src={previewReceiptOrder.receiptDataUrl}
                  alt={`Payment receipt for ${previewReceiptOrder.orderNumber}`}
                  className="max-w-full max-h-[65vh] object-contain rounded-lg border border-[#E8DFF0] bg-white"
                />
              ) : (
                <iframe
                  src={previewReceiptOrder.receiptDataUrl}
                  title={`Payment receipt PDF for ${previewReceiptOrder.orderNumber}`}
                  className="w-full h-[60vh] rounded-lg border border-[#E8DFF0] bg-white"
                />
              )}
            </div>

            <div className="px-5 py-3.5 border-t border-[#E8DFF0] bg-white flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={updatingOrderId === previewReceiptOrder.id}
                  onClick={() => {
                    void handleOrderStatusChange(
                      previewReceiptOrder.id,
                      'Confirmed - Preparing for Delivery'
                    );
                    setPreviewReceiptOrder(null);
                  }}
                  className="h-9 px-3.5 rounded-lg bg-[#15803D] text-white text-xs font-semibold hover:bg-[#166534] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Confirm Order</span>
                </button>
                <button
                  type="button"
                  disabled={updatingOrderId === previewReceiptOrder.id}
                  onClick={() => {
                    void handleOrderStatusChange(
                      previewReceiptOrder.id,
                      'Payment Not Confirmed'
                    );
                    setPreviewReceiptOrder(null);
                  }}
                  className="h-9 px-3.5 rounded-lg border border-[#F5C2C7] bg-[#FDF2F4] text-[#842029] text-xs font-semibold hover:bg-[#FADBD8] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  <span>Reject Order</span>
                </button>
              </div>

              <a
                href={previewReceiptOrder.receiptDataUrl}
                download={
                  previewReceiptOrder.receiptFileName ||
                  `${previewReceiptOrder.orderNumber}-receipt`
                }
                className="h-9 px-4 rounded-lg bg-[#5B21B6] text-white text-xs font-semibold hover:bg-[#4C1D95] inline-flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download Receipt</span>
              </a>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
