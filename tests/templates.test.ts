import { describe, expect, it } from "vitest";
import { TEMPLATE_CATALOG } from "@/engine/templates/catalog";
import { FunnelDefinitionSchema } from "@/engine/types";
import { initialState, runFunnel } from "@/engine/interpreter";

describe("Industry template catalog", () => {
  it("validates every template pack and runs its start step cleanly", () => {
    expect(TEMPLATE_CATALOG.length).toBeGreaterThanOrEqual(6);

    for (const pack of TEMPLATE_CATALOG) {
      const def = FunnelDefinitionSchema.parse(pack.definition);
      const start = runFunnel(def, initialState(def), { type: "start" }, {
        name: "Asha",
        config: pack.defaultConfig,
      });

      expect(start.state.status).toBe("active");
      expect(start.actions.some((a) => a.type === "send_text")).toBe(true);

      for (const action of start.actions) {
        if (action.type === "send_text" && action.buttons) {
          expect(action.buttons.length).toBeLessThanOrEqual(3);
          for (const b of action.buttons) {
            expect(b.title.length).toBeLessThanOrEqual(20);
          }
        }
      }
    }
  });
});
