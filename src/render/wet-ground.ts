/**
 * Pieces of the shader of the ground that only exist when it rains. The water reflects the colour
 * of the sky, more at a shallow angle; nothing is drawn twice. They use the values that the shader
 * in track-view.ts already has: `road`, `tracks`, `fine` and `vGround`.
 */

/** After the colour of the ground: where the water is, and darker earth. */
export const WET_COLOR = /* glsl */ `
  float hollow = texture2D(speckle, vGround.yx / 210.0).r * 0.75 + tracks * 0.3 + fine * 0.06;
  float puddle = smoothstep(0.7, 0.84, hollow) * road;
  float damp = mix(0.35, 1.0, road);
  puddle *= smoothstep(0.45, 1.0, wetness);
  diffuseColor.rgb *= mix(1.0, mix(1.0, 0.56, damp) * mix(1.0, 0.7, puddle), wetness);`;

export const WET_ROUGHNESS = /* glsl */ `
  roughnessFactor = mix(0.95, mix(mix(0.95, 0.6, damp), 0.16, puddle), wetness);`;

/** Before the final colour. The surface of a puddle is flat, whatever the ground below. */
export const WET_REFLECTION = /* glsl */ `
  vec3 toEye = normalize(vViewPosition);
  vec3 level = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
  float facing = clamp(dot(normalize(mix(normal, level, puddle)), toEye), 0.0, 1.0);
  float shallow = pow(1.0 - facing, 4.0);
  float mirror = mix(damp * 0.32 * shallow, 0.1 + 0.8 * shallow, puddle);
  outgoingLight = mix(outgoingLight, sky, mirror * wetness);`;
