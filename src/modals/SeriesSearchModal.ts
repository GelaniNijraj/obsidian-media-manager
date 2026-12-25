import { App, Modal, Notice, setIcon } from "obsidian";
import type MediaTrackerPlugin from "../main";
import {
  searchSeries,
  OmdbError,
  type OmdbSearchResult,
} from "../services/omdb";
import { createSeriesNote } from "../services/series";

export class SeriesSearchModal extends Modal {
  private plugin: MediaTrackerPlugin;
  private results: OmdbSearchResult[] = [];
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

    contentEl.createEl("h2", { text: "Add a series" });

    const input = contentEl.createEl("input", {
      type: "text",
      cls: "media-tracker-search-input",
      attr: {
        placeholder: "Search series title…",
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
      const results = await searchSeries(this.plugin.settings.omdbApiKey, query);
      if (id !== this.requestId) return;
      this.results = results;
      this.setStatus(results.length ? "" : "No matches found.");
      this.renderResults();
    } catch (err) {
      if (id !== this.requestId) return;
      this.results = [];
      this.renderResults();
      this.setStatus(
        err instanceof OmdbError ? err.message : "Search failed. Check your connection.",
        true
      );
    }
  }

  private renderResults(): void {
    this.resultsEl.empty();

    if (this.results.length === 0) {
      this.resultsEl.createDiv({
        cls: "media-tracker-search-empty",
        text: "Type at least two characters to search OMDb.",
      });
      return;
    }

    for (const result of this.results) {
      const row = this.resultsEl.createDiv({ cls: "media-tracker-result" });

      const poster = row.createDiv({ cls: "media-tracker-result-poster" });
      if (result.Poster && result.Poster !== "N/A") {
        poster.createEl("img", { attr: { src: result.Poster, alt: "" } });
      } else {
        setIcon(poster, "tv");
      }

      const meta = row.createDiv({ cls: "media-tracker-result-meta" });
      meta.createDiv({ cls: "media-tracker-result-title", text: result.Title });
      meta.createDiv({
        cls: "media-tracker-result-year",
        text: result.Year || "—",
      });

      row.addEventListener("click", () => void this.choose(result));
    }
  }

  private async choose(result: OmdbSearchResult): Promise<void> {
    this.setStatus(`Loading episodes for ${result.Title}…`);
    this.resultsEl.addClass("is-loading");
    try {
      const file = await createSeriesNote(
        this.app,
        this.plugin.settings,
        result.imdbID,
        (progress) => {
          this.setStatus(
            progress.phase === "episodes"
              ? `Loading episodes… season ${progress.done}/${progress.total}`
              : `Loading runtimes… ${progress.done}/${progress.total}`
          );
        }
      );
      new Notice(`Created ${file.basename}`);
      this.close();
      await this.app.workspace.getLeaf(false).openFile(file);
    } catch (err) {
      const message =
        err instanceof OmdbError ? err.message : "Could not create series note.";
      this.setStatus(message, true);
      new Notice(message);
    } finally {
      this.resultsEl.removeClass("is-loading");
    }
  }
}
