import { App, Modal, Notice, setIcon } from "obsidian";
import type MediaTrackerPlugin from "../main";
import {
  searchBooks,
  coverUrl,
  pickAuthors,
  OpenLibraryError,
  type OpenLibraryBook,
} from "../services/openlibrary";
import { createBookNote } from "../services/books";

export class BookSearchModal extends Modal {
  private plugin: MediaTrackerPlugin;
  private results: OpenLibraryBook[] = [];
  private resultsEl!: HTMLElement;
  private statusEl!: HTMLElement;
  private debounceTimer: number | null = null;
  private requestId = 0;

  constructor(app: App, plugin: MediaTrackerPlugin) {
    super(app);
    this.plugin = plugin;
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("media-tracker-search-modal");

    contentEl.createEl("h2", { text: "Add a book" });

    const input = contentEl.createEl("input", {
      type: "text",
      cls: "media-tracker-search-input",
      attr: {
        placeholder: "Search book title…",
        spellcheck: "false",
        autocomplete: "off",
      },
    });

    this.statusEl = contentEl.createDiv({ cls: "media-tracker-search-status" });
    this.resultsEl = contentEl.createDiv({ cls: "media-tracker-search-results" });

    input.addEventListener("input", () => {
      if (this.debounceTimer !== null) window.clearTimeout(this.debounceTimer);
      const query = input.value.trim();
      if (query.length < 2) {
        this.results = [];
        this.renderResults();
        this.setStatus("");
        return;
      }
      this.debounceTimer = window.setTimeout(() => this.runSearch(query), 350);
    });

    input.focus();
  }

  onClose(): void {
    if (this.debounceTimer !== null) window.clearTimeout(this.debounceTimer);
    this.contentEl.empty();
  }

  private setStatus(message: string, isError = false): void {
    this.statusEl.setText(message);
    this.statusEl.toggleClass("mod-error", isError);
  }

  private async runSearch(query: string): Promise<void> {
    const id = ++this.requestId;
    this.setStatus("Searching…");
    try {
      const results = await searchBooks(query);
      if (id !== this.requestId) return;
      this.results = results;
      this.setStatus(results.length ? "" : "No matches found.");
      this.renderResults();
    } catch (err) {
      if (id !== this.requestId) return;
      this.results = [];
      this.renderResults();
      this.setStatus(
        err instanceof OpenLibraryError
          ? err.message
          : "Search failed. Check your connection.",
        true
      );
    }
  }

  private renderResults(): void {
    this.resultsEl.empty();

    if (this.results.length === 0) {
      this.resultsEl.createDiv({
        cls: "media-tracker-search-empty",
        text: "Type at least two characters to search Open Library.",
      });
      return;
    }

    for (const book of this.results) {
      const row = this.resultsEl.createDiv({ cls: "media-tracker-result" });

      const cover = row.createDiv({ cls: "media-tracker-result-poster" });
      const url = coverUrl(book);
      if (url) {
        cover.createEl("img", { attr: { src: url, alt: "" } });
      } else {
        setIcon(cover, "book");
      }

      const meta = row.createDiv({ cls: "media-tracker-result-meta" });
      meta.createDiv({ cls: "media-tracker-result-title", text: book.title });
      const authors = pickAuthors(book).join(", ");
      const year = book.first_publish_year ? ` · ${book.first_publish_year}` : "";
      meta.createDiv({
        cls: "media-tracker-result-year",
        text: `${authors}${year}`,
      });

      row.addEventListener("click", () => void this.choose(book));
    }
  }

  private async choose(book: OpenLibraryBook): Promise<void> {
    this.setStatus(`Creating note for ${book.title}…`);
    this.resultsEl.addClass("is-loading");
    try {
      const file = await createBookNote(this.app, this.plugin.settings, book);
      new Notice(`Created ${file.basename}`);
      this.close();
      await this.app.workspace.getLeaf(false).openFile(file);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Could not create book note.";
      this.setStatus(message, true);
      new Notice(message);
    } finally {
      this.resultsEl.removeClass("is-loading");
    }
  }
}
