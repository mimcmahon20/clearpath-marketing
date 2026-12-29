"use client";

import { Search, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import { productLabel, PRODUCTS, publisherLabel } from "@/lib/labels";
import { partnerOf } from "@/lib/partner";
import { squash } from "@/lib/text";
import type { Ad, Product } from "@/lib/types";
import { Dropdown } from "./dropdown";
import { HistoryDialog } from "./history";
import { ProductName } from "./icons";
import { Empty } from "./parts";

const PAGE = 25;

export interface Column {
  head: string;
  width: string;
  /** Reads well without its heading when a phone stacks the row. */
  plain?: boolean;
}

export interface Cell {
  text: ReactNode;
  icon?: LucideIcon;
  small?: string;
  smallIcon?: LucideIcon;
  tone?: string;
}

export interface TableRow {
  ad: Ad;
  /** Extra words that search should find, such as the ad's own. */
  words: string;
  cells: Cell[];
  action: { label: string; href?: string; onClick?: () => void };
  versioned: boolean;
}

export function AdTable({ rows, columns, first, sorts, empty, filter, partners }: { /** Names the partner beside the product. */ partners?: boolean; /** One more way to narrow the list. Its first option shows everything. */ filter?: { label: string; options: [string, string][]; of: (row: TableRow) => string }; rows: TableRow[]; columns: Column[]; first: string; sorts: Record<string, { label: string; by: (a: TableRow, b: TableRow) => number }>; empty: ReactNode }) {
  const [query, setQuery] = useState("");
  const [product, setProduct] = useState<Product | "all">("all");
  const everything = filter?.options[0][0];
  const [picked, setOnly] = useState(everything);
  // The last ad from a partner can leave the list while it is filtered.
  const only = filter?.options.some(([value]) => value === picked) ? picked : everything;
  const [sort, setSort] = useState(Object.keys(sorts)[0]);
  const [pages, setPages] = useState(1);
  const [history, setHistory] = useState<Ad | null>(null);

  const by = (sorts[sort] ?? Object.values(sorts)[0]).by;
  const of = filter?.of;
  const found = useMemo(() => {
    const terms = squash(query).split(" ").filter(Boolean);
    return rows
      .filter((r) => product === "all" || r.ad.product === product)
      .filter((r) => !of || only === everything || of(r) === only)
      .filter((r) => {
        const hay = squash([r.ad.name, productLabel(r.ad), publisherLabel(r.ad), r.words].join(" "));
        return terms.every((t) => hay.includes(t));
      })
      .sort(by);
  }, [rows, query, product, by, of, only, everything]);

  if (!rows.length) return empty;
  const shown = found.slice(0, pages * PAGE);
  const clear = () => {
    setQuery("");
    setProduct("all");
    setOnly(everything);
  };

  return (
    <>
      <div className="cp-tools">
        <label className="cp-search">
          <Search className="cp-i" aria-hidden />
          <input className="cp-input" type="search" placeholder="Search ads" aria-label="Search ads" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        {filter && <Dropdown label={filter.label} value={only!} onPick={setOnly} options={filter.options} />}
        <Dropdown label="Product" value={product} onPick={setProduct} options={[["all", "All products"], ...PRODUCTS]} />
        <Dropdown label="Sort by" value={sort} onPick={setSort} options={Object.entries(sorts).map(([k, s]) => [k, s.label])} end />
      </div>
      {found.length ? (
        <>
          <div className="cp-tablebox">
            <table className="cp-table app-table">
              <thead>
                <tr>
                  <th scope="col" style={{ width: first }}>
                    Ad
                  </th>
                  {columns.map((c) => (
                    <th key={c.head} scope="col" style={{ width: c.width }}>
                      {c.head}
                    </th>
                  ))}
                  <th scope="col">
                    <span className="app-hidden">Action</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {shown.map(({ ad, cells, action, versioned }) => (
                  <tr key={ad.id}>
                    <th scope="row">
                      <b>
                        <RowAction action={action} className="app-name">
                          {ad.name}
                        </RowAction>
                      </b>
                      <small>
                        <ProductName ad={ad} />
                        {partners && partnerOf(ad) && <> · <span className="app-partner">{partnerOf(ad)}</span></>}
                        {versioned ? (
                          <>
                            {" · "}
                            <button type="button" className="app-link" aria-haspopup="dialog" aria-label={`Version history of ${ad.name}, version ${ad.version}`} onClick={() => setHistory(ad)}>
                              Version {ad.version}
                            </button>
                          </>
                        ) : (
                          " · Draft"
                        )}
                      </small>
                    </th>
                    {cells.map((c, i) => (
                      <td key={columns[i].head} data-head={columns[i].plain ? undefined : columns[i].head}>
                        <WithIcon icon={c.icon} tone={c.tone}>
                          {c.text}
                        </WithIcon>
                        {c.small && (
                          <small className={c.tone}>
                            <WithIcon icon={c.smallIcon}>{c.small}</WithIcon>
                          </small>
                        )}
                      </td>
                    ))}
                    <td>
                      <RowAction action={action} className="cp-btn" name={`${action.label} ${ad.name}`}>
                        {action.label}
                      </RowAction>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="cp-row app-more">
            <span className="cp-small cp-muted" role="status">
              Showing {shown.length} of {found.length}
            </span>
            {shown.length < found.length && (
              <button type="button" className="cp-btn" onClick={() => setPages(pages + 1)}>
                Show more
              </button>
            )}
          </div>
        </>
      ) : (
        <Empty title="No ads match" text="Try fewer words, or show everything.">
          <button type="button" className="cp-btn" onClick={clear}>
            Clear search
          </button>
        </Empty>
      )}
      <HistoryDialog ad={history} onClose={() => setHistory(null)} />
    </>
  );
}

function WithIcon({ icon: Icon, tone, children }: { icon?: LucideIcon; tone?: string; children: ReactNode }) {
  if (!Icon) return children;
  return (
    <span className="app-with-icon">
      <Icon className={`cp-i${tone ? ` ${tone}` : ""}`} aria-hidden />
      <span>{children}</span>
    </span>
  );
}

function RowAction({ action, className, name, children }: { action: TableRow["action"]; className: string; name?: string; children: ReactNode }) {
  return action.href ? (
    <Link className={className} href={action.href} aria-label={name}>
      {children}
    </Link>
  ) : (
    <button type="button" className={className} aria-label={name} onClick={action.onClick}>
      {children}
    </button>
  );
}
