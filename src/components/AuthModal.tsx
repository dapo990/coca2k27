'use client';

import React, { useEffect, useState } from 'react';
import { Loader2, Lock, ShieldCheck, User, UserPlus, X } from 'lucide-react';
import { useStore } from './StoreProvider';

export function AuthModal() {
  const { isAuthModalOpen, setAuthModalOpen, login, register, storageMode } = useStore();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isAuthModalOpen) return;
    setErrorMsg(null);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setAuthModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isAuthModalOpen, setAuthModalOpen]);

  if (!isAuthModalOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (mode === 'register') {
      const trimmedUser = username.trim();
      if (/[A-Z]/.test(trimmedUser)) {
        setErrorMsg(
          'Tên đăng nhập không được chứa chữ in hoa (chỉ gồm chữ thường a–z, số hoặc dấu . _ -)'
        );
        return;
      }
    }
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await login(username, password);
      } else {
        await register({ username, password, displayName });
      }
      setUsername('');
      setDisplayName('');
      setPassword('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Có lỗi xảy ra');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      onClick={() => setAuthModalOpen(false)}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 p-0 sm:p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={mode === 'login' ? 'Đăng nhập tài khoản' : 'Tạo tài khoản mới'}
        className="pb-safe relative w-full max-w-md rounded-t-2xl sm:rounded-2xl border border-cinema-border bg-cinema-surface p-5 sm:p-6 shadow-2xl space-y-5"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-cinema-text">
              {mode === 'login' ? 'Đăng nhập đồng bộ' : 'Tạo tài khoản mới'}
            </h2>
            <p className="mt-0.5 text-xs text-cinema-muted">
              Lưu lịch sử xem, tập đã xem, yêu thích và danh sách phát theo tài khoản.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setAuthModalOpen(false)}
            aria-label="Đóng hộp thoại tài khoản"
            className="rounded-lg p-1.5 text-cinema-muted hover:bg-cinema-elevated hover:text-cinema-text"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1 rounded-xl border border-cinema-border bg-cinema-bg p-1">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setErrorMsg(null);
            }}
            className={`rounded-lg py-2 text-xs font-semibold transition-colors ${
              mode === 'login'
                ? 'bg-cinema-gold text-cinema-bg font-bold'
                : 'text-cinema-muted hover:text-cinema-text'
            }`}
          >
            Đăng nhập
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setErrorMsg(null);
            }}
            className={`rounded-lg py-2 text-xs font-semibold transition-colors ${
              mode === 'register'
                ? 'bg-cinema-gold text-cinema-bg font-bold'
                : 'text-cinema-muted hover:text-cinema-text'
            }`}
          >
            Tạo tài khoản
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <label className="block space-y-1 text-xs">
            <span className="font-medium text-cinema-muted">Tên đăng nhập</span>
            <div className="relative flex items-center">
              <User className="pointer-events-none absolute left-3 h-4 w-4 text-cinema-muted" />
              <input
                type="text"
                required
                autoComplete="username"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="vd: minh2007 (chữ thường, số, . _ -)"
                className="w-full rounded-xl border border-cinema-border bg-cinema-bg py-2.5 pl-9 pr-3 text-base sm:text-sm text-cinema-text focus:border-cinema-gold focus:outline-none"
              />
            </div>
          </label>

          {mode === 'register' && (
            <label className="block space-y-1 text-xs">
              <span className="font-medium text-cinema-muted">Tên hiển thị (tuỳ chọn)</span>
              <div className="relative flex items-center">
                <UserPlus className="pointer-events-none absolute left-3 h-4 w-4 text-cinema-muted" />
                <input
                  type="text"
                  autoComplete="nickname"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="vd: Coca"
                  className="w-full rounded-xl border border-cinema-border bg-cinema-bg py-2.5 pl-9 pr-3 text-base sm:text-sm text-cinema-text focus:border-cinema-gold focus:outline-none"
                />
              </div>
            </label>
          )}

          <label className="block space-y-1 text-xs">
            <span className="font-medium text-cinema-muted">Mật khẩu</span>
            <div className="relative flex items-center">
              <Lock className="pointer-events-none absolute left-3 h-4 w-4 text-cinema-muted" />
              <input
                type="password"
                required
                minLength={mode === 'register' ? 6 : 1}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'login' ? 'Nhập mật khẩu' : 'Ít nhất 6 ký tự'}
                className="w-full rounded-xl border border-cinema-border bg-cinema-bg py-2.5 pl-9 pr-3 text-base sm:text-sm text-cinema-text focus:border-cinema-gold focus:outline-none"
              />
            </div>
          </label>

          {errorMsg && (
            <p className="rounded-xl border border-cinema-crimson/40 bg-cinema-crimson/10 px-3 py-2 text-xs text-cinema-crimson">
              {errorMsg}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-cinema-gold py-2.5 text-sm font-bold text-cinema-bg hover:bg-cinema-goldHover disabled:opacity-60 transition-colors"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>{mode === 'login' ? 'Đăng nhập' : 'Tạo tài khoản & đồng bộ'}</span>
          </button>
        </form>

        <div className="rounded-xl border border-cinema-border/70 bg-cinema-bg/60 p-3 text-[11px] leading-relaxed text-cinema-muted flex items-start gap-2">
          <ShieldCheck className="h-4 w-4 shrink-0 text-cinema-gold mt-0.5" />
          <div>
            <p>
              Tài khoản giúp tự động lưu &amp; đồng bộ lịch sử xem, phim yêu thích và danh sách phát trên mọi thiết bị.
            </p>
            {storageMode === 'ephemeral' && (
              <p className="mt-1 text-amber-300">
                Lưu ý Vercel: hãy bật Vercel Storage (Upstash Redis) để đồng bộ bền vững đa thiết bị.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
