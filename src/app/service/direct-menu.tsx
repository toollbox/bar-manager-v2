"use client";

import { Check, GlassWater, Minus, Plus, Search, X } from "lucide-react";
import { useEffect, useRef, useState, useTransition } from "react";

import { CatalogImage } from "@/app/inventory/catalog-image";
import { serveProduct } from "@/app/service/actions";
import { renderQuantity } from "@/components/quantity";
import { useVolumeUnit } from "@/components/volume-unit-context";
import { matchesSearch } from "@/domain/search";
import {
  maxServings,
  servingCount,
  type Serving,
  type ServingKind,
} from "@/domain/serving";
import {
  effectiveLiquidUnit,
  formatQuantity,
  toBaseQuantity,
  unitLabel,
  type BaseUnit,
} from "@/domain/units";
import type { IconLabel } from "@/lib/ingredient-icons";

export type DirectProduct = {
  id: string;
  label: string;
  ingredient: string;
  baseUnit: BaseUnit;
  stock: number;
  servings: Serving[];
  icon: { src: string; label?: IconLabel };
  imagePath: string | null;
  imageUrl: string | null;
};

type Message = { tone: "success" | "error"; text: string };

// At or below this many possible servings a drink is flagged as running low.
const LOW_SERVINGS = 3;

function LeftBadge({ product }: { product: DirectProduct }) {
  const usual = product.servings[0];
  const left = Math.floor(product.stock / usual.amount + 1e-9);
  return (
    <span
      className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${left <= LOW_SERVINGS ? "bg-warning-soft text-warning" : "bg-success-soft text-success"}`}
    >
      {left === 0 ? "Almost empty" : `${servingCount(usual.kind, left)} left`}
    </span>
  );
}

function MessageLine({ message }: { message: Message }) {
  return (
    <p
      aria-live="polite"
      className={`rounded-xl px-3 py-2.5 text-sm ${message.tone === "success" ? "bg-success-soft text-success" : "bg-danger-soft text-danger"}`}
    >
      {message.tone === "success" ? (
        <Check className="mr-1.5 inline" size={15} />
      ) : null}
      {message.text}
    </p>
  );
}

/** Products served on their own: a shot, a can, or a glass. */
export function DirectMenu({
  title,
  products,
  locationId,
  organizationId,
  empty,
}: {
  title: string;
  products: DirectProduct[];
  locationId: string;
  organizationId: string;
  empty: string;
}) {
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [message, setMessage] = useState<Message | null>(null);
  // A product that was just emptied leaves the list, which closes its pop-up.
  const selected = products.find((item) => item.id === selectedId) ?? null;
  const open = selected !== null;

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSelectedId(null);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (products.length === 0)
    return (
      <section
        aria-label={title}
        className="mt-5 space-y-4 rounded-2xl border border-dashed border-border-strong bg-surface px-6 py-14 text-center"
      >
        {message ? <MessageLine message={message} /> : null}
        <GlassWater className="mx-auto text-muted-foreground" size={28} />
        <p className="text-sm text-muted-foreground">{empty}</p>
      </section>
    );

  const shown = products.filter((item) =>
    matchesSearch(`${item.label} ${item.ingredient}`, search),
  );
  return (
    <section aria-label={title} className="mt-5">
      <div className="relative sm:max-w-sm">
        <Search
          aria-hidden="true"
          className="absolute left-3 top-3 text-muted-foreground"
          size={18}
        />
        <input
          aria-label={`Search ${title.toLowerCase()}`}
          className="h-11 w-full rounded-xl border border-border bg-surface py-2.5 pl-10 pr-3 text-sm"
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Brand, name, or ingredient…"
          type="search"
          value={search}
        />
      </div>
      {message && !open ? (
        <div className="mt-4">
          <MessageLine message={message} />
        </div>
      ) : null}
      {shown.length === 0 ? (
        <p className="mt-5 rounded-2xl border border-dashed border-border-strong bg-surface p-8 text-center text-sm text-muted-foreground">
          Nothing matches “{search.trim()}”.
        </p>
      ) : null}
      <div className="mt-5 grid grid-cols-2 gap-3 min-[540px]:grid-cols-3 min-[700px]:grid-cols-4 min-[900px]:grid-cols-6">
        {shown.map((product) => (
          <article
            className="overflow-hidden rounded-2xl border border-border bg-surface hover:border-border-strong"
            key={product.id}
          >
            <button
              className="block w-full text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
              onClick={() => {
                setMessage(null);
                setSelectedId(product.id);
              }}
              type="button"
            >
              <div className="relative">
                <CatalogImage
                  alt={product.label}
                  aspect="square"
                  canUpload={false}
                  currentPath={product.imagePath}
                  entityId={product.id}
                  entityType="products"
                  fallbackLabel={product.icon.label}
                  fallbackUrl={product.icon.src}
                  fit="contain"
                  imageUrl={product.imageUrl}
                  organizationId={organizationId}
                />
                <span className="absolute right-2 top-2">
                  <LeftBadge product={product} />
                </span>
              </div>
              <div className="px-3 pb-3 pt-2.5">
                <h2 className="line-clamp-2 text-sm font-semibold">
                  {product.label}
                </h2>
                <p className="mt-0.5 truncate text-xs text-muted-foreground">
                  {product.ingredient}
                </p>
              </div>
            </button>
          </article>
        ))}
      </div>
      {selected ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 pb-[4.75rem] min-[480px]:items-center min-[480px]:p-6 min-[480px]:pl-[7.5rem]"
          onClick={(event) => {
            if (event.target === event.currentTarget) setSelectedId(null);
          }}
        >
          <aside
            aria-label="Serve a drink"
            aria-modal="true"
            className="max-h-full w-full max-w-md overflow-y-auto rounded-t-3xl border border-border bg-surface shadow-2xl min-[480px]:rounded-2xl"
            role="dialog"
          >
            <div className="flex items-start justify-between gap-3 border-b border-border-subtle px-5 py-4">
              <div className="min-w-0">
                <p className="text-lg font-semibold">{selected.label}</p>
                <OnHand product={selected} />
              </div>
              <button
                aria-label="Close"
                className="grid size-10 shrink-0 place-items-center rounded-xl text-secondary hover:bg-surface-subtle"
                onClick={() => setSelectedId(null)}
                type="button"
              >
                <X size={20} />
              </button>
            </div>
            <ServeForm
              key={selected.id}
              locationId={locationId}
              message={message}
              onMessage={setMessage}
              product={selected}
            />
          </aside>
        </div>
      ) : null}
    </section>
  );
}

function OnHand({ product }: { product: DirectProduct }) {
  const volumeUnit = useVolumeUnit();
  return (
    <p className="mt-0.5 text-sm text-muted-foreground">
      On hand: {renderQuantity(product.stock, product.baseUnit, volumeUnit)}
    </p>
  );
}

function ServeForm({
  product,
  locationId,
  message,
  onMessage,
}: {
  product: DirectProduct;
  locationId: string;
  message: Message | null;
  onMessage: (message: Message | null) => void;
}) {
  const volumeUnit = useVolumeUnit();
  const [kind, setKind] = useState<ServingKind>(
    () =>
      product.servings.find((item) => maxServings(product.stock, item.amount))
        ?.kind ?? "custom",
  );
  const [custom, setCustom] = useState("");
  const [count, setCount] = useState(1);
  const [saving, startSaving] = useTransition();
  // Kept until the drink is recorded, so trying again never pours it twice.
  const requestId = useRef<string | null>(null);

  const unit = effectiveLiquidUnit(
    product.baseUnit,
    product.baseUnit,
    volumeUnit,
  );
  const amount =
    kind === "custom"
      ? toBaseQuantity(Number(custom) || 0, unit, product.baseUnit)
      : (product.servings.find((item) => item.kind === kind)?.amount ?? 0);
  const most = maxServings(product.stock, amount);
  const canServe = count >= 1 && count <= most;

  function change(update: () => void) {
    requestId.current = null;
    onMessage(null);
    update();
  }

  function serve() {
    if (!canServe || saving) return;
    requestId.current ??= crypto.randomUUID();
    const id = requestId.current;
    startSaving(async () => {
      try {
        const result = await serveProduct({
          productId: product.id,
          locationId,
          kind,
          amount,
          count,
          requestId: id,
        });
        requestId.current = null;
        if (result.status === "success") {
          setCount(1);
          setCustom("");
        }
        onMessage({
          tone: result.status,
          text:
            result.status === "success"
              ? `Served ${servingCount(kind, count)} of ${product.label}.`
              : result.message,
        });
      } catch {
        onMessage({
          tone: "error",
          text: "No answer from the server. Try again; it will not be counted twice.",
        });
      }
    });
  }

  const choice = (selected: boolean) =>
    `min-h-14 rounded-xl border px-3 py-2 text-left text-sm font-semibold disabled:opacity-45 ${selected ? "border-primary bg-primary text-primary-foreground" : "border-border bg-surface text-secondary hover:bg-surface-muted"}`;

  return (
    <form
      className="space-y-4 p-5"
      onSubmit={(event) => {
        event.preventDefault();
        serve();
      }}
    >
      <div aria-label="Serving" className="grid grid-cols-2 gap-2" role="group">
        {product.servings.map((item) => (
          <button
            aria-pressed={item.kind === kind}
            className={choice(item.kind === kind)}
            disabled={saving || maxServings(product.stock, item.amount) === 0}
            key={item.kind}
            onClick={() => change(() => setKind(item.kind))}
            type="button"
          >
            {item.label}
            {product.baseUnit === "ml" ? (
              <span className="block text-xs font-normal opacity-80">
                {formatQuantity(item.amount, "ml", volumeUnit)}
              </span>
            ) : null}
          </button>
        ))}
        {product.baseUnit === "ml" ? (
          <button
            aria-pressed={kind === "custom"}
            className={choice(kind === "custom")}
            disabled={saving}
            onClick={() => change(() => setKind("custom"))}
            type="button"
          >
            Other amount
          </button>
        ) : null}
      </div>
      {kind === "custom" ? (
        <label className="block text-xs font-semibold text-secondary">
          Amount per drink ({unitLabel(unit)})
          <input
            className="mt-1.5 h-11 w-full rounded-xl border border-border bg-surface px-3 text-sm font-normal"
            disabled={saving}
            inputMode="decimal"
            min="0"
            onChange={(event) => change(() => setCustom(event.target.value))}
            step="any"
            type="number"
            value={custom}
          />
        </label>
      ) : null}
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm font-semibold text-secondary">How many</span>
        <div className="flex items-center gap-2">
          <button
            aria-label="One fewer"
            className="grid size-11 place-items-center rounded-xl border border-border hover:bg-surface-muted disabled:opacity-40"
            disabled={saving || count <= 1}
            onClick={() => change(() => setCount(count - 1))}
            type="button"
          >
            <Minus size={18} />
          </button>
          <output
            aria-label="Number of drinks"
            className="w-10 text-center text-lg font-semibold"
          >
            {count}
          </output>
          <button
            aria-label="One more"
            className="grid size-11 place-items-center rounded-xl border border-border hover:bg-surface-muted disabled:opacity-40"
            disabled={saving || count >= most}
            onClick={() => change(() => setCount(count + 1))}
            type="button"
          >
            <Plus size={18} />
          </button>
        </div>
      </div>
      {amount > 0 && !canServe ? (
        <p className="text-sm text-warning">
          {most === 0
            ? "There is not enough left for this serving."
            : `There is only enough for ${servingCount(kind, most)}.`}
        </p>
      ) : null}
      {message ? <MessageLine message={message} /> : null}
      <button
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-50"
        disabled={saving || !canServe}
      >
        <GlassWater size={17} />
        {saving ? "Recording…" : `Serve ${servingCount(kind, count)}`}
      </button>
    </form>
  );
}
