import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { projectBoardFiles } from './src/dev/project-board-files.ts';

function externalAlabugaFont(): Plugin {
  const inlineFont = /(@font-face\s*\{\s*font-family:\s*["']?Alabuga Sans VF["']?;\s*src:\s*)url\(["']?data:font\/woff2;base64,([A-Za-z0-9+/=]+)["']?\)/;

  return {
    name: 'external-alabuga-font',
    apply: 'build',
    generateBundle: {
      order: 'post',
      handler(_options, bundle) {
        const fontFiles = new Map<string, string>();
        for (const asset of Object.values(bundle)) {
          if (asset.type !== 'asset' || !asset.fileName.endsWith('.css')) continue;
          const css = typeof asset.source === 'string' ? asset.source : new TextDecoder().decode(asset.source);
          asset.source = css.replace(inlineFont, (_match, declarations: string, encoded: string) => {
            let fontFile = fontFiles.get(encoded);
            if (!fontFile) {
              const reference = this.emitFile({
                type: 'asset',
                name: 'alabuga-sans.woff2',
                source: Uint8Array.from(atob(encoded), (byte) => byte.charCodeAt(0)),
              });
              fontFile = this.getFileName(reference);
              fontFiles.set(encoded, fontFile);
            }
            const outputRoot = '../'.repeat(asset.fileName.split('/').length - 1);
            return `${declarations}url("${outputRoot}${fontFile}")`;
          });
        }
      },
    },
  };
}

export default defineConfig({
  plugins: [react(), externalAlabugaFont(), projectBoardFiles()],
  server: { watch: { ignored: ['**/src/demo-data/project-boards/**'] } },
});
