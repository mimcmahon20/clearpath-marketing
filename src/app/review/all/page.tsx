import { Suspense } from "react";
import { AllAds } from "@/screens/all-ads";

export default function Page() {
  return (
    <Suspense>
      <AllAds />
    </Suspense>
  );
}
