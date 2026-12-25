import { requestUrl } from "obsidian";

const SEARCH_URL = "https://openlibrary.org/search.json";

export interface OpenLibraryBook {
  key: string;
  title: string;
  author_name?: string[];
  first_publish_year?: number;
  isbn?: string[];
  cover_i?: number;
  number_of_pages_median?: number;
  edition_key?: string[];
  cover_edition_key?: string;
}

export class OpenLibraryError extends Error {}

interface SearchResponse {
  docs?: OpenLibraryBook[];
}

export async function searchBooks(query: string): Promise<OpenLibraryBook[]> {
  const params = new URLSearchParams({
    title: query,
    limit: "10",
    fields:
      "key,title,author_name,first_publish_year,isbn,cover_i,number_of_pages_median,edition_key,cover_edition_key",
  });

  let data: SearchResponse;
  try {
    const res = await requestUrl({ url: `${SEARCH_URL}?${params.toString()}` });
    data = res.json as SearchResponse;
  } catch {
    throw new OpenLibraryError("Could not reach Open Library.");
  }

  return data.docs ?? [];
}

export function coverUrl(book: OpenLibraryBook): string | null {
  if (!book.cover_i) return null;
  return `https://covers.openlibrary.org/b/id/${book.cover_i}-S.jpg`;
}

export function pickIsbn(book: OpenLibraryBook): string | null {
  const isbns = (book.isbn ?? []).filter(Boolean);
  if (isbns.length === 0) return null;
  return isbns.find((i) => i.length === 13) ?? isbns[0];
}

export function pickOpenLibraryId(book: OpenLibraryBook): string | null {
  if (book.cover_edition_key) return book.cover_edition_key;
  if (book.edition_key && book.edition_key.length > 0) return book.edition_key[0];
  const workId = book.key?.replace("/works/", "");
  return workId || null;
}

export function pickAuthors(book: OpenLibraryBook): string[] {
  const authors = (book.author_name ?? []).filter(Boolean);
  return authors.length > 0 ? authors : ["Unknown"];
}
