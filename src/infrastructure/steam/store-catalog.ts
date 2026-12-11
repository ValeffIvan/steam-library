/**
 * Adapters: public Steam store data (no key).
 * - IStoreBrowseService/GetItems: reviews, tags, categories, release, assets (batched).
 * - store/api/appdetails: Metacritic + genres (strictly rate limited, so cached by the caller).
 */
import { z } from 'zod';
import type { CriticInfo, CriticSource, StoreCatalogSource, StoreItem } from '@/application/ports';
import { getJson } from '../http/http-client';

const BATCH = 50;
const IMAGE_BASE = 'https://shared.fastly.steamstatic.com/store_item_assets/';
const SAFE_ASSET = /^(?!.*\.\.)[\w./-]+$/;

const ItemSchema = z.object({
  appid: z.number().int().nonnegative().optional(),
  id: z.number().int().nonnegative().optional(),
  name: z.string().max(300).optional(),
  type: z.number().optional(),
  visible: z.boolean().optional(),
  reviews: z.object({
    summary_filtered: z.object({
      review_count: z.number().optional(),
      percent_positive: z.number().optional(),
      review_score_label: z.string().max(80).optional(),
    }).optional(),
  }).optional(),
  tags: z.array(z.object({ tagid: z.number() })).optional(),
  categories: z.object({ supported_player_categoryids: z.array(z.number()).optional() }).optional(),
  release: z.object({
    steam_release_date: z.number().optional(),
    original_steam_release_date: z.number().optional(),
  }).optional(),
  basic_info: z.object({
    short_description: z.string().optional(),
    developers: z.array(z.object({ name: z.string() })).optional(),
  }).optional(),
  assets: z.object({
    asset_url_format: z.string().optional(),
    header: z.string().optional(),
    main_capsule: z.string().optional(),
  }).optional(),
});
// Items are validated one by one: a single odd item (removed app, id 0…) must not sink the whole batch.
const ItemsSchema = z.object({ response: z.object({ store_items: z.array(z.unknown()).optional() }) });
const TagsSchema = z.object({ response: z.object({ tags: z.array(z.object({ tagid: z.number(), name: z.string().max(80) })) }) });
const AppDetailsSchema = z.record(z.string(), z.object({
  success: z.boolean(),
  data: z.union([
    z.object({
      metacritic: z.object({ score: z.number() }).optional(),
      genres: z.array(z.object({ description: z.string().max(60) })).optional(),
    }),
    z.array(z.unknown()),
  ]).optional(),
}));

function imageUrl(assets: z.infer<typeof ItemSchema>['assets']): string | null {
  const fmt = assets?.asset_url_format;
  const file = assets?.header ?? assets?.main_capsule;
  if (!fmt || !file) return null;
  const path = fmt.replace('${FILENAME}', file).split('?')[0];
  return SAFE_ASSET.test(path) ? IMAGE_BASE + path : null;
}

export class SteamStoreCatalog implements StoreCatalogSource {
  constructor(private readonly language = 'latam', private readonly country = 'AR') {}

  async items(appIds: readonly number[]): Promise<StoreItem[]> {
    const out: StoreItem[] = [];
    for (let i = 0; i < appIds.length; i += BATCH) {
      const input = {
        ids: appIds.slice(i, i + BATCH).map((appid) => ({ appid })),
        context: { language: this.language, country_code: this.country },
        data_request: {
          include_basic_info: true, include_reviews: true, include_tag_count: 10, include_release: true, include_assets: true,
        },
      };
      const url = 'https://api.steampowered.com/IStoreBrowseService/GetItems/v1/?input_json=' + encodeURIComponent(JSON.stringify(input));
      const r = await getJson(url, ItemsSchema);
      for (const raw of r?.response.store_items ?? []) {
        const parsed = ItemSchema.safeParse(raw);
        if (!parsed.success) continue;
        const it = parsed.data;
        const appId = it.appid ?? it.id;
        if (!appId) continue;
        const rv = it.reviews?.summary_filtered;
        const rel = it.release?.original_steam_release_date ?? it.release?.steam_release_date;
        out.push({
          appId,
          name: it.name ?? null,
          type: it.type ?? 0,
          visible: it.visible ?? false,
          percentPositive: rv?.percent_positive ?? null,
          reviewCount: rv?.review_count ?? 0,
          reviewLabel: rv?.review_score_label ?? null,
          tagIds: (it.tags ?? []).map((t) => t.tagid),
          playerCategoryIds: it.categories?.supported_player_categoryids ?? [],
          releaseYear: rel ? new Date(rel * 1000).getUTCFullYear() : null,
          description: it.basic_info?.short_description ?? '',
          developers: (it.basic_info?.developers ?? []).map((d) => d.name),
          imageUrl: imageUrl(it.assets),
        });
      }
    }
    return out;
  }

  async tagNames(): Promise<Record<number, string>> {
    const r = await getJson(`https://api.steampowered.com/IStoreService/GetTagList/v1/?language=${this.language}`, TagsSchema);
    return Object.fromEntries((r?.response.tags ?? []).map((t) => [t.tagid, t.name]));
  }
}

export class SteamAppDetailsCritic implements CriticSource {
  async info(appId: number): Promise<CriticInfo | null> {
    if (!Number.isInteger(appId) || appId <= 0) return null;
    const r = await getJson(
      `https://store.steampowered.com/api/appdetails?appids=${appId}&filters=metacritic,genres&l=spanish`,
      AppDetailsSchema,
      { emptyOn: [400, 403, 404] },
    );
    const entry = r?.[String(appId)];
    if (!entry) return null;
    const data = entry.data && !Array.isArray(entry.data) ? entry.data : {};
    return { metacritic: data.metacritic?.score ?? null, genres: (data.genres ?? []).map((g) => g.description) };
  }
}
