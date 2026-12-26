// Bits of shader shared by the sky, sea, land and bridge.
export const NOISE = `
float h21(vec2 p){p=fract(p*vec2(123.34,345.45));p+=dot(p,p+34.345);return fract(p.x*p.y);}
float vn(vec2 x){vec2 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+1.),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*vn(p);p=mat2(1.6,1.2,-1.2,1.6)*p+7.3;a*=.5;}return s;}
`;
// Needs: uniform vec3 sun,hz,top,sc,warm; uniform float night;
export const SKY = `
vec3 skyBase(vec3 v){float e=max(v.y,0.),s=max(dot(v,sun),0.);vec3 c=mix(hz,top,1.-exp(-e*3.4));
c=mix(c,warm,exp(-e*7.)*pow(s,2.5)*.75*(1.-night));return c+sc*(pow(s,7.)*.13+pow(s,90.)*.35)*(1.-.75*night);}
`;
