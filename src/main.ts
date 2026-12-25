import { Notice, Plugin, WorkspaceLeaf } from "obsidian";
import {
  DEFAULT_SETTINGS,
  MediaTrackerSettingTab,
  type MediaTrackerSettings,
} from "./settings";
import {
  MEDIA_TRACKER_VIEW_TYPE,
  MediaTrackerView,
} from "./views/MoviesView";
import { MovieSearchModal } from "./modals/MovieSearchModal";
import { SeriesSearchModal } from "./modals/SeriesSearchModal";
import { BookSearchModal } from "./modals/BookSearchModal";

export default class MediaTrackerPlugin extends Plugin {
  settings!: MediaTrackerSettings;

  async onload(): Promise<void> {
    await this.loadSettings();

    this.registerView(
      MEDIA_TRACKER_VIEW_TYPE,
      (leaf) => new MediaTrackerView(leaf, this)
    );

    this.addRibbonIcon("clapperboard", "Open Media Tracker", () => {
      void this.activateView();
    });

    this.addCommand({
      id: "open-media-tracker",
      name: "Open Media Tracker",
      callback: () => void this.activateView(),
    });

    this.addCommand({
      id: "create-movie-note",
      name: "Create new movie note",
      callback: () => new MovieSearchModal(this.app, this).open(),
    });

    this.addCommand({
      id: "create-series-note",
      name: "Create new series note",
      callback: () => new SeriesSearchModal(this.app, this).open(),
    });

    this.addCommand({
      id: "create-book-note",
      name: "Create new book note",
      callback: () => new BookSearchModal(this.app, this).open(),
    });

    this.addSettingTab(new MediaTrackerSettingTab(this.app, this));
  }

  async activateView(): Promise<void> {
    const { workspace } = this.app;
    let leaf: WorkspaceLeaf | null =
      workspace.getLeavesOfType(MEDIA_TRACKER_VIEW_TYPE)[0] ?? null;

    if (!leaf) {
      leaf = workspace.getRightLeaf(false);
      await leaf?.setViewState({
        type: MEDIA_TRACKER_VIEW_TYPE,
        active: true,
      });
    }

    if (leaf) {
      await workspace.revealLeaf(leaf);
    } else {
      new Notice("Could not open Media Tracker view.");
    }
  }

  async loadSettings(): Promise<void> {
    this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
  }

  async saveSettings(): Promise<void> {
    await this.saveData(this.settings);
  }
}
