import { App, normalizePath, TFile, TFolder } from "obsidian";
import {
  pickAuthors,
  pickIsbn,
  pickOpenLibraryId,
  type OpenLibraryBook,
} from "./openlibrary";
import type { MediaTrackerSettings } from "../settings";

function yamlString(value: string): string {
  return `"${value.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}

function safeFileName(title: string): string {
  return title
    .replace(/[\\/:*?"<>|#^[\]]/g, "")
    .replace(/\s+/g, " ")
    .trim();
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

export function bookNotePath(
  app: App,
  booksDir: string,
  title: string
): string {
  const folder = normalizePath(booksDir || "");
  const base = safeFileName(title) || "Untitled";
  let path = normalizePath(`${folder}/${base}.md`);
  let suffix = 2;
  while (app.vault.getAbstractFileByPath(path)) {
    path = normalizePath(`${folder}/${base} (${suffix}).md`);
    suffix++;
  }
  return path;
}

function buildFrontmatter(book: OpenLibraryBook): string {
  const title = book.title?.trim() || "Untitled";
  const authors = pickAuthors(book);
  const isbn = pickIsbn(book);
  const olId = pickOpenLibraryId(book);
  const pages = book.number_of_pages_median;

  const lines: string[] = ["---", `title: ${yamlString(title)}`, "author:"];
  for (const author of authors) {
    lines.push(`- ${yamlString(author)}`);
  }

  if (isbn) lines.push(`isbn: ${yamlString(isbn)}`);
  lines.push("status: to-read");
  lines.push("started_date: null");
  lines.push("finished_date: null");
  lines.push("ratings: null");
  if (olId) lines.push(`openlibrary_id: ${olId}`);
  if (typeof pages === "number" && pages > 0) lines.push(`pages: ${pages}`);
  lines.push("---", "");
  return lines.join("\n");
}

export async function createBookNote(
  app: App,
  settings: MediaTrackerSettings,
  book: OpenLibraryBook
): Promise<TFile> {
  const folder = settings.booksDir?.trim() || "Personal/Reading/Books";
  await ensureFolder(app, folder);

  const path = bookNotePath(app, folder, book.title);
  return app.vault.create(path, buildFrontmatter(book));
}
