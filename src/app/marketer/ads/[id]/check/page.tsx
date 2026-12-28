import { Suspense } from "react";
import { CheckScreen } from "@/screens/check";

export default function Page() {
  return (
    <Suspense>
      <CheckScreen />
    </Suspense>
  );
}
