import * as THREE from 'three'

/** Draws the scene small, then prints it in four inks plus one red with an ordered dot pattern. */
export class DitherPass {
  private readonly target = new THREE.WebGLRenderTarget(1, 1, {
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
  })
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private readonly material = new THREE.ShaderMaterial({
    uniforms: { image: { value: this.target.texture }, size: { value: new THREE.Vector2() } },
    vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: /* glsl */ `
      uniform sampler2D image;
      uniform vec2 size;
      varying vec2 at;
      float bayer2(vec2 p) { p = floor(p); return fract(p.x * 0.5 + p.y * p.y * 0.75); }
      float bayer4(vec2 p) { return bayer2(p * 0.5) * 0.25 + bayer2(p); }
      vec3 ink(float level) {
        if (level < 0.5) return vec3(0.043, 0.043, 0.047);
        if (level < 1.5) return vec3(0.225, 0.22, 0.21);
        if (level < 2.5) return vec3(0.55, 0.54, 0.5);
        return vec3(0.925, 0.905, 0.85);
      }
      void main() {
        vec3 c = texture2D(image, at).rgb;
        float dots = bayer4(at * size) + 0.03;
        float redness = c.r - max(c.g, c.b);
        if (redness > 0.12) {
          vec3 dark = vec3(0.36, 0.08, 0.1);
          gl_FragColor = vec4(c.r > dots * 0.9 ? vec3(0.96, 0.25, 0.32) : dark, 1.0);
          return;
        }
        float light = dot(c, vec3(0.3, 0.59, 0.11));
        gl_FragColor = vec4(ink(floor(light * 3.0 + dots)), 1.0);
      }`,
  })
  private readonly quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material)

  constructor(private readonly renderer: THREE.WebGLRenderer) {
    this.quad.frustumCulled = false
  }

  resize(width: number, height: number): void {
    const dot = 2
    this.target.setSize(Math.ceil(width / dot), Math.ceil(height / dot))
    this.material.uniforms.size.value.set(this.target.width, this.target.height)
  }

  render(scene: THREE.Scene, camera: THREE.Camera): void {
    this.renderer.setRenderTarget(this.target)
    this.renderer.render(scene, camera)
    this.renderer.setRenderTarget(null)
    this.renderer.render(this.quad, this.camera)
  }
}
