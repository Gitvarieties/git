import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { STORE_CONTACT, type BannersConfig } from '../types';

interface WelcomeModalProps {
  isOpen: boolean;
  onClose: () => void;
  onShopCollection?: () => void;
  bannersConfig?: BannersConfig;
}

const CLOSE_VOICE_TEXT =
  'Welcome to Git Varieties and Essentials Store. Thank you for visiting.';
const SHOP_NOW_VOICE_TEXT =
  'Welcome to Git Varieties and Essentials Store. Shop Smart, Live Better. Quality Products, Great Prices.';

function pickFriendlyEnglishFemaleVoice(): SpeechSynthesisVoice | null {
  try {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return null;
    }
    const voices = window.speechSynthesis.getVoices();
    if (!voices || !voices.length) return null;

    const englishVoices = voices.filter((v) =>
      v.lang.toLowerCase().startsWith('en')
    );
    const pool = englishVoices.length > 0 ? englishVoices : voices;

    const femaleMatch = pool.find((v) =>
      /female|samantha|victoria|karen|moira|tessa|fiona|zira|susan|hazel|aria|jenny|libby|sonia|google uk english female|google us english/i.test(
        v.name
      )
    );
    return femaleMatch ?? pool[0] ?? null;
  } catch {
    return null;
  }
}

function speakWelcomeVoice(text: string): void {
  try {
    if (
      typeof window === 'undefined' ||
      !('speechSynthesis' in window) ||
      typeof SpeechSynthesisUtterance === 'undefined'
    ) {
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'en-US';
    utterance.rate = 0.96;
    utterance.pitch = 1.05;
    const voice = pickFriendlyEnglishFemaleVoice();
    if (voice) {
      utterance.voice = voice;
    }
    window.speechSynthesis.speak(utterance);
  } catch {
    // Voice errors must never block closing or navigating
  }
}

export function WelcomeModal({
  isOpen,
  onClose,
  onShopCollection,
  bannersConfig,
}: WelcomeModalProps) {
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => {
    try {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        return;
      }
      const handleVoicesChanged = () => {
        try {
          window.speechSynthesis.getVoices();
        } catch {
          // Ignore voice list errors
        }
      };
      window.speechSynthesis.addEventListener?.(
        'voiceschanged',
        handleVoicesChanged
      );
      return () => {
        window.speechSynthesis.removeEventListener?.(
          'voiceschanged',
          handleVoicesChanged
        );
      };
    } catch {
      return undefined;
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const handleCloseWithVoice = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    speakWelcomeVoice(CLOSE_VOICE_TEXT);
    onClose();
  };

  const handleShopCollection = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    speakWelcomeVoice(SHOP_NOW_VOICE_TEXT);
    onClose();
    onShopCollection?.();
  };

  const flyerSrc =
    bannersConfig?.popupImageUrl || STORE_CONTACT.welcomePopupImagePath;
  const showFallbackBanner = !flyerSrc || imageFailed;

  useEffect(() => {
    setImageFailed(false);
  }, [flyerSrc]);

  if (!isOpen) return null;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[9990] flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Git Varieties and Essentials Store Welcome Popup"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-[min(90vw,440px)] flex flex-col items-center gap-3.5"
      >
        {/* Centered Welcome Picture Modal with Top-Right X Close Button */}
        <div className="relative w-full aspect-square rounded-[20px] overflow-hidden shadow-2xl bg-[#4C1D95] border-2 border-[#C9972C]/60">
          <button
            type="button"
            onClick={handleCloseWithVoice}
            className="absolute top-3 right-3 z-[9999] w-9 h-9 inline-flex items-center justify-center rounded-full bg-white text-black shadow-lg border border-black/15 hover:bg-[#F4EFF8] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#C9972C]"
            aria-label="Close welcome popup"
            title="Close"
          >
            <X className="w-5 h-5 stroke-[2.5]" />
          </button>

          {!showFallbackBanner ? (
            <img
              src={flyerSrc}
              alt="Git Varieties and Essentials Store Welcome Flyer"
              referrerPolicy="no-referrer"
              onError={() => setImageFailed(true)}
              className="w-full h-full object-cover block"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-[#4C1D95] via-[#5B21B6] to-[#2E1065] text-white flex flex-col items-center justify-center p-8 text-center">
              <p className="text-xs uppercase tracking-[0.2em] text-[#FCD34D] font-bold mb-3">
                Shop Smart, Live Better
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight leading-tight">
                {bannersConfig?.popupFallbackTitle ||
                  'GIT VARIETIES AND ESSENTIALS STORE'}
              </h2>
              <p className="mt-3 text-sm text-white/90 max-w-xs">
                {bannersConfig?.popupFallbackSubtitle ||
                  'Household Essentials, Fashion, Food Items, Grocery, Toiletries & More at affordable prices.'}
              </p>
            </div>
          )}
        </div>

        {/* Shop Now Button Below Popup */}
        <button
          type="button"
          onClick={handleShopCollection}
          className="h-11 px-8 bg-[#5B21B6] hover:bg-[#4C1D95] text-white text-sm font-semibold rounded-full shadow-xl border border-[#FCD34D]/70 transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#C9972C]"
        >
          {bannersConfig?.popupButtonText || 'Shop Now'}
        </button>
      </div>
    </div>
  );
}
