import React, { useEffect, useState } from 'react';
import { MessageCircle, Play, Share2, ShoppingBag, Sparkles, Star, X } from 'lucide-react';
import { formatNaira } from '../data/initialProducts';
import { buildAskQuestionWhatsAppUrl } from '../lib/productShare';
import { parseProductVideo } from '../lib/videoUtils';
import { type Product, type StoreSettings } from '../types';

interface ProductDetailModalProps {
  product: Product | null;
  defaultAuthorName?: string;
  storeSettings?: StoreSettings;
  onClose: () => void;
  onAddToCart: (product: Product) => void;
  onShareProduct?: (product: Product) => void;
  onSubmitReview: (
    product: Product,
    review: { author: string; rating: number; comment: string }
  ) => Promise<void>;
}

export function ProductDetailModal({
  product,
  defaultAuthorName = '',
  storeSettings,
  onClose,
  onAddToCart,
  onShareProduct,
  onSubmitReview,
}: ProductDetailModalProps) {
  const [imgError, setImgError] = useState(false);
  const [selectedImageIdx, setSelectedImageIdx] = useState(0);
  const parsedVideo = parseProductVideo(product?.videoUrl);
  const [mediaView, setMediaView] = useState<'video' | 'image'>(
    parsedVideo ? 'video' : 'image'
  );
  const [isVideoPlaying, setIsVideoPlaying] = useState(false);
  const [rating, setRating] = useState(5);
  const [hoverRating, setHoverRating] = useState(0);
  const [author, setAuthor] = useState(defaultAuthorName);
  const [comment, setComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [reviewSuccess, setReviewSuccess] = useState<string | null>(null);

  useEffect(() => {
    setImgError(false);
    setSelectedImageIdx(0);
    setMediaView(product?.videoUrl ? 'video' : 'image');
    setIsVideoPlaying(false);
    setRating(5);
    setHoverRating(0);
    setAuthor(defaultAuthorName);
    setComment('');
    setReviewError(null);
    setReviewSuccess(null);
  }, [product?.id, product?.videoUrl, defaultAuthorName]);

  if (!product) return null;

  const galleryImages = Array.from(
    new Set(
      [product.imageUrl, ...(product.imageUrls ?? [])]
        .map((url) => String(url ?? '').trim())
        .filter(Boolean)
    )
  ).slice(0, 5);
  const safeImageIdx =
    selectedImageIdx < galleryImages.length ? selectedImageIdx : 0;
  const activeImageUrl = galleryImages[safeImageIdx] || '';
  const showingVideo = Boolean(parsedVideo) && mediaView === 'video';
  const showMediaStrip = Boolean(parsedVideo) || galleryImages.length > 1;

  const reviews = product.reviews ?? [];
  const averageRating =
    reviews.length > 0
      ? reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length
      : 0;

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setReviewError(null);
    setReviewSuccess(null);
    if (comment.trim().length < 2) {
      setReviewError('Please write a short review comment.');
      return;
    }
    setSubmittingReview(true);
    try {
      await onSubmitReview(product, {
        author: author.trim() || 'Verified Shopper',
        rating,
        comment: comment.trim(),
      });
      setComment('');
      setRating(5);
      setReviewSuccess('Thank you! Your review has been added.');
    } catch (err) {
      setReviewError(
        err instanceof Error ? err.message : 'Could not save your review.'
      );
    } finally {
      setSubmittingReview(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1E122B]/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdp-title"
    >
      <div className="relative w-full max-w-3xl max-h-[90vh] overflow-y-auto bg-white border border-[#E8DFF0] rounded-2xl shadow-xl">
        <button
          type="button"
          onClick={onClose}
          className="sticky top-3.5 float-right mr-3.5 mt-3.5 z-10 w-10 h-10 rounded-full bg-white/95 border border-[#E8DFF0] text-[#1E122B] hover:bg-[#F4EFF8] inline-flex items-center justify-center cursor-pointer shadow-xs"
          aria-label="Close product details"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="grid grid-cols-1 md:grid-cols-2">
          {/* Left: Product Video (Optional) + Image & Thumbnails */}
          <div className="bg-[#F4EFF8] flex flex-col">
            <div className="relative aspect-[4/3] md:flex-1 md:min-h-[300px] w-full overflow-hidden">
              {showingVideo && parsedVideo ? (
                isVideoPlaying ? (
                  parsedVideo.isDirectVideo ? (
                    <video
                      src={parsedVideo.embedUrl}
                      poster={galleryImages[0] || undefined}
                      controls
                      autoPlay
                      playsInline
                      className="w-full h-full object-contain bg-black"
                    />
                  ) : (
                    <iframe
                      src={parsedVideo.embedUrl}
                      title={`${product.name} video`}
                      className="w-full h-full border-0 bg-black"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                      allowFullScreen
                    />
                  )
                ) : (
                  <button
                    type="button"
                    onClick={() => setIsVideoPlaying(true)}
                    aria-label={`Play video for ${product.name}`}
                    className="relative w-full h-full block group cursor-pointer bg-[#1E122B]"
                  >
                    {parsedVideo.isDirectVideo ? (
                      <video
                        src={parsedVideo.embedUrl}
                        poster={galleryImages[0] || undefined}
                        muted
                        playsInline
                        preload="metadata"
                        className="w-full h-full object-cover opacity-90"
                      />
                    ) : galleryImages[0] ? (
                      <img
                        src={galleryImages[0]}
                        alt={`${product.name} video preview`}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover opacity-90"
                      />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-br from-[#2B124C] to-[#1E122B]" />
                    )}
                    <div className="absolute inset-0 bg-[#1E122B]/30 group-hover:bg-[#1E122B]/40 transition-colors flex flex-col items-center justify-center gap-2">
                      <span className="w-12 h-12 rounded-full bg-[#5B21B6]/95 border-2 border-[#C9972C] text-white inline-flex items-center justify-center shadow-lg transition-transform group-hover:scale-105">
                        <Play className="w-5 h-5 fill-white text-white ml-0.5" aria-hidden="true" />
                      </span>
                      <span className="px-2.5 py-0.5 rounded bg-[#1E122B]/80 text-white text-xs font-semibold">
                        Tap to Play Video
                      </span>
                    </div>
                  </button>
                )
              ) : !imgError && activeImageUrl ? (
                <img
                  src={activeImageUrl}
                  alt={product.name}
                  referrerPolicy="no-referrer"
                  onError={() => setImgError(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full min-h-[260px] flex flex-col items-center justify-center p-8 text-center">
                  <Sparkles className="w-8 h-8 text-[#9A6E15] mb-2" aria-hidden="true" />
                  <span className="font-display text-base font-semibold text-[#1E122B]">
                    {product.name}
                  </span>
                </div>
              )}
            </div>

            {showMediaStrip && (
              <div
                className="flex items-center gap-2 p-3 bg-white border-t border-[#E8DFF0] overflow-x-auto"
                role="group"
                aria-label="Product video and picture thumbnails"
              >
                {parsedVideo && (
                  <button
                    type="button"
                    onClick={() => {
                      setMediaView('video');
                    }}
                    aria-label={`View video of ${product.name}`}
                    aria-pressed={showingVideo}
                    className={`relative w-14 h-14 shrink-0 rounded-lg overflow-hidden border-2 transition-all cursor-pointer bg-[#1E122B] ${
                      showingVideo
                        ? 'border-[#5B21B6] ring-2 ring-[#C9972C]/70'
                        : 'border-[#E2D6EE] opacity-85 hover:opacity-100 hover:border-[#5B21B6]'
                    }`}
                  >
                    {galleryImages[0] && (
                      <img
                        src={galleryImages[0]}
                        alt={`${product.name} video thumbnail`}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover opacity-70"
                      />
                    )}
                    <span className="absolute inset-0 flex items-center justify-center bg-[#1E122B]/35">
                      <span className="w-6 h-6 rounded-full bg-[#5B21B6] border border-[#C9972C] text-white inline-flex items-center justify-center">
                        <Play className="w-3 h-3 fill-white text-white ml-0.5" aria-hidden="true" />
                      </span>
                    </span>
                  </button>
                )}

                {galleryImages.map((imgSrc, idx) => {
                  const isActive = !showingVideo && idx === safeImageIdx;
                  return (
                    <button
                      key={`${product.id}-thumb-${idx}`}
                      type="button"
                      onClick={() => {
                        setMediaView('image');
                        setIsVideoPlaying(false);
                        setSelectedImageIdx(idx);
                        setImgError(false);
                      }}
                      aria-label={`View picture ${idx + 1} of ${product.name}`}
                      aria-pressed={isActive}
                      className={`w-14 h-14 shrink-0 rounded-lg overflow-hidden border-2 transition-all cursor-pointer bg-[#F4EFF8] ${
                        isActive
                          ? 'border-[#5B21B6] ring-2 ring-[#C9972C]/70'
                          : 'border-[#E2D6EE] opacity-80 hover:opacity-100 hover:border-[#5B21B6]'
                      }`}
                    >
                      <img
                        src={imgSrc}
                        alt={`${product.name} thumbnail ${idx + 1}`}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right: Contiguous Purchase Module */}
          <div className="p-6 sm:p-8 flex flex-col">
            <div className="flex flex-wrap items-center gap-2 text-xs uppercase tracking-wider text-[#6B5B7E] mb-2">
              <span>
                {product.subCategory
                  ? `${product.category} · ${product.subCategory}`
                  : product.category}
              </span>
              <span aria-hidden="true">·</span>
              <span
                className={
                  product.inStock
                    ? 'text-[#7C560A] font-medium'
                    : 'text-[#8B1E3F] font-medium'
                }
              >
                {product.inStock ? 'In Stock' : 'Out of Stock'}
              </span>
            </div>

            <h2
              id="pdp-title"
              className="font-display text-2xl font-semibold text-[#1E122B] leading-snug mb-2"
            >
              {product.name}
            </h2>

            {reviews.length > 0 && (
              <div className="flex items-center gap-1.5 mb-3 text-xs text-[#57486B]">
                <div className="flex items-center gap-0.5" aria-hidden="true">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <Star
                      key={star}
                      className={`w-3.5 h-3.5 ${
                        star <= Math.round(averageRating)
                          ? 'fill-[#C9972C] text-[#C9972C]'
                          : 'text-[#D4C3E8]'
                      }`}
                    />
                  ))}
                </div>
                <span className="font-semibold text-[#1E122B] tabular-nums">
                  {averageRating.toFixed(1)}
                </span>
                <span>
                  ({reviews.length} {reviews.length === 1 ? 'review' : 'reviews'})
                </span>
              </div>
            )}

            <div className="flex items-baseline gap-3 mb-4">
              <p className="text-2xl font-bold text-[#5B21B6] tabular-nums">
                {formatNaira(product.priceNgn)}
              </p>
              {product.oldPriceNgn && product.oldPriceNgn > product.priceNgn && (
                <p className="text-base text-[#7A6B8D] line-through tabular-nums">
                  {formatNaira(product.oldPriceNgn)}
                </p>
              )}
            </div>

            {product.sizes && (
              <div className="mb-3 px-3 py-2 rounded-lg bg-[#F4EFF8] border border-[#E2D6EE] text-xs font-medium text-[#4C1D95]">
                Available Sizes:{' '}
                <span className="text-[#1E122B]">{product.sizes}</span>
              </div>
            )}

            <p className="text-sm text-[#57486B] leading-relaxed mb-6">
              {product.description}
            </p>

            <div className="mt-auto space-y-3 pt-4 border-t border-[#E8DFF0]">
              <p className="text-xs text-[#6B5B7E]">
                Nationwide delivery available across Lagos, Ogun, Oyo, Abuja, Port Harcourt, and all Nigerian states.
              </p>

              <button
                type="button"
                disabled={!product.inStock}
                onClick={() => {
                  onAddToCart(product);
                  onClose();
                }}
                className="w-full h-11 px-5 rounded-lg bg-[#5B21B6] text-white text-sm font-semibold hover:bg-[#4C1D95] disabled:bg-[#EAE4F0] disabled:text-[#7D6E8F] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <ShoppingBag className="w-4 h-4" aria-hidden="true" />
                <span>
                  {product.inStock ? 'Add to Cart' : 'Currently Out of Stock'}
                </span>
              </button>

              <div className="grid grid-cols-2 gap-2.5">
                <a
                  href={buildAskQuestionWhatsAppUrl(product, storeSettings)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-10 px-3 rounded-lg border border-[#D4C3E8] bg-[#FAF8FB] hover:border-[#5B21B6] hover:bg-[#F4EFF8] text-[#1E122B] text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <MessageCircle className="w-4 h-4 text-[#5B21B6] shrink-0" aria-hidden="true" />
                  <span>Ask a question</span>
                </a>

                <button
                  type="button"
                  onClick={() => onShareProduct?.(product)}
                  aria-label={`Share ${product.name}`}
                  className="h-10 px-3 rounded-lg border border-[#D4C3E8] bg-[#FAF8FB] hover:border-[#5B21B6] hover:bg-[#F4EFF8] text-[#5B21B6] text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Share2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Share</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Customer Ratings & Reviews Section */}
        <div className="border-t border-[#E8DFF0] bg-[#FAF8FB] p-6 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-lg font-semibold text-[#1E122B]">
                Customer Reviews &amp; Ratings
              </h3>
              <p className="text-xs text-[#57486B]">
                {reviews.length === 0
                  ? 'Be the first customer to rate and review this item.'
                  : `Average ${averageRating.toFixed(1)} out of 5 stars (${reviews.length} ${
                      reviews.length === 1 ? 'review' : 'reviews'
                    })`}
              </p>
            </div>
          </div>

          {/* Add Review Form */}
          <form
            onSubmit={(e) => void handleReviewSubmit(e)}
            className="bg-white border border-[#E8DFF0] rounded-xl p-4 sm:p-5 space-y-3.5"
          >
            {reviewError && (
              <div
                role="alert"
                className="p-2.5 rounded-lg bg-[#FDF2F4] border border-[#F5C2C7] text-xs text-[#842029]"
              >
                {reviewError}
              </div>
            )}
            {reviewSuccess && (
              <div
                role="status"
                className="p-2.5 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] text-xs text-[#065F46]"
              >
                {reviewSuccess}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="block text-xs font-semibold text-[#1E122B] mb-1">
                  Your Star Rating *
                </span>
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map((star) => {
                    const active = star <= (hoverRating || rating);
                    return (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setRating(star)}
                        onMouseEnter={() => setHoverRating(star)}
                        onMouseLeave={() => setHoverRating(0)}
                        aria-label={`Rate ${star} ${star === 1 ? 'star' : 'stars'}`}
                        className="p-1 cursor-pointer transition-transform hover:scale-110"
                      >
                        <Star
                          className={`w-5 h-5 ${
                            active
                              ? 'fill-[#C9972C] text-[#C9972C]'
                              : 'text-[#D4C3E8]'
                          }`}
                        />
                      </button>
                    );
                  })}
                  <span className="ml-1.5 text-xs font-semibold text-[#57486B] tabular-nums">
                    {rating}/5
                  </span>
                </div>
              </div>

              <div className="flex-1 min-w-[180px]">
                <label
                  htmlFor="review-author"
                  className="block text-xs font-semibold text-[#1E122B] mb-1"
                >
                  Your Name
                </label>
                <input
                  id="review-author"
                  type="text"
                  maxLength={80}
                  value={author}
                  onChange={(e) => setAuthor(e.target.value)}
                  placeholder="e.g. Tunde A."
                  className="w-full h-9 px-3 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg focus:outline-none focus:border-[#5B21B6] focus:bg-white"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="review-comment"
                className="block text-xs font-semibold text-[#1E122B] mb-1"
              >
                Review Comment *
              </label>
              <textarea
                id="review-comment"
                required
                minLength={2}
                maxLength={400}
                rows={2}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Share quality, fit, freshness, or delivery feedback..."
                className="w-full p-3 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg focus:outline-none focus:border-[#5B21B6] focus:bg-white resize-none"
              />
            </div>

            <button
              type="submit"
              disabled={submittingReview}
              className="h-9 px-4 bg-[#5B21B6] text-white text-xs sm:text-sm font-semibold rounded-lg hover:bg-[#4C1D95] disabled:opacity-60 transition-colors cursor-pointer"
            >
              {submittingReview ? 'Submitting...' : 'Submit Review'}
            </button>
          </form>

          {/* Existing Reviews List */}
          {reviews.length > 0 && (
            <div className="space-y-3">
              {reviews.map((rev) => (
                <div
                  key={rev.id}
                  className="bg-white border border-[#E8DFF0] rounded-xl p-4 space-y-1.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-[#1E122B]">
                        {rev.author}
                      </span>
                      <div className="flex items-center gap-0.5" aria-label={`${rev.rating} out of 5 stars`}>
                        {[1, 2, 3, 4, 5].map((star) => (
                          <Star
                            key={star}
                            className={`w-3.5 h-3.5 ${
                              star <= rev.rating
                                ? 'fill-[#C9972C] text-[#C9972C]'
                                : 'text-[#D4C3E8]'
                            }`}
                          />
                        ))}
                      </div>
                    </div>
                    <span className="text-[11px] text-[#7A6B8D]">
                      {new Date(rev.createdAt).toLocaleDateString('en-NG')}
                    </span>
                  </div>
                  <p className="text-sm text-[#57486B] leading-relaxed">
                    {rev.comment}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
