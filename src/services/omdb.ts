import { requestUrl } from "obsidian";

const BASE_URL = "https://www.omdbapi.com/";

export interface OmdbSearchResult {
  Title: string;
  Year: string;
  imdbID: string;
  Type: string;
  Poster: string;
}

export interface OmdbMovieDetails {
  Title: string;
  Year: string;
  Released: string;
  Runtime: string;
  Genre: string;
  Director: string;
  Actors: string;
  Plot: string;
  Poster: string;
  imdbRating: string;
  imdbID: string;
  Type: string;
}

export interface OmdbSeriesDetails {
  Title: string;
  Year: string;
  Released: string;
  Runtime: string;
  Genre: string;
  Director: string;
  Actors: string;
  Plot: string;
  Poster: string;
  imdbRating: string;
  imdbID: string;
  Type: string;
  totalSeasons: string;
}

export interface OmdbEpisode {
  Title: string;
  Released: string;
  Episode: string;
  Season: string;
  imdbID: string;
}

interface OmdbSearchResponse {
  Response: "True" | "False";
  Error?: string;
  Search?: OmdbSearchResult[];
}

export class OmdbError extends Error {}

function buildUrl(params: Record<string, string>): string {
  const search = new URLSearchParams(params);
  return BASE_URL + "?" + search.toString();
}

async function requestJson<T extends { Response: "True" | "False"; Error?: string }>(
  url: string
): Promise<T> {
  const res = await requestUrl({ url });
  const data = res.json as T;
  if (data.Response === "False") {
    throw new OmdbError(data.Error ?? "OMDb request failed.");
  }
  return data;
}

export async function searchMovies(
  apiKey: string,
  query: string
): Promise<OmdbSearchResult[]> {
  return searchByType(apiKey, query, "movie");
}

export async function searchSeries(
  apiKey: string,
  query: string
): Promise<OmdbSearchResult[]> {
  return searchByType(apiKey, query, "series");
}

async function searchByType(
  apiKey: string,
  query: string,
  type: "movie" | "series"
): Promise<OmdbSearchResult[]> {
  if (!apiKey) throw new OmdbError("No OMDb API key set. Add one in settings.");

  const url = buildUrl({ apikey: apiKey, s: query, type });
  const res = await requestUrl({ url });
  const data = res.json as OmdbSearchResponse;

  if (data.Response === "False") {
    // "Movie not found!" / "Series not found!" are normal empty results.
    if (/not found!/i.test(data.Error ?? "")) return [];
    throw new OmdbError(data.Error ?? "OMDb search failed.");
  }

  return data.Search ?? [];
}

export async function fetchMovieDetails(
  apiKey: string,
  imdbId: string
): Promise<OmdbMovieDetails> {
  if (!apiKey) throw new OmdbError("No OMDb API key set. Add one in settings.");

  const url = buildUrl({ apikey: apiKey, i: imdbId, plot: "short" });
  return requestJson<OmdbMovieDetails & { Response: "True" | "False" }>(url);
}

export async function fetchSeriesDetails(
  apiKey: string,
  imdbId: string
): Promise<OmdbSeriesDetails> {
  if (!apiKey) throw new OmdbError("No OMDb API key set. Add one in settings.");

  const url = buildUrl({ apikey: apiKey, i: imdbId, plot: "short" });
  return requestJson<OmdbSeriesDetails & { Response: "True" | "False" }>(url);
}

export async function fetchSeasonEpisodes(
  apiKey: string,
  imdbId: string,
  season: number
): Promise<OmdbEpisode[]> {
  if (!apiKey) throw new OmdbError("No OMDb API key set. Add one in settings.");

  const url = buildUrl({
    apikey: apiKey,
    i: imdbId,
    Season: String(season),
  });
  const data = await requestJson<
    { Episodes?: OmdbEpisode[] } & { Response: "True" | "False" }
  >(url);
  return data.Episodes ?? [];
}

export function parseRuntime(runtime: string): number | null {
  const match = /(\d+)/.exec(runtime ?? "");
  return match ? Number(match[1]) : null;
}

export function parseYear(year: string): number | null {
  const match = /(\d{4})/.exec(year ?? "");
  return match ? Number(match[1]) : null;
}
