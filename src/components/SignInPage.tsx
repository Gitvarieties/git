import React, { useState } from 'react';
import { Eye, EyeOff, Lock, Mail, MapPin, Phone, UserCheck } from 'lucide-react';
import {
  sendPasswordReset,
  signInWithEmailPassword,
  signInWithGoogleAccount,
} from '../lib/storeService';
import { DEFAULT_STORE_SETTINGS, type StoreSettings } from '../types';
import { WhatsAppIcon } from './SocialIcons';

interface SignInPageProps {
  onNavigateToSignUp: () => void;
  onAuthSuccess: () => void;
  authPromptMessage?: string | null;
  storeSettings?: StoreSettings;
}

export function SignInPage({
  onNavigateToSignUp,
  onAuthSuccess,
  authPromptMessage = null,
  storeSettings = DEFAULT_STORE_SETTINGS,
}: SignInPageProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [resetMode, setResetMode] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetSending, setResetSending] = useState(false);
  const [resetSuccessMsg, setResetSuccessMsg] = useState<string | null>(null);

  const handleSignInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setResetSuccessMsg(null);
    setLoading(true);
    try {
      await signInWithEmailPassword(email, password);
      setPassword('');
      onAuthSuccess();
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Unable to sign in. Please check your email and password.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setResetSuccessMsg(null);
    setResetSending(true);
    try {
      const targetEmail = (resetEmail || email).trim().toLowerCase();
      await sendPasswordReset(targetEmail);
      setResetSuccessMsg(
        `Password reset link sent to ${targetEmail}. Please check your inbox and spam folder.`
      );
      setResetMode(false);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Could not send password reset link. Please verify your email address.'
      );
    } finally {
      setResetSending(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setErrorMessage(null);
    setResetSuccessMsg(null);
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
            <UserCheck className="w-5 h-5" />
          </div>
          <p className="text-xs uppercase tracking-[0.18em] text-[#9A6E15] font-semibold mb-1">
            {storeSettings.brandName}
          </p>
          <h1 className="font-display text-2xl font-semibold text-[#1E122B]">
            Welcome Back
          </h1>
          <p className="text-sm text-[#57486B] mt-1">
            Sign in to view your profile, saved items, and order history on any device.
          </p>
        </div>

        {authPromptMessage && !errorMessage && !resetSuccessMsg && (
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

        {resetSuccessMsg && (
          <div
            role="status"
            className="mb-4 p-3 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] text-xs text-[#065F46]"
          >
            {resetSuccessMsg}
          </div>
        )}

        {resetMode ? (
          <form onSubmit={handleForgotPasswordSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="reset-email"
                className="block text-xs font-semibold text-[#1E122B] mb-1"
              >
                Account Email Address *
              </label>
              <div className="relative">
                <Mail
                  className="w-4 h-4 text-[#7A6B8D] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="reset-email"
                  type="email"
                  required
                  maxLength={150}
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full h-11 pl-9 pr-3.5 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg focus:outline-none focus:border-[#5B21B6] focus:bg-white"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={resetSending}
              className="w-full h-11 px-4 bg-[#5B21B6] text-white text-sm font-semibold rounded-lg hover:bg-[#4C1D95] disabled:opacity-60 transition-colors cursor-pointer"
            >
              {resetSending ? 'Sending Reset Link...' : 'Send Password Reset Link'}
            </button>

            <button
              type="button"
              onClick={() => {
                setResetMode(false);
                setErrorMessage(null);
              }}
              className="w-full h-10 text-xs font-semibold text-[#5B21B6] hover:underline cursor-pointer"
            >
              Back to Sign In
            </button>
          </form>
        ) : (
          <form onSubmit={handleSignInSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="signin-email"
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
                  id="signin-email"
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
              <div className="flex items-center justify-between mb-1">
                <label
                  htmlFor="signin-password"
                  className="block text-xs font-semibold text-[#1E122B]"
                >
                  Password *
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setResetEmail(email);
                    setResetMode(true);
                    setErrorMessage(null);
                    setResetSuccessMsg(null);
                  }}
                  className="text-xs font-semibold text-[#5B21B6] hover:underline cursor-pointer"
                >
                  Forgot Password?
                </button>
              </div>
              <div className="relative">
                <Lock
                  className="w-4 h-4 text-[#7A6B8D] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="signin-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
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

            <button
              type="submit"
              disabled={loading}
              className="w-full h-11 px-4 bg-[#5B21B6] text-white text-sm font-semibold rounded-lg hover:bg-[#4C1D95] disabled:opacity-60 transition-colors cursor-pointer"
            >
              {loading ? 'Signing In...' : 'Sign In'}
            </button>
          </form>
        )}

        <p className="mt-4 text-center text-xs text-[#57486B]">
          Don&apos;t have an account?{' '}
          <button
            type="button"
            onClick={onNavigateToSignUp}
            className="font-semibold text-[#5B21B6] hover:underline cursor-pointer"
          >
            Create Account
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
            disabled={loading || resetSending}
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
