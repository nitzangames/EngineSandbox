import * as T from 'three';

const palette=[0x93aebc,0x78a9ad,0xecc69b,0xb6c4cf,0x9caec9];

// Bake one opaque mesh from the collision boxes. Each wall is a partition
// of coloured rectangles. No window has to win a depth test against a
// second surface a few centimetres behind it at the far end of the city.
export function districtMesh(buildings){
  const positions=[],colours=[],indices=[],colour=new T.Color();
  let bands=0,trim=0;
  function quad(x,y,z,dx,dz,h,depth,tint){
    const i=positions.length/3;
    positions.push(x,y,z, x+dx,y,z+dz, x+dx,y+h,z+dz-depth, x,y+h,z-depth);
    indices.push(i,i+1,i+2,i,i+2,i+3);
    colour.setHex(tint);
    for(let k=0;k<4;k++)colours.push(colour.r,colour.g,colour.b);
  }
  for(const b of buildings){
    const {x,z,w,d,h,style}=b,wall=palette[style],accent=style%2?0x187d88:0xe98a43;
    const floors=d<4?0:Math.floor(h/3.5),framed=d>=4 && h>=5;
    bands+=floors*2;
    if(framed)trim+=10;
    quad(x-w/2,h,z+d/2,w,0,0,d,wall);
    function face(x0,z0,dx,dz,width){
      function rect(left,right,low,high,tint){
        if(high>low && right>left)quad(x0+dx*left,low,z0+dz*left,dx*(right-left),dz*(right-left),high-low,0,tint);
      }
      const base=framed?2.6:0,top=framed?h-.45:h;
      // Split the rows at each vertical mullion only once during loading.
      function strip(left,right,windows){
        let y=top;
        for(let j=0;windows && j<floors;j++){
          const centre=h-1.6-j*3.5;
          const low=Math.max(base,centre-.785),high=Math.max(base,centre+.785);
          rect(left,right,high,y,wall);
          rect(left,right,low,high,(j+style)%3===1?0x4e7789:0x375469);
          y=low;
        }
        rect(left,right,base,y,wall);
      }
      if(!floors){rect(0,width,0,h,wall);return;}
      if(framed){
        rect(0,width,top,h,0xe6edf0);
        rect(0,width,0,base,0x334a60);
      }
      const inset=.675;
      strip(0,inset,false);
      strip(width-inset,width,false);
      let start=inset;
      if(framed){
        for(const at of [.08,.19,.81,.92]){
          const wide=at===.08 || at===.92,half=wide?.38:.17;
          const left=Math.max(start,width*at-half),right=Math.min(width-inset,width*at+half);
          strip(start,left,true);
          rect(left,right,base,top,wide?accent:0xe6edf0);
          start=right;
        }
      }
      strip(start,width-inset,true);
    }
    face(x-w/2,z+d/2,1,0,w);
    face(x+w/2,z-d/2,-1,0,w);
    face(x+w/2,z+d/2,0,-1,d);
    face(x-w/2,z-d/2,0,1,d);
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colours,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const mesh=new T.Mesh(geometry,new T.MeshStandardMaterial({roughness:.94,vertexColors:true}));
  mesh.castShadow=mesh.receiveShadow=true;
  mesh.userData={shells:buildings.length,bands,trim};
  return mesh;
}
