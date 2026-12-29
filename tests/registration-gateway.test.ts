import { describe, expect, it } from "vitest";
import {
  createDemoRegistrationWorkspace,
  createSedeBFixtureGateway,
  domainErrorMessage,
  normalizeDocumentId,
  SEDE_B_CAMPAIGN_ID,
  SEDE_B_SCHOOL_ID,
} from "../src/lib/registrationGateway";

describe("RegistrationGateway.search (Sede B fixtures)", () => {
  const gateway = createSedeBFixtureGateway({ delayMs: 0 });
  const scope = {
    schoolId: SEDE_B_SCHOOL_ID,
    campaignId: SEDE_B_CAMPAIGN_ID,
  };

  it("devuelve needs_review con dos homónimos Gabriel López Demo y documentos enmascarados", async () => {
    const res = await gateway.search({
      ...scope,
      by: "name",
      query: "Gabriel López Demo",
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.data.kind).toBe("needs_review");
    expect(res.data.candidates).toHaveLength(2);
    expect(res.data.candidates.map((c) => c.classroomName)).toEqual([
      "5.º Primaria Blanco",
      "6.º Primaria Blanco",
    ]);
    expect(res.data.candidates.map((c) => c.rudeMasked)).toEqual([
      "••••0101",
      "••••0102",
    ]);
  });

  it("conserva ceros iniciales al buscar por RUDE y CI", async () => {
    expect(normalizeDocumentId("000-8073-0101")).toBe("000-8073-0101");
    const byRude = await gateway.search({
      ...scope,
      by: "rude",
      query: "00080730101",
    });
    expect(byRude.ok).toBe(true);
    if (byRude.ok) {
      expect(byRude.data.kind).toBe("results");
      expect(byRude.data.candidates[0]?.displayName).toBe("Gabriel López Demo");
      expect(byRude.data.candidates[0]?.classroomName).toBe(
        "5.º Primaria Blanco",
      );
    }

    const byCi = await gateway.search({
      ...scope,
      by: "ci",
      query: "009841020",
    });
    expect(byCi.ok).toBe(true);
    if (byCi.ok) {
      expect(byCi.data.kind).toBe("results");
      expect(byCi.data.candidates[0]?.classroomName).toBe(
        "6.º Primaria Blanco",
      );
    }
  });

  it("distingue solicitud pendiente (draft y payment_pending) e inscripción confirmada", async () => {
    const draft = await gateway.search({
      ...scope,
      by: "name",
      query: "Camila Soto Demo",
    });
    expect(draft.ok && draft.data.candidates[0]?.application?.status).toBe(
      "draft",
    );

    const paymentPending = await gateway.search({
      ...scope,
      by: "name",
      query: "Mateo Vargas Demo",
    });
    expect(
      paymentPending.ok &&
        paymentPending.data.candidates[0]?.application?.status,
    ).toBe("payment_pending");

    const confirmed = await gateway.search({
      ...scope,
      by: "name",
      query: "Sofía Morales Demo",
    });
    expect(
      confirmed.ok && confirmed.data.candidates[0]?.application?.status,
    ).toBe("confirmed");
  });

  it("devuelve kind none cuando no hay coincidencias y errores de dominio estables", async () => {
    const none = await gateway.search({
      ...scope,
      by: "name",
      query: "Estudiante Inexistente",
    });
    expect(none).toEqual({
      ok: true,
      data: { kind: "none", candidates: [] },
    });

    const empty = await gateway.search({ ...scope, by: "name", query: "   " });
    expect(empty.ok).toBe(false);
    if (!empty.ok) expect(empty.error.code).toBe("VALIDATION");

    const net = await gateway.search({
      ...scope,
      by: "name",
      query: "__error_red__",
    });
    expect(net.ok).toBe(false);
    if (!net.ok) {
      expect(net.error.code).toBe("NETWORK_ERROR");
      expect(domainErrorMessage(net.error)).toContain("conectar");
    }
  });

  it("prepara un workspace de demostración Sede B coherente con los contratos existentes", () => {
    const ws = createDemoRegistrationWorkspace(SEDE_B_SCHOOL_ID);
    expect(ws.campaigns).toHaveLength(1);
    expect(ws.campaigns[0]?.year).toBe(2027);
    expect(ws.applications.map((a) => a.status)).toContain("confirmed");
    expect(ws.applications.map((a) => a.status)).toContain("payment_pending");
    expect(ws.applications.map((a) => a.status)).toContain("draft");
  });
});
