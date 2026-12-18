import { redirect } from "next/navigation";
import { isAdminLoggedIn } from "../../../lib/auth";
import AdminNav from "../components/AdminNav";

export const dynamic = "force-dynamic";

export default async function ProtectedAdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const loggedIn = await isAdminLoggedIn();
  if (!loggedIn) {
    redirect("/admin/login");
  }

  return (
    <div className="min-h-[100dvh] bg-canvas text-ink">
      <AdminNav />
      <main className="mx-auto max-w-7xl px-3.5 pb-[calc(6.5rem+env(safe-area-inset-bottom))] pt-5 sm:px-6 lg:px-8 lg:pb-14 lg:pt-7">
        {children}
      </main>
    </div>
  );
}
