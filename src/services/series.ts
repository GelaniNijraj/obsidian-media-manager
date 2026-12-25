import { App, normalizePath, TFile, TFolder } from "obsidian";
import {
  fetchMovieDetails,
  fetchSeasonEpisodes,
  fetchSeriesDetails,
  parseRuntime,
  parseYear,
  type OmdbEpisode,
  type OmdbSeriesDetails,
} from "./omdb";
import { movieNotePath } from "./movies";
import type { MediaTrackerSettings } from "../settings";

function yamlString(value: string): string {
  return `"${value.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}

async function ensureFolder(app: App, folderPath: string): Promise<void> {
  const normalized = normalizePath(folderPath);
  if (!normalized || normalized === "/") return;

  const existing = app.vault.getAbstractFileByPath(normalized);
  if (existing) {
    if (!(existing instanceof TFolder)) {
      throw new Error(`"${normalized}" exists but is not a folder.`);
    }
    return;
  }

  const parent = normalized.includes("/")
    ? normalized.slice(0, normalized.lastIndexOf("/"))
    : "";
  if (parent) await ensureFolder(app, parent);

  await app.vault.createFolder(normalized);
}

function pad(num: number, width: number): string {
  return String(num).padStart(width, "0");
}

function episodeLine(
  season: number,
  episode: OmdbEpisode,
  runtime: number | null
): string {
  const epNum = Number(episode.Episode) || 0;
  const code = `S${pad(season, 2)}E${pad(epNum, 2)}`;
  const title = episode.Title?.trim() || `Episode ${epNum}`;
  const runtimeField = runtime !== null ? ` [runtime:: ${runtime}]` : "";
  return `- [ ] ${code} ${title}${runtimeField}`;
}

export interface SeriesProgress {
  phase: "episodes" | "runtimes";
  done: number;
  total: number;
}

export async function createSeriesNote(
  app: App,
  settings: MediaTrackerSettings,
  imdbId: string,
  onProgress?: (progress: SeriesProgress) => void
): Promise<TFile> {
  const details: OmdbSeriesDetails = await fetchSeriesDetails(
    settings.omdbApiKey,
    imdbId
  );
  const totalSeasons = Math.max(1, Number(details.totalSeasons) || 1);

  const seasons: { season: number; episodes: OmdbEpisode[] }[] = [];
  for (let season = 1; season <= totalSeasons; season++) {
    onProgress?.({ phase: "episodes", done: season, total: totalSeasons });
    const episodes = await fetchSeasonEpisodes(
      settings.omdbApiKey,
      imdbId,
      season
    );
    seasons.push({ season, episodes });
  }

  // Fetch per-episode runtimes. One OMDb details call per episode.
  const totalEpisodes = seasons.reduce((sum, s) => sum + s.episodes.length, 0);
  const runtimeByKey = new Map<string, number>();
  let done = 0;
  onProgress?.({ phase: "runtimes", done, total: totalEpisodes });

  for (const { season, episodes } of seasons) {
    for (const episode of episodes) {
      const epNum = Number(episode.Episode) || 0;
      const key = `${season}-${epNum}`;
      if (episode.imdbID) {
        try {
          const epDetails = await fetchMovieDetails(
            settings.omdbApiKey,
            episode.imdbID
          );
          const runtime = parseRuntime(epDetails.Runtime);
          if (runtime !== null) runtimeByKey.set(key, runtime);
        } catch {
          // Skip failed lookups; the line still gets created without a runtime.
        }
      }
      done++;
      onProgress?.({ phase: "runtimes", done, total: totalEpisodes });
    }
  }

  const folder = settings.seriesDir?.trim() || "Personal/Series";
  await ensureFolder(app, folder);

  const year = parseYear(details.Year);
  const path = movieNotePath(app, folder, details.Title, year);

  const lines: string[] = ["---", `title: ${yamlString(details.Title)}`];
  if (year !== null) lines.push(`year: ${year}`);
  lines.push("status: watchlist");
  lines.push(`total_seasons: ${totalSeasons}`);
  lines.push(`imdb: ${yamlString(details.imdbID)}`);
  lines.push("---", "");

  for (const { season, episodes } of seasons) {
    lines.push(`## Season ${season}`, "");
    for (const episode of episodes) {
      const epNum = Number(episode.Episode) || 0;
      const runtime = runtimeByKey.get(`${season}-${epNum}`) ?? null;
      lines.push(episodeLine(season, episode, runtime));
    }
    lines.push("");
  }

  return app.vault.create(path, lines.join("\n"));
}
