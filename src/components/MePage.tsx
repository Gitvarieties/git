import React, { useEffect, useState } from 'react';
import {
  Check,
  Heart,
  LogOut,
  MapPin,
  Package,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  User as UserIcon,
} from 'lucide-react';
import { formatNaira } from '../data/initialProducts';
import {
  fetchUserOrders,
  fetchUserProfile,
  saveUserProfile,
  signOutAdmin,
  type StoreUser,
} from '../lib/storeService';
import {
  DEFAULT_STORE_SETTINGS,
  normalizeOrderPipelineStage,
  type Order,
  type Product,
  type SavedItem,
  type StoreSettings,
  type UserProfile,
} from '../types';
import { WhatsAppIcon } from './SocialIcons';

interface MePageProps {
  user: StoreUser | null;
  authReady: boolean;
  isGuest: boolean;
  isAdmin?: boolean;
  newOrdersCount?: number;
  onOpenAdminDashboard?: () => void;
  onNavigateToSignIn: () => void;
  onNavigateToSignUp: () => void;
  onLoggedOut: () => void;
  savedItems: SavedItem[];
  onRemoveSavedItem: (productId: string) => void;
  allProducts: Product[];
  onAddToCart: (product: Product) => void;
  onShopNow: () => void;
  storeSettings?: StoreSettings;
}

type MeTab = 'profile' | 'orders' | 'saved';

