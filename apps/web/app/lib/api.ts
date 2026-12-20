export const roleLabels:Record<string,string>={DISPATCHER:'Dispatcher',DRIVER:'Driver',WAREHOUSE_OPERATOR:'Warehouse operator',CUSTOMER:'Customer',FLEET_ADMIN:'Fleet administrator'};
export type User={id:string;name:string;role:string;tenantId:string;warehouseId:string|null};
let renewal:Promise<string|null>|undefined;
function renew(){
  renewal??=fetch('/api/v1/auth/refresh',{method:'POST',credentials:'same-origin'})
    .then(async response=>{
      if(!response.ok)return null;
      const {token}=await response.json() as {token:string};
      sessionStorage.setItem('route-access',token);
      return token;
    }).finally(()=>{renewal=undefined;});
  return renewal;
}
export async function request<T>(path:string, init?:RequestInit):Promise<T>{
  const headers=new Headers(init?.headers);
  if(init?.body)headers.set('Content-Type','application/json');
  const token=typeof window!=='undefined'?sessionStorage.getItem('route-access'):null;
  if(token)headers.set('Authorization','Bearer '+token);
  let response=await fetch('/api/v1'+path,{...init,headers,credentials:'same-origin'});
  if(response.status===401&&token&&(!path.startsWith('/auth/')||path==='/auth/me')){
    const current=sessionStorage.getItem('route-access');
    const newToken=current&&current!==token?current:await renew();
    if(newToken){
      headers.set('Authorization','Bearer '+newToken);
      response=await fetch('/api/v1'+path,{...init,headers,credentials:'same-origin'});
    }
  }
  if(!response.ok){const body=await response.json().catch(()=>null);throw Error(body?.error?.message??'Request failed ('+response.status+').');}
  return (response.status===204?undefined:await response.json()) as T;
}
export function write<T>(path:string, body:unknown, method='POST'){
  return request<T>(path,{method,body:JSON.stringify(body)});
}
