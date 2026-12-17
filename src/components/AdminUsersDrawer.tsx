'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Bell,
  BellOff,
  Check,
  Clock,
  Edit3,
  ExternalLink,
  Gauge,
  Loader2,
  RefreshCw,
  RotateCcw,
  Shield,
  SlidersHorizontal,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  Wifi,
  X,
} from 'lucide-react';
import { useStore } from './StoreProvider';
import type {
  AdminUserListItem,
  DailyTrafficPoint,
  HomeRowSortMode,
  LoginDeviceRecord,
  PlaybackStrategy,
  PublicUser,
  StorageBackendMode,
  TrafficHistorySummary,
  VercelAccountMonitorSnapshot,
  VercelTrafficMetrics,
} from '@/lib/types';

function formatLoginTime(ts: number): string {
  if (!Number.isFinite(ts) || ts <= 0) return '--';
  try {
    return new Date(ts).toLocaleString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: '2-digit',
    });
  } catch {
    return '--';
  }
}

const VERCEL_HOBBY_ORIGIN_LIMIT_BYTES = 10 * 1024 * 1024 * 1024; // 10 GB

function formatByteSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(2)} MB`;
  const gb = mb / 1024;
  return `${gb.toFixed(2)} GB`;
}

function formatSignedByteSize(delta: number): string {
  if (!Number.isFinite(delta) || delta === 0) return '0 B';
  const sign = delta > 0 ? '+' : '-';
  return `${sign}${formatByteSize(Math.abs(delta))}`;
}

function formatShortDay(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}`;
}

interface BrowserSessionTraffic {
  vercelReqs: number;
  vercelBytes: number;
  vercelSegReqs: number;
  vercelSegBytes: number;
  workerReqs: number;
  workerBytes: number;
  cdnReqs: number;
  cdnBytes: number;
  effectiveType?: string;
  downlinkMbps?: number;
  rttMs?: number;
}

interface SpeedDiagnosticsResult {
  downloadMbps: number | null;
  downloadBytes: number;
  downloadMs: number;
  vercelPingMs: number | null;
  workerPingMs: number | null;
  workerOk: boolean | null;
  testedAt: number;
}

const PLAYBACK_STRATEGY_OPTIONS: {
  value: PlaybackStrategy;
  label: string;
  desc: string;
}[] = [
  {
    value: 'save-vercel',
    label: '0 MB qua Vercel (Khuyên dùng)',
    desc: 'Ưu tiên nguồn HLS tải thẳng (KKPhim). Nguồn chặn CORS (Phim4K) tự chuyển Embed sạch để không tốn 10 GB Vercel nếu chưa gắn Cloudflare Worker.',
  },
  {
    value: 'best-quality',
    label: 'Ưu tiên chất lượng cao nhất',
    desc: 'Luôn ưu tiên nguồn độ nét cao nhất (vd: Phim4K 1080p BluRay) và tự dùng Proxy nếu nguồn chặn CORS.',
  },
];

const HOME_SORT_OPTIONS: {
  value: HomeRowSortMode;
  label: string;
  desc: string;
}[] = [
  {
    value: 'random',
    label: 'Ngẫu nhiên (Mặc định)',
    desc: 'Mỗi lần vào hoặc bấm Đổi phim ngẫu nhiên sẽ trộn mới thứ tự các hàng phim.',
  },
  {
    value: 'imdb',
    label: 'Điểm IMDb cao nhất',
    desc: 'Xếp phim điểm IMDb / TMDB cao nhất lên đầu mỗi hàng phim.',
  },
  {
    value: 'year',
    label: 'Năm phát hành mới nhất',
    desc: 'Ưu tiên phim năm sản xuất mới nhất đứng trước trong từng hàng.',
  },
  {
    value: 'name',
    label: 'Tên phim (A → Z)',
    desc: 'Sắp xếp thứ tự bảng chữ cái tiếng Việt từ A đến Z.',
  },
];

