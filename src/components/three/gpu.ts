// Decides whether this browser can draw the 3D scenes smoothly (ADR 018).
// A browser without a graphics card still offers WebGL, drawn by the CPU
// (SwiftShader, llvmpipe…). There the scenes block the page for seconds, so
// those visitors get the static images instead, like phones do.

const SOFTWARE_RENDERER = /swiftshader|llvmpipe|softpipe|software|basic render|microsoft basic|mesa offscreen/i;

export function hasHardwareWebGL(): boolean {
  try {
    const canvas = document.createElement("canvas");
    // The browser itself refuses this when it would fall back to the CPU.
    const options: WebGLContextAttributes = { failIfMajorPerformanceCaveat: true };
    const gl = (canvas.getContext("webgl2", options) ?? canvas.getContext("webgl", options)) as
      | WebGLRenderingContext
      | null;
    if (!gl) return false;

    // Some software renderers do not report the caveat: check the name too.
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    const renderer = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? "");
    gl.getExtension("WEBGL_lose_context")?.loseContext(); // free the test context
    return !SOFTWARE_RENDERER.test(renderer);
  } catch {
    return false;
  }
}
