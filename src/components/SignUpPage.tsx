import React, { useState } from 'react';
import {
  Eye,
  EyeOff,
  Lock,
  Mail,
  MapPin,
  Phone,
  User as UserIcon,
  UserPlus,
} from 'lucide-react';
import {
  signInWithGoogleAccount,
  signUpWithEmailPassword,
} from '../lib/storeService';
import { DEFAULT_STORE_SETTINGS, type StoreSettings } from '../types';
import { WhatsAppIcon } from './SocialIcons';

interface SignUpPageProps {
  onNavigateToSignIn: () => void;
  onAuthSuccess: () => void;
  authPromptMessage?: string | null;
  storeSettings?: StoreSettings;
}

export function SignUpPage({
  onNavigateToSignIn,
  onAuthSuccess,
  authPromptMessage = null,
  storeSettings = DEFAULT_STORE_SETTINGS,
}: SignUpPageProps) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSignUpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (name.trim().length < 2) {
      setErrorMessage('Please enter your Full Name.');
      return;
    }
    if (!/^[0-9+\-\s()]{7,24}$/.test(phone.trim())) {
      setErrorMessage('Please enter a valid Phone Number (at least 7 digits).');
      return;
    }
    if (password.length < 6) {
      setErrorMessage('Password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMessage('Passwords do not match. Please check and try again.');
      return;
    }

    setLoading(true);
    try {
      await signUpWithEmailPassword({
        name,
        phone,
        email,
        password,
      });
      setPassword('');
      setConfirmPassword('');
      onAuthSuccess();
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Unable to create your account right now. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setErrorMessage(null);
    setLoading(true);
    try {
      await signInWithGoogleAccount();
      onAuthSuccess();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Google sign-in failed. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="max-w-md mx-auto px-4 py-10 sm:py-14">
      <div className="bg-white border border-[#E8DFF0] rounded-2xl p-6 sm:p-8 shadow-sm">
        <div className="text-center mb-6">
          <div className="w-12 h-12 rounded-xl bg-[#F4EFF8] text-[#5B21B6] flex items-center justify-center mx-auto mb-3">
            <UserPlus className="w-5 h-5" />
          </div>
          <p className="text-xs uppercase tracking-[0.18em] text-[#9A6E15] font-semibold mb-1">
            {storeSettings.brandName}
          </p>
          <h1 className="font-display text-2xl font-semibold text-[#1E122B]">
            Create Account
          </h1>
          <p className="text-sm text-[#57486B] mt-1">
            Create one account to shop, save favorites, and track orders across any device.
          </p>
        </div>

        {authPromptMessage && !errorMessage && (
          <div
            role="status"
            className="mb-4 p-3 rounded-lg bg-[#FFFBEB] border border-[#F3DC96] text-xs font-semibold text-[#7C560A]"
          >
            {authPromptMessage}
          </div>
        )}

        {errorMessage && (
          <div
            role="alert"
            className="mb-4 p-3 rounded-lg bg-[#FDF2F4] border border-[#F5C2C7] text-xs text-[#842029]"
          >
            {errorMessage}
          </div>
        )}

        <form onSubmit={handleSignUpSubmit} className="space-y-3.5">
          <div>
            <label
              htmlFor="signup-name"
              className="block text-xs font-semibold text-[#1E122B] mb-1"
            >
              Full Name *
            </label>
            <div className="relative">
              <UserIcon
                className="w-4 h-4 text-[#7A6B8D] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="signup-name"
                type="text"
                autoComplete="name"
                required
                minLength={2}
                maxLength={100}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Folake Adeyemi"
                className="w-full h-11 pl-9 pr-3.5 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg focus:outline-none focus:border-[#5B21B6] focus:bg-white"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="signup-phone"
              className="block text-xs font-semibold text-[#1E122B] mb-1"
            >
              Phone Number *
            </label>
            <div className="relative">
              <Phone
                className="w-4 h-4 text-[#7A6B8D] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="signup-phone"
                type="tel"
                autoComplete="tel"
                required
                minLength={7}
                maxLength={24}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="e.g. 09164030736"
                className="w-full h-11 pl-9 pr-3.5 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg focus:outline-none focus:border-[#5B21B6] focus:bg-white"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="signup-email"
              className="block text-xs font-semibold text-[#1E122B] mb-1"
            >
              Email Address *
            </label>
            <div className="relative">
              <Mail
                className="w-4 h-4 text-[#7A6B8D] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="signup-email"
                type="email"
                autoComplete="email"
                required
                maxLength={150}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full h-11 pl-9 pr-3.5 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg focus:outline-none focus:border-[#5B21B6] focus:bg-white"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="signup-password"
              className="block text-xs font-semibold text-[#1E122B] mb-1"
            >
              Password * (min 6 characters)
            </label>
            <div className="relative">
              <Lock
                className="w-4 h-4 text-[#7A6B8D] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="signup-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Create a strong password"
                className="w-full h-11 pl-9 pr-10 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg focus:outline-none focus:border-[#5B21B6] focus:bg-white"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#6B5B7E] hover:text-[#1E122B] cursor-pointer"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          <div>
            <label
              htmlFor="signup-confirm-password"
              className="block text-xs font-semibold text-[#1E122B] mb-1"
            >
              Confirm Password *
            </label>
            <div className="relative">
              <Lock
                className="w-4 h-4 text-[#7A6B8D] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="signup-confirm-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                required
                minLength={6}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter your password"
                className="w-full h-11 pl-9 pr-3.5 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg focus:outline-none focus:border-[#5B21B6] focus:bg-white"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full h-11 px-4 mt-1 bg-[#5B21B6] text-white text-sm font-semibold rounded-lg hover:bg-[#4C1D95] disabled:opacity-60 transition-colors cursor-pointer"
          >
            {loading ? 'Creating Account...' : 'Create Account'}
          </button>
        </form>

        <p className="mt-4 text-center text-xs text-[#57486B]">
          Already have an account?{' '}
          <button
            type="button"
            onClick={onNavigateToSignIn}
            className="font-semibold text-[#5B21B6] hover:underline cursor-pointer"
          >
            Sign In
          </button>
        </p>

        <div className="my-5 flex items-center gap-3 text-xs text-[#7A6B8D]">
          <div className="h-px flex-1 bg-[#E8DFF0]" />
          <span>or</span>
          <div className="h-px flex-1 bg-[#E8DFF0]" />
        </div>

        <div className="space-y-2.5">
          <button
            type="button"
            disabled={loading}
            onClick={() => void handleGoogleSignIn()}
            className="w-full h-11 px-4 border border-[#D4C3E8] bg-[#FAF8FB] text-[#1E122B] text-sm font-semibold rounded-lg hover:bg-[#F4EFF8] disabled:opacity-60 transition-colors cursor-pointer"
          >
            Continue with Google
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
              {storeSettings.phones.map((phoneNum, i) => (
                <React.Fragment key={`${phoneNum}-${i}`}>
                  {i > 0 && ' / '}
                  <a
                    href={`tel:${phoneNum}`}
                    className="font-semibold text-[#1E122B] underline"
                  >
                    {phoneNum}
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
