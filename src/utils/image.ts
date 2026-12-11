import * as ImageManipulator from 'expo-image-manipulator';

export interface ImagemPreparada {
  uri: string;
  width: number;
  height: number;
  mimeType: 'image/jpeg';
  fileName: string;
}

const MAX_DIMENSION = 1440;
const JPEG_QUALITY = 0.8;

/**
 * Redimensiona a imagem para no máximo 1440px no maior lado e comprime em JPEG (0.8),
 * conforme recomendação da API para upload rápido e boa leitura de OCR.
 */
export async function prepararImagemParaUpload(
  uri: string,
  width?: number,
  height?: number
): Promise<ImagemPreparada> {
  const actions: ImageManipulator.Action[] = [];

  if (width && height) {
    const maiorLado = Math.max(width, height);
    if (maiorLado > MAX_DIMENSION) {
      if (width >= height) {
        actions.push({ resize: { width: MAX_DIMENSION } });
      } else {
        actions.push({ resize: { height: MAX_DIMENSION } });
      }
    }
  } else {
    actions.push({ resize: { width: MAX_DIMENSION } });
  }

  const result = await ImageManipulator.manipulateAsync(uri, actions, {
    compress: JPEG_QUALITY,
    format: ImageManipulator.SaveFormat.JPEG,
  });

  return {
    uri: result.uri,
    width: result.width,
    height: result.height,
    mimeType: 'image/jpeg',
    fileName: `rg_${Date.now()}.jpg`,
  };
}
