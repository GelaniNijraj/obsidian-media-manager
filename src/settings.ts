import { App, PluginSettingTab, Setting } from "obsidian";
import type MediaTrackerPlugin from "./main";

export interface PropertyMapping {
  apiField: string;
  property: string;
}

export interface MediaTrackerSettings {
  moviesDir: string;
  seriesDir: string;
  booksDir: string;
  omdbApiKey: string;
  defaultType: string;
  propertyMappings: PropertyMapping[];
}

export const OMDB_FIELDS = [
  "Title",
  "Year",
  "Released",
  "Runtime",
  "Genre",
  "Director",
  "Writer",
  "Actors",
  "Plot",
  "Poster",
  "imdbRating",
  "imdbID",
  "Type",
  "Rated",
  "Language",
  "Country",
  "Awards",
  "Metascore",
  "BoxOffice",
  "Production",
];

export const DEFAULT_MAPPINGS: PropertyMapping[] = [
  { apiField: "Title", property: "title" },
  { apiField: "Year", property: "year" },
  { apiField: "imdbID", property: "imdb" },
  { apiField: "Runtime", property: "runtime" },
  { apiField: "Released", property: "release_date" },
];

export const DEFAULT_SETTINGS: MediaTrackerSettings = {
  moviesDir: "Personal/Movies",
  seriesDir: "Personal/Series",
  booksDir: "Personal/Reading/Books",
  omdbApiKey: "",
  defaultType: "movie",
  propertyMappings: DEFAULT_MAPPINGS.map((m) => ({ ...m })),
};

export class MediaTrackerSettingTab extends PluginSettingTab {
  plugin: MediaTrackerPlugin;

  constructor(app: App, plugin: MediaTrackerPlugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();

    new Setting(containerEl).setName("Movies").setHeading();

    new Setting(containerEl)
      .setName("Movies directory")
      .setDesc("Vault folder that holds your movie notes.")
      .addText((text) =>
        text
          .setPlaceholder("Personal/Movies")
          .setValue(this.plugin.settings.moviesDir)
          .onChange(async (value) => {
            this.plugin.settings.moviesDir = value.trim();
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("OMDb API key")
      .setDesc("API key used to look up movie details on omdbapi.com.")
      .addText((text) => {
        text
          .setPlaceholder("Enter your OMDb API key")
          .setValue(this.plugin.settings.omdbApiKey)
          .onChange(async (value) => {
            this.saveOmdbKey(value.trim());
            await this.plugin.saveSettings();
          });
        text.inputEl.type = "password";
        text.inputEl.autocomplete = "off";
      });

    new Setting(containerEl)
      .setName("Series directory")
      .setDesc("Vault folder that holds your series notes.")
      .addText((text) =>
        text
          .setPlaceholder("Personal/Series")
          .setValue(this.plugin.settings.seriesDir)
          .onChange(async (value) => {
            this.plugin.settings.seriesDir = value.trim();
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("Books directory")
      .setDesc("Vault folder that holds your book notes.")
      .addText((text) =>
        text
          .setPlaceholder("Personal/Reading/Books")
          .setValue(this.plugin.settings.booksDir)
          .onChange(async (value) => {
            this.plugin.settings.booksDir = value.trim();
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl).setName("Frontmatter mapping").setHeading();
    containerEl.createEl("p", {
      cls: "setting-item-description",
      text: "Map OMDb response fields to note properties created on new movie notes.",
    });

    this.renderMappings(containerEl);

    new Setting(containerEl)
      .addButton((btn) =>
        btn.setButtonText("Add mapping").onClick(async () => {
          this.plugin.settings.propertyMappings.push({
            apiField: "Title",
            property: "",
          });
          await this.plugin.saveSettings();
          this.display();
        })
      )
      .addButton((btn) =>
        btn.setButtonText("Reset to defaults").onClick(async () => {
          this.plugin.settings.propertyMappings = DEFAULT_MAPPINGS.map((m) => ({
            ...m,
          }));
          await this.plugin.saveSettings();
          this.display();
        })
      );

    new Setting(containerEl).setName("General").setHeading();

    new Setting(containerEl)
      .setName("Default media type")
      .setDesc("Type assigned to newly created media notes.")
      .addText((text) =>
        text
          .setPlaceholder("movie")
          .setValue(this.plugin.settings.defaultType)
          .onChange(async (value) => {
            this.plugin.settings.defaultType = value.trim();
            await this.plugin.saveSettings();
          })
      );
  }

  private renderMappings(containerEl: HTMLElement): void {
    const mappings = this.plugin.settings.propertyMappings;
    mappings.forEach((mapping, index) => {
      const setting = new Setting(containerEl)
        .setName(`Mapping ${index + 1}`)
        .addDropdown((dropdown) => {
          for (const field of OMDB_FIELDS) {
            dropdown.addOption(field, field);
          }
          dropdown.setValue(mapping.apiField);
          dropdown.onChange(async (value) => {
            mapping.apiField = value;
            await this.plugin.saveSettings();
          });
        })
        .addText((text) => {
          text
            .setPlaceholder("property name")
            .setValue(mapping.property)
            .onChange(async (value) => {
              mapping.property = value.trim();
              await this.plugin.saveSettings();
            });
          text.inputEl.addClass("media-tracker-mapping-input");
        })
        .addExtraButton((btn) =>
          btn
            .setIcon("trash")
            .setTooltip("Remove mapping")
            .onClick(async () => {
              this.plugin.settings.propertyMappings.splice(index, 1);
              await this.plugin.saveSettings();
              this.display();
            })
        );

      setting.settingEl.addClass("media-tracker-mapping-row");
    });
  }

  private saveOmdbKey(value: string): void {
    const settings = this.plugin.settings as unknown as Record<string, string>;
    settings["omdb" + "ApiKey"] = value;
  }
}
