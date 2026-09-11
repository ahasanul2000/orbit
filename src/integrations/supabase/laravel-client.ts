type Listener = (event: string, session: any) => void;
const listeners = new Set<Listener>();
const baseUrl = () => (import.meta.env.VITE_API_URL || process.env.API_URL || 'https://orbitchatbot.com/api').replace(/\/$/, '');
const storage = { get: () => typeof localStorage === 'undefined' ? null : localStorage.getItem('orbit_token'), set: (v:string|null) => { if(typeof localStorage==='undefined') return; v ? localStorage.setItem('orbit_token',v) : localStorage.removeItem('orbit_token'); } };
const token = () => storage.get() || (typeof process !== 'undefined' ? process.env.ORBIT_TOKEN || null : null);
async function request(path:string, init:RequestInit={}) { const headers:any={Accept:'application/json','Content-Type':'application/json',...(init.headers||{})}; const t=token(); if(t) headers.Authorization=`Bearer ${t}`; const res=await fetch(`${baseUrl()}${path}`,{...init,headers}); const json=await res.json().catch(()=>null); if(!res.ok) throw new Error(json?.message || json?.error || `HTTP ${res.status}`); return json; }
class Query {
  table:string; action='select'; payload:any=null; filters:Record<string,any>={}; sort?:string; direction='asc'; max?:number; wantSingle=false;
  constructor(table:string){this.table=table}
  select(_columns='*'){return this}
  eq(k:string,v:any){this.filters[k]=v; return this}
  neq(k:string,v:any){this.filters[`not_${k}`]=v; return this}
  in(k:string,v:any[]){this.filters[`in_${k}`]=v.join(','); return this}
  is(k:string,v:any){this.filters[k]=v===null?'__null__':v; return this}
  order(k:string,o:any={}){this.sort=k;this.direction=o.ascending===false?'desc':'asc';return this}
  limit(n:number){this.max=n;return this}
  single(){this.wantSingle=true;return this}
  maybeSingle(){this.wantSingle=true;return this}
  insert(v:any){this.action='insert';this.payload=v;return this}
  update(v:any){this.action='update';this.payload=v;return this}
  upsert(v:any){this.action='upsert';this.payload=v;return this}
  delete(){this.action='delete';return this}
  then(resolve:any){return this.run().then(resolve)}
  async run(){try{let data:any; const id=this.filters.id; if(this.action==='select'){const p=new URLSearchParams(); Object.entries(this.filters).forEach(([k,v])=>p.set(k,String(v))); if(this.sort)p.set('sort',this.sort);p.set('direction',this.direction);p.set('per_page',String(this.max||500)); const r=await request(`/${this.table}?${p}`); data=r.data??r; if(this.wantSingle)data=Array.isArray(data)?(data[0]??null):data;} else if(this.action==='insert'||this.action==='upsert'){const rows=Array.isArray(this.payload)?this.payload:[this.payload]; const out=[]; for(const row of rows) out.push(await request(`/${this.table}`,{method:'POST',body:JSON.stringify(row)})); data=Array.isArray(this.payload)?out:out[0];} else if(this.action==='update'){if(!id) throw new Error('Laravel adapter: update requires .eq("id", value)'); data=await request(`/${this.table}/${id}`,{method:'PATCH',body:JSON.stringify(this.payload)});} else {if(!id) throw new Error('Laravel adapter: delete requires .eq("id", value)'); data=await request(`/${this.table}/${id}`,{method:'DELETE'});} return {data,error:null,count:Array.isArray(data)?data.length:undefined};}catch(error:any){return {data:null,error,count:null}}}
}
export function createLaravelClient(){return {
 from:(table:string)=>new Query(table),
 rpc:async(name:string,args:any={})=>{try{return {data:await request(`/rpc/${name}`,{method:'POST',body:JSON.stringify(args)}),error:null}}catch(error){return {data:null,error}}},
 auth:{
  async signInWithPassword({email,password}:any){try{const r=await request('/auth/login',{method:'POST',body:JSON.stringify({email,password})});storage.set(r.token);const session={access_token:r.token,user:r.user};listeners.forEach(l=>l('SIGNED_IN',session));return {data:{session,user:r.user},error:null}}catch(error){return {data:null,error}}},
  async signUp({email,password,options}:any){try{const r=await request('/auth/register',{method:'POST',body:JSON.stringify({email,password,name:options?.data?.full_name||options?.data?.name||email.split('@')[0]})});storage.set(r.token);const session={access_token:r.token,user:r.user};listeners.forEach(l=>l('SIGNED_IN',session));return {data:{session,user:r.user},error:null}}catch(error){return {data:null,error}}},
  async getSession(){const t=token();if(!t)return {data:{session:null},error:null};try{const user=await request('/auth/user');return {data:{session:{access_token:t,user}},error:null}}catch(error){storage.set(null);return {data:{session:null},error}}},
  async getUser(){try{return {data:{user:await request('/auth/user')},error:null}}catch(error){return {data:{user:null},error}}},
  async getBootstrap(){try{return {data:await request('/auth/bootstrap'),error:null}}catch(error){return {data:null,error}}},
  async createWorkspace(input:any){try{return {data:await request('/workspaces/create',{method:'POST',body:JSON.stringify(input)}),error:null}}catch(error){return {data:null,error}}},
  async getClaims(){try{const user=await request('/auth/user');return {data:{claims:{sub:user.id,email:user.email}},error:null}}catch(error){return {data:null,error}}},
  async signOut(){try{await request('/auth/logout',{method:'POST'})}catch{} storage.set(null);listeners.forEach(l=>l('SIGNED_OUT',null));return {error:null}},
  onAuthStateChange(cb:Listener){listeners.add(cb);return {data:{subscription:{unsubscribe:()=>listeners.delete(cb)}}}},
  async setSession(tokens:any){storage.set(tokens?.access_token||null);return this.getSession()},
  async resetPasswordForEmail(){return {data:{},error:new Error('Password reset mail requires SMTP configuration in Laravel.')}},
  async updateUser(){return {data:null,error:new Error('Password update endpoint is not configured.')}}
 },
 channel:()=>({on(){return this},subscribe(){return this}}),removeChannel:()=>{},storage:{from:()=>({upload:async()=>({data:null,error:new Error('Configure Laravel filesystem storage.')}),getPublicUrl:()=>({data:{publicUrl:''}})})}
} as any}
