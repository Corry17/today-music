import { providers } from "./registry";
import { labelPermitted, metadataDisplayPermitted } from "./adapters/netease";
import { neteaseConfigured, neteaseMissingConfig } from "./openapi";
import { readToken, tokenExpired, tokenStorageReady } from "./tokens";

export type ProviderStatus = {
  id: string;
  name: string;
  short: string;
  color: string;
  officialUrl: string;
  configured: boolean;
  connected: boolean;
  canConnect: boolean;
  canSync: boolean;
  reason: string;
  missingConfig: string[];
  permissions: {
    readRecent: boolean;
    analyze: boolean;
    displayMetadata: boolean;
    retainCard: boolean;
    exportCard: boolean;
  };
};

const notConnectedPermissions = {
  readRecent: false,
  analyze: false,
  displayMetadata: false,
  retainCard: false,
  exportCard: false,
};

export async function providerStatus(
  id: string,
): Promise<ProviderStatus | null> {
  const provider = providers.find((entry) => entry.id === id);
  if (!provider) return null;

  if (id !== "netease") {
    return {
      ...provider,
      configured: false,
      connected: false,
      canConnect: false,
      canSync: false,
      reason: provider.reason,
      missingConfig: [],
      permissions: notConnectedPermissions,
    };
  }

  const configured = neteaseConfigured() && tokenStorageReady();
  const missingConfig = neteaseMissingConfig();
  if (!tokenStorageReady()) missingConfig.push("MUSIC_TOKEN_SECRET");
  const token = configured ? await readToken("netease") : null;
  const usable = Boolean(token) && !tokenExpired(token!);
  const connected = usable;
  return {
    ...provider,
    configured,
    connected,
    canConnect: configured && !connected,
    canSync: connected,
    missingConfig,
    reason: !configured
      ? provider.reason
      : connected
        ? "已连接，可同步最近的歌曲。"
        : "已具备接入配置，等待你在授权页完成登录。",
    permissions: {
      ...notConnectedPermissions,
      readRecent: connected,
      analyze: connected && labelPermitted(),
      displayMetadata: connected && metadataDisplayPermitted(),
    },
  };
}

export async function allProviderStatus(): Promise<ProviderStatus[]> {
  const list = await Promise.all(
    providers.map((provider) => providerStatus(provider.id)),
  );
  return list.filter((entry): entry is ProviderStatus => entry !== null);
}
