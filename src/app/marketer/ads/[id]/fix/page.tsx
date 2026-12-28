import { Suspense } from "react";
import { FixScreen } from "@/screens/fix";

export default function Page() {
  return (
    <Suspense>
      <FixScreen />
    </Suspense>
  );
}
