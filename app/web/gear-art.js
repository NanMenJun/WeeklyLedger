// The offline pack maps item IDs to deduplicated thumbnails. Keep slot art for unknown items.
const GearArt=(()=>{
 const palettes=[
 ['#bab2ff','#7551c7','#322652','#e7deff'],['#a4f0ff','#327eba','#153052','#b1fbff'],
 ['#ffcd80','#b56734','#52293a','#fff49d'],['#80f3df','#248e87','#113442','#8cfff2'],
 ['#fbadcf','#b8427d','#4c234c','#ffd8b2'],['#b7ee86','#4b9767','#143e38','#dcffa9']
 ];
 const frames=[
 ['M5 7l8 5 7-7 7 7 8-5-4 14-2 10-6 4 2-12-5-3-5 3 2 12-6-4-2-10z','M6 9l9 8 5-8 5 8 9-8M9 19l10 3-7 4m19-7-10 3 7 4M20 9v10',20,16],
 ['M4 6l8 12 8 3 8-3 8-12-6 15-5 3-5 11-5-11-5-3z','M7 5l6 9 7 3 7-3 6-9M11 17l9 6 9-6M20 24v10',20,24],
 ['M4 24l3-10 7-7 13 3 7-4-3 10 5 10-11-2-2 9-12-3z','M6 20l10-7 11 3 7-8M6 24l11-6 12 4M17 18l5 13M11 23l8 7',20,17],
 ['M13 6l7 3 7-3 3 10 5 17-9-4-6 6-7-5-8 2 6-17z','M11 15l9 5 9-5M12 10l8 4 8-4M14 19l-3 10m9-9v11m6-12 3 8',20,14],
 ['M6 9l8-4 6 8 6-8 8 4-4 10-2 12-8 4-8-4-2-12z','M8 9l12 10L32 9M10 19l10 5 10-5M12 26l8 4 8-4M20 13v20',20,18],
 ['M8 13L27 5l7 6-10 20-9 4-9-9 7-3z','M8 13l10 7 14-9m-20 8 6 6 10-5M9 26l9 6 6-4',19,21],
 ['M6 31L16 21 10 14l9 3L32 4l4-1-1 7-13 13 3 8-7-6-9 10z','M8 32l10-10L34 6m-22 9 12 13M24 14l3 3',18,21],
 ['M8 7l12 3 12-3 1 17-13 10L7 24z','M11 11l9 3 9-3v11l-9 8-9-8zM20 13v16M8 21h24',20,20],
 ['M10 20L7 12l3-2 6 8-4-12 4-1 4 10-1-12 4 1 2 12 2-9 4 1-2 13 5-3 1 4-10 11-11 2z','M11 22l9 5 9-4M13 28l8 4 6-3M18 15l2 8',21,21],
 ['M4 12l16 3 16-3-1 13-10-1-5 7-5-7-10 1z','M4 16l12 3 4-7 4 7 12-3M8 14v9m24-9v9M12 15v8m16-8v8',20,21],
 ['M10 6h20l-1 13 3 14-9 2-3-15-3 15-9-2 3-14z','M10 10l10 5 10-5M11 17l7 5m11-5-7 5M10 25l7 4m13-4-7 4',20,12],
 ['M14 6l17 4-4 12 4 6-2 5-22 1-2-5 12-8z','M14 10l7 6 9-3M16 18l6 4 5-3M12 25l7 3 7-4M6 30l24-1',22,17],
 ['M7 22a13 13 0 1 0 26 0 13 13 0 1 0-26 0M12 22a8 8 0 1 0 16 0 8 8 0 1 0-16 0M11 9l9-6 9 6-9 8z','M7 17l7 3m19-3-7 3M12 10l8 3 8-3',20,10],
 null,
 ['M20 3l5 9 10-2-6 10 5 9-10-1-4 9-5-9-10 1 6-9-6-10 10 2z','M20 6l4 10 8-4-6 8 5 7-9-4-2 10-3-10-9 4 6-7-6-8 8 4z',20,19]
 ];
 const defs='<svg class="svg-library" aria-hidden="true"><defs>'+palettes.map(([hi,mid,lo,gem],n)=>
 `<linearGradient id="metal${n}" x2=".8" y2="1"><stop stop-color="${hi}"/><stop offset=".4" stop-color="${mid}"/><stop offset=".56" stop-color="${lo}"/><stop offset=".8" stop-color="${mid}"/><stop offset="1" stop-color="${hi}"/></linearGradient><radialGradient id="mist${n}" cx=".58" cy=".45" r=".7"><stop stop-color="${mid}"/><stop offset=".85" stop-color="${lo}"/><stop offset="1" stop-color="#0c1220"/></radialGradient>`).join('')+'</defs></svg>';
 function icon(item){
  const data=typeof GearIcons!=='undefined'&&GearIcons.data[GearIcons.items[item.id]];
  if(data)return `<img class="g-icon" alt="" width="56" height="56" decoding="async" src="data:image/jpeg;base64,${data}">`;
  const index=item.i===7&&!['法器','盾牌'].includes(item.type)?6:item.i;
  const [shape,lines,x,y]=frames[index===13?12:index===15?14:index], n=item.seed%6;
  const [hi,mid,lo,gem]=palettes[n];
  return `<svg class="g-icon" aria-hidden="true" viewBox="0 0 40 40" ><rect width="40" height="40" fill="url(#mist${n})"/><path d="M-3 38L35 0M10 42L42 10M-2 25L22 1" stroke="${hi}" opacity=".19" stroke-width="2"/><path d="${shape}" fill-rule="evenodd" fill="url(#metal${n})" stroke="#101222" stroke-width="3"/><path d="${shape}" fill-rule="evenodd" fill="url(#metal${n})" stroke="${hi}" stroke-width="1.1"/><path d="${lines}" fill="none" stroke="#ffe2a9" stroke-width="1"/><path d="M${x} ${y-5}l4 5-4 5-4-5z" fill="${gem}" stroke="${lo}" stroke-width="1.5"/><path d="M${x-2} ${y}l2-3" stroke="white" stroke-width="1.6"/><path d="M6 4v5M4 6h5m24 23v5m-2-3h5" stroke="${hi}" stroke-width="1"/></svg>`;
 }
 return {defs,icon};
})();
