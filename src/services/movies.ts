import { App, normalizePath, TFile, TFolder } from "obsidian";
import {
  fetchMovieDetails,
  parseRuntime,
  parseYear,
  type OmdbMovieDetails,
} from "./omdb";
import type { MediaTrackerSettings } from "../settings";

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function movieNotePath(
  app: App,
  moviesDir: string,
  title: string,
  year: number | null
): string {
  const folder = normalizePath(moviesDir || "");
  const base = slugify(title) || "untitled";
  const withYear = year ? `${base}-${year}` : base;

  let path = normalizePath(`${folder}/${withYear}.md`);
  let suffix = 2;
  while (app.vault.getAbstractFileByPath(path)) {
    path = normalizePath(`${folder}/${withYear}-${suffix}.md`);
    suffix++;
  }
  return path;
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

function yamlString(value: string): string {
  return `"${value.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}

function formatValue(apiField: string, raw: unknown): string | null {
  if (raw === undefined || raw === null) return null;
  const value = String(raw).trim();
  if (!value || value === "N/A") return null;

  switch (apiField) {
    case "Year": {
      const year = parseYear(value);
      return year !== null ? String(year) : null;
    }
    case "Runtime": {
      const runtime = parseRuntime(value);
      return runtime !== null ? String(runtime) : null;
    }
    case "Released": {
      const date = new Date(value);
      return Number.isNaN(date.getTime())
        ? yamlString(value)
        : date.toISOString().slice(0, 10);
    }
    case "imdbRating":
    case "Metascore": {
      const num = Number(value);
      return Number.isNaN(num) ? yamlString(value) : String(num);
    }
    default:
      return yamlString(value);
  }
}

function buildFrontmatter(
  details: OmdbMovieDetails,
  settings: MediaTrackerSettings
): string {
  const record = details as unknown as Record<string, unknown>;
  const lines: string[] = ["---"];
  const written = new Set<string>();

  for (const mapping of settings.propertyMappings) {
    const property = mapping.property?.trim();
    if (!property || written.has(property)) continue;

    const serialized = formatValue(mapping.apiField, record[mapping.apiField]);
    if (serialized === null) continue;

    lines.push(`${property}: ${serialized}`);
    written.add(property);
  }

  const statusProperty = "status";
  if (!written.has(statusProperty)) {
    lines.push(`${statusProperty}: watchlist`);
  }

  lines.push("---", "");
  return lines.join("\n");
}

export async function createMovieNote(
  app: App,
  settings: MediaTrackerSettings,
  imdbId: string
): Promise<TFile> {
  const details = await fetchMovieDetails(settings.omdbApiKey, imdbId);
  const folder = settings.moviesDir?.trim() || "Personal/Movies";

  await ensureFolder(app, folder);

  const year = parseYear(details.Year);
  const path = movieNotePath(app, folder, details.Title, year);
  return app.vault.create(path, buildFrontmatter(details, settings));
}

export interface MovieNoteEntry {
  file: TFile;
  title: string;
  year: number | null;
  status: string | null;
}

export function listMovieNotes(app: App, moviesDir: string): MovieNoteEntry[] {
  const folder = app.vault.getAbstractFileByPath(normalizePath(moviesDir || ""));
  if (!(folder instanceof TFolder)) return [];

  const entries: MovieNoteEntry[] = [];
  for (const child of folder.children) {
    if (!(child instanceof TFile) || child.extension !== "md") continue;
    const fm = app.metadataCache.getFileCache(child)?.frontmatter;
    entries.push({
      file: child,
      title: typeof fm?.title === "string" ? fm.title : child.basename,
      year: typeof fm?.year === "number" ? fm.year : parseYear(String(fm?.year ?? "")),
      status: typeof fm?.status === "string" ? fm.status : null,
    });
  }

  return entries.sort((a, b) => a.title.localeCompare(b.title));
}
