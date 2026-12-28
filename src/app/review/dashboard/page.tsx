import { Suspense } from "react";
import { Dashboard } from "@/screens/dashboard";

export default function Page() {
  return (
    <Suspense>
      <Dashboard />
    </Suspense>
  );
}
