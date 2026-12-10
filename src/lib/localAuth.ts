import {
  type CategoryShowcaseItem,
  type LocalAccount,
  type Order,
  type Product,
  type StoreSettings,
} from '../types';

const ACCOUNTS_KEY = 'git_varieties_local_accounts';
const SESSION_KEY = 'git_varieties_local_session';
const LOCAL_ORDERS_KEY = 'git_varieties_local_orders';
const LOCAL_PRODUCTS_KEY = 'git_varieties_local_products';
const LOCAL_CATEGORIES_KEY = 'git_varieties_local_categories';
const LOCAL_SETTINGS_KEY = 'git_varieties_local_settings';

interface StoredLocalOrder extends Order {
  ownerEmail?: string;
}

export function getLocalAccounts(): LocalAccount[] {
  try {
    const raw = localStorage.getItem(ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as LocalAccount[]) : [];
  } catch {
    return [];
  }
}

export function getLocalSession(): LocalAccount | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LocalAccount;
    if (parsed && typeof parsed.email === 'string' && typeof parsed.name === 'string') {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function signUpLocalAccount(input: {
  name: string;
  phone: string;
  email: string;
  password: string;
}): LocalAccount {
  const name = input.name.trim().slice(0, 100);
  const phone = input.phone.trim().slice(0, 24);
  const email = input.email.trim().toLowerCase().slice(0, 150);
  const password = input.password;

  if (!name) {
    throw new Error('Please enter your Full Name.');
  }
  if (!email || !email.includes('@')) {
    throw new Error('Please enter a valid Email Address.');
  }
  if (!password) {
    throw new Error('Please enter a Password.');
  }

  const accounts = getLocalAccounts();
  const nextAccount: LocalAccount = { name, phone, email, password };
  const existingIdx = accounts.findIndex(
    (acc) => acc.email.trim().toLowerCase() === email
  );

  if (existingIdx >= 0) {
    accounts[existingIdx] = nextAccount;
  } else {
    accounts.push(nextAccount);
  }

  try {
    localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
    localStorage.setItem(SESSION_KEY, JSON.stringify(nextAccount));
  } catch {
    // Ignore storage quota issues
  }

  return nextAccount;
}

export function signInLocalAccount(
  emailInput: string,
  passwordInput: string
): LocalAccount {
  const email = emailInput.trim().toLowerCase();
  const password = passwordInput;
  const accounts = getLocalAccounts();

  const match = accounts.find(
    (acc) =>
      acc.email.trim().toLowerCase() === email && acc.password === password
  );

  if (!match) {
    throw new Error('Account not found, please Sign Up');
  }

  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify(match));
  } catch {
    // Ignore storage quota issues
  }

  return match;
}

export function updateLocalAccountProfile(input: {
  email: string;
  name: string;
  phone: string;
}): LocalAccount | null {
  const email = input.email.trim().toLowerCase();
  const cleanName = input.name.trim().slice(0, 100) || 'Valued Customer';
  const cleanPhone = input.phone.trim().slice(0, 24);
  const accounts = getLocalAccounts();
  const session = getLocalSession();

  const existing =
    accounts.find((a) => a.email.trim().toLowerCase() === email) ?? session;
  if (!existing) return null;

  const updated: LocalAccount = {
    ...existing,
    name: cleanName,
    phone: cleanPhone,
  };

  const nextAccounts = accounts.some(
    (a) => a.email.trim().toLowerCase() === email
  )
    ? accounts.map((a) =>
        a.email.trim().toLowerCase() === email ? updated : a
      )
    : [...accounts, updated];

  try {
    localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(nextAccounts));
    localStorage.setItem(SESSION_KEY, JSON.stringify(updated));
  } catch {
    // Ignore storage quota issues
  }

  return updated;
}

