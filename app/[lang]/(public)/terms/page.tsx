import type { Metadata } from "next";
import { LegalPolicy } from "@/components/site/legal-policy";

export const metadata: Metadata = {
  title: "Terms & Conditions",
  description: "Website, quotation, and ordering terms for AI Home Solution BD Limited.",
};

export default function TermsPage({ params }: { params: Promise<{ lang: string }> }) {
  return <LegalPolicy params={params} policy="terms" />;
}
