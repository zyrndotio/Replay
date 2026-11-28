import { SharedMemoryView } from "./shared-memory-view";

export const instant = false;

export default async function SharedMemoryPage({
  params,
}: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <SharedMemoryView token={token} />;
}
