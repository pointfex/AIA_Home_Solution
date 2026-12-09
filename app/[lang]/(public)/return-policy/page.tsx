import type { Metadata } from "next";
import { LegalPolicy } from "@/components/site/legal-policy";

export const metadata: Metadata = {
  title: "Return Policy",
  description: "How to report a product issue and request a return for an order supplied by AI Home Solution BD Limited.",
};

export default function ReturnPolicyPage({ params }: { params: Promise<{ lang: string }> }) {
  return <LegalPolicy params={params} policy="return-policy" />;
}
