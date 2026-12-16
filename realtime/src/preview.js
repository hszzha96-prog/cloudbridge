// A small turntable for the hero details dialog. One renderer is reused and
// stops as soon as its canvas leaves the page.
import * as T from 'three'
import {makeHero} from './heroes.js'
let renderer,scene,camera,model,raf=0,failed=false
function setup(){
  const canvas=document.createElement('canvas')
  canvas.className='turntable'
  renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true})
  renderer.setPixelRatio(Math.min(2,devicePixelRatio||1))
  renderer.setSize(220,250,false)
  scene=new T.Scene()
  scene.add(new T.HemisphereLight(0xfafcff,0xffdfd5,2.1))
  const sun=new T.DirectionalLight(0xfff3da,2.2);sun.position.set(-3,6,6);scene.add(sun)
  const rim=new T.DirectionalLight(0xb8e9ff,1.3);rim.position.set(3,3,-5);scene.add(rim)
  camera=new T.PerspectiveCamera(26,220/250,.1,50)
  camera.position.set(0,1.45,4.3);camera.lookAt(0,.78,0)
}
export function showHero(host,id){
  if(failed)return
  try{if(!renderer)setup()}catch{failed=true;return}
  cancelAnimationFrame(raf)
  if(model)scene.remove(model)
  model=makeHero(id,0);scene.add(model)
  host.appendChild(renderer.domElement)
  const start=performance.now()
  const loop=now=>{
    if(!renderer.domElement.isConnected)return
    const t=(now-start)/1000
    model.rotation.y=.5*Math.sin(t*.8)+t*.35
    model.userData.animate(t,0,(t%3.2)>2.95?1:0)
    renderer.render(scene,camera)
    raf=requestAnimationFrame(loop)
  }
  raf=requestAnimationFrame(loop)
}
