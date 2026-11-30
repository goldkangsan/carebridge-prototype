import {createHash} from 'node:crypto';

export const aiInputKey=(M,state)=>createHash('sha256').update(M.assistanceKey(state)).digest('hex');

// Shared metadata only: no input text, provider errors, prompts or credentials.
export function publicAIWork(M,row,grant,now=Date.now()){
 if(grant.role==='facility')return null;
 const s=row.state,key=aiInputKey(M,s),job=row.ai_job;
 const current=s.consent&&s.stage>=1;
 const result=current&&s.assistance?.mode==='live'&&s.assistance.inputKey===M.assistanceKey(s)?s.assistance:null;
 if(current&&job?.input_key===key){
  const startedAt=new Date(job.started_at).toISOString();
  let status=job.status;
  if(status==='running'&&now-new Date(startedAt).getTime()>45000)status='failed';
  if(status==='completed'&&!result)status='superseded';
  return {status,task:job.task,jobId:job.id,startedAt,finishedAt:job.finished_at?new Date(job.finished_at).toISOString():null,cached:!!job.cached,
   version:job.id+':'+status+':'+new Date(job.updated_at).toISOString(),hasPreviousResult:!!result};
 }
 if(result)return {status:'completed',task:result.action,jobId:null,startedAt:result.at,finishedAt:result.at,cached:true,version:'saved:'+key+':'+result.at};
 return {status:current&&job?'superseded':'idle',task:current?M.assistanceAction(s):null,version:current&&job?'superseded:'+job.id:'idle'};
}
