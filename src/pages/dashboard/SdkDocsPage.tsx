import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AppWindow,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileArchive,
  Globe,
  Monitor,
  Terminal,
} from 'lucide-react';
import { PageTransition } from '@/src/components/common/PageTransition';
import { Button } from '@/src/components/ui/Button';
import { Card } from '@/src/components/ui/Card';
import { useAuth } from '@/src/context/AuthContext';
import { useToast } from '@/src/context/ToastContext';
import {
  buildLanguageBundle,
  downloadAllLanguagesZip,
  downloadLanguageZip,
  LANGUAGE_META,
  type ExampleCredentials,
  type ExampleTargetMode,
  type SdkLanguageId,
} from '@/src/lib/sdkExamples';

interface AppSummary {
  id: string;
  appId: string;
  name: string;
  version: string;
}

interface CredentialsResponse {
  id: string;
  name: string;
  appId: string;
  appSecret: string;
  version: string;
}

const TARGET_MODES: { id: ExampleTargetMode; label: string; icon: React.ReactNode }[] = [
  { id: 'console', label: 'Console', icon: <Terminal className="h-3.5 w-3.5" /> },
  { id: 'form', label: 'Form (GUI)', icon: <Monitor className="h-3.5 w-3.5" /> },
  { id: 'website', label: 'Website', icon: <Globe className="h-3.5 w-3.5" /> },
];

