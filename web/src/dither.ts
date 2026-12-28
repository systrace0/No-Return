import * as THREE from 'three'

/** Renders the city at full detail, grades it, then lays an ordered dot pattern over the picture. */
export class DitherPass {
  private readonly target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 })
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private readonly material = new THREE.ShaderMaterial({
    uniforms: { image: { value: this.target.texture }, dot: { value: 2 }, strength: { value: 0.5 } },
    vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: /* glsl */ `
      uniform sampler2D image;
      uniform float dot;
      uniform float strength;
      varying vec2 at;
      float bayer2(vec2 p) { p = floor(p); return fract(p.x * 0.5 + p.y * p.y * 0.75); }
      float bayer4(vec2 p) { return bayer2(p * 0.5) * 0.25 + bayer2(p); }
      vec3 film(vec3 c) { return clamp((c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14), 0.0, 1.0); }
      void main() {
        vec3 c = pow(film(texture2D(image, at).rgb), vec3(1.0 / 2.2));
        float light = c.r * 0.3 + c.g * 0.59 + c.b * 0.11;
        bool signal = c.r - max(c.g, c.b) > 0.42;
        // Hold colour back so the red signals stay the only strong hue.
        vec3 calm = signal ? vec3(0.96, 0.25, 0.32) : mix(vec3(light) * vec3(1.0, 0.985, 0.95), c, 0.4);
        float steps = 5.0;
        float level = floor(light * steps + bayer4(gl_FragCoord.xy / dot) + 0.03) / steps;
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
    this.material.uniforms.dot.value = Math.max(1, Math.round(1.5 * this.renderer.getPixelRatio()))
  }

  render(scene: THREE.Scene, camera: THREE.Camera): void {
    this.renderer.setRenderTarget(this.target)
    this.renderer.render(scene, camera)
    this.renderer.setRenderTarget(null)
    this.renderer.render(this.quad, this.camera)
  }
}