function OrderStatusTimeline({ status }: { status: Order['status'] }) {
  const stage = normalizeOrderPipelineStage(status);

  if (stage === 'Cancelled') {
    return (
      <div className="rounded-xl bg-[#FDF2F4] border border-[#FECACA] px-3.5 py-2.5 text-xs font-medium text-[#842029]">
        Order Cancelled / Payment Not Confirmed
      </div>
    );
  }

  const fulfillmentLabel =
    stage === 'Ready for Pickup'
      ? 'Ready for Pickup'
      : stage === 'Shipped' || stage === 'Delivered'
      ? 'Shipped'
      : 'Shipped / Ready for Pickup';

  const steps: { key: string; label: string }[] = [
    { key: 'Awaiting Verification', label: 'Awaiting Verification' },
    { key: 'Paid', label: 'Paid' },
    { key: 'Processing', label: 'Processing' },
    { key: 'Fulfillment', label: fulfillmentLabel },
    { key: 'Delivered', label: 'Delivered' },
  ];

  const activeIdx =
    stage === 'Awaiting Verification'
      ? 0
      : stage === 'Paid'
      ? 1
      : stage === 'Processing'
      ? 2
      : stage === 'Shipped' || stage === 'Ready for Pickup'
      ? 3
      : 4;

  return (
    <div
      className="rounded-xl bg-[#FAF8FB] border border-[#E8DFF0] px-3 py-3"
      aria-label={`Order status timeline: ${stage}`}
    >
      <div className="grid grid-cols-5 gap-1.5 items-start">
        {steps.map((step, idx) => {
          const isCompleted =
            idx < activeIdx || (stage === 'Delivered' && idx === activeIdx);
          const isCurrent = idx === activeIdx && stage !== 'Delivered';

          return (
            <div
              key={step.key}
              className="flex flex-col items-center text-center relative"
            >
              <div
                className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold border ${
                  isCompleted
                    ? 'bg-[#0F766E] border-[#0F766E] text-white'
                    : isCurrent
                    ? 'bg-[#5B21B6] border-[#5B21B6] text-white ring-2 ring-[#DDD6FE]'
                    : 'bg-white border-[#D4C3E8] text-[#6B5B7E]'
                }`}
              >
                {isCompleted ? <Check className="w-3.5 h-3.5" /> : idx + 1}
              </div>
              <span
                className={`mt-1.5 text-[10px] sm:text-[11px] leading-tight font-semibold ${
                  isCompleted
                    ? 'text-[#0F766E]'
                    : isCurrent
                    ? 'text-[#5B21B6]'
                    : 'text-[#6B5B7E]'
                }`}
              >
                {step.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function MePage({
  user,
  authReady,
  isGuest,
  isAdmin = false,
  newOrdersCount = 0,
  onOpenAdminDashboard,
  onNavigateToSignIn,
  onNavigateToSignUp,
  onLoggedOut,
  savedItems,
  onRemoveSavedItem,
  allProducts,
  onAddToCart,
  onShopNow,
  storeSettings = DEFAULT_STORE_SETTINGS,
}: MePageProps) {
  const [activeTab, setActiveTab] = useState<MeTab>('profile');
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [profileName, setProfileName] = useState('');
  const [profilePhone, setProfilePhone] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileSavedMsg, setProfileSavedMsg] = useState(false);

  const [orders, setOrders] = useState<Order[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);

  useEffect(() => {
    if (!user) {
      setProfile(null);
      setOrders([]);
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const p = await fetchUserProfile(user);
        if (!cancelled) {
          setProfile(p);
          setProfileName(p.name);
          setProfilePhone(p.phone);
        }
      } catch {
        if (!cancelled) {
          setProfile({
            uid: user.uid,
            name: user.displayName || 'Valued Customer',
            phone: '',
            email: user.email || '',
          });
          setProfileName(user.displayName || 'Valued Customer');
          setProfilePhone('');
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user]);

  useEffect(() => {
    if (!user || activeTab !== 'orders') return;
    let cancelled = false;

    const loadOrders = async (showSpinner: boolean) => {
      if (showSpinner) setOrdersLoading(true);
      try {
        const list = await fetchUserOrders(
          user.uid,
          user.email,
          profile?.phone
        );
        if (!cancelled) setOrders(list);
      } catch {
        if (!cancelled && showSpinner) setOrders([]);
      } finally {
        if (!cancelled && showSpinner) setOrdersLoading(false);
      }
    };

    void loadOrders(true);

    const handleFocus = () => {
      void loadOrders(false);
    };
    window.addEventListener('focus', handleFocus);

    return () => {
      cancelled = true;
      window.removeEventListener('focus', handleFocus);
    };
  }, [user, activeTab, profile?.phone]);

  const handleLogOut = async () => {
    await signOutAdmin();
    onLoggedOut();
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setProfileSaving(true);
    setProfileSavedMsg(false);
    try {
      const updated = await saveUserProfile({
        uid: user.uid,
        name: profileName,
        phone: profilePhone,
        email: profile?.email || user.email || '',
      });
      setProfile(updated);
      setProfileSavedMsg(true);
      window.setTimeout(() => setProfileSavedMsg(false), 2000);
    } finally {
      setProfileSaving(false);
    }
  };

  const handleAddSavedToCart = (saved: SavedItem) => {
    const matched = allProducts.find((p) => p.id === saved.productId);
    if (matched) {
      onAddToCart(matched);
    } else {
      onAddToCart({
        id: saved.productId,
        name: saved.name,
        category: saved.category,
        priceNgn: saved.priceNgn,
        description: 'Saved Git Varieties and Essentials Store selection',
        imageUrl: saved.imageUrl,
        inStock: true,
        featured: false,
      });
    }
  };

  if (!authReady) {
    return (
      <section className="max-w-3xl mx-auto px-4 py-16 text-center text-sm text-[#57486B]">
        Loading your account...
      </section>
    );
  }

  // NOT LOGGED IN & NOT IN GUEST MODE -> Prompt Clean Entry to /signin or /signup
  if (!user && !isGuest) {
    return (
      <section className="max-w-md mx-auto px-4 py-14">
        <div className="bg-white border border-[#E8DFF0] rounded-2xl p-6 sm:p-8 text-center shadow-sm space-y-4">
          <div className="w-12 h-12 rounded-xl bg-[#F4EFF8] text-[#5B21B6] flex items-center justify-center mx-auto">
            <UserIcon className="w-5 h-5" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-semibold text-[#1E122B]">
              My Account
            </h1>
            <p className="text-sm text-[#57486B] mt-1">
              Sign in or create an account to view your orders, wishlist, and profile on any device.
            </p>
          </div>
          <div className="flex flex-col gap-2.5 pt-2">
            <button
              type="button"
              onClick={onNavigateToSignIn}
              className="w-full h-11 px-4 bg-[#5B21B6] text-white text-sm font-semibold rounded-lg hover:bg-[#4C1D95] transition-colors cursor-pointer"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={onNavigateToSignUp}
              className="w-full h-11 px-4 border border-[#5B21B6] text-[#5B21B6] bg-white text-sm font-semibold rounded-lg hover:bg-[#F4EFF8] transition-colors cursor-pointer"
            >
              Create Account
            </button>
          </div>
        </div>
      </section>
    );
  }

  // GUEST MODE VIEW
  if (!user && isGuest) {
    return (
      <section className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="bg-white border border-[#E8DFF0] rounded-2xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
          <div>
            <p className="text-xs uppercase tracking-[0.16em] text-[#9A6E15] font-semibold">
              Guest Shopper
            </p>
            <h1 className="font-display text-2xl font-semibold text-[#1E122B]">
              Welcome, Guest
            </h1>
            <p className="text-sm text-[#57486B] mt-1">
              Sign in or create an account anytime to save your profile and view orders across devices.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onNavigateToSignIn}
              className="h-10 px-5 bg-[#5B21B6] text-white text-sm font-semibold rounded-lg hover:bg-[#4C1D95] transition-colors cursor-pointer whitespace-nowrap"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={onNavigateToSignUp}
              className="h-10 px-4 border border-[#5B21B6] text-[#5B21B6] bg-white text-sm font-semibold rounded-lg hover:bg-[#F4EFF8] transition-colors cursor-pointer whitespace-nowrap"
            >
              Create Account
            </button>
          </div>
        </div>

        <div className="bg-white border border-[#E8DFF0] rounded-2xl p-6 sm:p-8">
          <div className="flex items-center justify-between mb-5">
            <h2 className="font-display text-xl font-semibold text-[#1E122B]">
              Saved Items ({savedItems.length})
            </h2>
            <button
              type="button"
              onClick={onShopNow}
              className="text-sm font-semibold text-[#5B21B6] hover:underline cursor-pointer"
            >
              Browse Store
            </button>
          </div>

          {savedItems.length === 0 ? (
            <p className="text-sm text-[#57486B] py-6 text-center">
              Tap the heart icon on any product to save it here.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {savedItems.map((item) => (
                <div
                  key={item.productId}
                  className="flex items-center gap-3.5 p-3 border border-[#E8DFF0] rounded-xl"
                >
                  <img
                    src={item.imageUrl}
                    alt={item.name}
                    referrerPolicy="no-referrer"
                    className="w-16 h-16 rounded-lg object-cover bg-[#F4EFF8] shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <p className="text-xs text-[#6B5B7E]">{item.category}</p>
                    <h3 className="text-sm font-semibold text-[#1E122B] truncate">
                      {item.name}
                    </h3>
                    <p className="text-sm font-bold text-[#5B21B6] tabular-nums">
                      {formatNaira(item.priceNgn)}
                    </p>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleAddSavedToCart(item)}
                      className="p-2 rounded-lg bg-[#5B21B6] text-white hover:bg-[#4C1D95] cursor-pointer"
                      aria-label={`Add ${item.name} to cart`}
                    >
                      <ShoppingBag className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveSavedItem(item.productId)}
                      className="p-2 rounded-lg border border-[#E8DFF0] text-[#842029] hover:bg-[#FDF2F4] cursor-pointer"
                      aria-label={`Remove ${item.name}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    );
  }

  const displayName =
    profile?.name || user?.displayName || 'Valued Customer';
  const displayEmail = profile?.email || user?.email || '';

  // LOGGED-IN USER VIEW -> Welcome [Name], Profile, My Orders, Wishlist, Log Out
  return (
    <section className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      {/* Account Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[#E8DFF0]">
        <div>
          <p className="text-xs uppercase tracking-[0.16em] text-[#9A6E15] font-semibold">
            My Account
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#1E122B]">
            Welcome {displayName}
          </h1>
          <p className="text-sm text-[#57486B]">{displayEmail}</p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {isAdmin && onOpenAdminDashboard && (
            <button
              type="button"
              onClick={onOpenAdminDashboard}
              className="h-10 px-4 bg-[#5B21B6] text-white text-xs sm:text-sm font-semibold rounded-lg hover:bg-[#4C1D95] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shadow-xs border border-[#C9972C]/60"
            >
              <ShieldCheck className="w-4 h-4 text-[#FCD34D]" />
              <span>Admin Dashboard</span>
              {newOrdersCount > 0 && (
                <span className="ml-1 px-1.5 py-0.5 text-[11px] font-bold rounded-full bg-[#DC2626] text-white tabular-nums">
                  {newOrdersCount}
                </span>
              )}
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleLogOut()}
            className="h-10 px-4 border border-[#D4C3E8] text-[#1E122B] text-xs sm:text-sm font-semibold rounded-lg hover:bg-[#F4EFF8] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <LogOut className="w-4 h-4" />
            <span>Log Out</span>
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="pt-6 pb-8">
        <div className="inline-flex flex-wrap items-center gap-1.5 p-1.5 bg-[#F4EFF8] border border-[#E2D6EE] rounded-xl mb-6">
          <button
            type="button"
            onClick={() => setActiveTab('profile')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
              activeTab === 'profile'
                ? 'bg-white text-[#5B21B6] shadow-xs'
                : 'text-[#57486B] hover:text-[#1E122B]'
            }`}
          >
            <UserIcon className="w-4 h-4" />
            <span>Profile</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('orders')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
              activeTab === 'orders'
                ? 'bg-white text-[#5B21B6] shadow-xs'
                : 'text-[#57486B] hover:text-[#1E122B]'
            }`}
          >
            <Package className="w-4 h-4" />
            <span>My Orders</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('saved')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
              activeTab === 'saved'
                ? 'bg-white text-[#5B21B6] shadow-xs'
                : 'text-[#57486B] hover:text-[#1E122B]'
            }`}
          >
            <Heart className="w-4 h-4" />
            <span>Wishlist ({savedItems.length})</span>
          </button>
        </div>

        {/* PROFILE */}
        {activeTab === 'profile' && (
          <div className="bg-white border border-[#E8DFF0] rounded-2xl p-6 sm:p-8 max-w-xl">
            <h2 className="font-display text-xl font-semibold text-[#1E122B] mb-4">
              Profile
            </h2>
            <form onSubmit={handleSaveProfile} className="space-y-4">
              <div>
                <label
                  htmlFor="profile-name"
                  className="block text-xs font-semibold text-[#1E122B] mb-1.5"
                >
                  Full Name
                </label>
                <input
                  id="profile-name"
                  type="text"
                  required
                  maxLength={100}
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                  className="w-full h-11 px-3.5 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg focus:outline-none focus:border-[#5B21B6]"
                />
              </div>

              <div>
                <label
                  htmlFor="profile-phone"
                  className="block text-xs font-semibold text-[#1E122B] mb-1.5"
                >
                  Phone Number
                </label>
                <input
                  id="profile-phone"
                  type="tel"
                  maxLength={24}
                  value={profilePhone}
                  onChange={(e) => setProfilePhone(e.target.value)}
                  placeholder="e.g. 09164030736"
                  className="w-full h-11 px-3.5 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg focus:outline-none focus:border-[#5B21B6]"
                />
              </div>

              <div>
                <label
                  htmlFor="profile-email"
                  className="block text-xs font-semibold text-[#1E122B] mb-1.5"
                >
                  Email Address
                </label>
                <input
                  id="profile-email"
                  type="email"
                  disabled
                  value={displayEmail}
                  className="w-full h-11 px-3.5 text-sm bg-[#F4EFF8] border border-[#E2D6EE] rounded-lg text-[#57486B]"
                />
              </div>

              <button
                type="submit"
                disabled={profileSaving}
                className="h-10 px-5 bg-[#5B21B6] text-white text-sm font-semibold rounded-lg hover:bg-[#4C1D95] inline-flex items-center gap-2 transition-colors cursor-pointer"
              >
                {profileSavedMsg ? (
                  <>
                    <Check className="w-4 h-4" />
                    <span>Profile Saved</span>
                  </>
                ) : (
                  <span>{profileSaving ? 'Saving...' : 'Save Profile'}</span>
                )}
              </button>
            </form>
          </div>
        )}

        {/* MY ORDERS */}
        {activeTab === 'orders' && (
          <div className="space-y-4">
            {ordersLoading ? (
              <div className="bg-white border border-[#E8DFF0] rounded-2xl p-8 text-center text-sm text-[#57486B]">
                Loading your orders...
              </div>
            ) : orders.length === 0 ? (
              <div className="bg-white border border-[#E8DFF0] rounded-2xl p-10 text-center">
                <h2 className="font-display text-lg font-semibold text-[#1E122B] mb-1">
                  No orders yet
                </h2>
                <p className="text-sm text-[#57486B] mb-5">
                  Orders you place while signed in will appear here on any device.
                </p>
                <button
                  type="button"
                  onClick={onShopNow}
                  className="px-5 py-2.5 bg-[#5B21B6] text-white text-sm font-semibold rounded-lg hover:bg-[#4C1D95] cursor-pointer"
                >
                  Shop Collection
                </button>
              </div>
            ) : (
              orders.map((order) => {
                const stage = normalizeOrderPipelineStage(order.status);
                return (
                  <div
                    key={order.id}
                    className="bg-white border border-[#E8DFF0] rounded-2xl p-5 sm:p-6 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E8DFF0]">
                      <div>
                        <span className="text-sm font-bold text-[#5B21B6] tabular-nums">
                          {order.orderNumber}
                        </span>
                        {order.createdAt && (
                          <span className="text-xs text-[#6B5B7E] ml-2">
                            {order.createdAt.toLocaleDateString('en-NG')}
                          </span>
                        )}
                      </div>
                      <span
                        className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                          stage === 'Delivered'
                            ? 'bg-[#ECFDF5] text-[#0F766E]'
                            : stage === 'Cancelled'
                            ? 'bg-[#FDF2F4] text-[#842029]'
                            : stage === 'Paid' ||
                              stage === 'Processing' ||
                              stage === 'Shipped' ||
                              stage === 'Ready for Pickup'
                            ? 'bg-[#F4EFF8] text-[#5B21B6]'
                            : 'bg-[#FFFBEB] text-[#7C560A]'
                        }`}
                      >
                        Status: {stage}
                      </span>
                    </div>

                    <OrderStatusTimeline status={order.status} />

                    <div className="space-y-1 text-sm">
                      {order.items.map((item, idx) => {
                        const unitPrice = item.price ?? item.priceNgn ?? 0;
                        const variantParts = [
                          item.size ? `Size: ${item.size}` : null,
                          item.color ? `Color: ${item.color}` : null,
                        ].filter(Boolean);
                        return (
                          <div
                            key={idx}
                            className="flex justify-between gap-2"
                          >
                            <span className="text-[#1E122B]">
                              {item.name} × {item.quantity}
                              {variantParts.length > 0 && (
                                <span className="text-xs text-[#6B5B7E] ml-1.5">
                                  ({variantParts.join(', ')})
                                </span>
                              )}
                            </span>
                            <span className="tabular-nums font-medium">
                              {formatNaira(unitPrice * item.quantity)}
                            </span>
                          </div>
                        );
                      })}
                    </div>

                    <div className="pt-2 border-t border-[#E8DFF0] flex flex-wrap justify-between gap-2 text-sm">
                      <span className="text-[#57486B]">
                        {order.deliveryLocation} ({order.state})
                      </span>
                      <span className="font-bold text-[#1E122B] tabular-nums">
                        Total: {formatNaira(order.totalNgn)}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* WISHLIST */}
        {activeTab === 'saved' && (
          <div className="bg-white border border-[#E8DFF0] rounded-2xl p-6 sm:p-8">
            {savedItems.length === 0 ? (
              <div className="text-center py-8">
                <h2 className="font-display text-lg font-semibold text-[#1E122B] mb-1">
                  No saved items yet
                </h2>
                <p className="text-sm text-[#57486B] mb-5">
                  Tap the heart icon on any product to save your favorite items here.
                </p>
                <button
                  type="button"
                  onClick={onShopNow}
                  className="px-5 py-2.5 bg-[#5B21B6] text-white text-sm font-semibold rounded-lg hover:bg-[#4C1D95] cursor-pointer"
                >
                  Explore Store
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {savedItems.map((item) => (
                  <div
                    key={item.productId}
                    className="flex items-center gap-3.5 p-3.5 border border-[#E8DFF0] rounded-xl"
                  >
                    <img
                      src={item.imageUrl}
                      alt={item.name}
                      referrerPolicy="no-referrer"
                      className="w-16 h-16 rounded-lg object-cover bg-[#F4EFF8] shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs text-[#6B5B7E]">{item.category}</p>
                      <h3 className="text-sm font-semibold text-[#1E122B] truncate">
                        {item.name}
                      </h3>
                      <p className="text-sm font-bold text-[#5B21B6] tabular-nums">
                        {formatNaira(item.priceNgn)}
                      </p>
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleAddSavedToCart(item)}
                        className="p-2 rounded-lg bg-[#5B21B6] text-white hover:bg-[#4C1D95] cursor-pointer"
                        aria-label={`Add ${item.name} to cart`}
                      >
                        <ShoppingBag className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveSavedItem(item.productId)}
                        className="p-2 rounded-lg border border-[#E8DFF0] text-[#842029] hover:bg-[#FDF2F4] cursor-pointer"
                        aria-label={`Remove ${item.name}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Store Contact Banner on Me Page */}
      <div className="bg-white border border-[#E8DFF0] rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1 text-sm">
          <p className="text-xs uppercase tracking-[0.16em] text-[#9A6E15] font-semibold">
            Need Help With an Order?
          </p>
          <p className="text-[#1E122B] font-medium">
            Call No:{' '}
            {storeSettings.phones.map((phoneNum, i) => (
              <React.Fragment key={`${phoneNum}-${i}`}>
                {i > 0 && ' / '}
                <a
                  href={`tel:${phoneNum}`}
                  className="text-[#5B21B6] font-semibold hover:underline tabular-nums"
                >
                  {phoneNum}
                </a>
              </React.Fragment>
            ))}
          </p>
          <p className="text-xs text-[#57486B] flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-[#9A6E15] shrink-0" />
            <span>{storeSettings.address}</span>
          </p>
        </div>

        <a
          href={storeSettings.whatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="h-10 px-4 rounded-lg bg-[#15803D] text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#166534] transition-colors shrink-0"
        >
          <WhatsAppIcon className="w-4 h-4" />
          <span>WhatsApp {storeSettings.whatsappNumberDisplay}</span>
        </a>
      </div>
    </section>
  );
}
