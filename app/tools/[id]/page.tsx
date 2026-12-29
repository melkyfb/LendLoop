import { ToolDetail } from "@/components/ToolDetail";
export default async function Detail({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return <ToolDetail id={(await params).id} />;
}
