import { connection } from "next/server";
import { publishedSite } from "@/lib/server/published";

export async function GET() {
  await connection();
  const { products, showPublicPrice } = await publishedSite();
  return Response.json({ products:products.map(({slug,publicPrice,availabilityStatus,availableStock})=>({slug,availabilityStatus,...(availableStock!==undefined?{availableStock}:{}),...(publicPrice?{publicPrice}:{})})), showPublicPrice }, { headers: { "Cache-Control": "no-store" } });
}
