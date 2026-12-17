import 'server-only';
import type {Prisma} from '@prisma/client';
import {standardPaymentMethods} from '@/lib/business/payment-methods';
import {audit} from './security';

export async function findPaymentMethodId(tx:Prisma.TransactionClient,id:string){
  const standard=standardPaymentMethods.find(method=>method.code===id);
  if(standard){
    const row=await tx.paymentMethod.findUnique({where:{code:standard.code},select:{id:true}});
    return row?.id??null;
  }
  return id;
}

export async function resolvePaymentMethod(tx:Prisma.TransactionClient,actorId:string,id:string){
  const standard=standardPaymentMethods.find(method=>method.code===id);
  if(standard){
    const existing=await tx.paymentMethod.findUnique({where:{code:standard.code}});
    if(existing)return existing;
    const created=await tx.paymentMethod.upsert({
      where:{code:standard.code},
      create:{code:standard.code,label:standard.label,active:true,config:{}},
      update:{},
    });
    await audit(tx,actorId,'payment_method.save','PaymentMethod',created.id,{code:created.code,active:created.active,autoCreated:true});
    return created;
  }
  return tx.paymentMethod.findUnique({where:{id}});
}
