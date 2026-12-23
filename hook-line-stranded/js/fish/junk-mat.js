// Procedural close-up materials for the junk: colour, roughness, metalness, wetness and bump are computed per pixel
// from object space (or uv), so they stay sharp however close the camera is and need no texture downloads.
// Each entry gives GLSL: `H` returns height in metres, `S` fills the surface.
import * as THREE from 'three';
import { rng } from '../core/util.js';

// Noise comes from two small random volumes read texel by texel (exact, no filtering steps in the bumps); far fewer
// instructions than hashing, so the shaders compile quickly.
const NOISE = /* glsl */`
uniform highp sampler3D jT0; uniform highp sampler3D jT1;
float jn(vec3 p){ vec3 i = floor(p), f = p - i; f = f*f*f*(f*(f*6.-15.)+10.); ivec3 c = ivec3(i);
  vec4 a = mix(texelFetch(jT0, c & 63, 0), texelFetch(jT0, (c + ivec3(0,0,1)) & 63, 0), f.z); return mix(mix(a.x, a.y, f.x), mix(a.z, a.w, f.x), f.y); }
float jf(vec3 p){ return jn(p)*.55 + jn(p*2.03+7.1)*.28 + jn(p*4.1+3.7)*.17; }
float jwd(ivec3 c, ivec3 o, vec3 f){ vec3 r = vec3(o) + .15 + .7*texelFetch(jT1, (c+o) & 63, 0).xyz - f; return dot(r,r); }
vec2 jw(vec3 p){ vec3 i = floor(p - .5), f = p - i; ivec3 c = ivec3(i); // two nearest cells, 2x2x2 search
  vec4 a = vec4(jwd(c,ivec3(0),f), jwd(c,ivec3(1,0,0),f), jwd(c,ivec3(0,1,0),f), jwd(c,ivec3(1,1,0),f)), b = vec4(jwd(c,ivec3(0,0,1),f), jwd(c,ivec3(1,0,1),f), jwd(c,ivec3(0,1,1),f), jwd(c,ivec3(1),f));
  vec4 lo = min(a,b), hi = max(a,b); vec2 l = min(lo.xy,lo.zw), h = min(max(lo.xy,lo.zw), min(hi.xy,hi.zw)); return sqrt(vec2(min(l.x,l.y), min(max(l.x,l.y), min(h.x,h.y)))); }
float js(float a,float b,float x){ x = clamp((x-a)/(b-a),0.,1.); return x*x*(3.-2.*x); }
`;
let vols = null;
function noiseU() {
  if (vols) return vols; const n = 64, R = rng(20261), a = new Uint8Array(n ** 3), t0 = new Uint8Array(n ** 3 * 4), t1 = new Uint8Array(n ** 3 * 4); for (let i = 0; i < a.length; i++) a[i] = R() * 256; for (let i = 0; i < t1.length; i++) t1[i] = R() * 256;
  for (let z = 0, i = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++, i += 4) { const X = (x + 1) & 63, Y = ((y + 1) & 63) * n, Z = z * n * n, y0 = y * n; t0[i] = a[Z + y0 + x]; t0[i + 1] = a[Z + y0 + X]; t0[i + 2] = a[Z + Y + x]; t0[i + 3] = a[Z + Y + X]; }
  const mk = d => { const t = new THREE.Data3DTexture(d, n, n, n); t.format = THREE.RGBAFormat; t.minFilter = t.magFilter = THREE.NearestFilter; t.unpackAlignment = 1; t.needsUpdate = true; t.userData.shared = true; return t; };
  return (vols = { jT0: { value: mk(t0) }, jT1: { value: mk(t1) } });
}
const VARY = 'varying vec3 vJp; varying vec3 vJn; varying vec4 vJc; varying vec2 vJu; varying float vJi;';
const clock = { value: 0 };
const cache = new Map();
export const junkClock = clock;

