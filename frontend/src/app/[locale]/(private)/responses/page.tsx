import { Suspense } from "react";
import ResponsesList from "@/features/responses/ResponsesList";

export default function ResponsesPage() {
  return (
    <Suspense>
      <ResponsesList />
    </Suspense>
  );
}
