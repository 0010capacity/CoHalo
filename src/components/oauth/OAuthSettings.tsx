import { useState, useEffect, useCallback } from "react";
import { oauthApi, type OAuthStatus, type DecryptedOAuthToken } from "@/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

type ProviderKey = "github-copilot" | "antigravity";

const PROVIDER_META: Record<ProviderKey, { name: string; description: string }> = {
  "github-copilot": {
    name: "GitHub Copilot",
    description: "Connect GitHub for Copilot token exchange",
  },
  antigravity: {
    name: "Google Antigravity",
    description: "Connect Google Cloud Code Assist",
  },
};

interface DeviceCodeModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onComplete: () => void;
}

function DeviceCodeModal({ open, onOpenChange, onComplete }: DeviceCodeModalProps) {
  const [userCode, setUserCode] = useState<string | null>(null);
  const [verificationUri, setVerificationUri] = useState<string | null>(null);
  const [stateId, setStateId] = useState<string | null>(null);
  const [status, setStatus] = useState<"idle" | "pending" | "complete" | "error">("idle");
  const [error, setError] = useState<string | null>(null);

  const startDeviceFlow = async () => {
    try {
      setStatus("pending");
      setError(null);
      const result = await oauthApi.startDeviceCode();
      setUserCode(result.userCode);
      setVerificationUri(result.verificationUri);
      setStateId(result.stateId);
    } catch (err) {
      setStatus("error");
      setError(err instanceof Error ? err.message : "Failed to start device flow");
    }
  };

  const pollDeviceFlow = useCallback(async () => {
    if (!stateId) return;
    try {
      const result = await oauthApi.pollDeviceCode(stateId);
      if (result.status === "complete") {
        setStatus("complete");
        setTimeout(() => {
          onOpenChange(false);
          onComplete();
        }, 1500);
      } else if (result.status === "expired" || result.status === "denied") {
        setStatus("error");
        setError(result.status === "expired" ? "Code expired" : "Authorization denied");
      } else if (result.status === "error") {
        setStatus("error");
        setError(result.error || "Unknown error");
      }
      // Continue polling for "pending" or "slow_down"
    } catch (err) {
      setStatus("error");
      setError(err instanceof Error ? err.message : "Polling failed");
    }
  }, [stateId, onOpenChange, onComplete]);

  useEffect(() => {
    if (open && status === "idle") {
      startDeviceFlow();
    }
  }, [open, status]);

  useEffect(() => {
    if (!open || status !== "pending" || !stateId) return;
    const interval = setInterval(pollDeviceFlow, 5000);
    return () => clearInterval(interval);
  }, [open, status, stateId, pollDeviceFlow]);

  useEffect(() => {
    if (!open) {
      setUserCode(null);
      setVerificationUri(null);
      setStateId(null);
      setStatus("idle");
      setError(null);
    }
  }, [open]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Connect GitHub</DialogTitle>
          <DialogDescription>
            {status === "pending" && userCode && verificationUri && (
              <div className="space-y-4">
                <p>Visit the URL below and enter the code:</p>
                <div className="bg-muted p-4 rounded-lg text-center">
                  <p className="text-lg font-mono font-bold">{userCode}</p>
                </div>
                <a
                  href={verificationUri}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-primary underline block text-center"
                >
                  {verificationUri}
                </a>
                <p className="text-sm text-muted-foreground text-center">
                  Waiting for authorization...
                </p>
              </div>
            )}
            {status === "complete" && (
              <p className="text-green-600 text-center">Successfully connected!</p>
            )}
            {status === "error" && (
              <p className="text-destructive text-center">{error}</p>
            )}
          </DialogDescription>
        </DialogHeader>
      </DialogContent>
    </Dialog>
  );
}

interface AccountCardProps {
  account: DecryptedOAuthToken;
  provider: ProviderKey;
  isActive: boolean;
  onActivate: () => void;
  onDisconnect: () => void;
  onUpdate: (updates: Partial<DecryptedOAuthToken>) => void;
}