function make({ params = {}, H = 'return 0.;', S = '', uniforms = {}, key, defs = '' }) {
  const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.7, clearcoat: 1, clearcoatRoughness: 0.12, ...params });
  m.userData.shared = true; m.userData.uniforms = uniforms;
  m.customProgramCacheKey = () => 'junk-' + key;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, uniforms, noiseU(), { uJt: clock });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${VARY}\nattribute vec4 jc; attribute vec2 juv;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vJp = position; vJn = normal; vJc = jc; vJu = juv; vJi = 0.;
        #ifdef USE_INSTANCING
          vJi = fract(dot(instanceMatrix[3].xyz, vec3(127.1, 311.7, 74.7)) * 43.7);
        #endif`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${VARY}\nuniform float uJt;\n${NOISE}\n${defs}
        float jH(vec3 p, vec3 n, vec2 u){ ${H} }`)
      .replace('#include <color_fragment>', `
        vec3 jp = vJp, jnn = normalize(vJn); vec2 ju = vJu; float ao = vJc.x, cur = (vJc.y - .5) * 2., mask = vJc.z, rnd = vJc.w;
        vec3 col = vec3(.5); float rough = .7, metal = 0., wet = .6, cc = 0.;
        { ${S} }
        ao = mix(1., ao, .95); diffuseColor.rgb = col * mix(.62, 1., ao);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rough;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metal;')
      .replace('#include <normal_fragment_maps>', `{
        vec3 dpx = dFdx(jp), dpy = dFdy(jp); vec2 dux = dFdx(ju), duy = dFdy(ju); if (dot(dux,dux) + dot(duy,duy) > .02) { dux = vec2(0); duy = vec2(0); }
        float h0 = jH(jp, jnn, ju), hx = jH(jp + dpx, jnn, ju + dux) - h0, hy = jH(jp + dpy, jnn, ju + duy) - h0;
        vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition); float sc = length(sx) / max(length(dpx), 1e-9); hx *= sc; hy *= sc; // heights follow the model's scale
        vec3 r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1) ;
        vec3 g = sign(det) * (hx * r1 + hy * r2); float gl = length(g) / max(abs(det), 1e-12); g *= min(1., 2.2 / max(gl, 1e-5)); normal = normalize(abs(det) * normal - g); }`)
      .replace('#include <clearcoat_normal_fragment_begin>', '#ifdef USE_CLEARCOAT\n vec3 clearcoatNormal = normalize(mix(nonPerturbedNormal, normal, .45));\n#endif')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\n material.clearcoat *= wet;\n#endif')
      .replace('#include <aomap_fragment>', `
        reflectedLight.indirectDiffuse *= ao; { float so = clamp(pow(saturate(dot(normal, normalize(vViewPosition))) + ao, exp2(-16. * rough - 1.)) - 1. + ao, 0., 1.); so *= mix(ao, 1., .35); reflectedLight.indirectSpecular *= so; reflectedLight.directSpecular *= mix(.35, 1., ao);
        #ifdef USE_CLEARCOAT
          clearcoatSpecularIndirect *= so; clearcoatSpecularDirect *= mix(.3, 1., ao);
        #endif
        }`);
  };
  return m;
}
const WET = 'wet = clamp(js(.28,.62,jf(jp*WS)) + .25, 0., 1.);'; // patchy film of water
const wetS = s => WET.replace('WS', s.toFixed(1));
const ALGAE = (amt, s) => `{ float a_ = js(${amt}, ${amt}+.22, jf(jp*${s.toFixed(1)}+9.) + (1.-ao)*.35 - jnn.y*.06); vec3 g_ = mix(vec3(.045,.065,.018), vec3(.13,.15,.045), jn(jp*900.)); col = mix(col, g_, a_*.75); rough = mix(rough, .75, a_*.7); metal *= 1.-a_; }`;
const RUST = 'vec3 rustc(vec3 p){ float a = jf(p*70.), b = jf(p*260.+4.), c = jn(p*1500.); vec3 r = mix(vec3(.10,.028,.012), vec3(.33,.105,.028), a); r = mix(r, vec3(.52,.22,.065), js(.5,.78,b)); return r * (.6 + .7*c); }';

