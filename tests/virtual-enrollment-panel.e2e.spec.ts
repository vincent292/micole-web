import { test, expect } from "@playwright/test";

test.use({ reducedMotion: "reduce" });

const ARTIFACT_DIR =
  process.env.PLAYWRIGHT_SCREENSHOT_DIR || "test-results";

test("Panel de Secretaría y buscador institucional — estados y acciones preservadas (1440px)", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/app/enrollment");

  await expect(
    page
      .locator(".registration-workspace")
      .getByRole("heading", { name: "Inscripciones 2027", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Inscribir estudiante" }),
  ).toBeVisible();

  // Screenshot 1440px — main panel
  await page.screenshot({
    path: `${ARTIFACT_DIR}/inscripciones-etapa2-1440-panel.png`,
    fullPage: true,
  });

  // Secondary actions menu preserves import, bulk re-enrollment, QR download, campaign setup
  await page.getByRole("button", { name: "Más operaciones" }).click();
  await expect(
    page.getByRole("menuitem", { name: "Importar Excel o PDF" }),
  ).toBeVisible();
  await expect(
    page.getByRole("menuitem", { name: "Preparar reinscripciones del aula" }),
  ).toBeVisible();
  await expect(
    page.getByRole("menuitem", { name: "Descargar fichas QR" }),
  ).toBeVisible();
  await expect(
    page.getByRole("menuitem", { name: "Configurar campaña" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");

  // 1. Homónimos state (Gabriel López Demo x2)
  await page.getByRole("button", { name: "Homónimos", exact: true }).click();
  await expect(
    page.getByText(/Homónimos detectados|Coincidencias que requieren revisión/),
  ).toBeVisible();
  await expect(page.getByText("5.º Primaria Blanco")).toBeVisible();
  await expect(page.getByText("6.º Primaria Blanco")).toBeVisible();
  await expect(page.getByText("RUDE ••••0101")).toBeVisible();
  await expect(page.getByText("RUDE ••••0102")).toBeVisible();

  // Screenshot 1440px — homonyms search state
  await page.screenshot({
    path: `${ARTIFACT_DIR}/inscripciones-etapa2-1440-homonimos.png`,
    fullPage: false,
  });

  // Confirming homonym unlocks actions
  const firstConfirm = page
    .locator(".enrollment-candidate-card")
    .first()
    .getByRole("radio");
  await firstConfirm.check();
  await expect(
    page
      .locator(".enrollment-candidate-card")
      .first()
      .getByRole("button", { name: "Reinscribir presencialmente" }),
  ).toBeEnabled();

  // 2. Solicitud pendiente (draft)
  await page.getByRole("button", { name: "Pendiente", exact: true }).click();
  await expect(
    page.locator(".enrollment-candidate-card").getByText("Camila Soto Demo"),
  ).toBeVisible();
  await expect(
    page
      .locator(".enrollment-candidate-card")
      .getByRole("button", { name: "Continuar ficha" }),
  ).toBeVisible();

  // 3. Inscripción confirmada
  await page.getByRole("button", { name: "Confirmada", exact: true }).click();
  await expect(
    page.locator(".enrollment-candidate-card").getByText("Sofía Morales Demo"),
  ).toBeVisible();
  await expect(
    page
      .locator(".enrollment-candidate-card")
      .getByRole("button", { name: "Ver constancia" }),
  ).toBeVisible();

  // 4. Sin resultados -> offers direct creation
  await page
    .getByRole("button", { name: "Sin resultados", exact: true })
    .click();
  await expect(
    page.getByText("Sin coincidencias para «Valeria Nuevo Demo»"),
  ).toBeVisible();

  // Open QR modal from existing table row
  const luciaRow = page
    .locator(".enrollment-desktop-table tr")
    .filter({ hasText: "Lucía Flores Demo" });
  await luciaRow.getByRole("button", { name: "Generar QR" }).click();
  await expect(
    page.getByRole("dialog").getByText("QR individual de inscripción"),
  ).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "Cerrar" }).first().click();

  expect(errors).toEqual([]);
});

test("Validación responsive sin scroll horizontal en 320, 390, 440, 768, 1024 y 1440 px", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  const viewports = [
    { width: 1440, height: 900, mobileCards: false },
    { width: 1024, height: 768, mobileCards: false },
    { width: 768, height: 1024, mobileCards: false },
    { width: 440, height: 956, mobileCards: true },
    { width: 390, height: 844, mobileCards: true },
    { width: 320, height: 720, mobileCards: true },
  ];

  for (const vp of viewports) {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.goto("/app/enrollment");
    await expect(
      page
        .locator(".registration-workspace")
        .getByRole("heading", { name: "Inscripciones 2027", exact: true }),
    ).toBeVisible();

    // Check zero horizontal overflow on initial view
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(overflow, `Horizontal overflow at ${vp.width}px`).toBe(false);

    if (vp.mobileCards) {
      await expect(page.locator(".enrollment-mobile-cards")).toBeVisible();
      await expect(page.locator(".enrollment-desktop-table")).toBeHidden();
      // Check action buttons are visible and >= 44px tall
      const firstActionBox = await page
        .locator(".enrollment-mobile-cards .enrollment-card-actions .btn")
        .first()
        .boundingBox();
      expect(firstActionBox?.height ?? 0).toBeGreaterThanOrEqual(44);
    } else {
      await expect(page.locator(".enrollment-desktop-table")).toBeVisible();
    }

    if (vp.width === 440) {
      await page.screenshot({
        path: `${ARTIFACT_DIR}/inscripciones-etapa2-440-panel.png`,
        fullPage: true,
      });

      // Also test homonyms search at 440px and ensure zero horizontal overflow
      await page.getByRole("button", { name: "Homónimos", exact: true }).click();
      await expect(
        page.getByText(/Homónimos detectados|Coincidencias que requieren revisión/),
      ).toBeVisible();
      const overflowAfterSearch = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      );
      expect(overflowAfterSearch, "Horizontal overflow at 440px after search").toBe(
        false,
      );
      await page.screenshot({
        path: `${ARTIFACT_DIR}/inscripciones-etapa2-440-homonimos.png`,
        fullPage: true,
      });
    }
  }

  expect(errors).toEqual([]);
});
