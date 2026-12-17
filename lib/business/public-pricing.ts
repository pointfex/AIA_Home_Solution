import { amount, decimal } from './finance.ts';

export type PublicPrice = {amount:string;currency:string};
export type PublicCatalogProduct = {slug:string;availabilityStatus?:"in-stock"|"pre-order"|"out-of-stock";availableStock?:number;publicPrice?:PublicPrice};
export type PublicCatalogPrices = {products:PublicCatalogProduct[];showPublicPrice:boolean};
// Only the server-sanitized public price is accepted by cart/PDF callers.
export function publicLinePrice(price:PublicPrice|undefined,quantity:number) {
  if(!price||!Number.isInteger(quantity)||quantity<1||quantity>99)return undefined;
  try {
    return {unitPrice:decimal(amount(price.amount)),lineTotal:decimal(amount(price.amount)*BigInt(quantity)),currency:price.currency};
  } catch { return undefined; }
}
