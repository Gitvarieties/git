import { BLOG_POSTS, type BlogPost } from '../data/blogPosts';
import {
  DEFAULT_STORE_SETTINGS,
  STORE_CONTACT,
  type BannersConfig,
  type PagesContentConfig,
} from '../types';

const BANNERS_STORAGE_KEY = 'git_varieties_banners_config';
const BLOG_STORAGE_KEY = 'git_varieties_blog_posts';
const PAGES_STORAGE_KEY = 'git_varieties_pages_content';

export const DEFAULT_BANNERS_CONFIG: BannersConfig = {
  heroEyebrow: `${DEFAULT_STORE_SETTINGS.brandName} · Lagos, Nigeria · ${DEFAULT_STORE_SETTINGS.tagline}`,
  heroTitle: 'Essentials, Fashion, Food Items & More',
  heroSubtitle:
    'Your one-stop store delivering nationwide across Nigeria for Household Essentials, Fashion (Bags, Handbags, Clothes, T-shirts, Sneakers, Heels & Gowns), Food Items, Grocery, and Toiletries.',
  heroPrimaryButtonText: 'Shop Collection',
  heroImageUrl: STORE_CONTACT.heroImagePath,
  popupImageUrl: STORE_CONTACT.welcomePopupImagePath,
  popupFallbackTitle: 'GIT VARIETIES AND ESSENTIALS STORE',
  popupFallbackSubtitle:
    'Household Essentials, Fashion, Food Items, Grocery, Toiletries & More at affordable prices.',
  popupButtonText: 'Shop Now',
};

export const DEFAULT_PAGES_CONTENT: PagesContentConfig = {
  aboutHeroEyebrow: `Our Story · ${DEFAULT_STORE_SETTINGS.tagline}`,
  aboutHeading: `About ${DEFAULT_STORE_SETTINGS.brandName}`,
  aboutParagraph1: `Founded in Lagos State, Nigeria, ${DEFAULT_STORE_SETTINGS.brandName} was built with one clear promise: to give individuals, families, and businesses a dependable one-stop destination where quality meets honest, everyday prices. From our physical store at ${DEFAULT_STORE_SETTINGS.address} to doorsteps across Lagos, Ogun, Oyo, Abuja, Port Harcourt, and every Nigerian state, we help shoppers save time by bringing essential home supplies, fashion, food items, groceries, and toiletries together under one roof.`,
  aboutParagraph2:
    'Our journey started from a real frustration shared by busy Nigerians: having to visit four different markets just to pick up stone-free rice, pure groundnut oil, reliable kitchen flasks, bath toiletries, and a crisp handbag or outfit for the weekend. We set out to bridge that gap with curated, genuinely inspected products priced transparently in Naira (₦), backed by responsive human support on phone and WhatsApp.',
  contactHeading: `Contact ${DEFAULT_STORE_SETTINGS.brandName}`,
  contactIntro:
    'Reach our store team directly for Household Essentials, Fashion (Bags, Handbags, Clothes, T-shirts, Sneakers, Heels, Gowns & Native Wears), Food Items, Grocery, Toiletries, order support, and nationwide delivery across Nigeria.',
  contactWeekdayHours: '8:30 AM – 7:00 PM',
  contactSaturdayHours: '9:00 AM – 6:30 PM',
  privacyUpdatedLabel: 'Last updated: December 6, 2026',
  privacyIntroNote:
    'We are committed to protecting the privacy and personal information of every visitor, shopper, and registered customer across gitvarieties.com.',
  termsUpdatedLabel: 'Last updated: December 6, 2026',
  shippingSubtitle: `Fast nationwide dispatch from ${DEFAULT_STORE_SETTINGS.address}`,
  shippingReturnsNote:
    'Once approved, we arrange a replacement dispatch or process a full refund back to your Nigerian bank account within 2 to 5 business days.',
};

export function loadBannersConfig(): BannersConfig {
  try {
    const raw = localStorage.getItem(BANNERS_STORAGE_KEY);
    if (!raw) return DEFAULT_BANNERS_CONFIG;
    const parsed = JSON.parse(raw) as Partial<BannersConfig>;
    const legacyDefaultHeroUrls = new Set([
      '/assets/aistudio/IMG-20261203-WA0039_67f93973.jpg',
      '/assets/aistudio/IMG-20261208-WA7262_8d8a554d.jpg',
      '/assets/aistudio/WA_1796728487555_2e957eef.jpeg',
    ]);
    const legacyDefaultPopups = new Set([
      '/assets/aistudio/IMG-20261203-WA0039_67f93973.jpg',
      '/assets/aistudio/IMG-20261208-WA7262_8d8a554d.jpg',
      '/assets/aistudio/WA_1796728487555_2e957eef.jpeg',
    ]);
    const nextHeroImageUrl =
      !parsed.heroImageUrl || legacyDefaultHeroUrls.has(parsed.heroImageUrl)
        ? DEFAULT_BANNERS_CONFIG.heroImageUrl
        : parsed.heroImageUrl;
    const nextPopupImageUrl =
      !parsed.popupImageUrl || legacyDefaultPopups.has(parsed.popupImageUrl)
        ? DEFAULT_BANNERS_CONFIG.popupImageUrl
        : parsed.popupImageUrl;
    const nextPopupButtonText =
      !parsed.popupButtonText || parsed.popupButtonText === 'Shop Collection'
        ? DEFAULT_BANNERS_CONFIG.popupButtonText
        : parsed.popupButtonText;
    return {
      ...DEFAULT_BANNERS_CONFIG,
      ...parsed,
      heroImageUrl: nextHeroImageUrl,
      popupImageUrl: nextPopupImageUrl,
      popupButtonText: nextPopupButtonText,
    };
  } catch {
    return DEFAULT_BANNERS_CONFIG;
  }
}

