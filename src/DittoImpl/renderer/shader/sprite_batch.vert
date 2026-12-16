attribute vec4 aM0;
attribute vec4 aM1;
attribute vec4 aM2;
attribute vec4 aM3;
attribute vec4 aClip;
attribute vec4 aTexScale;
attribute vec4 aOutline;
attribute vec4 aParams;
attribute vec4 aMixFlip;

varying vec2 vUv;
varying vec4 vClip;
varying vec4 vTexScale;
varying vec4 vOutline;
varying vec4 vParams;
varying vec3 vMixColor;

void main() {
  vUv.x = 0.5 + aMixFlip.w * (uv.x - 0.5);
  vUv.y = uv.y;
  vClip = aClip;
  vTexScale = aTexScale;
  vOutline = aOutline;
  vParams = aParams;
  vMixColor = aMixFlip.rgb;
  vec4 p = vec4(position, 1.0);
  vec4 local = aM0 * p.x + aM1 * p.y + aM2 * p.z + aM3 * p.w;
  gl_Position = projectionMatrix * modelViewMatrix * local;
}
