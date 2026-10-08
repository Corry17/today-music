import type { Atmosphere } from "../insight/analyze";

// 曲风到氛围的保守映射。只收录情绪指向相对单一、不会同时指向多个氛围的曲风；
// “流行、华语、欧美、日本、摇滚、民谣”等宽泛或情绪摇摆的标签一律不参与推断。
// 该表描述音乐氛围，不代表用户真实情绪，必须整体受 labelPermitted 许可控制。
const genreAtmosphere: Record<string, Atmosphere> = {
  轻音乐: "soothing",
  古典: "soothing",
  钢琴: "soothing",
  环境音乐: "soothing",
  沙发音乐: "soothing",
  新世纪: "soothing",
  迪斯科: "bright",
  放克: "bright",
  雷鬼: "bright",
  电子舞曲: "intense",
  金属: "intense",
  硬核: "intense",
  蓝调: "wistful",
  后摇: "wistful",
  怀旧: "nostalgic",
};

export const mappedGenres = Object.keys(genreAtmosphere);

// 只有全部命中标签指向同一氛围时才输出；出现冲突或没有命中都不做判断。
export function atmosphereFromTags(
  tags: readonly string[],
): Atmosphere | undefined {
  const matched = new Set<Atmosphere>();
  for (const tag of tags.slice(0, 20)) {
    const atmosphere = genreAtmosphere[tag.trim()];
    if (atmosphere) matched.add(atmosphere);
  }
  return matched.size === 1 ? [...matched][0] : undefined;
}