export function saveBannersConfig(config: BannersConfig): BannersConfig {
  const next: BannersConfig = {
    heroEyebrow: config.heroEyebrow.trim() || DEFAULT_BANNERS_CONFIG.heroEyebrow,
    heroTitle: config.heroTitle.trim() || DEFAULT_BANNERS_CONFIG.heroTitle,
    heroSubtitle: config.heroSubtitle.trim() || DEFAULT_BANNERS_CONFIG.heroSubtitle,
    heroPrimaryButtonText:
      config.heroPrimaryButtonText.trim() ||
      DEFAULT_BANNERS_CONFIG.heroPrimaryButtonText,
    heroImageUrl:
      config.heroImageUrl.trim() || DEFAULT_BANNERS_CONFIG.heroImageUrl,
    popupImageUrl:
      config.popupImageUrl.trim() || DEFAULT_BANNERS_CONFIG.popupImageUrl,
    popupFallbackTitle:
      config.popupFallbackTitle.trim() ||
      DEFAULT_BANNERS_CONFIG.popupFallbackTitle,
    popupFallbackSubtitle:
      config.popupFallbackSubtitle.trim() ||
      DEFAULT_BANNERS_CONFIG.popupFallbackSubtitle,
    popupButtonText:
      config.popupButtonText.trim() || DEFAULT_BANNERS_CONFIG.popupButtonText,
  };
  try {
    localStorage.setItem(BANNERS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota issues
  }
  return next;
}

export function loadBlogPosts(): BlogPost[] {
  try {
    const raw = localStorage.getItem(BLOG_STORAGE_KEY);
    if (!raw) return BLOG_POSTS;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed as BlogPost[];
    }
    return BLOG_POSTS;
  } catch {
    return BLOG_POSTS;
  }
}

export function saveBlogPosts(posts: BlogPost[]): BlogPost[] {
  const clean = posts.length > 0 ? posts : BLOG_POSTS;
  try {
    localStorage.setItem(BLOG_STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // Ignore storage quota issues
  }
  return clean;
}

export function loadPagesContent(): PagesContentConfig {
  try {
    const raw = localStorage.getItem(PAGES_STORAGE_KEY);
    if (!raw) return DEFAULT_PAGES_CONTENT;
    const parsed = JSON.parse(raw) as Partial<PagesContentConfig>;
    return {
      ...DEFAULT_PAGES_CONTENT,
      ...parsed,
    };
  } catch {
    return DEFAULT_PAGES_CONTENT;
  }
}

export function savePagesContent(
  content: PagesContentConfig
): PagesContentConfig {
  const next: PagesContentConfig = {
    aboutHeroEyebrow:
      content.aboutHeroEyebrow.trim() || DEFAULT_PAGES_CONTENT.aboutHeroEyebrow,
    aboutHeading:
      content.aboutHeading.trim() || DEFAULT_PAGES_CONTENT.aboutHeading,
    aboutParagraph1:
      content.aboutParagraph1.trim() || DEFAULT_PAGES_CONTENT.aboutParagraph1,
    aboutParagraph2:
      content.aboutParagraph2.trim() || DEFAULT_PAGES_CONTENT.aboutParagraph2,
    contactHeading:
      content.contactHeading.trim() || DEFAULT_PAGES_CONTENT.contactHeading,
    contactIntro:
      content.contactIntro.trim() || DEFAULT_PAGES_CONTENT.contactIntro,
    contactWeekdayHours:
      content.contactWeekdayHours.trim() ||
      DEFAULT_PAGES_CONTENT.contactWeekdayHours,
    contactSaturdayHours:
      content.contactSaturdayHours.trim() ||
      DEFAULT_PAGES_CONTENT.contactSaturdayHours,
    privacyUpdatedLabel:
      content.privacyUpdatedLabel.trim() ||
      DEFAULT_PAGES_CONTENT.privacyUpdatedLabel,
    privacyIntroNote:
      content.privacyIntroNote.trim() || DEFAULT_PAGES_CONTENT.privacyIntroNote,
    termsUpdatedLabel:
      content.termsUpdatedLabel.trim() ||
      DEFAULT_PAGES_CONTENT.termsUpdatedLabel,
    shippingSubtitle:
      content.shippingSubtitle.trim() || DEFAULT_PAGES_CONTENT.shippingSubtitle,
    shippingReturnsNote:
      content.shippingReturnsNote.trim() ||
      DEFAULT_PAGES_CONTENT.shippingReturnsNote,
  };
  try {
    localStorage.setItem(PAGES_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota issues
  }
  return next;
}
