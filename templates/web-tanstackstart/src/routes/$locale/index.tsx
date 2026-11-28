// astryx-template: dock-landing | package: @cogito.ai/astryx-web | intent: "workbench overview" | astryx: 0.7.8
import { Heading } from "@astryxdesign/core/Heading";
import { Text } from "@astryxdesign/core/Text";
import workbench from "@/workbench.json";
import { createFileRoute } from "@tanstack/react-router";
import { PageContainer } from "@/components/layout";

function Overview() {
  return (
    <PageContainer>
      <Heading level={1}>{workbench.title}</Heading>
      {workbench.description && <Text type="body">{workbench.description}</Text>}
    </PageContainer>
  );
}

export const Route = createFileRoute("/$locale/")({ component: Overview });
