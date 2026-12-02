export type TutorHistoryMessage = { role: "user" | "assistant"; content: string };
/** Keep whole messages, the exercise anchor and recent work; never cut a formula. */
export function selectTutorHistory(history: TutorHistoryMessage[], maxChars = 24000, maxMessages = 24) {
  const anchor=history.find(message=>message.role==="user");
  const reserveAnchor=Boolean(anchor && anchor.content.length<=maxChars/2);
  const recent: TutorHistoryMessage[] = [];
  let chars=0;
  const budget=maxChars-(reserveAnchor ? anchor!.content.length : 0);
  for(let i=history.length-1;i>=0 && recent.length<maxMessages-(reserveAnchor?1:0);i--){
    const message=history[i];
    if(reserveAnchor && message===anchor)continue;
    if(recent.length && chars+message.content.length>budget)break;
    recent.unshift(message);chars+=message.content.length;
  }
  if(reserveAnchor && anchor && chars+anchor.content.length<=maxChars)recent.unshift(anchor);
  return {messages:recent,omitted:recent.length<history.length};
}
