import { Platform } from 'react-native';
import {
  ClassificacaoResponse,
  ModoClassificacao,
  SaudeResponse,
} from '../types/api';

export const PRODUCAO_URL = 'https://analise-rg-1.onrender.com';
export const DEFAULT_LOCAL_URL = 'http://192.168.15.8:8000';
export const CLASSIFICATION_TIMEOUT_MS = 75_000;
export const HEALTH_TIMEOUT_MS = 35_000;

export class ApiError extends Error {
  status?: number;

  constructor(message: string, status?: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

function normalizeBaseUrl(baseUrl: string): string {
  return baseUrl.trim().replace(/\/+$/, '');
}

function mapHttpError(status: number, detail?: string): string {
  switch (status) {
    case 413:
      return 'Imagem muito grande. O limite é de 10 MiB e 25 megapixels.';
    case 415:
      return 'Formato de imagem inválido ou arquivo corrompido. Use JPEG, PNG, WebP ou BMP.';
    case 422:
      return detail
        ? `Erro de validação: ${detail}`
        : 'Dados inválidos. Verifique a imagem, URL HTTPS ou modo selecionado.';
    case 502:
      return 'Não foi possível baixar a imagem a partir da URL informada.';
    case 503:
      return 'Servidor de modelos ou OCR indisponível no momento. Tente novamente em instantes.';
    default:
      return detail || `Erro inesperado do servidor (HTTP ${status}).`;
  }
}

async function parseErrorResponse(response: Response): Promise<ApiError> {
  let detail: string | undefined;
  try {
    const body = await response.json();
    if (typeof body?.detail === 'string') {
      detail = body.detail;
    } else if (Array.isArray(body?.detail) && body.detail[0]?.msg) {
      detail = body.detail[0].msg;
    }
  } catch {
    // Ignora falha ao ler JSON de erro
  }
  return new ApiError(mapHttpError(response.status, detail), response.status);
}

async function fetchWithTimeout(
  url: string,
  options: RequestInit,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetch(url, {
      ...options,
      signal: controller.signal,
    });
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw new ApiError(
        'Tempo limite excedido (75s). O servidor pode estar acordando no Render — tente novamente.'
      );
    }
    const detail = error instanceof Error ? ` (${error.message})` : '';
    throw new ApiError(
      `Falha de conexão com a API. Verifique sua internet ou o endereço do servidor.${detail}`
    );
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Chama GET /saude para acordar o servidor no Render ou validar conexão local.
 */
export async function verificarSaude(baseUrl: string): Promise<SaudeResponse> {
  const url = `${normalizeBaseUrl(baseUrl)}/saude`;
  const response = await fetchWithTimeout(url, { method: 'GET' }, HEALTH_TIMEOUT_MS);

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }

  return (await response.json()) as SaudeResponse;
}

function uploadMultipartNative(
  url: string,
  formData: FormData,
  timeoutMs: number
): Promise<ClassificacaoResponse> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url);
    xhr.timeout = timeoutMs;
    xhr.setRequestHeader('Accept', 'application/json');

    xhr.onload = () => {
      let body: unknown = null;
      try {
        body = JSON.parse(xhr.responseText);
      } catch {
        // Ignora falha ao ler JSON
      }

      if (xhr.status >= 200 && xhr.status < 300 && body) {
        resolve(body as ClassificacaoResponse);
        return;
      }

      let detail: string | undefined;
      if (body && typeof body === 'object' && 'detail' in body) {
        const rawDetail = (body as { detail?: unknown }).detail;
        if (typeof rawDetail === 'string') {
          detail = rawDetail;
        } else if (Array.isArray(rawDetail) && rawDetail[0]?.msg) {
          detail = String(rawDetail[0].msg);
        }
      }
      reject(new ApiError(mapHttpError(xhr.status, detail), xhr.status));
    };

    xhr.onerror = () => {
      reject(
        new ApiError(
          'Falha de conexão ao enviar a imagem. Verifique se a API está acessível na rede.'
        )
      );
    };

    xhr.ontimeout = () => {
      reject(
        new ApiError(
          'Tempo limite excedido (75s). O servidor pode estar acordando no Render — tente novamente.'
        )
      );
    };

    xhr.send(formData);
  });
}

/**
 * Classifica uma imagem local via POST /classificarArquivo (multipart/form-data).
 */
export async function classificarArquivo(
  baseUrl: string,
  arquivo: { uri: string; fileName: string; mimeType: string },
  modo: ModoClassificacao = 'ambos'
): Promise<ClassificacaoResponse> {
  const url = `${normalizeBaseUrl(baseUrl)}/classificarArquivo`;
  const formData = new FormData();

  if (Platform.OS === 'web') {
    const blobResponse = await fetch(arquivo.uri);
    const blob = await blobResponse.blob();
    formData.append('arquivo', blob, arquivo.fileName);
    formData.append('modo', modo);

    const response = await fetchWithTimeout(
      url,
      {
        method: 'POST',
        body: formData,
      },
      CLASSIFICATION_TIMEOUT_MS
    );

    if (!response.ok) {
      throw await parseErrorResponse(response);
    }

    return (await response.json()) as ClassificacaoResponse;
  }

  formData.append('arquivo', {
    uri: arquivo.uri,
    name: arquivo.fileName,
    type: arquivo.mimeType,
  } as unknown as Blob);
  formData.append('modo', modo);

  return uploadMultipartNative(url, formData, CLASSIFICATION_TIMEOUT_MS);
}

/**
 * Classifica uma imagem via POST /classificar (JSON com URL HTTPS pública).
 */
export async function classificarPorUrl(
  baseUrl: string,
  imageUrl: string,
  modo: ModoClassificacao = 'ambos'
): Promise<ClassificacaoResponse> {
  const trimmed = imageUrl.trim();
  if (!trimmed.toLowerCase().startsWith('https://')) {
    throw new ApiError('A URL da imagem deve começar com https:// (HTTPS público).', 422);
  }

  const endpoint = `${normalizeBaseUrl(baseUrl)}/classificar`;
  const response = await fetchWithTimeout(
    endpoint,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        url: trimmed,
        modo,
      }),
    },
    CLASSIFICATION_TIMEOUT_MS
  );

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }

  return (await response.json()) as ClassificacaoResponse;
}
