import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { VisualLab } from "../../lab/VisualLab";
import "../../lab/lab.css";

export const metadata: Metadata = {
  title: "Extraordinary Life — Visual Laboratory",
  robots: { index: false, follow: false },
};

export default function VisualLabPage() {
  if (process.env.NODE_ENV !== "development") notFound();
  return <VisualLab />;
}
