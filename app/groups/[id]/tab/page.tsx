import { MemberTab } from "@/components/tab-pages"

export default async function TabPage({ params }: { params: Promise<{ id: string }> }) {
  return <MemberTab groupId={(await params).id} />
}
