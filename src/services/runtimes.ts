import { App, TFile } from "obsidian";
import {
  fetchMovieDetails,
  fetchSeasonEpisodes,
  parseRuntime,
  OmdbError,
} from "./omdb";

export interface PopulateProgress {
  done: number;
  total: number;
}

export interface PopulateResult {
  updated: number;
  remaining: number;
  total: number;
}

const EPISODE_LINE = /^(- \[[ xX]\] )(S(\d+)E(\d+))(.*)$/;
const RUNTIME_RE = /\[runtime::\s*\d+\]/;

function pad(num: number, width: number): string {
  return String(num).padStart(width, "0");
}

function codeFor(season: number, episode: number): string {
  return `S${pad(season, 2)}E${pad(episode, 2)}`;
}

export async function populateSeriesRuntimes(
  app: App,
  file: TFile,
  apiKey: string,
  onProgress?: (progress: PopulateProgress) => void
): Promise<PopulateResult> {
  if (!apiKey) throw new OmdbError("No OMDb API key set. Add one in settings.");

  const cache = app.metadataCache.getFileCache(file);
  const imdbRaw = cache?.frontmatter?.imdb;
  const imdbId = typeof imdbRaw === "string" ? imdbRaw.trim() : "";
  if (!imdbId) throw new OmdbError("This series note has no imdb id.");

  const content = await app.vault.read(file);
  const lines = content.split("\n");

  // Collect episodes that are missing a runtime, per season.
  const missingBySeason = new Map<number, Set<number>>();
  let total = 0;
  for (const line of lines) {
    const match = EPISODE_LINE.exec(line);
    if (!match) continue;
    total++;
    const season = Number(match[3]);
    const episode = Number(match[4]);
    if (RUNTIME_RE.test(match[5])) continue;
    let set = missingBySeason.get(season);
    if (!set) {
      set = new Set<number>();
      missingBySeason.set(season, set);
    }
    set.add(episode);
  }

  let updated = 0;
  let done = 0;
  const totalToFetch = Array.from(missingBySeason.values()).reduce(
    (sum, set) => sum + set.size,
    0
  );
  onProgress?.({ done, total: totalToFetch });

  const runtimeByCode = new Map<string, number>();

  for (const [season, missingEpisodes] of missingBySeason) {
    // One request per season gives us the imdbID for every episode.
    const episodes = await fetchSeasonEpisodes(apiKey, imdbId, season);

    for (const episode of episodes) {
      const epNum = Number(episode.Episode);
      if (!missingEpisodes.has(epNum) || !episode.imdbID) continue;

      const details = await fetchMovieDetails(apiKey, episode.imdbID);
      const runtime = parseRuntime(details.Runtime);
      done++;
      onProgress?.({ done, total: totalToFetch });

      if (runtime !== null) {
        runtimeByCode.set(codeFor(season, epNum), runtime);
      }
    }
  }

  const next = lines.map((line) => {
    const match = EPISODE_LINE.exec(line);
    if (!match) return line;

    const [, prefix, , seasonStr, episodeStr, rest] = match;
    const code = codeFor(Number(seasonStr), Number(episodeStr));
    const runtime = runtimeByCode.get(code);
    if (!runtime) return line;

    const checkIndex = rest.indexOf("✅");
    const titlePart = (checkIndex >= 0 ? rest.slice(0, checkIndex) : rest).trimEnd();
    const suffix = checkIndex >= 0 ? rest.slice(checkIndex - 1).trimEnd() : "";

    if (RUNTIME_RE.test(titlePart)) return line;

    updated++;
    const withRuntime = `${titlePart} [runtime:: ${runtime}]`;
    return suffix
      ? `${prefix}${code} ${withRuntime} ${suffix}`
      : `${prefix}${code} ${withRuntime}`;
  });

  let remaining = 0;
  for (const line of next) {
    const match = EPISODE_LINE.exec(line);
    if (match && !RUNTIME_RE.test(match[5])) remaining++;
  }

  if (updated > 0) {
    await app.vault.modify(file, next.join("\n"));
  }

  return { updated, remaining, total };
}
