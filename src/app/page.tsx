import { ArrowRight, ClipboardCheck, Megaphone } from "lucide-react";
import Link from "next/link";
import { Shell } from "@/components/shell";

export default function Home() {
  return (
    <Shell title="" wide={false}>
      <div className="app-hello">
        <h1>ClearPath Review</h1>
        <p className="cp-muted">Which one are you?</p>
      </div>
      <div className="cp-roles">
        <Link className="cp-role" href="/marketer">
          <b className="app-with-icon"><Megaphone className="cp-i" aria-hidden />I’m a marketer</b>
          <small>Send an ad for review and see where it is</small>
          <ArrowRight className="cp-i" aria-hidden />
        </Link>
        <Link className="cp-role" href="/review">
          <b className="app-with-icon"><ClipboardCheck className="cp-i" aria-hidden />I’m a reviewer</b>
          <small>Decide which ads can run</small>
          <ArrowRight className="cp-i" aria-hidden />
        </Link>
      </div>
    </Shell>
  );
}
