import { headers } from 'next/headers';
import { SignIn } from './sign-in';

export default async function Page({searchParams}:{searchParams:Promise<{role?:string;access?:string}>}){
  const [requestHeaders,params]=await Promise.all([headers(),searchParams]);
  return <SignIn locked={requestHeaders.get('x-route-evaluator')==='locked'} initialRole={params.role} accessError={params.access}/>;
}
