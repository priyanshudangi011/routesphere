import { notFound } from 'next/navigation';
import { Workspace } from '../workspace';
const sections=['shipments','dispatch','receiving','loading','outgoing','exceptions','tracking','fleet','maintenance','drivers','routes','assistant','usage','settings'];
export default async function Page({params}:{params:Promise<{section:string}>}){
  const {section}=await params;
  if(!sections.includes(section))notFound();
  return <Workspace section={section}/>;
}
