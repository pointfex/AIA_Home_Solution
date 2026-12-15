import { connection } from "next/server";
import { publishedSite } from "@/lib/server/published";

export async function GET(request: Request) {
  await connection();
  const { products, showPublicPrice } = await publishedSite();
  const availabilityOnly = new URL(request.url).searchParams.get("view") === "availability";
  return Response.json({
    products: products.map(({ slug, publicPrice, availabilityStatus }) => ({
      slug,
      availabilityStatus,
      ...(!availabilityOnly && publicPrice ? { publicPrice } : {}),
    })),
    showPublicPrice: !availabilityOnly && showPublicPrice,
  }, { headers: { "Cache-Control": "no-store" } });
}
