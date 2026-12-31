'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import api from '@platform/shared/api/client';
import PlacardList from '@/components/admin/PlacardList';
import { fmt } from '@/components/admin/ui';

// ── Shared primitives ─────────────────────────────────────────────────────────

function Badge({ value, variant }) {
  if (variant === 'status') {
    const map = {
      active:    'bg-emerald-500/20 text-emerald-300',
      trialing:  'bg-blue-500/20 text-blue-300',
      past_due:  'bg-amber-500/20 text-amber-300',
      canceled:  'bg-red-500/20 text-red-300',
      unpaid:    'bg-red-500/20 text-red-300',
    };
    return (
      <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${map[value] ?? 'bg-white/10 text-white/40'}`}>
        {value ?? 'none'}
      </span>
    );
  }
  const map = {
    free:    'bg-white/10 text-white/50',
    starter: 'bg-blue-500/20 text-blue-300',
    growth:  'bg-violet-500/20 text-violet-300',
    pro:     'bg-emerald-500/20 text-emerald-300',
  };
  return (
    <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${map[value] ?? map.free}`}>
      {value}
    </span>
  );
}

function StatPill({ label, value }) {
  return (
    <div className="bg-white/[0.04] rounded-lg px-4 py-3 flex flex-col gap-0.5 min-w-[90px]">
      <span className="text-xl font-semibold text-white">{value ?? '—'}</span>
      <span className="text-xs text-white/40">{label}</span>
    </div>
  );
}

function SectionPlaceholder({ title, description }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 gap-3">
      <div className="w-10 h-10 rounded-full bg-white/[0.04] flex items-center justify-center">
        <span className="text-white/20 text-lg">○</span>
      </div>
      <p className="text-white/50 text-sm font-medium">{title}</p>
      <p className="text-white/25 text-xs text-center max-w-xs">{description}</p>
    </div>
  );
}

// ── Section registry ──────────────────────────────────────────────────────────

const SECTIONS = [
  {
    key:       'placards',
    label:     'Placards',
    component: ({ orgId, reload }) => (
      <div className="space-y-5"><PlacardList orgId={orgId} onChanged={reload} /></div>
    ),
  },
  {
    key:   'subscription',
    label: 'Subscription',
    component: () => (
      <SectionPlaceholder
        title="Subscription management"
        description="Override plan, adjust trial end date, sync Stripe status, and view billing history."
      />
    ),
  },
  {
    key:   'notes',
    label: 'Internal Notes',
    component: () => (
      <SectionPlaceholder
        title="Internal notes"
        description="Staff-only notes about this account — onboarding context, support history, custom agreements."
      />
    ),
  },
  {
    key:   'impersonate',
    label: 'Access',
    component: () => (
      <SectionPlaceholder
        title="Account access"
        description="Impersonate the org owner for debugging, or trigger account actions on their behalf."
      />
    ),
  },
];

// ── Page ─────────────────────────────────────────────────────────────────────

export default function OrgDetailPage() {
  const { id: orgId } = useParams();
  const [org, setOrg] = useState(null);
  const [activeSection, setActiveSection] = useState('placards');

  const loadOrg = useCallback(() => {
    api.get(`/admin/orgs/${orgId}/`).then(r => setOrg(r.data));
  }, [orgId]);
  useEffect(() => { loadOrg(); }, [loadOrg]);

  const ActiveComponent = SECTIONS.find(s => s.key === activeSection)?.component;

  return (
    <div className="min-h-screen bg-[#0e0e11] text-white">
      <div className="max-w-6xl mx-auto px-6 py-10">

        {/* Breadcrumb */}
        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-white/40 mb-8">
          <Link href="/admin?tab=organizations" className="group flex items-center gap-1.5 hover:text-white/80 transition-colors">
            <span aria-hidden className="group-hover:-translate-x-0.5 transition-transform">←</span>
            Organizations
          </Link>
        </nav>

        {/* Org header */}
        {!org ? (
          <div className="mb-8">
            <div className="h-7 w-48 bg-white/[0.06] rounded animate-pulse mb-3" />
            <div className="h-4 w-64 bg-white/[0.04] rounded animate-pulse" />
          </div>
        ) : (
          <div className="mb-8">
            <div className="flex items-center gap-3 mb-2">
              <h1 className="text-2xl font-semibold">{org.name}</h1>
              <Badge value={org.plan} />
              {org.subscription_status && (
                <Badge value={org.subscription_status} variant="status" />
              )}
            </div>
            <p className="text-xs text-white/30 mb-5">
              <span className="font-mono">{org.slug}</span>
              <span className="mx-2 text-white/15">·</span>
              Created {fmt(org.created_at)}
              {org.trial_ends_at && (
                <>
                  <span className="mx-2 text-white/15">·</span>
                  Trial ends {fmt(org.trial_ends_at)}
                </>
              )}
            </p>
            <div className="flex flex-wrap gap-2">
              <StatPill label="Locations" value={org.stats?.locations} />
              <StatPill label="Responses" value={org.stats?.responses?.toLocaleString()} />
              <StatPill label="Users"     value={org.stats?.users} />
              <StatPill label="Placards"  value={org.stats?.placards} />
            </div>
          </div>
        )}

        {/* Section nav */}
        <div className="flex gap-1 mb-8 border-b border-white/10">
          {SECTIONS.map(sec => (
            <button
              key={sec.key}
              onClick={() => setActiveSection(sec.key)}
              className={`px-4 py-2.5 text-sm font-medium transition-colors border-b-2 -mb-px ${
                activeSection === sec.key
                  ? 'border-violet-500 text-white'
                  : 'border-transparent text-white/40 hover:text-white/70'
              }`}
            >
              {sec.label}
            </button>
          ))}
        </div>

        {ActiveComponent && <ActiveComponent orgId={orgId} org={org} reload={loadOrg} />}

      </div>
    </div>
  );
}