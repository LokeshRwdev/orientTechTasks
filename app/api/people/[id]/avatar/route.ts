import { NextResponse, type NextRequest } from "next/server";
import { canManageUsers, getAuthContext } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { getAvatarsBucket, getSupabaseUrl } from "@/lib/supabase/env";
import { AVATAR_MIME_TO_EXT, validateAvatarFile } from "@/lib/storage";

function extractAvatarObjectPath(
  avatarUrl: string | null,
  personId: string,
  bucket: string,
): string | null {
  if (!avatarUrl) return null;
  try {
    const url = new URL(avatarUrl);
    const projectUrl = getSupabaseUrl();
    if (!projectUrl || url.origin !== new URL(projectUrl).origin) return null;
    const marker = `/storage/v1/object/public/${bucket}/`;
    const idx = url.pathname.indexOf(marker);
    if (idx < 0) return null;
    const objectPath = decodeURIComponent(url.pathname.slice(idx + marker.length));
    return objectPath.startsWith(`${personId}/`) ? objectPath : null;
  } catch {
    return null;
  }
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const ctx = await getAuthContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id: personId } = await context.params;
  const supabase = await createClient();

  const { data: targetProfile, error: profileFetchErr } = await supabase
    .from("profiles")
    .select("id, avatar_url, manager_id")
    .eq("id", personId)
    .single();

  if (profileFetchErr || !targetProfile) {
    return NextResponse.json({ error: "Profile not found" }, { status: 404 });
  }

  const isSelf = ctx.userId === personId;
  const isAdmin = ctx.roleSlug === "admin";
  const isManagerOfPerson =
    canManageUsers(ctx) && targetProfile.manager_id === ctx.userId;

  if (!isSelf && !isAdmin && !isManagerOfPerson) {
    return NextResponse.json(
      { error: "You do not have permission to update this avatar" },
      { status: 403 },
    );
  }

  const formData = await request.formData();
  const file = formData.get("file");

  if (!(file instanceof File)) {
    return NextResponse.json({ error: "No image file provided" }, { status: 400 });
  }

  const validationError = validateAvatarFile(file);
  if (validationError) {
    return NextResponse.json({ error: validationError }, { status: 400 });
  }

  const bucket = getAvatarsBucket();
  const ext = AVATAR_MIME_TO_EXT[file.type] || "png";
  const filePath = `${personId}/avatar-${crypto.randomUUID()}.${ext}`;
  const previousPath = extractAvatarObjectPath(
    targetProfile.avatar_url,
    personId,
    bucket,
  );

  const storageClient = isSelf || isAdmin ? supabase : createAdminClient();
  const storage = storageClient.storage.from(bucket);

  const { error: uploadErr } = await storage.upload(filePath, file, {
    contentType: file.type,
    upsert: false,
  });

  if (uploadErr) {
    return NextResponse.json({ error: uploadErr.message }, { status: 400 });
  }

  const { data: pub } = storage.getPublicUrl(filePath);

  const { error: updateErr } = await supabase
    .from("profiles")
    .update({ avatar_url: pub.publicUrl })
    .eq("id", personId);

  if (updateErr) {
    await storage.remove([filePath]);
    return NextResponse.json({ error: updateErr.message }, { status: 400 });
  }

  if (previousPath && previousPath !== filePath) {
    await storage.remove([previousPath]);
  }

  return NextResponse.json({ avatarUrl: pub.publicUrl });
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const ctx = await getAuthContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id: personId } = await context.params;
  if (ctx.userId !== personId) {
    return NextResponse.json(
      { error: "You can only remove your own profile picture" },
      { status: 403 },
    );
  }

  const supabase = await createClient();
  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("avatar_url")
    .eq("id", personId)
    .single();

  if (profileError || !profile) {
    return NextResponse.json({ error: "Profile not found" }, { status: 404 });
  }

  const isSelf = ctx.userId === personId;
  const isAdmin = ctx.roleSlug === "admin";
  if (!isSelf && !isAdmin) {
    return NextResponse.json(
      { error: "Only the member or an Admin can remove this profile picture" },
      { status: 403 },
    );
  }

  const bucket = getAvatarsBucket();
  const objectPath = extractAvatarObjectPath(profile.avatar_url, personId, bucket);
  const { error: updateError } = await supabase
    .from("profiles")
    .update({ avatar_url: null })
    .eq("id", personId);

  if (updateError) {
    return NextResponse.json({ error: updateError.message }, { status: 400 });
  }

  if (objectPath) {
    const storageClient = isAdmin && !isSelf ? createAdminClient() : supabase;
    const { error: removeError } = await storageClient.storage.from(bucket).remove([objectPath]);
    if (removeError) {
      return NextResponse.json({ error: removeError.message }, { status: 400 });
    }
  }

  return NextResponse.json({ avatarUrl: null });
}
