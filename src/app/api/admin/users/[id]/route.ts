import { NextRequest, NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getSessionUser } from "@/lib/server/auth";
import { deleteAccount } from "@/lib/server/deleteAccount";
import { getUsersCollection } from "@/lib/server/mongodb";

export async function DELETE(_req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const session = await getSessionUser();
  const users = await getUsersCollection();
  const me = session ? await users.findOne({ _id: new ObjectId(session.id) }) : null;
  if (!session || me?.role !== "admin") return NextResponse.json({ error: "Not found." }, { status: 404 });

  const { id } = await context.params;
  if (!ObjectId.isValid(id)) return NextResponse.json({ error: "Invalid user." }, { status: 400 });
  if (id === session.id) {
    return NextResponse.json({ error: "Delete your own account from your profile." }, { status: 400 });
  }
  await deleteAccount(id);
  return NextResponse.json({ ok: true });
}
