import { Suspense } from "react";
import { Changes } from "@/screens/changes";

export default function Page() {
  return (
    <Suspense>
      <Changes />
    </Suspense>
  );
}