const DEF = {
  leather: { params: { side: THREE.DoubleSide }, H: `
      vec2 w = jw(p*520.); float g = js(0.,.42,w.y-w.x); float c = jf(p*vec3(120.,60.,120.)); vec2 k = jw(p*95. + 1.3*jn(p*160.)); float cr = js(.06,.0,k.y-k.x) * js(.60,.78,jf(p*30.));
      return g*.00012 + c*.0011 - cr*.0006 + jn(p*40.)*.0012 + jn(p*1500.)*.00006;`,
    S: `float big = jf(jp*22.), fine = jf(jp*180.); vec3 base = mix(vec3(.050,.021,.010), vec3(.150,.066,.028), js(.2,.8,big)); base = mix(base, base*vec3(.62,.6,.62), mask*.45);
      float wear = clamp(js(.03,.2,cur)*1.0 + js(.45,.95,jf(jp*46.+3.))*.55, 0., 1.) * js(.30,.72,fine+.08*jn(jp*2200.));
      col = mix(base, vec3(.30,.18,.095), wear*.8); vec2 k = jw(jp*95. + 1.3*jn(jp*160.)); float cr = js(.07,.0,k.y-k.x)*js(.60,.78,jf(jp*30.)); col = mix(col, vec3(.022,.013,.008), cr*.7); { vec2 g = jw(jp*520.); col *= .72+.28*js(.0,.35,g.y-g.x); }
      float salt = js(.52,.80,jf(jp*30.+20.)) * js(.35,.75,jf(jp*620.)); col = mix(col, vec3(.55,.50,.42), salt*.30); float low = js(-.045,-.115,jp.y); col = mix(col, vec3(.055,.045,.028), low*.55);
      rough = mix(.5,.78,wear) + (fine-.5)*.3; ${ALGAE('.74', 30)} ${wetS(26)} wet *= mix(.85,.4,wear);` },
  welt: { H: 'return jf(p*vec3(300.))*.0009;', S: `col = mix(vec3(.12,.07,.035), vec3(.30,.20,.11), jf(jp*90.)) * mix(.35,1.,ao); rough = .75; ${ALGAE('.72', 40)} ${wetS(40)} wet*=.7;` },
  solerubber: { H: 'vec2 k = jw(p*130.); return jf(p*160.)*.0010 - js(.07,.0,k.y-k.x)*js(.5,.65,jn(p*50.))*.001 + jn(p*1100.)*.00012;', S: `col = mix(vec3(.018,.016,.015), vec3(.060,.052,.044), jf(jp*60.)); float d = js(.45,.75,jf(jp*45.+5.)+(1.-ao)*.35); col = mix(col, vec3(.17,.135,.088), d*.7); col = mix(col, vec3(.13), js(.05,.3,cur)*.4); rough = mix(.55,.9,d); ${ALGAE('.72', 34)} ${wetS(30)}` },
  lace: { params: { clearcoat: .4, side: THREE.DoubleSide }, H: `float a = u.x*6.283*4., b = u.y*3200.; return (sin(a+b)*sin(a-b))*.00028 + jn(p*2600.)*.0002;`, S: `float a = ju.x*6.283*4., b = ju.y*3200.; float w = sin(a+b)*sin(a-b); col = mix(vec3(.10,.082,.055), vec3(.30,.26,.185), w*.5+.5) * (.6+.6*jf(jp*120.)); rough=.9; ${ALGAE('.68', 60)} wet=.4;` },
  webbing: { params: { clearcoat: .4 }, H: 'return sin(p.y*3200.)*sin(p.z*3200.)*.0002;', S: 'col = vec3(.11,.08,.05)*(.6+.7*jf(jp*200.)); rough=.9; wet=.4;' },
  dark: { S: 'col = vec3(.008); rough=.9; wet=.2;' },
  brass: { H: 'return jf(p*200.)*.0004 - js(.62,.8,jn(p*420.))*.0003;', S: `float t = js(.35,.7,jf(jp*80.)+(1.-ao)*.5-cur*.6); col = mix(vec3(.78,.53,.22), vec3(.16,.105,.048), t); metal = mix(1.,.55,t); rough = mix(.30,.62,t); float v = js(.56,.70,jf(jp*62.+11.)+(1.-ao)*.3); col = mix(col, mix(vec3(.10,.30,.24),vec3(.24,.46,.37),jn(jp*900.)), v*.75); metal*=1.-v*.9; rough=mix(rough,.85,v); wet=.6;` },
  iron: { defs: RUST, H: 'vec2 w = jw(p*180.); return jf(p*110.)*.0014 + js(.5,.0,w.x)*js(.45,.7,jf(p*60.))*.0009 + jn(p*900.)*.00018;', S: `float r = js(.26,.52,jf(jp*42.)+.12 - js(.1,.35,cur)*.18); vec3 fe = mix(vec3(.10,.10,.105), vec3(.22,.215,.21), jn(jp*260.)); col = mix(fe, rustc(jp), r); metal = mix(.85,.12,r); rough = mix(.42,.86,r); col *= mix(.5,1.,ao); ${ALGAE('.78', 24)} ${wetS(30)}` },
  tin: { defs: RUST, H: 'float r = js(.36,.56,jf(p*60.)); vec2 w = jw(p*420.); return r*(jf(p*420.)*.0011 + js(.45,.0,w.x)*.0005 + jn(p*2200.)*.00012) + jn(p*70.)*.0006;', S: `float r = js(.44,.52,jf(jp*60.)+(jf(jp*420.)-.5)*.24+(1.-ao)*.16+js(.1,.4,cur)*.10); float sc = js(.35,.65,jf(jp*1100.));
      vec3 st = mix(vec3(.40,.40,.39), vec3(.60,.60,.58), jf(jp*vec3(120.))) * (.86+.14*sc); float ts = js(.3,.5,jf(jp*60.)); st = mix(st, vec3(.34,.24,.15), ts*.6); vec3 rr = rustc(jp*3.2)*(.75+.5*jn(jp*2600.)); col = mix(st, rr, r); metal = mix(.95,.08,r); rough = mix(.28+.12*sc,.88,r);
      ${ALGAE('.80', 50)} ${wetS(55)}` },
  rubber: { params: { clearcoat: .9 }, uniforms: {}, H: `float r = length(p.yz), a = atan(p.y, p.z); float side = js(.055,.078,abs(p.x)); float h = side*sin(r*1650.)*.00022*js(.2,.215,r)*js(.292,.284,r)*(1.-js(.234,.238,r)*js(.281,.277,r));
      vec2 k = jw(vec3(r*120., a*22., p.x*120.)); h -= js(.05,.0,k.y-k.x)*js(.55,.72,jf(p*16.))*.0008; h += jf(p*60.)*.0014 + jn(p*900.)*.00014;
      float tr = js(.312,.318,r); float sp = abs(fract(a*11.46+p.x*3.*sign(p.x))-.5); h -= tr*js(.03,.012,sp)*js(.040,.052,abs(p.x))*.0022; return h;`,
    S: `float r = length(jp.yz), a = atan(jp.y, jp.z); col = mix(vec3(.020,.0195,.019), vec3(.050,.047,.043), jf(jp*24.)); vec2 k = jw(vec3(r*120., a*22., jp.x*120.)); float cr = js(.05,.0,k.y-k.x)*js(.55,.72,jf(jp*16.)); col *= 1.-cr*.6; col = mix(col, vec3(.16,.155,.145)*(.7+.6*jf(jp*120.)), mask*js(.0,.25,cur+.12)*.8);
      float d = js(.48,.74,jf(jp*13.+2.)*.8+(1.-ao)*.55*(1.-js(.234,.24,r)*js(.281,.276,r))); col = mix(col, mix(vec3(.13,.105,.07),vec3(.21,.175,.12),jf(jp*240.)), d*.75); col = mix(col, vec3(.12,.118,.112), js(.06,.35,cur)*.55*js(.3,.6,jf(jp*90.)));
      float worn = js(.317,.3205,r)*js(.60,.66,jf(vec3(a*2.6,jp.x*22.,2.)) + .06*jf(jp*200.)); float cord = js(-.2,.35,sin((jp.x*1.2+a*.32*.7)*900.)); vec3 cc_ = mix(vec3(.10,.055,.03), vec3(.42,.34,.24), cord); col = mix(col, cc_, worn*.85);
      rough = mix(.62,.9,d); ${ALGAE('.76', 12)} ${wetS(12)} wet *= mix(1.,.5,d);` },
  oak: { H: `if (vJc.z > .5) p = p.zyx; float o = rJ(p); float g = jf(vec3(p.z*9.+o*40., p.y*260.+jn(p*vec3(30.,60.,14.))*5., p.x*260.)); float pore = jn(vec3(p.z*60., p.y*1500., p.x*1500.)); float ck = js(.045,.0,abs(jn(vec3(p.z*7.+o*90., p.y*120., p.x*120.))-.5))*js(.45,.7,jf(p*vec3(26.)));
      return g*.0022 + pore*.00035 - ck*.0022;`, defs: 'float rJ(vec3 p){ return vJc.w; }',
    S: `vec3 op_ = jp; if (mask > .5) jp = jp.zyx; float o = rnd; float g = jf(vec3(jp.z*9.+o*40., jp.y*260.+jn(jp*vec3(30.,60.,14.))*5., jp.x*260.)); vec3 a = mix(vec3(.070,.043,.024), vec3(.205,.132,.076), g); a *= .72+.6*o; col = mix(a, vec3(.25,.215,.17)*(.6+.6*g), js(.45,.75,jf(jp*17.+o*9.))*.5);
      float ck = js(.05,.0,abs(jn(vec3(jp.z*7.+o*90., jp.y*120., jp.x*120.))-.5))*js(.45,.7,jf(jp*26.)); col = mix(col, vec3(.018,.012,.008), ck*.85); col = mix(col, vec3(.33,.25,.17), js(.10,.4,cur)*.4); col *= mix(.4,1.,ao); vec2 w = jw(jp*210.); float th = js(.20,.14,w.x)*js(.56,.7,jf(jp*30.+5.)); col *= 1.-th*.85;
      rough = .78-.2*g; jp = op_; ${ALGAE('.66', 14)} ${wetS(16)}` },
  driftwood: { defs: 'float grain(vec3 p){ return jf(vec3(p.z*5., p.x*170.+jn(p*vec3(40.,40.,8.))*4., p.y*170.)); } float worm(vec3 p){ vec2 w = jw(p*92.); return js(.24,.17,w.x)*js(.50,.60,jf(p*14.+3.)); }',
    H: 'float ck = js(.05,.0,abs(jn(vec3(p.z*4., p.x*62., p.y*62.))-.5)); return grain(p)*.0042 + jn(vec3(p.z*40.,p.x*1100.,p.y*1100.))*.0005 - ck*.0042 - worm(p)*.0045;',
    S: `float g = grain(jp); vec3 a = mix(vec3(.075,.050,.032), vec3(.30,.225,.150), g); float gr = js(.35,.7,jf(jp*9.)+jnn.y*.12); col = mix(a, mix(vec3(.13,.12,.105),vec3(.43,.40,.35),g), gr*.6); float ck = js(.055,.0,abs(jn(vec3(jp.z*4., jp.x*62., jp.y*62.))-.5)); col *= 1.-ck*.75; col = mix(col, vec3(.012,.008,.006), worm(jp)*.92);
      float endg = js(.6,.9,abs(jnn.z)); col = mix(col, mix(vec3(.12,.07,.035), vec3(.42,.28,.16), jn(vec3(length(jp.xy+.012)*700.,1.,1.))*.5+.5*jn(jp*vec3(700.,700.,60.))), endg*.7); col *= mix(.35,1.,ao); rough=.82-.15*g; ${ALGAE('.67', 9)} ${wetS(9)} wet*=.9;` },
  rope: { params: { clearcoat: .5 }, defs: 'float ply(vec2 u){ return abs(sin(u.x*9.4248 + u.y*165.)); } float yarn(vec2 u){ return sin(u.x*75.4 - u.y*420.); }', H: 'return pow(ply(u),.6)*.0036 + yarn(u)*.00035 + jn(p*1900.)*.0004;',
    S: `float a = pow(ply(ju),.6); col = mix(vec3(.085,.060,.034), vec3(.40,.31,.19), a) * (.72+.2*yarn(ju)+.3*jf(jp*150.)); rough=.92; ${ALGAE('.62', 26)} wet=.45;` },
  cork: { params: { clearcoat: .4 }, H: 'vec2 w = jw(p*330.); return -js(.34,.1,w.x)*.0008 + jf(p*500.)*.0003;', S: 'vec2 w = jw(jp*330.); col = mix(vec3(.36,.22,.12), vec3(.58,.40,.24), jf(jp*200.)); col *= 1.-.6*js(.36,.12,w.x); rough=.85; wet=.5;' },
  wax: { params: { clearcoat: 1, clearcoatRoughness: .2 }, H: 'return jf(p*160.)*.0006 - js(.66,.8,jn(p*380.))*.0003;', S: 'col = mix(vec3(.20,.012,.012), vec3(.42,.030,.024), jf(jp*90.)+cur*.4); col = mix(col, vec3(.5,.30,.27), js(.62,.8,jf(jp*120.+3.))*.4); rough=.42; wet=.7;' },
  paper: { params: { side: THREE.DoubleSide, clearcoat: .15 }, H: 'return jf(p*260.)*.0005 + jn(p*1600.)*.00006;', S: `vec3 b = mix(vec3(.60,.46,.27), vec3(.80,.69,.48), jf(jp*70.)); float ed = min(min(ju.x,1.-ju.x)*3.5, min(ju.y,1.-ju.y)); b = mix(b, vec3(.27,.155,.065), js(.07,.0,ed + .03*jf(jp*300.))*.8); float st = jf(jp*45.+4.); b = mix(b, vec3(.42,.27,.13), js(.035,.0,abs(st-.55))*.5+js(.55,.6,st)*.16);
      float ln = ju.x*46., row = floor(ln), y = fract(ln)-.5; float wx = ju.y*34.; float word = js(.22,.30,jn(vec3(wx*.55,row*7.3,1.))); float ink = js(.10,.03,abs(y - .24*(jn(vec3(wx*3.1,row*3.7,2.))-.5)*2.*(.5+.5*sin(wx*7.)))) * word * js(.10,.13,ju.y)*js(.90,.87,ju.y); b = mix(b, vec3(.055,.035,.05), ink*.82*(1.-.5*js(.5,.62,st))); col=b; rough=.85; wet=.6;` },
  bill: { params: { side: THREE.DoubleSide, clearcoat: .3 }, H: 'return jf(p*420.)*.0004;', S: `vec2 u = ju; vec3 pap = mix(vec3(.44,.47,.35), vec3(.60,.62,.48), jf(jp*150.)); float ed = min(min(u.x,1.-u.x)*2.3, min(u.y,1.-u.y)); vec2 g = vec2(u.x*2.3, u.y); float gui = js(.35,.6,abs(sin(g.x*95.+4.*sin(g.y*24.)))*abs(sin(g.y*85.+4.*sin(g.x*22.)))); vec3 gr = vec3(.055,.17,.085); float fr = js(.035,.05,ed)*js(.15,.135,ed); col = mix(pap, gr, fr*mix(.55,.95,gui)); float ov = length((g-vec2(1.15,.5))*vec2(1.25,1.)); col = mix(col, gr, js(.31,.30,ov)*(.35+.4*gui)); col = mix(col, gr*.6, js(.02,.0,abs(ov-.31)+.004)); col *= .8+.3*jf(jp*60.); rough=.8; wet=.8;` },
  twine: { params: { clearcoat: .3 }, H: 'return abs(sin(u.x*6.283+u.y*1300.))*.0005 + jn(p*3000.)*.0002;', S: 'float a = abs(sin(ju.x*6.283+ju.y*1300.)); col = mix(vec3(.13,.02,.018), vec3(.50,.075,.06), a)*(.7+.5*jn(jp*900.)); rough=.9; wet=.4;' },
  duck: { params: { clearcoat: 1, clearcoatRoughness: .18 }, uniforms: { uE: { value: [new THREE.Vector3(), new THREE.Vector3()] }, uEn: { value: [new THREE.Vector3(1, 0, 0), new THREE.Vector3(1, 0, 0)] }, uK: { value: .0095 } },
    defs: `uniform vec3 uE[2]; uniform vec3 uEn[2]; uniform float uK;
      vec2 eyeUV(vec3 p, out float side){ int i = p.x > 0. ? 0 : 1; side = i==0 ? 1. : -1.; vec3 n = uEn[i], t = normalize(cross(vec3(0,1,0), n)), b = cross(n, t); vec3 d = (p - uE[i]) / uK; vec2 e = vec2(dot(d,t)*side, dot(d,b)); return e + (dot(d,n) < -1.2 ? 99. : 0.); }`,
    H: 'float s; vec2 e = eyeUV(p, s); float eye = js(1.02,.94,length(e/vec2(.78,1.))); vec2 k = jw(p*vec3(210.)); vec2 w = jw(p*330.); return jf(p*90.)*.0004 + eye*.00012 - js(.22,.08,w.x)*js(.45,.7,jf(p*50.))*.00022 + jf(p*1300.)*.000035;',
    S: `float s; vec2 e = eyeUV(jp, s); float fade = js(-.03,.05,jp.y)*.55 + jf(jp*30.)*.35; col = mix(vec3(.80,.37,.006), vec3(.84,.55,.055), fade); col = mix(col, vec3(.66,.30,.008), mask*.13*(1.-ao*.3)); col = mix(col, vec3(.55,.24,.01), (1.-ao)*.45);
      rough=.40+.2*jf(jp*60.); vec2 w_ = jw(jp*330.); float sc = js(.24,.10,w_.x)*js(.45,.7,jf(jp*50.)); col = mix(col, vec3(.16,.10,.03), sc*.7); col = mix(col, vec3(.86,.68,.30), js(.10,.35,cur)*.6);
      float wl = jp.y + .026 + .008*(jf(jp*40.)-.5); float gr = js(.014,-.016,wl)*js(.30,.66,jf(jp*70.)*.7+jf(jp*300.)*.3+.14); col = mix(col, mix(vec3(.10,.115,.03),vec3(.22,.21,.07),jn(jp*800.)), gr*.8); rough = mix(rough,.8,gr); float dirt = js(.45,.75,(1.-ao)*1.1+jf(jp*80.)*.4); col = mix(col, vec3(.17,.11,.03), dirt*.5);
      float l = length(e/vec2(.80,1.)); float chip = js(.60,.66,jf(jp*330.))*js(.55,1.,l); float w = js(1.02,.97,l)*(1.-chip*.8); col = mix(col, vec3(.80,.78,.70), w); vec2 pe = (e-vec2(.10,-.04))/vec2(.60,.77); float pl = length(pe); float pch = js(.70,.74,jf(jp*420.+8.)); float pu = js(1.02,.97,pl)*w*(1.-pch*.75); col = mix(col, vec3(.012,.011,.012), pu); col = mix(col, vec3(.85), js(.17,.145,length(e-vec2(.24,.32)))*w);
      rough = mix(rough,.22,w); wet = js(.22,.55,jf(jp*45.))*.9+.1;` },
  duckbill: { params: { clearcoat: 1, clearcoatRoughness: .18 }, H: 'return jf(p*110.)*.0004;', S: 'col = mix(vec3(.72,.12,.012), vec3(.82,.24,.04), jf(jp*70.)); col = mix(col, vec3(.20,.045,.01), js(.3,.8,1.-ao)); col = mix(col, vec3(.86,.42,.18), js(.08,.3,cur)*.5); rough=.4; wet=.7;' },
  knit: { params: { side: THREE.DoubleSide, clearcoat: .55, clearcoatRoughness: .3, sheen: .15, sheenRoughness: .6, sheenColor: new THREE.Color(.6, .58, .52) },
    defs: `const vec2 KN = vec2(76., 150.); float rib(vec2 u){ return js(.150,.142,u.y); }
      float knit(vec2 u, out float yarn){ vec2 q = u*KN; q.y -= abs(fract(q.x)-.5)*1.15; vec2 f = fract(q); float a = abs(f.x-.5); float leg = js(.5,.18,abs(a-.25)*2.); float y = js(0.,.32,f.y)*js(1.,.68,f.y); yarn = sin((f.y*2.+a*9.)*6.283); return leg*(.45+.55*y); }
      float hole(vec3 p, vec2 u){ float a = min(abs(u.x-.80),1.-abs(u.x-.80)); vec2 d = vec2(a*5.2, (u.y-.915)*15.5); return length(d) + .35*(jn(vec3(u*vec2(90.,120.),1.))-.5); }`,
    H: 'float y; float k = knit(u, y); float r = rib(u); return k*.00095 + y*.00005*k + r*js(-.4,.8,cos(u.x*6.283*38.))*.0016 + jn(p*2600.)*.00022;',
    S: `float ho = hole(jp, ju); if (ho < .62) discard; float y; float k = knit(ju, y); float n = jf(jp*110.); vec3 b = mix(vec3(.54,.50,.42), vec3(.70,.67,.59), n); float v = ju.y; float s1 = js(.038,.040,v)*js(.070,.068,v) + js(.092,.094,v)*js(.124,.122,v); vec3 red = vec3(.40,.030,.028), blu = vec3(.035,.055,.16); b = mix(b, v<.08?red:blu, clamp(s1,0.,1.)); float ht = max(js(.862,.868,v), js(.125,.105,length(vec2(min(ju.x,1.-ju.x)*2.1, v-.54)))); b = mix(b, vec3(.17,.16,.155), ht);
      float dirt = js(.48,.75,jf(jp*36.+3.)+.2*js(.55,1.,v)); b = mix(b, b*vec3(.52,.46,.30), dirt*.8); b *= .56; col = b*mix(.55,1.06,k)*(.95+.07*y)*(.85+.3*jn(jp*1900.)); col = mix(col, col*vec3(.6,.66,.4), js(.60,.8,jf(jp*28.+17.))*.8); col *= mix(1.,.45,js(.80,.62,ho)); if(mask>.5) col*=.5; col *= mix(.45,1.,ao); rough=.92; wet = js(.45,.75,jf(jp*30.));` },
  heap: { H: 'vec2 w = jw(p*110.); return js(.6,.2,w.x)*.003;', S: 'vec2 w = jw(jp*110.); col = mix(vec3(.13,.07,.018), vec3(.62,.38,.09), js(.6,.2,w.x))*mix(.3,1.,ao); metal=1.; rough=.45; wet=.4;' },
  // instanced
  coin: { defs: `float face(vec3 p){ vec2 q = p.xz; float r = length(q); float h = js(.86,.90,r)*js(1.,.97,r)*.9; h += js(.80,.79,r)*js(.74,.75,r)*js(-.2,.4,sin(atan(q.y,q.x)*46.))*.5; float top = p.y > 0. ? 1. : 0.;
        vec2 f = q*vec2(1.,1.); float body = js(.02,-.02, length((f-vec2(.06,0.))/vec2(.44,.23))-1.); vec2 t = f-vec2(-.42,0.); float tail = js(.0,.03,t.x+.20)*js(.10,.06,t.x)*js(.03,-.02,abs(t.y)-(.06+max(-t.x,0.)*1.05)); float fish = max(body, tail); fish -= js(.05,.02,length(f-vec2(.30,.05)))*.8; fish -= body*.35*js(.2,.8,sin(f.x*46.)*sin(f.y*46.+floor(f.x*7.3)))*js(.2,.1,f.x);
        float a = atan(q.y,q.x), sp = js(.12,.02,abs(fract(a*1.2732)-.5)*r*1.4-.02+r*.06)*js(.68,.62,r); float star = max(sp, js(.22,.19,r)); return h + mix(star, fish, top)*.8*js(.72,.70,r); }`,
    H: 'return (abs(n.y) > .6 ? face(p)*.055 : sin(atan(p.z,p.x)*70.)*.02) + jn(p*7.+vJi*50.)*.05;', S: `float f = abs(jnn.y) > .6 ? face(jp) : 1.; float t = js(.42,.78,jf(jp*2.6+vJi*90.) + (1.-f)*.26); col = mix(vec3(1.,.66,.20), vec3(.94,.74,.38), step(.86,vJi)); if (vJi > .93) col = vec3(.72,.70,.66); col = mix(col, vec3(.21,.105,.03), t*.75); metal=1.; rough = mix(.20,.5,t)+.08*jn(jp*40.); wet=.5; ao = mix(.6,1.,js(-1.,.6,vJn.y));` },
  gem: { params: { clearcoat: 1, clearcoatRoughness: .02 }, S: 'col = vJi < .4 ? vec3(.30,.004,.02) : (vJi < .72 ? vec3(.004,.20,.075) : vec3(.01,.05,.34)); vec3 v = normalize(vViewPosition); float f = pow(1.-abs(dot(normalize(vNormal), v)), 1.5); col = col*(.35 + 2.2*f); rough=.06; wet=1.;' },
  pearl: { params: { clearcoat: 1, clearcoatRoughness: .08, iridescence: .5, iridescenceIOR: 1.5 }, S: 'col = mix(vec3(.60,.55,.47), vec3(.55,.51,.55), vJi); rough=.28; wet=.8;' },
  barnacle: { params: { clearcoat: .7 }, H: 'float a = atan(p.z,p.x)/6.283; float r = length(p.xz); return (sin(a*6.283*22.+3.*jn(p*4.+vJi*30.))*.028 + jn(vec3(a*8.,p.y*17.,vJi*20.))*.09 + jn(p*22.)*.03)*js(.25,.45,r);',
    S: `float n = jf(jp*5.+vJi*70.); vec3 a = mix(vec3(.30,.275,.23), vec3(.56,.52,.44), n); a = mix(a, vec3(.45,.35,.37), js(.45,.9,vJi)*.4*js(.3,.7,jp.y+n*.4)); float in_ = mask; float at_ = atan(jp.z,jp.x)/6.283; float g = js(.3,1.,sin(at_*6.283*22.+3.*jn(jp*4.+vJi*30.))*-1.); a = mix(a, vec3(.24,.21,.15), g*.45); a = mix(a, vec3(.15,.16,.07), js(.42,.0,jp.y)*.65*js(.2,.6,n)); col = mix(a, vec3(.055,.045,.04), in_*.85); if (rnd > .5) col = mix(vec3(.30,.28,.26), vec3(.52,.49,.45), n); rough=.82; ao = mix(.4, 1., js(-.05,.4,jp.y)) * (1.-in_*.5); wet=.5;` },
  stitch: { params: { clearcoat: .3 }, S: 'col = mix(vec3(.34,.27,.16), vec3(.60,.51,.35), vJi)*(.75+.25*sin(jp.z*22.+jp.x*9.)); rough=.85; wet=.4;' },
  star: { H: 'vec2 w = jw(p*vec3(300.)); float mid = 1.; return js(.42,.12,w.x)*.0016 + jn(p*90.)*.001;', S: 'vec2 w = jw(jp*300.); col = mix(vec3(.42,.085,.035), vec3(.62,.21,.075), jf(jp*80.)); col = mix(col, vec3(.86,.62,.40), js(.36,.10,w.x)*.8); rough=.6; wet=.8; ao=.9;' },
  // strands: u.x across 0..1, u.y along 0..1; vJc.w = strand random
  weed0: { params: { side: THREE.DoubleSide, clearcoat: 1, clearcoatRoughness: .16 }, H: 'float m = abs(u.x-.5); return js(.10,.0,m)*.0016 + jf(vec3(u.x*9., u.y*26., rnd_()*30.))*.0015 + jn(vec3(u.x*46.,u.y*150.,3.))*.0002;', defs: 'float rnd_(){ return vJc.w; }',
    S: `float n = jf(vec3(ju.x*6., ju.y*16., rnd*40.)); vec3 a = mix(vec3(.050,.034,.008), vec3(.175,.120,.022), n); a = mix(a, vec3(.27,.20,.045), js(.36,.5,abs(ju.x-.5))*.6); a = mix(a, vec3(.03,.018,.006), js(.10,.02,abs(ju.x-.5))*.5); a = mix(a, vec3(.09,.13,.02), step(.72,rnd)*.7); vec2 w = jw(vec3(ju.x*9.,ju.y*60.,rnd*9.)); a = mix(a, vec3(.38,.32,.18), js(.24,.12,w.x)*js(.4,.7,n)*.6); col = a; rough=.42; wet=1.; ao = mix(.5,1.,js(.0,.12,ju.y)); float tr = pow(saturate(dot(normalize(vViewPosition), -normalize(vNormal))*.5+.5), 2.); if (ju.y > .97 - .05*jn(vec3(ju.x*8.,rnd*20.,1.))) discard; if (min(ju.x,1.-ju.x) < .06*js(.45,.8,jn(vec3(ju.y*30.,floor(ju.x*2.),rnd*30.)))) discard;`, },
  weed1: { params: { side: THREE.DoubleSide, clearcoat: 1, clearcoatRoughness: .12 }, defs: 'float rnd_(){ return vJc.w; }', H: 'return jf(vec3(u.x*7., u.y*20., rnd_()*30.))*.0012 + js(.03,.0,abs(jn(vec3(u.x*9.,u.y*24.,rnd_()*9.))-.5))*.0003;',
    S: `float n = jf(vec3(ju.x*5., ju.y*12., rnd*40.)); col = mix(vec3(.035,.105,.010), vec3(.175,.32,.035), n); col = mix(col, vec3(.36,.36,.10), js(.62,.85,jf(vec3(ju.x*3., ju.y*7., rnd*17.)))*.6); rough=.38; wet=1.; ao = mix(.5,1.,js(.0,.12,ju.y)); float e = min(ju.x,1.-ju.x); if (e < .16*js(.35,.75,jn(vec3(ju.y*18.,floor(ju.x*2.)*3.,rnd*30.)))) discard; if (js(.80,.82,jn(vec3(ju.x*7.,ju.y*22.,rnd*50.))) > .5) discard;` },
  bladder: { params: { clearcoat: 1, clearcoatRoughness: .1 }, H: 'return jn(p*5.)*.05;', S: 'col = mix(vec3(.11,.075,.014), vec3(.26,.18,.04), jf(jp*2.+vJi*20.)); rough=.35; wet=1.;' },
};
DEF.plate = { params: { side: THREE.DoubleSide }, defs: RUST + 'float chip(vec2 u, vec3 p){ return jf(vec3(u*46.,1.)); } float rustAt(vec2 u, vec3 p){ vec2 q = u-.5; float e = .15-abs(q.x), f = .075-abs(q.y); float edge = js(.016,.0,min(e,f)); vec2 h = vec2(abs(q.x)-.105, abs(q.y)-.0605); float hole = js(.020,.004,length(h)); float run = js(.010,.002,abs(h.x + .003*sin(q.y*120.)))*js(.0,.03,-(q.y-.06))*js(-.075,.03,q.y); return jf(vec3(u*38.,4.)) + (jf(vec3(u*260.,5.))-.5)*.16 + edge*.20 + hole*.30 + run*.22; }',
  H: 'float r = js(.645,.70,rustAt(u,p)); return -r*.00035 + r*jf(vec3(u*420.,2.))*.0008 + jn(vec3(u*60.,3.))*.0004+ jf(vec3(u*900.,8.))*.00006;',
  S: `vec2 q = ju - .5; float ru = rustAt(ju, jp), r = js(.645,.695,ru); vec3 sea = vec3(.055,.27,.33), cream = vec3(.74,.70,.57), ink = vec3(.055,.075,.17); float hz = q.y + .016*sin(q.x*21.+1.) ; vec3 bg = mix(cream, vec3(.80,.50,.24), js(.02,.075,q.y)*.55); float sun = js(.043,.0425,length(q-vec2(.012,.012))); bg = mix(bg, vec3(.86,.45,.13), sun*.35); bg = mix(bg, mix(sea, sea*1.5, jn(vec3(q*vec2(30.,240.),1.))), js(-.028,-.0295,hz)*.62); float rim = js(.0045,.004,min(.15-abs(q.x),.075-abs(q.y))); bg = mix(bg, ink, rim);
    col = mix(bg, ink, mask); float fade = jf(vec3(ju*22.,7.)); col = mix(col, vec3(dot(col,vec3(.33)))*1.15+.04, .18+.3*js(.4,.7,fade)); float bare = js(.60,.645,ru)*(1.-r) + js(.16,.34,cur)*js(.35,.6,jf(vec3(ju*170.,3.)))*.8; bare = clamp(bare,0.,1.); if (!gl_FrontFacing) { col = vec3(.42); bare = 1.; } vec3 mt = vec3(.52,.52,.50)*(.7+.5*jn(vec3(ju*500.,1.))); col = mix(col, mt, bare); metal = bare; rough = mix(.38, .42, bare); col = mix(col, rustc(vec3(ju*1.3,.2)), r); metal *= 1.-r; rough = mix(rough,.88,r); float dr = js(.5,.75,(1.-ao)*.9+jf(vec3(ju*60.,9.))*.45); col = mix(col, vec3(.13,.10,.055), dr*.5); wet = clamp(js(.30,.6,jf(jp*30.))+.2,0.,1.); wet *= 1.-r*.4;` };