export function AdminUsersDrawer() {
  const {
    user,
    setCurrentUser,
    isAdmin,
    isUsersDrawerOpen,
    setUsersDrawerOpen,
    refreshPendingUsersCount,
    refreshVercelMetricsAlert,
    siteSettings,
    updateSiteSettings,
  } = useStore();

  const [tab, setTab] = useState<'users' | 'settings' | 'network' | 'admin'>('users');
  const [filter, setFilter] = useState<'all' | 'pending' | 'approved'>('all');
  const [users, setUsers] = useState<AdminUserListItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [createUsername, setCreateUsername] = useState('');
  const [createDisplayName, setCreateDisplayName] = useState('');
  const [createPassword, setCreatePassword] = useState('');

  const [editingUsername, setEditingUsername] = useState<string | null>(null);
  const [editNewUsername, setEditNewUsername] = useState('');
  const [editDisplayName, setEditDisplayName] = useState('');
  const [editPassword, setEditPassword] = useState('');

  const [adminUsername, setAdminUsername] = useState('');
  const [adminDisplayName, setAdminDisplayName] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [adminLoginHistory, setAdminLoginHistory] = useState<LoginDeviceRecord[]>([]);
  const [expandedLoginUsers, setExpandedLoginUsers] = useState<Record<string, boolean>>({});
  const [workerUrlDraft, setWorkerUrlDraft] = useState('');

  const [vercelMetrics, setVercelMetrics] = useState<VercelTrafficMetrics | null>(null);
  const [vercelTeam, setVercelTeam] = useState<VercelAccountMonitorSnapshot | null>(null);
  const [metricsStorageMode, setMetricsStorageMode] = useState<StorageBackendMode | null>(null);
  const [metricsLoading, setMetricsLoading] = useState(false);
  const [autoWatchMetrics, setAutoWatchMetrics] = useState(true);
  const [browserNotifyEnabled, setBrowserNotifyEnabled] = useState(false);
  const [dismissedAlertBytes, setDismissedAlertBytes] = useState<number | null>(null);
  const lastNotifiedBytesRef = useRef<number>(0);
  const [speedRunning, setSpeedRunning] = useState(false);
  const [speedResult, setSpeedResult] = useState<SpeedDiagnosticsResult | null>(null);
  const [browserNet, setBrowserNet] = useState<BrowserSessionTraffic | null>(null);

  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyDays, setHistoryDays] = useState<7 | 14 | 30>(14);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [historyData, setHistoryData] = useState<{
    points: DailyTrafficPoint[];
    summary: TrafficHistorySummary;
  } | null>(null);

  const captureBrowserTraffic = useCallback(() => {
    if (typeof window === 'undefined' || typeof performance === 'undefined') return;
    const appOrigin = window.location.origin;
    const workerRaw = (siteSettings.segmentProxyUrl || '').trim();
    let workerOrigin = '';
    if (workerRaw) {
      try {
        workerOrigin = new URL(workerRaw).origin;
      } catch {
        workerOrigin = '';
      }
    }

    const entries = performance.getEntriesByType('resource') as PerformanceResourceTiming[];
    let vercelReqs = 0;
    let vercelBytes = 0;
    let vercelSegReqs = 0;
    let vercelSegBytes = 0;
    let workerReqs = 0;
    let workerBytes = 0;
    let cdnReqs = 0;
    let cdnBytes = 0;

    for (const e of entries) {
      const url = e.name || '';
      const size =
        (typeof e.transferSize === 'number' && e.transferSize > 0
          ? e.transferSize
          : typeof e.encodedBodySize === 'number'
            ? e.encodedBodySize
            : 0) || 0;

      if (workerOrigin && url.startsWith(workerOrigin)) {
        workerReqs += 1;
        workerBytes += size;
      } else if (url.startsWith(appOrigin)) {
        vercelReqs += 1;
        vercelBytes += size;
        if (url.includes('/api/proxy/segment')) {
          vercelSegReqs += 1;
          vercelSegBytes += size;
        }
      } else if (
        url.includes('.ts') ||
        url.includes('.m3u8') ||
        url.includes('.png') ||
        url.includes('.mp4') ||
        url.includes('streamvsmov') ||
        url.includes('phim') ||
        url.includes('nguonc')
      ) {
        cdnReqs += 1;
        cdnBytes += size;
      }
    }

    const navConn = (
      navigator as Navigator & {
        connection?: { effectiveType?: string; downlink?: number; rtt?: number };
      }
    ).connection;

    setBrowserNet({
      vercelReqs,
      vercelBytes,
      vercelSegReqs,
      vercelSegBytes,
      workerReqs,
      workerBytes,
      cdnReqs,
      cdnBytes,
      effectiveType: navConn?.effectiveType,
      downlinkMbps: navConn?.downlink,
      rttMs: navConn?.rtt,
    });
  }, [siteSettings.segmentProxyUrl]);

  const loadVercelMetrics = useCallback(
    async (silent = false) => {
      if (!silent) setMetricsLoading(true);
      try {
        const res = await fetch('/api/admin/metrics', { cache: 'no-store' });
        const json = (await res.json().catch(() => ({}))) as {
          metrics?: VercelTrafficMetrics;
          vercelTeam?: VercelAccountMonitorSnapshot;
          storageMode?: StorageBackendMode;
          error?: string;
        };
        if (!res.ok) {
          throw new Error(json.error || 'Không tải được thống kê Vercel');
        }
        if (json.metrics) {
          setVercelMetrics(json.metrics);
          if (
            browserNotifyEnabled &&
            json.metrics.totalProxyBytes > 0 &&
            json.metrics.totalProxyBytes > lastNotifiedBytesRef.current &&
            typeof window !== 'undefined' &&
            'Notification' in window &&
            Notification.permission === 'granted'
          ) {
            lastNotifiedBytesRef.current = json.metrics.totalProxyBytes;
            new Notification('Cảnh báo lưu lượng Vercel vượt 0 MB', {
              body: `Tổng qua Vercel (${json.metrics.month}): ${formatByteSize(
                json.metrics.totalProxyBytes
              )} (Segment: ${formatByteSize(json.metrics.segmentBytes)})`,
            });
          }
        }
        if (json.vercelTeam) setVercelTeam(json.vercelTeam);
        if (json.storageMode) setMetricsStorageMode(json.storageMode);
        captureBrowserTraffic();
        void refreshVercelMetricsAlert();
      } catch (err) {
        if (!silent) {
          setNotice({
            type: 'err',
            text: err instanceof Error ? err.message : 'Lỗi tải thống kê lưu lượng Vercel',
          });
        }
      } finally {
        if (!silent) setMetricsLoading(false);
      }
    },
    [browserNotifyEnabled, captureBrowserTraffic, refreshVercelMetricsAlert]
  );

  const loadTrafficHistory = useCallback(async (days: 7 | 14 | 30) => {
    setHistoryLoading(true);
    setHistoryError(null);
    try {
      const res = await fetch(`/api/admin/metrics/history?days=${days}`, {
        cache: 'no-store',
      });
      const json = (await res.json().catch(() => ({}))) as {
        points?: DailyTrafficPoint[];
        summary?: TrafficHistorySummary;
        error?: string;
      };
      if (!res.ok || !json.points || !json.summary) {
        throw new Error(json.error || 'Không tải được thống kê theo thời gian');
      }
      setHistoryData({ points: json.points, summary: json.summary });
    } catch (err) {
      setHistoryError(
        err instanceof Error ? err.message : 'Lỗi tải thống kê theo thời gian'
      );
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  const runSpeedDiagnostics = useCallback(async () => {
    setNotice(null);
    setSpeedRunning(true);
    try {
      // 1) Measure Vercel API ping + refresh server traffic metrics
      const v0 = performance.now();
      let vercelPingMs: number | null = null;
      try {
        const mRes = await fetch('/api/admin/metrics', { cache: 'no-store' });
        if (mRes.ok) {
          vercelPingMs = Math.round(performance.now() - v0);
          const mJson = (await mRes.json().catch(() => ({}))) as {
            metrics?: VercelTrafficMetrics;
            storageMode?: StorageBackendMode;
          };
          if (mJson.metrics) setVercelMetrics(mJson.metrics);
          if (mJson.storageMode) setMetricsStorageMode(mJson.storageMode);
        }
      } catch {
        vercelPingMs = null;
      }

      // 2) Measure Cloudflare Worker ping (if configured)
      const workerBase = (siteSettings.segmentProxyUrl || '')
        .trim()
        .replace(/\/+$/, '')
        .replace(/\/segment$/i, '');
      let workerPingMs: number | null = null;
      let workerOk: boolean | null = null;
      if (workerBase) {
        const w0 = performance.now();
        try {
          const wRes = await fetch(`${workerBase}/health`, { cache: 'no-store' });
          workerPingMs = Math.round(performance.now() - w0);
          workerOk = wRes.ok;
        } catch {
          workerOk = false;
        }
      }

      // 3) Measure real Internet download speed directly via Cloudflare (0 bytes through Vercel)
      let downloadMbps: number | null = null;
      let downloadBytes = 0;
      let downloadMs = 0;
      for (const byteTarget of [2_000_000, 500_000]) {
        try {
          const t0 = performance.now();
          const res = await fetch(
            `https://speed.cloudflare.com/__down?bytes=${byteTarget}&t=${Date.now()}`,
            { cache: 'no-store' }
          );
          if (!res.ok) continue;
          const buf = await res.arrayBuffer();
          const elapsedMs = Math.max(10, performance.now() - t0);
          downloadBytes = buf.byteLength;
          downloadMs = Math.round(elapsedMs);
          downloadMbps = Number(
            ((downloadBytes * 8) / (elapsedMs / 1000) / 1_000_000).toFixed(2)
          );
          break;
        } catch {
          // Try smaller probe
        }
      }

      captureBrowserTraffic();
      setSpeedResult({
        downloadMbps,
        downloadBytes,
        downloadMs,
        vercelPingMs,
        workerPingMs,
        workerOk,
        testedAt: Date.now(),
      });
    } finally {
      setSpeedRunning(false);
    }
  }, [captureBrowserTraffic, siteSettings.segmentProxyUrl]);

  const handleResetVercelMetrics = async () => {
    setNotice(null);
    setBusyKey('reset-metrics');
    try {
      const res = await fetch('/api/admin/metrics', { method: 'DELETE' });
      const json = (await res.json().catch(() => ({}))) as {
        metrics?: VercelTrafficMetrics;
        vercelTeam?: VercelAccountMonitorSnapshot;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(json.error || 'Không đặt lại được bộ đếm');
      }
      if (json.metrics) setVercelMetrics(json.metrics);
      if (json.vercelTeam) setVercelTeam(json.vercelTeam);
      lastNotifiedBytesRef.current = 0;
      setDismissedAlertBytes(null);
      void refreshVercelMetricsAlert();
      setNotice({ type: 'ok', text: 'Đã đặt lại bộ đếm lưu lượng tháng về 0 B.' });
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Lỗi đặt lại bộ đếm lưu lượng',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/users', { cache: 'no-store' });
      const json = (await res.json().catch(() => ({}))) as {
        users?: AdminUserListItem[];
        adminProfile?: {
          username: string;
          displayName: string;
          loginHistory?: LoginDeviceRecord[];
        };
        error?: string;
      };
      if (!res.ok) {
        throw new Error(json.error || 'Không tải được danh sách tài khoản');
      }
      setUsers(json.users || []);
      if (json.adminProfile) {
        setAdminUsername(json.adminProfile.username);
        setAdminDisplayName(json.adminProfile.displayName);
        setAdminLoginHistory(json.adminProfile.loginHistory || []);
      }
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Lỗi tải danh sách tài khoản',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isUsersDrawerOpen || !isAdmin) return;
    setNotice(null);
    setAdminUsername(user?.username || '');
    setAdminDisplayName(user?.displayName || '');
    setAdminPassword('');
    setWorkerUrlDraft(siteSettings.segmentProxyUrl || '');
    loadUsers();
    void loadVercelMetrics(true);
  }, [
    isUsersDrawerOpen,
    isAdmin,
    loadUsers,
    loadVercelMetrics,
    user?.displayName,
    user?.username,
    siteSettings.segmentProxyUrl,
  ]);

  useEffect(() => {
    if (!isUsersDrawerOpen || !isAdmin || tab !== 'network') return;
    void loadVercelMetrics(false);
    if (!autoWatchMetrics) return;
    const timer = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        return;
      }
      void loadVercelMetrics(true);
    }, 60_000);
    return () => clearInterval(timer);
  }, [isUsersDrawerOpen, isAdmin, tab, autoWatchMetrics, loadVercelMetrics]);

  if (!isUsersDrawerOpen || !isAdmin) return null;

  const pendingCount = users.filter((u) => u.status === 'pending').length;
  const visibleUsers = users.filter((u) =>
    filter === 'all' ? true : u.status === filter
  );

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    if (/[A-Z]/.test(createUsername.trim())) {
      setNotice({
        type: 'err',
        text: 'Tên đăng nhập không được chứa chữ in hoa (chỉ dùng a-z, số, . _ -)',
      });
      return;
    }
    setBusyKey('create');
    try {
      const res = await fetch('/api/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: createUsername,
          displayName: createDisplayName,
          password: createPassword,
          status: 'approved',
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        throw new Error(json.error || 'Không tạo được tài khoản');
      }
      setCreateUsername('');
      setCreateDisplayName('');
      setCreatePassword('');
      setShowCreateForm(false);
      setNotice({ type: 'ok', text: 'Đã tạo tài khoản thường (đã duyệt sẵn).' });
      await loadUsers();
      await refreshPendingUsersCount();
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Lỗi tạo tài khoản',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggleStatus = async (item: AdminUserListItem) => {
    const nextStatus = item.status === 'pending' ? 'approved' : 'pending';
    setNotice(null);
    setBusyKey(`status:${item.username}`);
    try {
      const res = await fetch('/api/admin/users', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetUsername: item.username,
          status: nextStatus,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        throw new Error(json.error || 'Không cập nhật được trạng thái');
      }
      setNotice({
        type: 'ok',
        text:
          nextStatus === 'approved'
            ? `Đã xác nhận tài khoản @${item.username}.`
            : `Đã chuyển @${item.username} về chờ duyệt.`,
      });
      await loadUsers();
      await refreshPendingUsersCount();
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Lỗi cập nhật trạng thái',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const startEditUser = (item: AdminUserListItem) => {
    setEditingUsername(item.username);
    setEditNewUsername(item.username);
    setEditDisplayName(item.displayName);
    setEditPassword('');
    setNotice(null);
  };

  const handleSaveUserEdit = async (targetUsername: string) => {
    setNotice(null);
    if (/[A-Z]/.test(editNewUsername.trim())) {
      setNotice({
        type: 'err',
        text: 'Tên đăng nhập mới không được chứa chữ in hoa',
      });
      return;
    }
    setBusyKey(`edit:${targetUsername}`);
    try {
      const res = await fetch('/api/admin/users', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetUsername,
          newUsername: editNewUsername,
          displayName: editDisplayName,
          password: editPassword || undefined,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        throw new Error(json.error || 'Không lưu được chỉnh sửa');
      }
      setEditingUsername(null);
      setEditPassword('');
      setNotice({ type: 'ok', text: `Đã cập nhật tài khoản @${editNewUsername.trim()}.` });
      await loadUsers();
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Lỗi cập nhật tài khoản',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteUser = async (username: string) => {
    setNotice(null);
    setBusyKey(`del:${username}`);
    try {
      const res = await fetch('/api/admin/users', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        throw new Error(json.error || 'Không xóa được tài khoản');
      }
      setNotice({ type: 'ok', text: `Đã xóa tài khoản @${username}.` });
      await loadUsers();
      await refreshPendingUsersCount();
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Lỗi xóa tài khoản',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleSaveAdminProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    if (/[A-Z]/.test(adminUsername.trim())) {
      setNotice({
        type: 'err',
        text: 'Tên đăng nhập Admin không được chứa chữ in hoa',
      });
      return;
    }
    setBusyKey('admin-profile');
    try {
      const res = await fetch('/api/admin/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: adminUsername,
          displayName: adminDisplayName,
          password: adminPassword || undefined,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        user?: PublicUser;
        error?: string;
      };
      if (!res.ok || !json.user) {
        throw new Error(json.error || 'Không cập nhật được hồ sơ Admin');
      }
      setCurrentUser(json.user);
      setAdminUsername(json.user.username);
      setAdminDisplayName(json.user.displayName);
      setAdminPassword('');
      setNotice({ type: 'ok', text: 'Đã cập nhật thông tin tài khoản Admin.' });
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Lỗi cập nhật hồ sơ Admin',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleSelectHomeSort = async (mode: HomeRowSortMode) => {
    setNotice(null);
    setBusyKey(`sort:${mode}`);
    try {
      await updateSiteSettings({ homeRowSort: mode });
      setNotice({
        type: 'ok',
        text: 'Đã áp dụng kiểu sắp xếp cho toàn bộ các hàng phim trên trang chủ.',
      });
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Lỗi lưu cài đặt trang chủ',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleSelectPlaybackStrategy = async (strategy: PlaybackStrategy) => {
    setNotice(null);
    setBusyKey(`strategy:${strategy}`);
    try {
      await updateSiteSettings({ playbackStrategy: strategy });
      setNotice({
        type: 'ok',
        text:
          strategy === 'save-vercel'
            ? 'Đã bật chế độ tối ưu 0 MB qua Vercel cho mọi tài khoản.'
            : 'Đã bật chế độ ưu tiên chất lượng cao nhất.',
      });
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Lỗi lưu chế độ phát phim',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleSaveWorkerUrl = async (nextUrl: string) => {
    setNotice(null);
    const trimmed = nextUrl.trim();
    if (trimmed && !/^https?:\/\/.+/i.test(trimmed)) {
      setNotice({
        type: 'err',
        text: 'URL Cloudflare Worker phải bắt đầu bằng https:// hoặc http://',
      });
      return;
    }
    setBusyKey('worker-url');
    try {
      const updated = await updateSiteSettings({ segmentProxyUrl: trimmed });
      setWorkerUrlDraft(updated.segmentProxyUrl || '');
      setNotice({
        type: 'ok',
        text: updated.segmentProxyUrl
          ? 'Đã lưu Cloudflare Worker — kể cả Phim4K HLS giờ sẽ chạy 0 MB qua Vercel!'
          : 'Đã xóa Cloudflare Worker ngoài, quay về chế độ tiết kiệm mặc định.',
      });
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Lỗi lưu URL Worker',
      });
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div
      onClick={() => setUsersDrawerOpen(false)}
      className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-sm"
    >
      <aside
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Quản lý tài khoản và cài đặt Admin"
        data-admin-users-drawer="true"
        className="flex h-full w-full max-w-xl flex-col border-l border-cinema-border bg-cinema-surface shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-cinema-border px-5 py-4">
          <div className="flex items-center gap-2.5">
            <Users className="h-5 w-5 text-cinema-gold" />
            <div>
              <h2 className="text-lg font-bold text-cinema-text">Quản lý &amp; Cài đặt Admin</h2>
              <p className="text-xs text-cinema-muted">
                Duyệt/sửa tài khoản, cài đặt sắp xếp trang chủ và hồ sơ Admin
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setUsersDrawerOpen(false)}
            aria-label="Đóng quản lý tài khoản"
            className="rounded-lg p-1.5 text-cinema-muted hover:bg-cinema-elevated hover:text-cinema-text"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 border-b border-cinema-border bg-cinema-bg/60 px-4 py-2.5">
          <button
            type="button"
            onClick={() => {
              setTab('users');
              setNotice(null);
            }}
            className={`inline-flex items-center justify-center gap-1 rounded-xl py-2 px-1 text-[11px] sm:text-xs font-semibold transition-colors ${
              tab === 'users'
                ? 'bg-cinema-gold text-cinema-bg font-bold'
                : 'text-cinema-muted hover:text-cinema-text'
            }`}
          >
            <Users className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Tài khoản</span>
            {pendingCount > 0 && (
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                  tab === 'users'
                    ? 'bg-cinema-bg text-cinema-gold'
                    : 'bg-amber-500/20 text-amber-300'
                }`}
              >
                {pendingCount}
              </span>
            )}
          </button>
          <button
            type="button"
            data-admin-settings-tab="true"
            onClick={() => {
              setTab('settings');
              setNotice(null);
            }}
            className={`inline-flex items-center justify-center gap-1 rounded-xl py-2 px-1 text-[11px] sm:text-xs font-semibold transition-colors ${
              tab === 'settings'
                ? 'bg-cinema-gold text-cinema-bg font-bold'
                : 'text-cinema-muted hover:text-cinema-text'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Cài đặt</span>
          </button>
          <button
            type="button"
            data-admin-tab="network"
            onClick={() => {
              setTab('network');
              setNotice(null);
            }}
            className={`inline-flex items-center justify-center gap-1 rounded-xl py-2 px-1 text-[11px] sm:text-xs font-semibold transition-colors ${
              tab === 'network'
                ? 'bg-cinema-gold text-cinema-bg font-bold'
                : 'text-cinema-muted hover:text-cinema-text'
            }`}
          >
            <Activity className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Mạng &amp; Vercel</span>
            {vercelMetrics && vercelMetrics.totalProxyBytes > 0 && (
              <span
                aria-label="Cảnh báo lưu lượng Vercel vượt 0 MB"
                className={`h-2 w-2 shrink-0 rounded-full ${
                  vercelMetrics.segmentBytes > 0
                    ? 'bg-cinema-crimson animate-pulse'
                    : 'bg-amber-400 animate-pulse'
                }`}
              />
            )}
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('admin');
              setNotice(null);
            }}
            className={`inline-flex items-center justify-center gap-1 rounded-xl py-2 px-1 text-[11px] sm:text-xs font-semibold transition-colors ${
              tab === 'admin'
                ? 'bg-cinema-gold text-cinema-bg font-bold'
                : 'text-cinema-muted hover:text-cinema-text'
            }`}
          >
            <Shield className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Admin</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {vercelMetrics &&
            vercelMetrics.totalProxyBytes > 0 &&
            dismissedAlertBytes !== vercelMetrics.totalProxyBytes && (
              <div
                data-vercel-over-zero-alert="true"
                className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
                  vercelMetrics.segmentBytes > 0
                    ? 'border-cinema-crimson/60 bg-cinema-crimson/15 text-red-200'
                    : 'border-amber-500/50 bg-amber-500/15 text-amber-200'
                }`}
              >
                <div className="flex min-w-0 flex-1 items-start gap-2">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                  <div className="space-y-0.5">
                    <p className="font-bold">
                      Cảnh báo: Lưu lượng qua Vercel đã vượt 0 MB (
                      {formatByteSize(vercelMetrics.totalProxyBytes)} /{' '}
                      {vercelMetrics.totalProxyRequests} req)
                    </p>
                    <p className="text-[11px] opacity-90">
                      {vercelMetrics.segmentBytes > 0
                        ? `Cảnh báo nặng: có ${formatByteSize(
                            vercelMetrics.segmentBytes
                          )} phân đoạn video qua Vercel! Kiểm tra Cloudflare Worker.`
                        : `Đang phát sinh ${formatByteSize(
                            vercelMetrics.totalProxyBytes
                          )} qua proxy phụ/API (phân đoạn video: 0 B).`}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {tab !== 'network' && (
                    <button
                      type="button"
                      onClick={() => setTab('network')}
                      className="rounded-lg bg-cinema-gold px-2.5 py-1 text-[11px] font-bold text-cinema-bg hover:bg-cinema-goldHover"
                    >
                      Xem Mạng &amp; Vercel
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busyKey === 'reset-metrics'}
                    onClick={handleResetVercelMetrics}
                    className="rounded-lg border border-white/25 bg-black/30 px-2.5 py-1 text-[11px] font-semibold hover:bg-black/50 disabled:opacity-60"
                  >
                    Reset về 0 B
                  </button>
                  <button
                    type="button"
                    onClick={() => setDismissedAlertBytes(vercelMetrics.totalProxyBytes)}
                    aria-label="Ẩn cảnh báo lưu lượng"
                    className="rounded-lg p-1 opacity-80 hover:opacity-100"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}

          {notice && (
            <div
              className={`rounded-xl border px-3.5 py-2.5 text-xs ${
                notice.type === 'ok'
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                  : 'border-cinema-crimson/40 bg-cinema-crimson/10 text-cinema-crimson'
              }`}
            >
              {notice.text}
            </div>
          )}

          {tab === 'users' ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex rounded-xl border border-cinema-border bg-cinema-bg p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setFilter('all')}
                    className={`rounded-lg px-2.5 py-1.5 font-medium ${
                      filter === 'all'
                        ? 'bg-cinema-gold text-cinema-bg font-bold'
                        : 'text-cinema-muted hover:text-cinema-text'
                    }`}
                  >
                    Tất cả ({users.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilter('pending')}
                    className={`rounded-lg px-2.5 py-1.5 font-medium ${
                      filter === 'pending'
                        ? 'bg-amber-400 text-cinema-bg font-bold'
                        : 'text-cinema-muted hover:text-cinema-text'
                    }`}
                  >
                    Chờ duyệt ({pendingCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilter('approved')}
                    className={`rounded-lg px-2.5 py-1.5 font-medium ${
                      filter === 'approved'
                        ? 'bg-emerald-400 text-cinema-bg font-bold'
                        : 'text-cinema-muted hover:text-cinema-text'
                    }`}
                  >
                    Đã duyệt ({users.length - pendingCount})
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    data-admin-refresh-users="true"
                    disabled={loading}
                    onClick={() => {
                      setNotice(null);
                      void Promise.all([loadUsers(), refreshPendingUsersCount()]);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-cinema-border bg-cinema-bg px-3 py-2 text-xs font-semibold text-cinema-text hover:border-cinema-gold disabled:opacity-60"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                    <span>Làm mới</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowCreateForm((v) => !v)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-cinema-gold px-3 py-2 text-xs font-bold text-cinema-bg hover:bg-cinema-goldHover"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    <span>{showCreateForm ? 'Đóng form' : '+ Tạo tài khoản thường'}</span>
                  </button>
                </div>
              </div>

              {showCreateForm && (
                <form
                  onSubmit={handleCreateUser}
                  className="rounded-xl border border-cinema-gold/40 bg-cinema-bg p-4 space-y-3"
                >
                  <p className="text-xs font-bold text-cinema-gold">
                    Tạo nhanh tài khoản người dùng (được duyệt sẵn)
                  </p>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <input
                      type="text"
                      required
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      value={createUsername}
                      onChange={(e) => setCreateUsername(e.target.value)}
                      placeholder="Tên đăng nhập (chữ thường)"
                      className="rounded-lg border border-cinema-border bg-cinema-surface px-3 py-2 text-xs text-cinema-text focus:border-cinema-gold focus:outline-none"
                    />
                    <input
                      type="text"
                      value={createDisplayName}
                      onChange={(e) => setCreateDisplayName(e.target.value)}
                      placeholder="Tên hiển thị (tuỳ chọn)"
                      className="rounded-lg border border-cinema-border bg-cinema-surface px-3 py-2 text-xs text-cinema-text focus:border-cinema-gold focus:outline-none"
                    />
                  </div>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={createPassword}
                    onChange={(e) => setCreatePassword(e.target.value)}
                    placeholder="Mật khẩu (tối thiểu 6 ký tự)"
                    className="w-full rounded-lg border border-cinema-border bg-cinema-surface px-3 py-2 text-xs text-cinema-text focus:border-cinema-gold focus:outline-none"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowCreateForm(false)}
                      className="rounded-lg border border-cinema-border px-3 py-1.5 text-xs text-cinema-muted hover:text-cinema-text"
                    >
                      Hủy
                    </button>
                    <button
                      type="submit"
                      disabled={busyKey === 'create'}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-cinema-gold px-3.5 py-1.5 text-xs font-bold text-cinema-bg disabled:opacity-60"
                    >
                      {busyKey === 'create' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      <span>Tạo tài khoản</span>
                    </button>
                  </div>
                </form>
              )}

              {loading ? (
                <div className="flex items-center justify-center gap-2 py-10 text-xs text-cinema-muted">
                  <Loader2 className="h-4 w-4 animate-spin text-cinema-gold" />
                  <span>Đang tải danh sách tài khoản...</span>
                </div>
              ) : visibleUsers.length === 0 ? (
                <div className="rounded-xl border border-cinema-border bg-cinema-bg/60 p-8 text-center text-xs text-cinema-muted">
                  Chưa có tài khoản nào trong mục này.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {visibleUsers.map((item) => {
                    const isEditing = editingUsername === item.username;
                    const isPending = item.status === 'pending';
                    return (
                      <div
                        key={item.id}
                        data-admin-user-row={item.username}
                        className={`rounded-xl border p-3.5 space-y-3 ${
                          isPending
                            ? 'border-amber-400/40 bg-amber-500/5'
                            : 'border-cinema-border bg-cinema-bg/70'
                        }`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0">
                            <span className="block truncate text-sm font-bold text-cinema-text">
                              {item.displayName}
                            </span>
                            <p className="mt-0.5 font-mono text-xs text-cinema-muted">
                              @{item.username}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              data-user-status-badge={item.username}
                              className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold ${
                                isPending
                                  ? 'bg-amber-400/20 text-amber-300'
                                  : 'bg-emerald-500/15 text-emerald-400'
                              }`}
                            >
                              {isPending ? (
                                <>
                                  <Clock className="h-3 w-3" />
                                  Chờ duyệt
                                </>
                              ) : (
                                <>
                                  <UserCheck className="h-3 w-3" />
                                  Đã duyệt
                                </>
                              )}
                            </span>

                            <button
                              type="button"
                              disabled={busyKey === `status:${item.username}`}
                              onClick={() => handleToggleStatus(item)}
                              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors disabled:opacity-60 ${
                                isPending
                                  ? 'bg-emerald-500 text-cinema-bg hover:bg-emerald-400'
                                  : 'border border-cinema-border bg-cinema-surface text-cinema-muted hover:border-amber-400/60 hover:text-amber-300'
                              }`}
                            >
                              {busyKey === `status:${item.username}` ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Check className="h-3.5 w-3.5" />
                              )}
                              <span>{isPending ? 'Xác nhận' : 'Tạm khóa'}</span>
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                isEditing ? setEditingUsername(null) : startEditUser(item)
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-cinema-border bg-cinema-surface px-2.5 py-1.5 text-xs font-medium text-cinema-text hover:border-cinema-gold"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                              <span>Sửa</span>
                            </button>

                            <button
                              type="button"
                              disabled={busyKey === `del:${item.username}`}
                              onClick={() => handleDeleteUser(item.username)}
                              aria-label={`Xóa tài khoản ${item.username}`}
                              className="inline-flex items-center rounded-lg border border-cinema-crimson/40 bg-cinema-crimson/10 p-1.5 text-cinema-crimson hover:bg-cinema-crimson/20 disabled:opacity-60"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        <div
                          data-user-login-info={item.username}
                          className="rounded-lg border border-cinema-border/60 bg-cinema-surface/50 px-2.5 py-2 text-[11px] space-y-1"
                        >
                          {item.loginHistory && item.loginHistory.length > 0 ? (
                            <>
                              {(expandedLoginUsers[item.id]
                                ? item.loginHistory
                                : item.loginHistory.slice(0, 1)
                              ).map((dev, devIdx) => (
                                <div
                                  key={`${dev.ip}-${dev.deviceName}-${devIdx}`}
                                  className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5"
                                >
                                  <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                                    <span className="rounded bg-cinema-bg px-1.5 py-0.5 font-mono text-[10px] text-cinema-gold">
                                      {dev.ip}
                                    </span>
                                    <span className="truncate font-medium text-cinema-text">
                                      {dev.deviceName}
                                    </span>
                                    {(dev.city || dev.country) && (
                                      <span className="text-[10px] text-cinema-muted">
                                        ({[dev.city, dev.country].filter(Boolean).join(', ')})
                                      </span>
                                    )}
                                  </div>
                                  <span className="font-mono text-[10px] text-cinema-muted">
                                    {formatLoginTime(dev.lastLoginAt)} · {dev.loginCount} lần
                                  </span>
                                </div>
                              ))}
                              {item.loginHistory.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedLoginUsers((prev) => ({
                                      ...prev,
                                      [item.id]: !prev[item.id],
                                    }))
                                  }
                                  className="text-[10px] font-semibold text-cinema-gold hover:underline"
                                >
                                  {expandedLoginUsers[item.id]
                                    ? 'Thu gọn thiết bị'
                                    : `Xem thêm ${item.loginHistory.length - 1} thiết bị/IP khác`}
                                </button>
                              )}
                            </>
                          ) : (
                            <span className="text-cinema-muted">
                              Chưa ghi nhận thiết bị / IP đăng nhập
                            </span>
                          )}
                        </div>

                        {isEditing && (
                          <div className="space-y-2.5 border-t border-cinema-border/70 pt-3">
                            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                              <label className="block space-y-1 text-[11px] text-cinema-muted">
                                <span>Tên đăng nhập mới</span>
                                <input
                                  type="text"
                                  autoCapitalize="none"
                                  autoCorrect="off"
                                  spellCheck={false}
                                  value={editNewUsername}
                                  onChange={(e) => setEditNewUsername(e.target.value)}
                                  className="w-full rounded-lg border border-cinema-border bg-cinema-surface px-2.5 py-1.5 text-xs text-cinema-text focus:border-cinema-gold focus:outline-none"
                                />
                              </label>
                              <label className="block space-y-1 text-[11px] text-cinema-muted">
                                <span>Tên hiển thị</span>
                                <input
                                  type="text"
                                  value={editDisplayName}
                                  onChange={(e) => setEditDisplayName(e.target.value)}
                                  className="w-full rounded-lg border border-cinema-border bg-cinema-surface px-2.5 py-1.5 text-xs text-cinema-text focus:border-cinema-gold focus:outline-none"
                                />
                              </label>
                            </div>
                            <label className="block space-y-1 text-[11px] text-cinema-muted">
                              <span>Mật khẩu mới (để trống nếu giữ nguyên)</span>
                              <input
                                type="password"
                                minLength={6}
                                value={editPassword}
                                onChange={(e) => setEditPassword(e.target.value)}
                                placeholder="Để trống nếu giữ mật khẩu cũ"
                                className="w-full rounded-lg border border-cinema-border bg-cinema-surface px-2.5 py-1.5 text-xs text-cinema-text focus:border-cinema-gold focus:outline-none"
                              />
                            </label>
                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setEditingUsername(null)}
                                className="rounded-lg border border-cinema-border px-3 py-1.5 text-xs text-cinema-muted hover:text-cinema-text"
                              >
                                Hủy
                              </button>
                              <button
                                type="button"
                                disabled={busyKey === `edit:${item.username}`}
                                onClick={() => handleSaveUserEdit(item.username)}
                                className="inline-flex items-center gap-1 rounded-lg bg-cinema-gold px-3.5 py-1.5 text-xs font-bold text-cinema-bg disabled:opacity-60"
                              >
                                {busyKey === `edit:${item.username}` && (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                )}
                                <span>Lưu</span>
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          ) : tab === 'settings' ? (
            <>
              <div className="rounded-xl border border-cinema-border bg-cinema-bg/70 p-4 space-y-3.5">
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-cinema-gold">
                  Sắp xếp các hàng phim trên trang chủ
                </h3>
                <p className="text-xs text-cinema-muted">
                  Áp dụng chung cho tất cả người xem trên trang chủ và lưu đồng bộ vào cơ sở dữ liệu.
                </p>
              </div>

              <div className="space-y-2">
                {HOME_SORT_OPTIONS.map((opt) => {
                  const selected = siteSettings.homeRowSort === opt.value;
                  const saving = busyKey === `sort:${opt.value}`;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      disabled={Boolean(busyKey)}
                      data-home-sort-option={opt.value}
                      onClick={() => handleSelectHomeSort(opt.value)}
                      className={`flex w-full items-start justify-between gap-3 rounded-xl border p-3.5 text-left transition-colors disabled:opacity-70 ${
                        selected
                          ? 'border-cinema-gold bg-cinema-gold/10'
                          : 'border-cinema-border bg-cinema-surface/80 hover:border-cinema-gold/50'
                      }`}
                    >
                      <div className="space-y-0.5">
                        <p
                          className={`text-sm font-semibold ${
                            selected ? 'text-cinema-gold' : 'text-cinema-text'
                          }`}
                        >
                          {opt.label}
                        </p>
                        <p className="text-xs text-cinema-muted">{opt.desc}</p>
                      </div>
                      <span
                        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                          selected
                            ? 'border-cinema-gold bg-cinema-gold text-cinema-bg'
                            : 'border-cinema-border bg-cinema-bg'
                        }`}
                      >
                        {saving ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : selected ? (
                          <Check className="h-3 w-3" />
                        ) : null}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-4 rounded-xl border border-cinema-border bg-cinema-bg/70 p-4 space-y-3.5">
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-cinema-gold">
                  Chế độ phát &amp; tiết kiệm băng thông Vercel
                </h3>
                <p className="text-xs text-cinema-muted">
                  Giữ hạn mức 10 GB Fast Origin Transfer/tháng của Vercel Free ở mức ~0 MB khi xem phim.
                </p>
              </div>

              <div className="space-y-2">
                {PLAYBACK_STRATEGY_OPTIONS.map((opt) => {
                  const selected =
                    (siteSettings.playbackStrategy || 'save-vercel') === opt.value;
                  const saving = busyKey === `strategy:${opt.value}`;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      disabled={Boolean(busyKey)}
                      data-playback-strategy-option={opt.value}
                      onClick={() => handleSelectPlaybackStrategy(opt.value)}
                      className={`flex w-full items-start justify-between gap-3 rounded-xl border p-3.5 text-left transition-colors disabled:opacity-70 ${
                        selected
                          ? 'border-cinema-gold bg-cinema-gold/10'
                          : 'border-cinema-border bg-cinema-surface/80 hover:border-cinema-gold/50'
                      }`}
                    >
                      <div className="space-y-0.5">
                        <p
                          className={`text-sm font-semibold ${
                            selected ? 'text-cinema-gold' : 'text-cinema-text'
                          }`}
                        >
                          {opt.label}
                        </p>
                        <p className="text-xs text-cinema-muted">{opt.desc}</p>
                      </div>
                      <span
                        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                          selected
                            ? 'border-cinema-gold bg-cinema-gold text-cinema-bg'
                            : 'border-cinema-border bg-cinema-bg'
                        }`}
                      >
                        {saving ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : selected ? (
                          <Check className="h-3 w-3" />
                        ) : null}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="border-t border-cinema-border/70 pt-3.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-bold text-cinema-text">
                    Cloudflare Worker Proxy (tùy chọn — 0 MB Vercel cả cho Phim4K HLS)
                  </p>
                  <span
                    className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                      siteSettings.segmentProxyUrl
                        ? 'bg-emerald-500/15 text-emerald-400'
                        : 'bg-cinema-surface text-cinema-muted'
                    }`}
                  >
                    {siteSettings.segmentProxyUrl
                      ? 'Đang dùng Worker · 0 MB Vercel'
                      : 'Chưa gắn Worker'}
                  </span>
                </div>
                <p className="text-[11px] text-cinema-muted">
                  Deploy thư mục <code className="text-cinema-text">cloudflare-worker/</code> lên Cloudflare Workers (miễn phí, không giới hạn băng thông 10 GB) rồi dán URL vào đây.
                </p>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="url"
                    data-segment-proxy-input="true"
                    value={workerUrlDraft}
                    onChange={(e) => setWorkerUrlDraft(e.target.value)}
                    placeholder="https://phimgop-segment-proxy.ten-cua-ban.workers.dev"
                    className="min-w-0 flex-1 rounded-lg border border-cinema-border bg-cinema-surface px-3 py-2 text-xs text-cinema-text focus:border-cinema-gold focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={Boolean(busyKey)}
                    onClick={() => handleSaveWorkerUrl(workerUrlDraft)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-cinema-gold px-3.5 py-2 text-xs font-bold text-cinema-bg hover:bg-cinema-goldHover disabled:opacity-60"
                  >
                    {busyKey === 'worker-url' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    <span>Lưu Worker</span>
                  </button>
                  {siteSettings.segmentProxyUrl && (
                    <button
                      type="button"
                      disabled={Boolean(busyKey)}
                      onClick={() => handleSaveWorkerUrl('')}
                      className="rounded-lg border border-cinema-border px-3 py-2 text-xs text-cinema-muted hover:text-cinema-crimson"
                    >
                      Xóa
                    </button>
                  )}
                </div>
              </div>
            </div>
            </>
          ) : tab === 'network' ? (
            <div data-admin-network-panel="true" className="space-y-4">
              {/* Section A: Internet Speed & Latency */}
              <div className="rounded-xl border border-cinema-border bg-cinema-bg/70 p-4 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="space-y-0.5">
                    <h3 className="flex items-center gap-1.5 text-sm font-bold text-cinema-gold">
                      <Gauge className="h-4 w-4" />
                      <span>Tốc độ Internet &amp; Độ trễ kết nối</span>
                    </h3>
                    <p className="text-[11px] text-cinema-muted">
                      Đo trực tiếp qua CDN (tốn 0 B qua Vercel).
                    </p>
                  </div>
                  <button
                    type="button"
                    data-speedtest-btn="true"
                    disabled={speedRunning}
                    onClick={runSpeedDiagnostics}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-cinema-gold px-3.5 py-2 text-xs font-bold text-cinema-bg hover:bg-cinema-goldHover disabled:opacity-60"
                  >
                    {speedRunning ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Wifi className="h-3.5 w-3.5" />
                    )}
                    <span>{speedRunning ? 'Đang đo...' : 'Đo tốc độ ngay'}</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  <div
                    data-speedtest-download="true"
                    className="rounded-xl border border-cinema-border bg-cinema-surface/80 p-3 space-y-1"
                  >
                    <p className="text-[11px] text-cinema-muted">Tốc độ tải thực tế</p>
                    <p className="font-mono text-base font-bold text-cinema-text">
                      {speedResult?.downloadMbps !== null && speedResult?.downloadMbps !== undefined
                        ? `${speedResult.downloadMbps} Mbps`
                        : browserNet?.downlinkMbps
                          ? `~${browserNet.downlinkMbps} Mbps`
                          : 'Chưa đo'}
                    </p>
                    <p className="text-[10px] text-cinema-muted">
                      {speedResult?.downloadBytes
                        ? `${formatByteSize(speedResult.downloadBytes)} / ${speedResult.downloadMs}ms`
                        : browserNet?.effectiveType
                          ? `Chuẩn mạng: ${browserNet.effectiveType.toUpperCase()}`
                          : 'Bấm "Đo tốc độ ngay"'}
                    </p>
                  </div>

                  <div
                    data-speedtest-vercel-ping="true"
                    className="rounded-xl border border-cinema-border bg-cinema-surface/80 p-3 space-y-1"
                  >
                    <p className="text-[11px] text-cinema-muted">Ping máy chủ Vercel</p>
                    <p className="font-mono text-base font-bold text-cinema-gold">
                      {speedResult?.vercelPingMs !== null && speedResult?.vercelPingMs !== undefined
                        ? `${speedResult.vercelPingMs} ms`
                        : browserNet?.rttMs
                          ? `~${browserNet.rttMs} ms`
                          : '--'}
                    </p>
                    <p className="text-[10px] text-cinema-muted">API `/api/admin/metrics`</p>
                  </div>

                  <div
                    data-speedtest-worker="true"
                    className="rounded-xl border border-cinema-border bg-cinema-surface/80 p-3 space-y-1"
                  >
                    <p className="text-[11px] text-cinema-muted">Cloudflare Worker</p>
                    <p
                      className={`font-mono text-base font-bold ${
                        speedResult?.workerOk === true
                          ? 'text-emerald-400'
                          : speedResult?.workerOk === false
                            ? 'text-cinema-crimson'
                            : 'text-cinema-text'
                      }`}
                    >
                      {!siteSettings.segmentProxyUrl
                        ? 'Chưa gắn'
                        : speedResult?.workerOk === true
                          ? `Online · ${speedResult.workerPingMs} ms`
                          : speedResult?.workerOk === false
                            ? 'Lỗi kết nối'
                            : 'Đã gắn'}
                    </p>
                    <p className="truncate text-[10px] text-cinema-muted">
                      {siteSettings.segmentProxyUrl || 'Đang dùng chế độ tiết kiệm'}
                    </p>
                  </div>
                </div>
              </div>

              {/* Section B: Persistent Monthly Vercel Proxy Counters + ak-1748 Monitor */}
              <div className="rounded-xl border border-cinema-border bg-cinema-bg/70 p-4 space-y-3.5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-0.5">
                    <h3 className="text-sm font-bold text-cinema-gold">
                      Lưu lượng đi qua Vercel ({vercelMetrics?.month || 'Tháng này'})
                    </h3>
                    <p className="text-[11px] text-cinema-muted">
                      Bộ đếm lưu lượng thực tế qua các route proxy của app (lưu{' '}
                      {metricsStorageMode === 'redis' ? 'Upstash Redis' : 'local DB'}).
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      data-auto-watch-metrics-btn="true"
                      onClick={() => setAutoWatchMetrics((v) => !v)}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-medium ${
                        autoWatchMetrics
                          ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                          : 'border-cinema-border bg-cinema-surface text-cinema-muted'
                      }`}
                    >
                      <span>{autoWatchMetrics ? 'Tự theo dõi: 60s' : 'Tự theo dõi: Tắt'}</span>
                    </button>
                    <button
                      type="button"
                      data-browser-notify-btn="true"
                      onClick={async () => {
                        if (browserNotifyEnabled) {
                          setBrowserNotifyEnabled(false);
                          return;
                        }
                        if (typeof window !== 'undefined' && 'Notification' in window) {
                          const perm =
                            Notification.permission === 'granted'
                              ? 'granted'
                              : await Notification.requestPermission();
                          if (perm === 'granted') {
                            setBrowserNotifyEnabled(true);
                            return;
                          }
                        }
                        setNotice({
                          type: 'err',
                          text: 'Trình duyệt chưa cấp quyền Thông báo hoặc không hỗ trợ Notification.',
                        });
                      }}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-medium ${
                        browserNotifyEnabled
                          ? 'border-cinema-gold/50 bg-cinema-gold/15 text-cinema-gold'
                          : 'border-cinema-border bg-cinema-surface text-cinema-muted hover:text-cinema-text'
                      }`}
                    >
                      {browserNotifyEnabled ? (
                        <Bell className="h-3 w-3" />
                      ) : (
                        <BellOff className="h-3 w-3" />
                      )}
                      <span>{browserNotifyEnabled ? 'Báo trình duyệt: Bật' : 'Thông báo'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={metricsLoading}
                      onClick={() => void loadVercelMetrics(false)}
                      className="inline-flex items-center gap-1 rounded-lg border border-cinema-border bg-cinema-surface px-2.5 py-1.5 text-[11px] font-medium text-cinema-text hover:border-cinema-gold disabled:opacity-60"
                    >
                      <RefreshCw className={`h-3 w-3 ${metricsLoading ? 'animate-spin' : ''}`} />
                      <span>Làm mới</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyKey === 'reset-metrics'}
                      onClick={handleResetVercelMetrics}
                      className="inline-flex items-center gap-1 rounded-lg border border-cinema-border bg-cinema-surface px-2.5 py-1.5 text-[11px] font-medium text-cinema-muted hover:text-cinema-crimson disabled:opacity-60"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>Reset</span>
                    </button>
                  </div>
                </div>

                {/* Vercel Team ak-1748 Direct Monitor Card */}
                <div
                  data-vercel-team-card="true"
                  className="rounded-xl border border-cinema-border/80 bg-cinema-surface/70 p-3 space-y-2.5 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="space-y-0.5">
                      <p className="font-bold text-cinema-text">
                        Vercel Team: <span className="text-cinema-gold">{vercelTeam?.teamSlug || 'ak-1748'}</span>
                      </p>
                      <p className="text-[11px] text-cinema-muted">
                        {vercelTeam?.apiConnected
                          ? `Đã kết nối Vercel API · ${vercelTeam.deployments.length} bản deploy gần nhất`
                          : 'Theo dõi tức thì qua bộ đếm server + liên kết trực tiếp bảng điều khiển Vercel'}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <a
                        href={vercelTeam?.dashboardUrl || 'https://vercel.com/ak-1748'}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-cinema-border bg-cinema-bg px-2.5 py-1 text-[11px] font-semibold text-cinema-text hover:border-cinema-gold hover:text-cinema-gold"
                      >
                        <span>ak-1748</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                      <a
                        href={vercelTeam?.usageUrl || 'https://vercel.com/ak-1748/~/usage'}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-cinema-gold/40 bg-cinema-gold/10 px-2.5 py-1 text-[11px] font-bold text-cinema-gold hover:bg-cinema-gold hover:text-cinema-bg transition-colors"
                      >
                        <span>Usage</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                      <a
                        href={
                          vercelTeam?.deploymentsUrl ||
                          'https://vercel.com/ak-1748/~/deployments'
                        }
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-cinema-border bg-cinema-bg px-2.5 py-1 text-[11px] font-semibold text-cinema-text hover:border-cinema-gold hover:text-cinema-gold"
                      >
                        <span>Deployments</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  </div>

                  {vercelTeam?.apiConnected && vercelTeam.deployments.length > 0 ? (
                    <div className="divide-y divide-cinema-border/50 rounded-lg border border-cinema-border/60 bg-cinema-bg/60">
                      {vercelTeam.deployments.map((dep) => (
                        <div
                          key={dep.uid}
                          className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 text-[11px]"
                        >
                          <div className="flex min-w-0 items-center gap-1.5">
                            <span
                              className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                                dep.state === 'READY'
                                  ? 'bg-emerald-500/15 text-emerald-400'
                                  : dep.state === 'ERROR'
                                    ? 'bg-cinema-crimson/20 text-cinema-crimson'
                                    : 'bg-amber-500/20 text-amber-300'
                              }`}
                            >
                              {dep.state}
                            </span>
                            <span className="truncate text-cinema-text">
                              {dep.commitMessage || dep.name}
                            </span>
                          </div>
                          <span className="font-mono text-[10px] text-cinema-muted">
                            {formatLoginTime(dep.created)}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[10px] text-cinema-muted">
                      {vercelTeam?.apiError
                        ? `Lỗi Vercel API: ${vercelTeam.apiError}`
                        : 'Muốn xem thêm trạng thái từng bản deploy ngay tại đây, thêm biến VERCEL_API_TOKEN trên Vercel Environment Variables.'}
                    </p>
                  )}
                </div>

                {vercelMetrics ? (
                  <>
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-mono font-semibold text-cinema-text">
                          {formatByteSize(vercelMetrics.totalProxyBytes)} / 10 GB
                        </span>
                        <span
                          data-vercel-segment-status={
                            vercelMetrics.totalProxyBytes === 0 ? 'safe' : 'warning'
                          }
                          className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                            vercelMetrics.totalProxyBytes === 0
                              ? 'bg-emerald-500/15 text-emerald-400'
                              : vercelMetrics.segmentBytes > 0
                                ? 'bg-cinema-crimson/20 text-red-200'
                                : 'bg-amber-500/20 text-amber-300'
                          }`}
                        >
                          {vercelMetrics.totalProxyBytes === 0
                            ? 'An toàn · 0 B qua Vercel'
                            : vercelMetrics.segmentBytes > 0
                              ? `Cảnh báo >0 MB · ${formatByteSize(vercelMetrics.segmentBytes)} video`
                              : `Vượt 0 MB · Tổng ${formatByteSize(vercelMetrics.totalProxyBytes)}`}
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-cinema-surface">
                        <div
                          className={`h-full rounded-full transition-all ${
                            vercelMetrics.segmentBytes > 1_000_000_000
                              ? 'bg-cinema-crimson'
                              : vercelMetrics.segmentRequests === 0
                                ? 'bg-emerald-400'
                                : 'bg-cinema-gold'
                          }`}
                          style={{
                            width: `${Math.min(
                              100,
                              Math.max(
                                vercelMetrics.totalProxyBytes > 0 ? 1.5 : 0,
                                (vercelMetrics.totalProxyBytes / VERCEL_HOBBY_ORIGIN_LIMIT_BYTES) *
                                  100
                              )
                            ).toFixed(2)}%`,
                          }}
                        />
                      </div>
                    </div>

                    <div className="divide-y divide-cinema-border/60 rounded-xl border border-cinema-border/80 bg-cinema-surface/60 text-xs">
                      {[
                        {
                          label: 'Phân đoạn video (/api/proxy/segment)',
                          reqs: vercelMetrics.segmentRequests,
                          bytes: vercelMetrics.segmentBytes,
                          highlight: vercelMetrics.segmentRequests === 0 ? 'ok' : 'warn',
                        },
                        {
                          label: 'Playlist .m3u8 (/api/proxy/hls)',
                          reqs: vercelMetrics.hlsRequests,
                          bytes: vercelMetrics.hlsBytes,
                          highlight: 'neutral',
                        },
                        {
                          label: 'Phụ đề (/api/proxy/subtitle)',
                          reqs: vercelMetrics.subtitleRequests,
                          bytes: vercelMetrics.subtitleBytes,
                          highlight: 'neutral',
                        },
                        {
                          label: 'Dịch dự phòng (/api/proxy/translate)',
                          reqs: vercelMetrics.translateRequests || 0,
                          bytes: vercelMetrics.translateBytes || 0,
                          highlight: (vercelMetrics.translateBytes || 0) > 0 ? 'warn' : 'ok',
                        },
                        {
                          label: 'Tách link HLS (/api/resolve-stream)',
                          reqs: vercelMetrics.resolveRequests,
                          bytes: vercelMetrics.resolveBytes,
                          highlight: 'neutral',
                        },
                      ].map((row) => (
                        <div
                          key={row.label}
                          className="flex items-center justify-between gap-2 px-3 py-2"
                        >
                          <span className="text-cinema-muted">{row.label}</span>
                          <span
                            className={`font-mono font-semibold ${
                              row.highlight === 'ok'
                                ? 'text-emerald-400'
                                : row.highlight === 'warn'
                                  ? 'text-amber-300'
                                  : 'text-cinema-text'
                            }`}
                          >
                            {formatByteSize(row.bytes)} ({row.reqs} req)
                          </span>
                        </div>
                      ))}
                    </div>
                  </>
                ) : (
                  <div className="flex items-center justify-center gap-2 py-4 text-xs text-cinema-muted">
                    <Loader2 className="h-4 w-4 animate-spin text-cinema-gold" />
                    <span>Đang tải dữ liệu lưu lượng...</span>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <p className="text-[11px] text-cinema-muted">
                    Số liệu tổng hợp chính thức từ tài khoản Vercel của bạn:
                  </p>
                  <a
                    href="https://vercel.com/ak-1748/~/usage"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-cinema-gold/40 bg-cinema-gold/10 px-2.5 py-1.5 text-[11px] font-bold text-cinema-gold hover:bg-cinema-gold hover:text-cinema-bg transition-colors"
                  >
                    <span>Mở Vercel Usage Dashboard</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              </div>

              {/* Section B2: On-Demand Time-Series Growth Statistics */}
              <div
                data-traffic-history-card="true"
                className="rounded-xl border border-cinema-border bg-cinema-bg/70 p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="flex items-center gap-2 text-xs font-bold text-cinema-text">
                      <BarChart3 className="h-4 w-4 text-cinema-gold" />
                      <span>Thống kê chi tiết dữ liệu tăng theo thời gian</span>
                    </h3>
                    <p className="mt-0.5 text-[11px] text-cinema-muted">
                      Chỉ tải từ server khi bạn bấm (không tốn lệnh Redis chạy nền).
                    </p>
                  </div>
                  {!historyOpen ? (
                    <button
                      type="button"
                      data-load-traffic-history-btn="true"
                      onClick={() => {
                        setHistoryOpen(true);
                        void loadTrafficHistory(historyDays);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-cinema-gold px-3 py-1.5 text-xs font-bold text-cinema-bg hover:bg-cinema-goldHover transition-colors"
                    >
                      <BarChart3 className="h-3.5 w-3.5" />
                      <span>Xem thống kê theo thời gian</span>
                    </button>
                  ) : (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {([7, 14, 30] as const).map((d) => (
                        <button
                          key={d}
                          type="button"
                          onClick={() => {
                            setHistoryDays(d);
                            void loadTrafficHistory(d);
                          }}
                          className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                            historyDays === d
                              ? 'border-cinema-gold bg-cinema-gold text-cinema-bg'
                              : 'border-cinema-border bg-cinema-surface text-cinema-muted hover:text-cinema-text'
                          }`}
                        >
                          {d} ngày
                        </button>
                      ))}
                      <button
                        type="button"
                        disabled={historyLoading}
                        onClick={() => void loadTrafficHistory(historyDays)}
                        className="inline-flex items-center gap-1 rounded-lg border border-cinema-border bg-cinema-surface px-2.5 py-1 text-[11px] font-medium text-cinema-text hover:border-cinema-gold disabled:opacity-60"
                      >
                        <RefreshCw
                          className={`h-3 w-3 ${historyLoading ? 'animate-spin' : ''}`}
                        />
                        <span>Làm mới</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setHistoryOpen(false)}
                        className="rounded-lg border border-cinema-border bg-cinema-surface px-2.5 py-1 text-[11px] font-medium text-cinema-muted hover:text-cinema-text"
                      >
                        Thu gọn
                      </button>
                    </div>
                  )}
                </div>

                {historyOpen && (
                  <>
                    {historyLoading ? (
                      <div className="flex items-center justify-center gap-2 py-5 text-xs text-cinema-muted">
                        <Loader2 className="h-4 w-4 animate-spin text-cinema-gold" />
                        <span>Đang tải thống kê {historyDays} ngày...</span>
                      </div>
                    ) : historyError ? (
                      <div className="rounded-lg border border-cinema-crimson/40 bg-cinema-crimson/10 px-3 py-2 text-xs text-cinema-crimson">
                        {historyError}
                      </div>
                    ) : historyData ? (
                      <div className="space-y-3">
                        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 text-xs">
                          <div className="rounded-lg border border-cinema-border bg-cinema-surface/70 p-2.5">
                            <p className="text-[10px] text-cinema-muted">Hôm nay</p>
                            <p className="font-mono font-bold text-cinema-text">
                              {formatByteSize(historyData.summary.todayBytes)}
                            </p>
                            <p
                              className={`text-[10px] font-mono ${
                                historyData.summary.todayDeltaBytes > 0
                                  ? 'text-amber-300'
                                  : historyData.summary.todayDeltaBytes < 0
                                    ? 'text-emerald-400'
                                    : 'text-cinema-muted'
                              }`}
                            >
                              {formatSignedByteSize(historyData.summary.todayDeltaBytes)} so hôm qua
                            </p>
                          </div>
                          <div className="rounded-lg border border-cinema-border bg-cinema-surface/70 p-2.5">
                            <p className="text-[10px] text-cinema-muted">
                              Tổng {historyData.summary.days} ngày
                            </p>
                            <p className="font-mono font-bold text-cinema-gold">
                              {formatByteSize(historyData.summary.totalBytes)}
                            </p>
                            <p className="text-[10px] text-cinema-muted">
                              {historyData.summary.totalRequests} req
                            </p>
                          </div>
                          <div className="rounded-lg border border-cinema-border bg-cinema-surface/70 p-2.5">
                            <p className="text-[10px] text-cinema-muted">Trung bình/ngày</p>
                            <p className="font-mono font-bold text-cinema-text">
                              {formatByteSize(historyData.summary.avgDailyBytes)}
                            </p>
                            <p className="text-[10px] text-cinema-muted">Giờ VN (UTC+7)</p>
                          </div>
                          <div className="rounded-lg border border-cinema-border bg-cinema-surface/70 p-2.5">
                            <p className="text-[10px] text-cinema-muted">Ngày cao nhất</p>
                            <p className="font-mono font-bold text-cinema-text">
                              {formatByteSize(historyData.summary.peakBytes)}
                            </p>
                            <p className="text-[10px] text-cinema-muted">
                              {historyData.summary.peakDate
                                ? formatShortDay(historyData.summary.peakDate)
                                : '--'}
                            </p>
                          </div>
                        </div>

                        {/* Bar chart */}
                        <div className="rounded-xl border border-cinema-border/80 bg-cinema-surface/50 p-3 space-y-2">
                          <div className="flex items-center justify-between text-[11px] text-cinema-muted">
                            <span>Biểu đồ lưu lượng theo ngày</span>
                            <span className="flex items-center gap-3">
                              <span className="inline-flex items-center gap-1">
                                <span className="h-2 w-2 rounded-full bg-emerald-400" />
                                0 B video
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <span className="h-2 w-2 rounded-full bg-amber-400" />
                                Có video (.ts)
                              </span>
                            </span>
                          </div>
                          <div
                            data-traffic-history-chart="true"
                            className="flex h-28 items-end gap-1 pt-2 overflow-x-auto"
                          >
                            {(() => {
                              const maxBytes = Math.max(
                                1,
                                ...historyData.points.map((pt) => pt.totalProxyBytes)
                              );
                              return historyData.points.map((pt) => {
                                const ratio = pt.totalProxyBytes / maxBytes;
                                const heightPct =
                                  pt.totalProxyBytes > 0 ? Math.max(10, Math.round(ratio * 100)) : 4;
                                const barColor =
                                  pt.segmentBytes > 0
                                    ? 'bg-amber-400 hover:bg-amber-300'
                                    : pt.totalProxyBytes > 0
                                      ? 'bg-emerald-400 hover:bg-emerald-300'
                                      : 'bg-cinema-border/60';
                                return (
                                  <div
                                    key={pt.date}
                                    data-traffic-bar="true"
                                    title={`${pt.date}: ${formatByteSize(pt.totalProxyBytes)} (${pt.totalProxyRequests} req · Video: ${formatByteSize(pt.segmentBytes)})`}
                                    className="flex min-w-[20px] flex-1 flex-col items-center justify-end gap-1 h-full"
                                  >
                                    <div className="flex w-full flex-1 items-end justify-center">
                                      <div
                                        className={`w-full max-w-[18px] rounded-t transition-all ${barColor}`}
                                        style={{ height: `${heightPct}%` }}
                                      />
                                    </div>
                                    <span className="font-mono text-[9px] text-cinema-muted">
                                      {formatShortDay(pt.date)}
                                    </span>
                                  </div>
                                );
                              });
                            })()}
                          </div>
                        </div>

                        {/* Daily breakdown table (newest first) */}
                        <div className="max-h-56 overflow-auto rounded-xl border border-cinema-border/80 bg-cinema-surface/60">
                          <table
                            data-traffic-history-table="true"
                            className="w-full text-left text-[11px]"
                          >
                            <thead className="sticky top-0 bg-cinema-surface text-cinema-muted border-b border-cinema-border">
                              <tr>
                                <th className="px-2.5 py-1.5 font-semibold">Ngày</th>
                                <th className="px-2.5 py-1.5 font-semibold">Tổng</th>
                                <th className="px-2.5 py-1.5 font-semibold">So hôm trước</th>
                                <th className="px-2.5 py-1.5 font-semibold">Video (.ts)</th>
                                <th className="px-2.5 py-1.5 font-semibold">Khác (.m3u8/Sub/API)</th>
                                <th className="px-2.5 py-1.5 font-semibold text-right">Req</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-cinema-border/50">
                              {[...historyData.points].reverse().map((pt) => {
                                const otherBytes = pt.totalProxyBytes - pt.segmentBytes;
                                return (
                                  <tr key={pt.date} data-traffic-row="true">
                                    <td className="px-2.5 py-1.5 font-mono text-cinema-text">
                                      {pt.date}
                                    </td>
                                    <td className="px-2.5 py-1.5 font-mono font-semibold text-cinema-text">
                                      {formatByteSize(pt.totalProxyBytes)}
                                    </td>
                                    <td
                                      className={`px-2.5 py-1.5 font-mono ${
                                        pt.deltaBytes > 0
                                          ? 'text-amber-300'
                                          : pt.deltaBytes < 0
                                            ? 'text-emerald-400'
                                            : 'text-cinema-muted'
                                      }`}
                                    >
                                      {formatSignedByteSize(pt.deltaBytes)}
                                    </td>
                                    <td
                                      className={`px-2.5 py-1.5 font-mono ${
                                        pt.segmentBytes > 0
                                          ? 'text-amber-300 font-semibold'
                                          : 'text-emerald-400'
                                      }`}
                                    >
                                      {formatByteSize(pt.segmentBytes)}
                                    </td>
                                    <td className="px-2.5 py-1.5 font-mono text-cinema-muted">
                                      {formatByteSize(otherBytes)}
                                    </td>
                                    <td className="px-2.5 py-1.5 font-mono text-right text-cinema-muted">
                                      {pt.totalProxyRequests}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    ) : null}
                  </>
                )}
              </div>

              {/* Section C: Current Browser Session Breakdown */}
              {browserNet && (
                <div className="rounded-xl border border-cinema-border bg-cinema-bg/70 p-4 space-y-2.5">
                  <h3 className="text-xs font-bold text-cinema-text">
                    Lưu lượng trong tab trình duyệt hiện tại
                  </h3>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 text-xs">
                    <div className="rounded-lg border border-cinema-border bg-cinema-surface/70 p-2.5">
                      <p className="text-[10px] text-cinema-muted">Qua Vercel (API/Web)</p>
                      <p className="font-mono font-bold text-cinema-text">
                        {formatByteSize(browserNet.vercelBytes)} ({browserNet.vercelReqs} req)
                      </p>
                      <p className="text-[10px] text-emerald-400">
                        Segment video: {browserNet.vercelSegReqs} req
                      </p>
                    </div>
                    <div className="rounded-lg border border-cinema-border bg-cinema-surface/70 p-2.5">
                      <p className="text-[10px] text-cinema-muted">Qua Cloudflare Worker</p>
                      <p className="font-mono font-bold text-emerald-400">
                        {formatByteSize(browserNet.workerBytes)} ({browserNet.workerReqs} req)
                      </p>
                    </div>
                    <div className="rounded-lg border border-cinema-border bg-cinema-surface/70 p-2.5">
                      <p className="text-[10px] text-cinema-muted">CDN phim trực tiếp</p>
                      <p className="font-mono font-bold text-cinema-gold">
                        {formatByteSize(browserNet.cdnBytes)} ({browserNet.cdnReqs} req)
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <form
              onSubmit={handleSaveAdminProfile}
              className="rounded-xl border border-cinema-border bg-cinema-bg/70 p-4 space-y-4"
            >
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-cinema-gold">
                  Chỉnh sửa tài khoản Admin
                </h3>
                <p className="text-xs text-cinema-muted">
                  Thay đổi được lưu trực tiếp vào cơ sở dữ liệu mà không làm gián đoạn phiên đăng nhập hiện tại.
                </p>
              </div>

              <label className="block space-y-1 text-xs">
                <span className="font-medium text-cinema-muted">Tên đăng nhập Admin</span>
                <input
                  type="text"
                  required
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  value={adminUsername}
                  onChange={(e) => setAdminUsername(e.target.value)}
                  className="w-full rounded-xl border border-cinema-border bg-cinema-surface px-3 py-2 text-sm text-cinema-text focus:border-cinema-gold focus:outline-none"
                />
              </label>

              <label className="block space-y-1 text-xs">
                <span className="font-medium text-cinema-muted">Tên hiển thị Admin</span>
                <input
                  type="text"
                  required
                  value={adminDisplayName}
                  onChange={(e) => setAdminDisplayName(e.target.value)}
                  className="w-full rounded-xl border border-cinema-border bg-cinema-surface px-3 py-2 text-sm text-cinema-text focus:border-cinema-gold focus:outline-none"
                />
              </label>

              <label className="block space-y-1 text-xs">
                <span className="font-medium text-cinema-muted">
                  Mật khẩu mới (để trống nếu giữ mật khẩu hiện tại)
                </span>
                <input
                  type="password"
                  value={adminPassword}
                  onChange={(e) => setAdminPassword(e.target.value)}
                  placeholder="Tối thiểu 4 ký tự (nếu muốn đổi)"
                  className="w-full rounded-xl border border-cinema-border bg-cinema-surface px-3 py-2 text-sm text-cinema-text focus:border-cinema-gold focus:outline-none"
                />
              </label>

              <button
                type="submit"
                disabled={busyKey === 'admin-profile'}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-cinema-gold py-2.5 text-sm font-bold text-cinema-bg hover:bg-cinema-goldHover disabled:opacity-60"
              >
                {busyKey === 'admin-profile' && (
                  <Loader2 className="h-4 w-4 animate-spin" />
                )}
                <span>Lưu thông tin Admin</span>
              </button>

              <div
                data-admin-login-history="true"
                className="border-t border-cinema-border/70 pt-3.5 space-y-2"
              >
                <p className="text-xs font-bold text-cinema-text">
                  Thiết bị &amp; IP từng đăng nhập Admin ({adminLoginHistory.length})
                </p>
                {adminLoginHistory.length === 0 ? (
                  <p className="text-[11px] text-cinema-muted">
                    Chưa ghi nhận lần đăng nhập nào.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {adminLoginHistory.map((dev, idx) => (
                      <div
                        key={`${dev.ip}-${dev.deviceName}-${idx}`}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-cinema-border/70 bg-cinema-surface/60 px-2.5 py-2 text-[11px]"
                      >
                        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                          <span className="rounded bg-cinema-bg px-1.5 py-0.5 font-mono text-[10px] text-cinema-gold">
                            {dev.ip}
                          </span>
                          <span className="font-medium text-cinema-text">
                            {dev.deviceName}
                          </span>
                          {(dev.city || dev.country) && (
                            <span className="text-[10px] text-cinema-muted">
                              ({[dev.city, dev.country].filter(Boolean).join(', ')})
                            </span>
                          )}
                        </div>
                        <span className="font-mono text-[10px] text-cinema-muted">
                          {formatLoginTime(dev.lastLoginAt)} · {dev.loginCount} lần
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </form>
          )}
        </div>
      </aside>
    </div>
  );
}
