import React, { useState } from 'react';
import { ShoppingBag, Sparkles, X } from 'lucide-react';
import { formatNaira } from '../data/initialProducts';
import { type Product } from '../types';

interface ProductDetailModalProps {
  product: Product | null;
  onClose: () => void;
  onAddToCart: (product: Product) => void;
}

export function ProductDetailModal({
  product,
  onClose,
  onAddToCart,
}: ProductDetailModalProps) {
  const [imgError, setImgError] = useState(false);

  if (!product) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1E122B]/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdp-title"
    >
      <div className="relative w-full max-w-3xl bg-white border border-[#E8DFF0] rounded-2xl shadow-xl overflow-hidden grid grid-cols-1 md:grid-cols-2">
        <button
          type="button"
          onClick={onClose}
          className="absolute top-3.5 right-3.5 z-10 w-10 h-10 rounded-full bg-white/95 border border-[#E8DFF0] text-[#1E122B] hover:bg-[#F4EFF8] inline-flex items-center justify-center cursor-pointer"
          aria-label="Close product details"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Left: Product Image */}
        <div className="aspect-[4/3] md:aspect-auto md:h-full bg-[#F4EFF8]">
          {!imgError && product.imageUrl ? (
            <img
              src={product.imageUrl}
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

        {/* Right: Contiguous Purchase Module */}
        <div className="p-6 sm:p-8 flex flex-col">
          <div className="flex flex-wrap items-center gap-2 text-xs uppercase tracking-wider text-[#6B5B7E] mb-2">
            <span>
              {product.subCategory
                ? `${product.category} · ${product.subCategory}`
                : product.category}
            </span>
            <span aria-hidden="true">·</span>
            <span className={product.inStock ? 'text-[#7C560A] font-medium' : 'text-[#8B1E3F] font-medium'}>
              {product.inStock ? 'In Stock' : 'Out of Stock'}
            </span>
          </div>

          <h2
            id="pdp-title"
            className="font-display text-2xl font-semibold text-[#1E122B] leading-snug mb-3"
          >
            {product.name}
          </h2>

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
              Available Sizes: <span className="text-[#1E122B]">{product.sizes}</span>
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
              <span>{product.inStock ? 'Add to Cart' : 'Currently Out of Stock'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
