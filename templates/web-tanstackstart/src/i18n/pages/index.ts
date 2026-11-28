import type { Catalog } from "@astryxdesign/core/i18n";

export interface PageCatalog {
  readonly en: Catalog;
  readonly "zh-CN": Catalog;
}

export const pageCatalogs: readonly PageCatalog[] = [];
