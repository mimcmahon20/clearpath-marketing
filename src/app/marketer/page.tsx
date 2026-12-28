import { Suspense } from "react";
import { Submissions } from "@/screens/submissions";

export default function Page() {
  return (
    <Suspense>
      <Submissions />
    </Suspense>
  );
}
