import React, { useEffect, useState } from 'react';
import { type User } from 'firebase/auth';
import {
  Check,
  Heart,
  LogOut,
  MapPin,
  Package,
  Phone,
  ShoppingBag,
  Trash2,
  User as UserIcon,
} from 'lucide-react';
import { formatNaira } from '../data/initialProducts';
import {
  fetchUserOrders,
  fetchUserProfile,
  saveUserProfile,
  signInAdminWithGoogle,
  signOutAdmin,
} from '../lib/firebase';
import {
  getLocalOrdersForEmail,
  signInLocalAccount,
  signOutLocalAccount,
  signUpLocalAccount,
  updateLocalAccountProfile,
} from '../lib/localAuth';
import {
  DEFAULT_STORE_SETTINGS,
  type LocalAccount,
  type Order,
  type Product,
  type SavedItem,
  type StoreSettings,
  type UserProfile,
} from '../types';
import { WhatsAppIcon } from './SocialIcons';

interface MePageProps {
  user: User | null;
  authReady: boolean;
  localUser: LocalAccount | null;
  onLocalUserChange: (account: LocalAccount | null) => void;
  isGuest: boolean;
  onContinueAsGuest: () => void;
  onExitGuest: () => void;
  savedItems: SavedItem[];
  onRemoveSavedItem: (productId: string) => void;
  allProducts: Product[];
  onAddToCart: (product: Product) => void;
  onShopNow: () => void;
  storeSettings?: StoreSettings;
}

type MeTab = 'profile' | 'orders' | 'saved';

