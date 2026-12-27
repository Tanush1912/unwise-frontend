import { inviteManifest } from "@/lib/invite-manifest"

export const GET = async (request: Request, { params }: { params: Promise<{ code: string }> }) =>
  inviteManifest("f", (await params).code, new URL(request.url).searchParams.get("me"))
