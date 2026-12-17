import { NextRequest, NextResponse } from 'next/server';
import { getSessionUserFromRequest } from '@/lib/server/auth';
import { getStorageMode } from '@/lib/server/db';
import {
  getMonthlyVercelTraffic,
  resetMonthlyVercelTraffic,
} from '@/lib/server/trafficMetrics';
import type {
  VercelAccountMonitorSnapshot,
  VercelDeploymentSummary,
} from '@/lib/types';

export const dynamic = 'force-dynamic';

async function fetchVercelTeamMonitor(): Promise<VercelAccountMonitorSnapshot> {
  const teamSlug = (process.env.VERCEL_TEAM_SLUG || 'ak-1748').trim() || 'ak-1748';
  const dashboardUrl = `https://vercel.com/${teamSlug}`;
  const usageUrl = `https://vercel.com/${teamSlug}/~/usage`;
  const deploymentsUrl = `https://vercel.com/${teamSlug}/~/deployments`;
  const token = (process.env.VERCEL_API_TOKEN || '').trim();

  if (!token) {
    return {
      teamSlug,
      dashboardUrl,
      usageUrl,
      deploymentsUrl,
      apiConnected: false,
      deployments: [],
    };
  }

  try {
    const res = await fetch(
      `https://api.vercel.com/v6/deployments?slug=${encodeURIComponent(teamSlug)}&limit=5`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
        cache: 'no-store',
        signal: AbortSignal.timeout(5000),
      }
    );

    if (!res.ok) {
      return {
        teamSlug,
        dashboardUrl,
        usageUrl,
        deploymentsUrl,
        apiConnected: false,
        deployments: [],
        apiError: `Vercel API trả về HTTP ${res.status}`,
      };
    }

    const data = (await res.json()) as {
      deployments?: Array<{
        uid?: string;
        name?: string;
        url?: string;
        state?: string;
        readyState?: string;
        created?: number;
        createdAt?: number;
        target?: string | null;
        meta?: { githubCommitMessage?: string };
      }>;
    };

    const deployments: VercelDeploymentSummary[] = (data.deployments || [])
      .slice(0, 5)
      .map((d) => ({
        uid: String(d.uid || ''),
        name: String(d.name || teamSlug),
        url: d.url ? `https://${d.url}` : dashboardUrl,
        state: String(d.readyState || d.state || 'READY'),
        created: Number(d.created || d.createdAt || Date.now()),
        commitMessage: d.meta?.githubCommitMessage
          ? String(d.meta.githubCommitMessage).slice(0, 120)
          : undefined,
        target: d.target ? String(d.target) : undefined,
      }));

    return {
      teamSlug,
      dashboardUrl,
      usageUrl,
      deploymentsUrl,
      apiConnected: true,
      deployments,
    };
  } catch (err) {
    return {
      teamSlug,
      dashboardUrl,
      usageUrl,
      deploymentsUrl,
      apiConnected: false,
      deployments: [],
      apiError:
        err instanceof Error ? err.message : 'Không kết nối được Vercel API',
    };
  }
}

export async function GET(request: NextRequest) {
  const user = await getSessionUserFromRequest(request);
  if (!user || user.role !== 'admin') {
    return NextResponse.json(
      { error: 'Chỉ Admin mới được xem thống kê lưu lượng Vercel' },
      { status: 403 }
    );
  }

  const [metrics, vercelTeam] = await Promise.all([
    getMonthlyVercelTraffic(),
    fetchVercelTeamMonitor(),
  ]);
  return NextResponse.json(
    {
      metrics,
      vercelTeam,
      alertOverZero: metrics.totalProxyBytes > 0,
      segmentOverZero: metrics.segmentBytes > 0,
      storageMode: getStorageMode(),
      serverTime: Date.now(),
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function DELETE(request: NextRequest) {
  const user = await getSessionUserFromRequest(request);
  if (!user || user.role !== 'admin') {
    return NextResponse.json(
      { error: 'Chỉ Admin mới được đặt lại bộ đếm lưu lượng' },
      { status: 403 }
    );
  }

  const [metrics, vercelTeam] = await Promise.all([
    resetMonthlyVercelTraffic(),
    fetchVercelTeamMonitor(),
  ]);
  return NextResponse.json(
    {
      metrics,
      vercelTeam,
      alertOverZero: metrics.totalProxyBytes > 0,
      segmentOverZero: metrics.segmentBytes > 0,
      storageMode: getStorageMode(),
      serverTime: Date.now(),
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
