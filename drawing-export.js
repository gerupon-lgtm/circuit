// Printable vector pages and CAD entities share the exact preview geometry.
const DrawingExport=(()=>{
  function pages(doc){
    const all=doc.pages.slice(),size=15;
    for(let offset=0;offset<doc.parts.length;offset+=size){
      const shapes=[];
      const text=(x,y,s,z=15)=>shapes.push({k:'T',x,y,s,z,layer:'VALUE'});
      text(30,39,'Parts list  /  '+(1+offset/size),24);
      for(const [x,label] of [[30,'Ref'],[110,'Band'],[207,'Value / model'],[462,'Function'],[690,'Model parameters']])text(x,87,label);
      doc.parts.slice(offset,offset+size).forEach((p,i)=>{
        const y=122+30*i;
        for(const [x,s] of [[30,p.ref],[110,p.scope],[207,p.value],[462,p.role],[690,p.details]])text(x,y,s,x===690?12:15);
      });
      all.push({title:'Parts list',shapes});
    }
    return all;
  }
  function dxf(doc){
    const data=[],g=(code,value)=>data.push(String(code),String(value));
    const section=name=>{g(0,'SECTION');g(2,name);};
    const end=()=>g(0,'ENDSEC');
    section('HEADER');g(9,'$ACADVER');g(1,'AC1009');g(9,'$INSUNITS');g(70,4);g(9,'$DWGCODEPAGE');g(3,'ANSI_932');end();
    section('TABLES');g(0,'TABLE');g(2,'LTYPE');g(70,1);g(0,'LTYPE');g(2,'CONTINUOUS');g(70,0);g(3,'Solid line');g(72,65);g(73,0);g(40,0);g(0,'ENDTAB');
    const layers={WIRE:7,SYMBOL:3,NODE:7,VALUE:2,TITLE:4};
    g(0,'TABLE');g(2,'LAYER');g(70,Object.keys(layers).length+1);
    for(const [name,color] of [['0',7],...Object.entries(layers)]){g(0,'LAYER');g(2,name);g(70,0);g(62,color);g(6,'CONTINUOUS');}
    g(0,'ENDTAB');end();section('ENTITIES');
    const n=v=>Number(v.toFixed(5));
    pages(doc).forEach((page,i)=>{
      const x=v=>n(i*310+v*.23),y=v=>n((doc.height-v)*.23);
      for(const s of page.shapes){
        g(0,{L:'LINE',T:'TEXT',O:'CIRCLE'}[s.k]);g(8,s.layer);g(10,x(s.x));g(20,y(s.y));g(30,0);
        if(s.k==='L'){g(11,x(s.a));g(21,y(s.b));g(31,0);}
        else if(s.k==='O')g(40,n(.23*s.r));
        else{g(40,n(.23*s.z*.75));g(1,s.s);}
      }
    });
    end();g(0,'EOF');return data.join('\r\n')+'\r\n';
  }
  function pdf(doc){
    const list=pages(doc),objects=[],add=s=>{objects.push(s);return objects.length;};
    const n=v=>String(Number(v.toFixed(3)));
    const literal=s=>String(s).replace(/[()\\]/g,c=>'\\'+c);
    add('<< /Type /Catalog /Pages 2 0 R >>');
    add('<< /Type /Pages /Count '+list.length+' /Kids ['+list.map((_,i)=>(4+2*i)+' 0 R').join(' ')+'] >>');
    add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
    list.forEach((page,i)=>{
      // An overview is one larger vector page at the usual drawing scale.
      const width=page.width?Math.ceil(50+page.width*.66):842;
      const height=page.height?Math.ceil(159+page.height*.66):595;
      const x=v=>n(22+v*.66),y=v=>n(height-85-v*.66);
      const stream=['0.11 0.17 0.20 RG','0.07 0.12 0.13 rg','0.9 w'];
      const text=(a,b,size,s)=>stream.push('BT /F1 '+n(size)+' Tf '+a+' '+b+' Td ('+literal(s)+') Tj ET');
      for(const s of page.shapes){
        if(s.k==='T')text(x(s.x),y(s.y),s.z*.66,s.s);
        else if(s.k==='L')stream.push(x(s.x)+' '+y(s.y)+' m '+x(s.a)+' '+y(s.b)+' l S');
        else{
          // A filled octagonal junction remains legible at print size.
          for(let j=0;j<8;j++){const t=j*Math.PI/4;stream.push(x(s.x+s.r*Math.cos(t))+' '+y(s.y+s.r*Math.sin(t))+(j?' l':' m'));}
          stream.push('h f');
        }
      }
      text(22,25,10,'Diode Circuit Lab v'+doc.version+'     |     '+(doc.label??'Signal model')+'     |     '+(i+1)+' / '+list.length);
      const content=stream.join('\n')+'\n',next=objects.length+2;
      add('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+width+' '+height+'] /Resources << /Font << /F1 3 0 R >> >> /Contents '+next+' 0 R >>');
      add('<< /Length '+content.length+' >>\nstream\n'+content+'endstream');
    });
    let out='%PDF-1.4\n';const positions=[0];
    for(const [i,obj] of objects.entries()){positions.push(out.length);out+=(i+1)+' 0 obj\n'+obj+'\nendobj\n';}
    const start=out.length;
    out+='xref\n0 '+positions.length+'\n0000000000 65535 f \n';
    for(const i of positions.slice(1))out+=String(i).padStart(10,'0')+' 00000 n \n';
    return out+'trailer\n<< /Size '+positions.length+' /Root 1 0 R >>\nstartxref\n'+start+'\n%%EOF\n';
  }
  return {pdf,dxf};
})();
if(typeof module==='object')module.exports=DrawingExport;
