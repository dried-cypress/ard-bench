import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/server/auth";
import { ProfileForms } from "./ProfileForms";

export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const user = await getSessionUser();
  if (!user) return redirect("/");
  return <ProfileForms name={user.name} email={user.email} />;
}
