// # Конфигурация шрифтов и политик pdfmake
// # Назначение: однократно подключает встроенные TTF-шрифты Roboto с поддержкой кириллицы и ограничивает доступ pdfmake к локальным файлам и URL.
// # Методы и экспорты: ensurePdfFontsConfigured

import path from 'node:path';
import pdfmake from 'pdfmake';

let fontsConfigured = false;

/**
 * Configures bundled Roboto TTF fonts and restricts pdfmake local/URL access policies.
 * Safe to call repeatedly; configuration runs once per process.
 */
export function ensurePdfFontsConfigured(): void {
  if (fontsConfigured) return;

  const fontsDir = path.join(
    process.cwd(),
    'node_modules',
    'pdfmake',
    'fonts',
    'Roboto'
  );

  // Restrict local access strictly to the bundled Roboto font directory
  pdfmake.setLocalAccessPolicy((filePath: string) =>
    path.resolve(filePath).startsWith(path.resolve(fontsDir))
  );
  pdfmake.setUrlAccessPolicy(() => false);

  pdfmake.setFonts({
    Roboto: {
      normal: path.join(fontsDir, 'Roboto-Regular.ttf'),
      bold: path.join(fontsDir, 'Roboto-Medium.ttf'),
      italics: path.join(fontsDir, 'Roboto-Italic.ttf'),
      bolditalics: path.join(fontsDir, 'Roboto-MediumItalic.ttf'),
    },
  });

  fontsConfigured = true;
}
