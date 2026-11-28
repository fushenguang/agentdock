import { createServerFn } from "@tanstack/react-start";
import { getCookie } from "@tanstack/react-start/server";
import { APPEARANCE_COOKIE_NAME, parseAppearanceCookie, parseHostAppearance } from "./appearance";

type HostAppearanceGlobal = {
  get?: () => unknown;
};

export const getServerAppearance = createServerFn({ method: "GET" }).handler(() => {
  const hostAppearance = (
    globalThis as typeof globalThis & { THEFOOLAI_HOST_APPEARANCE?: HostAppearanceGlobal }
  ).THEFOOLAI_HOST_APPEARANCE?.get?.();
  const parsedHostAppearance = parseHostAppearance(hostAppearance);
  if (parsedHostAppearance) return parsedHostAppearance;
  return parseAppearanceCookie(getCookie(APPEARANCE_COOKIE_NAME));
});