export function junkMat(name, uniforms) {
  if (!cache.has(name)) cache.set(name, make({ ...DEF[name], key: name }));
  const m = cache.get(name); if (uniforms) for (const k in uniforms) m.userData.uniforms[k].value = uniforms[k];
  return m;
}

// Glass without a transmission pass (works in any render pipeline): one multiply pass for the tint that deepens at
// grazing angles, one additive pass for reflections.
export function glassMats(tint = new THREE.Color(.50, .72, .50)) {
  if (cache.has('glass')) return cache.get('glass');
  const absorb = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, toneMapped: false,
    uniforms: { tint: { value: tint }, ...noiseU() }, vertexShader: 'varying vec3 vn, vv, vp; void main(){ vp = position; vec4 m = modelViewMatrix * vec4(position,1.); vv = -m.xyz; vn = normalMatrix * normal; gl_Position = projectionMatrix * m; }',
    fragmentShader: `${NOISE} varying vec3 vn, vv, vp; uniform vec3 tint; void main(){ float c = abs(dot(normalize(vn), normalize(vv))); float path = .34 / max(c, .10) + js(.075,.10,vp.z*-1.)*0.; float scum = js(.52,.78,jf(vp*42.+2.))*.30 + js(.66,.72,jn(vec3(vp.x*300.,vp.y*300.,vp.z*24.)))*.05; vec3 t = pow(tint, vec3(path)); t *= 1. - scum*vec3(.55,.5,.72); gl_FragColor = vec4(t, 1.); }` });
  const shine = new THREE.MeshPhysicalMaterial({ color: 0x000000, roughness: .05, metalness: 0, ior: 1.52, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, side: THREE.FrontSide, fog: false });
  shine.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, noiseU());
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vJp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvJp = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vJp;\n${NOISE}`)
      .replace('#include <roughnessmap_fragment>', 'float sm = js(.50,.80,jf(vJp*42.+2.)); float roughnessFactor = .05 + sm*.35; diffuseColor.rgb = vec3(.16,.17,.13)*sm*.55;')
      .replace('#include <normal_fragment_maps>', '{ vec3 q = vJp*46.; normal = normalize(normal + .045*(vec3(jn(q),jn(q+9.),jn(q+17.))-.5)); }');
  };
  shine.customProgramCacheKey = () => 'junk-glass'; for (const m of [absorb, shine]) m.userData.shared = true;
  const r = [absorb, shine]; cache.set('glass', r); return r;
}
export function dropMat() {
  if (cache.has('drop')) return cache.get('drop');
  const m = new THREE.MeshPhysicalMaterial({ color: 0x0a1216, roughness: .02, clearcoat: 1, clearcoatRoughness: .02, ior: 1.33, transparent: true, opacity: .34, depthWrite: false }); // body of a droplet; the highlight does the work
  m.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', 'float rim = pow(1. - saturate(dot(normalize(normal), normalize(vViewPosition))), 2.); diffuseColor.a = clamp(.03 + .34*rim + dot(totalSpecular + clearcoatSpecularDirect + clearcoatSpecularIndirect, vec3(.33))*.8, 0., 1.);\n#include <opaque_fragment>'); };
  m.customProgramCacheKey = () => 'junk-drop'; m.userData.shared = true; cache.set('drop', m); return m;
}
