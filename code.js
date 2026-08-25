// PixelPanda — AI Image Tools (Figma plugin main thread).
// Exports the selection as PNG, hands it to the UI for the API call,
// then places the processed result next to the original.

figma.showUI(__html__, { width: 300, height: 380, themeColors: true });

async function currentSelectionInfo() {
  const sel = figma.currentPage.selection;
  if (sel.length !== 1) return { ok: false, reason: 'Select exactly one layer.' };
  const node = sel[0];
  if (!('exportAsync' in node)) return { ok: false, reason: 'This layer cannot be exported.' };
  return { ok: true, name: node.name };
}

figma.ui.onmessage = async (msg) => {
  if (msg.type === 'get-key') {
    const key = (await figma.clientStorage.getAsync('apiKey')) || '';
    figma.ui.postMessage({ type: 'key', key });
  } else if (msg.type === 'save-key') {
    await figma.clientStorage.setAsync('apiKey', msg.key);
  } else if (msg.type === 'check-selection') {
    figma.ui.postMessage({ type: 'selection', info: await currentSelectionInfo() });
  } else if (msg.type === 'export-selection') {
    const info = await currentSelectionInfo();
    if (!info.ok) { figma.ui.postMessage({ type: 'error', message: info.reason }); return; }
    const node = figma.currentPage.selection[0];
    try {
      const bytes = await node.exportAsync({ format: 'PNG', constraint: { type: 'SCALE', value: 1 } });
      figma.ui.postMessage({ type: 'export', bytes, name: node.name, op: msg.op });
    } catch (e) {
      figma.ui.postMessage({ type: 'error', message: 'Export failed: ' + e.message });
    }
  } else if (msg.type === 'place-result') {
    try {
      const image = await figma.createImageAsync(msg.url);
      const size = await image.getSizeAsync();
      const src = figma.currentPage.selection[0];
      const rect = figma.createRectangle();
      rect.resize(size.width, size.height);
      rect.fills = [{ type: 'IMAGE', imageHash: image.hash, scaleMode: 'FILL' }];
      rect.name = (msg.name || 'Image') + ' — ' + msg.label;
      if (src && 'x' in src) {
        rect.x = src.x + src.width + 40;
        rect.y = src.y;
        (src.parent || figma.currentPage).appendChild(rect);
      }
      figma.currentPage.selection = [rect];
      figma.viewport.scrollAndZoomIntoView([rect]);
      figma.notify('PixelPanda: ' + msg.label + ' ✓' + (msg.credits != null ? ' (credits left: ' + msg.credits + ')' : ''));
      figma.ui.postMessage({ type: 'done' });
    } catch (e) {
      figma.ui.postMessage({ type: 'error', message: 'Placing result failed: ' + (e && e.message ? e.message : e) });
    }
  } else if (msg.type === 'notify') {
    figma.notify(msg.message, { error: !!msg.error });
  }
};

figma.on('selectionchange', async () => {
  figma.ui.postMessage({ type: 'selection', info: await currentSelectionInfo() });
});
