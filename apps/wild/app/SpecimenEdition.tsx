import { Icon } from "./Icons";

export type Edition = "first" | "elusive" | "standard";

export function SpecimenEdition({ edition, label }: { edition: Edition; label?: string }) {
  return <p className="edition-mark" data-edition={edition}>
    <Icon name={edition === "first" ? "brand" : edition === "elusive" ? "radar" : "check"} size={16} />
    {label ?? (edition === "first" ? "World first discovery" : edition === "elusive" ? "Elusive encounter" : "Specimen recorded")}
  </p>;
}

export function SpecimenCode({ mint }: { mint: string }) {
  return <span className="specimen-code">
    <span className="sr-only">Abbreviated mint ID</span><span dir="ltr">{mint.slice(0, 4)} / {mint.slice(-4)}</span>
  </span>;
}
