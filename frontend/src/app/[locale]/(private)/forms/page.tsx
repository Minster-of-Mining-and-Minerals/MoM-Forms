import { Suspense } from "react";
import FormsList from "@/features/forms/component/FormsList";

export default function FormsPage() {
  return (
    <Suspense>
      <FormsList />
    </Suspense>
  );
}
