type V3=[number,number,number];
const vertex=`attribute vec3 aPosition;attribute vec3 aNormal;
uniform mat3 uBasis;uniform vec3 uCenter;uniform mat3 uRotation;uniform float uAspect;
varying vec3 vNormal;varying vec3 vPosition;
void main(){vec3 p=uRotation*(uBasis*aPosition+uCenter);vPosition=p;vNormal=normalize(uRotation*uBasis*aNormal);float z=7.5-p.z;gl_Position=vec4(p.x*2.5/uAspect,p.y*2.5,1.0067*z-.2007,z);}`;
const fragment=`precision mediump float;varying vec3 vNormal;varying vec3 vPosition;uniform vec3 uColor;
void main(){vec3 n=normalize(vNormal);vec3 l=normalize(vec3(-3.,5.,7.)-vPosition);vec3 v=normalize(vec3(0.,0.,7.5)-vPosition);vec3 h=normalize(l+v);float diffuse=max(dot(n,l),0.);float spec=pow(max(dot(n,h),0.),60.);float rim=pow(1.-max(dot(n,v),0.),3.);vec3 color=uColor*(.23+.77*diffuse)+vec3(1.,.98,.94)*spec*.85+vec3(.25,.65,.9)*rim*.28;gl_FragColor=vec4(color,1.);}`;
function sphere(){const a:number[]=[];const point=(y:number,x:number)=>[Math.sin(y)*Math.cos(x),Math.cos(y),Math.sin(y)*Math.sin(x)];for(let y=0;y<14;y++)for(let x=0;x<22;x++){const p=[point(y*Math.PI/14,x*2*Math.PI/22),point((y+1)*Math.PI/14,x*2*Math.PI/22),point((y+1)*Math.PI/14,(x+1)*2*Math.PI/22),point(y*Math.PI/14,(x+1)*2*Math.PI/22)];for(const i of [0,1,2,0,2,3])a.push(...p[i],...p[i]);}return new Float32Array(a);}
function cylinder(){const a:number[]=[];for(let i=0;i<14;i++){const t=i*Math.PI*2/14,u=(i+1)*Math.PI*2/14;const p=[[Math.cos(t),-1,Math.sin(t)],[Math.cos(t),1,Math.sin(t)],[Math.cos(u),1,Math.sin(u)],[Math.cos(u),-1,Math.sin(u)]];for(const j of [0,1,2,0,2,3])a.push(...p[j],p[j][0],0,p[j][2]);}return new Float32Array(a);}
const atoms:{p:V3;r:number;color:V3}[]=[
 {p:[0,0,0],r:.53,color:[.05,.37,.72]},
 {p:[-1.15,.73,.55],r:.38,color:[.06,.71,.68]},
 {p:[1.25,.6,-.35],r:.43,color:[.1,.49,.84]},
 {p:[.45,-1.25,.4],r:.35,color:[.32,.76,.88]},
 {p:[-2.18,.15,-.15],r:.26,color:[.53,.76,.91]},
 {p:[-1.2,1.88,.1],r:.25,color:[.57,.83,.89]},
 {p:[2.28,-.1,.4],r:.32,color:[.04,.65,.64]},
 {p:[1.23,1.65,.25],r:.23,color:[.63,.84,.94]},
 {p:[-.45,-1.95,-.1],r:.25,color:[.11,.47,.73]}
];
const bonds=[[0,1],[0,2],[0,3],[1,4],[1,5],[2,6],[2,7],[3,8]];
const cross=(a:V3,b:V3):V3=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const norm=(v:V3):V3=>{const n=Math.hypot(...v)||1;return v.map(x=>x/n) as V3;};
export function createMoleculeScene(canvas:HTMLCanvasElement,onLost:()=>void){
 const gl=canvas.getContext('webgl',{alpha:true,antialias:true,depth:true,powerPreference:'low-power',premultipliedAlpha:false});if(!gl)throw Error('WebGL unavailable');
 const shaders:WebGLShader[]=[],buffers:WebGLBuffer[]=[];
 const compile=(type:number,source:string)=>{const s=gl.createShader(type);if(!s)throw Error('shader');shaders.push(s);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error('shader compilation');return s;};
 const program=gl.createProgram();if(!program)throw Error('program');
 try{gl.attachShader(program,compile(gl.VERTEX_SHADER,vertex));gl.attachShader(program,compile(gl.FRAGMENT_SHADER,fragment));gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('shader link');}catch(e){for(const s of shaders)gl.deleteShader(s);gl.deleteProgram(program);throw e;}
 canvas.dataset.renderer='webgl';
 gl.useProgram(program);gl.enable(gl.DEPTH_TEST);gl.clearColor(0,0,0,0);
 const position=gl.getAttribLocation(program,'aPosition'),normal=gl.getAttribLocation(program,'aNormal');
 const uniform=(n:string)=>gl.getUniformLocation(program,n);
 const basis=uniform('uBasis'),center=uniform('uCenter'),rotation=uniform('uRotation'),aspect=uniform('uAspect'),color=uniform('uColor');
 function mesh(data:Float32Array){const buffer=gl!.createBuffer();if(!buffer)throw Error('buffer');buffers.push(buffer);gl!.bindBuffer(gl!.ARRAY_BUFFER,buffer);gl!.bufferData(gl!.ARRAY_BUFFER,data,gl!.STATIC_DRAW);return{buffer,count:data.length/6};}
 const ball=mesh(sphere()),rod=mesh(cylinder());
 function bind(m:typeof ball){gl!.bindBuffer(gl!.ARRAY_BUFFER,m.buffer);gl!.enableVertexAttribArray(position);gl!.vertexAttribPointer(position,3,gl!.FLOAT,false,24,0);gl!.enableVertexAttribArray(normal);gl!.vertexAttribPointer(normal,3,gl!.FLOAT,false,24,12);}
 const reduced=matchMedia('(prefers-reduced-motion: reduce)'),mobile=matchMedia('(max-width:900px)').matches;
 let frame=0,last=-Infinity,visible=false,disposed=false,w=0,h=0,time=0,lost=false;
 function paint(t:number){
  frame=0;if(disposed||lost||document.hidden||!visible||!w||!h)return;
  if(t-last<1000/(mobile?30:40)){frame=requestAnimationFrame(paint);return;}
  time+=Math.min(80,Math.max(0,t-(Number.isFinite(last)?last:t)))/1000;last=t;
  const yaw=reduced.matches ? .55 : time*.19+.55,tilt=reduced.matches?-.25:Math.sin(time*.13)*.22-.25;
  const c=Math.cos(yaw),s=Math.sin(yaw),a=Math.cos(tilt),b=Math.sin(tilt);
  gl!.useProgram(program);gl!.viewport(0,0,canvas.width,canvas.height);gl!.clear(gl!.COLOR_BUFFER_BIT|gl!.DEPTH_BUFFER_BIT);
  gl!.uniform1f(aspect,w/h);gl!.uniformMatrix3fv(rotation,false,new Float32Array([c,s*b,-s*a,0,a,b,s,-c*b,c*a]));
  bind(rod);gl!.uniform3fv(color,[.29,.62,.78]);
  for(const [i,j] of bonds){const p=atoms[i].p,q=atoms[j].p,delta=q.map((v,k)=>v-p[k]) as V3,y=norm(delta),x=norm(cross(Math.abs(y[1])>.9?[1,0,0]:[0,1,0],y)),z=cross(x,y),radius=.085,length=Math.hypot(...delta)/2;
   gl!.uniform3fv(center,p.map((v,k)=>(v+q[k])/2));gl!.uniformMatrix3fv(basis,false,new Float32Array([...x.map(v=>v*radius),...y.map(v=>v*length),...z.map(v=>v*radius)]));gl!.drawArrays(gl!.TRIANGLES,0,rod.count);
  }
  bind(ball);for(const atom of atoms){gl!.uniform3fv(center,atom.p);gl!.uniform3fv(color,atom.color);gl!.uniformMatrix3fv(basis,false,new Float32Array([atom.r,0,0,0,atom.r,0,0,0,atom.r]));gl!.drawArrays(gl!.TRIANGLES,0,ball.count);}
  if(!reduced.matches)frame=requestAnimationFrame(paint);
 }
 function wake(){cancelAnimationFrame(frame);last=-Infinity;if(!disposed&&!lost&&!document.hidden&&visible&&w&&h)frame=requestAnimationFrame(paint);}
 const resize=new ResizeObserver(()=>{const rect=canvas.getBoundingClientRect();w=rect.width;h=rect.height;const dpr=Math.min(devicePixelRatio||1,mobile?1.4:1.8);canvas.width=Math.max(1,Math.round(w*dpr));canvas.height=Math.max(1,Math.round(h*dpr));wake();});resize.observe(canvas);
 const intersection=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;wake();},{threshold:.05});intersection.observe(canvas);
 const contextLost=(e:Event)=>{e.preventDefault();lost=true;cancelAnimationFrame(frame);onLost();};
 canvas.addEventListener('webglcontextlost',contextLost);document.addEventListener('visibilitychange',wake);reduced.addEventListener('change',wake);
 return()=>{disposed=true;cancelAnimationFrame(frame);resize.disconnect();intersection.disconnect();document.removeEventListener('visibilitychange',wake);reduced.removeEventListener('change',wake);canvas.removeEventListener('webglcontextlost',contextLost);for(const buffer of buffers)gl.deleteBuffer(buffer);for(const shader of shaders)gl.deleteShader(shader);gl.deleteProgram(program);};
}
