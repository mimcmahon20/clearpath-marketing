import { Suspense } from "react";
import { NewRequest } from "@/screens/new-request";

export default function Page() {
  return (
    <Suspense>
      <NewRequest />
    </Suspense>
  );
}
