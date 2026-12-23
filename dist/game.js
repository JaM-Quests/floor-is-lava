'use strict';
const $=id=>document.getElementById(id);
let canvas=$('view'),gl=null,ctx=null;
try{gl=canvas.getContext('webgl',{antialias:true,alpha:false,powerPreference:'high-performance'})}catch(_){}
if(!gl){try{ctx=canvas.getContext('2d')}catch(_){}}
const vert=`
attribute vec3 aPos,aNormal;attribute vec2 aUV;
uniform vec3 uEye,uRight,uUp,uForward,uCenter,uScale;
uniform vec2 uView;
varying vec3 vWorld,vNormal;varying vec2 vUV;
void main(){
 vWorld=aPos*uScale+uCenter; vNormal=aNormal; vUV=aUV;
 vec3 v=vWorld-uEye;
 float d=dot(v,uForward);
 gl_Position=vec4(dot(v,uRight)*uView.x,dot(v,uUp)*uView.y,1.001*d-.12,d);
}
`;
const frag=`
precision mediump float;
uniform vec3 uColor,uEye;uniform float uTime,uMat,uLava;
varying vec3 vWorld,vNormal;varying vec2 vUV;
float hash(vec2 p){return fract(sin(dot(mod(p,100.),vec2(127.1,311.7)))*4375.5);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y);}
float fb(vec2 p){return n(p)*.55+n(p*2.03)*.27+n(p*4.1)*.12+n(p*8.2)*.06;}
void main(){
 vec3 c=uColor;vec2 p=vWorld.xz;float d=length(vWorld-uEye);
 if(uMat>3.5&&uMat<4.5){
  vec2 q=p*1.14; q+=vec2(fb(q*.62+uTime*.095),fb(q*.54-uTime*.087))*1.9;
  float f=fb(q*1.2+vec2(uTime*.065,-uTime*.036));
  float cracks=1.-smoothstep(.012,.14,abs(f-.49));
  float hot=pow(cracks,2.1);
  c=mix(vec3(.055,.014,.009),vec3(.39,.035,.008),smoothstep(.12,.64,f));
  c+=vec3(1.,.179,.012)*hot*1.3+vec3(1.,.62,.12)*pow(hot,4.);
  c*=.84+.16*sin(uTime*2.+f*12.);
 }else{
  float l=.56+.32*max(0.,dot(vNormal,normalize(vec3(-.35,.9,.4))));
  float glow=exp(-max(0.,vWorld.y-uLava)*.85)*(.17+.05*sin(uTime*2.+vWorld.x+vWorld.z));
  float grain=hash(floor(vWorld.xz*190.+vWorld.y*132.));
  if(uMat>.5&&uMat<1.5){float wood=n(vec2(vUV.x*32.,vUV.y*4.));c*=.78+.24*wood+.09*sin(vUV.x*170.+wood*7.);}
  if(uMat>1.5&&uMat<2.5){c*=.91+.14*grain+.04*cos(vUV.x*460.)*cos(vUV.y*460.);}
  if(uMat>2.5&&uMat<3.5){c*=.88+.12*n(vWorld.xz*2.+vWorld.y*3.);if(vWorld.y<.46)c*=.65+.35*n(vWorld.xz*7.);}
  if(uMat>4.5&&uMat<5.5){c*=1.13; l=1.2;glow=0.;}
  if(uMat>5.5){c*=.96+.04*grain;}
  c=c*l+vec3(glow,glow*.23,glow*.05);
  c*=.93+.07*grain;
 }
 float vignette=1.-smoothstep(10.,35.,d)*.23;
 c*=vignette;
 gl_FragColor=vec4(clamp(c,0.,1.),1.);
}
`;
function shader(type,src){let s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s}
// Original beveled meshes: softened edges on upholstery, wood and metal.
function mesh(bevel=0){
 const f=[], a=.5-bevel;
 const add=(p,n)=>f.push({p,n});
 for(let axis=0;axis<3;axis++)for(let sign of [-1,1]){
  const other=[0,1,2].filter(v=>v!==axis), pts=[[-a,-a],[a,-a],[a,a],[-a,a]].map(v=>{let p=[0,0,0];p[axis]=sign*.5;p[other[0]]=v[0];p[other[1]]=v[1];return p});
  let n=[0,0,0];n[axis]=sign;add(pts,n);
 }
 if(bevel>0){
  for(let i=0;i<3;i++)for(let j=i+1;j<3;j++)for(let si of [-1,1])for(let sj of [-1,1]){
   let k=3-i-j,n=[0,0,0];n[i]=si*.7071;n[j]=sj*.7071;
   let pts=[[.5,a,-a],[a,.5,-a],[a,.5,a],[.5,a,a]].map(v=>{let p=[0,0,0];p[i]=si*v[0];p[j]=sj*v[1];p[k]=v[2];return p});add(pts,n)
  }
  for(let i of [-1,1])for(let j of [-1,1])for(let k of [-1,1])add([[i*.5,j*a,k*a],[i*a,j*.5,k*a],[i*a,j*a,k*.5]],[i*.577,j*.577,k*.577]);
 }
 return f;
}
// Each room has its own starting surface, furniture, lateral path and spacing.
const routes=[
 ['sofa','stool table sofa stool sofa',[-1.1,.7,1.8,0,-1.2],2.65],
 ['table','toast donut chair table donut toast chair',[-.7,.6,1.8,.2,-1.5,-1.8,.3],2.85],
 ['bed','cabinet bed cabinet bed cabinet bed',[1.5,2,.1,-1.8,-1.6,.4],3],
 ['shelf','books shelf books table shelf books shelf',[-1.7,-2.4,-.6,1.2,2.4,1,-1.1],2.78],
 ['block','die block die block block die block',[1.6,-.3,-2,-.4,1.9,.2,-1.8],2.9],
 ['chest','crate chest crate crate chest crate chest crate',[-1,-2.5,-1.7,.1,2.1,2.6,.4,-1.2],2.8],
 ['bench','toolbox bench toolbox crate bench toolbox bench toolbox',[1.8,2.2,-.2,-2.3,-.4,2.1,1,-1.5],3],
 ['case','case cart case sofa cart case cart case',[-2,-2.6,-.1,1.9,2.5,.4,-1.8,-.4],3.05],
 ['crate','barrel crate barrel barrel crate barrel crate barrel crate',[1.5,-.4,-2.6,-1.2,1.3,2.6,.1,-2.4,-1],3],
 ['rock','rock basalt rock basalt basalt rock basalt rock basalt rock',[-1.8,.6,2.6,.1,-2.4,-.8,1.8,2.5,-.2,-1.9],3.1]
];
const dimensions={
 sofa:[2.55,1.85],stool:[1.55,1.55],table:[2.4,1.85],toast:[2.1,2.1],donut:[2.35,2.35],
 chair:[1.6,1.6],bed:[2.5,2.45],cabinet:[1.63,1.55],books:[1.9,1.5],shelf:[2,1.6],
 die:[1.5,1.5],block:[1.8,1.65],chest:[2.15,1.5],crate:[1.65,1.65],toolbox:[1.8,1.35],
 bench:[2.45,1.55],case:[1.95,1.45],cart:[1.75,1.65],barrel:[1.8,1.8],rock:[1.85,1.7],basalt:[1.65,1.65]
};
// Surface of revolution. Each profile pair is radius and elevation.
// Both WebGL and the software renderer consume the same faces.
function lathe(profile,segments=24){
 const faces=[],step=Math.PI*2/segments;
 for(let j=1;j<profile.length;j++){
  const [r,h]=profile[j-1],[R,H]=profile[j],len=Math.hypot(H-h,R-r);
  for(let k=0;k<segments;k++){
   const a=k*step,b=a+step,t=(a+b)/2;
   const point=(rad,y,theta)=>[rad*Math.cos(theta),y,rad*Math.sin(theta)];
   const n=[Math.cos(t)*(H-h)/len,(r-R)/len,Math.sin(t)*(H-h)/len];
   faces.push({n,p:[point(r,h,a),point(R,H,a),point(R,H,b),point(r,h,b)]});
  }
 }
 return faces;
}
const dough=[[.31,-.5],[.44,-.36],[.49,-.13],[.49,.12],[.45,.32],[.31,.45],[.17,.32],[.125,.1],[.125,-.1],[.17,-.35],[.31,-.5]];
const icing=[[.50,.03],[.49,.24],[.43,.43],[.31,.5],[.20,.45],[.13,.25],[.115,.04]];
const drum=[[0,-.5],[.47,-.5],[.5,-.44],[.5,.44],[.47,.5],[0,.5]];

