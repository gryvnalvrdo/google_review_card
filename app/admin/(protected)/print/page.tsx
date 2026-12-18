import { redirect } from "next/navigation";
import { isAdminLoggedIn } from "../../../../lib/auth";
import PrintStudioClient from "./_components/PrintStudioClient";

export const dynamic = "force-dynamic";

export default async function PrintQRCodesPage() {
  if (!(await isAdminLoggedIn())) {
    redirect("/admin/login");
  }

  return <PrintStudioClient />;
}