export function signOutLocalAccount(): void {
  try {
    localStorage.removeItem(SESSION_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function saveLocalOrderHistory(order: Order, ownerEmail?: string): void {
  try {
    const raw = localStorage.getItem(LOCAL_ORDERS_KEY);
    const list: StoredLocalOrder[] = raw ? (JSON.parse(raw) as StoredLocalOrder[]) : [];
    const entry: StoredLocalOrder = {
      ...order,
      ownerEmail: ownerEmail?.trim().toLowerCase() || '',
    };
    const deduped = [entry, ...list.filter((o) => o.id !== order.id)].slice(0, 50);
    localStorage.setItem(LOCAL_ORDERS_KEY, JSON.stringify(deduped));
  } catch {
    // Ignore storage errors
  }
}

export function getLocalOrdersForEmail(ownerEmail?: string): Order[] {
  try {
    const raw = localStorage.getItem(LOCAL_ORDERS_KEY);
    if (!raw) return [];
    const list = JSON.parse(raw) as StoredLocalOrder[];
    const target = ownerEmail?.trim().toLowerCase() || '';
    return list
      .filter((o) => !target || !o.ownerEmail || o.ownerEmail === target)
      .map((o) => ({
        ...o,
        createdAt: o.createdAt ? new Date(o.createdAt) : undefined,
      }));
  } catch {
    return [];
  }
}

export function getAllLocalOrders(): Order[] {
  try {
    const raw = localStorage.getItem(LOCAL_ORDERS_KEY);
    if (!raw) return [];
    const list = JSON.parse(raw) as StoredLocalOrder[];
    return list.map((o) => ({
      ...o,
      createdAt: o.createdAt ? new Date(o.createdAt) : undefined,
    }));
  } catch {
    return [];
  }
}

export function updateLocalOrderStatus(orderId: string, status: Order['status']): void {
  try {
    const raw = localStorage.getItem(LOCAL_ORDERS_KEY);
    if (!raw) return;
    const list = JSON.parse(raw) as StoredLocalOrder[];
    const next = list.map((o) =>
      o.id === orderId ? { ...o, status, adminSeen: true } : o
    );
    localStorage.setItem(LOCAL_ORDERS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
}

export function markLocalOrderSeen(orderId: string): void {
  try {
    const raw = localStorage.getItem(LOCAL_ORDERS_KEY);
    if (!raw) return;
    const list = JSON.parse(raw) as StoredLocalOrder[];
    const next = list.map((o) =>
      o.id === orderId ? { ...o, adminSeen: true } : o
    );
    localStorage.setItem(LOCAL_ORDERS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
}

export function getLocalCatalogOverride(): Product[] | null {
  try {
    const raw = localStorage.getItem(LOCAL_PRODUCTS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as Product[]) : null;
  } catch {
    return null;
  }
}

export function saveLocalCatalogOverride(products: Product[]): void {
  try {
    localStorage.setItem(LOCAL_PRODUCTS_KEY, JSON.stringify(products));
  } catch {
    try {
      const compact = products.map((p) =>
        p.videoUrl && p.videoUrl.startsWith('data:video/') && p.videoUrl.length > 300000
          ? { ...p, videoUrl: undefined }
          : p
      );
      localStorage.setItem(LOCAL_PRODUCTS_KEY, JSON.stringify(compact));
    } catch {
      // Ignore storage errors
    }
  }
}

export function getLocalCategoriesOverride(): CategoryShowcaseItem[] | null {
  try {
    const raw = localStorage.getItem(LOCAL_CATEGORIES_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CategoryShowcaseItem[]) : null;
  } catch {
    return null;
  }
}

export function saveLocalCategoriesOverride(categories: CategoryShowcaseItem[]): void {
  try {
    localStorage.setItem(LOCAL_CATEGORIES_KEY, JSON.stringify(categories));
  } catch {
    // Ignore storage errors
  }
}

export function getLocalSettingsOverride(): StoreSettings | null {
  try {
    const raw = localStorage.getItem(LOCAL_SETTINGS_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as StoreSettings;
  } catch {
    return null;
  }
}

export function saveLocalSettingsOverride(settings: StoreSettings): void {
  try {
    localStorage.setItem(LOCAL_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage errors
  }
}