export function MePage({
  user,
  authReady,
  localUser,
  onLocalUserChange,
  isGuest,
  onContinueAsGuest,
  onExitGuest,
  savedItems,
  onRemoveSavedItem,
  allProducts,
  onAddToCart,
  onShopNow,
  storeSettings = DEFAULT_STORE_SETTINGS,
}: MePageProps) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<MeTab>('profile');
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [profileName, setProfileName] = useState('');
  const [profilePhone, setProfilePhone] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileSavedMsg, setProfileSavedMsg] = useState(false);

  const [orders, setOrders] = useState<Order[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);

  const isLoggedIn = Boolean(user || localUser);

  useEffect(() => {
    if (user) {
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
    }

    if (localUser) {
      setProfile({
        uid: 'local',
        name: localUser.name,
        phone: localUser.phone,
        email: localUser.email,
      });
      setProfileName(localUser.name);
      setProfilePhone(localUser.phone);
      return;
    }

    setProfile(null);
    setOrders([]);
  }, [user, localUser]);

  useEffect(() => {
    if (!isLoggedIn || activeTab !== 'orders') return;

    if (!user && localUser) {
      setOrders(getLocalOrdersForEmail(localUser.email));
      setOrdersLoading(false);
      return;
    }

    if (!user) return;
    let cancelled = false;
    setOrdersLoading(true);
    void (async () => {
      try {
        const list = await fetchUserOrders(user.uid);
        if (!cancelled) setOrders(list);
      } catch {
        if (!cancelled) setOrders([]);
      } finally {
        if (!cancelled) setOrdersLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isLoggedIn, user, localUser, activeTab]);

  const handleSignUp = (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    try {
      const account = signUpLocalAccount({ name, phone, email, password });
      onLocalUserChange(account);
      onExitGuest();
      setPassword('');
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Unable to create account.'
      );
    }
  };

  const handleSignIn = () => {
    setAuthError(null);
    if (!email.trim() || !password) {
      setAuthError('Account not found, please Sign Up');
      return;
    }
    try {
      const account = signInLocalAccount(email, password);
      onLocalUserChange(account);
      onExitGuest();
      setPassword('');
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Account not found, please Sign Up'
      );
    }
  };

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    setAuthLoading(true);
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

  const handleLogOut = async () => {
    signOutLocalAccount();
    onLocalUserChange(null);
    if (user) {
      await signOutAdmin();
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isLoggedIn) return;
    setProfileSaving(true);
    setProfileSavedMsg(false);
    try {
      if (user) {
        const updated = await saveUserProfile({
          uid: user.uid,
          name: profileName,
          phone: profilePhone,
          email: profile?.email || user.email || '',
        });
        setProfile(updated);
      } else if (localUser) {
        const updated = updateLocalAccountProfile({
          email: localUser.email,
          name: profileName,
          phone: profilePhone,
        });
        if (updated) {
          onLocalUserChange(updated);
          setProfile({
            uid: 'local',
            name: updated.name,
            phone: updated.phone,
            email: updated.email,
          });
        }
      }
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

  if (!authReady && !localUser) {
    return (
      <section className="max-w-3xl mx-auto px-4 py-16 text-center text-sm text-[#57486B]">
        Loading your account...
      </section>
    );
  }

  // NOT LOGGED IN & NOT IN GUEST MODE -> Local Sign In / Sign Up Screen
  if (!isLoggedIn && !isGuest) {
    return (
      <section className="max-w-md mx-auto px-4 py-10 sm:py-14">
        <div className="bg-white border border-[#E8DFF0] rounded-2xl p-6 sm:p-8 shadow-sm">
          <div className="text-center mb-6">
            <div className="w-12 h-12 rounded-xl bg-[#F4EFF8] text-[#5B21B6] flex items-center justify-center mx-auto mb-3">
              <UserIcon className="w-5 h-5" />
            </div>
            <p className="text-xs uppercase tracking-[0.18em] text-[#9A6E15] font-semibold mb-1">
              {storeSettings.brandName}
            </p>
            <h1 className="font-display text-2xl font-semibold text-[#1E122B]">
              Sign In or Create Account
            </h1>
            <p className="text-sm text-[#57486B] mt-1">
              Manage your profile, orders, and saved items.
            </p>
          </div>

          {authError && (
            <div
              role="alert"
              className="mb-4 p-3 rounded-lg bg-[#FDF2F4] border border-[#F5C2C7] text-xs text-[#842029]"
            >
              {authError}
            </div>
          )}

          <form onSubmit={handleSignUp} className="space-y-3.5">
            <div>
              <label
                htmlFor="me-name"
                className="block text-xs font-semibold text-[#1E122B] mb-1"
              >
                Full Name (for Sign Up)
              </label>
              <input
                id="me-name"
                type="text"
                maxLength={100}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Folake Adeyemi"
                className="w-full h-11 px-3.5 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg focus:outline-none focus:border-[#5B21B6] focus:bg-white"
              />
            </div>

            <div>
              <label
                htmlFor="me-phone"
                className="block text-xs font-semibold text-[#1E122B] mb-1"
              >
                Phone Number (for Sign Up)
              </label>
              <input
                id="me-phone"
                type="tel"
                maxLength={24}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="e.g. 09164030736"
                className="w-full h-11 px-3.5 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg focus:outline-none focus:border-[#5B21B6] focus:bg-white"
              />
            </div>

            <div>
              <label
                htmlFor="me-email"
                className="block text-xs font-semibold text-[#1E122B] mb-1"
              >
                Email Address *
              </label>
              <input
                id="me-email"
                type="email"
                required
                maxLength={150}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full h-11 px-3.5 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg focus:outline-none focus:border-[#5B21B6] focus:bg-white"
              />
            </div>

            <div>
              <label
                htmlFor="me-password"
                className="block text-xs font-semibold text-[#1E122B] mb-1"
              >
                Password *
              </label>
              <input
                id="me-password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full h-11 px-3.5 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg focus:outline-none focus:border-[#5B21B6] focus:bg-white"
              />
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2">
              <button
                type="submit"
                disabled={authLoading}
                className="h-11 px-4 bg-[#5B21B6] text-white text-sm font-semibold rounded-lg hover:bg-[#4C1D95] disabled:opacity-60 transition-colors cursor-pointer"
              >
                Sign Up
              </button>

              <button
                type="button"
                disabled={authLoading}
                onClick={handleSignIn}
                className="h-11 px-4 border border-[#5B21B6] text-[#5B21B6] bg-white text-sm font-semibold rounded-lg hover:bg-[#F4EFF8] disabled:opacity-60 transition-colors cursor-pointer"
              >
                Sign In
              </button>
            </div>
          </form>

          <div className="my-5 flex items-center gap-3 text-xs text-[#7A6B8D]">
            <div className="h-px flex-1 bg-[#E8DFF0]" />
            <span>or</span>
            <div className="h-px flex-1 bg-[#E8DFF0]" />
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              disabled={authLoading}
              onClick={() => void handleGoogleSignIn()}
              className="w-full h-11 px-4 border border-[#D4C3E8] bg-[#FAF8FB] text-[#1E122B] text-sm font-semibold rounded-lg hover:bg-[#F4EFF8] transition-colors cursor-pointer"
            >
              Continue with Google
            </button>

            <button
              type="button"
              onClick={onContinueAsGuest}
              className="w-full h-10 px-4 text-[#57486B] hover:text-[#1E122B] text-sm font-medium rounded-lg hover:bg-[#FAF8FB] transition-colors cursor-pointer"
            >
              Continue as Guest
            </button>
          </div>

          {/* Store Contact Info */}
          <div className="mt-6 pt-5 border-t border-[#E8DFF0] space-y-2 text-xs text-[#57486B]">
            <p className="font-semibold text-[#1E122B] uppercase tracking-wider">
              Store Contact &amp; Support
            </p>
            <p className="flex items-center gap-1.5">
              <Phone className="w-3.5 h-3.5 text-[#5B21B6] shrink-0" />
              <span>
                Call:{' '}
                {storeSettings.phones.map((phone, i) => (
                  <React.Fragment key={`${phone}-${i}`}>
                    {i > 0 && ' / '}
                    <a
                      href={`tel:${phone}`}
                      className="font-semibold text-[#1E122B] underline"
                    >
                      {phone}
                    </a>
                  </React.Fragment>
                ))}
              </span>
            </p>
            <p>
              <a
                href={storeSettings.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-[#15803D] font-semibold hover:underline"
              >
                <WhatsAppIcon className="w-3.5 h-3.5 shrink-0" />
                <span>WhatsApp: {storeSettings.whatsappNumberDisplay}</span>
              </a>
            </p>
            <p className="flex items-start gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-[#9A6E15] shrink-0 mt-0.5" />
              <span>{storeSettings.address}</span>
            </p>
          </div>
        </div>
      </section>
    );
  }

  // GUEST MODE VIEW
  if (!isLoggedIn && isGuest) {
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
              Sign in or create an account anytime to save your profile and view your orders.
            </p>
          </div>
          <button
            type="button"
            onClick={onExitGuest}
            className="h-10 px-5 bg-[#5B21B6] text-white text-sm font-semibold rounded-lg hover:bg-[#4C1D95] transition-colors cursor-pointer whitespace-nowrap"
          >
            Sign In / Sign Up
          </button>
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
    profile?.name || localUser?.name || user?.displayName || 'Valued Customer';
  const displayEmail = profile?.email || localUser?.email || user?.email || '';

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
                  Orders you place while signed in will appear here.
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
              orders.map((order) => (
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
                        order.status === 'Confirmed - Preparing for Delivery' ||
                        order.status === 'delivered'
                          ? 'bg-[#ECFDF5] text-[#15803D]'
                          : order.status === 'Payment Not Confirmed' ||
                            order.status === 'cancelled'
                          ? 'bg-[#FDF2F4] text-[#842029]'
                          : 'bg-[#FFFBEB] text-[#7C560A]'
                      }`}
                    >
                      Status: {order.status}
                    </span>
                  </div>

                  <div className="space-y-1 text-sm">
                    {order.items.map((item, idx) => (
                      <div key={idx} className="flex justify-between gap-2">
                        <span className="text-[#1E122B]">
                          {item.name} × {item.quantity}
                        </span>
                        <span className="tabular-nums font-medium">
                          {formatNaira(item.priceNgn * item.quantity)}
                        </span>
                      </div>
                    ))}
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
              ))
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
            {storeSettings.phones.map((phone, i) => (
              <React.Fragment key={`${phone}-${i}`}>
                {i > 0 && ' / '}
                <a
                  href={`tel:${phone}`}
                  className="text-[#5B21B6] font-semibold hover:underline tabular-nums"
                >
                  {phone}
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
