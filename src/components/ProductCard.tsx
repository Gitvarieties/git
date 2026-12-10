import React, { useState } from 'react';
import { Check, Heart, Play, Share2, ShoppingBag, Sparkles, Star } from 'lucide-react';
import { formatNaira } from '../data/initialProducts';
import { type Product } from '../types';

interface ProductCardProps {
  product: Product;
  isSaved?: boolean;
  onToggleSave?: (product: Product) => void;
  onShare?: (product: Product) => void;
  onAddToCart: (product: Product) => void;
  onSelectProduct: (product: Product) => void;
}

export function ProductCard({
  product,
  isSaved = false,
  onToggleSave,
  onShare,
  onAddToCart,
  onSelectProduct,
}: ProductCardProps) {
  const [imgError, setImgError] = useState(false);
  const [justAdded, setJustAdded] = useState(false);

  const handleAdd = () => {
    if (!product.inStock) return;
    onAddToCart(product);
    setJustAdded(true);
    window.setTimeout(() => setJustAdded(false), 1200);
  };

  return (
    <article className="group bg-white border border-[#E8DFF0] rounded-xl overflow-hidden flex flex-col transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
      {/* 4:3 Image Frame */}
      <div className="relative aspect-[4/3] w-full bg-[#F4EFF8] overflow-hidden">
        <button
          type="button"
          onClick={() => onSelectProduct(product)}
          className="w-full h-full text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-[#5B21B6]"
        >
          {!imgError && product.imageUrl ? (
            <img
              src={product.imageUrl}
              alt={product.name}
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
              loading="lazy"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-gradient-to-br from-[#F4EFF8] to-[#EDE4F5]">
              <Sparkles className="w-7 h-7 text-[#9A6E15] mb-2" aria-hidden="true" />
              <span className="font-display text-sm font-semibold text-[#1E122B] line-clamp-2">
                {product.name}
              </span>
            </div>
          )}
        </button>

        {Boolean(product.videoUrl) && (
          <div
            aria-label="Product has video"
            title="Video available"
            className="pointer-events-none absolute top-2.5 left-2.5 w-7 h-7 rounded-full bg-[#1E122B]/80 border border-[#C9972C] text-white flex items-center justify-center shadow-xs"
          >
            <Play className="w-3.5 h-3.5 fill-white text-white ml-0.5" aria-hidden="true" />
          </div>
        )}

        {(onShare || onToggleSave) && (
          <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5">
            {onShare && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onShare(product);
                }}
                aria-label={`Share ${product.name}`}
                title={`Share ${product.name}`}
                className="w-9 h-9 rounded-full bg-white/95 border border-[#E8DFF0] flex items-center justify-center text-[#5B21B6] shadow-xs hover:bg-[#F4EFF8] transition-colors cursor-pointer"
              >
                <Share2 className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
            {onToggleSave && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleSave(product);
                }}
                aria-label={isSaved ? `Remove ${product.name} from saved items` : `Save ${product.name}`}
                className="w-9 h-9 rounded-full bg-white/95 border border-[#E8DFF0] flex items-center justify-center text-[#5B21B6] shadow-xs hover:bg-[#F4EFF8] transition-colors cursor-pointer"
              >
                <Heart
                  className={`w-4 h-4 ${isSaved ? 'fill-[#5B21B6] text-[#5B21B6]' : 'text-[#57486B]'}`}
                />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Card Body */}
      <div className="p-5 flex-1 flex flex-col">
        <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-[#6B5B7E] mb-1.5">
          <span className="truncate">
            {product.subCategory ? product.subCategory : product.category}
          </span>
          <span aria-hidden="true">·</span>
          <span className={`shrink-0 ${product.inStock ? 'text-[#7C560A] font-medium' : 'text-[#8B1E3F] font-medium'}`}>
            {product.inStock ? 'In Stock' : 'Out of Stock'}
          </span>
        </div>

        <button
          type="button"
          onClick={() => onSelectProduct(product)}
          className="text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-[#5B21B6] rounded"
        >
          <h3 className="text-base font-semibold text-[#1E122B] leading-snug line-clamp-2 group-hover:text-[#5B21B6] transition-colors">
            {product.name}
          </h3>
        </button>

        <p className="mt-1.5 text-sm text-[#57486B] line-clamp-2 leading-relaxed">
          {product.description}
        </p>

        {product.sizes && (
          <p className="mt-2 text-xs font-medium text-[#5B21B6]">
            Sizes: <span className="text-[#4A3B5C]">{product.sizes}</span>
          </p>
        )}

        {product.reviews && product.reviews.length > 0 && (
          <div className="mt-2 flex items-center gap-1 text-xs text-[#57486B]">
            <Star className="w-3.5 h-3.5 fill-[#C9972C] text-[#C9972C]" aria-hidden="true" />
            <span className="font-semibold text-[#1E122B] tabular-nums">
              {(
                product.reviews.reduce((sum, r) => sum + r.rating, 0) /
                product.reviews.length
              ).toFixed(1)}
            </span>
            <span>({product.reviews.length})</span>
          </div>
        )}

        <div className="mt-auto pt-4">
          <div className="flex items-baseline gap-2.5 mb-3.5">
            <span className="text-lg font-bold text-[#1E122B] tabular-nums">
              {formatNaira(product.priceNgn)}
            </span>
            {product.oldPriceNgn && product.oldPriceNgn > product.priceNgn && (
              <span className="text-xs text-[#7A6B8D] line-through tabular-nums">
                {formatNaira(product.oldPriceNgn)}
              </span>
            )}
          </div>

          <button
            type="button"
            disabled={!product.inStock}
            onClick={handleAdd}
            className={`w-full h-11 px-4 rounded-lg text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap ${
              !product.inStock
                ? 'bg-[#EAE4F0] text-[#7D6E8F] cursor-not-allowed'
                : justAdded
                ? 'bg-[#8F6510] text-white cursor-pointer'
                : 'bg-[#5B21B6] text-white hover:bg-[#4C1D95] cursor-pointer'
            }`}
          >
            {justAdded ? (
              <>
                <Check className="w-4 h-4" aria-hidden="true" />
                <span>Added to Cart</span>
              </>
            ) : (
              <>
                <ShoppingBag className="w-4 h-4" aria-hidden="true" />
                <span>Add to Cart</span>
              </>
            )}
          </button>
        </div>
      </div>
    </article>
  );
}
