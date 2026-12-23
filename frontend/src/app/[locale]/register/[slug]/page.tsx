import { notFound, redirect } from "next/navigation";
import { getPublicForm } from "@/lib/publicForm";

/** Addresses from before short IDs (/register/volunteer-professionals): on to /f/<id>. */
export default async function OldFormLink({ params }: { params: Promise<{ locale: string; slug: string }> }) {
  const { locale, slug } = await params;
  const form = await getPublicForm(slug);
  if (form === "not_found") notFound();
  redirect(`/${locale}/f/${form?.slug ?? encodeURIComponent(slug)}`);
}
