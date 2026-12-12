export type Market = "UK" | "Europe" | "US" | "Canada" | "Worldwide";

export type Vacancy = {
  id: string;
  title: string;
  company: string;
  description: string;
  tags: string[];
  location: string;
  markets: Market[];
  listingUrl: string;
  applyUrl: string;
  postedAt: string;
};

type VacancyRow = Omit<Vacancy, "tags" | "markets"> & {
  tags: string;
  markets: string;
};

const feedUrl = "https://remoteok.com/api";

const marketLabels = new Map<string, Market>([
  ["uk", "UK"],
  ["united kingdom", "UK"],
  ["europe", "Europe"],
  ["us", "US"],
  ["usa", "US"],
  ["united states", "US"],
  ["united states of america", "US"],
  ["canada", "Canada"],
  ["worldwide", "Worldwide"],
  ["anywhere", "Worldwide"],
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readText(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function toPlainText(value: unknown): string {
  return readText(value)
    .replace(/<!--[^]*?-->|<(script|style)\b[^>]*>[^]*?<\/\1\s*>/gi, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/&(?:nbsp|amp|lt|gt|quot|apos|#39);/gi, (entity) => {
      const entities: Record<string, string> = {
        "&nbsp;": " ", "&amp;": "&", "&lt;": "<", "&gt;": ">",
        "&quot;": '"', "&apos;": "'", "&#39;": "'",
      };
      return entities[entity.toLowerCase()];
    })
    .replace(/\s+/g, " ")
    .trim();
}

function readUrl(value: unknown, base?: string): URL | undefined {
  const text = readText(value);
  if (!text) return undefined;
  try {
    const url = new URL(text, base);
    if (["https:", "http:"].includes(url.protocol) && !url.username && !url.password) {
      return url;
    }
  } catch {
    return undefined;
  }
}

function readMarkets(location: string): Market[] {
  const markets = new Set<Market>();
  const labels = location.toLowerCase().replace(/\s+only$/, "").split(/\s*[,;|/]\s*/);
  for (const label of labels) {
    const market = marketLabels.get(label.trim());
    if (!market) return [];
    markets.add(market);
  }
  // A worldwide label alongside another label could describe a restriction.
  if (labels.length > 1) markets.delete("Worldwide");
  return [...markets];
}

function normalizeVacancy(value: unknown, index: number): Vacancy {
  if (!isRecord(value)) throw new Error(`Invalid Remote OK listing at index ${index}.`);

  const id = typeof value.id === "number" ? String(value.id) : readText(value.id);
  const title = toPlainText(value.position);
  const company = toPlainText(value.company);
  const listingUrl = readUrl(value.url, feedUrl);
  const postedAt = Date.parse(readText(value.date));
  if (
    !/^\d{1,32}$/.test(id) ||
    !title ||
    !company ||
    !listingUrl ||
    !["remoteok.com", "www.remoteok.com"].includes(listingUrl.hostname) ||
    !listingUrl.pathname.startsWith("/remote-jobs/") ||
    !Number.isFinite(postedAt)
  ) {
    throw new Error(`Invalid Remote OK listing at index ${index}.`);
  }

  const location = toPlainText(value.location);
  const tags = Array.isArray(value.tags) ? value.tags.map(toPlainText).filter(Boolean) : [];
  return {
    id,
    title,
    company,
    description: toPlainText(value.description),
    tags: [...new Set(tags)],
    location,
    markets: readMarkets(location),
    listingUrl: listingUrl.href,
    applyUrl: readUrl(value.apply_url, feedUrl)?.href ?? listingUrl.href,
    postedAt: new Date(postedAt).toISOString(),
  };
}

export async function getVacancies(db: D1Database): Promise<Vacancy[]> {
  const { results } = await db.prepare(`
    SELECT id, title, company, description, tags, location, markets,
           listing_url AS listingUrl, apply_url AS applyUrl, posted_at AS postedAt
    FROM vacancies
    WHERE in_latest_feed = 1
    ORDER BY posted_at DESC, id
  `).all<VacancyRow>();
  return results.map((row) => ({
    ...row,
    tags: JSON.parse(row.tags) as string[],
    markets: JSON.parse(row.markets) as Market[],
  }));
}

export async function refreshVacancies(db: D1Database): Promise<number> {
  const response = await fetch(feedUrl, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) throw new Error(`Remote OK feed returned HTTP ${response.status}.`);

  const feed: unknown = await response.json();
  if (!Array.isArray(feed)) throw new Error("Invalid Remote OK feed.");
  const offset = isRecord(feed[0]) && typeof feed[0].legal === "string" ? 1 : 0;
  const vacancies = feed.slice(offset).map((listing, index) => normalizeVacancy(listing, index + offset));
  if (!vacancies.length || new Set(vacancies.map(({ id }) => id)).size !== vacancies.length) {
    throw new Error("Remote OK feed is empty or contains duplicate listing IDs.");
  }

  // D1 runs a batch as one transaction. Historical rows retain their stable IDs.
  const upsert = db.prepare(`
    INSERT INTO vacancies (
      id, title, company, description, tags, location, markets, listing_url,
      apply_url, posted_at, in_latest_feed
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    ON CONFLICT (id) DO UPDATE SET
      title = excluded.title,
      company = excluded.company,
      description = excluded.description,
      tags = excluded.tags,
      location = excluded.location,
      markets = excluded.markets,
      listing_url = excluded.listing_url,
      apply_url = excluded.apply_url,
      posted_at = excluded.posted_at,
      in_latest_feed = 1
  `);
  await db.batch([
    db.prepare("UPDATE vacancies SET in_latest_feed = 0 WHERE in_latest_feed = 1"),
    ...vacancies.map((vacancy) => upsert.bind(
      vacancy.id,
      vacancy.title,
      vacancy.company,
      vacancy.description,
      JSON.stringify(vacancy.tags),
      vacancy.location,
      JSON.stringify(vacancy.markets),
      vacancy.listingUrl,
      vacancy.applyUrl,
      vacancy.postedAt,
    )),
  ]);
  return vacancies.length;
}
