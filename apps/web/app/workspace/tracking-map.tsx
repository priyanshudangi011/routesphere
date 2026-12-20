'use client';
import { useEffect, useRef } from 'react';
import L from 'leaflet';

type Pin={id:string;plate:string;position?:{latitude:number;longitude:number}};
export default function TrackingMap({vehicles,selected,onSelect}:{vehicles:Pin[];selected:string;onSelect:(id:string)=>void}){
  const host=useRef<HTMLDivElement>(null);
  const map=useRef<L.Map|null>(null);
  const layer=useRef<L.LayerGroup|null>(null);
  const fitted=useRef(false);
  useEffect(()=>{
    if(!host.current)return;
    const instance=L.map(host.current,{minZoom:3,maxZoom:18,scrollWheelZoom:false}).setView([12.95,77.59],11);
    map.current=instance;
    layer.current=L.layerGroup().addTo(instance);
    return ()=>{instance.remove();map.current=null;layer.current=null;fitted.current=false;};
  },[]);
  useEffect(()=>{
    if(!map.current||!layer.current)return;
    layer.current.clearLayers();
    const bounds:L.LatLngTuple[]=[];
    for(const vehicle of vehicles){
      if(!vehicle.position)continue;
      const point:L.LatLngTuple=[vehicle.position.latitude,vehicle.position.longitude];
      bounds.push(point);
      const marker=L.circleMarker(point,{radius:vehicle.id===selected?10:7,color:'#f8fbff',weight:2,fillColor:vehicle.id===selected?'#144fe6':'#007652',fillOpacity:1});
      const label=document.createElement('span');
      label.textContent=vehicle.plate;
      marker.bindTooltip(label).on('click',()=>onSelect(vehicle.id)).addTo(layer.current);
    }
    if(bounds.length&&!fitted.current){
      map.current.fitBounds(bounds,{padding:[24,24],maxZoom:13});
      fitted.current=true;
    }
  },[vehicles,selected,onSelect]);
  return <div className="map-shell"><div className="map-canvas" ref={host} aria-label="Map of authorized vehicle GPS positions"/><span className="map-caption">Offline map · Recorded GPS positions</span></div>;
}
