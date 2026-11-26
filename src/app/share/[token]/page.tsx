import { SharedMemoryView } from "./shared-memory-view";

export const instant = false;

export default async function SharedMemoryPage({
  params,
}: PageProps<"/share/[token]">) {
  const { token } = await params;
  return <SharedMemoryView token={token} />;
}
