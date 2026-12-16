uniform sampler2D tex;

varying vec2 vUv;
varying vec4 vClip;
varying vec4 vTexScale;
varying vec4 vOutline;
varying vec4 vParams;
varying vec3 vMixColor;

const vec3 GRAY_WEIGHT = vec3(0.299, 0.587, 0.114);
const float gamma = 2.2;

vec3 gamma_correct(vec3 color) {
  return pow(color, vec3(1.0 / gamma));
}

vec3 to_gray(vec3 color, float strength) {
  float gray = dot(color, GRAY_WEIGHT);
  return mix(color, vec3(gray), strength);
}

vec4 bgfg(vec3 c0, float a0, vec3 c1, float a1) {
  if (a0 <= 0.0)
    return vec4(c1, a1);
  if (a1 <= 0.0)
    return vec4(c0, a0);
  vec4 ret = vec4(0, 0, 0, 0);
  ret.a = a0 * (1.0 - a1) + a1;
  ret.rgb = (c0 * a0 * (1.0 - a1) + c1 * a1) / ret.a;
  return ret;
}

vec4 apply(vec4 color) {
  if (vParams.y > 0.0)
    color.rgb = to_gray(color.rgb, vParams.y);
  if (vParams.w > 0.0)
    color.rgb = mix(color.rgb, gamma_correct(vMixColor), vParams.w);
  color.a *= vParams.z;
  return color;
}

float getBlackRatio(vec4 rgba) {
  float luminance = 0.299 * rgba.r + 0.587 * rgba.g + 0.114 * rgba.b;
  return (1.0 - luminance) * rgba.a;
}

void main() {
  float x = vClip.x;
  float y = vClip.y;
  float w = vClip.z;
  float h = vClip.w;

  float tw = vTexScale.x;
  float th = vTexScale.y;
  float tsw = vTexScale.z;
  float tsh = vTexScale.w;

  /** 原图像素宽 */
  float ow = tw / tsw;
  /** 原图像素高 */
  float oh = th / tsh;

  float uv_x = vUv.x * w / ow + x / ow;
  float uv_y = 1.0 + vUv.y * h / oh - (y + h) / oh;
  vec2 uv = vec2(uv_x, uv_y);

  vec4 color = texture2D(tex, uv);
  color.rgb = gamma_correct(color.rgb);

  float outlineWidth = vParams.x;
  float outlineAlpha = vOutline.a;
  vec3 outlineColor = vOutline.rgb;

  if (outlineWidth <= 0.0) {
    gl_FragColor = apply(color);
    return;
  }

  /** 检查中心与四周颜色 */
  float outline = 0.0;
  vec2 texel = vec2(outlineWidth) / vec2(textureSize(tex, 0));
  float center = color.a;

  vec2 coord_up = uv + vec2(0, -texel.y);
  vec2 coord_down = uv + vec2(0, texel.y);
  vec2 coord_left = uv + vec2(-texel.x, 0);
  vec2 coord_right = uv + vec2(texel.x, 0);

  float up = texture2D(tex, coord_up).a;
  float down = texture2D(tex, coord_down).a;
  float left = texture2D(tex, coord_left).a;
  float right = texture2D(tex, coord_right).a;

  float topUv = 1.0 - (y + h) / oh;
  float bottomUv = 1.0 - y / oh;
  if (coord_up.y < topUv) up = 0.0;
  if (coord_down.y > bottomUv) down = 0.0;
  if (coord_left.x < x / ow) left = 0.0;
  if (coord_right.x > (x + w) / ow) right = 0.0;

  outline = max(max(abs(center - up), abs(center - down)), max(abs(center - left), abs(center - right)));

  if (outline > 0.5 && center < 0.5) {
    // 描边
    if (outlineAlpha > 0.0)
      color = vec4(gamma_correct(outlineColor), outlineAlpha);
    color.a *= vParams.z;
    gl_FragColor = color;
  } else if (outline > 0.5 && center >= 0.5) {
    // 内边缘去毛刺（deburr 常量与原 OutlineMaterial 默认值一致）
    float blackRatio = getBlackRatio(color);
    if (blackRatio > 0.75)
      color.a *= smoothstep(0.95, 0.75, (blackRatio - 0.75) / 0.25);
    if (outlineAlpha > 0.0)
      color = bgfg(gamma_correct(outlineColor), outlineAlpha, color.rgb, color.a);
    gl_FragColor = apply(color);
  } else {
    gl_FragColor = apply(color);
  }
}
