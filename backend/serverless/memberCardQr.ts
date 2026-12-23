// ISO QR Model 2, version 5-L, byte mode, mask 0. One 108-byte data block, 26 ECC bytes.
// Fixed version and mask keep this implementation small; the regression fixture uses an independent encoder.
export function qrMatrix(value: string): boolean[][] {
  const bytes=new TextEncoder().encode(value);
  if(bytes.length>106)throw new Error("Verification URL is too long");
  const bits:number[]=[];
  const push=(v:number,n:number)=>{for(let i=n-1;i>=0;i--)bits.push((v>>>i)&1);};
  push(4,4);push(bytes.length,8);for(const b of bytes)push(b,8);
  push(0,Math.min(4,864-bits.length));while(bits.length%8)bits.push(0);
  const data:number[]=[];for(let i=0;i<bits.length;i+=8)data.push(bits.slice(i,i+8).reduce((a,b)=>a*2+b,0));
  for(let pad=0;data.length<108;pad++)data.push(pad%2?17:236);
  function mul(a:number,b:number){let v=0;for(let i=0;i<8;i++){if(b&1)v^=a;b>>>=1;a<<=1;if(a&256)a^=285;}return v;}
  let poly=[1],root=1;
  for(let i=0;i<26;i++){const next=Array(poly.length+1).fill(0);for(let j=0;j<poly.length;j++){next[j]^=poly[j];next[j+1]^=mul(poly[j],root);}poly=next;root=mul(root,2);}
  const ec=[...data,...Array(26).fill(0)];for(let i=0;i<108;i++){const factor=ec[i];for(let j=0;j<poly.length;j++)ec[i+j]^=mul(poly[j],factor);}
  const stream=[...data,...ec.slice(108)].flatMap(v=>Array.from({length:8},(_,i)=>(v>>>(7-i))&1));
  const n=37,m:Array<Array<boolean|null>>=Array.from({length:n},()=>Array(n).fill(null));
  const set=(x:number,y:number,v:boolean)=>{if(x>=0&&x<n&&y>=0&&y<n)m[y][x]=v;};
  for(const [cx,cy] of [[3,3],[n-4,3],[3,n-4]])for(let y=-4;y<=4;y++)for(let x=-4;x<=4;x++){const d=Math.max(Math.abs(x),Math.abs(y));set(cx+x,cy+y,d!==2&&d!==4);}
  for(let i=8;i<n-8;i++){set(i,6,i%2===0);set(6,i,i%2===0);}
  for(let y=-2;y<=2;y++)for(let x=-2;x<=2;x++)set(30+x,30+y,Math.max(Math.abs(x),Math.abs(y))!==1);
  const fmt=0x77c4,bit=(i:number)=>((fmt>>>i)&1)===1;
  for(let i=0;i<=5;i++)set(8,i,bit(i));
  set(8,7,bit(6));set(8,8,bit(7));set(7,8,bit(8));
  for(let i=9;i<15;i++)set(14-i,8,bit(i));
  for(let i=0;i<8;i++)set(n-1-i,8,bit(i));
  for(let i=8;i<15;i++)set(8,n-15+i,bit(i));
  set(8,n-8,true);
  let pos=0,up=true;
  for(let right=n-1;right>=1;right-=2){if(right===6)right=5;for(let vert=0;vert<n;vert++){const y=up?n-1-vert:vert;for(let j=0;j<2;j++){const x=right-j;if(m[y][x]===null){const b=stream[pos++]||0;m[y][x]=Boolean(b^((x+y)%2===0?1:0));}}}up=!up;}
  return m.map(row=>row.map(Boolean));
}
export function verificationQrSvg(value:string):string {
  const m=qrMatrix(value);let d="";
  for(let y=0;y<m.length;y++)for(let x=0;x<m[y].length;x++)if(m[y][x])d+="M"+(x+4)+" "+(y+4)+"h1v1h-1z";
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 45 45" width="360" height="360" shape-rendering="crispEdges"><rect width="45" height="45" fill="white"/><path d="'+d+'" fill="black"/></svg>';
}
