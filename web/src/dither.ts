import * as THREE from 'three'

/** Contact shadow reach in world units: fine detail such as sills, then whole street corners. */
const NEAR_REACH = 0.05
const FAR_REACH = 0.28

/** Renders the city at full detail, grades it, then lays an ordered dot pattern over the picture. */
export class DitherPass {
  private readonly target = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType,
    samples: 4,
    depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType),
  })
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private readonly material = new THREE.ShaderMaterial({
    uniforms: {
      depth: { value: this.target.depthTexture },
      lens: { value: new THREE.Matrix4() },
      unlens: { value: new THREE.Matrix4() },
      image: { value: this.target.texture }, dotSize: { value: 2 }, strength: { value: 0.42 },
    },
    vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: /* glsl */ `
      uniform sampler2D image;
      uniform float dotSize;
      uniform float strength;
      uniform sampler2D depth;
      uniform mat4 lens;
      uniform mat4 unlens;
      varying vec2 at;
      float bayer2(vec2 p) { p = floor(p); return fract(p.x * 0.5 + p.y * p.y * 0.75); }
      float bayer4(vec2 p) { return bayer2(p * 0.5) * 0.25 + bayer2(p); }
      vec3 film(vec3 c) { return clamp((c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14), 0.0, 1.0); }
      vec3 place(vec2 uv) {
        vec4 p = unlens * vec4(vec3(uv, texture2D(depth, uv).r) * 2.0 - 1.0, 1.0);
        return p.xyz / p.w;
      }
      // Darkens creases: counts how much nearby surface rises above this one.
      float openness() {
        vec3 p = place(at);
        if (p.z < -70.0) return 1.0;
        vec3 n = normalize(cross(dFdx(p), dFdy(p)));
        float spin = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715)))) * 6.2832;
        float shade = 0.0;
        for (int i = 0; i < 20; i++) {
          float f = (float(i) + 0.5) / 20.0;
          float reach = i % 2 == 0 ? ${NEAR_REACH} : ${FAR_REACH};
          float turn = spin + float(i) * 2.39996;
          vec2 step = vec2(cos(turn) * lens[0][0], sin(turn) * lens[1][1]) * reach * f / (-2.0 * p.z);
          vec3 away = place(at + step) - p;
          float far = length(away);
          shade += max(0.0, dot(n, away) / max(far, 0.0001) - 0.12) * smoothstep(reach * 1.6, reach * 0.4, far);
        }
        return clamp(1.0 - shade / 20.0 * 2.6, 0.12, 1.0);
      }
      void main() {
        vec3 c = pow(film(texture2D(image, at).rgb * openness()), vec3(1.0 / 2.2));
        float light = c.r * 0.3 + c.g * 0.59 + c.b * 0.11;
        bool signal = c.r - max(c.g, c.b) > 0.42;
        // Hold colour back so the red signals stay the only strong hue.
        vec3 calm = signal ? vec3(0.96, 0.25, 0.32) : mix(vec3(light) * vec3(1.0, 0.985, 0.95), c, 0.4);
        float steps = 5.0;
        float level = floor(light * steps + bayer4(gl_FragCoord.xy / dotSize) + 0.03) / steps;
        vec3 dotted = signal ? calm : calm * (level / max(light, 0.02));
        gl_FragColor = vec4(mix(calm, dotted, strength) + vec3(0.03, 0.03, 0.034), 1.0);
      }`,
  })
  private readonly quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material)

  constructor(private readonly renderer: THREE.WebGLRenderer) {
    this.quad.frustumCulled = false
  }

  resize(): void {
    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2())
    this.target.setSize(size.x, size.y)
    this.material.uniforms.dotSize.value = Math.max(1, Math.round(1.5 * this.renderer.getPixelRatio()))
  }

  render(scene: THREE.Scene, camera: THREE.Camera): void {
    this.material.uniforms.lens.value.copy(camera.projectionMatrix)
    this.material.uniforms.unlens.value.copy(camera.projectionMatrixInverse)
    this.renderer.setRenderTarget(this.target)
    this.renderer.render(scene, camera)
    this.renderer.setRenderTarget(null)
    this.renderer.render(this.quad, this.camera)
  }
}