export function SdkDocsPage() {
  const { apiFetch } = useAuth();
  const { toast } = useToast();
  const [searchParams] = useSearchParams();

  const [apps, setApps] = useState<AppSummary[]>([]);
  const [selectedAppId, setSelectedAppId] = useState<string>('');
  const [appCreds, setAppCreds] = useState<CredentialsResponse | null>(null);
  const [revealSecret, setRevealSecret] = useState(false);

  const [targetMode, setTargetMode] = useState<ExampleTargetMode>('console');
  const [lang, setLang] = useState<SdkLanguageId>('python');
  const [viewFile, setViewFile] = useState<'example' | 'sdk'>('example');
  const [downloadingLang, setDownloadingLang] = useState<string | null>(null);

  const apiBaseUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/api/v1` : '/api/v1';

  const loadApps = useCallback(async () => {
    try {
      const res = await apiFetch<{ applications: AppSummary[] }>('/api/admin/applications');
      setApps(res.applications);
      const paramAppId = searchParams.get('appId');
      if (paramAppId && res.applications.some((a) => a.id === paramAppId)) {
        setSelectedAppId(paramAppId);
      } else if (res.applications.length > 0) {
        setSelectedAppId((prev) => prev || res.applications[0].id);
      }
    } catch {
      // Ignore silently if viewer has no apps yet
    }
  }, [apiFetch, searchParams]);

  useEffect(() => {
    loadApps();
  }, [loadApps]);

  useEffect(() => {
    if (!selectedAppId) {
      setAppCreds(null);
      return;
    }
    let active = true;
    apiFetch<{ credentials: CredentialsResponse }>(
      `/api/admin/applications/${selectedAppId}/credentials`
    )
      .then((res) => {
        if (active) setAppCreds(res.credentials);
      })
      .catch(() => {
        if (active) setAppCreds(null);
      });
    return () => {
      active = false;
    };
  }, [apiFetch, selectedAppId]);

  const effectiveCredentials: ExampleCredentials = useMemo(
    () => ({
      appName: appCreds?.name || 'MyApp',
      appId: appCreds?.appId || 'drg_live_your_app_id',
      appSecret: appCreds?.appSecret || 'drg_sec_your_app_secret',
      version: appCreds?.version || '1.0.0',
      apiBaseUrl,
    }),
    [appCreds, apiBaseUrl]
  );

  const activeBundle = useMemo(
    () => buildLanguageBundle(lang, effectiveCredentials),
    [lang, effectiveCredentials]
  );

  const activeExample = activeBundle.examples[targetMode];
  const displayedFileName =
    viewFile === 'example' ? activeExample.fileName : activeBundle.sdkFileName;
  const displayedCode =
    viewFile === 'example' ? activeExample.code : activeBundle.sdkCode;

  const copyText = (label: string, text: string) => {
    navigator.clipboard?.writeText(text);
    toast({ title: `${label} copied to clipboard`, variant: 'info' });
  };

  const handleZipDownload = async (targetLang: SdkLanguageId) => {
    setDownloadingLang(targetLang);
    try {
      const fileName = await downloadLanguageZip(targetLang, effectiveCredentials);
      toast({
        title: `Downloaded ${fileName}`,
        description: 'Includes SDK + Console + Form + Website examples with your credentials.',
        variant: 'success',
      });
    } catch (err) {
      toast({
        title: 'ZIP export failed',
        description: (err as Error).message,
        variant: 'error',
      });
    } finally {
      setDownloadingLang(null);
    }
  };

  const handleDownloadAllZips = async () => {
    setDownloadingLang('all');
    try {
      const fileName = await downloadAllLanguagesZip(effectiveCredentials);
      toast({
        title: `Downloaded ${fileName}`,
        description: 'Contains all 8 languages (Console, Form, Website + SDKs).',
        variant: 'success',
      });
    } catch (err) {
      toast({
        title: 'ZIP export failed',
        description: (err as Error).message,
        variant: 'error',
      });
    } finally {
      setDownloadingLang(null);
    }
  };

  return (
    <PageTransition>
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-xl font-bold text-white">
              Application Credentials & SDK Examples
            </h2>
            <p className="mt-1 text-xs text-zinc-400">
              Select an application to auto-fill credentials into Console, Form (GUI), and Website code or download ready-to-run .zip bundles.
            </p>
          </div>
          <Button
            size="sm"
            variant="primary"
            loading={downloadingLang === 'all'}
            leftIcon={<FileArchive className="h-4 w-4" />}
            onClick={handleDownloadAllZips}
          >
            Download All Languages (.zip)
          </Button>
        </div>

        {/* Application Selector & Live Credentials Card */}
        <Card className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="w-full sm:max-w-sm">
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                Target Application (Auto-fills Examples & ZIPs)
              </label>
              {apps.length > 0 ? (
                <select
                  value={selectedAppId}
                  onChange={(e) => setSelectedAppId(e.target.value)}
                  className="drago-focus h-10 w-full rounded-lg border border-white/12 bg-[#0c0c0d] px-3 text-sm text-zinc-100"
                >
                  {apps.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({a.appId})
                    </option>
                  ))}
                </select>
              ) : (
                <div className="flex items-center justify-between rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                  <span>No application created yet</span>
                  <Link
                    to="/dashboard/applications"
                    className="inline-flex items-center gap-1 font-semibold text-white underline"
                  >
                    <AppWindow className="h-3.5 w-3.5" />
                    Create App
                  </Link>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => setRevealSecret((v) => !v)}
                leftIcon={
                  revealSecret ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />
                }
              >
                {revealSecret ? 'Hide Secret' : 'Reveal Secret'}
              </Button>
              <Button
                size="sm"
                variant="secondary"
                leftIcon={<Copy className="h-3.5 w-3.5" />}
                onClick={() =>
                  copyText(
                    'Credentials block',
                    `APP_NAME=${effectiveCredentials.appName}\nAPP_ID=${effectiveCredentials.appId}\nAPP_SECRET=${effectiveCredentials.appSecret}\nVERSION=${effectiveCredentials.version}\nAPI_URL=${effectiveCredentials.apiBaseUrl}`
                  )
                }
              >
                Copy All Credentials
              </Button>
            </div>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
            <CredPill
              label="App Name"
              value={effectiveCredentials.appName}
              onCopy={() => copyText('App Name', effectiveCredentials.appName)}
            />
            <CredPill
              label="App ID"
              value={effectiveCredentials.appId}
              onCopy={() => copyText('App ID', effectiveCredentials.appId)}
            />
            <CredPill
              label="App Secret"
              value={
                revealSecret
                  ? effectiveCredentials.appSecret
                  : `${effectiveCredentials.appSecret.slice(0, 12)}••••••••••••`
              }
              onCopy={() => copyText('App Secret', effectiveCredentials.appSecret)}
            />
            <CredPill
              label="Version"
              value={effectiveCredentials.version}
              onCopy={() => copyText('Version', effectiveCredentials.version)}
            />
            <CredPill
              label="API Endpoint"
              value={effectiveCredentials.apiBaseUrl}
              onCopy={() => copyText('API Endpoint', effectiveCredentials.apiBaseUrl)}
            />
          </div>
        </Card>

        {/* Environment Mode + Language Selectors */}
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="inline-flex flex-wrap gap-1 rounded-xl border border-white/[0.08] bg-[#0c0c0d] p-1">
            {TARGET_MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  setTargetMode(m.id);
                  setViewFile('example');
                }}
                className={`drago-focus inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium transition-colors ${
                  targetMode === m.id
                    ? 'bg-[#E50924] text-white shadow-[0_0_16px_rgba(229,9,36,0.35)]'
                    : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-100'
                }`}
              >
                {m.icon}
                {m.label}
              </button>
            ))}
          </div>

          <div className="inline-flex flex-wrap gap-1 rounded-xl border border-white/[0.08] bg-[#0c0c0d] p-1">
            {LANGUAGE_META.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setLang(item.id)}
                className={`drago-focus rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  lang === item.id
                    ? 'border border-[#E50924]/50 bg-[#26090D] text-white'
                    : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-100'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {/* Code Viewer */}
        <Card padding="none" className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] bg-[#0c0c0d] px-4 py-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="font-display text-sm font-semibold text-white">
                  {viewFile === 'example' ? activeExample.title : `${activeBundle.label} SDK Helper`}
                </span>
                <span className="rounded border border-white/10 bg-[#141414] px-2 py-0.5 font-mono text-[11px] text-zinc-300">
                  {displayedFileName}
                </span>
              </div>
              <p className="mt-0.5 text-[11px] text-zinc-400">{activeExample.description}</p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-lg border border-white/10 bg-[#080808] p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setViewFile('example')}
                  className={`rounded-md px-2.5 py-1 font-medium ${
                    viewFile === 'example' ? 'bg-white/10 text-white' : 'text-zinc-400'
                  }`}
                >
                  Example ({activeExample.fileName})
                </button>
                <button
                  type="button"
                  onClick={() => setViewFile('sdk')}
                  className={`rounded-md px-2.5 py-1 font-medium ${
                    viewFile === 'sdk' ? 'bg-white/10 text-white' : 'text-zinc-400'
                  }`}
                >
                  SDK ({activeBundle.sdkFileName})
                </button>
              </div>

              <Button
                size="sm"
                variant="outline"
                leftIcon={<Copy className="h-3.5 w-3.5" />}
                onClick={() => copyText(displayedFileName, displayedCode)}
              >
                Copy Code
              </Button>

              <Button
                size="sm"
                variant="primary"
                loading={downloadingLang === lang}
                leftIcon={<Download className="h-3.5 w-3.5" />}
                onClick={() => handleZipDownload(lang)}
              >
                Download {activeBundle.label} ({activeBundle.shortExt}) ZIP
              </Button>
            </div>
          </div>

          <pre className="max-h-[520px] overflow-auto bg-[#070708] p-5 font-mono text-xs leading-relaxed text-zinc-200">
            <code>{displayedCode}</code>
          </pre>
        </Card>

        {/* Direct Per-Language ZIP Download Grid */}
        <Card className="space-y-3">
          <div>
            <h3 className="font-display text-sm font-semibold text-white">
              Direct Example ZIP Downloads (Console + Form + Website + SDK)
            </h3>
            <p className="mt-0.5 text-xs text-zinc-400">
              Each ZIP is generated live with your selected application credentials already filled in.
            </p>
          </div>
          <div className="grid gap-2.5 sm:grid-cols-2 md:grid-cols-4">
            {LANGUAGE_META.map((item) => (
              <button
                key={item.id}
                type="button"
                disabled={downloadingLang === item.id}
                onClick={() => handleZipDownload(item.id)}
                className="drago-focus flex items-center justify-between rounded-xl border border-white/10 bg-[#0c0c0d] px-3.5 py-2.5 text-left transition-colors hover:border-[#E50924]/55 hover:bg-[#1a0a0d] disabled:opacity-50"
              >
                <div>
                  <p className="text-xs font-semibold text-white">
                    {item.label} ({item.ext})
                  </p>
                  <p className="text-[11px] text-zinc-500">Console · Form · Web</p>
                </div>
                <Download className="h-4 w-4 text-[#FF233F]" />
              </button>
            ))}
          </div>
        </Card>
      </div>
    </PageTransition>
  );
}

function CredPill({
  label,
  value,
  onCopy,
}: {
  label: string;
  value: string;
  onCopy: () => void;
}) {
  return (
    <div className="rounded-lg border border-white/10 bg-[#0c0c0d] px-3 py-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] font-medium text-zinc-500">{label}</span>
        <button
          type="button"
          onClick={onCopy}
          aria-label={`Copy ${label}`}
          className="text-zinc-400 hover:text-white"
        >
          <Copy className="h-3 w-3" />
        </button>
      </div>
      <p className="mt-0.5 truncate font-mono text-[11px] text-zinc-200">{value}</p>
    </div>
  );
}
