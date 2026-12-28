import { CalendarDays, CircleCheck, CircleX, Clock, CreditCard, Eye, Flag, Hourglass, House, HandCoins, Megaphone, PencilLine, ShieldAlert, ShieldCheck, TriangleAlert, type LucideIcon } from "lucide-react";
import { shortDay } from "@/lib/dates";
import type { Risk } from "@/lib/derive";
import { productLabel, publisherLabel } from "@/lib/labels";
import type { Ad, Product } from "@/lib/types";
import { useApp } from "./app-state";

/** One meaning, one icon, on every screen. Icons always sit beside words, so none of them carries a meaning alone. */
export const PRODUCT_ICON: Record<Product, LucideIcon> = { loan: HandCoins, card: CreditCard, mortgage: House, other: Megaphone };
export const RISK_ICON: Record<Risk, LucideIcon> = { High: ShieldAlert, Medium: TriangleAlert, Low: ShieldCheck };
export const TURN_ICON = { needs: PencilLine, waiting: Hourglass, reading: Eye, changes: Flag, approved: CircleCheck, rejected: CircleX, soon: Clock, launch: CalendarDays } as const;

export function ProductName({ ad }: { ad: Ad }) {
  const Icon = PRODUCT_ICON[ad.product ?? "other"];
  return (
    <span className="app-with-icon">
      <Icon className="cp-i" aria-hidden />
      {productLabel(ad)}
    </span>
  );
}

/** The line under an ad's name: what it is for, which version, who it is from and when it launches. */
export function AdMeta({ ad, name, version, from, launches = true }: { ad: Ad; name?: boolean; version?: boolean; from?: boolean; launches?: boolean }) {
  const { now } = useApp();
  return (
    <p className="cp-muted app-meta">
      {name && <span>{ad.name}</span>}
      <ProductName ad={ad} />
      {version && <span>Version {ad.version}</span>}
      {from && <span>From {publisherLabel(ad)}</span>}
      {launches && ad.launchDate && (
        <span className="app-with-icon">
          <CalendarDays className="cp-i" aria-hidden />
          Launches {shortDay(ad.launchDate, now)}
        </span>
      )}
    </p>
  );
}
