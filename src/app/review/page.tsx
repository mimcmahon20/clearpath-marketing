import { Suspense } from "react";
import { Review } from "@/screens/review";

export default function Page() {
  return (
    <Suspense>
      <Review />
    </Suspense>
  );
}
