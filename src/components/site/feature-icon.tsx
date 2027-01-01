import { Icon, type IconName } from "@/components/ui/icon";

type FeatureIconName = "workspace" | "shield" | "bell" | "layers";

const iconByFeature: Record<FeatureIconName, IconName> = {
  workspace: "workspace",
  shield: "shield-check",
  bell: "bell",
  layers: "layers",
};

export function FeatureIcon({ name }: { name: FeatureIconName }) {
  return (
    <span className="feature-icon" aria-hidden="true">
      <Icon name={iconByFeature[name]} size={21} strokeWidth={1.6} />
    </span>
  );
}