const meshes=[mesh(0),mesh(.085),mesh(.17),lathe(dough),lathe(icing),lathe(drum,16),lathe(drum,8),lathe(drum,6)];
let U={},meshInfo=[],attribs=[];
if(gl){try{let program=gl.createProgram();gl.attachShader(program,shader(gl.VERTEX_SHADER,vert));gl.attachShader(program,shader(gl.FRAGMENT_SHADER,frag));gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));gl.useProgram(program);
 for(const faces of meshes){let verts=[];for(const f of faces)for(let i=1;i<f.p.length-1;i++)for(const p of [f.p[0],f.p[i],f.p[i+1]]){let u=Math.abs(f.n[0])>.7?p[2]:p[0],v=Math.abs(f.n[1])>.7?p[2]:p[1];verts.push(...p,...f.n,u+.5,v+.5)}
 let buf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(verts),gl.STATIC_DRAW);meshInfo.push({buf,count:verts.length/8});}
 for(const [a,count,offset] of [['aPos',3,0],['aNormal',3,12],['aUV',2,24]]){let loc=gl.getAttribLocation(program,a);gl.enableVertexAttribArray(loc);attribs.push({loc,count,offset})}
for(const k of ['uEye','uRight','uUp','uForward','uCenter','uScale','uView','uColor','uTime','uMat','uLava'])U[k]=gl.getUniformLocation(program,k);
gl.enable(gl.DEPTH_TEST);gl.clearColor(.12,.075,.05,1);
}catch(error){
 // Safari may expose WebGL even when shader compilation or GPU setup fails.
 console.warn('WebGL unavailable; switching to canvas renderer',error);
 const replacement=canvas.cloneNode(false);canvas.replaceWith(replacement);canvas=replacement;gl=null;
 try{ctx=canvas.getContext('2d')}catch(_){}
}}
if(!gl&&!ctx){$('error').style.display='block';$('error').textContent='Не удалось запустить графику. Открой игру в обычном браузере.';}
const hex=s=>[parseInt(s.slice(0,2),16)/255,parseInt(s.slice(2,4),16)/255,parseInt(s.slice(4,6),16)/255];
const colors=['bd765b','8e9390','a58d64','67888b','ad847b','706d87','87815b','b29372','6f777c','514660'];
const names=['Гостиная','Кухня','Спальня','Библиотека','Игровая','Чердак','Мастерская','Гостиница','Подвал','Побег из вулкана'];
let boxes=[],platforms=[],level=0,player,mode='menu',time=0,total=0,deaths=0,worldTime=0,furthest=0,roomLength=25,roomWidth=10,guide=null,unlocked=0,lavaHeight=0;
try{unlocked=Math.min(9,Math.max(0,+localStorage.getItem('lava-level')||0))}catch(e){}
function box(x,y,z,w,h,d,c,mat=0,shape=0,room=false){boxes.push({x,y,z,w,h,d,c:typeof c==='string'?hex(c):c,mat,shape,room})}
function addPlatform(x,z,w,d,y,type,i){
 const p={x,z,w,d,y,type,i};platforms.push(p);
 let wood=['805337','71513b','926746','5f3b26'][i%4],dark='42291d',gold='c9a05f',cloth=['c68a32','669394','ad5752','a99a60'][i%4],trim=['9d6423','3d6467','773c39','786c40'][i%4];
 const B=(dx,yy,dz,ww,hh,dd,c,m=0,shape=0)=>box(x+dx,yy,z+dz,ww,hh,dd,c,m,shape);
 const legs=(top,col=dark)=>{for(let a of [-1,1])for(let b of [-1,1]){B(a*w*.39,(top-.06)/2,b*d*.37,.12,top-.06,.12,col,1,1);B(a*w*.39,.04,b*d*.37,.15,.08,.15,'36241c',1,1)}};
 if(type==='donut'){
  const glaze=i===2?'ff609d':'60d9ef';
  B(0,y-.31,0,w,.62,d,'d87b30',0,3);
  B(0,y-.31,0,w,.62,d,glaze,0,4);
  for(let k=0;k<26;k++){
   const a=k*2.4,r=.31+.076*Math.sin(k*4);
   B(Math.cos(a)*w*r,y-.006-Math.abs(r-.31)*.27,Math.sin(a)*d*r,k%2?.11:.045,.042,k%2?.045:.11,['fff8d5','ffe534','ed3858','59ebba','6b3395'][k%5],0,1);
  }
  for(let k=0;k<7;k++){
   const a=k*.898;B(Math.cos(a)*w*.484,y-.30,Math.sin(a)*d*.484,.105,.15+.09*Math.sin(k*2),.105,glaze,0,2);
  }
 }else if(type==='toast'){
  B(0,y-.17,.04*d,w*.91,.32,d*.92,'b5581b',0,1);
  B(0,y-.17,-.29*d,w,.32,d*.42,'b5581b',0,2);
  B(0,y-.061,.04*d,w*.82,.12,d*.83,'ffcb70',0,1);
  B(0,y-.059,-.29*d,w*.9,.12,d*.32,'ffcb70',0,2);
  for(let k=0;k<11;k++)B(w*.33*Math.sin(k*4),y+.002,d*.34*Math.cos(k*2.7),.09,.009,.06,'d18a39',0,2);
  B(0,y+.016,0,.68,.03,.64,'ffb52e',0,2);B(0,y+.065,0,.5,.105,.44,'fff28c',0,2);
 }else if(type==='chair'){
  legs(y-.15,'468d89');B(0,y-.08,0,w,.16,d,'6fbab0',1,1);
  for(let k=-1;k<=1;k++)B(k*w*.408,y+.33,-d*.46,.105,.86,.1,'468d89',1,1);
  B(0,y+.73,-d*.46,w,.22,.13,'7fd2c4',1,1);
 }else if(type==='books'){
  for(let k=0;k<4;k++){
   const h=y/4,dx=(k%2?1:-1)*.07,c=['9c3541','244e6d','26806b','ad4b27'][k];
   B(dx,k*h+h*.5,0,w-.21,h*.9,d-.08,'f3deb1',0,1);
   for(const t of [0,1])B(dx,(k+t)*h-.014,0,w-.14,.036,d,c,0,1);
   B(dx-w*.42,k*h+h*.5,0,.15,h,d,c,0,1);
  }
 }else if(type==='die'||type==='block'){
  const c=type==='die'?'fff3d4':['4ab6f5','f7586e','ffd048','57cfa6'][i%4];
  B(0,y/2,0,w,y,d,c,0,1);
  if(type==='die'){
   for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){
    if(a*b||(!a&&!b))B(a*w*.24,y,b*d*.24,.18,.018,.18,'392637',0,5);
    if(a*b===1||(!a&&!b))B(a*w*.23,y*(.5+b*.24),d*.5,.16,.16,.026,'392637',0,2);
   }
  }else for(let a of [-1,1])for(let b of [-1,1])B(a*w*.22,y+.045,b*d*.22,w*.25,.09,d*.25,c,0,5);
 }else if(['chest','crate','toolbox','case'].includes(type)){
  const c={chest:'7d3e24',crate:'af7440',toolbox:'c62b22',case:i%2?'268795':'ba577f'}[type];
  const trim=type==='crate'?'714529':type==='chest'?'ddab4e':'313840';
  B(0,y*.5,0,w*.98,y*.96,d*.98,c,type==='crate'?1:0,1);
  for(const a of [-1,1]){
   B(a*w*.34,y*.5,0,.105,y,d,trim,0,1);
   B(0,y*(.5+a*.38),0,w,.09,d,trim,0,1);
  }
  if(type==='crate'){
   for(let k=-2;k<=2;k++)B(k*w*.18,y-.01,0,w*.17,.025,d*.88,'d99858',1,1);
  }else{
   B(0,y*.68,d*.5,.24,.22,.07,'f0bd5a',6,1);
   if(type!=='chest'){
    for(let a of [-1,1])B(a*.21,y*.45,d*.53,.06,.12,.16,trim);
    B(0,y*.45,d*.59,.48,.12,.08,trim,0,1);
   }
  }
 }else if(type==='bench'||type==='cart'){
  legs(y-.12,type==='cart'?'e2b559':'355563');
  B(0,y-.07,0,w,.14,d,type==='cart'?'c9424e':'c98855',1,1);
  B(0,y*.33,0,w*.88,.09,d*.92,'485058',6,1);
  if(type==='cart'){
   for(let a of [-1,1])B(a*w*.44,y*.65,-d*.4,.085,y*1.29,.085,'e8c169',6,1);
   B(0,y*1.28,-d*.4,w*.91,.09,.09,'e8c169',6,1);
  }else{
   for(let k=0;k<3;k++)B(0,y-.23-k*.17,d*.4,w*.72,.14,.12,'326681',0,1);
  }
 }else if(type==='barrel'){
  B(0,y/2,0,w*.97,y,d*.97,'98512b',1,5);
  for(const t of [.12,.5,.9])B(0,y*t,0,w,.09,d,'455260',6,5);
 }else if(type==='rock'||type==='basalt'){
  const shape=type==='rock'?6:7;
  B(0,y*.5,0,w,y,d,'443749',3,shape);
  B(0,y*.66,0,w*1.01,.055,d*1.01,'ff5916',5,shape);
  B(0,y-.065,0,w*.95,.13,d*.95,type==='rock'?'85605e':'645b79',3,shape);
 }else if(type==='start'||type==='sofa'){
  if(type==='start'){cloth='d3a046';trim='a97131'}
  legs(y*.24);
  B(0,y*.46,0,w*.98,y*.45,d*.98,trim,2,1);
  // Individual seat cushions, piping, back and rounded arms.
  for(let q of [-1,1]){
   B(q*w*.23,y-.14,d*.05,w*.44,.28,d*.81,cloth,2,2);
   B(q*w*.23,y-.245,d*.45,w*.41,.035,.025,trim,2,1);
   B(q*w*.42,y-.12,-d*.025,w*.16,.4,d*.98,cloth,2,2);
   B(q*w*.23,y-.025,-d*.39,w*.45,.45,d*.25,trim,2,2);
  }
  B(0,y-.12,-d*.46,w*.93,.53,.2,cloth,2,2);
 }else if(type==='goal'){
  B(0,y/2,0,w,y,d,'405a3c',1,1);B(0,y-.09,0,w,.18,d,'74b67a',2,1);
  for(let s of [-1,1])B(s*(w/2-.1),y+1.25,-d/2+.16,.17,2.5,.23,'8bff9c',5,1);
  B(0,y+2.5,-d/2+.16,w,.18,.23,'8bff9c',5,1);B(0,y+1.25,-d/2+.02,w-.32,2.34,.1,'31573c',5);B(.25,y+1.05,-d/2+.12,.14,.12,.08,'d9d59d',5,2);
  for(let q of [-1,1]) B(0,y+1.2+q*.5,-d/2+.10,w*.62,.76,.045,'466d47',1,1)
 }else if(type==='bed'){
  legs(y*.23);B(0,y*.42,0,w*.97,y*.4,d*.97,wood,1,1);
  B(0,y-.155,0,w*.98,.31,d*.95,'eee2cf',2,2);
  B(0,y-.08,d*.15,w,.16,d*.66,cloth,2,2);
  for(let q of [-1,1])B(q*w*.225,y+.035,-d*.26,w*.42,.16,d*.28,'f3e8d2',2,2);
  B(0,y-.08,-d*.47,w, .67,.12,wood,1,1);
 }else if(type==='cabinet'||type==='shelf'){
  legs(.18);B(0,(y+.15)/2,0,w*.93,y-.15,d*.92,wood,1,1);
  if(type==='cabinet')for(let k=0;k<3;k++){
   let yy=.22+(y-.32)*(k+.5)/3,hh=(y-.32)/3-.045;
   B(0,yy,d*.469,w*.86,hh,.075,wood,1,1);
   B(0,yy,d*.515,w*.65,hh*.7,.024,gold,1,1);
   B(0,yy,d*.54,w*.55,hh*.52,.016,wood,1,1);
   B(0,yy,d*.575,.26,.055,.07,'d1b582',6,2);
  }else{
   B(0,y*.62,d*.47,w*.83,y*.72,.055,'30231c',1);
   for(let j=0;j<2;j++){let yy=.28+j*(y-.31)*.5;B(0,yy,d*.51,w*.89,.06,.12,wood,1);
    for(let k=0;k<6;k++){let hh=(y-.32)*(.25+.07*Math.sin(k*3+j));B((k-2.5)*w*.12,yy+hh/2+.04,d*.54,w*.105,hh,.04,['755344','4b6c66','a5864f','6f3a38'][k%4],2,1)}}
  }
  B(0,y-.075,0,w,.15,d,gold,1,1);B(0,y-.16,0,w*.95,.055,d*.97,dark,1,1)
 }else{
  let top=type==='table'?.15:.23;legs(y-top);
  for(let v of [-1,1]){B(0,y-top-.12,v*d*.39,w*.82,.11,.08,wood,1,1);B(v*w*.38,y-top-.12,0,.08,.11,d*.81,wood,1,1)}
  if(type==='table'){B(0,y-top*.5,0,w,top,d,wood,1,1);B(0,y-.05,0,w*.98,.1,d*.98,gold,1,1)}
  else{B(0,y-top,0,w*.94,.1,d*.94,wood,1,1);B(0,y-top*.5,0,w,top,d,cloth,2,2)}
 }
 // Discreet warm edge visible in the glow.
 if(['table','sofa','bed','stool','shelf','cabinet'].includes(type))B(0,y-.07,d*.49,w*.72,.035,.027,'e6b35d',1,1);
}
function decorate(n){
 const L=roomWidth/2;
 for(const side of [-1,1]){
  for(let z=-3;z>-roomLength+1;z-=4.6){
   const wall=(offset,y,dz,w,h,d,c,mat=0)=>box(side*(L-offset),y,z+dz,w,h,d,c,mat,1);
   if(n===1){
    wall(.48,.57,0,.8,1.14,4.52,'558c84');wall(.53,1.17,0,.94,.13,4.56,'fff0d6');
    for(let k=-1;k<=1;k++){
     wall(.34,3.15,k*1.5,.51,1.23,1.47,'fff0d6');
     wall(.62,2.77,k*1.5,.075,.08,.42,'b7813b',6);
     wall(.91,.94,k*1.5,.08,.07,.45,'ffdc91',6);
     wall(.42,1.5,k*.42,.3,.55,.3,['dc5e40','ffb93b','94cfc5'][k+1]);
     wall(.42,1.78,k*.42,.33,.06,.33,'442d28');
    }
   }else if(n===2){
    wall(.14,2.5,0,.07,2.35,2.3,'2d3f72');
    for(let a of [-1,1])for(let k=0;k<3;k++)wall(.24+.05*(k%2),2.33,a*(1+k*.22),.17,3.24,.27,k%2?'835083':'b678a3',2);
    wall(.23,3.08,.47,.035,.43,.43,'fff5ca',5);
    for(let k=0;k<7;k++)wall(.2,2.56+Math.cos(k*7)*.78,Math.sin(k*4)*.79,.035,.047,.047,'fff1c8',5);
   }else if(n===3){
    wall(.29,2.01,0,.4,3.86,4.48,'44291f',1);
    for(let j=0;j<4;j++){
     wall(.55,.38+j*.91,0,.46,.085,4.44,'b67b45',1);
     for(let k=0;k<9;k++){
      const h=.53+.24*Math.cos(k*4+j)**2;
      wall(.56,.43+j*.91+h/2,(k-4)*.465,.32,h,.43,['995237','59736c','976741','834254','355170'][(k+j)%5]);
     }
    }
   }else if(n===4){
    for(let k=0;k<3;k++)wall(.35,1.44+k*.67,k*.32,.55,.64,.65,['fc4c73','38bec5','ffc93d'][k]);
   }else if(n===5){
    wall(.22,2.26,0,.32,4.48,.33,'6d4730',1);
    if(side===1)box(0,4.37,z,roomWidth,.23,.33,'684329',1);
   }else if(n===6||n===8){
    for(let k=0;k<3;k++)wall(.32,1.6+k*.32,0,.22,.21,4.6,n===6?'d79843':'677985',6);
    wall(.34,2,0,.34,1.32,.16,'333d47',6);
   }else if(n===7){
    wall(.18,1.65,0,.17,3.3,1.85,'643825',1);
    wall(.28,2.18,0,.055,.23,.41,'dbaf64',6);
    wall(.34,1.46,.65,.16,.13,.14,'eeb969',6);
   }else if(n===9){
    for(let k=0;k<4;k++){
     const h=2.3+1.85*Math.sin(k*3.8+z)**2;
     wall(.49,h/2,(k-1.5)*1.13,.91,h,1.16,'382c3b',3);
     wall(.95,h*.53,(k-1.5)*1.13,.04,h*.69,.057,'ff5b12',5);
    }
   }
  }
 }
}
function build(n){
 boxes=[];platforms=[];guide=null;furthest=0;lavaHeight=0;const [start,sequence,xs,gap]=routes[n],types=sequence.split(' '),count=types.length+2;
 roomLength=(count-1)*gap+5;roomWidth=10.4+n*.15;
 let wall=colors[n];box(0,-.10,-roomLength/2,roomWidth,.2,roomLength,'ff6321',4);
 box(0,4.7,-roomLength/2,roomWidth,.2,roomLength,'c5baa4',3);
 for(let s of [-1,1]){
  let xx=s*roomWidth/2;box(xx,2.3,-roomLength/2,.16,4.6,roomLength,wall,3);
  box(xx-s*.09,.36,-roomLength/2,.07,.72,roomLength,'493426',1);
  box(xx-s*.1,1.32,-roomLength/2,.08,.105,roomLength,'b8996b',1);
  box(xx-s*.1,4.14,-roomLength/2,.05,.92,roomLength,'e0cbb6',3);
  box(xx-s*.115,3.7,-roomLength/2,.055,.06,roomLength,'907253',1);
  for(let l=0;l<8;l++)box(xx-s*.125,.22+l*.137,-roomLength/2,.027,.035,roomLength,'b99659',1,0,true);
  if([0,5,6,8].includes(n))for(let k=0;k<Math.floor(roomLength/3);k++){
   let z=-2.7-k*3.2;
   if(k%2===0){box(xx-s*.13,2.72,z,.07,1.28,1.7,'4b382d',1);box(xx-s*.18,2.72,z,.07,1.13,1.55,'e3cdaa',2);
    for(let i=0;i<5;i++){let hh=.15+.22*Math.sin(i*1.5+k)**2;box(xx-s*.23,2.43+hh/2,z+(i-2)*.25,.025,hh,.22,i%2?'7f938a':'576c63',3)}
   }else{box(xx-s*.13,2.9,z,.1,1.8,1.65,'4e3828',1);box(xx-s*.20,2.9,z,.06,1.64,1.48,'314654',3);box(xx-s*.24,2.9,z,.07,1.64,.07,'af9b77',1);box(xx-s*.24,2.9,z,.07,.07,1.5,'af9b77',1)}
  }
 }
 for(let z of [0,-roomLength]){box(0,2.3,z,roomWidth,4.6,.18,wall,3);box(0,.35,z+(z===0?-.11:.11),roomWidth,.7,.07,'4b3127',1)}
 for(let i=0;i<Math.floor(roomLength/4)+1;i++){let z=-2-i*4;box(0,4.51,z,1.45,.12,.52,'584932',1);box(0,4.43,z,1.27,.05,.38,'ffe4ad',5)}
 // Decorative floor lamps and wall shelves, clear of the playable route.
 if([0,2,7].includes(n))for(let side of [-1,1]){
  let x=side*(roomWidth/2-.95),z=-5.4-side*.7;
  box(x,.08,z,.56,.16,.56,'774b2b',1,2);
  box(x,1.03,z,.075,1.9,.075,'b28d57',6,1);
  box(x,2.02,z,.68,.44,.68,'d8ba7c',2,2);
  box(x,1.81,z,.54,.055,.54,'ffdda0',5,2);
  box(x,2.24,z,.48,.045,.48,'d3b27a',2,2);
  box(side*(roomWidth/2-.47),1.85,-10-side*1.3,.83,.11,1.45,'8b6042',1,1);
  for(let k=0;k<4;k++)box(side*(roomWidth/2-.36),2.02+.03*k,-10-side*1.3+(k-1.5)*.24,.32,.23+.06*k,.19,['76634e','46645b','a87754','a49a76'][k],2,1)
 }
 decorate(n);
 addPlatform(0,-2.05,3.3,2.75,.85,start,0);
 types.forEach((type,k)=>{
  const [w,d]=dimensions[type],i=k+1;
  const y=({chair:.85,table:1.04,toast:.98,donut:1.18,bed:.91,cabinet:1.16})[type]??(.88+((i+n)%3)*.2+n*.012);
  addPlatform(xs[k],-2.05-i*gap,w,d,y,type,i);
 });
 addPlatform(0,-2.05-(count-1)*gap,2.6,2.05,1.05,'goal',count-1);
 player={x:0,z:-2.3,y:.85,vy:0,yaw:0,pitch:-.34,ground:0,walk:0,air:false};time=0;lavaHeight=0;
 $('lavaText').textContent='0 см';$('lavaFill').style.width='0%';$('lavaMeter').classList.remove('danger');$('level').textContent='УРОВЕНЬ '+(level+1)+' / 10';$('room').textContent=names[level];$('bar').style.width='0%';$('timer').textContent='00:00';$('tip').textContent='Джойстик — ходьба · прыжок без движения — к следующему предмету';$('guide').textContent='Успей до зелёной двери, пока лава поднимается!';
}
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const keys=new Set();let joy={x:0,y:0,id:null},look=null;
let audio=null,lavaGain=null,muted=false;
function initSound(){if(audio){audio.resume().catch(()=>{});return}try{audio=new (window.AudioContext||window.webkitAudioContext)();let noise=audio.createBuffer(1,audio.sampleRate*3,audio.sampleRate),d=noise.getChannelData(0),last=0;for(let i=0;i<d.length;i++){last=(last+0.022*(Math.random()*2-1))/1.022;d[i]=last*4.5;}let src=audio.createBufferSource(),filter=audio.createBiquadFilter();src.buffer=noise;src.loop=true;filter.type='lowpass';filter.frequency.value=185;lavaGain=audio.createGain();lavaGain.gain.value=muted?0:.24;src.connect(filter).connect(lavaGain).connect(audio.destination);src.start()}catch(e){}}
function tone(kind){if(!audio||muted)return;let o=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime;o.type=kind==='fail'?'sawtooth':kind==='land'?'triangle':'sine';let a=kind==='jump'?190:kind==='fail'?100:kind==='win'?440:80,b=kind==='jump'?360:kind==='fail'?35:kind==='win'?880:44,d=kind==='fail'?.45:.17;o.frequency.setValueAtTime(a,t);o.frequency.exponentialRampToValueAtTime(b,t+d);g.gain.setValueAtTime(.14,t);g.gain.exponentialRampToValueAtTime(.001,t+d);o.connect(g).connect(audio.destination);o.start();o.stop(t+d)}
function moveIntent(){let x=joy.x+(keys.has('KeyD')||keys.has('ArrowRight')?1:0)-(keys.has('KeyA')||keys.has('ArrowLeft')?1:0),y=-joy.y+(keys.has('KeyW')||keys.has('ArrowUp')?1:0)-(keys.has('KeyS')||keys.has('ArrowDown')?1:0);let l=Math.hypot(x,y);if(l>1){x/=l;y/=l}return{x,y,l:Math.min(1,l)}}
// Aim at the near side of the iced ring, not at the hole.
function landingPoint(p){return p.type==='donut'?{...p,z:p.z+p.d*.31}:p}
function jump(){
 if(mode!=='play'||player.ground===null)return;
 initSound();tone('jump');
 const cur=player.ground,m=moveIntent();
 if(m.l<.12&&cur<platforms.length-1){
  let to=landingPoint(platforms[cur+1]),dx=to.x-player.x,dz=to.z-player.z,dist=Math.hypot(dx,dz);
  if(dist<5.4){guide={x:player.x,z:player.z,y:player.y,to,t:0,duration:clamp(dist*.25,.83,1.10),yaw:Math.atan2(dx,-dz)};player.ground=null;player.air=true;return}
 }
 player.vy=7.6;player.ground=null;player.air=true;
}
function show(modeName,symbol,title,desc,action){mode=modeName;$('symbol').textContent=symbol;$('heading').textContent=title;$('desc').textContent=desc;$('action').textContent=action;$('keys').style.display=modeName==='menu'?'flex':'none';$('restart').hidden=modeName!=='pause';$('overlay').hidden=false;resetInput()}
function resetInput(){keys.clear();joy.x=joy.y=0;joy.id=null;look=null;$('knob').style.transform='none'}
function go(){mode='play';$('overlay').hidden=true;resetInput();initSound()}
function fail(rising=false){if(mode!=='play')return;deaths++;tone('fail');$('flash').style.opacity='.7';setTimeout(()=>$('flash').style.opacity='0',280);show('dead','🔥','Ой, лава!',rising?'Лава поднялась слишком высоко. Попробуй быстрее добраться до двери!':'Не сдавайся! Попробуй перепрыгнуть на следующий предмет.','Попробовать ещё раз')}
function finish(){if(mode!=='play')return;tone('win');total+=time;try{localStorage.setItem('lava-level',Math.max(unlocked,Math.min(9,level+1)))}catch(e){};unlocked=Math.max(unlocked,Math.min(9,level+1));
 if(level===9){show('won','🏆','Победа!','Ты прошла все 10 комнат! Падений: '+deaths+'. Время: '+formatTime(total)+'.','Играть снова')}
 else{show('clear','✨','Уровень пройден!','Следующая комната — '+names[level+1]+'.','Следующий уровень')}
}
function landed(i){if(player.y<lavaHeight+.025){fail(true);return}player.ground=i;player.vy=0;player.air=false;furthest=Math.max(furthest,i);$('bar').style.width=100*furthest/(platforms.length-1)+'%';tone('land');if(i===platforms.length-1)finish()}
function within(p,x,z,margin=.09){
 if(['donut','barrel','rock','basalt'].includes(p.type)){
  const r=Math.hypot((x-p.x)/p.w,(z-p.z)/p.d),pad=margin/Math.min(p.w,p.d);
  return r<.49+pad&&(p.type!=='donut'||r>.115-pad);
 }
 return Math.abs(x-p.x)<p.w/2+margin&&Math.abs(z-p.z)<p.d/2+margin}
