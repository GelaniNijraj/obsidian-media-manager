import { ItemView, Notice, TFile, WorkspaceLeaf, normalizePath } from "obsidian";
import type MediaTrackerPlugin from "../main";
import { MovieSearchModal } from "../modals/MovieSearchModal";
import { SeriesSearchModal } from "../modals/SeriesSearchModal";
import { BookSearchModal } from "../modals/BookSearchModal";
import { populateSeriesRuntimes } from "../services/runtimes";

export const MEDIA_TRACKER_VIEW_TYPE = "media-tracker-view";

export class MediaTrackerView extends ItemView {
  private plugin: MediaTrackerPlugin;
  private watchedBtn!: HTMLButtonElement;
  private runtimesBtn!: HTMLButtonElement;
  private startBookBtn!: HTMLButtonElement;
  private finishBookBtn!: HTMLButtonElement;

  constructor(leaf: WorkspaceLeaf, plugin: MediaTrackerPlugin) {
    super(leaf);
    this.plugin = plugin;
  }

  getViewType(): string {
    return MEDIA_TRACKER_VIEW_TYPE;
  }

  getDisplayText(): string {
    return "Media Tracker";
  }

  getIcon(): string {
    return "clapperboard";
  }

  async onOpen(): Promise<void> {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("media-tracker-view");

    contentEl.createEl("h2", { text: "Movies", cls: "media-tracker-section-title" });

    const addMovieBtn = contentEl.createEl("button", {
      cls: "media-tracker-btn mod-cta",
      text: "＋ New movie",
    });
    addMovieBtn.addEventListener("click", () => {
      new MovieSearchModal(this.app, this.plugin).open();
    });

    this.watchedBtn = contentEl.createEl("button", {
      cls: "media-tracker-btn",
      text: "✓ Mark this movie as watched",
    });
    this.watchedBtn.addEventListener("click", () => void this.markActiveAsWatched());

    contentEl.createEl("h2", {
      text: "Series",
      cls: "media-tracker-section-title media-tracker-section-title-spaced",
    });

    const addSeriesBtn = contentEl.createEl("button", {
      cls: "media-tracker-btn mod-cta",
      text: "＋ New series",
    });
    addSeriesBtn.addEventListener("click", () => {
      new SeriesSearchModal(this.app, this.plugin).open();
    });

    this.runtimesBtn = contentEl.createEl("button", {
      cls: "media-tracker-btn",
      text: "⏱ Populate episode runtimes",
    });
    this.runtimesBtn.addEventListener("click", () => void this.populateRuntimes());

    contentEl.createEl("h2", {
      text: "Books",
      cls: "media-tracker-section-title media-tracker-section-title-spaced",
    });

    const addBookBtn = contentEl.createEl("button", {
      cls: "media-tracker-btn mod-cta",
      text: "＋ New book",
    });
    addBookBtn.addEventListener("click", () => {
      new BookSearchModal(this.app, this.plugin).open();
    });

    this.startBookBtn = contentEl.createEl("button", {
      cls: "media-tracker-btn",
      text: "▶ Start reading",
    });
    this.startBookBtn.addEventListener("click", () => void this.startReading());

    this.finishBookBtn = contentEl.createEl("button", {
      cls: "media-tracker-btn",
      text: "✓ Finish reading",
    });
    this.finishBookBtn.addEventListener("click", () => void this.finishReading());

    this.registerEvent(this.app.workspace.on("file-open", () => this.updateVisibility()));
    this.registerEvent(
      this.app.workspace.on("active-leaf-change", () => this.updateVisibility())
    );
    this.registerEvent(
      this.app.metadataCache.on("changed", () => this.updateVisibility())
    );
    this.registerEvent(this.app.workspace.on("layout-change", () => this.updateVisibility()));

    this.updateVisibility();
  }

  async onClose(): Promise<void> {
    this.contentEl.empty();
  }

  private getActiveFileInDir(dir: string): TFile | null {
    const file = this.app.workspace.getActiveFile();
    if (!file || file.extension !== "md") return null;

    const folder = normalizePath(dir?.trim() || "");
    if (!folder) return null;

    return file.path.startsWith(folder + "/") ? file : null;
  }

  private updateVisibility(): void {
    this.watchedBtn.toggle(
      this.getActiveFileInDir(this.plugin.settings.moviesDir) !== null
    );
    this.runtimesBtn.toggle(
      this.getActiveFileInDir(this.plugin.settings.seriesDir) !== null
    );

    const book = this.getActiveFileInDir(this.plugin.settings.booksDir);
    const status = book
      ? String(this.app.metadataCache.getFileCache(book)?.frontmatter?.status ?? "")
      : "";
    this.startBookBtn.toggle(book !== null && status !== "reading" && status !== "read");
    this.finishBookBtn.toggle(book !== null && status !== "read");
  }

  private async startReading(): Promise<void> {
    const file = this.getActiveFileInDir(this.plugin.settings.booksDir);
    if (!file) return;

    const today = new Date().toISOString().slice(0, 10);
    await this.app.fileManager.processFrontMatter(file, (frontmatter) => {
      frontmatter.status = "reading";
      frontmatter.started_date = today;
    });
    new Notice(`Started reading ${file.basename}.`);
    this.updateVisibility();
  }

  private async finishReading(): Promise<void> {
    const file = this.getActiveFileInDir(this.plugin.settings.booksDir);
    if (!file) return;

    const today = new Date().toISOString().slice(0, 10);
    await this.app.fileManager.processFrontMatter(file, (frontmatter) => {
      frontmatter.status = "read";
      frontmatter.finished_date = today;
      if (!frontmatter.started_date) {
        frontmatter.started_date = today;
      }
    });
    new Notice(`Finished reading ${file.basename}.`);
    this.updateVisibility();
  }

  private async populateRuntimes(): Promise<void> {
    const file = this.getActiveFileInDir(this.plugin.settings.seriesDir);
    if (!file) return;

    this.runtimesBtn.setText("⏱ Populating…");
    this.runtimesBtn.disabled = true;
    try {
      const result = await populateSeriesRuntimes(
        this.app,
        file,
        this.plugin.settings.omdbApiKey,
        (progress) => {
          this.runtimesBtn.setText(`Populating ${progress.done}/${progress.total}…`);
        }
      );
      const updated = `Added runtimes to ${result.updated} episode${
        result.updated === 1 ? "" : "s"
      }.`;
      const remaining =
        result.remaining > 0 ? ` ${result.remaining} still missing.` : "";
      new Notice(updated + remaining);
    } catch (err) {
      new Notice(
        err instanceof Error ? err.message : "Could not populate runtimes."
      );
    } finally {
      this.runtimesBtn.setText("⏱ Populate episode runtimes");
      this.runtimesBtn.disabled = false;
    }
  }

  private async markActiveAsWatched(): Promise<void> {
    const file = this.getActiveFileInDir(this.plugin.settings.moviesDir);
    if (!file) return;

    const today = new Date().toISOString().slice(0, 10);

    await this.app.fileManager.processFrontMatter(file, (frontmatter) => {
      frontmatter.status = "watched";
      const existing: unknown = frontmatter.watch_dates;
      const dates: string[] = Array.isArray(existing)
        ? existing.map((d) => String(d))
        : typeof existing === "string" && existing
          ? [existing]
          : [];
      if (!dates.includes(today)) {
        dates.push(today);
      }
      frontmatter.watch_dates = dates;
    });

    new Notice(`Marked ${file.basename} as watched.`);
    this.updateVisibility();
  }
}