function AccountCard({
  account,
  provider,
  isActive,
  onActivate,
  onDisconnect,
  onUpdate,
}: AccountCardProps) {
  return (
    <div className="flex items-center justify-between p-3 border rounded-lg">
      <div className="flex items-center gap-3">
        <div className="flex flex-col">
          <span className="font-medium">{account.label || account.email || "Account"}</span>
          <span className="text-sm text-muted-foreground">{account.email}</span>
        </div>
        {isActive && <Badge variant="default">Active</Badge>}
        {account.status === "disabled" && <Badge variant="destructive">Disabled</Badge>}
      </div>
      <div className="flex items-center gap-2">
        {!isActive && account.status === "active" && (
          <Button size="sm" variant="outline" onClick={onActivate}>
            Activate
          </Button>
        )}
        <Button size="sm" variant="ghost" onClick={onDisconnect}>
          Disconnect
        </Button>
      </div>
    </div>
  );
}

interface ProviderCardProps {
  providerKey: ProviderKey;
  status: OAuthStatus["providers"][ProviderKey];
  onRefresh: () => void;
}

function ProviderCard({ providerKey, status, onRefresh }: ProviderCardProps) {
  const [showDeviceModal, setShowDeviceModal] = useState(false);
  const meta = PROVIDER_META[providerKey];

  const handleConnect = () => {
    if (providerKey === "github-copilot") {
      setShowDeviceModal(true);
    } else {
      // Web OAuth flow - redirect
      window.location.href = oauthApi.startFlow(providerKey, window.location.pathname);
    }
  };

  const handleDisconnect = async (accountId?: string) => {
    await oauthApi.disconnect(providerKey, accountId);
    onRefresh();
  };

  const handleActivate = async (accountId: string) => {
    await oauthApi.activateAccount(providerKey, accountId, "exclusive");
    onRefresh();
  };

  const handleRefreshToken = async (accountId?: string) => {
    await oauthApi.refresh("antigravity", accountId);
    onRefresh();
  };

  return (
    <>
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>{meta.name}</CardTitle>
              <CardDescription>{meta.description}</CardDescription>
            </div>
            {status.connected && (
              <Badge variant="default">Connected</Badge>
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {!status.connected ? (
            <div className="flex flex-col gap-2">
              <Button onClick={handleConnect}>
                Connect {meta.name}
              </Button>
              {providerKey === "github-copilot" && (
                <Button
                  variant="outline"
                  onClick={() => {
                    window.location.href = oauthApi.startFlow(providerKey, window.location.pathname);
                  }}
                >
                  Use Web OAuth Instead
                </Button>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {status.accounts.map((account) => (
                <AccountCard
                  key={account.id}
                  account={account}
                  provider={providerKey}
                  isActive={status.accounts.length === 1 || status.accounts[0]?.id === account.id}
                  onActivate={() => handleActivate(account.id)}
                  onDisconnect={() => handleDisconnect(account.id)}
                  onUpdate={() => {}}
                />
              ))}
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={() => handleConnect()}>
                  Add Account
                </Button>
                {providerKey === "antigravity" && status.hasRefreshToken && (
                  <Button variant="outline" size="sm" onClick={() => handleRefreshToken()}>
                    Refresh Token
                  </Button>
                )}
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-destructive"
                  onClick={() => handleDisconnect()}
                >
                  Disconnect All
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {providerKey === "github-copilot" && (
        <DeviceCodeModal
          open={showDeviceModal}
          onOpenChange={setShowDeviceModal}
          onComplete={onRefresh}
        />
      )}
    </>
  );
}

export function OAuthSettings() {
  const [status, setStatus] = useState<OAuthStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchStatus = async () => {
    try {
      setLoading(true);
      setError(null);
      const result = await oauthApi.getStatus();
      setStatus(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to fetch OAuth status");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStatus();
  }, []);

  if (loading) {
    return <div className="p-4 text-muted-foreground">Loading OAuth settings...</div>;
  }

  if (error) {
    return (
      <div className="p-4 text-destructive">
        Error: {error}
        <Button variant="outline" size="sm" className="ml-2" onClick={fetchStatus}>
          Retry
        </Button>
      </div>
    );
  }

  if (!status) {
    return null;
  }

  if (!status.storageReady) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>OAuth Settings</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground">
            OAuth is not configured. Please set OAUTH_ENCRYPTION_SECRET or BETTER_AUTH_SECRET
            environment variable.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <h2 className="text-xl font-semibold">OAuth Connections</h2>
      <div className="grid gap-4">
        <ProviderCard
          providerKey="github-copilot"
          status={status.providers["github-copilot"]}
          onRefresh={fetchStatus}
        />
        <ProviderCard
          providerKey="antigravity"
          status={status.providers.antigravity}
          onRefresh={fetchStatus}
        />
      </div>
    </div>
  );
}
