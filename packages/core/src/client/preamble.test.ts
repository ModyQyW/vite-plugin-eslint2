import { describe, expect, it } from "vitest";
import { RUNTIME_CLIENT_RUNTIME_PATH } from "../constants";
import { composePreambleCode } from "./preamble";

describe("composePreambleCode", () => {
  it("imports the runtime module and passes the overlay config", () => {
    const code = composePreambleCode({ overlayConfig: true });
    expect(code).toContain(
      `import { inject } from "${RUNTIME_CLIENT_RUNTIME_PATH}"`,
    );
    expect(code).toContain("inject({ overlayConfig: true })");
  });

  it("escapes `<` so a theme value cannot close the script element", () => {
    const code = composePreambleCode({
      overlayConfig: {
        theme: {
          "--vite-plugin-eslint2-bg": "</script><script>alert(1)</script>",
        },
      },
    });
    expect(code).not.toContain("</script>");
    expect(code).toContain("\\u003c/script>");
  });

  it("prefixes the runtime import with non-root base paths", () => {
    expect(
      composePreambleCode({ base: "/sub/", overlayConfig: true }),
    ).toContain(`import { inject } from "/sub${RUNTIME_CLIENT_RUNTIME_PATH}"`);
    expect(
      composePreambleCode({ base: "/sub", overlayConfig: true }),
    ).toContain(`import { inject } from "/sub${RUNTIME_CLIENT_RUNTIME_PATH}"`);
    expect(composePreambleCode({ base: "/", overlayConfig: true })).toContain(
      `import { inject } from "${RUNTIME_CLIENT_RUNTIME_PATH}"`,
    );
    expect(composePreambleCode({ base: "./", overlayConfig: true })).toContain(
      `import { inject } from "${RUNTIME_CLIENT_RUNTIME_PATH}"`,
    );
  });
});
