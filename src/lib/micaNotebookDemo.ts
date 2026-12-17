import type { NotebookDraft, NotebookKind } from "../../supabase/functions/_shared/mica-notebook";

export const notebookDemoTitle = "Fracciones en recetas";
export const notebookDemoSource = {
  title: "Guía de ejemplo · Fracciones en recetas",
  text: "Dos fracciones son equivalentes cuando representan la misma parte de un entero. Al multiplicar el numerador y el denominador por el mismo número distinto de cero, se conserva su valor. En una receta, 1/2 taza equivale a 2/4 y 4/8 de taza. Para comparar 3/4 y 5/8 de taza, expresamos 3/4 como 6/8, por tanto 3/4 es mayor.",
};

const examples: Record<NotebookKind, string[][]> = {
  lesson: [
    ["Objetivo", "Reconocer y justificar fracciones equivalentes usando medidas de cocina."],
    ["Inicio · 8 min", "Presenta dos recipientes del mismo tamaño. Pregunta si media taza contiene lo mismo que dos cuartos de taza."],
    ["Desarrollo · 25 min", "Dibuja barras divididas en 2, 4 y 8 partes. Marca 1/2, 2/4 y 4/8. Luego compara 3/4 y 5/8 usando el mismo denominador."],
    ["Cierre · 7 min", "Cada estudiante escribe una fracción equivalente a 3/4 y explica por qué representa la misma cantidad."],
  ],
  exam: [
    ["Media taza", "Escribe una fracción con denominador 4 equivalente a 1/2.", "2/4. Da 2 puntos por la respuesta y 2 por explicar que ambos términos se multiplican por 2."],
    ["Medidas con octavos", "Convierte 1/2 a una fracción con denominador 8.", "4/8. Da 2 puntos por el resultado y 2 por justificar el factor 4."],
    ["Compara dos recetas", "¿Qué receta usa más azúcar, la de 3/4 de taza o la de 5/8? Explica.", "3/4. Da 2 puntos por convertir a 6/8 y 2 por comparar 6/8 > 5/8."],
    ["Encuentra el error", "Una persona afirma que 1/2 = 1/4 porque solo cambió el denominador. Corrige su explicación.", "La igualdad es falsa. Da 2 puntos por detectar el error y 2 por indicar que deben cambiar ambos términos por el mismo factor."],
    ["Dibuja una equivalencia", "Dibuja dos barras iguales. Representa 1/2 en una y 4/8 en la otra.", "Da 2 puntos por dividir ambas barras correctamente y 2 por sombrear áreas equivalentes."],
  ],
  slides: [
    ["Fracciones en recetas", "¿Media taza y dos cuartos de taza contienen lo mismo?"],
    ["El entero importa", "Compara cantidades que usan tazas del mismo tamaño. El denominador indica en cuántas partes iguales se divide la taza."],
    ["La misma cantidad", "1/2 = 2/4 = 4/8. Cada medida representa media taza."],
    ["Fracciones equivalentes", "Multiplica el numerador y el denominador por el mismo número distinto de cero."],
    ["Dos recetas, una comparación", "3/4 = 6/8. Como 6/8 es mayor que 5/8, la primera receta necesita más azúcar."],
    ["Ahora te toca", "Dibuja dos barras iguales. Marca 3/4 en una y una fracción equivalente en la otra. Explica tu elección."],
  ],
};

export function notebookDemo(kind: NotebookKind): NotebookDraft {
  return {
    title: kind === "exam" ? "Prueba · Fracciones en recetas" : notebookDemoTitle,
    sections: examples[kind].map(([title, body, answer]) => ({ title, body, answer, sourceIds: ["demo"] })),
  };
}
