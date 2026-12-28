import { Suspense } from "react";
import { Record } from "@/screens/record";

export default function Page() {
  return (
    <Suspense>
      <Record />
    </Suspense>
  );
}
