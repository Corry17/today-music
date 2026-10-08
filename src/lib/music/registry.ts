export const providers = [
  {
    id: "netease",
    name: "网易云音乐",
    short: "网易云",
    color: "#c94d4d",
    status: "awaiting_documents",
    reason: "等待官方近期播放接口及应用权限资料，尚未启用授权。",
    officialUrl: "https://developer.music.163.com/st/developer/",
  },
  {
    id: "qq",
    name: "QQ 音乐",
    short: "QQ 音乐",
    color: "#537e63",
    status: "awaiting_approval",
    reason: "需要确认合作接入资格与个人近期播放权限。",
    officialUrl: "https://developer.y.qq.com/",
  },
  {
    id: "apple",
    name: "Apple Music",
    short: "Apple Music",
    color: "#303a43",
    status: "awaiting_approval",
    reason: "官方有近期歌曲接口，仍需应用配置与本产品用途确认。",
    officialUrl: "https://developer.apple.com/musickit/",
  },
] as const;
export type ProviderId = (typeof providers)[number]["id"];

export const musicPermissions = {
  readRecent: false,
  analyze: false,
  displayMetadata: false,
  retainCard: false,
  exportCard: false,
} as const;

// 未经真实验收的平台不可通过客户端设置或环境变量变成已连接。
export function connectionStatus(id: string) {
  const provider = providers.find((entry) => entry.id === id);
  if (!provider) return null;
  return {
    ...provider,
    connected: false as const,
    permissions: musicPermissions,
  };
}