function update(dt){
 time+=dt;$('timer').textContent=formatTime(time);
 const grace=Math.max(2.5,8-level*.6),rate=.022+level*.0045;
 lavaHeight=Math.min(3.9,Math.max(0,time-grace)*rate);
 $('lavaText').textContent=Math.round(lavaHeight*100)+' см';$('lavaFill').style.width=Math.min(100,lavaHeight/1.3*100)+'%';
 $('lavaMeter').classList.toggle('danger',player.y-lavaHeight<.29);
 if(player.y<lavaHeight+.03){fail(lavaHeight>.06);return}

 if(guide){
  const g=guide;g.t+=dt;let t=Math.min(1,g.t/g.duration),e=t;player.x=g.x+(g.to.x-g.x)*e;player.z=g.z+(g.to.z-g.z)*e;player.y=g.y+(g.to.y-g.y)*t+4*1.48*t*(1-t);
  let dy=Math.atan2(Math.sin(g.yaw-player.yaw),Math.cos(g.yaw-player.yaw));player.yaw+=dy*Math.min(1,dt*9);player.pitch+=( -.29-player.pitch)*Math.min(1,dt*5);
  if(t>=1){player.y=g.to.y;let i=g.to.i;guide=null;landed(i);if(mode==='play'&&platforms[i+1]){let to=landingPoint(platforms[i+1]);player.yaw=Math.atan2(to.x-player.x,-(to.z-player.z));}}
  return
 }
 const m=moveIntent(),v=4.5+level*.045,dx=Math.sin(player.yaw)*m.y+Math.cos(player.yaw)*m.x,dz=-Math.cos(player.yaw)*m.y+Math.sin(player.yaw)*m.x;
 const nx=clamp(player.x+dx*v*dt,-roomWidth/2+.24,roomWidth/2-.24),nz=clamp(player.z+dz*v*dt,-roomLength+.24,-.24);
 // Prevent walking through tall pieces; jump over their tops.
 let blocked=platforms.some(p=>p.y>player.y+.12&&within(p,nx,nz,.08)&&!within(p,player.x,player.z,-.02));
 if(!blocked){player.x=nx;player.z=nz}
 if(player.ground!==null&&!within(platforms[player.ground],player.x,player.z,.03)){player.ground=null;player.vy=0}
 if(player.ground===null){let old=player.y;player.vy-=16.2*dt;player.y+=player.vy*dt;if(player.vy<=0){let hit=platforms.filter(p=>old>=p.y-.035&&player.y<=p.y&&within(p,player.x,player.z,.07)).sort((a,b)=>b.y-a.y)[0];if(hit){player.y=hit.y;landed(hit.i)}}if(player.y<lavaHeight+.05)fail(lavaHeight>.06)}
 if(m.l>.15&&player.ground!==null)player.walk+=dt*10*m.l;
}
function formatTime(s){let n=Math.floor(s);return String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0')}
function resize(){let ratio=Math.min(gl?1.7:1,devicePixelRatio||1);let w=Math.max(1,Math.floor(canvas.clientWidth*ratio)),h=Math.max(1,Math.floor(canvas.clientHeight*ratio));if(w!==canvas.width||h!==canvas.height){canvas.width=w;canvas.height=h;if(gl)gl.viewport(0,0,w,h)}}
function render(){
 resize();if(!gl){if(ctx)renderCanvas();return}gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
 let p=player,yaw=p.yaw,pitch=p.pitch,co=Math.cos(pitch),si=Math.sin(pitch),s=Math.sin(yaw),c=Math.cos(yaw);
 let eye=[p.x,p.y+1.38+Math.sin(p.walk)*.024,p.z];
 gl.uniform3fv(U.uEye,eye);gl.uniform3f(U.uForward,s*co,si,-c*co);gl.uniform3f(U.uRight,c,0,s);gl.uniform3f(U.uUp,-s*si,co,c*si);
 let f=1/Math.tan(36*Math.PI/180),aspect=canvas.width/canvas.height;gl.uniform2f(U.uView,f/Math.max(1,aspect),f*Math.min(1,aspect));
 gl.uniform1f(U.uTime,worldTime);gl.uniform1f(U.uLava,lavaHeight);
 let current=-1;
 for(const b of boxes){if(b.shape!==current){current=b.shape;gl.bindBuffer(gl.ARRAY_BUFFER,meshInfo[current].buf);for(const a of attribs)gl.vertexAttribPointer(a.loc,a.count,gl.FLOAT,false,32,a.offset)}
 gl.uniform3f(U.uCenter,b.x,b.mat===4?b.y+lavaHeight:b.y,b.z);gl.uniform3f(U.uScale,b.w,b.h,b.d);gl.uniform3fv(U.uColor,b.c);gl.uniform1f(U.uMat,b.mat);gl.drawArrays(gl.TRIANGLES,0,meshInfo[current].count)}
}
let last=performance.now();function loop(now){let dt=Math.min(.10,(now-last)/1000);last=now;worldTime+=dt;if(mode==='play')update(dt);render();requestAnimationFrame(loop)}
function stickMove(e){let r=$('stick').getBoundingClientRect(),dx=e.clientX-r.left-r.width/2,dy=e.clientY-r.top-r.height/2,rad=r.width*.34,d=Math.hypot(dx,dy);if(d>rad){dx*=rad/d;dy*=rad/d}joy.x=dx/rad;joy.y=dy/rad;$('knob').style.transform='translate('+dx+'px,'+dy+'px)'}
$('stick').addEventListener('pointerdown',e=>{if(mode!=='play')return;e.preventDefault();joy.id=e.pointerId;$('stick').setPointerCapture(e.pointerId);stickMove(e)});
$('stick').addEventListener('pointermove',e=>{if(joy.id===e.pointerId)stickMove(e)});
function stopStick(e){if(joy.id===e.pointerId){joy.id=null;joy.x=joy.y=0;$('knob').style.transform='none'}}
$('stick').addEventListener('pointerup',stopStick);$('stick').addEventListener('pointercancel',stopStick);$('stick').addEventListener('lostpointercapture',stopStick);
$('jump').addEventListener('pointerdown',e=>{e.preventDefault();jump()});
canvas.addEventListener('pointerdown',e=>{if(mode!=='play')return;look={id:e.pointerId,x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId);e.preventDefault()});
canvas.addEventListener('pointermove',e=>{if(look?.id===e.pointerId&&mode==='play'){player.yaw+=(e.clientX-look.x)*.006;player.pitch=clamp(player.pitch-(e.clientY-look.y)*.005,-1.25,1.05);look.x=e.clientX;look.y=e.clientY;}});
for(const event of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(event,e=>{if(look?.id===e.pointerId)look=null});
window.addEventListener('keydown',e=>{if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault();if(e.code==='Escape'){if(mode==='play')pause();else if(mode==='pause')go();return}if(mode==='play'){keys.add(e.code);if(e.code==='Space'&&!e.repeat)jump();if(e.code==='KeyR'){build(level);go()}}});
window.addEventListener('keyup',e=>keys.delete(e.code));window.addEventListener('blur',resetInput);
function pause(){if(mode==='play')show('pause','⏸️','Пауза','Уровень '+(level+1)+' — '+names[level],'Продолжить')}
$('pause').onclick=pause;$('restart').onclick=()=>{build(level);go()};
$('sound').onclick=()=>{initSound();muted=!muted;$('sound').textContent=muted?'🔇':'🔊';if(lavaGain)lavaGain.gain.value=muted?0:.24};
$('action').onclick=()=>{if(mode==='menu'){$('restart').textContent='Начать уровень заново';$('restart').onclick=()=>{build(level);go()};build(level);go()}else if(mode==='dead'){build(level);go()}else if(mode==='clear'){level++;build(level);go()}else if(mode==='won'){level=0;total=0;deaths=0;build(level);go()}else if(mode==='pause')go()};
build(0);
if(unlocked>0){$('restart').hidden=false;$('restart').textContent='Продолжить с уровня '+(unlocked+1);$('restart').onclick=()=>{level=unlocked;build(level);go();$('restart').textContent='Начать уровень заново';$('restart').onclick=()=>{build(level);go()}}}
requestAnimationFrame(loop);
// Portable perspective renderer for browsers without hardware WebGL.
function renderCanvas(){
 const p=player, w=canvas.width,h=canvas.height, cx=w/2,cy=h/2,f=Math.min(w,h)*.69, sy=Math.sin(p.yaw),co=Math.cos(p.yaw),sp=Math.sin(p.pitch),cp=Math.cos(p.pitch),ey=p.y+1.38+Math.sin(p.walk)*.024;
 function cam(v){let x=v[0]-p.x,y=v[1]-ey,z=v[2]-p.z;return [x*co+z*sy,-x*sy*sp+y*cp+z*co*sp,x*sy*cp+y*sp-z*co*cp]}
 function clip(vertices){let out=[];for(let i=0;i<vertices.length;i++){let a=vertices[i],b=vertices[(i+1)%vertices.length],ia=a[2]>.065,ib=b[2]>.065;if(ia)out.push(a);if(ia!==ib){let t=(.065-a[2])/(b[2]-a[2]);out.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,.065])}}return out}
 function path(arr){if(arr.length<3)return false;ctx.beginPath();for(let i=0;i<arr.length;i++){let a=arr[i],x=cx+f*a[0]/a[2],y=cy-f*a[1]/a[2];if(i===0)ctx.moveTo(x,y);else ctx.lineTo(x,y)}ctx.closePath();return true}
 const rgb=(c,k=1,glow=0)=>'rgb('+c.map((v,i)=>Math.round(clamp(v*k+glow*[1,.24,.05][i],0,1)*255)).join(',')+')';
 function poly(pts,color){let a=clip(pts.map(cam));if(path(a)){ctx.fillStyle=color;ctx.fill()}}
 ctx.fillStyle='#281811';ctx.fillRect(0,0,w,h);
 // Room shell is painted behind all furniture.
 let wallColor=hex(colors[level]),z=-roomLength,L=roomWidth/2,H=4.6;
 poly([[-L,H,0],[L,H,0],[L,H,z],[-L,H,z]],'#9e8e79');
 poly([[-L,0,0],[-L,0,z],[-L,H,z],[-L,H,0]],rgb(wallColor,.71,.04));
 poly([[L,0,z],[L,0,0],[L,H,0],[L,H,z]],rgb(wallColor,.82,.06));
 poly([[-L,0,z],[L,0,z],[L,H,z],[-L,H,z]],rgb(wallColor,.66,.05));
 poly([[L,0,0],[-L,0,0],[-L,H,0],[L,H,0]],rgb(wallColor,.7,.04));
 if([0,2,7].includes(level))for(let side of [-1,1]){
  let x=side*(L-.01);poly([[x,3.72,0],[x,3.72,z],[x,H,z],[x,H,0]],'#c6b4a1');
  for(let i=0;i<9;i++){let yy=.22+i*.14;poly([[x,yy,0],[x,yy,z],[x,yy+.03,z],[x,yy+.03,0]],'#8f633f')}
 }
 poly([[-L,lavaHeight,0],[L,lavaHeight,0],[L,lavaHeight,z],[-L,lavaHeight,z]],'#922a0b');
 // A perspective-correct procedural lava surface, drawn at reduced resolution.
 drawLavaCanvas(p,ey,sy,co,sp,cp,L,z,cx,cy,f);
 // Visible faces are depth sorted, with near-plane clipping for close objects.
 let faces=[];
 for(let b of boxes){
  if(b.mat===4||b.w>=roomWidth-.02||b.d>=roomLength-.02||b.h===4.6||b.y+b.h/2<lavaHeight)continue;
  for(const f of meshes[b.shape]){
   const n=f.n,k=.60+.33*Math.max(0,n[1])+.11*Math.max(0,n[0])+.10*Math.max(0,n[2]);
   let vp=f.p.map(v=>[b.x+v[0]*b.w,b.y+v[1]*b.h,b.z+v[2]*b.d]);
   let vv=vp[0],dot=(p.x-vv[0])*n[0]/b.w+(ey-vv[1])*n[1]/b.h+(p.z-vv[2])*n[2]/b.d;if(dot<0)continue;
   let above=[];for(let i=0;i<vp.length;i++){let a=vp[i],q=vp[(i+1)%vp.length],ia=a[1]>=lavaHeight,ib=q[1]>=lavaHeight;if(ia)above.push(a);if(ia!==ib){let u=(lavaHeight-a[1])/(q[1]-a[1]);above.push([a[0]+(q[0]-a[0])*u,lavaHeight,a[2]+(q[2]-a[2])*u])}}
   let t=clip(above.map(cam));if(t.length<3)continue;
   let depth=t.reduce((s,v)=>s+v[2],0)/t.length;faces.push({t,depth,b,k,n});
  }
 }
 faces.sort((a,b)=>b.depth-a.depth);
 for(let o of faces){if(!path(o.t))continue;let {b,k,depth}=o,lum=b.mat===5?1.12:k, glow=b.mat===5?0:Math.exp(-Math.max(0,b.y-lavaHeight)*.9)*.18;ctx.fillStyle=rgb(b.c,lum*(1-Math.min(.28,depth*.007)),glow);ctx.fill();
  if(b.mat!==5){ctx.strokeStyle='rgba(39,20,12,.20)';ctx.lineWidth=.75;ctx.stroke()}
  if(b.mat===1||b.mat===2){let xs=o.t.map(a=>cx+f*a[0]/a[2]),ys=o.t.map(a=>cy-f*a[1]/a[2]),minx=Math.max(0,Math.min(...xs)),maxx=Math.min(w,Math.max(...xs)),miny=Math.max(0,Math.min(...ys)),maxy=Math.min(h,Math.max(...ys));if(maxx-minx>25&&maxy-miny>14){ctx.save();ctx.clip();let grad=ctx.createLinearGradient(minx,miny,maxx,maxy);grad.addColorStop(0,'rgba(255,215,155,.10)');grad.addColorStop(.55,'rgba(0,0,0,0)');grad.addColorStop(1,'rgba(0,0,0,.19)');ctx.fillStyle=grad;ctx.fillRect(minx,miny,maxx-minx,maxy-miny);ctx.restore()}}
 }
 let vg=ctx.createRadialGradient(cx,cy,h*.19,cx,cy,Math.max(w,h)*.65);vg.addColorStop(0,'rgba(0,0,0,0)');vg.addColorStop(1,'rgba(32,8,2,.56)');ctx.fillStyle=vg;ctx.fillRect(0,0,w,h);
}
let lavaTex=null,lavaCanvas=null,lavaCtx=null,lavaPixels=null;
function drawLavaCanvas(p,ey,sy,co,sp,cp,L,z,cx,cy,f){
 if(!lavaTex){
  let N=256,tex=new Uint8ClampedArray(N*N*3);
  // Seamless turbulent ridges and dark, rough volcanic crust.
  function hash(x,y){let v=Math.sin(x*127.1+y*311.7)*43758.5453;return v-Math.floor(v)}
  function noise(x,y,k){let ix=Math.floor(x),iy=Math.floor(y),u=x-ix,v=y-iy;u=u*u*(3-2*u);v=v*v*(3-2*v);let h=(a,b)=>hash(((a%k)+k)%k,((b%k)+k)%k);return (h(ix,iy)*(1-u)+h(ix+1,iy)*u)*(1-v)+(h(ix,iy+1)*(1-u)+h(ix+1,iy+1)*u)*v}
  function fb(x,y){return noise(x*4,y*4,4)*.51+noise(x*8,y*8,8)*.29+noise(x*16,y*16,16)*.13+noise(x*32,y*32,32)*.07}
  for(let j=0;j<N;j++)for(let i=0;i<N;i++){let x=i/N,y=j/N,v=fb(x+fb(x+.32,y+.13)*.45,y+fb(x+.61,y+.4)*.45),w=fb(x+.18,y+.32),hot=Math.pow(Math.max(0,1-Math.abs(v-.50)*8.5),2.4),rough=noise(x*64,y*64,64),id=(j*N+i)*3;tex[id]=25+55*w+hot*240+rough*13;tex[id+1]=8+9*w+hot*115+hot**3*105;tex[id+2]=5+9*w+hot*25+hot**4*60}
  lavaTex=tex;lavaCanvas=document.createElement('canvas');lavaCtx=lavaCanvas.getContext('2d',{alpha:true});
 }
 let W=Math.min(480,Math.round(canvas.width*.49)),H=Math.max(95,Math.round(W*canvas.height/canvas.width));if(lavaCanvas.width!==W||lavaCanvas.height!==H||!lavaPixels){lavaCanvas.width=W;lavaCanvas.height=H;lavaPixels=lavaCtx.createImageData(W,H)}
 let data=lavaPixels.data,scaleX=canvas.width/W,scaleY=canvas.height/H,offx=worldTime*2.7,offz=worldTime*1.4,glow=.94+.06*Math.sin(worldTime*2.5),dy=lavaHeight-ey;
 for(let j=0,id=0;j<H;j++){let Y=(cy-(j+.5)*scaleY)/f,ry=sp+Y*cp,t=dy/ry;let X=((.5)*scaleX-cx)/f,wx=p.x+t*(sy*cp+X*co-Y*sy*sp),wz=p.z+t*(-co*cp+X*sy+Y*co*sp),dx=t*scaleX/f*co,dz=t*scaleX/f*sy;
  for(let i=0;i<W;i++,id+=4,wx+=dx,wz+=dz){
   if(t<=0||Math.abs(wx)>L+.01||wz<z-.01||wz>.01){data[id+3]=0;continue}
   let index=(((Math.floor(wz*65+offz)&255)*256)+(Math.floor(wx*65+offx)&255))*3;
   data[id]=lavaTex[index]*glow;data[id+1]=lavaTex[index+1]*glow;data[id+2]=lavaTex[index+2];data[id+3]=255;
  }
 }
 lavaCtx.putImageData(lavaPixels,0,0);ctx.imageSmoothingEnabled=true;ctx.drawImage(lavaCanvas,0,0,canvas.width,canvas.height);
}


// Fullscreen where supported; otherwise CSS fills the complete available viewport.
const fsButton=$('fullscreen'), root=document.documentElement;
const enterFS=root.requestFullscreen || root.webkitRequestFullscreen;
const isFS=()=>Boolean(document.fullscreenElement || document.webkitFullscreenElement);
function syncFS(){fsButton.textContent=isFS()?'⤢':'⛶';fsButton.setAttribute('aria-label',isFS()?'Выйти из полноэкранного режима':'На весь экран');resize()}
function tryFullscreen(){if(!enterFS || isFS())return;try{const p=enterFS.call(root);if(p&&typeof p.catch==='function')p.catch(()=>{});}catch(_){} }
fsButton.hidden=!enterFS;
fsButton.addEventListener('click',()=>{if(isFS()){const exit=document.exitFullscreen||document.webkitExitFullscreen;try{const p=exit?.call(document);if(p&&typeof p.catch==='function')p.catch(()=>{});}catch(_){}}else tryFullscreen()});
for(const event of ['fullscreenchange','webkitfullscreenchange'])document.addEventListener(event,syncFS);
$('action').addEventListener('click',()=>tryFullscreen());
window.addEventListener('resize',resize);window.visualViewport?.addEventListener('resize',resize);
