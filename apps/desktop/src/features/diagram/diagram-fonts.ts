/** A canvas does not wait for a font: load the ones the diagram uses before drawing. */
export async function loadDiagramFonts(): Promise<void> {
  await Promise.all([
    document.fonts.load('12px "Inter Variable"'),
    document.fonts.load('600 13px "Inter Variable"'),
    document.fonts.load('11px "JetBrains Mono Variable"'),
  ]);
}
