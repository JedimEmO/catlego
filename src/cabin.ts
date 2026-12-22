import * as T from 'three'
import { makeRoom } from './room'
import { dust } from './dust'

const vertexShader = `
  varying vec2 vUv;
  void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}
`
// Blur the distant room once when framing it. Keep the grain on the table.
const blurShader = `
  varying vec2 vUv;
  uniform sampler2D source;
  uniform vec2 stepUV;
  uniform float edge;
  void main(){
    vec2 delta=stepUV*smoothstep(edge-.04,edge+.02,vUv.y);
    vec3 sum=vec3(0.);
    for(int i=-5;i<=5;i++) {
      sum+=texture2D(source,vUv+float(i)*delta).rgb*(6.-abs(float(i)));
    }
    gl_FragColor=vec4(sum/36.,1.);
  }
`
export const workbench = { value: 0 }
const fireShader = `
  uniform sampler2D low, high;
  uniform float seconds,light,bench;
  uniform vec4 fire;
  varying vec2 vUv;

  float hash(vec2 p){
    vec3 p3=fract(vec3(p.xyx)*.1031);
    p3+=dot(p3,p3.yzx+33.33);
    return fract((p3.x+p3.y)*p3.z);
  }
  float noise(vec2 p){
    vec2 i=floor(p),f=fract(p);
    f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
               mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);
  }
  void main(){
    vec2 uv=vUv;
    // Change framing for the wider, higher assembly camera.
    float edge=fire.w<.08?.405:.386;
    float split=edge+bench*.142;
    uv.y=uv.y<split?uv.y*edge/split:edge+(uv.y-split)*(1.-edge)/(1.-split);
    vec3 col=mix(texture2D(low,uv).rgb,texture2D(high,uv).rgb,light);
    vec2 p=(uv-fire.xy)/fire.zw;
    p.y+=.81;
    float d=length(p*vec2(.86,1.)-vec2(0.,.6));
    if(abs(p.x)<1.7 && p.y>-.18 && p.y<2.2){
      // Rising tongues of fire bend with successively finer turbulence.
      vec2 q=vec2(p.x*3.,p.y*1.74-seconds*2.8);
      q.x+=.84*noise(q*.78)+.28*noise(q*2.1);
      float heat=.62*noise(q)+.28*noise(q*2.24)+.1*noise(q*4.6);
      float fuel=1.-.33*p.x*p.x-.44*p.y-.38*(1.-cos(5.8*p.x+1.6*heat))*.3;
      float f=(heat+fuel-1.02)*smoothstep(-.15,.18,p.y);
      vec3 flames=vec3(4.6,1.27,.13)*smoothstep(.01,.26,f)+vec3(1.4,1.17,.54)*smoothstep(.22,.49,f);
      col+=flames*smoothstep(.0,.14,1.64-abs(p.x));
    }
    col+=vec3(.71,.11,.017)*(.64+.63*light)*exp(-d*d*1.24);
    col+=vec3(.18,.046,.009)*(.66+.6*light)*exp(-d*.46);
    // Warm air and lens falloff towards the corners.
    vec2 off=uv-.5;
    col*=.96-1.15*dot(off,off);
    col*=1.-.48*smoothstep(.65,.98,uv.y);
    col*=.57+.43*smoothstep(.0,.23,uv.y);
    col+=vec3(.006,.0022,.0035);
    col=1.-exp(-col*1.15);
    gl_FragColor=vec4(col,1.);
    #include <colorspace_fragment>
    gl_FragColor.rgb+=(hash(gl_FragCoord.xy)-.5)*.021;
  }
`

export function flicker(t: number) {
  return (
    0.54 +
    0.13 * Math.sin(t * 4.8) +
    0.115 * Math.sin(t * 7.7 + 1.8) +
    0.064 * Math.sin(t * 17.2) +
    0.04 * Math.cos(t * 24.4)
  )
}

export async function cabin(
  canvas: HTMLCanvasElement,
  air: HTMLCanvasElement,
  reduced: MediaQueryList,
) {
  const renderer = new T.WebGLRenderer({ canvas, powerPreference: 'low-power' })
  const { room, layout, light } = await makeRoom()
  const camera = new T.PerspectiveCamera(45, 1, 0.1, 40)
  camera.position.z = 5 / Math.tan(Math.PI / 8)
  const drawDust = dust(air)
  const target = () => new T.WebGLRenderTarget(1, 1, { colorSpace: T.SRGBColorSpace })
  const raw = target(),
    scratch = target(),
    low = target(),
    high = target()
  const source = { value: raw.texture },
    stepUV = { value: new T.Vector2() },
    edge = { value: 0 }
  const blur = new T.ShaderMaterial({
    vertexShader,
    fragmentShader: blurShader,
    uniforms: { source, stepUV, edge },
  })
  const fire = { value: new T.Vector4() },
    seconds = { value: 0 },
    strength = { value: 0 }
  const flame = new T.ShaderMaterial({
    vertexShader,
    fragmentShader: fireShader,
    uniforms: {
      fire,
      seconds,
      bench: workbench,
      light: strength,
      low: { value: low.texture },
      high: { value: high.texture },
    },
  })
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), blur)
  quad.frustumCulled = false
  function capture(destination: T.WebGLRenderTarget, intensity: number) {
    light(intensity)
    renderer.setRenderTarget(raw)
    renderer.render(room, camera)
    quad.material = blur
    source.value = raw.texture
    stepUV.value.set(0.0016 / camera.aspect, 0)
    renderer.setRenderTarget(scratch)
    renderer.render(quad, camera)
    source.value = scratch.texture
    stepUV.value.set(0, 0.0016)
    renderer.setRenderTarget(destination)
    renderer.render(quad, camera)
  }
  const stage = document.getElementById('stage')!
  let previous = 0,
    frame = 0
  function display(now: number) {
    if (!reduced.matches) frame = requestAnimationFrame(display)
    if (now && now - previous < 39) return
    previous = now
    const time = reduced.matches ? 0 : now / 1000
    seconds.value = time
    strength.value = flicker(time)
    quad.material = flame
    renderer.setRenderTarget(null)
    renderer.render(quad, camera)
    drawDust(time)
    stage.style.setProperty('--warmth', String(0.095 + strength.value * 0.29))
    canvas.classList.add('ready')
  }
  function resize() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (!w || !h) return
    const ratio = Math.min(devicePixelRatio, 1.6, 1440 / w, 1060 / h)
    renderer.setSize(Math.round(w * ratio), Math.round(h * ratio), false)
    for (const rt of [raw, scratch, low, high]) rt.setSize(canvas.width, canvas.height)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    fire.value = layout(camera.aspect)
    edge.value = camera.aspect < 0.8 ? 0.39 : 0.365
    capture(low, 0.46)
    capture(high, 1.57)
    cancelAnimationFrame(frame)
    display(0)
  }
  new ResizeObserver(resize).observe(canvas)
  canvas.addEventListener('webglcontextrestored', resize)
  reduced.addEventListener('change', () => {
    cancelAnimationFrame(frame)
    display(0)
  })
}
