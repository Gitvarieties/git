import React, { useState } from 'react';
import {
  ArrowRight,
  Award,
  BookOpen,
  ChevronDown,
  MapPin,
  ShieldCheck,
  Sparkles,
  Star,
  Truck,
} from 'lucide-react';
import { BLOG_POSTS, type BlogPost } from '../data/blogPosts';
import { DEFAULT_STORE_SETTINGS, type StoreSettings } from '../types';
import { type ActivePage } from './Header';

interface HomeRichSectionsProps {
  onNavigate: (page: ActivePage, sectionId?: string) => void;
  onOpenBlogSlug: (slug: string) => void;
  storeSettings?: StoreSettings;
  blogPosts?: BlogPost[];
}

const CUSTOMER_TESTIMONIALS = [
  {
    name: 'Adebisi O.',
    city: 'Ikeja, Lagos',
    category: 'Food Items & Grocery',
    rating: 5,
    quote:
      'Ordered the parboiled rice, groundnut oil combo, and family grocery pack on Monday morning. Payment verification was fast and my items arrived neatly sealed the next afternoon.',
  },
  {
    name: 'Chidinma K.',
    city: 'Wuse II, Abuja',
    category: 'Fashion & Native Wears',
    rating: 5,
    quote:
      'Loved the structured plum handbag and my Aso-Oke Auto-Gele set. Everything matched the photos, sizing was accurate, and nationwide delivery to Abuja arrived right on schedule.',
  },
  {
    name: 'Oluwaseun T.',
    city: 'Abeokuta, Ogun State',
    category: 'Household Essentials',
    rating: 5,
    quote:
      'The stainless steel vacuum flask and towel set is solid quality for the price. Customer care on WhatsApp also followed up politely until the rider delivered to my gate.',
  },
];

const STORE_FAQS = [
  {
    question: 'How do I place an order and pay on GitVarieties.com?',
    answer:
      'Tap "Add to Cart" on any item, open your Shopping Bag, and tap "Proceed to Payment". Enter your delivery address and select your Lagos or nationwide location, transfer the exact total to our Moniepoint account (5000723301), upload your receipt photo or PDF, tick "I have sent the money", and tap "Place Order".',
  },
  {
    question: 'Where do you deliver and how long does delivery take?',
    answer:
      'We deliver nationwide across Nigeria from 8, Abiodun Aina, Abule Taylor, Lagos. Abule Taylor / Abule Egba orders arrive same day or next day; Lagos Mainland & Island take 1–2 business days; Ogun and South-West states take 2–3 business days; Abuja, Port Harcourt, and other states take 3–5 business days. Shop pickup is free.',
  },
  {
    question: 'Where can I find Ankara, Aso-Oke, Lace, Senator, and Agbada outfits?',
    answer:
      'All Nigerian traditional attire—including Ankara Gowns, Ankara Two-Piece, Aso-Oke & Auto-Gele, Lace Gowns, Senator Wear, Agbada, and Kaftan—is curated exclusively inside Fashion > Native Wears. General Fashion (Bags, Shoes & Clothes) remains separate.',
  },
  {
    question: 'Can I sign in and view my orders from another phone or laptop?',
    answer:
      'Yes. Create an account on /signup or sign in on /signin using your email and password (or Continue with Google). Your profile, saved wishlist items, and order verification updates sync across any phone, tablet, or computer.',
  },
  {
    question: 'What is your return and refund policy if an item arrives damaged?',
    answer:
      'Contact us within 48 hours of delivery with your Order Number (GV-XXXX) and a clear photo via WhatsApp (09164030736) or gitvarieties@gmail.com. Unused fashion and household items in original packaging qualify for a swift replacement or refund within 2–5 business days.',
  },
  {
    question: 'How long does bank transfer receipt verification take?',
    answer:
      'Our store team reviews uploaded receipts promptly during business hours (Monday – Saturday, 8:30 AM – 7:00 PM WAT). As soon as payment clears, your order status inside Account > My Orders updates from "Pending Verification" to "Confirmed - Preparing for Delivery".',
  },
];

