export const standardPaymentMethods = [
  {code:'CASH',label:'Cash'},
  {code:'MOBILE_FINANCE',label:'bKash'},
  {code:'BANK_TRANSFER',label:'Bank transfer'},
] as const;

export type StandardPaymentCode=(typeof standardPaymentMethods)[number]['code'];

export const standardPaymentCodes=standardPaymentMethods.map(method=>method.code) as [StandardPaymentCode,...StandardPaymentCode[]];

export function paymentMethodOptions<T extends {id:string;code:string;label:string;active:boolean}>(rows:T[]){
  const saved=new Map(rows.map(row=>[row.code,row]));
  const standardCodes=new Set<string>(standardPaymentCodes);
  return [
    ...standardPaymentMethods.map(method=>saved.get(method.code)||{id:method.code,...method,active:true}),
    ...rows.filter(row=>!standardCodes.has(row.code)),
  ];
}
