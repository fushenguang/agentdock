import { DropdownMenu, type DropdownMenuOption } from "@astryxdesign/core/DropdownMenu";
import { useTranslator } from "@astryxdesign/core/i18n";
import { APPEARANCE_MODES, THEME_NAMES, THEME_OPTIONS, type AppearanceMode } from "./appearance";
import { useAppearance } from "./AppearanceProvider";

const MODE_LABEL_KEYS = {
  system: "agentdock.appearance.system",
  light: "agentdock.appearance.light",
  dark: "agentdock.appearance.dark",
} satisfies Record<AppearanceMode, string>;

export function AppearanceSwitcher() {
  const { themeName, mode, isHostControlled, setThemeName, setMode } = useAppearance();
  const t = useTranslator();

  if (isHostControlled) return <span>{t("agentdock.appearance.followHost")}</span>;

  const items: DropdownMenuOption[] = [
    {
      type: "section",
      title: t("agentdock.appearance.theme"),
      items: THEME_NAMES.map((name) => ({
        label: THEME_OPTIONS[name].label,
        icon: name === themeName ? "check" : undefined,
        onClick: () => setThemeName(name),
      })),
    },
    { type: "divider" },
    {
      type: "section",
      title: t("agentdock.appearance.mode"),
      items: APPEARANCE_MODES.map((appearanceMode) => ({
        label: t(MODE_LABEL_KEYS[appearanceMode]),
        icon: appearanceMode === mode ? "check" : undefined,
        onClick: () => setMode(appearanceMode),
      })),
    },
  ];

  return (
    <DropdownMenu
      button={{
        // The trigger reports the current value rather than the section name: this control sits
        // beside a settings row that already carries the visible label, so repeating it would print
        // the same word twice.
        label: THEME_OPTIONS[themeName].label,
        variant: "ghost",
        size: "sm",
      }}
      items={items}
      hasChevron
      presentation="adaptive"
    />
  );
}
