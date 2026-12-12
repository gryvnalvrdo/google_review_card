import { redirect } from "next/navigation";
import { isAdminLoggedIn } from "../lib/auth";

export const dynamic = "force-dynamic";

export default async function Home() {
  const loggedIn = await isAdminLoggedIn();
  redirect(loggedIn ? "/admin" : "/admin/login");
}
