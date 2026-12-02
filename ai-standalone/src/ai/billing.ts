// Tách từ CRM: ai-billing-cost.ts + ai-organization-budget.ts.
import { AiHttpError, type AiStudentContext } from "./core.ts";
// OpenAI GPT-6 Luna public pricing, verified 2026-11-12.
// Integer nano-USD avoids rounding every small reply up to a whole dong.
export type AiBillingUsage = {
 inputTokens:number;outputTokens:number;cachedTokens:number;write30mTokens:number;write12hTokens:number;
 serviceTier:"default"|"fast"|"flex";fileSearchCalls:number;costNanoUsd:number;pricingVersion:string;
};
export function calculateLunaCost(usage:Omit<AiBillingUsage,"costNanoUsd"|"pricingVersion">):AiBillingUsage {
 const {inputTokens,outputTokens,cachedTokens,write30mTokens,write12hTokens,fileSearchCalls}=usage;
 for(const n of [inputTokens,outputTokens,cachedTokens,write30mTokens,write12hTokens,fileSearchCalls])if(!Number.isSafeInteger(n)||n<0)throw new Error("Invalid provider usage counts");
 const ordinary=inputTokens-cachedTokens-write30mTokens-write12hTokens;if(ordinary<0)throw new Error("Provider cache counts exceed total input");
 const tier=usage.serviceTier==="fast"?2:usage.serviceTier==="flex"?0.5:1;
 const long=inputTokens>272000;
 const costNanoUsd=Math.round((ordinary*100+cachedTokens*10+write30mTokens*125+write12hTokens*250)*tier*(long?2:1)+outputTokens*500*tier*(long?1.5:1)+fileSearchCalls*2500000);
 return {...usage,costNanoUsd,pricingVersion:"gpt-6-luna-2026-11-12"};
}
export function reserveLunaBudget(inputBytes:number,outputTokens:number,fileSearchCalls:number){
 // UTF-8 bytes upper-bound text tokens. Include hidden prompt overhead and any retrieved context.
 const input=Math.min(922000,inputBytes+4000+(fileSearchCalls?64000:0));
 return Math.ceil(input*1000+outputTokens*1500+fileSearchCalls*2500000);
}

export async function reserveOrganizationBudget(context:AiStudentContext,key:string,estimate:{inputBytes:number;outputTokens:number;fileSearchCalls:number}){
 const result=await context.supabase.rpc('ai_billing_reserve',{p_key:key,p_user:context.userId,p_nano_usd:reserveLunaBudget(estimate.inputBytes,estimate.outputTokens,estimate.fileSearchCalls)});
 if(result.error){
  if(result.error.message.includes('ai_budget_insufficient'))throw new AiHttpError(402,'Ngân sách AI cần được nạp thêm. Con báo người phụ trách khu học giúp thầy nhé.','ai_budget_insufficient');
  throw new Error('Chưa kiểm tra được ngân sách AI. Vui lòng thử lại.');
 }
}
export async function releaseOrganizationBudget(context:AiStudentContext,key:string){
 const result=await context.supabase.rpc('ai_billing_release',{p_key:key});
 if(result.error)console.error('AI budget release failed',{code:result.error.code});
}
