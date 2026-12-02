export type TokenUsage = { inputTokens: number; outputTokens: number; totalTokens: number };
export function tokenUsage(inputTokens: unknown, outputTokens: unknown): TokenUsage | null {
  if (typeof inputTokens !== "number" || typeof outputTokens !== "number" || !Number.isSafeInteger(inputTokens) || !Number.isSafeInteger(outputTokens) || inputTokens < 0 || outputTokens < 0 || inputTokens + outputTokens === 0) return null;
  return { inputTokens, outputTokens, totalTokens: inputTokens + outputTokens };
}
export function streamAnswer(input: { messageId: string; text: string; citations: Record<string, unknown>[]; model: string; usage?: TokenUsage | null }) {
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({ start(controller) {
    const send = (event: string, payload: unknown) => controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`));
    send("start", { messageId: input.messageId, model: input.model });
    for (const delta of input.text.match(/[\s\S]{1,160}/gu) || []) send("delta", { delta });
    send("done", { citations: input.citations, unlimited: true, model: input.model, usage: input.usage ?? null });
    controller.close();
  }});
  return new Response(stream, { headers: { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-cache, no-transform", Connection: "keep-alive", "X-Accel-Buffering": "no" } });
}


type AnswerPayload = {messageId:string;text:string;citations:Record<string,unknown>[];model:string;usage?:TokenUsage|null};
/** Run the model and persistence inside the response lifetime. Only checked
 * preview text is accepted; done is emitted after durable accounting succeeds. */
export function streamAnswerTask(task:(onSafeDelta:(delta:string)=>void)=>Promise<AnswerPayload>, formatError:(error:unknown)=>Promise<Record<string,unknown>>) {
 const encoder=new TextEncoder();
 let closed=false;
 const body=new ReadableStream<Uint8Array>({
  async start(controller) {
   const send=(event:string,payload:unknown)=>{if(!closed)controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`));};
   let delivered='';
   send('start',{});
   try {
    const result=await task(delta=>{delivered+=delta;send('delta',{delta});});
    if(!result.text.startsWith(delivered))throw new Error('Checked preview does not match the saved answer');
    for(const delta of result.text.slice(delivered.length).match(/[\s\S]{1,160}/gu)||[])send('delta',{delta});
    send('done',{messageId:result.messageId,citations:result.citations,unlimited:true,model:result.model,usage:result.usage??null});
   } catch(error) {send('error',await formatError(error));}
   finally {if(!closed){closed=true;controller.close();}}
  },
  cancel(){closed=true;},
 });
 return new Response(body,{headers:{'Content-Type':'text/event-stream; charset=utf-8','Cache-Control':'no-cache, no-transform','X-Accel-Buffering':'no'}});
}
