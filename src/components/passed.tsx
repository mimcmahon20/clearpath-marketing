import { Check, ChevronDown } from "lucide-react";

/** What the automatic check looked for and didn't find. Closed until someone wants to know. */
export function Passed({ list, other }: { list: string[]; /** Something else did come up. */ other: boolean }) {
  if (!list.length) return null;
  return (
    <details className="cp-finding">
      <summary>
        <b>
          {list.length} {other ? "other " : ""}
          {list.length === 1 ? "check" : "checks"} passed
        </b>
        <ChevronDown className="cp-i" aria-hidden />
      </summary>
      {/* The list sits in its own box: lists have no padding of their own here. */}
      <div className="cp-finding-body">
        <ul className="cp-stack app-tight">
          {list.map((text) => (
            <li key={text} className="cp-status is-approved app-passed">
              <Check className="cp-i" aria-hidden />
              {text}
            </li>
          ))}
        </ul>
      </div>
    </details>
  );
}
