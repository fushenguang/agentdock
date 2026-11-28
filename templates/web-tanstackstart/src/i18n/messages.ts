import type { Catalog, MessagesByLocale } from "@astryxdesign/core/i18n";
import astryxZhCNSource from "../../node_modules/@astryxdesign/core/locales/zh-CN.json?raw";
import { pageCatalogs } from "./pages";

function message(defaultMessage: string, description?: string) {
  return description ? { defaultMessage, description } : { defaultMessage };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isMessageEntry(value: unknown): value is Catalog[string] {
  if (!isRecord(value) || typeof value.defaultMessage !== "string") {
    return false;
  }
  return value.description === undefined || typeof value.description === "string";
}

function parseCatalog(source: string, name: string): Catalog {
  const parsed: unknown = JSON.parse(source);
  if (!isRecord(parsed)) {
    throw new Error(`${name} must contain a catalog object`);
  }

  const catalog: Catalog = {};
  for (const [key, value] of Object.entries(parsed)) {
    if (!isMessageEntry(value)) {
      throw new Error(`${name} contains an invalid message entry: ${key}`);
    }
    catalog[key] = value;
  }
  return catalog;
}

const astryxZhCN = parseCatalog(astryxZhCNSource, "Astryx zh-CN catalog");

export const enCatalog: Catalog = {
  "agentdock.notFound.title": message("404"),
  "agentdock.notFound.description": message("The requested page does not exist."),
  "agentdock.notFound.backHome": message("Back home"),
  "agentdock.nav.label": message("Application navigation"),
  "agentdock.nav.overview": message("Overview"),
  "agentdock.nav.settings": message("Settings"),
  "agentdock.page.back": message("Back"),
  "agentdock.appearance.followHost": message("Following App appearance"),
  "agentdock.appearance.theme": message("Theme"),
  "agentdock.appearance.mode": message("Color mode"),
  "agentdock.appearance.system": message("System"),
  "agentdock.appearance.light": message("Light"),
  "agentdock.appearance.dark": message("Dark"),
  "agentdock.locale.label": message("Language"),
  "agentdock.settings.appearance.title": message("Theme and mode"),
  "agentdock.settings.appearance.description": message("Shared by every page."),
  "agentdock.settings.language.title": message("Interface language"),
  "agentdock.settings.language.description": message("Switching keeps the current page."),
};

export const zhCNCatalog: Catalog = {
  "agentdock.notFound.title": message("404"),
  "agentdock.notFound.description": message("你访问的页面不存在。"),
  "agentdock.notFound.backHome": message("返回首页"),
  "agentdock.nav.label": message("应用导航"),
  "agentdock.nav.overview": message("概览"),
  "agentdock.nav.settings": message("设置"),
  "agentdock.page.back": message("返回"),
  "agentdock.appearance.followHost": message("跟随 App 外观"),
  "agentdock.appearance.theme": message("主题"),
  "agentdock.appearance.mode": message("颜色模式"),
  "agentdock.appearance.system": message("跟随系统"),
  "agentdock.appearance.light": message("浅色"),
  "agentdock.appearance.dark": message("深色"),
  "agentdock.locale.label": message("语言"),
  "agentdock.settings.appearance.title": message("主题与颜色模式"),
  "agentdock.settings.appearance.description": message("所有页面共用。"),
  "agentdock.settings.language.title": message("界面语言"),
  "agentdock.settings.language.description": message("切换时保留当前页面。"),
};

for (const catalog of pageCatalogs) {
  Object.assign(enCatalog, catalog.en);
  Object.assign(zhCNCatalog, catalog["zh-CN"]);
}

export const APP_MESSAGES: MessagesByLocale = {
  en: enCatalog,
  "zh-CN": {
    ...astryxZhCN,
    ...zhCNCatalog,
  },
};
