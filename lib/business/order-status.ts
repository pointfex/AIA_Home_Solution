type Quantity={toString():string};
type DeliveredItem={quantity:Quantity;deliveries:{quantity:Quantity}[]};
// Database quantities have at most four fractional places; keep comparisons exact.
function units(value:Quantity){const [whole,fraction='']=value.toString().split('.');return BigInt(whole+fraction.padEnd(4,'0'));}
export function orderStatus(state:string,items:DeliveredItem[]){
 if(state==='VOIDED')return 'Voided';
 if(!items.length)return 'Awaiting delivery';
 const positions=items.map(item=>({ordered:units(item.quantity),delivered:item.deliveries.reduce((sum,row)=>sum+units(row.quantity),BigInt(0))}));
 return positions.every(row=>row.delivered>=row.ordered)?'Delivered':positions.some(row=>row.delivered>BigInt(0))?'Partially delivered':'Awaiting delivery';
}
