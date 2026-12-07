import React, { useMemo, useState } from 'react';
import { ArrowLeft, BookOpen, Calendar, Clock, Search, User } from 'lucide-react';
import { BLOG_POSTS, type BlogPost } from '../data/blogPosts';
import { type ActivePage } from './Header';

interface BlogPageProps {
  initialSlug?: string | null;
  onSelectPostSlug: (slug: string | null) => void;
  onNavigate: (page: ActivePage, sectionId?: string) => void;
  blogPosts?: BlogPost[];
}

export function BlogPage({
  initialSlug = null,
  onSelectPostSlug,
  onNavigate,
  blogPosts = BLOG_POSTS,
}: BlogPageProps) {
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(blogPosts.map((p) => p.category)))],
    [blogPosts]
  );

  const activePost: BlogPost | null = useMemo(
    () =>
      initialSlug
        ? blogPosts.find((p) => p.slug === initialSlug) ?? null
        : null,
    [initialSlug, blogPosts]
  );

  const filteredPosts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return blogPosts.filter((post) => {
      if (selectedCategory !== 'All' && post.category !== selectedCategory) {
        return false;
      }
      if (!q) return true;
      return (
        post.title.toLowerCase().includes(q) ||
        post.excerpt.toLowerCase().includes(q) ||
        post.category.toLowerCase().includes(q)
      );
    });
  }, [search, selectedCategory, blogPosts]);

  if (activePost) {
    const related = blogPosts.filter((p) => p.slug !== activePost.slug).slice(
      0,
      3
    );

    return (
      <article className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
        <button
          type="button"
          onClick={() => {
            onSelectPostSlug(null);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className="inline-flex items-center gap-2 text-sm font-semibold text-[#5B21B6] hover:underline mb-6 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to All Journal Articles</span>
        </button>

        <header className="space-y-4 mb-8">
          <div className="flex flex-wrap items-center gap-3 text-xs text-[#6B5B7E]">
            <span className="px-3 py-1 rounded-full bg-[#F4EFF8] border border-[#E2D6EE] font-semibold text-[#5B21B6]">
              {activePost.category}
            </span>
            <span className="inline-flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5 text-[#9A6E15]" />
              {activePost.publishedAt}
            </span>
            <span className="inline-flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-[#9A6E15]" />
              {activePost.readTime}
            </span>
            <span className="inline-flex items-center gap-1">
              <User className="w-3.5 h-3.5 text-[#9A6E15]" />
              {activePost.author}
            </span>
          </div>

          <h1 className="font-display text-2xl sm:text-4xl font-semibold text-[#1E122B] leading-tight">
            {activePost.title}
          </h1>

          <p className="text-base sm:text-lg text-[#57486B] leading-relaxed">
            {activePost.excerpt}
          </p>
        </header>

        <div className="rounded-2xl overflow-hidden border border-[#E8DFF0] bg-white mb-8 aspect-[16/9]">
          <img
            src={activePost.imageUrl}
            alt={activePost.title}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        </div>

        <div className="bg-white border border-[#E8DFF0] rounded-2xl p-6 sm:p-10 space-y-5 text-[#2F2140] text-base leading-[1.8]">
          {activePost.paragraphs.map((para, idx) => (
            <p key={idx}>{para}</p>
          ))}
        </div>

        {/* Clean empty / hidden AdSense zone at end of blog post until approval */}
        <div
          aria-hidden="true"
          className="hidden"
          data-adsense-slot="end-of-blog"
        />

        {/* Shop Call to Action */}
        <div className="mt-8 bg-[#F4EFF8] border border-[#E2D6EE] rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-semibold text-[#1E122B]">
              Shop Featured Essentials Today
            </h2>
            <p className="text-sm text-[#57486B] mt-1">
              Browse Household Essentials, Fashion, Native Wears, Food Items, Grocery, and Toiletries with nationwide delivery.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('home', 'products-grid')}
            className="h-11 px-5 bg-[#5B21B6] text-white text-sm font-semibold rounded-lg hover:bg-[#4C1D95] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Explore Store
          </button>
        </div>

        {/* Related Articles */}
        <div className="mt-12 pt-8 border-t border-[#E8DFF0]">
          <h2 className="font-display text-2xl font-semibold text-[#1E122B] mb-5">
            More from Git Varieties Journal
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {related.map((post) => (
              <button
                key={post.slug}
                type="button"
                onClick={() => {
                  onSelectPostSlug(post.slug);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="group text-left bg-white border border-[#E8DFF0] rounded-xl overflow-hidden hover:shadow-md transition-all cursor-pointer flex flex-col"
              >
                <div className="aspect-[16/10] bg-[#F4EFF8] overflow-hidden">
                  <img
                    src={post.imageUrl}
                    alt={post.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                    loading="lazy"
                  />
                </div>
                <div className="p-4 flex-1 flex flex-col">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#9A6E15] mb-1">
                    {post.category}
                  </span>
                  <h3 className="text-sm font-semibold text-[#1E122B] group-hover:text-[#5B21B6] line-clamp-2 leading-snug">
                    {post.title}
                  </h3>
                </div>
              </button>
            ))}
          </div>
        </div>
      </article>
    );
  }

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 space-y-10">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
        <div className="max-w-2xl">
          <p className="text-xs uppercase tracking-[0.18em] text-[#9A6E15] font-semibold mb-2 inline-flex items-center gap-1.5">
            <BookOpen className="w-3.5 h-3.5" />
            <span>Smart Shopping Journal</span>
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#1E122B] leading-tight mb-3">
            Git Varieties Lifestyle &amp; Shopping Blog
          </h1>
          <p className="text-base text-[#57486B] leading-relaxed">
            Original practical guides for Nigerian households on smart grocery planning, everyday fashion styling, caring for Ankara and Native Wears, home organization, and daily personal care.
          </p>
        </div>

        <div className="w-full lg:w-72 relative">
          <Search
            className="w-4 h-4 text-[#6B5B7E] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search articles..."
            aria-label="Search blog articles"
            className="w-full h-11 pl-9 pr-3.5 text-sm bg-white border border-[#E2D6EE] rounded-lg focus:outline-none focus:border-[#5B21B6]"
          />
        </div>
      </div>

      {/* Category Filter */}
      <div className="flex flex-wrap items-center gap-2">
        {categories.map((cat) => {
          const active = selectedCategory === cat;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`px-4 py-2 text-xs sm:text-sm font-semibold rounded-full border transition-colors cursor-pointer ${
                active
                  ? 'bg-[#5B21B6] text-white border-[#5B21B6]'
                  : 'bg-white text-[#4A3B5C] border-[#E2D6EE] hover:border-[#5B21B6]'
              }`}
            >
              {cat}
            </button>
          );
        })}
      </div>

      {/* Blog Cards Grid */}
      {filteredPosts.length === 0 ? (
        <div className="bg-white border border-[#E8DFF0] rounded-2xl p-10 text-center">
          <p className="text-base font-semibold text-[#1E122B] mb-2">
            No articles matched your search
          </p>
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setSelectedCategory('All');
            }}
            className="px-4 py-2 bg-[#5B21B6] text-white text-sm font-semibold rounded-lg cursor-pointer"
          >
            Show All Articles
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredPosts.map((post) => (
            <article
              key={post.slug}
              className="group bg-white border border-[#E8DFF0] rounded-2xl overflow-hidden flex flex-col hover:shadow-md transition-all"
            >
              <button
                type="button"
                onClick={() => {
                  onSelectPostSlug(post.slug);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="aspect-[16/10] w-full bg-[#F4EFF8] overflow-hidden cursor-pointer"
              >
                <img
                  src={post.imageUrl}
                  alt={post.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                  loading="lazy"
                />
              </button>

              <div className="p-6 flex-1 flex flex-col">
                <div className="flex items-center justify-between gap-2 text-xs text-[#6B5B7E] mb-2">
                  <span className="font-semibold text-[#9A6E15] uppercase tracking-wider">
                    {post.category}
                  </span>
                  <span>{post.readTime}</span>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    onSelectPostSlug(post.slug);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="text-left cursor-pointer"
                >
                  <h2 className="font-display text-xl font-semibold text-[#1E122B] group-hover:text-[#5B21B6] leading-snug mb-2.5 transition-colors">
                    {post.title}
                  </h2>
                </button>

                <p className="text-sm text-[#57486B] leading-relaxed line-clamp-3 mb-5">
                  {post.excerpt}
                </p>

                <div className="mt-auto pt-4 border-t border-[#E8DFF0] flex items-center justify-between text-xs text-[#6B5B7E]">
                  <span>{post.publishedAt}</span>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectPostSlug(post.slug);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="font-semibold text-[#5B21B6] hover:underline cursor-pointer"
                  >
                    Read Article →
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Clean empty / hidden AdSense zone at end of blog index until approval */}
      <div
        aria-hidden="true"
        className="hidden"
        data-adsense-slot="end-of-blog"
      />
    </section>
  );
}
