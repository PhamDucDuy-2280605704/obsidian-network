import { PrivateLoading } from "@/components/private/private-loading";

export default function WorkspaceLoading() {
  return <PrivateLoading current="workspaces" label="Đang tải Workspace..." />;
}