export function HomeRichSections({
  onNavigate,
  onOpenBlogSlug,
  storeSettings = DEFAULT_STORE_SETTINGS,
  blogPosts = BLOG_POSTS,
}: HomeRichSectionsProps) {
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
  const featuredPosts = blogPosts.slice(0, 3);

  return (
    <>
      {/* Why Shop With Us */}
      <section className="border-t border-[#E8DFF0] bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-14">
          <div className="max-w-2xl mb-8">
            <p className="text-xs uppercase tracking-[0.18em] text-[#9A6E15] font-semibold mb-1.5">
              The Git Varieties Promise
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#1E122B]">
              Why Shop With {storeSettings.brandName}
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            <div className="p-5 rounded-xl bg-[#FAF8FB] border border-[#E8DFF0] space-y-2">
              <Sparkles className="w-5 h-5 text-[#9A6E15]" aria-hidden="true" />
              <h3 className="font-display text-lg font-semibold text-[#1E122B]">
                Cheapest Honest Prices
              </h3>
              <p className="text-sm text-[#57486B] leading-relaxed">
                Everyday value across Household Essentials, Food Items, Grocery, Toiletries, Fashion, and Native Wears with clear Naira pricing.
              </p>
            </div>

            <div className="p-5 rounded-xl bg-[#FAF8FB] border border-[#E8DFF0] space-y-2">
              <MapPin className="w-5 h-5 text-[#5B21B6]" aria-hidden="true" />
              <h3 className="font-display text-lg font-semibold text-[#1E122B]">
                Fast Nationwide Delivery
              </h3>
              <p className="text-sm text-[#57486B] leading-relaxed">
                Dispatched carefully from {storeSettings.address} to Lagos, Ogun, Oyo, Abuja, Port Harcourt, and all Nigerian states.
              </p>
            </div>

            <div className="p-5 rounded-xl bg-[#FAF8FB] border border-[#E8DFF0] space-y-2">
              <Award className="w-5 h-5 text-[#9A6E15]" aria-hidden="true" />
              <h3 className="font-display text-lg font-semibold text-[#1E122B]">
                Quality Checked Stock
              </h3>
              <p className="text-sm text-[#57486B] leading-relaxed">
                Stone-free grains, sealed cooking oils, inspected fabrics, and fresh-expiry pantry bundles packed securely for transit.
              </p>
            </div>

            <div className="p-5 rounded-xl bg-[#FAF8FB] border border-[#E8DFF0] space-y-2">
              <ShieldCheck className="w-5 h-5 text-[#5B21B6]" aria-hidden="true" />
              <h3 className="font-display text-lg font-semibold text-[#1E122B]">
                Direct WhatsApp &amp; Call Care
              </h3>
              <p className="text-sm text-[#57486B] leading-relaxed">
                Need sizing help or bulk household quotes? Reach real store staff on{' '}
                {storeSettings.phones.join(' / ')} or WhatsApp.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* About Snippet */}
      <section className="border-t border-[#E8DFF0] bg-[#FAF8FB]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-14">
          <div className="bg-white border border-[#E8DFF0] rounded-2xl p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-8 space-y-3">
              <p className="text-xs uppercase tracking-[0.18em] text-[#9A6E15] font-semibold">
                About Our Lagos Store
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#1E122B]">
                One Trusted Store for Home, Pantry &amp; Wardrobe
              </h2>
              <p className="text-sm sm:text-base text-[#57486B] leading-relaxed">
                At {storeSettings.brandName}, we bring together everyday necessities and celebratory Nigerian fashion in one straightforward storefront. Whether you are stocking a family kitchen in Abule Taylor, sending provisions across states, or shopping tailored Ankara, Aso-Oke, and Senator wear, our team ensures every parcel is packed with care and tracked from payment confirmation to doorstep delivery.
              </p>
            </div>
            <div className="lg:col-span-4 flex flex-wrap lg:justify-end gap-3">
              <button
                type="button"
                onClick={() => onNavigate('about')}
                className="h-11 px-5 bg-[#5B21B6] text-white text-sm font-semibold rounded-lg hover:bg-[#4C1D95] inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>Read Our Story</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('shipping')}
                className="h-11 px-4 border border-[#D4C3E8] bg-[#FAF8FB] text-[#1E122B] text-sm font-semibold rounded-lg hover:bg-[#F4EFF8] inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Truck className="w-4 h-4 text-[#5B21B6]" />
                <span>Shipping Info</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Customer Testimonials */}
      <section className="border-t border-[#E8DFF0] bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-14">
          <div className="max-w-2xl mb-8">
            <p className="text-xs uppercase tracking-[0.18em] text-[#9A6E15] font-semibold mb-1.5">
              Shopper Stories
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#1E122B]">
              What Nigerian Shoppers Say
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {CUSTOMER_TESTIMONIALS.map((item) => (
              <blockquote
                key={item.name}
                className="bg-[#FAF8FB] border border-[#E8DFF0] rounded-xl p-6 flex flex-col justify-between space-y-4"
              >
                <div className="space-y-3">
                  <div className="flex items-center gap-1" aria-label={`${item.rating} out of 5 stars`}>
                    {[1, 2, 3, 4, 5].map((star) => (
                      <Star
                        key={star}
                        className="w-4 h-4 fill-[#C9972C] text-[#C9972C]"
                        aria-hidden="true"
                      />
                    ))}
                  </div>
                  <p className="text-sm text-[#2F2140] leading-relaxed">
                    &ldquo;{item.quote}&rdquo;
                  </p>
                </div>
                <footer className="pt-3 border-t border-[#E8DFF0]">
                  <p className="text-sm font-semibold text-[#1E122B]">
                    {item.name} ·{' '}
                    <span className="font-normal text-[#57486B]">{item.city}</span>
                  </p>
                  <p className="text-xs text-[#9A6E15] font-medium">
                    Purchased: {item.category}
                  </p>
                </footer>
              </blockquote>
            ))}
          </div>
        </div>
      </section>

      {/* Latest from Our Blog / Journal */}
      <section className="border-t border-[#E8DFF0] bg-[#FAF8FB]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-14">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
            <div>
              <p className="text-xs uppercase tracking-[0.18em] text-[#9A6E15] font-semibold mb-1.5 inline-flex items-center gap-1.5">
                <BookOpen className="w-3.5 h-3.5" />
                <span>Shopping &amp; Care Guides</span>
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#1E122B]">
                From Our Lifestyle Journal
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('blog')}
              className="self-start sm:self-auto text-sm font-semibold text-[#5B21B6] hover:underline inline-flex items-center gap-1.5 cursor-pointer"
            >
              <span>View All {blogPosts.length} Articles</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {featuredPosts.map((post) => (
              <article
                key={post.slug}
                className="group bg-white border border-[#E8DFF0] rounded-xl overflow-hidden flex flex-col hover:shadow-md transition-all"
              >
                <button
                  type="button"
                  onClick={() => onOpenBlogSlug(post.slug)}
                  className="aspect-[16/10] bg-[#F4EFF8] overflow-hidden cursor-pointer"
                >
                  <img
                    src={post.imageUrl}
                    alt={post.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                    loading="lazy"
                  />
                </button>
                <div className="p-5 flex-1 flex flex-col">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#9A6E15] mb-1.5">
                    {post.category} · {post.readTime}
                  </span>
                  <button
                    type="button"
                    onClick={() => onOpenBlogSlug(post.slug)}
                    className="text-left cursor-pointer"
                  >
                    <h3 className="font-display text-lg font-semibold text-[#1E122B] group-hover:text-[#5B21B6] leading-snug mb-2">
                      {post.title}
                    </h3>
                  </button>
                  <p className="text-xs sm:text-sm text-[#57486B] line-clamp-2 leading-relaxed mb-4">
                    {post.excerpt}
                  </p>
                  <button
                    type="button"
                    onClick={() => onOpenBlogSlug(post.slug)}
                    className="mt-auto text-xs font-semibold text-[#5B21B6] hover:underline self-start cursor-pointer"
                  >
                    Read Full Guide →
                  </button>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ Section (6 Questions) */}
      <section className="border-t border-[#E8DFF0] bg-white">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-14">
          <div className="text-center mb-8">
            <p className="text-xs uppercase tracking-[0.18em] text-[#9A6E15] font-semibold mb-1.5">
              Helpful Answers
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#1E122B]">
              Frequently Asked Questions
            </h2>
          </div>

          <div className="space-y-3">
            {STORE_FAQS.map((faq, idx) => {
              const isOpen = openFaqIdx === idx;
              return (
                <div
                  key={faq.question}
                  className="border border-[#E8DFF0] rounded-xl bg-[#FAF8FB] overflow-hidden"
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                    className="w-full px-5 py-4 text-left flex items-center justify-between gap-4 font-semibold text-sm sm:text-base text-[#1E122B] hover:bg-[#F4EFF8] transition-colors cursor-pointer"
                  >
                    <span>{faq.question}</span>
                    <ChevronDown
                      className={`w-4 h-4 text-[#5B21B6] shrink-0 transition-transform ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="px-5 pb-4 pt-1 text-sm text-[#57486B] leading-relaxed bg-white border-t border-[#E8DFF0]">
                      {faq.answer}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </>
  );
}
