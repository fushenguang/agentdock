import { Stack } from "@astryxdesign/core/Stack";
import { Text } from "@astryxdesign/core/Text";
import { useTranslator } from "@astryxdesign/core/i18n";
import * as stylex from "@stylexjs/stylex";
import type { ReactNode } from "react";
import { AppearanceSwitcher } from "@/components/appearance";
import { LocaleSwitcher } from "@/components/locale";
import { Heading } from "@astryxdesign/core/Heading";
import { VisuallyHidden } from "@astryxdesign/core/VisuallyHidden";
import { PageContainer } from "@/components/layout";

const styles = stylex.create({
  row: {
    display: "flex",
    flexDirection: "column",
    alignItems: "stretch",
    gap: "0.75rem",
    "@container (min-width: 480px)": {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
    },
  },
  copy: { minWidth: 0 },
  control: {
    display: "flex",
    justifyContent: "flex-end",
    flexShrink: 0,
    "@container (max-width: 479px)": {
      alignSelf: "flex-start",
      width: "fit-content",
      maxWidth: "100%",
      justifyContent: "flex-start",
    },
  },
});

interface SettingsRowProps {
  readonly title: string;
  readonly description: string;
  readonly control: ReactNode;
}

function SettingsRow({ title, description, control }: SettingsRowProps) {
  return (
    <Stack direction="horizontal" gap={2} vAlign="start" xstyle={styles.row}>
      <Stack gap={0.5} xstyle={styles.copy}>
        <Text type="body" weight="semibold">
          {title}
        </Text>
        <Text type="supporting" color="secondary">
          {description}
        </Text>
      </Stack>
      <Stack xstyle={styles.control}>{control}</Stack>
    </Stack>
  );
}

export function SettingsBoard() {
  const t = useTranslator();
  return (
    <PageContainer>
      <VisuallyHidden>
        <Heading level={1}>{t("agentdock.nav.settings")}</Heading>
      </VisuallyHidden>
      <Stack data-page-body gap={3}>
        <SettingsRow
          title={t("agentdock.settings.appearance.title")}
          description={t("agentdock.settings.appearance.description")}
          control={<AppearanceSwitcher />}
        />
        <SettingsRow
          title={t("agentdock.settings.language.title")}
          description={t("agentdock.settings.language.description")}
          control={<LocaleSwitcher />}
        />
      </Stack>
    </PageContainer>
  );
}
