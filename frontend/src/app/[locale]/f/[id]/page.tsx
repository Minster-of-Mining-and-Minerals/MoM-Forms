import type { Metadata } from "next";
import { notFound } from "next/navigation";
import PublicFormPage from "@/features/public-form/PublicFormPage";
import { getPublicForm } from "@/lib/publicForm";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const form = await getPublicForm((await params).id);
  const name = form === "not_found" ? "Page not found" : form?.name || "Form";
  // Forms are reached by their link, not by search engines
  return { title: `${name} | Ministry of Mines`, robots: { index: false, follow: false } };
}

/** The public page of a form: /f/<5-character id> */
export default async function FormPage({ params }: Props) {
  const { id } = await params;
  const form = await getPublicForm(id);
  if (form === "not_found") notFound();
  return <PublicFormPage slug={form?.slug ?? id.toLowerCase()} initial={form} />;
}
